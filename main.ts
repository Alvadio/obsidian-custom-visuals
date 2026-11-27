import { App, ItemView, Modal, Plugin, PluginSettingTab, Setting, WorkspaceLeaf, setIcon } from "obsidian";
import { LineHeightIcon, WidthIcon } from "@radix-ui/react-icons";
import { createElement, type ReactNode, type ReactPortal } from "react";
import { createPortal, flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { Select, SliderField, Switch } from "./ui/controls";


const VIEW_TYPE_CUSTOM_VISUALS = "custom-visuals-panel";

interface ThemedColor {
  light: string;
  dark: string;
}

interface CustomVisualsSettings {
  darkPalette: string;
  lightPalette: string;
  useOverrides: boolean;
  foldDuration: number;

  // Colors
  overrideStrong: ThemedColor;
  overrideEm: ThemedColor;
  overrideCode: ThemedColor;
  overrideCodeBg: ThemedColor;
  overrideLink: ThemedColor;
  overrideHeader: ThemedColor;

  // Typography
  overrideFontInterface: string;
  overrideFontText: string;
  overrideFontMonospace: string;
  overrideCodeSize: number;

  // Paragraphs & Reading Layout
  overridePSpacing: number;
  overrideIndent: number;
  overrideLinePadTop: number;
  overrideLinePadBottom: number;
  overrideLineHeight: number;
  overrideLineWidth: number;
  overrideFontSize: number;
  overrideTextAlign: string;
  overrideListSpacing: number;
  overrideSublistSpacing: number;
  overrideHeadingSpacing: number;
  overrideHeadingScale: number;
  overrideLinkStyle: string;

  // Tables
  tableAlignStyle: boolean;
  tableCellHalign: string;
  tableCellValign: string;
  tableHeaderStyle: boolean;
  overrideTableHeaderBg: ThemedColor;
  overrideTableHeaderColor: ThemedColor;
  overrideTableHeaderSize: number;
  tableHeaderUppercase: boolean;
  tableHeaderHalign: string;
  tableHeaderValign: string;
  tableFirstcolStyle: boolean;
  overrideTableFirstcolBg: ThemedColor;
  overrideTableFirstcolColor: ThemedColor;
  overrideTableFirstcolWeight: string;
  tableFirstcolHalign: string;
  tableFirstcolValign: string;
  tableStriped: boolean;
  tableHover: boolean;
}

const DEFAULT_SETTINGS: CustomVisualsSettings = {
  darkPalette: "cv-dark-dracula",
  lightPalette: "cv-light-nordic",
  useOverrides: false,
  foldDuration: 180,

  overrideStrong: { light: "#1E293B", dark: "#FFB86C" },
  overrideEm: { light: "#0F766E", dark: "#F2FA8C" },
  overrideCode: { light: "#0369A1", dark: "#4FFA7B" },
  overrideCodeBg: { light: "#E6EFF5", dark: "#282A36" },
  overrideLink: { light: "#0284C7", dark: "#FF79C6" },
  overrideHeader: { light: "#0F172A", dark: "#99C7D1" },

  overrideFontInterface: "initial",
  overrideFontText: "initial",
  overrideFontMonospace: "initial",
  overrideCodeSize: 0.875,

  overridePSpacing: 1,
  overrideIndent: 0,
  overrideLinePadTop: 0,
  overrideLinePadBottom: 0,
  overrideLineHeight: 1.6,
  overrideLineWidth: 700,
  overrideFontSize: 16,
  overrideTextAlign: "initial",
  overrideListSpacing: 0.1,
  overrideSublistSpacing: 0.075,
  overrideHeadingSpacing: 2.5,
  overrideHeadingScale: 1,
  overrideLinkStyle: "cv-link-theme",

  tableAlignStyle: false,
  tableCellHalign: "cv-td-halign-default",
  tableCellValign: "cv-td-valign-top",
  tableHeaderStyle: false,
  overrideTableHeaderBg: { light: "#E6EFF5", dark: "#252B37" },
  overrideTableHeaderColor: { light: "#0F172A", dark: "#E2E8F0" },
  overrideTableHeaderSize: 0.9,
  tableHeaderUppercase: false,
  tableHeaderHalign: "cv-th-halign-default",
  tableHeaderValign: "cv-th-valign-default",
  tableFirstcolStyle: false,
  overrideTableFirstcolBg: { light: "#F1F5F9", dark: "#1E242E" },
  overrideTableFirstcolColor: { light: "#1E293B", dark: "#99C7D1" },
  overrideTableFirstcolWeight: "600",
  tableFirstcolHalign: "cv-fc-halign-default",
  tableFirstcolValign: "cv-fc-valign-default",
  tableStriped: false,
  tableHover: false,
};

const cloneDefaults = (): CustomVisualsSettings =>
  JSON.parse(JSON.stringify(DEFAULT_SETTINGS));

const DARK_PALETTES: Record<string, string> = {
  "cv-dark-none": "Obsidian Default (None)",
  "cv-dark-dracula": "Dracula Classic",
  "cv-dark-noir": "Aperture Noir",
  "cv-dark-nordic": "Nordic Night",
  "cv-dark-cyber": "Cyberpunk Neon",
};

const LIGHT_PALETTES: Record<string, string> = {
  "cv-light-none": "Obsidian Default (None)",
  "cv-light-dracula": "Dracula Day-Mode",
  "cv-light-editorial": "Aperture Editorial (Book)",
  "cv-light-nordic": "Nordic Forest",
  "cv-light-warm": "Warm Espresso & Rosegold",
};

const INTERFACE_FONTS: Record<string, string> = {
  initial: "Theme Default",
  "'Inter', 'SF Pro Text', -apple-system, sans-serif": "Inter",
  "'Play', sans-serif": "Play",
  "'SF Pro Text', -apple-system, sans-serif": "SF Pro Text",
  "'Roboto', sans-serif": "Roboto",
  "'Open Sans', sans-serif": "Open Sans",
  "'Manrope', sans-serif": "Manrope",
  "'IBM Plex Sans', sans-serif": "IBM Plex Sans",
  "'Source Sans 3', sans-serif": "Source Sans 3",
  "'Rubik', sans-serif": "Rubik",
  "'Nunito', sans-serif": "Nunito",
  "'Montserrat', sans-serif": "Montserrat",
};

const TEXT_FONTS: Record<string, string> = {
  ...INTERFACE_FONTS,
  "'Literata', serif": "Literata (Serif)",
  "'Lora', serif": "Lora (Serif)",
  "'Merriweather', serif": "Merriweather (Serif)",
  "'EB Garamond', serif": "EB Garamond (Serif)",
  "'Playfair Display', serif": "Playfair Display (Serif)",
  "'Roboto Slab', serif": "Roboto Slab (Serif)",
  "'Charter', serif": "Charter (macOS Book Serif)",
  "'Iowan Old Style', serif": "Iowan Old Style (macOS Book Serif)",
  "'Baskerville', serif": "Baskerville (macOS Book Serif)",
  "'Palatino', serif": "Palatino (macOS Book Serif)",
  "'Georgia', serif": "Georgia (Serif)",
};

const MONO_FONTS: Record<string, string> = {
  initial: "Theme Default",
  "'JetBrains Mono', ui-monospace, monospace": "JetBrains Mono",
  "'Fira Code', monospace": "Fira Code",
  "'IBM Plex Mono', monospace": "IBM Plex Mono",
  "'Roboto Mono', monospace": "Roboto Mono",
  "ui-monospace, 'SFMono-Regular', 'Menlo', monospace": "SF Mono",
  "'Menlo', monospace": "Menlo",
};

const OVERRIDE_VAR_KEYS = [
  "--override-strong",
  "--override-em",
  "--override-code",
  "--override-code-bg",
  "--override-link",
  "--override-header",
  "--override-font-interface",
  "--override-font-text",
  "--override-font-monospace",
  "--override-code-size",
  "--override-p-spacing",
  "--override-indent",
  "--override-line-pad-top",
  "--override-line-pad-bottom",
  "--override-line-height",
  "--override-line-width",
  "--override-font-size",
  "--override-text-align",
  "--override-list-spacing",
  "--override-sublist-spacing",
  "--override-heading-spacing",
  "--override-heading-scale",
  "--cv-fold-duration",
  "--override-table-header-bg",
  "--override-table-header-color",
  "--override-table-header-size",
  "--override-table-firstcol-bg",
  "--override-table-firstcol-color",
  "--override-table-firstcol-weight",
];

interface SegmentedOption {
  value: string;
  label: string;
  icon?: string;
  text?: string;
}

export default class CustomVisualsPlugin extends Plugin {
  settings: CustomVisualsSettings;

  async onload() {
    await this.loadSettings();

    this.registerView(
      VIEW_TYPE_CUSTOM_VISUALS,
      (leaf) => new CustomVisualsSidePanelView(leaf, this)
    );

    this.addRibbonIcon("palette", "Open Custom Visuals panel", () => {
      this.toggleSidePanel();
    });

    this.addCommand({
      id: "open-custom-visuals-panel",
      name: "Open Custom Visuals side panel",
      callback: () => this.activateSidePanel(),
    });

    this.addSettingTab(new CustomVisualsSettingTab(this.app, this));

    // Re-sync themed color overrides whenever Obsidian switches dark/light mode
    this.registerEvent(
      this.app.workspace.on("css-change", () => {
        this.applySettings();
        this.refreshOpenPanel();
      })
    );

    this.applySettings();
  }

  onunload() {
    this.clearBodyState();
  }

  async activateSidePanel() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_CUSTOM_VISUALS)[0];

    if (!leaf) {
      const rightLeaf = workspace.getRightLeaf(false);
      if (!rightLeaf) return;
      await rightLeaf.setViewState({
        type: VIEW_TYPE_CUSTOM_VISUALS,
        active: true,
      });
      leaf = rightLeaf;
    }

    workspace.revealLeaf(leaf);
  }

  async toggleSidePanel() {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_CUSTOM_VISUALS);
    if (existing.length > 0) {
      const leaf = existing[0];
      const rightSplit = this.app.workspace.rightSplit;
      if (rightSplit && rightSplit.collapsed) {
        this.app.workspace.revealLeaf(leaf);
      } else {
        leaf.detach();
      }
      return;
    }
    await this.activateSidePanel();
  }

  toggleColorScheme() {
    const isDark = document.body.classList.contains("theme-dark");
    const cmdId = isDark ? "theme:use-light" : "theme:use-dark";
    (this.app as any).commands?.executeCommandById?.(cmdId);
  }

  refreshOpenPanel() {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_CUSTOM_VISUALS)) {
      if (leaf.view instanceof CustomVisualsSidePanelView) {
        leaf.view.render();
      }
    }
  }

  async loadSettings() {
    const { overrideFoldDuration, ...loaded } = (await this.loadData()) ?? {};
    this.settings = {
      ...cloneDefaults(),
      ...loaded,
      foldDuration: loaded.foldDuration ?? overrideFoldDuration ?? DEFAULT_SETTINGS.foldDuration,
    };
  }

  async saveSettings(refreshPanel = true) {
    await this.saveData(this.settings);
    this.applySettings();
    if (refreshPanel) {
      this.refreshOpenPanel();
    }
  }

  async resetAllSettings() {
    this.settings = cloneDefaults();
    await this.saveSettings(true);
  }

  private clearBodyState() {
    const body = document.body;
    Array.from(body.classList)
      .filter((cls) => cls.startsWith("cv-"))
      .forEach((cls) => body.classList.remove(cls));

    for (const key of OVERRIDE_VAR_KEYS) {
      body.style.removeProperty(key);
    }
  }

  applySettings() {
    this.clearBodyState();

    const body = document.body;
    const s = this.settings;
    const isDark = body.classList.contains("theme-dark");
    const pick = (c: ThemedColor) => (isDark ? c.dark : c.light);

    body.classList.add(s.darkPalette, s.lightPalette);
    body.style.setProperty("--cv-fold-duration", `${s.foldDuration}ms`);

    if (!s.useOverrides) return;

    body.classList.add("cv-use-overrides", s.overrideLinkStyle);

    if (s.tableAlignStyle) {
      body.classList.add("cv-table-align-style", s.tableCellHalign, s.tableCellValign);
    }
    if (s.tableHeaderStyle) {
      body.classList.add("cv-table-header-style", s.tableHeaderHalign, s.tableHeaderValign);
      if (s.tableHeaderUppercase) body.classList.add("cv-table-header-uppercase");
    }
    if (s.tableFirstcolStyle) {
      body.classList.add("cv-table-firstcol-style", s.tableFirstcolHalign, s.tableFirstcolValign);
    }
    if (s.tableStriped) body.classList.add("cv-table-striped");
    if (s.tableHover) body.classList.add("cv-table-hover");

    const vars: Record<string, string> = {
      "--override-strong": pick(s.overrideStrong),
      "--override-em": pick(s.overrideEm),
      "--override-code": pick(s.overrideCode),
      "--override-code-bg": pick(s.overrideCodeBg),
      "--override-link": pick(s.overrideLink),
      "--override-header": pick(s.overrideHeader),
      "--override-font-interface": s.overrideFontInterface,
      "--override-font-text": s.overrideFontText,
      "--override-font-monospace": s.overrideFontMonospace,
      "--override-code-size": `${s.overrideCodeSize}em`,
      "--override-p-spacing": `${s.overridePSpacing}rem`,
      "--override-indent": `${s.overrideIndent}em`,
      "--override-line-pad-top": `${s.overrideLinePadTop}em`,
      "--override-line-pad-bottom": `${s.overrideLinePadBottom}em`,
      "--override-line-height": `${s.overrideLineHeight}`,
      "--override-line-width": `${s.overrideLineWidth}px`,
      "--override-font-size": `${s.overrideFontSize}px`,
      "--override-text-align": s.overrideTextAlign,
      "--override-list-spacing": `${s.overrideListSpacing}em`,
      "--override-sublist-spacing": `${s.overrideSublistSpacing}em`,
      "--override-heading-spacing": `${s.overrideHeadingSpacing}rem`,
      "--override-heading-scale": `${s.overrideHeadingScale}`,
      "--override-table-header-bg": pick(s.overrideTableHeaderBg),
      "--override-table-header-color": pick(s.overrideTableHeaderColor),
      "--override-table-header-size": `${s.overrideTableHeaderSize}em`,
      "--override-table-firstcol-bg": pick(s.overrideTableFirstcolBg),
      "--override-table-firstcol-color": pick(s.overrideTableFirstcolColor),
      "--override-table-firstcol-weight": s.overrideTableFirstcolWeight,
    };

    for (const [key, value] of Object.entries(vars)) {
      if (value && value !== "initial") {
        body.style.setProperty(key, value);
      }
    }
  }
}

