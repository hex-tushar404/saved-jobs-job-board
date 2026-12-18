const list = document.getElementById("jobs");
const savedList = document.getElementById("saved-jobs");
const savedEmpty = document.getElementById("saved-empty");
const statusText = document.getElementById("status");
const search = document.getElementById("search");

let currentJobs = [];
let savedJobs = [];
let searchRequestId = 0;

function formatJobText(job) {
  return `${job.title} at ${job.company}, ${job.location}. Rs ${job.stipend.toLocaleString("en-IN")} a month.`;
}

function showError(message) {
  statusText.textContent = message;
}

function clearError() {
  statusText.textContent = "";
}

async function readErrorMessage(res, fallback) {
  try {
    const data = await res.json();
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

function renderJobs() {
  const savedIds = new Set(savedJobs.map((job) => job.id));
  list.replaceChildren();

  for (const job of currentJobs) {
    const li = document.createElement("li");
    const text = document.createElement("span");
    text.textContent = formatJobText(job);

    const button = document.createElement("button");
    button.type = "button";
    const isSaved = savedIds.has(job.id);
    button.textContent = isSaved ? "Saved" : "Save";
    button.disabled = isSaved;
    button.setAttribute("aria-label", isSaved ? `${job.title} is saved` : `Save ${job.title}`);
    button.addEventListener("click", () => saveJob(job.id));

    li.append(text, button);
    list.append(li);
  }
}

function renderSavedJobs() {
  savedList.replaceChildren();
  savedEmpty.hidden = savedJobs.length > 0;

  for (const job of savedJobs) {
    const li = document.createElement("li");
    const text = document.createElement("span");
    text.textContent = formatJobText(job);

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Remove";
    button.setAttribute("aria-label", `Remove ${job.title}`);
    button.addEventListener("click", () => removeJob(job.id));

    li.append(text, button);
    savedList.append(li);
  }
}

async function loadJobsList(query = "") {
  const requestId = ++searchRequestId;
  try {
    const res = await fetch(`/api/jobs?q=${encodeURIComponent(query)}`);
    if (!res.ok) {
      throw new Error(await readErrorMessage(res, "Could not load jobs."));
    }
    const jobs = await res.json();
    if (requestId !== searchRequestId) return;
    currentJobs = jobs;
    clearError();
    renderJobs();
  } catch (err) {
    if (requestId !== searchRequestId) return;
    showError(err.message || "Could not load jobs.");
  }
}

async function loadSavedJobs() {
  try {
    const res = await fetch("/api/saved");
    if (!res.ok) {
      throw new Error(await readErrorMessage(res, "Could not load saved jobs."));
    }
    savedJobs = await res.json();
    renderSavedJobs();
    renderJobs();
  } catch (err) {
    showError(err.message || "Could not load saved jobs.");
  }
}

async function saveJob(jobId) {
  try {
    clearError();
    const res = await fetch("/api/saved", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId }),
    });
    if (!res.ok) {
      throw new Error(await readErrorMessage(res, "Could not save job."));
    }
    await loadSavedJobs();
  } catch (err) {
    showError(err.message || "Could not save job.");
  }
}

async function removeJob(jobId) {
  try {
    clearError();
    const res = await fetch(`/api/saved/${encodeURIComponent(jobId)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      throw new Error(await readErrorMessage(res, "Could not remove saved job."));
    }
    await loadSavedJobs();
  } catch (err) {
    showError(err.message || "Could not remove saved job.");
  }
}

search.addEventListener("input", () => loadJobsList(search.value));

async function init() {
  await Promise.all([loadJobsList(), loadSavedJobs()]);
}

init();
