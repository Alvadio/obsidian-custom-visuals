import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, openSync, closeSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const activeCommands = new WeakMap();

export class QaInterruptedError extends Error {
  constructor(signal) {
    super(`QA interrupted by ${signal}.`);
    this.name = "QaInterruptedError";
    this.exitCode = signal === "SIGINT" ? 130 : 143;
  }
}

export async function runCommand(executable, args, { timeoutMs = 30_000, signal } = {}) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) throw new Error("QA command timeout must be a positive integer in milliseconds.");
  signal?.throwIfAborted();
  const label = args.find((arg) => !arg.startsWith("vault=")) ?? executable;
  const task = new Promise((resolve, reject) => {
    let timedOut = false;
    const child = execFile(executable, args, {
      encoding: "utf8", maxBuffer: 10 * 1024 * 1024,
      killSignal: "SIGKILL",
    }, (error, stdout, stderr) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      // execFile's callback runs after the command has stopped and its pipes close.
      if (signal?.aborted) reject(signal.reason);
      else if (timedOut) reject(new Error(`Command ${label} timed out after ${timeoutMs}ms.`, { cause: error }));
      else if (error?.code === "ENOENT") reject(new Error(`CLI executable not found: ${executable}.`, { cause: error }));
      else if (error) {
        const detail = String(stderr || stdout || error.code || error.signal || "unknown failure").trim().slice(0, 2000);
        reject(new Error(`Command ${label} failed: ${detail}`, { cause: error }));
      } else resolve(stdout);
    });
    const abort = () => child.kill("SIGKILL");
    const timer = setTimeout(() => { timedOut = true; abort(); }, timeoutMs);
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
  });
  let commands;
  if (signal) {
    commands = activeCommands.get(signal);
    if (!commands) activeCommands.set(signal, commands = new Set());
    commands.add(task);
  }
  try {
    return await task;
  } finally {
    commands?.delete(task);
  }
}

export function createObsidianClient({ vault, timeoutMs = 30_000, execute = runCommand }) {
  const command = (args, { signal } = {}) => execute("obsidian", [`vault=${vault}`, ...args], { timeoutMs, signal });
  const evaluate = async (fn, { args = [], ...options } = {}) => {
    const code = `(async () => JSON.stringify(await (${fn.toString()})(...${JSON.stringify(args)})))()`;
    const raw = (await command(["eval", `code=${code}`], options)).trim();
    const resultLine = raw.split(/\r?\n/).reverse().find((line) => line.startsWith("=> "));
    if (!resultLine) throw new Error(`Obsidian eval did not return a result: ${raw.slice(0, 2000)}`);
    const payload = resultLine.slice(3).trim();
    if (payload.startsWith("Error:")) throw new Error(payload);
    try {
      return JSON.parse(payload);
    } catch (error) {
      throw new Error(`Obsidian eval returned invalid JSON: ${payload.slice(0, 2000)}`, { cause: error });
    }
  };
  const cdp = async (method, params = {}, { targetId, ...options } = {}) => {
    if (targetId) {
      try {
        return await evaluate(async (targetId, method, params) => {
          const contents = require("@electron/remote").webContents.fromDevToolsTargetId(targetId);
          if (!contents || contents.isDestroyed()) throw new Error("DevTools target is closed or missing");
          const debuggerApi = contents.debugger;
          const owned = !debuggerApi.isAttached();
          if (owned) debuggerApi.attach("1.3");
          let failure;
          try {
            return await debuggerApi.sendCommand(method, params);
          } catch (error) {
            failure = error;
            throw error;
          } finally {
            try {
              if (owned && !contents.isDestroyed() && debuggerApi.isAttached()) debuggerApi.detach();
            } catch (error) {
              if (!failure) throw error;
              failure.message += `; debugger detach failed: ${error.message}`;
            }
          }
        }, { ...options, args: [targetId, method, params] });
      } catch (error) {
        throw new Error(`Obsidian CDP ${method} on target ${targetId} failed: ${error.message}`, { cause: error });
      }
    }
    const raw = (await command(["dev:cdp", `method=${method}`, `params=${JSON.stringify(params)}`], options)).trim();
    if (raw.startsWith("Error:")) throw new Error(`Obsidian CDP ${method} failed: ${raw}`);
    let result;
    try { result = JSON.parse(raw); }
    catch (error) { throw new Error(`Obsidian CDP ${method} returned invalid JSON: ${raw.slice(0, 2000)}`, { cause: error }); }
    if (!result || typeof result !== "object") throw new Error(`Obsidian CDP ${method} returned an invalid response: ${raw.slice(0, 2000)}`);
    if (result.error) throw new Error(`Obsidian CDP ${method} failed: ${JSON.stringify(result.error)}`);
    return result;
  };
  const preflight = async (signal) => {
    try {
      const result = await evaluate(() => ({
        vault: app.vault.getName(),
        pluginInstalled: Boolean(app.plugins.manifests["custom-visuals"]),
      }), { signal });
      if (result?.vault !== vault) throw new Error(`Expected vault ${vault}, received ${result?.vault ?? "no vault"}.`);
      if (!result.pluginInstalled) throw new Error("Custom Visuals is not installed in the test vault.");
    } catch (error) {
      if (error instanceof QaInterruptedError) throw error;
      throw new Error(`Live QA preflight failed. Open ${vault} in an Obsidian instance that supports eval, then retry. ${error.message}`, { cause: error });
    }
  };
  return { command, evaluate, cdp, preflight };
}