const SIDEBAR_SETTING_ICONS: Record<string, string> = {
  Preset: "palette",
  "Manual Overrides": "sliders-horizontal",
  Bold: "bold",
  Italic: "italic",
  Code: "code",
  "Code Background": "paint-bucket",
  Links: "link",
  Headers: "heading",
  "UI Font": "monitor",
  "Text Font": "book-open",
  "Mono Font": "code",
  "Code Size": "square-code",
  "Body Font Size": "a-large-small",
  Alignment: "align-left",
  "Paragraph Space": "align-justify",
  "First-Line Indent": "indent-increase",
  "Line Pad Top": "arrow-down-to-line",
  "Line Pad Bottom": "arrow-up-to-line",
  "List Spacing": "list",
  "Sublist Spacing": "list-tree",
  "Heading Top Space": "heading",
  "Heading Scale": "a-large-small",
  "Link Underline": "underline",
  "Custom Cell Alignment": "table-properties",
  "H-Align": "move-horizontal",
  "V-Align": "move-vertical",
  "Style Table Header": "layout-panel-top",
  "Header Background": "paint-bucket",
  "Header Text": "type",
  "Header Size": "a-large-small",
  Uppercase: "case-upper",
  "Style First Column": "columns-2",
  "First Column Background": "paint-bucket",
  "First Column Text": "type",
  Weight: "bold",
  "Zebra Striped Rows": "rows-3",
  "Row Hover Highlight": "mouse-pointer-2",
};

