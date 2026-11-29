import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { createObsidianClient, runCommand, runLiveSession } from "../runtime.mjs";

test("eval arguments preserve quotes and newlines without executing them as code", async () => {
  const value = 'quote"\n` ${throw new Error("injected")}';
  const client = createObsidianClient({ vault: "test-vault", execute: async (_exe, args) => {
    const code = args.find((arg) => arg.startsWith("code=")).slice(5);
    return `=> ${await runInNewContext(code)}`;
  } });
  assert.equal(await client.evaluate((input) => input, { args: [value] }), value);
});

test("DevTools commands preserve params and cancellation, and reject protocol failures", async () => {
  const signal = new AbortController().signal;
  let response = '{"result":"ready"}';
  const client = createObsidianClient({ vault: "test-vault", execute: async (_exe, args, options) => {
    assert.equal(args[1], "dev:cdp");
    assert.equal(args[2], "method=Input.insertText");
    assert.deepEqual(JSON.parse(args[3].slice(7)), { text: 'some "text"\n' });
    assert.equal(options.signal, signal);
    return response;
  } });
  const send = () => client.cdp("Input.insertText", { text: 'some "text"\n' }, { signal });
  assert.deepEqual(await send(), { result: "ready" });
  response = 'Error: Command "dev:cdp" not found.';
  await assert.rejects(send(), /Command "dev:cdp" not found/);
  response = '{"error":{"message":"Invalid parameters"}}';
  await assert.rejects(send(), /Invalid parameters/);
});

function fixture(t) {
  const dir = mkdtempSync(path.join(tmpdir(), "cv-qa-session-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const dataFile = path.join(dir, "data.json");
  const original = Buffer.from('{\n  "original": true\n}\n');
  writeFileSync(dataFile, original);
  return { dir, dataFile, original };
}

for (const response of ["CLI unavailable", "{broken", "null", '"unexpected"']) {
  test(`DevTools invalid responses include the command and CLI output: ${response}`, async () => {
    const client = createObsidianClient({ vault: "test-vault", execute: async () => response });
    await assert.rejects(client.cdp("Browser.getVersion"), (error) => error.message.includes("Browser.getVersion") && error.message.includes(response));
  });
}

function targetClient(target) {
  return createObsidianClient({ vault: "test-vault", execute: async (_exe, args) => {
    assert.equal(args[1], "eval", "target commands must await Electron's sendCommand response");
    const code = args.find((arg) => arg.startsWith("code=")).slice(5);
    const value = await runInNewContext(code, { require: (name) => {
      assert.equal(name, "@electron/remote");
      return { webContents: { fromDevToolsTargetId: (id) => { assert.equal(id, "settings-target"); return target; } } };
    } });
    return `=> ${value}`;
  } });
}

for (const attached of [false, true]) {
  test(`target input awaits its response and preserves debugger ownership (already attached=${attached})`, async () => {
    let release;
    const response = new Promise((resolve) => { release = resolve; });
    let completed = false;
    let ownAttachment = attached;
    const calls = [];
    const client = targetClient({ isDestroyed: () => false, debugger: {
      isAttached: () => ownAttachment,
      attach: () => { calls.push("attach"); ownAttachment = true; },
      detach: () => { calls.push("detach"); ownAttachment = false; },
      sendCommand: async (method, params) => { assert.equal(method, "Input.insertText"); assert.equal(params.text, "hello"); return response; },
    } });
    const command = client.cdp("Input.insertText", { text: "hello" }, { targetId: "settings-target" }).then((value) => { completed = true; return value; });
    await Promise.resolve();
    assert.equal(completed, false);
    release({ accepted: true });
    assert.deepEqual(await command, { accepted: true });
    assert.deepEqual(calls, attached ? [] : ["attach", "detach"]);
  });
}

test("target protocol rejection retains method and target context even when detach also fails", async () => {
  let attached = false;
  const client = targetClient({ isDestroyed: () => false, debugger: {
    isAttached: () => attached,
    attach: () => { attached = true; },
    detach: () => { throw new Error("detach failed"); },
    sendCommand: async () => { throw new Error("Invalid key parameters"); },
  } });
  await assert.rejects(client.cdp("Input.dispatchKeyEvent", {}, { targetId: "settings-target" }),
    /Input.dispatchKeyEvent on target settings-target failed:.*Invalid key parameters.*detach failed/);
  await assert.rejects(targetClient(undefined).cdp("Input.insertText", {}, { targetId: "settings-target" }), /target is closed or missing/);
});

test("CLI commands have a hard timeout even when the child ignores SIGTERM", async () => {
  await assert.rejects(runCommand(process.execPath, ["-e", 'process.on("SIGTERM", () => {}); setInterval(() => {}, 1000)'], { timeoutMs: 250 }), /timed out after 250ms/);
  assert.equal(await runCommand(process.execPath, ["-e", 'process.stdout.write("ready")']), "ready");
});

test("CLI command failures explain missing executables and invalid timeouts", async () => {
  await assert.rejects(runCommand("/missing/cv-qa-cli", []), /CLI executable not found/);
  await assert.rejects(runCommand(process.execPath, [], { timeoutMs: 0 }), /positive integer/);
});

test("preflight checks eval, vault identity, and installation without reloading the plugin", async () => {
  const calls = [];
  const client = createObsidianClient({ vault: "test-vault", execute: (exe, args, options) => {
    calls.push({ exe, args, options });
    return 'CLI banner\n=> {"vault":"test-vault","pluginInstalled":true}\n';
  } });
  await client.preflight();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].args[1], "eval");
  assert.equal(calls[0].options.timeoutMs, 30_000);
});