async function cancellable(operation, signal) {
  signal.throwIfAborted();
  let abort;
  const interrupted = new Promise((_, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
  });
  try {
    return await Promise.race([
      Promise.resolve().then(() => { signal.throwIfAborted(); return operation(signal); }),
      interrupted,
    ]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

/** Preflight is read-only; a live session owns one lock and one private backup. */
export async function runLiveSession({ dataFile, preflight, runTests, cleanup = async () => {}, reload, onCleanupError = (error) => { throw error; } }) {
  const cancellation = new AbortController();
  const { signal } = cancellation;
  const handlers = ["SIGINT", "SIGTERM"].map((name) => {
    const handler = () => { if (!signal.aborted) cancellation.abort(new QaInterruptedError(name)); };
    process.on(name, handler);
    return [name, handler];
  });
  try {
    await cancellable(preflight, signal);
    const lockFile = `${dataFile}.qa-lock`;
    let lock;
    try {
      lock = openSync(lockFile, "wx");
    } catch (error) {
      if (error.code === "EEXIST") throw new Error(`Live QA lock already exists: ${lockFile}. Another run may be using this vault.`, { cause: error });
      throw error;
    }
    let backupDir;
    let backupFile;
    let snapshotReady = false;
    let restored = false;
    let failure;
    const hadData = existsSync(dataFile);
    try {
      backupDir = mkdtempSync(path.join(tmpdir(), "cv-qa-"));
      backupFile = path.join(backupDir, "data.json");
      writeFileSync(lock, JSON.stringify({ pid: process.pid, backupDir, hadData }));
      if (hadData) copyFileSync(dataFile, backupFile);
      snapshotReady = true;
      await cancellable(runTests, signal);
    } catch (error) {
      failure = error;
      throw error;
    } finally {
      // Wait for cancelled CLI processes to close before restoring their inputs.
      await Promise.allSettled([...(activeCommands.get(signal) ?? [])]);
      // Close test UI and drain its saves before restoring the disk snapshot.
      let cleanupError;
      if (snapshotReady) {
        try { await cleanup(); }
        catch (error) { cleanupError = error; }
      }
      const reportCleanupError = (error) => {
        try { onCleanupError(error); }
        catch (reported) {
          if (!failure) throw reported;
          failure.message += `; cleanup failed: ${reported.message}`;
        }
      };
      closeSync(lock);
      try {
        if (snapshotReady) {
          if (hadData) copyFileSync(backupFile, dataFile);
          else rmSync(dataFile, { force: true });
        }
        restored = true;
      } catch (error) {
        throw new Error(`Could not restore ${dataFile}. Recovery backup retained at ${backupFile}; lock retained at ${lockFile}.`, { cause: error });
      }
      try {
        // Retain the lock through reload so another run cannot change the restored
        // settings while the app is reading them.
        if (snapshotReady) {
          try {
            await reload();
          } catch (error) {
            reportCleanupError(error);
          }
        }
        if (cleanupError) reportCleanupError(cleanupError);
      } finally {
        if (restored) {
          if (backupDir) rmSync(backupDir, { recursive: true, force: true });
          rmSync(lockFile, { force: true });
        }
      }
    }
    signal.throwIfAborted();
  } finally {
    // Preflight can also be interrupted before a backup exists.
    await Promise.allSettled([...(activeCommands.get(signal) ?? [])]);
    for (const [name, handler] of handlers) process.removeListener(name, handler);
  }
}
