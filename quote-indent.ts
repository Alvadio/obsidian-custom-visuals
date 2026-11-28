import { type EditorView } from "@codemirror/view";

const quoteLine = ".cm-line.HyperMD-quote";
const markerInset = "--cv-quote-marker-inset";

export class QuoteIndent {
  private readonly observer: MutationObserver;
  private readonly measure = {
    key: this,
    read: (view: EditorView) => Array.from(view.contentDOM.querySelectorAll<HTMLElement>(quoteLine), (line) => {
      let width = 0;
      line.querySelectorAll(":scope > :is(.cm-formatting-quote, .cm-blockquote-border)").forEach((marker) => {
        width += marker.getBoundingClientRect().width;
      });
      return { line, inset: `${width}px` };
    }),
    write: (quotes: { line: HTMLElement; inset: string }[]) => {
      for (const { line, inset } of quotes) {
        if (line.isConnected && line.style.getPropertyValue(markerInset) !== inset) {
          line.style.setProperty(markerInset, inset);
        }
      }
    },
  };

  constructor(private readonly view: EditorView) {
    const { contentDOM } = view;
    const body = contentDOM.ownerDocument.body;
    this.observer = new MutationObserver((records) => {
      if (records.some(({ target }) =>
        target === body || target === contentDOM ||
        (target.nodeType === Node.ELEMENT_NODE && (target as Element).closest(quoteLine))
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
    this.observer.disconnect();
    this.view.contentDOM.querySelectorAll<HTMLElement>(`[style*="${markerInset}"]`).forEach((line) => {
      line.style.removeProperty(markerInset);
    });
  }
}
