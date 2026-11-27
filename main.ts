import { App, Plugin, PluginSettingTab, Setting } from "obsidian";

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
    this.addSettingTab(new CustomVisualsSettingTab(this.app, this));

    // Re-sync themed color overrides whenever Obsidian switches dark/light mode
    this.registerEvent(
      this.app.workspace.on("css-change", () => this.applySettings())
    );

    this.applySettings();
  }

  onunload() {
    this.clearBodyState();
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
    this.applySettings();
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

    // Table classes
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

    // CSS custom properties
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
