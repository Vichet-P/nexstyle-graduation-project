import { fork } from "node:child_process";
import os from "node:os";
import { PROFILE, STORAGE_ROOT, TEMP_ROOT } from "../config/storage.js";
import { acquireVisualLock, INFERENCE_LOCK } from "./visual-search-lock.js";
import { MAX_IMAGE_BYTES } from "../config/visual-search.js";

// One model instance per backend process. Timeouts kill only this owned child.
// Admission is separately bounded before multipart parsing.
export class EmbeddingWorker {
  constructor({ timeoutMs = 30000, idleMs = 60000, maxQueue = 2, workerUrl = new URL("./visual-embedding-worker.js", import.meta.url), resourceLockPath = INFERENCE_LOCK } = {}) {
    Object.assign(this, { timeoutMs, idleMs, maxQueue, workerUrl, resourceLockPath });
    this.modelReady = false;
    this.queue = []; this.child = null; this.active = null; this.counter = 0; this.stopping = false;
  }
  embed(bytes, extension) {
    if (!Buffer.isBuffer(bytes) || bytes.length < 12 || bytes.length > MAX_IMAGE_BYTES)
      return Promise.reject(new Error("INVALID_IMAGE_SIZE"));
    if (this.stopping || (this.active && this.queue.length >= this.maxQueue))
      return Promise.reject(new Error("VISUAL_SEARCH_BUSY"));
    return new Promise((resolve, reject) => {
      const job = { id: ++this.counter, bytes, extension, resolve, reject };
      job.timer = setTimeout(() => {
        if (this.active === job) this.stop("VISUAL_SEARCH_TIMEOUT");
        else { this.queue = this.queue.filter(x => x !== job); job.reject(new Error("VISUAL_SEARCH_TIMEOUT")); }
      }, this.timeoutMs);
      this.queue.push(job); this.pump();
    });
  }
  pump() {
    clearTimeout(this.idleTimer);
    if (this.active || this.stopping || !this.queue.length) return;
    if (!this.child) {
      if (os.freemem() < 512 * 1024 * 1024) return this.failQueued("VISUAL_SEARCH_BUSY");
      const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
        /^(PATH|SystemRoot|WINDIR|TEMP|TMP|USERPROFILE|LOCALAPPDATA)$/i.test(key)));
      Object.assign(env, { NEXSTYLE_ENV: PROFILE, NEXSTYLE_STORAGE_ROOT: STORAGE_ROOT, TEMP: TEMP_ROOT, TMP: TEMP_ROOT });
      let release, child;
      try {
        release = acquireVisualLock(this.resourceLockPath, "inference-worker");
        child = this.child = fork(this.workerUrl, [], {
        execArgv: ["--max-old-space-size=256"], env, windowsHide: true,
        serialization: "advanced", stdio: ["ignore", "ignore", "ignore", "ipc"],
      });
      } catch (error) { release?.(); this.failQueued(error.message === "VISUAL_SEARCH_BUSY" ? error.message : "VISUAL_SEARCH_UNAVAILABLE"); return; }
      child.on("message", result => {
        if (child !== this.child || result.id !== this.active?.id) return;
        const job = this.active; this.active = null; clearTimeout(job.timer);
        if (result.error) job.reject(new Error(result.error)); else { this.modelReady = true; job.resolve(result); }
        if (result.error === "VISUAL_SEARCH_UNAVAILABLE") { void this.stop(result.error); return; }
        if (this.queue.length) this.pump();
        else { this.idleTimer = setTimeout(() => this.stop("VISUAL_SEARCH_UNAVAILABLE"), this.idleMs); this.idleTimer.unref(); }
      });
      child.on("error", () => this.stop("VISUAL_SEARCH_UNAVAILABLE"));
      child.on("exit", () => {
        if (this.child !== child) return;
        try { release(); } catch { /* Fail closed: an unreleased lease needs operator inspection. */ }
        this.child = null; this.stopping = false; this.modelReady = false;
        if (this.active) { clearTimeout(this.active.timer); this.active.reject(new Error("VISUAL_SEARCH_UNAVAILABLE")); this.active = null; }
        this.failQueued("VISUAL_SEARCH_UNAVAILABLE");
      });
    }
    this.active = this.queue.shift();
    this.child.send({ id: this.active.id, bytes: this.active.bytes, extension: this.active.extension },
      error => { if (error) this.stop("VISUAL_SEARCH_UNAVAILABLE"); });
    this.active.bytes = null;
  }
  failQueued(code) {
    for (const job of this.queue.splice(0)) { clearTimeout(job.timer); job.reject(new Error(code)); }
  }
  stop(code = "VISUAL_SEARCH_UNAVAILABLE") {
    clearTimeout(this.idleTimer); this.failQueued(code);
    if (this.active) { clearTimeout(this.active.timer); this.active.reject(new Error(code)); this.active = null; }
    if (!this.child) return Promise.resolve();
    this.stopping = true;
    const child = this.child;
    return new Promise(resolve => { child.once("exit", resolve); child.kill(); });
  }
}
export const embeddingWorker = new EmbeddingWorker();