for (const response of [
  'Error: Command "eval" not found.',
  '=> {"vault":"another-vault","pluginInstalled":true}',
  '=> {"vault":"test-vault","pluginInstalled":false}',
  '=> Error: eval failed',
  '=> invalid JSON',
]) {
  test(`preflight rejects unusable CLI response: ${response}`, async () => {
    const client = createObsidianClient({ vault: "test-vault", execute: () => response });
    await assert.rejects(client.preflight(), /Live QA preflight failed/);
  });
}

test("failed preflight creates no backup or lock and leaves settings untouched", async (t) => {
  const { dir, dataFile, original } = fixture(t);
  let testsRan = false;
  let reloaded = false;
  await assert.rejects(runLiveSession({
    dataFile,
    preflight: () => { throw new Error("No eval command"); },
    runTests: () => { testsRan = true; },
    reload: () => { reloaded = true; },
  }), /No eval command/);
  assert.equal(testsRan, false);
  assert.equal(reloaded, false);
  assert.deepEqual(readFileSync(dataFile), original);
  assert.deepEqual(readdirSync(dir), ["data.json"]);
});

test("UI cleanup runs before snapshot restoration and cannot mask a test failure", async (t) => {
  const { dataFile, original } = fixture(t);
  const failure = new Error("original interaction failure");
  const cleanupFailure = new Error("failed to close Settings");
  const reports = [];
  let reloaded = false;
  await assert.rejects(runLiveSession({
    dataFile,
    preflight: async () => {},
    runTests: async () => { writeFileSync(dataFile, "test state"); throw failure; },
    cleanup: async () => { writeFileSync(dataFile, "blur save"); throw cleanupFailure; },
    reload: async () => { reloaded = true; assert.deepEqual(readFileSync(dataFile), original); },
    onCleanupError: (error) => reports.push(error),
  }), (error) => error === failure);
  assert.equal(reloaded, true);
  assert.deepEqual(reports, [cleanupFailure]);
  assert.equal(existsSync(`${dataFile}.qa-lock`), false);
});

test("each live run owns a unique backup and restores exact settings before reload", async (t) => {
  const { dir, dataFile, original } = fixture(t);
  const backups = [];
  for (let run = 0; run < 2; run++) {
    let reloads = 0;
    await runLiveSession({
      dataFile,
      preflight: () => {},
      runTests: () => {
        const { backupDir } = JSON.parse(readFileSync(`${dataFile}.qa-lock`, "utf8"));
        backups.push(backupDir);
        assert.deepEqual(readFileSync(path.join(backupDir, "data.json")), original);
        writeFileSync(dataFile, '{"modified":true}');
      },
      reload: () => { reloads++; assert.deepEqual(readFileSync(dataFile), original); },
    });
    assert.equal(reloads, 1);
    assert.deepEqual(readdirSync(dir), ["data.json"]);
  }
  assert.notEqual(backups[0], backups[1]);
  assert.equal(backups.some((dir) => existsSync(dir)), false);
});

