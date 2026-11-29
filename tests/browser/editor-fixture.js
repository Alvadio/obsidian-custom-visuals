import { EditorLineStyles } from "../../editor/line-styles";
import { clearContentFlags, markHeadingsWithCode } from "../../styling/content-flags";

const contentDOM = document.getElementById("editor");
const view = { contentDOM, requestMeasure(measure) {
  requestAnimationFrame(() => measure.write(measure.read(view)));
} };
const editor = new EditorLineStyles(view);
markHeadingsWithCode(document.getElementById("reading"));
// Browser-only lifecycle boundary; production owns these through CodeMirror/Obsidian.
window.editorFixture = {
  destroy: () => editor.destroy(),
  clearReading: () => clearContentFlags(document.getElementById("reading")),
  processReading: () => markHeadingsWithCode(document.getElementById("reading")),
};
