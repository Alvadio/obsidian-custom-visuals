import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { runCommand, runLiveSession } from "../../runtime.mjs";
import { cleanupInteractionFixtures } from "../../interactions.mjs";

const [dataFile, phase] = process.argv.slice(2);
const original = existsSync(dataFile) ? readFileSync(dataFile) : null;
const listeners = ["SIGINT", "SIGTERM"].map((name) => process.listenerCount(name));
let keepAlive;
let commandPid;
const ui = { open: true, mode: "light", patched: true };
if (phase === "ui") {
  const doc = { querySelector: () => ({ dispatchEvent: () => { ui.patched = false; } }) };
  globalThis.app = {
    workspace: { containerEl: { ownerDocument: doc } },
    setting: { activeTab: null, close: () => { ui.open = false; writeFileSync(dataFile, "blur save before restoration"); } },
    plugins: { plugins: { "custom-visuals": { controller: { setColorScheme: (mode) => { ui.mode = mode; } } } } },
  };
}
const waitForInterruption = async () => {
  keepAlive = setInterval(() => {}, 1000);
  process.stdout.write("READY\n");
  // Deliberately ignore the signal: the session must still enter its cleanup.
  await new Promise(() => {});
};

try {
  await runLiveSession({
    dataFile,
    preflight: async () => { if (phase === "preflight") await waitForInterruption(); },
    runTests: async (signal) => {
      writeFileSync(dataFile, "temporary QA fixture");
      if (phase === "cleanup") return;
      if (phase === "restore-failure") {
        rmSync(dataFile);
        mkdirSync(dataFile);
      }
      if (phase !== "command") return waitForInterruption();

      const pidFile = `${dataFile}.child-pid`;
      const command = runCommand(process.execPath, ["-e", `
        require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));
        process.on('SIGTERM', () => {});
        setInterval(() => {}, 1000);
      `], { signal, timeoutMs: 10_000 });
      const ready = async () => {
        const deadline = Date.now() + 3000;
        while (!existsSync(pidFile)) {
          if (Date.now() >= deadline) throw new Error("Command did not start");
          await delay(10);
        }
      };
      await Promise.race([ready(), command]);
      commandPid = Number(readFileSync(pidFile, "utf8"));
      process.stdout.write("READY\n");
      await command;
    },
    cleanup: async () => {
      if (phase === "ui") {
        await cleanupInteractionFixtures({ evaluate: (fn, { args }) => fn(...args) }, { initialDark: true });
        writeFileSync(`${dataFile}.ui`, JSON.stringify(ui));
      }
    },
    reload: async () => {
      if (commandPid) assert.throws(() => process.kill(commandPid, 0), { code: "ESRCH" });
      if (original) assert.deepEqual(readFileSync(dataFile), original);
      else assert.equal(existsSync(dataFile), false);
      writeFileSync(`${dataFile}.reloaded`, "restored");
      if (phase === "cleanup") {
        process.stdout.write("READY\n");
        await delay(200);
      }
    },
  });
} catch (error) {
  process.exitCode = error.exitCode ?? 1;
  process.stderr.write(`${error.message}\n`);
} finally {
  clearInterval(keepAlive);
  assert.deepEqual(["SIGINT", "SIGTERM"].map((name) => process.listenerCount(name)), listeners);
}
