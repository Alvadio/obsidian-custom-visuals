import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync, renameSync, rmSync, watch, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pluginDir = path.dirname(fileURLToPath(import.meta.url));
const defaultSourceDir = path.join(pluginDir, "styles");
const defaultOutputFile = path.join(pluginDir, "styles.css");

function cssFiles(dir, prefix = "") {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const name = prefix + entry.name;
    if (entry.isDirectory()) return cssFiles(path.join(dir, entry.name), `${name}/`);
    return entry.isFile() && name.endsWith(".css") ? [name] : [];
  });
}

/** Assemble exact bytes, in manifest order, without changing the CSS cascade. */
export function renderStyles({ sourceDir = defaultSourceDir } = {}) {
  const manifestFile = path.join(sourceDir, "manifest.json");
  let sources;
  try {
    sources = JSON.parse(readFileSync(manifestFile, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read stylesheet manifest ${manifestFile}: ${error.message}`, { cause: error });
  }
  if (!Array.isArray(sources) || sources.length === 0 || sources.some((name) =>
    typeof name !== "string" || !name.endsWith(".css") || name.includes("\\") ||
    path.posix.isAbsolute(name) || name.startsWith("../") || path.posix.normalize(name) !== name
  )) {
    throw new Error("Stylesheet manifest must be a nonempty array of relative CSS paths.");
  }
  if (new Set(sources).size !== sources.length) {
    throw new Error("Stylesheet manifest contains duplicate entries.");
  }

  const available = new Set(cssFiles(sourceDir));
  const missing = sources.filter((name) => !available.has(name));
  const listed = new Set(sources);
  const omitted = [...available].filter((name) => !listed.has(name));
  if (missing.length || omitted.length) {
    throw new Error([
      missing.length ? `Missing stylesheet sources: ${missing.join(", ")}.` : "",
      omitted.length ? `Unlisted stylesheet sources: ${omitted.join(", ")}.` : "",
    ].filter(Boolean).join(" "));
  }
  return Buffer.concat(sources.map((name) => readFileSync(path.join(sourceDir, name))));
}

function currentOutput(outputFile) {
  try {
    return readFileSync(outputFile);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/** Write only a complete, changed assembly; failed builds keep the previous output. */
export function buildStyles({ sourceDir = defaultSourceDir, outputFile = defaultOutputFile } = {}) {
  const content = renderStyles({ sourceDir });
  if (currentOutput(outputFile)?.equals(content)) return false;

  const temporaryFile = `${outputFile}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporaryFile, content);
    renameSync(temporaryFile, outputFile);
  } finally {
    rmSync(temporaryFile, { force: true });
  }
  return true;
}

/** Read-only freshness check for tests, QA, and release validation. */
export function checkStyles({ sourceDir = defaultSourceDir, outputFile = defaultOutputFile } = {}) {
  if (!currentOutput(outputFile)?.equals(renderStyles({ sourceDir }))) {
    throw new Error(`${outputFile} is missing or stale. Run npm run build:styles.`);
  }
}

export function watchStyles({
  sourceDir = defaultSourceDir,
  outputFile = defaultOutputFile,
  debounceMs = 50,
  onBuild = (changed) => { if (changed) console.info("[styles] Rebuilt styles.css"); },
  onError = (error) => console.error(`[styles] ${error.message}`),
} = {}) {
  let timer;
  const rebuild = () => {
    // Assembly is synchronous, so watcher callbacks cannot overlap writes.
    try {
      onBuild(buildStyles({ sourceDir, outputFile }));
    } catch (error) {
      onError(error);
    }
  };
  const watcher = watch(sourceDir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(rebuild, debounceMs);
  });
  watcher.on("error", onError);
  rebuild();
  return () => {
    clearTimeout(timer);
    watcher.close();
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length === 1 && args[0] === "--check") {
      checkStyles();
      console.info("[styles] styles.css is up to date");
    } else if (args.length === 0) {
      console.info(buildStyles() ? "[styles] Rebuilt styles.css" : "[styles] styles.css is up to date");
    } else {
      throw new Error("Usage: node build-styles.mjs [--check]");
    }
  } catch (error) {
    console.error(`[styles] ${error.message}`);
    process.exitCode = 1;
  }
}
