import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";
import { addSavedId, getSavedJobs, loadSavedIds, removeSavedId } from "../lib/saved.js";
import { loadJobs } from "../lib/jobs.js";

async function withTempSavedFile(fn) {
  const dir = await mkdtemp(join(tmpdir(), "job-board-test-"));
  const savedPath = join(dir, "saved-jobs.json");
  try {
    await fn(savedPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function startTestServer(savedPath) {
  const server = createApp({ savedPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const close = () => new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  return { baseUrl, close };
}

test("lib/saved returns empty list when file does not exist", async () => {
  await withTempSavedFile(async (savedPath) => {
    assert.deepEqual(await loadSavedIds(savedPath), []);
  });
});

test("lib/saved saves, deduplicates, filters and removes job IDs", async () => {
  await withTempSavedFile(async (savedPath) => {
    const jobs = await loadJobs();

    const first = await addSavedId("j1", savedPath);
    assert.equal(first.added, true);
    assert.deepEqual(first.ids, ["j1"]);

    const duplicate = await addSavedId("j1", savedPath);
    assert.equal(duplicate.added, false);
    assert.deepEqual(duplicate.ids, ["j1"]);

    await addSavedId("j3", savedPath);
    const saved = getSavedJobs(jobs, await loadSavedIds(savedPath));
    assert.deepEqual(saved.map((j) => j.id), ["j1", "j3"]);

    const removed = await removeSavedId("j1", savedPath);
    assert.equal(removed.removed, true);
    assert.deepEqual(removed.ids, ["j3"]);

    const missing = await removeSavedId("j1", savedPath);
    assert.equal(missing.removed, false);
    assert.deepEqual(missing.ids, ["j3"]);
  });
});

test("API saves, retrieves, prevents duplicates and removes saved jobs", async () => {
  await withTempSavedFile(async (savedPath) => {
    const { baseUrl, close } = await startTestServer(savedPath);
    try {
      // Initially empty
      const emptyRes = await fetch(`${baseUrl}/api/saved`);
      assert.equal(emptyRes.status, 200);
      assert.deepEqual(await emptyRes.json(), []);

      // Save a valid job
      const saveRes = await fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j2" }),
      });
      assert.equal(saveRes.status, 201);
      const savedPayload = await saveRes.json();
      assert.equal(savedPayload.job.id, "j2");

      // Saving the same job twice should keep only one copy
      const dupRes = await fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j2" }),
      });
      assert.equal(dupRes.status, 200);
      const dupPayload = await dupRes.json();
      assert.equal(dupPayload.message, "Job already saved");

      // Save a second job
      const saveSecondRes = await fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j6" }),
      });
      assert.equal(saveSecondRes.status, 201);

      // Retrieve saved jobs
      const listRes = await fetch(`${baseUrl}/api/saved`);
      assert.equal(listRes.status, 200);
      const savedJobs = await listRes.json();
      assert.deepEqual(savedJobs.map((j) => j.id), ["j2", "j6"]);

      // Confirm JSON file contains IDs without duplicates
      const fileIds = JSON.parse(await readFile(savedPath, "utf8"));
      assert.deepEqual(fileIds, ["j2", "j6"]);

      // Remove a saved job
      const delRes = await fetch(`${baseUrl}/api/saved/j2`, { method: "DELETE" });
      assert.equal(delRes.status, 200);

      const afterDelRes = await fetch(`${baseUrl}/api/saved`);
      assert.deepEqual((await afterDelRes.json()).map((j) => j.id), ["j6"]);
    } finally {
      await close();
    }
  });
});

test("API returns clear errors for invalid or unknown job IDs", async () => {
  await withTempSavedFile(async (savedPath) => {
    const { baseUrl, close } = await startTestServer(savedPath);
    try {
      // Unknown job ID on POST
      const unknownRes = await fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "does-not-exist" }),
      });
      assert.equal(unknownRes.status, 404);
      const unknownBody = await unknownRes.json();
      assert.ok(unknownBody.error);

      // Missing jobId on POST
      const missingRes = await fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      assert.equal(missingRes.status, 400);
      assert.ok((await missingRes.json()).error);

      // Invalid JSON on POST
      const badJsonRes = await fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{not valid json",
      });
      assert.equal(badJsonRes.status, 400);
      assert.ok((await badJsonRes.json()).error);

      // Removing an unknown or unsaved job ID
      const delUnknownRes = await fetch(`${baseUrl}/api/saved/does-not-exist`, {
        method: "DELETE",
      });
      assert.equal(delUnknownRes.status, 404);
      assert.ok((await delUnknownRes.json()).error);

      // Server is still healthy and original jobs endpoint still works
      const jobsRes = await fetch(`${baseUrl}/api/jobs?q=remote`);
      assert.equal(jobsRes.status, 200);
      assert.deepEqual((await jobsRes.json()).map((j) => j.id), ["j1", "j3", "j6", "j8"]);

      // Unknown job ID was not written to the saved file
      assert.deepEqual(await loadSavedIds(savedPath), []);
    } finally {
      await close();
    }
  });
});

test("saved jobs persist across server restarts", async () => {
  await withTempSavedFile(async (savedPath) => {
    const firstServer = await startTestServer(savedPath);
    try {
      const saveRes = await fetch(`${firstServer.baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId: "j4" }),
      });
      assert.equal(saveRes.status, 201);
    } finally {
      await firstServer.close();
    }

    const secondServer = await startTestServer(savedPath);
    try {
      const listRes = await fetch(`${secondServer.baseUrl}/api/saved`);
      assert.equal(listRes.status, 200);
      const savedJobs = await listRes.json();
      assert.deepEqual(savedJobs.map((j) => j.id), ["j4"]);
    } finally {
      await secondServer.close();
    }
  });
});
