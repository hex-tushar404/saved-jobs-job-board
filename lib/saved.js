// Reading and writing saved job IDs in a JSON file.
import { readFile, writeFile } from "node:fs/promises";

export const DEFAULT_SAVED_PATH = new URL("../saved-jobs.json", import.meta.url);

export async function loadSavedIds(path = DEFAULT_SAVED_PATH) {
  try {
    const raw = await readFile(path, "utf8");
    const ids = JSON.parse(raw);
    return Array.isArray(ids) ? ids : [];
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

export async function writeSavedIds(ids, path = DEFAULT_SAVED_PATH) {
  await writeFile(path, JSON.stringify(ids, null, 2) + "\n", "utf8");
}

export async function addSavedId(jobId, path = DEFAULT_SAVED_PATH) {
  const ids = await loadSavedIds(path);
  if (ids.includes(jobId)) {
    return { ids, added: false };
  }
  const updated = [...ids, jobId];
  await writeSavedIds(updated, path);
  return { ids: updated, added: true };
}

export async function removeSavedId(jobId, path = DEFAULT_SAVED_PATH) {
  const ids = await loadSavedIds(path);
  const updated = ids.filter((id) => id !== jobId);
  const removed = updated.length !== ids.length;
  if (removed) {
    await writeSavedIds(updated, path);
  }
  return { ids: updated, removed };
}

export function getSavedJobs(jobs, savedIds) {
  return savedIds
    .map((id) => jobs.find((job) => job.id === id))
    .filter(Boolean);
}
