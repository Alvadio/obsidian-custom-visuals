import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { buildStyles, checkStyles, renderStyles, watchStyles } from "../build-styles.mjs";

function fixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), "cv-styles-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sourceDir = path.join(root, "styles");
  const outputFile = path.join(root, "styles.css");
  mkdirSync(path.join(sourceDir, "ui"), { recursive: true });
  const source = (name, content) => writeFileSync(path.join(sourceDir, name), content);
  const manifest = (entries) => source("manifest.json", JSON.stringify(entries));
  source("base.css", "/* é */\r\n.cv-panel { color: red; }\r\n");
  source("ui/controls.css", ".cv-panel { color: blue; }");
  manifest(["base.css", "ui/controls.css"]);
  return { root, sourceDir, outputFile, source, manifest };
}

async function eventually(condition, message) {
  const deadline = Date.now() + 3000;
  while (!condition()) {
    if (Date.now() >= deadline) assert.fail(message);
    await delay(15);
  }
}

test("release stylesheet exactly matches the ordered source assembly", () => {
  assert.doesNotThrow(() => checkStyles());
  assert.deepEqual(renderStyles(), readFileSync(new URL("../styles.css", import.meta.url)));
});

test("assembly preserves exact bytes and follows manifest order rather than filenames", (t) => {
  const options = fixture(t);
  assert.deepEqual(renderStyles(options), Buffer.concat([
    readFileSync(path.join(options.sourceDir, "base.css")),
    readFileSync(path.join(options.sourceDir, "ui/controls.css")),
  ]));
  options.manifest(["ui/controls.css", "base.css"]);
  assert.equal(renderStyles(options).toString(), ".cv-panel { color: blue; }/* é */\r\n.cv-panel { color: red; }\r\n");
});

test("a missing release stylesheet fails the read-only check and can be built", (t) => {
  const options = fixture(t);
  assert.throws(() => checkStyles(options), /missing or stale/);
  assert.equal(buildStyles(options), true);
  assert.doesNotThrow(() => checkStyles(options));
});

test("unchanged builds and freshness checks do not rewrite the release file", (t) => {
  const options = fixture(t);
  buildStyles(options);
  const sentinel = new Date("2000-01-01T00:00:00Z");
  utimesSync(options.outputFile, sentinel, sentinel);
  assert.equal(buildStyles(options), false);
  checkStyles(options);
  assert.equal(statSync(options.outputFile).mtimeMs, sentinel.getTime());
});

test("stale-output checks fail without writing; rebuilding updates the output", (t) => {
  const options = fixture(t);
  buildStyles(options);
  const previous = readFileSync(options.outputFile);
  options.source("base.css", "body { color: green; }\n");
  assert.throws(() => checkStyles(options), /Run npm run build:styles/);
  assert.deepEqual(readFileSync(options.outputFile), previous);
  assert.equal(buildStyles(options), true);
  assert.deepEqual(readFileSync(options.outputFile), renderStyles(options));
  assert.deepEqual(readdirSync(options.root).sort(), ["styles", "styles.css"]);
});

for (const scenario of [
  { name: "missing sources", change: (f) => f.manifest(["base.css", "ui/controls.css", "missing.css"]), error: /Missing stylesheet sources: missing\.css/ },
  { name: "unlisted sources", change: (f) => f.source("extra.css", "p {}"), error: /Unlisted stylesheet sources: extra\.css/ },
  { name: "duplicate entries", change: (f) => f.manifest(["base.css", "ui/controls.css", "base.css"]), error: /duplicate entries/ },
  { name: "invalid JSON", change: (f) => f.source("manifest.json", "["), error: /Cannot read stylesheet manifest/ },
  { name: "invalid manifest shape", change: (f) => f.manifest({ files: [] }), error: /nonempty array/ },
  { name: "paths outside the source directory", change: (f) => f.manifest(["../styles.css"]), error: /relative CSS paths/ },
]) {
  test(`invalid builds report ${scenario.name} and preserve the last successful output`, (t) => {
    const options = fixture(t);
    buildStyles(options);
    const previous = readFileSync(options.outputFile);
    scenario.change(options);
    assert.throws(() => buildStyles(options), scenario.error);
    assert.deepEqual(readFileSync(options.outputFile), previous);
    assert.deepEqual(readdirSync(options.root).sort(), ["styles", "styles.css"]);
  });
}

test("watch mode rebuilds nested CSS and manifest edits, then stops cleanly", async (t) => {
  const options = fixture(t);
  const errors = [];
  const stop = watchStyles({ ...options, onBuild: () => {}, onError: (error) => errors.push(error) });
  t.after(stop);
  options.source("ui/controls.css", ".cv-panel { color: green; }\n");
  await eventually(() => readFileSync(options.outputFile).equals(renderStyles(options)), "Nested CSS edit was not rebuilt");
  options.manifest(["ui/controls.css", "base.css"]);
  await eventually(() => readFileSync(options.outputFile).equals(renderStyles(options)), "Manifest reorder was not rebuilt");
  stop();
  const previous = readFileSync(options.outputFile);
  options.source("base.css", "body {}\n");
  await delay(150);
  assert.deepEqual(readFileSync(options.outputFile), previous);
  assert.deepEqual(errors, []);
});

test("watch mode keeps the last output on errors and recovers when the manifest is fixed", async (t) => {
  const options = fixture(t);
  const errors = [];
  const stop = watchStyles({ ...options, onBuild: () => {}, onError: (error) => errors.push(error) });
  t.after(stop);
  const previous = readFileSync(options.outputFile);
  options.source("manifest.json", "[");
  await eventually(() => errors.length > 0, "Manifest error was not reported");
  assert.deepEqual(readFileSync(options.outputFile), previous);
  options.source("added.css", "a { color: purple; }\n");
  options.manifest(["base.css", "ui/controls.css", "added.css"]);
  await eventually(() => readFileSync(options.outputFile).equals(renderStyles(options)), "Watcher did not recover after manifest repair");
});
