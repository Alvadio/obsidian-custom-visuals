/** Fold-reveal observers are independent of the sidebar and preset lifecycle. */
export class UnfoldAnimation {
  private activeUnfoldObserver: MutationObserver | null = null;
  private activeUnfoldTimer: { win: Window; id: number } | null = null;

  constructor(private readonly duration: () => number) { }

  pointerDown(event: PointerEvent) {
    if (this.duration() <= 0 || !event.target || !("closest" in event.target)) return;
    const trigger = (event.target as Element).closest(".cm-content .collapse-indicator.is-collapsed, .cm-content .cm-foldPlaceholder");
    const cmContent = trigger?.closest(".cm-content");
    const win = cmContent?.ownerDocument.defaultView;
    if (!cmContent || !win || win.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    this.stopUnfoldObserver();
    let scheduledCleanup = false;
    const observer = new MutationObserver((mutations) => {
      let addedAny = false;
      for (const mutation of mutations) {
        for (const node of Array.from(mutation.addedNodes)) {
          if (!node.instanceOf(HTMLElement) || !node.classList.contains("cm-line")) continue;
          node.classList.add("cv-unfold-line");
          node.addEventListener("animationend", () => node.classList.remove("cv-unfold-line"), { once: true });
          win.setTimeout(() => node.classList.remove("cv-unfold-line"), this.duration() + 100);
          addedAny = true;
        }
      }
      if (addedAny && !scheduledCleanup) {
        scheduledCleanup = true;
        win.requestAnimationFrame(() => this.stopUnfoldObserver());
      }
    });
    this.activeUnfoldObserver = observer;
    observer.observe(cmContent, { childList: true });
    this.activeUnfoldTimer = { win, id: win.setTimeout(() => this.stopUnfoldObserver(), 500) };
  }

  private stopUnfoldObserver() {
    this.activeUnfoldObserver?.disconnect();
    this.activeUnfoldObserver = null;
    if (this.activeUnfoldTimer !== null) {
      this.activeUnfoldTimer.win.clearTimeout(this.activeUnfoldTimer.id);
      this.activeUnfoldTimer = null;
    }
  }

  dispose() { this.stopUnfoldObserver(); }
}