class CustomVisualsSidePanelView extends ItemView {
  private static nextPanelId = 0;
  private readonly panelId = `cv-panel-${CustomVisualsSidePanelView.nextPanelId++}`;
  plugin: CustomVisualsPlugin;
  private controlsRoot: Root | null = null;
  private openSections: Record<string, boolean> = {
    colors: true,
    typography: false,
    layout: true,
    tables: false,
  };

  constructor(leaf: WorkspaceLeaf, plugin: CustomVisualsPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return VIEW_TYPE_CUSTOM_VISUALS;
  }

  getDisplayText(): string {
    return "Custom Visuals";
  }

  getIcon(): string {
    return "palette";
  }

  async onOpen() {
    this.controlsRoot = createRoot(this.contentEl.ownerDocument.createElement("div"));
    this.render();
  }

  async onClose() {
    this.controlsRoot?.unmount();
    this.controlsRoot = null;
  }

  render() {
    const root = this.controlsRoot;
    if (!root) return;

    const container = this.contentEl;
    const scrollTop = container.scrollTop;
    // Dispose the previous controls (including open select popups) before removing their hosts.
    flushSync(() => root.render(null));
    container.empty();
    container.addClass("cv-panel");
    const controls: ReactPortal[] = [];
    const mountControl = (host: HTMLElement, control: ReturnType<typeof createElement>) => {
      controls.push(createPortal(control, host, String(controls.length)));
    };
    const finishRender = () => {
      flushSync(() => root.render(controls));
      container.scrollTop = scrollTop;
    };

    const s = this.plugin.settings;
    container.style.setProperty("--cv-fold-duration", `${s.foldDuration}ms`);
    const d = DEFAULT_SETTINGS;
    const isDark = document.body.classList.contains("theme-dark");
    const modeKey = isDark ? "dark" : "light";

    // Header with clickable Dark/Light preview toggle
    const header = container.createDiv({ cls: "cv-panel-header" });
    const titleWrap = header.createDiv({ cls: "cv-panel-title-wrap" });
    titleWrap.createSpan({ cls: "cv-panel-title", text: "Custom Visuals" });

    const modeBtn = titleWrap.createEl("button", {
      cls: "cv-panel-mode-btn",
      attr: { type: "button", title: isDark ? "Switch to light mode" : "Switch to dark mode" },
    });
    const modeIcon = modeBtn.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } });
    setIcon(modeIcon, isDark ? "moon" : "sun");
    modeBtn.createSpan({ text: isDark ? "Dark" : "Light" });
    modeBtn.addEventListener("click", () => {
      this.plugin.toggleColorScheme();
    });

    const resetAllBtn = header.createEl("button", {
      cls: "cv-panel-icon-btn",
      text: "Reset",
      attr: { type: "button", title: "Reset all settings to defaults" },
    });
    const resetPopover = header.createDiv({
      cls: "cv-panel-reset-popover",
      attr: { popover: "auto", role: "dialog", "aria-label": "Reset Custom Visuals" },
    });
    resetPopover.id = `${this.panelId}-reset`;

    const renderResetPrompt = (parent: HTMLElement, close: () => void) => {
      parent.createSpan({ cls: "cv-panel-reset-title", text: "Reset all settings?" });
      parent.createEl("p", { text: "Palettes, manual overrides, and fold animation will return to their defaults." });
      const actions = parent.createDiv({ cls: "cv-panel-reset-actions" });
      const cancel = actions.createEl("button", { text: "Cancel", attr: { type: "button" } });
      cancel.setAttribute("autofocus", "");
      cancel.addEventListener("click", close);
      const confirm = actions.createEl("button", {
        cls: "mod-warning",
        text: "Reset all",
        attr: { type: "button" },
      });
      confirm.addEventListener("click", async () => {
        close();
        await this.plugin.resetAllSettings();
        container.querySelector<HTMLButtonElement>(".cv-panel-icon-btn")?.focus({ preventScroll: true });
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
        const modal = new Modal(this.app);
        modal.contentEl.addClass("cv-panel-reset-modal");
        const cancel = renderResetPrompt(modal.contentEl, () => modal.close());
        modal.open();
        cancel.focus();
      });
    }

    // Helper builders
    const createControlGroup = (parent: HTMLElement, label: string) => {
      const group = parent.createEl("fieldset", { cls: "cv-panel-control-group" });
      group.createEl("legend", { text: label });
      return group.createDiv({ cls: "cv-panel-control-surface" });
    };

    const appendSettingIcon = (parent: HTMLElement, label: string) => {
      const icon = SIDEBAR_SETTING_ICONS[label];
      if (icon) {
        setIcon(parent.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } }), icon);
      }
    };

    const addSelectRow = (
      parent: HTMLElement,
      label: string,
      options: Record<string, string>,
      get: () => string,
      set: (v: string) => void,
      defVal: string
    ) => {
      const row = parent.createDiv({ cls: "cv-panel-row" });
      const lblWrap = row.createDiv({ cls: "cv-panel-label-wrap" });
      const dot = lblWrap.createSpan({ cls: "cv-panel-override-dot" });
      appendSettingIcon(lblWrap, label);
      lblWrap.createSpan({ cls: "cv-panel-label", text: label });

      const updateDot = () => dot.toggleClass("is-modified", get() !== defVal);
      updateDot();

      const host = row.createDiv({ cls: "cv-panel-select-host" });
      mountControl(host, createElement(Select, {
        label,
        options,
        initialValue: get(),
        onChange: (value: string) => {
          set(value);
          updateDot();
          void this.plugin.saveSettings(false);
        },
      }));
    };

    const addSegmentedRow = (
      parent: HTMLElement,
      label: string,
      options: SegmentedOption[],
      get: () => string,
      set: (v: string) => void,
      defVal: string
    ) => {
      const row = parent.createDiv({ cls: "cv-panel-row" });
      const lblWrap = row.createDiv({ cls: "cv-panel-label-wrap" });
      const dot = lblWrap.createSpan({ cls: "cv-panel-override-dot" });
      appendSettingIcon(lblWrap, label);
      lblWrap.createSpan({ cls: "cv-panel-label", text: label });

      const group = row.createDiv({ cls: "cv-panel-seg-group", attr: { role: "group", "aria-label": label } });
      const buttons: { val: string; el: HTMLButtonElement }[] = [];

      const syncUI = () => {
        const cur = get();
        dot.toggleClass("is-modified", cur !== defVal);
        for (const b of buttons) {
          b.el.toggleClass("is-active", b.val === cur);
          b.el.setAttribute("aria-pressed", String(b.val === cur));
        }
      };

      for (const opt of options) {
        const btn = group.createEl("button", {
          cls: "cv-panel-seg-btn",
          attr: { title: opt.label, "aria-label": opt.label, type: "button" },
        });
        if (opt.icon) {
          setIcon(btn, opt.icon);
        } else {
          btn.setText(opt.text ?? opt.label);
        }
        btn.addEventListener("click", async () => {
          set(opt.value);
          syncUI();
          await this.plugin.saveSettings(false);
        });
        buttons.push({ val: opt.value, el: btn });
      }
      syncUI();
    };

    const addToggleRow = (
      parent: HTMLElement,
      label: string,
      get: () => boolean,
      set: (v: boolean) => void,
      rerenderOnToggle = false
    ) => {
      const row = parent.createDiv({ cls: "cv-panel-row" });
      const caption = row.createDiv({ cls: "cv-panel-label-wrap" });
      appendSettingIcon(caption, label);
      caption.createSpan({ cls: "cv-panel-label", text: label });

      const host = row.createDiv({ cls: "cv-panel-switch-host" });
      let toggleRevision = 0;
      mountControl(host, createElement(Switch, {
        label,
        defaultChecked: get(),
        onCheckedChange: async (next: boolean) => {
          const revision = ++toggleRevision;
          set(next);
          await this.plugin.saveSettings(false);
          if (rerenderOnToggle) {
            // Let the switch finish moving before replacing it with the refreshed controls.
            await Promise.allSettled(host.getAnimations({ subtree: true }).map((animation) => animation.finished));
            if (revision !== toggleRevision || !container.contains(row)) return;
            const hadFocus = row.contains(row.ownerDocument.activeElement);
            this.render();
            if (hadFocus) {
              const replacement = Array.from(container.querySelectorAll<HTMLElement>('[role="switch"]'))
                .find((el) => el.getAttribute("aria-label") === label);
              replacement?.focus({ preventScroll: true });
            }
          }
        },
      }));
    };

    const addSliderRow = (
      parent: HTMLElement,
      label: string,
      min: number,
      max: number,
      step: number,
      unit: string,
      get: () => number,
      set: (v: number) => void,
      def: number,
      icon?: ReactNode
    ) => {
      const block = parent.createDiv({ cls: "cv-panel-slider-block" });
      mountControl(block, createElement(SliderField, {
        label, min, max, step, unit,
        icon,
        iconName: SIDEBAR_SETTING_ICONS[label],
        initialValue: get(),
        defaultValue: def,
        onChange: (value: number) => {
          set(value);
          this.plugin.applySettings();
        },
        onCommit: () => {
          void this.plugin.saveData(this.plugin.settings);
        },
      }));
    };

    const addColorItem = (
      parent: HTMLElement,
      label: string,
      get: () => ThemedColor,
      def: ThemedColor
    ) => {
      const item = parent.createDiv({ cls: "cv-panel-color-item" });
      const left = item.createEl("label", { cls: "cv-panel-color-label" });
      const input = left.createEl("input", {
        cls: "cv-panel-color-input",
        type: "color",
        attr: { value: get()[modeKey], "aria-label": `${label} color (${modeKey})` },
      });
      const dot = left.createSpan({ cls: "cv-panel-override-dot" });
      const name = left.createSpan({ cls: "cv-panel-color-name" });
      appendSettingIcon(name, label);
      name.createSpan({ cls: "cv-panel-color-text", text: label });

      const resetBtn = item.createEl("button", {
        cls: "cv-panel-mini-reset",
        text: "↺",
        attr: {
          title: `Reset to ${def[modeKey]}`,
          "aria-label": `Reset ${label} color`,
          type: "button",
        },
      });

      const syncDot = () => {
        const modified = get()[modeKey].toLowerCase() !== def[modeKey].toLowerCase();
        dot.toggleClass("is-modified", modified);
        resetBtn.dataset.default = String(!modified);
      };
      syncDot();

      input.addEventListener("input", () => {
        get()[modeKey] = input.value;
        syncDot();
        this.plugin.applySettings();
      });

      input.addEventListener("change", async () => {
        await this.plugin.saveData(this.plugin.settings);
      });

      resetBtn.addEventListener("click", async () => {
        get()[modeKey] = def[modeKey];
        input.value = def[modeKey];
        syncDot();
        await this.plugin.saveSettings(false);
      });
    };

    const createSection = (
      id: string,
      title: string,
      icon: string,
      onReset: () => Promise<void>
    ): HTMLElement => {
      const section = container.createDiv({ cls: "cv-panel-section" });
      const details = section.createEl("details", { cls: "cv-panel-disclosure" });
      if (this.openSections[id]) details.open = true;
      const summary = details.createEl("summary");
      const caption = summary.createSpan({ cls: "cv-panel-section-caption" });
      setIcon(caption.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } }), icon);
      caption.createSpan({ text: title });
      const chevron = summary.createSpan({ cls: "cv-panel-section-chevron", attr: { "aria-hidden": "true" } });
      setIcon(chevron, "chevron-down");

      const resetLabel = `Reset ${title} section`;
      const resetBtn = section.createEl("button", {
        cls: "cv-panel-mini-reset cv-panel-section-reset",
        attr: { type: "button", title: resetLabel, "aria-label": resetLabel },
      });
      setIcon(resetBtn, "rotate-ccw");
      resetBtn.addEventListener("click", async () => {
        const restoreFocus = container.ownerDocument.activeElement === resetBtn;
        await onReset();
        if (restoreFocus) {
          const replacement = Array.from(container.querySelectorAll<HTMLButtonElement>(".cv-panel-section-reset"))
            .find((button) => button.getAttribute("aria-label") === resetLabel);
          replacement?.focus({ preventScroll: true });
        }
      });

      details.addEventListener("toggle", () => {
        this.openSections[id] = details.open;
      });
      return details.createDiv({ cls: "cv-panel-section-body" });
    };

    const presets = container.createDiv({ cls: "cv-panel-presets" });
    const selection = presets.createDiv({ cls: "cv-panel-row cv-panel-preset-picker" });
    const presetLabel = "Preset";
    const presetCaption = selection.createDiv({ cls: "cv-panel-label-wrap" });
    appendSettingIcon(presetCaption, presetLabel);
    presetCaption.createSpan({ cls: "cv-panel-label", text: presetLabel });
    const paletteKey = isDark ? "darkPalette" : "lightPalette";
    const paletteOptions = isDark ? DARK_PALETTES : LIGHT_PALETTES;
    const presetHost = selection.createDiv({ cls: "cv-panel-select-host" });

    const preview = presets.createDiv({
      cls: `cv-panel-preset-preview ${s[paletteKey]}`,
      attr: { "aria-hidden": "true" },
    });
    preview.createSpan({ cls: "cv-panel-preview-heading", text: "Field notes" });
    const sample = preview.createEl("p", { cls: "cv-panel-preview-line" });
    sample.createEl("strong", { text: "Take the long way." });
    sample.append(" Bring a ");
    sample.createSpan({ cls: "cv-panel-preview-link", text: "map" });
    sample.append(", ");
    sample.createEl("em", { text: "leave no trace" });
    sample.append(", and log it in ");
    sample.createEl("code", { text: "trail.md" });
    sample.append(".");

    mountControl(presetHost, createElement(Select, {
      label: presetLabel,
      options: paletteOptions,
      initialValue: s[paletteKey],
      onChange: (value: string) => {
        preview.removeClass(s[paletteKey]);
        s[paletteKey] = value;
        preview.addClass(value);
        void this.plugin.saveSettings(false);
      },
    }));

    // Master Manual Overrides Toggle
    const overrideCard = container.createDiv({ cls: "cv-panel-card" });
    addToggleRow(
      overrideCard,
      "Manual Overrides",
      () => s.useOverrides,
      (v) => (s.useOverrides = v),
      true
    );

    if (!s.useOverrides) {
      finishRender();
      return;
    }

    // 1. Colors
    const colorsBody = createSection("colors", "Colors", "palette", async () => {
      const fresh = cloneDefaults();
      s.overrideStrong[modeKey] = fresh.overrideStrong[modeKey];
      s.overrideEm[modeKey] = fresh.overrideEm[modeKey];
      s.overrideCode[modeKey] = fresh.overrideCode[modeKey];
      s.overrideCodeBg[modeKey] = fresh.overrideCodeBg[modeKey];
      s.overrideLink[modeKey] = fresh.overrideLink[modeKey];
      s.overrideHeader[modeKey] = fresh.overrideHeader[modeKey];
      await this.plugin.saveSettings(true);
    });
    const colorGrid = colorsBody.createDiv({ cls: "cv-panel-control-surface cv-panel-color-grid" });
    addColorItem(colorGrid, "Bold", () => s.overrideStrong, d.overrideStrong);
    addColorItem(colorGrid, "Italic", () => s.overrideEm, d.overrideEm);
    addColorItem(colorGrid, "Code", () => s.overrideCode, d.overrideCode);
    addColorItem(colorGrid, "Code Background", () => s.overrideCodeBg, d.overrideCodeBg);
    addColorItem(colorGrid, "Links", () => s.overrideLink, d.overrideLink);
    addColorItem(colorGrid, "Headers", () => s.overrideHeader, d.overrideHeader);

    // 2. Typography
    const typoBody = createSection("typography", "Typography", "case-sensitive", async () => {
      s.overrideFontInterface = d.overrideFontInterface;
      s.overrideFontText = d.overrideFontText;
      s.overrideFontMonospace = d.overrideFontMonospace;
      s.overrideCodeSize = d.overrideCodeSize;
      await this.plugin.saveSettings(true);
    });
    const fonts = createControlGroup(typoBody, "Fonts");
    addSelectRow(fonts, "UI Font", INTERFACE_FONTS, () => s.overrideFontInterface, (v) => (s.overrideFontInterface = v), d.overrideFontInterface);
    addSelectRow(fonts, "Text Font", TEXT_FONTS, () => s.overrideFontText, (v) => (s.overrideFontText = v), d.overrideFontText);
    addSelectRow(fonts, "Mono Font", MONO_FONTS, () => s.overrideFontMonospace, (v) => (s.overrideFontMonospace = v), d.overrideFontMonospace);
    addSliderRow(createControlGroup(typoBody, "Inline code"), "Code Size", 0.75, 1.1, 0.025, "em", () => s.overrideCodeSize, (v) => (s.overrideCodeSize = v), d.overrideCodeSize);

    // 3. Reading Layout
    const layoutBody = createSection("layout", "Reading Layout", "book-open", async () => {
      s.overrideFontSize = d.overrideFontSize;
      s.overrideLineHeight = d.overrideLineHeight;
      s.overrideLineWidth = d.overrideLineWidth;
      s.overridePSpacing = d.overridePSpacing;
      s.overrideIndent = d.overrideIndent;
      s.overrideLinePadTop = d.overrideLinePadTop;
      s.overrideLinePadBottom = d.overrideLinePadBottom;
      s.overrideListSpacing = d.overrideListSpacing;
      s.overrideSublistSpacing = d.overrideSublistSpacing;
      s.overrideHeadingSpacing = d.overrideHeadingSpacing;
      s.overrideHeadingScale = d.overrideHeadingScale;
      s.overrideTextAlign = d.overrideTextAlign;
      s.overrideLinkStyle = d.overrideLinkStyle;
      await this.plugin.saveSettings(true);
    });
    const measure = createControlGroup(layoutBody, "Text and measure");
    addSliderRow(measure, "Body Font Size", 14, 24, 1, "px", () => s.overrideFontSize, (v) => (s.overrideFontSize = v), d.overrideFontSize);
    addSliderRow(measure, "Line Height", 1.2, 2.2, 0.05, "", () => s.overrideLineHeight, (v) => (s.overrideLineHeight = v), d.overrideLineHeight, createElement(LineHeightIcon));
    addSliderRow(measure, "Column Width", 500, 1100, 20, "px", () => s.overrideLineWidth, (v) => (s.overrideLineWidth = v), d.overrideLineWidth, createElement(WidthIcon));
    addSegmentedRow(
      measure,
      "Alignment",
      [
        { value: "initial", label: "Theme Default", text: "Auto" },
        { value: "left", label: "Left", icon: "align-left" },
        { value: "justify", label: "Justify", icon: "align-justify" },
      ],
      () => s.overrideTextAlign,
      (v) => (s.overrideTextAlign = v),
      d.overrideTextAlign
    );
    const paragraphs = createControlGroup(layoutBody, "Paragraphs");
    addSliderRow(paragraphs, "Paragraph Space", 0, 2.5, 0.1, "rem", () => s.overridePSpacing, (v) => (s.overridePSpacing = v), d.overridePSpacing);
    addSliderRow(paragraphs, "First-Line Indent", 0, 3, 0.25, "em", () => s.overrideIndent, (v) => (s.overrideIndent = v), d.overrideIndent);
    addSliderRow(paragraphs, "Line Pad Top", 0, 1.5, 0.05, "em", () => s.overrideLinePadTop, (v) => (s.overrideLinePadTop = v), d.overrideLinePadTop);
    addSliderRow(paragraphs, "Line Pad Bottom", 0, 1.5, 0.05, "em", () => s.overrideLinePadBottom, (v) => (s.overrideLinePadBottom = v), d.overrideLinePadBottom);
    const lists = createControlGroup(layoutBody, "Lists");
    addSliderRow(lists, "List Spacing", 0, 0.6, 0.025, "em", () => s.overrideListSpacing, (v) => (s.overrideListSpacing = v), d.overrideListSpacing);
    addSliderRow(lists, "Sublist Spacing", 0, 0.6, 0.025, "em", () => s.overrideSublistSpacing, (v) => (s.overrideSublistSpacing = v), d.overrideSublistSpacing);
    const headings = createControlGroup(layoutBody, "Headings");
    addSliderRow(headings, "Heading Top Space", 0.5, 4, 0.25, "rem", () => s.overrideHeadingSpacing, (v) => (s.overrideHeadingSpacing = v), d.overrideHeadingSpacing);
    addSliderRow(headings, "Heading Scale", 0.8, 1.4, 0.05, "x", () => s.overrideHeadingScale, (v) => (s.overrideHeadingScale = v), d.overrideHeadingScale);
    const display = createControlGroup(layoutBody, "Display");
    addSelectRow(
      display,
      "Link Underline",
      {
        "cv-link-theme": "Theme Default",
        "cv-link-none": "Never",
        "cv-link-hover": "On Hover",
        "cv-link-always": "Always",
      },
      () => s.overrideLinkStyle,
      (v) => (s.overrideLinkStyle = v),
      d.overrideLinkStyle
    );

    // 4. Tables
    const tablesBody = createSection("tables", "Tables", "table", async () => {
      const fresh = cloneDefaults();
      s.tableAlignStyle = fresh.tableAlignStyle;
      s.tableCellHalign = fresh.tableCellHalign;
      s.tableCellValign = fresh.tableCellValign;
      s.tableHeaderStyle = fresh.tableHeaderStyle;
      s.overrideTableHeaderBg[modeKey] = fresh.overrideTableHeaderBg[modeKey];
      s.overrideTableHeaderColor[modeKey] = fresh.overrideTableHeaderColor[modeKey];
      s.overrideTableHeaderSize = fresh.overrideTableHeaderSize;
      s.tableHeaderUppercase = fresh.tableHeaderUppercase;
      s.tableHeaderHalign = fresh.tableHeaderHalign;
      s.tableHeaderValign = fresh.tableHeaderValign;
      s.tableFirstcolStyle = fresh.tableFirstcolStyle;
      s.overrideTableFirstcolBg[modeKey] = fresh.overrideTableFirstcolBg[modeKey];
      s.overrideTableFirstcolColor[modeKey] = fresh.overrideTableFirstcolColor[modeKey];
      s.overrideTableFirstcolWeight = fresh.overrideTableFirstcolWeight;
      s.tableFirstcolHalign = fresh.tableFirstcolHalign;
      s.tableFirstcolValign = fresh.tableFirstcolValign;
      s.tableStriped = fresh.tableStriped;
      s.tableHover = fresh.tableHover;
      await this.plugin.saveSettings(true);
    });

    addToggleRow(tablesBody, "Custom Cell Alignment", () => s.tableAlignStyle, (v) => (s.tableAlignStyle = v), true);
    if (s.tableAlignStyle) {
      const sub = tablesBody.createDiv({ cls: "cv-panel-subbox" });
      addSegmentedRow(
        sub,
        "H-Align",
        [
          { value: "cv-td-halign-default", label: "Default (Markdown)", text: "Auto" },
          { value: "cv-td-halign-left", label: "Left", icon: "align-left" },
          { value: "cv-td-halign-center", label: "Center", icon: "align-center" },
          { value: "cv-td-halign-right", label: "Right", icon: "align-right" },
          { value: "cv-td-halign-justify", label: "Justify", icon: "align-justify" },
        ],
        () => s.tableCellHalign,
        (v) => (s.tableCellHalign = v),
        d.tableCellHalign
      );
      addSegmentedRow(
        sub,
        "V-Align",
        [
          { value: "cv-td-valign-top", label: "Top", icon: "arrow-up" },
          { value: "cv-td-valign-middle", label: "Middle", icon: "minus" },
          { value: "cv-td-valign-bottom", label: "Bottom", icon: "arrow-down" },
        ],
        () => s.tableCellValign,
        (v) => (s.tableCellValign = v),
        d.tableCellValign
      );
    }

    addToggleRow(tablesBody, "Style Table Header", () => s.tableHeaderStyle, (v) => (s.tableHeaderStyle = v), true);
    if (s.tableHeaderStyle) {
      const sub = tablesBody.createDiv({ cls: "cv-panel-subbox" });
      const thColors = sub.createDiv({ cls: "cv-panel-color-grid" });
      addColorItem(thColors, "Header Background", () => s.overrideTableHeaderBg, d.overrideTableHeaderBg);
      addColorItem(thColors, "Header Text", () => s.overrideTableHeaderColor, d.overrideTableHeaderColor);
      addSliderRow(sub, "Header Size", 0.75, 1.2, 0.05, "em", () => s.overrideTableHeaderSize, (v) => (s.overrideTableHeaderSize = v), d.overrideTableHeaderSize);
      addToggleRow(sub, "Uppercase", () => s.tableHeaderUppercase, (v) => (s.tableHeaderUppercase = v));
      addSegmentedRow(
        sub,
        "H-Align",
        [
          { value: "cv-th-halign-default", label: "Default", text: "Auto" },
          { value: "cv-th-halign-left", label: "Left", icon: "align-left" },
          { value: "cv-th-halign-center", label: "Center", icon: "align-center" },
          { value: "cv-th-halign-right", label: "Right", icon: "align-right" },
        ],
        () => s.tableHeaderHalign,
        (v) => (s.tableHeaderHalign = v),
        d.tableHeaderHalign
      );
      addSegmentedRow(
        sub,
        "V-Align",
        [
          { value: "cv-th-valign-default", label: "Default", text: "Auto" },
          { value: "cv-th-valign-top", label: "Top", icon: "arrow-up" },
          { value: "cv-th-valign-middle", label: "Middle", icon: "minus" },
          { value: "cv-th-valign-bottom", label: "Bottom", icon: "arrow-down" },
        ],
        () => s.tableHeaderValign,
        (v) => (s.tableHeaderValign = v),
        d.tableHeaderValign
      );
    }

    addToggleRow(tablesBody, "Style First Column", () => s.tableFirstcolStyle, (v) => (s.tableFirstcolStyle = v), true);
    if (s.tableFirstcolStyle) {
      const sub = tablesBody.createDiv({ cls: "cv-panel-subbox" });
      const fcColors = sub.createDiv({ cls: "cv-panel-color-grid" });
      addColorItem(fcColors, "First Column Background", () => s.overrideTableFirstcolBg, d.overrideTableFirstcolBg);
      addColorItem(fcColors, "First Column Text", () => s.overrideTableFirstcolColor, d.overrideTableFirstcolColor);
      addSelectRow(
        sub,
        "Weight",
        { "400": "Normal (400)", "500": "Medium (500)", "600": "Semibold (600)", "700": "Bold (700)" },
        () => s.overrideTableFirstcolWeight,
        (v) => (s.overrideTableFirstcolWeight = v),
        d.overrideTableFirstcolWeight
      );
      addSegmentedRow(
        sub,
        "H-Align",
        [
          { value: "cv-fc-halign-default", label: "Default", text: "Auto" },
          { value: "cv-fc-halign-left", label: "Left", icon: "align-left" },
          { value: "cv-fc-halign-center", label: "Center", icon: "align-center" },
          { value: "cv-fc-halign-right", label: "Right", icon: "align-right" },
        ],
        () => s.tableFirstcolHalign,
        (v) => (s.tableFirstcolHalign = v),
        d.tableFirstcolHalign
      );
      addSegmentedRow(
        sub,
        "V-Align",
        [
          { value: "cv-fc-valign-default", label: "Default", text: "Auto" },
          { value: "cv-fc-valign-top", label: "Top", icon: "arrow-up" },
          { value: "cv-fc-valign-middle", label: "Middle", icon: "minus" },
          { value: "cv-fc-valign-bottom", label: "Bottom", icon: "arrow-down" },
        ],
        () => s.tableFirstcolValign,
        (v) => (s.tableFirstcolValign = v),
        d.tableFirstcolValign
      );
    }

    addToggleRow(tablesBody, "Zebra Striped Rows", () => s.tableStriped, (v) => (s.tableStriped = v));
    addToggleRow(tablesBody, "Row Hover Highlight", () => s.tableHover, (v) => (s.tableHover = v));

    finishRender();
  }
}

