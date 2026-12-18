# Job board starter

A small job board for an insiderOne work sample. It is made up: the jobs and
companies are not real.

## Run it

You need Node 20 or newer. There are no packages to install.

```
npm start      # then open http://localhost:3000
npm test       # runs the tests in test/
```

## What is here

- `server.js`: the web server. `GET /api/jobs?q=` lists jobs, `GET /api/saved` lists saved jobs, `POST /api/saved` saves a job, `DELETE /api/saved/:jobId` removes a saved job, and `GET /` serves the page.
- `lib/jobs.js`: reading and searching the jobs. Pure functions.
- `lib/saved.js`: reading, adding, removing, and matching saved job IDs in `saved-jobs.json`.
- `jobs.json`: the jobs.
- `saved-jobs.json`: persisted list of saved job IDs.
- `public/`: the page and its script.
- `test/`: tests, using Node's built-in test runner.

## What I built

I added the **Saved Jobs** feature while keeping the existing job board layout, search feature, and zero-dependency setup intact:

- **Backend API endpoints** in `server.js`:
  - `GET /api/saved` returns the full details of all saved jobs.
  - `POST /api/saved` accepts `{ "jobId": "..." }`, validates the request, checks that the job exists, prevents duplicates, and saves the ID.
  - `DELETE /api/saved/:jobId` removes a saved job and returns `404` if it is not in the saved list.
- **File persistence** in `lib/saved.js` and `saved-jobs.json`: saved job IDs are stored in a JSON file so they remain after refreshing the page or restarting the server.
- **Frontend UI** in `public/index.html` and `public/app.js`: added a **Save** button on each job card (switches to disabled **Saved** once saved), a **Saved Jobs** section on the same page with a **Remove** button on each saved job, an empty-state message, and simple error reporting.
- **Automated tests** in `test/saved.test.js`: uses `node:test` and temporary JSON files to verify saving, retrieving, removing, duplicate prevention, invalid/unknown job IDs, and persistence across server restarts.

## How to run the application

You need Node 20 or newer. There are no packages to install.

```
npm start
```

Then open `http://localhost:3000`.

## How to run the tests

```
npm test
```

## One technical decision and why

I stored only **job IDs** (such as `["j1", "j3"]`) in `saved-jobs.json` and resolved them against `jobs.json` inside `GET /api/saved`. This avoids duplicating job details across two files, so if a job's title, location, or stipend changes in `jobs.json`, the Saved Jobs section automatically shows the updated data without stale copies.

## What I would improve next

- Serialize file writes with a simple queue or atomic temp-file rename to avoid race conditions if two save/remove requests arrive at the exact same moment.
- Add inline loading states on buttons while a save or remove request is in flight.
- Support a small confirmation or undo option when removing a saved job.

## AI assistance disclosure

I used **Antigravity AI** to assist with implementing the Saved Jobs feature (backend API routes, JSON file persistence, frontend UI updates, and light styling), writing and running the `node:test` test suite, verifying the app behavior, and updating this README.
