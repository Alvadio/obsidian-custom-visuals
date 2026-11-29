import { ItemView, WorkspaceLeaf } from "obsidian";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import type { CustomVisualsController } from "../controller";
import { VIEW_TYPE_CUSTOM_VISUALS, DEFAULT_OPEN_SECTIONS } from "../defaults";
import type { ColorMode } from "../types";
import { paletteKey } from "../presets/identifiers";
import { createControlBuilders } from "./controls";
import { createControlPortals } from "./control-portals";
import { renderHeader } from "./header";
import { renderPresetPicker } from "./preset-picker";
import { renderColorsSection, renderTypographySection, renderLayoutSection, renderTablesSection } from "./sections";

export class CustomVisualsSidePanelView extends ItemView {
  private static nextPanelId = 0;
  private readonly panelId = `cv-panel-${CustomVisualsSidePanelView.nextPanelId++}`;
  controller: CustomVisualsController;
  private controlsRoot: Root | null = null;
  private updatePresetPicker: (() => void) | null = null;
  private stopSectionReveal: (() => void) | null = null;
  private stopStickySync: (() => void) | null = null;
  private openSections = { ...DEFAULT_OPEN_SECTIONS };
  private renderedPreset: string | null = null;

  sectionState() {
    return { ...this.openSections };
  }

  resetSectionContext() {
    this.renderedPreset = null;
  }

  constructor(leaf: WorkspaceLeaf, controller: CustomVisualsController) {
    super(leaf);
    this.controller = controller;
  }

  getViewType(): string {
    return VIEW_TYPE_CUSTOM_VISUALS;
  }

  getDisplayText(): string {
    return "Custom Visuals";
  }

  getIcon(): string {
    return "swatch-book";
  }

  async onOpen() {
    this.controlsRoot = createRoot(this.contentEl.ownerDocument.adoptNode(createDiv()));
    this.render();
  }

  async onClose() {
    this.stopSectionReveal?.();
    this.stopStickySync?.();
    this.controlsRoot?.unmount();
    this.controlsRoot = null;
    this.updatePresetPicker = null;
  }

  syncPresetPreview() {
    this.updatePresetPicker?.();
    const preview = this.contentEl.querySelector<HTMLElement>(".cv-panel-preset-preview");
    const header = this.contentEl.querySelector<HTMLElement>(".cv-panel-preset-picker");
    if (preview) this.controller.updatePresetPreview(preview);
    if (!header) return;

    const modified = Object.keys(this.controller.currentDraft()).length > 0;
    header.toggleAttribute("data-modified", modified);
    const status = header.querySelector<HTMLElement>(".cv-panel-preset-status");
    const save = header.querySelector<HTMLButtonElement>(".cv-panel-preset-save");
    if (save) save.hidden = !modified;
    if (status) {
      const text = modified ? "Preset modified" : "";
      if (status.textContent !== text) status.setText(text);
    }
  }

  private revealElement(target: HTMLElement, stickyHeader: HTMLElement) {
    this.stopSectionReveal?.();
    const pane = this.contentEl;
    const view = pane.ownerDocument.defaultView;
    if (!view) return;

    const bottomPadding = Number.parseFloat(view.getComputedStyle(pane).paddingBlockEnd) || 0;
    const parentSummary = target.closest(".cv-panel-disclosure")?.firstElementChild;
    const reveal = () => {
      const bounds = target.getBoundingClientRect();
      const visibleBottom = pane.getBoundingClientRect().top + pane.clientTop + pane.clientHeight - bottomPadding;
      let visibleTop = stickyHeader.getBoundingClientRect().bottom;
      if (parentSummary?.matches("summary") && !target.contains(parentSummary)) {
        visibleTop = Math.max(visibleTop, parentSummary.getBoundingClientRect().bottom);
      }
      const spaceAbove = bounds.top - visibleTop;
      const shift = Math.min(bounds.bottom - visibleBottom, spaceAbove);
      if (shift > 0) pane.scrollTop += shift;
    };

    reveal();
    // Follow the disclosure as it grows, then leave scrolling under the user's control.
    if (this.controller.settings.foldDuration <= 0 || view.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new ResizeObserver(reveal);
    const timeout = view.setTimeout(() => {
      reveal();
      this.stopSectionReveal?.();
    }, this.controller.settings.foldDuration + 50);
    observer.observe(target);
    this.stopSectionReveal = () => {
      observer.disconnect();
      view.clearTimeout(timeout);
      this.stopSectionReveal = null;
    };
  }

  render() {
    const root = this.controlsRoot;
    if (!root) return;

    this.stopSectionReveal?.();
    this.stopStickySync?.();
    this.updatePresetPicker = null;
    const container = this.contentEl;
    const scrollTop = container.scrollTop;
    // Dispose the previous controls (including open select popups) before removing their hosts.
    flushSync(() => root.render(null));
    container.empty();
    container.addClass("cv-panel");
    const controls = createControlPortals(root);
    let stickyPreset!: HTMLElement;
    const syncStickyOffset = () => {
      if (stickyPreset) container.style.setProperty("--cv-sticky-offset", `${stickyPreset.offsetHeight}px`);
    };
    const mountControl = controls.mount;
    const finishRender = () => {
      flushSync(() => controls.render());
      syncStickyOffset();
      const observer = new ResizeObserver(syncStickyOffset);
      observer.observe(stickyPreset);
      this.stopStickySync = () => {
        observer.disconnect();
        this.stopStickySync = null;
      };
      container.scrollTop = scrollTop;
    };

    this.controller.ensureThemeBaseline();
    const s = this.controller.settings;
    container.style.setProperty("--cv-fold-duration", `${s.foldDuration}ms`);
    const d = this.controller.currentBaseline();
    const isDark = this.contentEl.ownerDocument.body.classList.contains("theme-dark");
    const modeKey: ColorMode = isDark ? "dark" : "light";
    const selectedPreset = s[paletteKey(modeKey)];
    if (selectedPreset !== this.renderedPreset) {
      this.openSections = { ...DEFAULT_OPEN_SECTIONS, ...this.controller.editorState(selectedPreset)?.sections };
      this.renderedPreset = selectedPreset;
    }

    renderHeader(container, this.panelId, isDark, this.controller);
    const builders = createControlBuilders({
      controller: this.controller, container, panelId: this.panelId, modeKey,
      openSections: this.openSections, mountControl,
      stickyPreset: () => stickyPreset,
      revealElement: (target, header) => this.revealElement(target, header),
      stopSectionReveal: () => this.stopSectionReveal?.(),
      render: () => this.render(),
    });
    const picker = renderPresetPicker({
      container, modeKey, selectedPreset, controller: this.controller,
      appendSettingIcon: builders.appendSettingIcon, mountControl,
    });
    stickyPreset = picker.stickyPreset;
    this.updatePresetPicker = picker.updatePresetPicker;
    this.syncPresetPreview();

    const overrideCard = container.createDiv({ cls: "cv-panel-card cv-panel-edit-preset" });
    builders.addToggleRow(
      overrideCard,
      "Edit preset",
      () => s.useOverrides,
      (v) => (s.useOverrides = v),
      true
    );

    if (!s.useOverrides) {
      finishRender();
      return;
    }

    const sectionContext = { controller: this.controller, settings: s, baseline: d, modeKey, builders };
    renderColorsSection(sectionContext);
    renderTypographySection(sectionContext);
    renderLayoutSection(sectionContext);
    renderTablesSection(sectionContext);

    finishRender();
  }
}
