import { type EditorView } from "@codemirror/view";
import { clearContentFlags, HEADING_CODE_CLASS, QUOTE_CONTENT_CLASS, QUOTE_TEXT_CLASS, setContentFlag } from "../styling/content-flags";

const quoteLine = ".cm-line.HyperMD-quote";
const markerInset = "--cv-quote-marker-inset";
const headingLine = ".cm-line.HyperMD-header";

interface LineMeasurements {
  quotes: { line: HTMLElement; inset: string; content: boolean; text: boolean }[];
  headings: { line: HTMLElement; code: boolean }[];
}

/** Batches quote geometry and content flags for the editor's mounted lines. */
export class EditorLineStyles {
  private readonly observer: MutationObserver;
  private disposed = false;
  private readonly measure = {
    key: this,
    read: (view: EditorView): LineMeasurements => ({
      quotes: Array.from(view.contentDOM.querySelectorAll<HTMLElement>(quoteLine), (line) => {
        let width = 0;
        line.querySelectorAll(":scope > :is(.cm-formatting-quote, .cm-blockquote-border)").forEach((marker) => {
          width += marker.getBoundingClientRect().width;
        });
        return { line, inset: `${width}px`,
          content: Boolean(line.querySelector(":scope > span.cm-quote:not(.cm-formatting, .cm-blockquote-border)")),
          text: Boolean(line.querySelector(":scope > span.cm-quote:not(.cm-formatting)")),
        };
      }),
      headings: Array.from(view.contentDOM.querySelectorAll<HTMLElement>(headingLine), (line) => ({
        line, code: Boolean(line.querySelector(".cm-inline-code")),
      })),
    }),
    write: ({ quotes, headings }: LineMeasurements) => {
      if (this.disposed) return;
      for (const { line, inset, content, text } of quotes) {
        if (line.isConnected && line.style.getPropertyValue(markerInset) !== inset) {
          line.style.setProperty(markerInset, inset);
        }
        if (line.isConnected) {
          setContentFlag(line, QUOTE_CONTENT_CLASS, content);
          setContentFlag(line, QUOTE_TEXT_CLASS, text);
        }
      }
      for (const { line, code } of headings) if (line.isConnected) setContentFlag(line, HEADING_CODE_CLASS, code);
    },
  };

  constructor(private readonly view: EditorView) {
    const { contentDOM } = view;
    const body = contentDOM.ownerDocument.body;
    this.observer = new MutationObserver((records) => {
      if (records.some(({ target }) =>
        target === body || target === contentDOM ||
        (target.nodeType === Node.ELEMENT_NODE && (target as Element).closest(`${quoteLine}, ${headingLine}`))
      )) {
        view.requestMeasure(this.measure);
      }
    });
    this.observer.observe(contentDOM, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["style", "class"],
    });
    this.observer.observe(body, { attributes: true, attributeFilter: ["style", "class"] });
    view.requestMeasure(this.measure);
  }

  destroy() {
    this.disposed = true;
    this.observer.disconnect();
    clearContentFlags(this.view.contentDOM);
    this.view.contentDOM.querySelectorAll<HTMLElement>(`[style*="${markerInset}"]`).forEach((line) => {
      line.style.removeProperty(markerInset);
    });
  }
}
