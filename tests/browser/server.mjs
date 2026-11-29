import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { basename } from "node:path";
import { build } from "esbuild";

const bundle = await build({
  entryPoints: {
    fixture: fileURLToPath(new URL("./fixture.jsx", import.meta.url)),
    editor: fileURLToPath(new URL("./editor-fixture.js", import.meta.url)),
  },
  outdir: "browser-fixtures",
  bundle: true, write: false, format: "esm", jsx: "automatic",
  // Only Obsidian's icon API is substituted; React and production controls stay real.
  alias: { obsidian: fileURLToPath(new URL("../support/obsidian.ts", import.meta.url)) },
});
const styles = await readFile(new URL("../../styles.css", import.meta.url));
const scripts = new Map(bundle.outputFiles.map((file) => [`/${basename(file.path)}`, file.contents]));
const editorHtml = `<!doctype html><html><head><link rel="stylesheet" href="/styles.css">
<style>
body { font:16px sans-serif; --theme-indent:20px; --theme-code-size:0.8em; }
.cm-content { width:400px; }
.HyperMD-header .cm-header-2 { font-size:inherit !important; }
</style></head><body class="theme-light cv-first-line-indent">
<div class="markdown-rendered" id="reading">
<p id="paragraph">First line of a paragraph.</p>
<h2 id="reading-code">Heading with <code>code</code></h2><h2 id="reading-plain">Plain heading</h2>
</div>
<div class="markdown-source-view mod-cm6 cm-s-obsidian"><div class="cm-content" id="editor">
<div id="quote" class="cm-line HyperMD-quote" style="padding-inline-start:40px;text-indent:-40px"><span class="cm-formatting cm-formatting-quote cm-quote">&gt; </span><span class="cm-quote">Quote text</span></div>
<div id="empty-quote" class="cm-line HyperMD-quote"><span class="cm-formatting cm-formatting-quote cm-quote">&gt; </span></div>
<div id="border-quote" class="cm-line HyperMD-quote"><span class="cm-quote cm-blockquote-border">&gt; </span></div>
<div id="editor-code" class="cm-line HyperMD-header"><span class="cm-header cm-header-2">Heading </span><span class="cm-header cm-header-2 cm-inline-code">code</span></div>
</div></div><script type="module" src="/editor.js"></script></body></html>`;
const html = `<!doctype html><html><head><link rel="stylesheet" href="/styles.css">
<style>
:root { --interactive-accent:#7755cc; --background-primary:#fff; --background-secondary:#eee;
--text-normal:#222; --text-muted:#666; --background-modifier-border:#aaa; font:16px sans-serif; }
body { margin:24px; } .cv-panel { width:440px; } section { margin-block:24px; }
</style></head><body class="theme-light"><main id="root" class="cv-panel"></main>
<script type="module" src="/fixture.js"></script></body></html>`;
createServer((request, response) => {
  const resource = scripts.has(request.url) ? ["text/javascript", scripts.get(request.url)]
    : request.url === "/styles.css" ? ["text/css", styles] : ["text/html", request.url === "/editor" ? editorHtml : html];
  response.writeHead(200, { "Content-Type": resource[0] });
  response.end(resource[1]);
}).listen(4178, "127.0.0.1");
