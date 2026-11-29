import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

const blankLine = Decoration.line({ class: "cv-blank-line" });
const leadingSpace = Decoration.line({ class: "cv-leading-space" });

function paragraphLines(view: EditorView): DecorationSet {
  const ranges = [];
  let previousLineStart = -1;
  for (const { from, to } of view.visibleRanges) {
    for (let line = view.state.doc.lineAt(from); line.from <= to; line = view.state.doc.lineAt(line.to + 1)) {
      if (line.from > previousLineStart) {
        if (/^[\t ]*$/.test(line.text)) ranges.push(blankLine.range(line.from));
        if (/^[\t ]/.test(line.text)) ranges.push(leadingSpace.range(line.from));
        previousLineStart = line.from;
      }
      if (line.to >= to) break;
    }
  }
  return Decoration.set(ranges);
}

export const paragraphIndent = ViewPlugin.fromClass(class {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = paragraphLines(view);
  }

  update(update: ViewUpdate) {
    if (update.docChanged || update.viewportChanged) {
      this.decorations = paragraphLines(update.view);
    }
  }
}, { decorations: (plugin) => plugin.decorations });
