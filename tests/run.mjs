import { build } from "esbuild";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const tests = path.dirname(fileURLToPath(import.meta.url));
const output = await mkdtemp(path.join(tmpdir(), "custom-visuals-tests-"));
try {
  const files = await readdir(tests);
  const entries = files.filter((name) => name.endsWith(".test.ts"));
  const nativeEntries = files.filter((name) => name.endsWith(".test.mjs")).map((name) => path.join(tests, name));
  const qaTests = path.resolve(tests, "../qa/tests");
  nativeEntries.push(...(await readdir(qaTests)).filter((name) => name.endsWith(".test.mjs")).map((name) => path.join(qaTests, name)));
  await build({
    entryPoints: entries.map((name) => path.join(tests, name)),
    bundle: true,
    platform: "node",
    format: "cjs",
    outdir: output,
    outExtension: { ".js": ".cjs" },
    plugins: [{
      name: "controller-ui-boundary",
      setup(build) {
        // Controller tests exercise real state, persistence, and styling without
        // loading React or Obsidian's view runtime. Only the UI boundary is replaced.
        build.onResolve({ filter: /sidebar\/view$/ }, (args) => {
          if (path.resolve(args.resolveDir, args.path) === path.resolve(tests, "../sidebar/view")) {
            return { path: path.join(tests, "support/sidebar-view.ts") };
          }
        });
        build.onResolve({ filter: /^obsidian$/ }, () => ({ path: path.join(tests, "support/obsidian.ts") }));
        build.onResolve({ filter: /ui\/controls$/ }, (args) => {
          if (path.resolve(args.resolveDir, args.path) === path.resolve(tests, "../ui/controls")) {
            return { path: path.join(tests, "support/controls.ts") };
          }
        });
      },
    }],
  });
  const result = spawnSync(process.execPath, ["--test",
    ...entries.map((name) => path.join(output, name.replace(/\.ts$/, ".cjs"))),
    ...nativeEntries,
  ], { stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await rm(output, { recursive: true, force: true });
}
