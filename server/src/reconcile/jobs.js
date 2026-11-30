// Tracks in-flight and recently-finished apply jobs so the frontend can poll
// a job's progress log while it runs.
//
// In-memory, like the login throttle: the Suite is a single process, and an
// apply is short-lived — losing job history on a restart costs nothing a
// shared store would be worth adding for.

import { randomUUID } from "node:crypto";
import { SuiteError } from "../errors.js";

const jobs = new Map();

// One apply at a time: two would plan against the same containers and then
// race to create and remove them. Background recovery also stands aside for it.
let applyRunning = false;
export const isApplyRunning = () => applyRunning;
export const setApplyRunning = (running) => {
  applyRunning = running;
};

// How long a finished job stays available to be polled one last time before
// it's cleaned up. Long enough that a frontend tab that was in the background
// when the job finished still gets to read the final state.
const RETENTION_MS = 30 * 60 * 1000;

export function createJob(kind) {
  const job = {
    id: randomUUID(),
    kind,
    status: "running",
    log: [],
    error: null,
    startedAt: Date.now(),
    finishedAt: null,
  };
  jobs.set(job.id, job);
  return job;
}

// `code` and `params` let the web app translate the line; `line` stays English.
export function appendLog(job, line, { code, params } = {}) {
  job.log.push({ at: Date.now(), line, ...(code && { code, params }) });
}

export function appendError(job, err) {
  appendLog(job, `Error: ${err.message}`, { code: "error", params: { message: err.message } });
}

// A step `log(line, extra)` callback bound to one job.
export const jobLogger = (job) => (line, extra) => appendLog(job, line, extra);

export function finishJob(job, error) {
  job.status = error ? "failed" : "success";
  job.error = error ? error.message : null;
  if (error instanceof SuiteError) job.errorI18n = { code: error.code, params: error.params };
  job.finishedAt = Date.now();
  setTimeout(() => jobs.delete(job.id), RETENTION_MS).unref();
}

export function getJob(id) {
  return jobs.get(id) || null;
}

// Test seam — jobs are module state by design.
export function _clearJobsForTests() {
  jobs.clear();
}
