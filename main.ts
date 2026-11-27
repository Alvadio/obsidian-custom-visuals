import { App, ItemView, Plugin, PluginSettingTab, Setting, WorkspaceLeaf } from "obsidian";

const VIEW_TYPE_CUSTOM_VISUALS = "custom-visuals-panel";

interface ThemedColor {
  light: string;
  dark: string;
}

interface CustomVisualsSettings {
  darkPalette: string;
  lightPalette: string;
  useOverrides: boolean;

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
  overrideFoldDuration: number;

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
  overrideFoldDuration: 180,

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
  "--override-fold-duration",
  "--override-table-header-bg",
  "--override-table-header-color",
  "--override-table-header-size",
  "--override-table-firstcol-bg",
  "--override-table-firstcol-color",
  "--override-table-firstcol-weight",
];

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

  refreshOpenPanel() {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_CUSTOM_VISUALS)) {
      if (leaf.view instanceof CustomVisualsSidePanelView) {
        leaf.view.render();
      }
    }
  }

  async loadSettings() {
    const loaded = await this.loadData();
    this.settings = Object.assign(cloneDefaults(), loaded);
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
      "--override-fold-duration": `${s.overrideFoldDuration}ms`,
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

class CustomVisualsSidePanelView extends ItemView {
  plugin: CustomVisualsPlugin;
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
    this.render();
  }

  render() {
    const container = this.contentEl;
    const scrollTop = container.scrollTop;
    container.empty();
    container.addClass("cv-panel");

    const s = this.plugin.settings;
    const isDark = document.body.classList.contains("theme-dark");
    const modeKey = isDark ? "dark" : "light";

    // Header
    const header = container.createDiv({ cls: "cv-panel-header" });
    const titleWrap = header.createDiv({ cls: "cv-panel-title-wrap" });
    titleWrap.createSpan({ cls: "cv-panel-title", text: "Custom Visuals" });
    titleWrap.createSpan({
      cls: "cv-panel-badge",
      text: isDark ? "Dark" : "Light",
    });

    const resetAllBtn = header.createEl("button", {
      cls: "cv-panel-icon-btn",
      text: "↺ Reset",
      attr: { title: "Reset all settings to defaults" },
    });
    resetAllBtn.addEventListener("click", async () => {
      await this.plugin.resetAllSettings();
    });

    // Helper builders
    const addSelectRow = (
      parent: HTMLElement,
      label: string,
      options: Record<string, string>,
      get: () => string,
      set: (v: string) => void,
      highlight = false
    ) => {
      const row = parent.createDiv({ cls: "cv-panel-row" });
      const lbl = row.createSpan({ cls: "cv-panel-label", text: label });
      if (highlight) lbl.addClass("is-active-mode");

      const select = row.createEl("select", { cls: "dropdown cv-panel-select" });
      for (const [val, text] of Object.entries(options)) {
        const opt = select.createEl("option", { value: val, text });
        if (val === get()) opt.selected = true;
      }
      select.addEventListener("change", async () => {
        set(select.value);
        await this.plugin.saveSettings(false);
      });
    };

    const addToggleRow = (
      parent: HTMLElement,
      label: string,
      get: () => boolean,
      set: (v: boolean) => void,
      rerenderOnToggle = false
    ) => {
      const row = parent.createDiv({ cls: "cv-panel-row" });
      row.createSpan({ cls: "cv-panel-label", text: label });

      const toggle = row.createDiv({ cls: "checkbox-container" });
      if (get()) toggle.addClass("is-enabled");
      toggle.addEventListener("click", async () => {
        const next = !get();
        set(next);
        toggle.toggleClass("is-enabled", next);
        await this.plugin.saveSettings(false);
        if (rerenderOnToggle) this.render();
      });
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
      def: number
    ) => {
      const block = parent.createDiv({ cls: "cv-panel-slider-block" });
      const head = block.createDiv({ cls: "cv-panel-slider-head" });
      head.createSpan({ cls: "cv-panel-label", text: label });

      const valWrap = head.createDiv({ cls: "cv-panel-slider-val" });
      const valText = valWrap.createSpan({ text: `${get()}${unit}` });
      const resetBtn = valWrap.createEl("button", {
        cls: "cv-panel-mini-reset",
        text: "↺",
        attr: { title: `Reset to ${def}${unit}` },
      });

      const slider = block.createEl("input", {
        cls: "slider cv-panel-slider",
        type: "range",
        attr: {
          min: String(min),
          max: String(max),
          step: String(step),
          value: String(get()),
        },
      });

      // Live visual feedback while dragging
      slider.addEventListener("input", () => {
        const num = Number(slider.value);
        set(num);
        valText.setText(`${num}${unit}`);
        this.plugin.applySettings();
      });

      // Persist when drag finishes
      slider.addEventListener("change", async () => {
        await this.plugin.saveData(this.plugin.settings);
      });

      resetBtn.addEventListener("click", async () => {
        set(def);
        slider.value = String(def);
        valText.setText(`${def}${unit}`);
        await this.plugin.saveSettings(false);
      });
    };

    const addColorItem = (
      parent: HTMLElement,
      label: string,
      get: () => ThemedColor,
      def: ThemedColor
    ) => {
      const item = parent.createDiv({ cls: "cv-panel-color-item" });
      const left = item.createDiv({ cls: "cv-panel-color-left" });
      const input = left.createEl("input", {
        cls: "cv-panel-color-input",
        type: "color",
        attr: { value: get()[modeKey] },
      });
      left.createSpan({ cls: "cv-panel-color-name", text: label });

      const resetBtn = item.createEl("button", {
        cls: "cv-panel-mini-reset",
        text: "↺",
        attr: { title: `Reset to ${def[modeKey]}` },
      });

      // Instant feedback while dragging color picker
      input.addEventListener("input", () => {
        get()[modeKey] = input.value;
        this.plugin.applySettings();
      });

      input.addEventListener("change", async () => {
        await this.plugin.saveData(this.plugin.settings);
      });

      resetBtn.addEventListener("click", async () => {
        get()[modeKey] = def[modeKey];
        input.value = def[modeKey];
        await this.plugin.saveSettings(false);
      });
    };

    const createSection = (id: string, title: string): HTMLElement => {
      const details = container.createEl("details", { cls: "cv-panel-section" });
      if (this.openSections[id]) details.setAttribute("open", "");
      details.createEl("summary", { text: title });
      details.addEventListener("toggle", () => {
        this.openSections[id] = details.open;
      });
      return details.createDiv({ cls: "cv-panel-section-body" });
    };

    // Theme Presets Card
    const presetsCard = container.createDiv({ cls: "cv-panel-card" });
    addSelectRow(
      presetsCard,
      "Dark Theme",
      DARK_PALETTES,
      () => s.darkPalette,
      (v) => (s.darkPalette = v),
      isDark
    );
    addSelectRow(
      presetsCard,
      "Light Theme",
      LIGHT_PALETTES,
      () => s.lightPalette,
      (v) => (s.lightPalette = v),
      !isDark
    );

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
      container.scrollTop = scrollTop;
      return;
    }

    // 1. Colors
    const colorsBody = createSection("colors", "Colors");
    const colorGrid = colorsBody.createDiv({ cls: "cv-panel-color-grid" });
    addColorItem(colorGrid, "Bold", () => s.overrideStrong, DEFAULT_SETTINGS.overrideStrong);
    addColorItem(colorGrid, "Italic", () => s.overrideEm, DEFAULT_SETTINGS.overrideEm);
    addColorItem(colorGrid, "Code", () => s.overrideCode, DEFAULT_SETTINGS.overrideCode);
    addColorItem(colorGrid, "Code BG", () => s.overrideCodeBg, DEFAULT_SETTINGS.overrideCodeBg);
    addColorItem(colorGrid, "Links", () => s.overrideLink, DEFAULT_SETTINGS.overrideLink);
    addColorItem(colorGrid, "Headers", () => s.overrideHeader, DEFAULT_SETTINGS.overrideHeader);

    // 2. Typography
    const typoBody = createSection("typography", "Typography");
    addSelectRow(typoBody, "UI Font", INTERFACE_FONTS, () => s.overrideFontInterface, (v) => (s.overrideFontInterface = v));
    addSelectRow(typoBody, "Text Font", TEXT_FONTS, () => s.overrideFontText, (v) => (s.overrideFontText = v));
    addSelectRow(typoBody, "Mono Font", MONO_FONTS, () => s.overrideFontMonospace, (v) => (s.overrideFontMonospace = v));
    addSliderRow(typoBody, "Code Size", 0.75, 1.1, 0.025, "em", () => s.overrideCodeSize, (v) => (s.overrideCodeSize = v), DEFAULT_SETTINGS.overrideCodeSize);

    // 3. Reading Layout
    const layoutBody = createSection("layout", "Reading Layout");
    addSliderRow(layoutBody, "Body Font Size", 14, 24, 1, "px", () => s.overrideFontSize, (v) => (s.overrideFontSize = v), DEFAULT_SETTINGS.overrideFontSize);
    addSliderRow(layoutBody, "Line Height", 1.2, 2.2, 0.05, "", () => s.overrideLineHeight, (v) => (s.overrideLineHeight = v), DEFAULT_SETTINGS.overrideLineHeight);
    addSliderRow(layoutBody, "Column Width", 500, 1100, 20, "px", () => s.overrideLineWidth, (v) => (s.overrideLineWidth = v), DEFAULT_SETTINGS.overrideLineWidth);
    addSliderRow(layoutBody, "Paragraph Space", 0, 2.5, 0.1, "rem", () => s.overridePSpacing, (v) => (s.overridePSpacing = v), DEFAULT_SETTINGS.overridePSpacing);
    addSliderRow(layoutBody, "First-Line Indent", 0, 3, 0.25, "em", () => s.overrideIndent, (v) => (s.overrideIndent = v), DEFAULT_SETTINGS.overrideIndent);
    addSliderRow(layoutBody, "Line Pad Top", 0, 1.5, 0.05, "em", () => s.overrideLinePadTop, (v) => (s.overrideLinePadTop = v), DEFAULT_SETTINGS.overrideLinePadTop);
    addSliderRow(layoutBody, "Line Pad Bottom", 0, 1.5, 0.05, "em", () => s.overrideLinePadBottom, (v) => (s.overrideLinePadBottom = v), DEFAULT_SETTINGS.overrideLinePadBottom);
    addSliderRow(layoutBody, "List Spacing", 0, 0.6, 0.025, "em", () => s.overrideListSpacing, (v) => (s.overrideListSpacing = v), DEFAULT_SETTINGS.overrideListSpacing);
    addSliderRow(layoutBody, "Sublist Spacing", 0, 0.6, 0.025, "em", () => s.overrideSublistSpacing, (v) => (s.overrideSublistSpacing = v), DEFAULT_SETTINGS.overrideSublistSpacing);
    addSliderRow(layoutBody, "Heading Top Space", 0.5, 4, 0.25, "rem", () => s.overrideHeadingSpacing, (v) => (s.overrideHeadingSpacing = v), DEFAULT_SETTINGS.overrideHeadingSpacing);
    addSliderRow(layoutBody, "Heading Scale", 0.8, 1.4, 0.05, "x", () => s.overrideHeadingScale, (v) => (s.overrideHeadingScale = v), DEFAULT_SETTINGS.overrideHeadingScale);
    addSliderRow(layoutBody, "Fold Animation", 0, 400, 20, "ms", () => s.overrideFoldDuration, (v) => (s.overrideFoldDuration = v), DEFAULT_SETTINGS.overrideFoldDuration);
    addSelectRow(layoutBody, "Alignment", { initial: "Theme Default", left: "Left", justify: "Justify" }, () => s.overrideTextAlign, (v) => (s.overrideTextAlign = v));
    addSelectRow(
      layoutBody,
      "Link Underline",
      {
        "cv-link-theme": "Theme Default",
        "cv-link-none": "Never",
        "cv-link-hover": "On Hover",
        "cv-link-always": "Always",
      },
      () => s.overrideLinkStyle,
      (v) => (s.overrideLinkStyle = v)
    );

    // 4. Tables
    const tablesBody = createSection("tables", "Tables");
    addToggleRow(tablesBody, "Custom Cell Alignment", () => s.tableAlignStyle, (v) => (s.tableAlignStyle = v), true);
    if (s.tableAlignStyle) {
      const sub = tablesBody.createDiv({ cls: "cv-panel-subbox" });
      addSelectRow(
        sub,
        "Horizontal",
        {
          "cv-td-halign-default": "Default",
          "cv-td-halign-left": "Left",
          "cv-td-halign-center": "Center",
          "cv-td-halign-right": "Right",
          "cv-td-halign-justify": "Justify",
        },
        () => s.tableCellHalign,
        (v) => (s.tableCellHalign = v)
      );
      addSelectRow(
        sub,
        "Vertical",
        { "cv-td-valign-top": "Top", "cv-td-valign-middle": "Middle", "cv-td-valign-bottom": "Bottom" },
        () => s.tableCellValign,
        (v) => (s.tableCellValign = v)
      );
    }

    addToggleRow(tablesBody, "Style Table Header", () => s.tableHeaderStyle, (v) => (s.tableHeaderStyle = v), true);
    if (s.tableHeaderStyle) {
      const sub = tablesBody.createDiv({ cls: "cv-panel-subbox" });
      const thColors = sub.createDiv({ cls: "cv-panel-color-grid" });
      addColorItem(thColors, "Header BG", () => s.overrideTableHeaderBg, DEFAULT_SETTINGS.overrideTableHeaderBg);
      addColorItem(thColors, "Header Text", () => s.overrideTableHeaderColor, DEFAULT_SETTINGS.overrideTableHeaderColor);
      addSliderRow(sub, "Header Size", 0.75, 1.2, 0.05, "em", () => s.overrideTableHeaderSize, (v) => (s.overrideTableHeaderSize = v), DEFAULT_SETTINGS.overrideTableHeaderSize);
      addToggleRow(sub, "Uppercase", () => s.tableHeaderUppercase, (v) => (s.tableHeaderUppercase = v));
      addSelectRow(
        sub,
        "Header H-Align",
        { "cv-th-halign-default": "Default", "cv-th-halign-left": "Left", "cv-th-halign-center": "Center", "cv-th-halign-right": "Right" },
        () => s.tableHeaderHalign,
        (v) => (s.tableHeaderHalign = v)
      );
      addSelectRow(
        sub,
        "Header V-Align",
        { "cv-th-valign-default": "Default", "cv-th-valign-top": "Top", "cv-th-valign-middle": "Middle", "cv-th-valign-bottom": "Bottom" },
        () => s.tableHeaderValign,
        (v) => (s.tableHeaderValign = v)
      );
    }

    addToggleRow(tablesBody, "Style First Column", () => s.tableFirstcolStyle, (v) => (s.tableFirstcolStyle = v), true);
    if (s.tableFirstcolStyle) {
      const sub = tablesBody.createDiv({ cls: "cv-panel-subbox" });
      const fcColors = sub.createDiv({ cls: "cv-panel-color-grid" });
      addColorItem(fcColors, "1st Col BG", () => s.overrideTableFirstcolBg, DEFAULT_SETTINGS.overrideTableFirstcolBg);
      addColorItem(fcColors, "1st Col Text", () => s.overrideTableFirstcolColor, DEFAULT_SETTINGS.overrideTableFirstcolColor);
      addSelectRow(
        sub,
        "Weight",
        { "400": "Normal (400)", "500": "Medium (500)", "600": "Semibold (600)", "700": "Bold (700)" },
        () => s.overrideTableFirstcolWeight,
        (v) => (s.overrideTableFirstcolWeight = v)
      );
      addSelectRow(
        sub,
        "1st Col H-Align",
        { "cv-fc-halign-default": "Default", "cv-fc-halign-left": "Left", "cv-fc-halign-center": "Center", "cv-fc-halign-right": "Right" },
        () => s.tableFirstcolHalign,
        (v) => (s.tableFirstcolHalign = v)
      );
      addSelectRow(
        sub,
        "1st Col V-Align",
        { "cv-fc-valign-default": "Default", "cv-fc-valign-top": "Top", "cv-fc-valign-middle": "Middle", "cv-fc-valign-bottom": "Bottom" },
        () => s.tableFirstcolValign,
        (v) => (s.tableFirstcolValign = v)
      );
    }

    addToggleRow(tablesBody, "Zebra Striped Rows", () => s.tableStriped, (v) => (s.tableStriped = v));
    addToggleRow(tablesBody, "Row Hover Highlight", () => s.tableHover, (v) => (s.tableHover = v));

    container.scrollTop = scrollTop;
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
    addSlider("Fold Uncover Animation (ms, 0 = Off)", 0, 400, 20, () => s.overrideFoldDuration, (v) => (s.overrideFoldDuration = v));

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