class CustomVisualsSettingTab extends PluginSettingTab {
  plugin: CustomVisualsPlugin;

  constructor(app: App, plugin: CustomVisualsPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    const s = this.plugin.settings;
    const isDark = document.body.classList.contains("theme-dark");

    const addDropdown = (
      name: string,
      options: Record<string, string>,
      get: () => string,
      set: (v: string) => void
    ) => {
      new Setting(containerEl).setName(name).addDropdown((dd) => {
        dd.addOptions(options).setValue(get()).onChange(async (v) => {
          set(v);
          await this.plugin.saveSettings();
        });
      });
    };

    const addSlider = (
      name: string,
      min: number,
      max: number,
      step: number,
      get: () => number,
      set: (v: number) => void
    ) => {
      new Setting(containerEl).setName(name).addSlider((sl) => {
        sl.setLimits(min, max, step)
          .setValue(get())
          .setDynamicTooltip()
          .onChange(async (v) => {
            set(v);
            await this.plugin.saveSettings();
          });
      });
    };

    const addThemedColor = (
      name: string,
      get: () => ThemedColor,
      def: ThemedColor
    ) => {
      const modeKey = isDark ? "dark" : "light";
      new Setting(containerEl)
        .setName(`${name} (${isDark ? "Dark" : "Light"})`)
        .addColorPicker((cp) => {
          cp.setValue(get()[modeKey]).onChange(async (v) => {
            get()[modeKey] = v;
            await this.plugin.saveSettings();
          });
        })
        .addExtraButton((btn) => {
          btn
            .setIcon("rotate-ccw")
            .setTooltip("Reset to default")
            .onClick(async () => {
              get()[modeKey] = def[modeKey];
              await this.plugin.saveSettings();
              this.display();
            });
        });
    };

    // Quick Side Panel button
    new Setting(containerEl)
      .setName("Side Panel GUI")
      .setDesc("Open the live-tuning side panel in the right sidebar.")
      .addButton((btn) => {
        btn.setButtonText("Open Side Panel").setCta().onClick(() => {
          this.plugin.activateSidePanel();
        });
      });

    new Setting(containerEl)
      .setName("Fold Animation")
      .setDesc("Duration in milliseconds for sidebar sections, switches, and note folding effects. Set to 0 to turn animation off.")
      .addSlider((slider) => {
        slider.setLimits(0, 400, 20).setValue(s.foldDuration).setDynamicTooltip().onChange(async (value) => {
          s.foldDuration = value;
          await this.plugin.saveSettings();
        });
      });

    // 1. Theme Presets
    new Setting(containerEl).setName("Theme Presets").setHeading();
    addDropdown("Dark Mode Theme", DARK_PALETTES, () => s.darkPalette, (v) => (s.darkPalette = v));
    addDropdown("Light Mode Theme", LIGHT_PALETTES, () => s.lightPalette, (v) => (s.lightPalette = v));

    // 2. Manual Overrides
    new Setting(containerEl).setName("Manual Overrides").setHeading();
    new Setting(containerEl)
      .setName("Enable Manual Overrides")
      .setDesc("OFF: pure Theme + Obsidian defaults. ON: starts from the active Theme and applies tweaks below.")
      .addToggle((tg) => {
        tg.setValue(s.useOverrides).onChange(async (v) => {
          s.useOverrides = v;
          await this.plugin.saveSettings();
          this.display();
        });
      });

    if (!s.useOverrides) return;

    // Colors
    new Setting(containerEl).setName("Colors").setHeading();
    addThemedColor("Bold Text (Strong)", () => s.overrideStrong, DEFAULT_SETTINGS.overrideStrong);
    addThemedColor("Italic Text (Em)", () => s.overrideEm, DEFAULT_SETTINGS.overrideEm);
    addThemedColor("Inline Code", () => s.overrideCode, DEFAULT_SETTINGS.overrideCode);
    addThemedColor("Inline Code Background", () => s.overrideCodeBg, DEFAULT_SETTINGS.overrideCodeBg);
    addThemedColor("Links", () => s.overrideLink, DEFAULT_SETTINGS.overrideLink);
    addThemedColor("Headers (H1–H6)", () => s.overrideHeader, DEFAULT_SETTINGS.overrideHeader);

    // Typography
    new Setting(containerEl).setName("Typography").setHeading();
    addDropdown("Interface Font (UI)", INTERFACE_FONTS, () => s.overrideFontInterface, (v) => (s.overrideFontInterface = v));
    addDropdown("Text Font (Notes & Reading)", TEXT_FONTS, () => s.overrideFontText, (v) => (s.overrideFontText = v));
    addDropdown("Monospace Font", MONO_FONTS, () => s.overrideFontMonospace, (v) => (s.overrideFontMonospace = v));
    addSlider("Inline Code Size (em)", 0.75, 1.1, 0.025, () => s.overrideCodeSize, (v) => (s.overrideCodeSize = v));

    // Paragraphs & Reading Layout
    new Setting(containerEl).setName("Paragraphs & Reading Layout").setHeading();
    addSlider("Space Between Paragraphs (rem)", 0, 2.5, 0.1, () => s.overridePSpacing, (v) => (s.overridePSpacing = v));
    addSlider("First-Line Indent Size (em)", 0, 3, 0.25, () => s.overrideIndent, (v) => (s.overrideIndent = v));
    addSlider("New Line Top Padding (em)", 0, 1.5, 0.05, () => s.overrideLinePadTop, (v) => (s.overrideLinePadTop = v));
    addSlider("New Line Bottom Padding (em)", 0, 1.5, 0.05, () => s.overrideLinePadBottom, (v) => (s.overrideLinePadBottom = v));
    addSlider("Line Height", 1.2, 2.2, 0.05, () => s.overrideLineHeight, (v) => (s.overrideLineHeight = v));
    addSlider("Readable Column Width (px)", 500, 1100, 20, () => s.overrideLineWidth, (v) => (s.overrideLineWidth = v));
    addSlider("Body Font Size (px)", 14, 24, 1, () => s.overrideFontSize, (v) => (s.overrideFontSize = v));
    addDropdown(
      "Paragraph Alignment",
      { initial: "Theme Default", left: "Left", justify: "Justify" },
      () => s.overrideTextAlign,
      (v) => (s.overrideTextAlign = v)
    );
    addSlider("List Item Spacing (em)", 0, 0.6, 0.025, () => s.overrideListSpacing, (v) => (s.overrideListSpacing = v));
    addSlider("Sublist Item Spacing (em)", 0, 0.6, 0.025, () => s.overrideSublistSpacing, (v) => (s.overrideSublistSpacing = v));
    addSlider("Heading Top Spacing (rem)", 0.5, 4, 0.25, () => s.overrideHeadingSpacing, (v) => (s.overrideHeadingSpacing = v));
    addSlider("Heading Size Scale", 0.8, 1.4, 0.05, () => s.overrideHeadingScale, (v) => (s.overrideHeadingScale = v));
    addDropdown(
      "Link Underline",
      {
        "cv-link-theme": "Theme Default",
        "cv-link-none": "Never Underline",
        "cv-link-hover": "Underline on Hover",
        "cv-link-always": "Always Underline",
      },
      () => s.overrideLinkStyle,
      (v) => (s.overrideLinkStyle = v)
    );

    // Tables
    new Setting(containerEl).setName("Tables").setHeading();
    new Setting(containerEl).setName("Custom Table Text Alignment").addToggle((tg) => {
      tg.setValue(s.tableAlignStyle).onChange(async (v) => {
        s.tableAlignStyle = v;
        await this.plugin.saveSettings();
        this.display();
      });
    });
    if (s.tableAlignStyle) {
      addDropdown(
        "Table Horizontal Alignment",
        {
          "cv-td-halign-default": "Default (Markdown)",
          "cv-td-halign-left": "Left",
          "cv-td-halign-center": "Center",
          "cv-td-halign-right": "Right",
          "cv-td-halign-justify": "Justify",
        },
        () => s.tableCellHalign,
        (v) => (s.tableCellHalign = v)
      );
      addDropdown(
        "Table Vertical Alignment",
        {
          "cv-td-valign-top": "Top",
          "cv-td-valign-middle": "Middle",
          "cv-td-valign-bottom": "Bottom",
        },
        () => s.tableCellValign,
        (v) => (s.tableCellValign = v)
      );
    }

    new Setting(containerEl).setName("Style Table Header").addToggle((tg) => {
      tg.setValue(s.tableHeaderStyle).onChange(async (v) => {
        s.tableHeaderStyle = v;
        await this.plugin.saveSettings();
        this.display();
      });
    });
    if (s.tableHeaderStyle) {
      addThemedColor("Header Background", () => s.overrideTableHeaderBg, DEFAULT_SETTINGS.overrideTableHeaderBg);
      addThemedColor("Header Text Color", () => s.overrideTableHeaderColor, DEFAULT_SETTINGS.overrideTableHeaderColor);
      addSlider("Header Font Size (em)", 0.75, 1.2, 0.05, () => s.overrideTableHeaderSize, (v) => (s.overrideTableHeaderSize = v));
      new Setting(containerEl).setName("Uppercase Table Header").addToggle((tg) => {
        tg.setValue(s.tableHeaderUppercase).onChange(async (v) => {
          s.tableHeaderUppercase = v;
          await this.plugin.saveSettings();
        });
      });
      addDropdown(
        "Header Horizontal Alignment",
        {
          "cv-th-halign-default": "Default (Table / Markdown)",
          "cv-th-halign-left": "Left",
          "cv-th-halign-center": "Center",
          "cv-th-halign-right": "Right",
        },
        () => s.tableHeaderHalign,
        (v) => (s.tableHeaderHalign = v)
      );
      addDropdown(
        "Header Vertical Alignment",
        {
          "cv-th-valign-default": "Default (Table / Top)",
          "cv-th-valign-top": "Top",
          "cv-th-valign-middle": "Middle",
          "cv-th-valign-bottom": "Bottom",
        },
        () => s.tableHeaderValign,
        (v) => (s.tableHeaderValign = v)
      );
    }

    new Setting(containerEl).setName("Style First Column").addToggle((tg) => {
      tg.setValue(s.tableFirstcolStyle).onChange(async (v) => {
        s.tableFirstcolStyle = v;
        await this.plugin.saveSettings();
        this.display();
      });
    });
    if (s.tableFirstcolStyle) {
      addThemedColor("First Column Background", () => s.overrideTableFirstcolBg, DEFAULT_SETTINGS.overrideTableFirstcolBg);
      addThemedColor("First Column Text Color", () => s.overrideTableFirstcolColor, DEFAULT_SETTINGS.overrideTableFirstcolColor);
      addDropdown(
        "First Column Weight",
        { "400": "Normal (400)", "500": "Medium (500)", "600": "Semibold (600)", "700": "Bold (700)" },
        () => s.overrideTableFirstcolWeight,
        (v) => (s.overrideTableFirstcolWeight = v)
      );
      addDropdown(
        "First Column Horizontal Alignment",
        {
          "cv-fc-halign-default": "Default (Table / Markdown)",
          "cv-fc-halign-left": "Left",
          "cv-fc-halign-center": "Center",
          "cv-fc-halign-right": "Right",
        },
        () => s.tableFirstcolHalign,
        (v) => (s.tableFirstcolHalign = v)
      );
      addDropdown(
        "First Column Vertical Alignment",
        {
          "cv-fc-valign-default": "Default (Table / Top)",
          "cv-fc-valign-top": "Top",
          "cv-fc-valign-middle": "Middle",
          "cv-fc-valign-bottom": "Bottom",
        },
        () => s.tableFirstcolValign,
        (v) => (s.tableFirstcolValign = v)
      );
    }

    new Setting(containerEl).setName("Zebra Striped Rows").addToggle((tg) => {
      tg.setValue(s.tableStriped).onChange(async (v) => {
        s.tableStriped = v;
        await this.plugin.saveSettings();
      });
    });
    new Setting(containerEl).setName("Row Hover Highlight").addToggle((tg) => {
      tg.setValue(s.tableHover).onChange(async (v) => {
        s.tableHover = v;
        await this.plugin.saveSettings();
      });
    });
  }
}