test("test failures and command timeouts still restore settings and release the lock", async (t) => {
  const { dir, dataFile, original } = fixture(t);
  await assert.rejects(runLiveSession({
    dataFile,
    preflight: () => {},
    runTests: () => {
      writeFileSync(dataFile, "changed");
      return runCommand(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { timeoutMs: 100 });
    },
    reload: () => assert.deepEqual(readFileSync(dataFile), original),
  }), /timed out/);
  assert.deepEqual(readdirSync(dir), ["data.json"]);
  assert.deepEqual(readFileSync(dataFile), original);
});

test("a run that started without settings removes test-created settings on failure", async (t) => {
  const { dataFile } = fixture(t);
  rmSync(dataFile);
  await assert.rejects(runLiveSession({
    dataFile,
    preflight: () => {},
    runTests: () => { writeFileSync(dataFile, "created by tests"); throw new Error("Test failed"); },
    reload: () => assert.equal(existsSync(dataFile), false),
  }), /Test failed/);
  assert.equal(existsSync(dataFile), false);
  assert.equal(existsSync(`${dataFile}.qa-lock`), false);
});

test("overlapping live runs on one vault are rejected without disturbing the owning run", async (t) => {
  const { dataFile, original } = fixture(t);
  await runLiveSession({
    dataFile,
    preflight: () => {},
    runTests: async () => {
      writeFileSync(dataFile, "outer test data");
      await assert.rejects(runLiveSession({
        dataFile, preflight: () => {},
        runTests: () => assert.fail("Overlapping tests must not start"),
        reload: () => assert.fail("Non-owning run must not reload the plugin"),
      }), /lock already exists/);
      assert.equal(readFileSync(dataFile, "utf8"), "outer test data");
    },
    reload: () => {},
  });
  assert.deepEqual(readFileSync(dataFile), original);
});

test("reload failure is reported after disk restoration and backup cleanup", async (t) => {
  const { dataFile, original } = fixture(t);
  const errors = [];
  await runLiveSession({
    dataFile, preflight: () => {},
    runTests: () => writeFileSync(dataFile, "changed"),
    reload: () => { throw new Error("Reload unavailable"); },
    onCleanupError: (error) => errors.push(error.message),
  });
  assert.deepEqual(errors, ["Reload unavailable"]);
  assert.deepEqual(readFileSync(dataFile), original);
  assert.equal(existsSync(`${dataFile}.qa-lock`), false);
});

test("the vault lock remains held until the restored settings finish reloading", async (t) => {
  const { dataFile, original } = fixture(t);
  let release;
  let started;
  const gate = new Promise((resolve) => { release = resolve; });
  const reloading = new Promise((resolve) => { started = resolve; });
  const session = runLiveSession({
    dataFile, preflight: () => {},
    runTests: () => writeFileSync(dataFile, "changed"),
    reload: async () => { started(); await gate; },
  });
  await reloading;
  try {
    assert.deepEqual(readFileSync(dataFile), original);
    await assert.rejects(runLiveSession({
      dataFile, preflight: () => {},
      runTests: () => assert.fail("Do not start during another run's cleanup reload"),
      reload: () => {},
    }), /lock already exists/);
  } finally {
    release();
    await session;
  }
  assert.equal(existsSync(`${dataFile}.qa-lock`), false);
});

test("failed disk restoration retains the recovery backup and its lock", async (t) => {
  const { dataFile, original } = fixture(t);
  let backupDir;
  t.after(() => { if (backupDir) rmSync(backupDir, { recursive: true, force: true }); });
  await assert.rejects(runLiveSession({
    dataFile, preflight: () => {},
    runTests: () => {
      ({ backupDir } = JSON.parse(readFileSync(`${dataFile}.qa-lock`, "utf8")));
      rmSync(dataFile);
      mkdirSync(dataFile); // Prevent copying a file back into its original path.
    },
    reload: () => assert.fail("Do not reload settings that failed to restore"),
  }), /Recovery backup retained/);
  assert.deepEqual(readFileSync(path.join(backupDir, "data.json")), original);
  assert.equal(existsSync(`${dataFile}.qa-lock`), true);
});

