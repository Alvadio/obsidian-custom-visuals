import esbuild from "esbuild";
import fs from "fs";
import process from "process";
import { disableReactScriptResources } from "./disable-react-script-resources.mjs";
import { buildStyles, watchStyles } from "./build-styles.mjs";

const prod = process.argv[2] === "production";
if (prod) buildStyles();
const thirdPartyLicenses = prod
  ? fs
      .readFileSync(new URL("./THIRD_PARTY_LICENSES.md", import.meta.url), "utf8")
      .trim()
      .replaceAll("*/", "*\\/")
  : "";

const context = await esbuild.context({
  entryPoints: ["main.ts"],
  bundle: true,
  plugins: [disableReactScriptResources],
  external: ["obsidian", "electron", "@codemirror/*"],
  format: "cjs",
  target: "es2020",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  minify: prod,
  define: { "process.env.NODE_ENV": JSON.stringify(prod ? "production" : "development") },
  footer: prod ? { js: `/*!\n${thirdPartyLicenses}\n*/` } : undefined,
  outfile: "main.js",
});

if (prod) {
  await context.rebuild();
  process.exit(0);
} else {
  const stopStyles = watchStyles();
  const stop = async () => {
    stopStyles();
    await context.dispose();
    process.exit(0);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  await context.watch();
}
