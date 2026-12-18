// A small job board: a JSON API and one page. Run with `npm start`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { findJob, loadJobs, searchJobs } from "./lib/jobs.js";
import { addSavedId, getSavedJobs, loadSavedIds, removeSavedId } from "./lib/saved.js";

const PORT = Number(process.env.PORT ?? 3000);
const MAX_BODY_SIZE = 1_000_000;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    let tooLarge = false;

    req.on("data", (chunk) => {
      if (tooLarge) return;
      data += chunk;
      if (data.length > MAX_BODY_SIZE) {
        tooLarge = true;
        reject(new HttpError(413, "Request body is too large"));
        req.resume();
      }
    });

    req.on("end", () => {
      if (tooLarge) return;
      if (!data.trim()) {
        return reject(new HttpError(400, "Request body is required"));
      }
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new HttpError(400, "Invalid JSON body"));
      }
    });

    req.on("error", reject);
  });
}

export function createApp({ jobsPath, savedPath } = {}) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (req.method === "GET" && url.pathname === "/api/jobs") {
        const jobs = await loadJobs(jobsPath);
        return sendJson(res, 200, searchJobs(jobs, url.searchParams.get("q")));
      }
      if (req.method === "GET" && url.pathname === "/api/saved") {
        const [jobs, savedIds] = await Promise.all([loadJobs(jobsPath), loadSavedIds(savedPath)]);
        return sendJson(res, 200, getSavedJobs(jobs, savedIds));
      }
      if (req.method === "POST" && url.pathname === "/api/saved") {
        const body = await readJsonBody(req);
        if (!body || typeof body !== "object" || typeof body.jobId !== "string" || !body.jobId.trim()) {
          return sendJson(res, 400, { error: "Please provide a valid jobId" });
        }
        const jobId = body.jobId.trim();
        const jobs = await loadJobs(jobsPath);
        const job = findJob(jobs, jobId);
        if (!job) {
          return sendJson(res, 404, { error: `Unknown job ID: ${jobId}` });
        }
        const { added } = await addSavedId(jobId, savedPath);
        return sendJson(res, added ? 201 : 200, {
          message: added ? "Job saved" : "Job already saved",
          job,
        });
      }
      if (req.method === "DELETE" && url.pathname.startsWith("/api/saved/")) {
        const rawId = url.pathname.slice("/api/saved/".length);
        if (!rawId || rawId.includes("/")) {
          return sendJson(res, 400, { error: "Please provide a valid jobId" });
        }
        let jobId;
        try {
          jobId = decodeURIComponent(rawId).trim();
        } catch {
          return sendJson(res, 400, { error: "Invalid jobId encoding" });
        }
        if (!jobId) {
          return sendJson(res, 400, { error: "Please provide a valid jobId" });
        }
        const { removed } = await removeSavedId(jobId, savedPath);
        if (!removed) {
          return sendJson(res, 404, { error: `Saved job not found: ${jobId}` });
        }
        return sendJson(res, 200, { message: "Job removed", jobId });
      }
      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/app.js")) {
        const file = url.pathname === "/" ? "index.html" : "app.js";
        const type = file.endsWith(".html") ? "text/html" : "text/javascript";
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
        return res.end(body);
      }
      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      if (err instanceof HttpError) {
        return sendJson(res, err.status, { error: err.message });
      }
      console.error(err);
      sendJson(res, 500, { error: "Something went wrong" });
    }
  });
}

// Started directly (npm start), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(PORT, () => console.log(`Job board on http://localhost:${PORT}`));
}
