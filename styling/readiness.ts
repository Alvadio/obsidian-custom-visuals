import type { CustomVisualsController } from "../controller";

/** Obsidian can load plugin styles after onload; retry until their tokens resolve. */
export function watchStylesReady(controller: CustomVisualsController): () => void {
  if (!controller.themeStylesReady) {
    const doc = controller.mainDocument();
    const win = doc.defaultView ?? activeWindow;
    let timerId: number | null = null;
    const stop = () => {
      headObserver.disconnect();
      if (timerId !== null) {
        win.clearTimeout(timerId);
        timerId = null;
      }
    };
    const check = () => {
      if (controller.syncWhenStylesReady()) stop();
    };
    const headObserver = new MutationObserver(check);
    headObserver.observe(doc.head, { childList: true, subtree: true });
    let attempts = 0;
    const poll = () => {
      if (controller.syncWhenStylesReady() || ++attempts >= 20) {
        stop();
        return;
      }
      timerId = win.setTimeout(poll, 50);
    };
    win.requestAnimationFrame(poll);
    return stop;
  }

  return () => { };
}