test("static QA works with an empty PATH and never needs an Obsidian process", () => {
  const script = fileURLToPath(new URL("../test-vault-qa.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script, "--static"], {
    encoding: "utf8", env: { ...process.env, PATH: "" }, timeout: 5000, killSignal: "SIGKILL",
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /0 warnings, 0 failed/);
  assert.doesNotMatch(result.stdout, /\(Preflight\)/);
});

async function interruptSession(t, dataFile, phase, signal, secondSignal) {
  const child = spawn(process.execPath, [fileURLToPath(new URL("./support/interruption.mjs", import.meta.url)), dataFile, phase], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); });
  let stdout = "";
  let stderr = "";
  let sent = false;
  let timer;
  const exited = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, exitSignal) => resolve({ code, signal: exitSignal }));
  });
  child.stderr.on("data", (data) => { stderr += data; });
  child.stdout.on("data", (data) => {
    stdout += data;
    if (!sent && stdout.includes("READY")) {
      sent = true;
      child.kill(signal);
      if (secondSignal) timer = setTimeout(() => child.kill(secondSignal), 25);
    }
  });
  // Test guard only: production cancellation must finish well before this deadline.
  const guard = setTimeout(() => child.kill("SIGKILL"), 5000);
  try {
    const result = await exited;
    assert.equal(sent, true, stderr);
    assert.equal(result.signal, null, `Session was killed instead of cleaning up: ${stderr}`);
    return { ...result, stderr };
  } finally {
    clearTimeout(timer);
    clearTimeout(guard);
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  for (const phase of ["waiting", "command", "ui"]) {
    test(`${signal} during ${phase} restores settings, stops commands, and releases the lock`, async (t) => {
      const { dataFile, original } = fixture(t);
      const result = await interruptSession(t, dataFile, phase, signal);
      assert.equal(result.code, signal === "SIGINT" ? 130 : 143, result.stderr);
      assert.deepEqual(readFileSync(dataFile), original);
      assert.equal(readFileSync(`${dataFile}.reloaded`, "utf8"), "restored");
      assert.equal(existsSync(`${dataFile}.qa-lock`), false);
      if (phase === "command") {
        const pid = Number(readFileSync(`${dataFile}.child-pid`, "utf8"));
        assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
      }
      if (phase === "ui") assert.deepEqual(JSON.parse(readFileSync(`${dataFile}.ui`, "utf8")), { open: false, mode: "dark", patched: false });
    });
  }
}

test("interruption removes settings when the original file did not exist", async (t) => {
  const { dataFile } = fixture(t);
  rmSync(dataFile);
  const result = await interruptSession(t, dataFile, "waiting", "SIGINT");
  assert.equal(result.code, 130, result.stderr);
  assert.equal(existsSync(dataFile), false);
  assert.equal(existsSync(`${dataFile}.qa-lock`), false);
});

test("interrupted preflight leaves settings untouched without creating a lock or reloading", async (t) => {
  const { dataFile, original } = fixture(t);
  const result = await interruptSession(t, dataFile, "preflight", "SIGTERM");
  assert.equal(result.code, 143, result.stderr);
  assert.deepEqual(readFileSync(dataFile), original);
  assert.equal(existsSync(`${dataFile}.qa-lock`), false);
  assert.equal(existsSync(`${dataFile}.reloaded`), false);
});

test("repeated signals during cleanup still finish reload and release the lock", async (t) => {
  const { dataFile, original } = fixture(t);
  const result = await interruptSession(t, dataFile, "cleanup", "SIGINT", "SIGTERM");
  assert.equal(result.code, 130, result.stderr);
  assert.deepEqual(readFileSync(dataFile), original);
  assert.equal(existsSync(`${dataFile}.qa-lock`), false);
});

test("interruption retains recovery data when disk restoration fails", async (t) => {
  const { dataFile, original } = fixture(t);
  const result = await interruptSession(t, dataFile, "restore-failure", "SIGINT");
  assert.equal(result.code, 1, result.stderr);
  assert.match(result.stderr, /Recovery backup retained/);
  const { backupDir } = JSON.parse(readFileSync(`${dataFile}.qa-lock`, "utf8"));
  t.after(() => rmSync(backupDir, { recursive: true, force: true }));
  assert.deepEqual(readFileSync(path.join(backupDir, "data.json")), original);
  assert.equal(existsSync(`${dataFile}.reloaded`), false);
});

test("an already-cancelled command does not start", async (t) => {
  const { dataFile, original } = fixture(t);
  const cancellation = new AbortController();
  const reason = new Error("cancelled before launch");
  cancellation.abort(reason);
  await assert.rejects(runCommand(process.execPath, ["-e", `require('node:fs').writeFileSync(${JSON.stringify(dataFile)}, 'changed')`], {
    signal: cancellation.signal,
  }), (error) => error === reason);
  assert.deepEqual(readFileSync(dataFile), original);
});
