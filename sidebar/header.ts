import { Modal, setIcon } from "obsidian";
import type { CustomVisualsController } from "../controller";

export function renderHeader(container: HTMLElement, panelId: string, isDark: boolean, controller: CustomVisualsController) {
  // Header with Light/Dark segmented toggle and Reset button
  const header = container.createDiv({ cls: "cv-panel-header" });
  header.createSpan({ cls: "cv-panel-title", text: "Custom Visuals" });

  const headerActions = header.createDiv({ cls: "cv-panel-header-actions" });
  const modeToggle = headerActions.createDiv({
    cls: "cv-panel-mode-toggle",
    attr: { role: "group", "aria-label": "Color scheme" },
  });
  for (const [mode, icon, label] of [
    ["light", "sun", "Light"],
    ["dark", "moon", "Dark"],
  ] as const) {
    const active = (mode === "dark") === isDark;
    const btn = modeToggle.createEl("button", {
      cls: `cv-panel-mode-btn${active ? " is-active" : ""}`,
      attr: {
        type: "button",
        "aria-label": active ? `${label} mode` : `Switch to ${label.toLowerCase()} mode`,
        "aria-pressed": String(active),
      },
    });
    setIcon(btn.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } }), icon);
    btn.addEventListener("click", () => {
      if (!active) controller.setColorScheme(mode);
    });
  }

  const resetAllBtn = headerActions.createEl("button", {
    cls: "cv-panel-icon-btn",
    attr: {
      type: "button",
      "aria-label": "Reset all settings to defaults",
    },
  });
  setIcon(resetAllBtn.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } }), "rotate-ccw");
  resetAllBtn.createSpan({ cls: "cv-panel-reset-label", text: "Reset" });
  const resetPopover = header.createDiv({
    cls: "cv-panel-reset-popover",
    attr: { popover: "auto", role: "dialog", "aria-label": "Reset Custom Visuals" },
  });
  resetPopover.id = `${panelId}-reset`;

  const renderResetPrompt = (parent: HTMLElement, close: () => void) => {
    parent.createSpan({ cls: "cv-panel-reset-title", text: "Reset all settings?" });
    parent.createEl("p", { text: "Preset selections, manual edits, and fold animation will return to their defaults. Your preset library is kept." });
    const actions = parent.createDiv({ cls: "cv-panel-reset-actions" });
    const cancel = actions.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancel.setAttribute("autofocus", "");
    cancel.addEventListener("click", close);
    const confirm = actions.createEl("button", {
      cls: "mod-warning",
      text: "Reset all",
      attr: { type: "button" },
    });
    confirm.addEventListener("click", () => {
      close();
      void (async () => {
        await controller.resetAllSettings();
        container.querySelector<HTMLButtonElement>(".cv-panel-icon-btn")?.focus({ preventScroll: true });
      })();
    });
    return cancel;
  };

  if (typeof resetPopover.showPopover === "function") {
    resetAllBtn.setAttribute("popovertarget", resetPopover.id);
    // Use viewport coordinates so the panel can extend beyond a narrow sidebar.
    resetAllBtn.addEventListener("click", () => {
      const bounds = resetAllBtn.getBoundingClientRect();
      const viewportWidth = container.ownerDocument.documentElement.clientWidth;
      const right = Math.min(viewportWidth - 280, viewportWidth - bounds.right);
      resetPopover.style.setProperty("--cv-popover-right", `${Math.max(8, right)}px`);
      resetPopover.style.setProperty("--cv-popover-top", `${bounds.bottom + 6}px`);
    });
    renderResetPrompt(resetPopover, () => {
      resetPopover.hidePopover();
      resetAllBtn.focus({ preventScroll: true });
    });
  } else {
    resetPopover.remove();
    resetAllBtn.addEventListener("click", () => {
      const modal = new Modal(controller.app);
      modal.contentEl.addClass("cv-panel-reset-modal");
      const cancel = renderResetPrompt(modal.contentEl, () => modal.close());
      modal.open();
      cancel.focus();
    });
  }

}
