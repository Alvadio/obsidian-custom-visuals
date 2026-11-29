import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const bundle = await build({
  entryPoints: [fileURLToPath(new URL("./fixture.jsx", import.meta.url))],
  bundle: true, write: false, format: "esm", jsx: "automatic",
  // Only Obsidian's icon API is substituted; React and production controls stay real.
  alias: { obsidian: fileURLToPath(new URL("../support/obsidian.ts", import.meta.url)) },
});
const styles = await readFile(new URL("../../styles.css", import.meta.url));
const html = `<!doctype html><html><head><link rel="stylesheet" href="/styles.css">
<style>
:root { --interactive-accent:#7755cc; --background-primary:#fff; --background-secondary:#eee;
--text-normal:#222; --text-muted:#666; --background-modifier-border:#aaa; font:16px sans-serif; }
body { margin:24px; } .cv-panel { width:440px; } section { margin-block:24px; }
</style></head><body class="theme-light"><main id="root" class="cv-panel"></main>
<script type="module" src="/fixture.js"></script></body></html>`;
createServer((request, response) => {
  const resource = request.url === "/fixture.js" ? ["text/javascript", bundle.outputFiles[0].contents]
    : request.url === "/styles.css" ? ["text/css", styles] : ["text/html", html];
  response.writeHead(200, { "Content-Type": resource[0] });
  response.end(resource[1]);
}).listen(4178, "127.0.0.1");
