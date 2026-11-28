import { App, ItemView, Modal, Notice, Plugin, PluginSettingTab, Setting, WorkspaceLeaf, requireApiVersion, setIcon, type SettingDefinitionRender } from "obsidian";
import { ViewPlugin } from "@codemirror/view";
import { LineHeightIcon, WidthIcon } from "@radix-ui/react-icons";
import { createElement, type ReactNode, type ReactPortal } from "react";
import { createPortal, flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { Select, SliderField, Switch } from "./ui/controls";
import { QuoteIndent } from "./quote-indent";


const VIEW_TYPE_CUSTOM_VISUALS = "custom-visuals-panel";

interface ThemedColor {
  light: string;
  dark: string;
}

interface PresetValues {
  // Colors
  overrideStrong: ThemedColor;
  overrideEm: ThemedColor;
  overrideCode: ThemedColor;
  overrideCodeBg: ThemedColor;
  overrideLink: ThemedColor;
  overrideLinkHover: ThemedColor;
  overrideLinkUnresolved: ThemedColor;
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

type ColorMode = keyof ThemedColor;
type PresetPatch = Partial<PresetValues>;

interface SavedPreset {
  name: string;
  mode: ColorMode;
  base: string;
  values: PresetPatch;
}

const DEFAULT_OPEN_SECTIONS: Record<string, boolean> = {
  colors: true,
  typography: false,
  layout: false,
  tables: false,
};

interface PresetEditorState {
  visible: boolean;
  sections?: Record<string, boolean>;
}

interface CustomVisualsSettings extends PresetValues {
  darkPalette: string;
  lightPalette: string;
  useOverrides: boolean;
  foldDuration: number;
  customFonts: string[];
  savedPresets: Record<string, SavedPreset>;
  deletedPresets: string[];
  presetDrafts: Record<string, PresetPatch>;
  presetEditors: Record<string, PresetEditorState>;
  presetSelectionVersion: 2;
}

const TABLE_HORIZONTAL_AUTO = "cv-td-halign-default";
const TABLE_VERTICAL_AUTO = "cv-td-valign-default";

const DEFAULT_PRESET_VALUES: PresetValues = {

  overrideStrong: { light: "#222222", dark: "#DADADA" },
  overrideEm: { light: "#222222", dark: "#DADADA" },
  overrideCode: { light: "#222222", dark: "#DADADA" },
  overrideCodeBg: { light: "#FAFAFA", dark: "#242424" },
  overrideLink: { light: "#8A5CF5", dark: "#A68AF9" },
  overrideLinkHover: { light: "#A68AF9", dark: "#C5B6FC" },
  overrideLinkUnresolved: { light: "#8A5CF5", dark: "#A68AF9" },
  overrideHeader: { light: "#222222", dark: "#DADADA" },

  overrideFontInterface: "initial",
  overrideFontText: "initial",
  overrideFontMonospace: "initial",
  overrideCodeSize: 0.875,

  overridePSpacing: 1,
  overrideIndent: 0,
  overrideLinePadTop: 0,
  overrideLinePadBottom: 0,
  overrideLineHeight: 1.5,
  overrideLineWidth: 700,
  overrideFontSize: 16,
  overrideTextAlign: "initial",
  overrideListSpacing: 0.075,
  overrideSublistSpacing: 0.075,
  overrideHeadingSpacing: 2.5,
  overrideHeadingScale: 1,
  overrideLinkStyle: "cv-link-theme",

  tableCellHalign: TABLE_HORIZONTAL_AUTO,
  tableCellValign: TABLE_VERTICAL_AUTO,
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

const DEFAULT_SETTINGS: CustomVisualsSettings = {
  ...DEFAULT_PRESET_VALUES,
  darkPalette: "cv-dark-dracula",
  lightPalette: "cv-light-nordic",
  useOverrides: false,
  foldDuration: 180,
  customFonts: [],
  savedPresets: {},
  deletedPresets: [],
  presetDrafts: {},
  presetEditors: {},
  presetSelectionVersion: 2,
};

const presetKeys = Object.keys(DEFAULT_PRESET_VALUES) as (keyof PresetValues)[];
const paletteKey = (mode: ColorMode) => mode === "dark" ? "darkPalette" : "lightPalette";
const colorMode = (doc: Document = activeDocument): ColorMode => doc.body.classList.contains("theme-dark") ? "dark" : "light";
const obsidianPreset = (mode: ColorMode) => `cv-${mode}-none`;

const editedSuffix = "::edited";
const isEditedPreset = (id: string) => id.endsWith(editedSuffix);
const originalPreset = (id: string) => isEditedPreset(id) ? id.slice(0, -editedSuffix.length) : id;
const editedPreset = (id: string) => `${id}${editedSuffix}`;

type LegacyTableAlignment = Pick<PresetPatch, "tableCellHalign" | "tableCellValign"> & {
  tableAlignStyle?: boolean;
};

function migrateTableAlignment<T extends LegacyTableAlignment>(
  patch: T,
  inherited?: LegacyTableAlignment
): Omit<T, "tableAlignStyle"> {
  const { tableAlignStyle, ...values } = patch;
  const enabled = tableAlignStyle ?? inherited?.tableAlignStyle;
  if (!enabled) {
    if (inherited?.tableAlignStyle) {
      values.tableCellHalign = TABLE_HORIZONTAL_AUTO;
      values.tableCellValign = TABLE_VERTICAL_AUTO;
    } else {
      delete values.tableCellHalign;
      delete values.tableCellValign;
    }
  } else if (tableAlignStyle === true) {
    values.tableCellHalign ??= inherited?.tableCellHalign ?? TABLE_HORIZONTAL_AUTO;
    values.tableCellValign ??= inherited?.tableCellValign ?? "cv-td-valign-top";
  }
  return values;
}

function getPresetPatch(values: PresetValues, baseline: PresetValues, mode: ColorMode): PresetPatch {
  return Object.fromEntries(presetKeys.flatMap((key) => {
    const value = values[key];
    const base = baseline[key];
    const unchanged = typeof value === "object" && typeof base === "object"
      ? value[mode].toLowerCase() === base[mode].toLowerCase()
      : value === base;
    return unchanged ? [] : [[key, value]];
  }));
}

const cloneDefaults = (): CustomVisualsSettings =>
  structuredClone(DEFAULT_SETTINGS);

function parseCustomFonts(raw: string): string[] {
  const seen = new Set<string>();
  const fonts: string[] = [];
  for (const part of raw.split(/[,\n]/)) {
    const clean = part.replace(/['";{}]/g, "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    fonts.push(clean);
  }
  return fonts;
}

type StoredSettings = Partial<Omit<CustomVisualsSettings, "customFonts" | "savedPresets" | "presetDrafts" | "presetSelectionVersion">> & LegacyTableAlignment & {
  overrideFoldDuration?: number;
  presetSelectionVersion?: number;
  customFonts?: unknown;
  savedPresets?: Record<string, SavedPreset & { values: LegacyTableAlignment }>;
  presetDrafts?: Record<string, PresetPatch & LegacyTableAlignment>;
};

function sanitizePresetPatch(raw: unknown): PresetPatch {
  if (!raw || typeof raw !== "object") return {};
  const source = raw as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const key of presetKeys) {
    const val = source[key];
    if (val === undefined) continue;
    const def = DEFAULT_PRESET_VALUES[key];
    if (typeof def === "object") {
      if (val && typeof val === "object") {
        const pair = val as Record<string, unknown>;
        if (typeof pair.light === "string" && typeof pair.dark === "string") {
          patch[key] = { light: pair.light, dark: pair.dark };
        }
      }
    } else if (typeof def === "number") {
      if (typeof val === "number" && Number.isFinite(val)) patch[key] = val;
    } else if (typeof def === "boolean") {
      if (typeof val === "boolean") patch[key] = val;
    } else if (typeof val === "string") {
      patch[key] = val;
    }
  }
  return patch;
}

const DARK_PALETTES: Record<string, string> = {
  "cv-dark-none": "Obsidian Default",
  "cv-dark-dracula": "Dracula Classic",
  "cv-dark-noir": "Aperture Noir",
  "cv-dark-nordic": "Nordic Night",
  "cv-dark-cyber": "Cyberpunk Neon",
};

const LIGHT_PALETTES: Record<string, string> = {
  "cv-light-none": "Obsidian Default",
  "cv-light-dracula": "Dracula Day-Mode",
  "cv-light-editorial": "Aperture Editorial",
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

const PRESET_VARIABLES: [keyof PresetValues, string, string?][] = [
  ["overrideStrong", "strong"],
  ["overrideEm", "em"],
  ["overrideCode", "code"],
  ["overrideCodeBg", "code-bg"],
  ["overrideLink", "link"],
  ["overrideLinkHover", "link-hover"],
  ["overrideLinkUnresolved", "link-unresolved"],
  ["overrideHeader", "header"],
  ["overrideFontInterface", "font-interface"],
  ["overrideFontText", "font-text"],
  ["overrideFontMonospace", "font-monospace"],
  ["overrideCodeSize", "code-size", "em"],
  ["overridePSpacing", "p-spacing", "rem"],
  ["overrideIndent", "indent", "em"],
  ["overrideLinePadTop", "line-pad-top", "em"],
  ["overrideLinePadBottom", "line-pad-bottom", "em"],
  ["overrideLineHeight", "line-height"],
  ["overrideLineWidth", "line-width", "px"],
  ["overrideFontSize", "font-size", "px"],
  ["overrideTextAlign", "text-align"],
  ["overrideListSpacing", "list-spacing", "em"],
  ["overrideSublistSpacing", "sublist-spacing", "em"],
  ["overrideHeadingSpacing", "heading-spacing", "rem"],
  ["overrideHeadingScale", "heading-scale"],
  ["overrideTableHeaderBg", "table-header-bg"],
  ["overrideTableHeaderColor", "table-header-color"],
  ["overrideTableHeaderSize", "table-header-size", "em"],
  ["overrideTableFirstcolBg", "table-firstcol-bg"],
  ["overrideTableFirstcolColor", "table-firstcol-color"],
  ["overrideTableFirstcolWeight", "table-firstcol-weight"],
];

const INITIAL_PRESET_VALUES: Partial<Record<keyof PresetValues, string>> = {
  overrideFontInterface: "var(--font-interface-override), var(--font-interface-theme), var(--default-font, '??'), var(--font-default)",
  overrideFontText: "var(--font-text-override), var(--font-text-theme), var(--font-default)",
  overrideFontMonospace: "var(--font-monospace-override), var(--font-monospace-theme), var(--font-monospace-default)",
  overrideTextAlign: "start",
};

function cssColorToHex(doc: Document, expr: string, fallback: string): string {
  const probe = doc.body.createDiv({ cls: "cv-theme-color-probe" });
  probe.style.setProperty("--cv-theme-color-probe", expr);
  const resolved = (doc.defaultView ?? activeWindow).getComputedStyle(probe).color;
  probe.remove();
  const match = resolved.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (!match) return fallback;
  if (match[4] !== undefined && Number.parseFloat(match[4]) === 0) return fallback;
  const toHex = (n: string) => Number.parseInt(n, 10).toString(16).padStart(2, "0");
  return `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}`.toUpperCase();
}

function presetCssValue(key: keyof PresetValues, value: PresetValues[keyof PresetValues], mode: ColorMode, unit: string): string {
  if (value === "initial") return INITIAL_PRESET_VALUES[key] ?? value;
  return typeof value === "object" ? value[mode] : `${value}${unit}`;
}

interface SegmentedOption {
  value: string;
  label: string;
  icon?: string;
  text?: string;
}

export default class CustomVisualsPlugin extends Plugin {
  settings: CustomVisualsSettings;
  private workingMode: ColorMode | null = null;
  private baseValues!: PresetValues;
  private presetBaseline!: PresetValues;
  private pendingSave = Promise.resolve();
  private stylesReady = false;
  private activeUnfoldObserver: MutationObserver | null = null;
  private activeUnfoldTimer: number | null = null;
  private styledDocuments = new Set<Document>();

  private mainDocument(): Document {
    return this.app.workspace.containerEl.ownerDocument;
  }

  private targetDocuments(): Document[] {
    const docs = new Set<Document>([this.mainDocument(), activeDocument]);
    this.app.workspace.iterateAllLeaves((leaf) => {
      docs.add(leaf.view.containerEl.ownerDocument);
    });
    for (const doc of Array.from(this.styledDocuments)) {
      if (!doc.defaultView || doc.defaultView.closed) {
        this.styledDocuments.delete(doc);
      } else {
        docs.add(doc);
      }
    }
    return [...docs];
  }

  async onload() {
    await this.loadSettings();
    this.registerEditorExtension(ViewPlugin.fromClass(QuoteIndent));

    this.registerView(
      VIEW_TYPE_CUSTOM_VISUALS,
      (leaf) => new CustomVisualsSidePanelView(leaf, this)
    );

    this.addRibbonIcon("swatch-book", "Open Custom Visuals panel", () => {
      void this.toggleSidePanel();
    });

    this.addCommand({
      id: "open-panel",
      name: "Open side panel",
      callback: () => this.activateSidePanel(),
    });

    this.addSettingTab(new CustomVisualsSettingTab(this.app, this));

    // Re-sync themed color overrides whenever Obsidian switches dark/light mode
    this.registerEvent(
      this.app.workspace.on("css-change", () => {
        const mode = colorMode(this.mainDocument());
        if (!this.stylesReady && this.areThemeStylesLoaded()) {
          this.openPreset(mode);
        } else if (this.workingMode === mode) {
          this.rememberDraft();
          this.openPreset(mode);
        }
        this.applySettings();
        this.refreshOpenPanel();
      })
    );

    // Obsidian may toggle body.theme-dark / body.theme-light after emitting css-change.
    const themeObserver = new MutationObserver(() => {
      if (this.workingMode === colorMode(this.mainDocument())) return;
      this.applySettings();
      this.refreshOpenPanel();
    });
    themeObserver.observe(this.mainDocument().body, { attributes: true, attributeFilter: ["class"] });
    this.register(() => themeObserver.disconnect());

    this.registerEvent(
      this.app.workspace.on("window-open", (_win, win) => {
        this.styledDocuments.add(win.document);
        this.applySettings();
      })
    );
    this.registerEvent(
      this.app.workspace.on("window-close", (_win, win) => {
        this.styledDocuments.delete(win.document);
      })
    );

    const syncWhenStylesReady = () => {
      if (this.stylesReady || !this.areThemeStylesLoaded()) return false;
      this.openPreset(colorMode(this.mainDocument()));
      this.applySettings();
      this.refreshOpenPanel();
      return true;
    };

    this.app.workspace.onLayoutReady(() => {
      syncWhenStylesReady();
    });

    if (!this.stylesReady) {
      const doc = this.mainDocument();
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
        if (syncWhenStylesReady()) stop();
      };
      const headObserver = new MutationObserver(check);
      headObserver.observe(doc.head, { childList: true, subtree: true });
      let attempts = 0;
      const poll = () => {
        if (syncWhenStylesReady() || ++attempts >= 20) {
          stop();
          return;
        }
        timerId = win.setTimeout(poll, 50);
      };
      win.requestAnimationFrame(poll);
      this.register(stop);
    }

    // Reveal animation in Edit mode only for lines added right after clicking a collapsed fold trigger
    this.registerDomEvent(this.app.workspace.containerEl, "pointerdown", (event) => {
      if (this.settings.foldDuration <= 0 || !event.target || !("closest" in event.target)) return;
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
            win.setTimeout(() => node.classList.remove("cv-unfold-line"), this.settings.foldDuration + 100);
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
      this.activeUnfoldTimer = win.setTimeout(() => this.stopUnfoldObserver(), 500);
    }, true);

    this.applySettings();
  }

  private stopUnfoldObserver() {
    this.activeUnfoldObserver?.disconnect();
    this.activeUnfoldObserver = null;
    if (this.activeUnfoldTimer !== null) {
      window.clearTimeout(this.activeUnfoldTimer);
      this.activeUnfoldTimer = null;
    }
  }

  onunload() {
    this.stopUnfoldObserver();
    this.clearBodyState();
    this.styledDocuments.clear();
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

    await workspace.revealLeaf(leaf);
  }

  async toggleSidePanel() {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_CUSTOM_VISUALS);
    if (existing.length > 0) {
      const leaf = existing[0];
      const rightSplit = this.app.workspace.rightSplit;
      if (rightSplit && rightSplit.collapsed) {
        await this.app.workspace.revealLeaf(leaf);
      } else {
        leaf.detach();
      }
      return;
    }
    await this.activateSidePanel();
  }

  setColorScheme(mode: ColorMode) {
    // Undocumented App helpers used to persist Obsidian's light/dark theme choice.
    interface InternalApp {
      changeTheme?: (theme: "obsidian" | "moonstone" | "system") => void;
      commands?: { executeCommandById?: (id: string) => void };
    }
    const internalApp = this.app as unknown as InternalApp;
    if (typeof internalApp.changeTheme === "function") {
      internalApp.changeTheme(mode === "dark" ? "obsidian" : "moonstone");
    } else if (mode !== colorMode()) {
      internalApp.commands?.executeCommandById?.("theme:toggle-light-dark");
    }
  }

  toggleColorScheme() {
    const next: ColorMode = colorMode() === "dark" ? "light" : "dark";
    this.setColorScheme(next);
  }

  refreshOpenPanel() {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_CUSTOM_VISUALS)) {
      if (leaf.view instanceof CustomVisualsSidePanelView) {
        leaf.view.render();
      }
    }
  }

  presetOptions(mode: ColorMode): Record<string, string> {
    const { savedPresets, deletedPresets, presetDrafts } = this.settings;
    const builtIns = mode === "dark" ? DARK_PALETTES : LIGHT_PALETTES;
    const defaultId = obsidianPreset(mode);
    const custom: [string, string][] = Object.entries(savedPresets)
      .filter(([, preset]) => preset.mode === mode)
      .reverse()
      .map(([id, preset]): [string, string] => [id, preset.name]);
    const preinstalled: [string, string][] = Object.entries(builtIns)
      .filter(([id]) => id !== defaultId && !deletedPresets.includes(id) && !savedPresets[id]);
    const defaultEntry: [string, string] = [defaultId, builtIns[defaultId]];
    const clean: Record<string, string> = Object.fromEntries([defaultEntry, ...custom, ...preinstalled]);
    const edited: [string, string][] = Object.entries(presetDrafts)
      .reverse()
      .filter(([id, draft]) => clean[id] && Object.keys(draft).length > 0)
      .map(([id]): [string, string] => [editedPreset(id), `${clean[id]} (edited)`]);
    return Object.fromEntries([defaultEntry, ...edited, ...custom, ...preinstalled]);
  }

  basePreset(id: string): string {
    const original = originalPreset(id);
    return this.settings.savedPresets[original]?.base ?? original;
  }

  private factoryValues(id: string, mode: ColorMode): PresetValues {
    const values: PresetValues = structuredClone(DEFAULT_PRESET_VALUES);
    const doc = this.mainDocument();
    if (id === obsidianPreset(mode)) {
      if (mode === colorMode(doc)) {
        const textNormal = cssColorToHex(doc, "var(--text-normal)", values.overrideStrong[mode]);
        values.overrideStrong[mode] = textNormal;
        values.overrideEm[mode] = textNormal;
        values.overrideCode[mode] = textNormal;
        values.overrideHeader[mode] = textNormal;
        values.overrideCodeBg[mode] = cssColorToHex(doc, "var(--background-primary-alt)", values.overrideCodeBg[mode]);
        const accent = cssColorToHex(doc, "var(--text-accent)", values.overrideLink[mode]);
        values.overrideLink[mode] = accent;
        values.overrideLinkUnresolved[mode] = accent;
        values.overrideLinkHover[mode] = cssColorToHex(doc, "var(--text-accent-hover)", values.overrideLinkHover[mode]);
        const bodyFontSize = Number.parseFloat((doc.defaultView ?? activeWindow).getComputedStyle(doc.body).getPropertyValue("--font-text-size"));
        if (Number.isFinite(bodyFontSize) && bodyFontSize > 0) values.overrideFontSize = bodyFontSize;
      }
      return values;
    }
    const probe = doc.body.createDiv({ cls: `cv-panel-preset-preview cv-preset-probe ${id}` });
    const style = (doc.defaultView ?? activeWindow).getComputedStyle(probe);
    for (const [key, token] of PRESET_VARIABLES) {
      const value = style.getPropertyValue(`--theme-${token}`).trim();
      if (!value) continue;
      const fallback = values[key];
      if (typeof fallback === "object") {
        fallback[mode] = value;
      } else if (typeof fallback === "number") {
        Object.assign(values, { [key]: Number.parseFloat(value) });
      } else {
        Object.assign(values, { [key]: value });
      }
    }
    probe.remove();
    return values;
  }

  private areThemeStylesLoaded(): boolean {
    const doc = this.mainDocument();
    const probe = doc.body.createDiv({ cls: "cv-panel-preset-preview cv-preset-probe cv-dark-dracula" });
    const loaded = Boolean((doc.defaultView ?? activeWindow).getComputedStyle(probe).getPropertyValue("--theme-strong").trim());
    probe.remove();
    return loaded;
  }

  ensureThemeBaseline() {
    if (this.stylesReady || !this.areThemeStylesLoaded()) return;
    this.openPreset(colorMode(this.mainDocument()));
    this.applySettings();
  }

  private openPreset(mode: ColorMode) {
    const id = this.settings[paletteKey(mode)];
    this.stylesReady = this.areThemeStylesLoaded();
    this.baseValues = this.factoryValues(this.basePreset(id), mode);
    const original = originalPreset(id);
    this.presetBaseline = { ...this.baseValues, ...structuredClone(this.settings.savedPresets[original]?.values ?? {}) };
    const draft = isEditedPreset(id) ? this.settings.presetDrafts[original] : undefined;
    Object.assign(this.settings, structuredClone({ ...this.presetBaseline, ...draft }));
    this.workingMode = mode;
  }

  private rememberDraft() {
    if (!this.workingMode) return;
    const key = paletteKey(this.workingMode);
    const id = this.settings[key];
    const original = originalPreset(id);
    const draft = this.currentDraft();
    if (Object.keys(draft).length) {
      this.settings.presetDrafts[original] = structuredClone(draft);
      const editor = this.settings.presetEditors[original] ??= { visible: this.settings.useOverrides };
      editor.visible = this.settings.useOverrides;
      if (!isEditedPreset(id)) {
        const panel = this.app.workspace.getLeavesOfType(VIEW_TYPE_CUSTOM_VISUALS)
          .map((leaf) => leaf.view).find((view) => view instanceof CustomVisualsSidePanelView);
        editor.sections = panel?.sectionState();
      }
      this.settings[key] = editedPreset(original);
    } else if (isEditedPreset(id)) {
      this.removeDraft(original);
      this.settings[key] = original;
    }
  }

  private removeDraft(id: string) {
    delete this.settings.presetDrafts[id];
    delete this.settings.presetEditors[id];
  }

  editorState(id: string): PresetEditorState | undefined {
    return isEditedPreset(id) ? this.settings.presetEditors[originalPreset(id)] : undefined;
  }

  saveEditorSections(sections: Record<string, boolean>) {
    const id = this.settings[paletteKey(colorMode())];
    if (!isEditedPreset(id)) return;
    const editor = this.settings.presetEditors[originalPreset(id)] ??= { visible: this.settings.useOverrides };
    editor.sections = { ...sections };
    void this.saveSettings(false);
  }

  currentBaseline(): PresetValues {
    return this.presetBaseline;
  }

  currentDraft(): PresetPatch {
    return getPresetPatch(this.settings, this.presetBaseline, this.workingMode ?? colorMode());
  }

  private effectivePatch(): PresetPatch {
    return getPresetPatch(this.settings, this.baseValues, this.workingMode ?? colorMode());
  }

  updatePresetPreview(preview: HTMLElement) {
    const mode = this.workingMode ?? colorMode();
    const patch = this.effectivePatch();
    for (const [key, token, unit = ""] of PRESET_VARIABLES) {
      const value = patch[key];
      const variable = `--theme-${token}`;
      if (value !== undefined) {
        preview.style.setProperty(variable, presetCssValue(key, value, mode, unit));
      } else {
        preview.style.removeProperty(variable);
      }
    }
  }

  async selectPreset(mode: ColorMode, id: string) {
    this.rememberDraft();
    if (!Object.prototype.hasOwnProperty.call(this.presetOptions(mode), id)) return;
    this.settings[paletteKey(mode)] = id;
    if (mode === colorMode()) {
      this.settings.useOverrides = this.editorState(id)?.visible ?? isEditedPreset(id);
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_CUSTOM_VISUALS)) {
        if (leaf.view instanceof CustomVisualsSidePanelView) leaf.view.resetSectionContext();
      }
    }
    this.openPreset(colorMode());
    await this.saveSettings();
  }

  async savePreset(name: string, mode: ColorMode, source: string, startEditing: boolean) {
    this.rememberDraft();
    if (!Object.prototype.hasOwnProperty.call(this.presetOptions(mode), source)) return false;
    const original = originalPreset(source);
    const id = `cv-custom-${crypto.randomUUID()}`;
    this.settings.savedPresets[id] = {
      name,
      mode,
      base: this.basePreset(original),
      values: structuredClone({
        ...this.settings.savedPresets[original]?.values,
        ...(isEditedPreset(source) ? this.settings.presetDrafts[original] : undefined),
      }),
    };
    if (!startEditing && isEditedPreset(source)) this.removeDraft(original);
    this.settings[paletteKey(mode)] = id;
    if (mode === colorMode()) this.settings.useOverrides = startEditing;
    this.openPreset(colorMode());
    await this.saveSettings();
    return true;
  }

  canOverwritePreset(mode: ColorMode, source: string): boolean {
    if (!Object.prototype.hasOwnProperty.call(this.presetOptions(mode), source)) return false;
    return originalPreset(source) !== obsidianPreset(mode);
  }

  async updatePreset(mode: ColorMode, source: string): Promise<boolean> {
    this.rememberDraft();
    if (!this.canOverwritePreset(mode, source)) return false;
    const original = originalPreset(source);
    const base = this.basePreset(original);
    const factory = this.factoryValues(base, mode);
    const merged: PresetValues = structuredClone({
      ...factory,
      ...this.settings.savedPresets[original]?.values,
      ...(isEditedPreset(source) ? this.settings.presetDrafts[original] : undefined),
    });
    const values = getPresetPatch(merged, factory, mode);
    const isBuiltIn = Boolean((mode === "dark" ? DARK_PALETTES : LIGHT_PALETTES)[original]);
    if (Object.keys(values).length || !isBuiltIn) {
      this.settings.savedPresets[original] = {
        name: this.settings.savedPresets[original]?.name ?? this.presetOptions(mode)[original] ?? original,
        mode,
        base,
        values,
      };
    } else {
      delete this.settings.savedPresets[original];
    }
    if (isEditedPreset(source)) this.removeDraft(original);
    this.settings[paletteKey(mode)] = original;
    if (mode === colorMode()) this.settings.useOverrides = false;
    this.openPreset(colorMode());
    await this.saveSettings();
    return true;
  }

  async deletePreset(mode: ColorMode, id: string) {
    this.rememberDraft();
    if (id === obsidianPreset(mode) || !Object.prototype.hasOwnProperty.call(this.presetOptions(mode), id)) return;
    const original = originalPreset(id);
    const key = paletteKey(mode);
    const deletingEdits = isEditedPreset(id);
    if (!deletingEdits) {
      if (this.settings.savedPresets[id]) delete this.settings.savedPresets[id];
      else this.settings.deletedPresets.push(id);
    }
    this.removeDraft(original);
    if (this.settings[key] === id || (!deletingEdits && originalPreset(this.settings[key]) === id)) {
      this.settings[key] = deletingEdits ? original : obsidianPreset(mode);
      if (mode === colorMode()) this.settings.useOverrides = false;
    }
    this.openPreset(colorMode());
    await this.saveSettings();
  }

  fontOptions(kind: "interface" | "text" | "mono"): Record<string, string> {
    const base = kind === "interface" ? INTERFACE_FONTS : kind === "text" ? TEXT_FONTS : MONO_FONTS;
    const existingLabels = new Set(Object.values(base).map((label) => label.toLowerCase()));
    const options: Record<string, string> = { ...base };
    for (const font of this.settings.customFonts) {
      if (existingLabels.has(font.toLowerCase())) continue;
      existingLabels.add(font.toLowerCase());
      const stack = kind === "mono" ? `'${font}', ui-monospace, monospace` : `'${font}', sans-serif`;
      options[stack] = font;
    }
    return options;
  }

  exportPresetsJson(): string {
    return JSON.stringify(
      { version: 1, presets: Object.values(this.settings.savedPresets) },
      null,
      2
    );
  }

  async importPresetsJson(raw: string): Promise<number> {
    const parsed: unknown = JSON.parse(raw);
    const items = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as Record<string, unknown>).presets)
        ? (parsed as Record<string, unknown>).presets as unknown[]
        : null;
    if (!items) throw new Error("Invalid presets JSON format.");

    let imported = 0;
    const usedNames = {
      light: new Set(Object.values(this.presetOptions("light")).map((n) => n.toLowerCase())),
      dark: new Set(Object.values(this.presetOptions("dark")).map((n) => n.toLowerCase())),
    };

    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const entry = item as Record<string, unknown>;
      const rawName = typeof entry.name === "string" ? entry.name.trim() : "";
      const mode = entry.mode;
      if (!rawName || (mode !== "light" && mode !== "dark")) continue;

      const builtIns = mode === "dark" ? DARK_PALETTES : LIGHT_PALETTES;
      const rawBase = typeof entry.base === "string" ? entry.base : "";
      const baseValid =
        Object.prototype.hasOwnProperty.call(builtIns, rawBase) ||
        Object.prototype.hasOwnProperty.call(this.settings.savedPresets, rawBase);
      const base = baseValid ? rawBase : obsidianPreset(mode);

      let name = rawName;
      let suffix = 2;
      while (usedNames[mode].has(name.toLowerCase())) {
        name = `${rawName} (${suffix++})`;
      }
      usedNames[mode].add(name.toLowerCase());

      this.settings.savedPresets[`cv-custom-${crypto.randomUUID()}`] = {
        name,
        mode,
        base,
        values: sanitizePresetPatch(entry.values),
      };
      imported++;
    }

    if (imported > 0) await this.saveSettings();
    return imported;
  }

  async restoreBuiltInPresets() {
    this.settings.deletedPresets = [];
    await this.saveSettings();
  }

  async resetPresetLibrary() {
    Object.assign(this.settings, {
      savedPresets: {}, deletedPresets: [], presetDrafts: {}, presetEditors: {}, useOverrides: false,
      darkPalette: DEFAULT_SETTINGS.darkPalette, lightPalette: DEFAULT_SETTINGS.lightPalette,
    });
    this.openPreset(colorMode());
    await this.saveSettings();
  }

  async loadSettings() {
    const rawData: unknown = await this.loadData();
    const { overrideFoldDuration, ...stored }: StoredSettings =
      rawData && typeof rawData === "object" ? rawData : {};
    const loaded = stored.presetSelectionVersion === 2 ? stored : migrateTableAlignment(stored);
    this.settings = {
      ...cloneDefaults(),
      ...loaded,
      presetSelectionVersion: 2,
      foldDuration: loaded.foldDuration ?? overrideFoldDuration ?? DEFAULT_SETTINGS.foldDuration,
      customFonts: Array.isArray(loaded.customFonts)
        ? parseCustomFonts(loaded.customFonts.filter((font): font is string => typeof font === "string").join(","))
        : [],
    };
    if (stored.presetSelectionVersion !== 2) {
      const presets: Record<string, SavedPreset & { values: LegacyTableAlignment }> = stored.savedPresets ?? {};
      const drafts: Record<string, PresetPatch & LegacyTableAlignment> = stored.presetDrafts ?? {};
      this.settings.savedPresets = Object.fromEntries(
        Object.entries(presets).map(([id, preset]): [string, SavedPreset] => [
          id, { ...preset, values: migrateTableAlignment(preset.values) },
        ])
      );
      this.settings.presetDrafts = Object.fromEntries(
        Object.entries(drafts)
          .map(([id, draft]): [string, PresetPatch] => [
            id, migrateTableAlignment(draft, presets[id]?.values),
          ])
          .filter(([, draft]) => Object.keys(draft).length > 0)
      );
    }
    for (const mode of ["light", "dark"] as const) {
      const key = paletteKey(mode);
      const legacyId = `cv-custom-legacy-${mode}`;
      const imported = this.settings.savedPresets[legacyId];
      if (imported) {
        delete this.settings.savedPresets[legacyId];
        const builtIns = mode === "dark" ? DARK_PALETTES : LIGHT_PALETTES;
        const baseValid =
          (Object.prototype.hasOwnProperty.call(builtIns, imported.base) &&
            !this.settings.deletedPresets.includes(imported.base)) ||
          Object.prototype.hasOwnProperty.call(this.settings.savedPresets, imported.base);
        const baseId = baseValid ? imported.base : obsidianPreset(mode);
        const combined = { ...imported.values, ...this.settings.presetDrafts[legacyId] };
        delete this.settings.presetDrafts[legacyId];
        delete this.settings.presetEditors[legacyId];
        if (Object.keys(combined).length > 0 && !this.settings.presetDrafts[baseId]) {
          this.settings.presetDrafts[baseId] = combined;
        }
        if (originalPreset(this.settings[key]) === legacyId) {
          this.settings[key] = Object.keys(this.settings.presetDrafts[baseId] ?? {}).length
            ? editedPreset(baseId)
            : baseId;
        }
      }
      const id = this.settings[key];
      const options = this.presetOptions(mode);
      if (!Object.prototype.hasOwnProperty.call(options, id)) {
        const original = originalPreset(id);
        this.settings[key] = Object.prototype.hasOwnProperty.call(options, original) ? original : obsidianPreset(mode);
      }
      if (loaded.presetDrafts) {
        if (!loaded.presetSelectionVersion && Object.keys(this.settings.presetDrafts[id] ?? {}).length) {
          this.settings[key] = editedPreset(id);
        }
        continue;
      }
      const legacy = sanitizePresetPatch(
        Object.fromEntries(Object.entries(loaded).filter(([, value]) => value !== "initial"))
      );
      const base = this.factoryValues(this.settings[key], mode);
      const patch = getPresetPatch({ ...base, ...legacy }, base, mode);
      if (this.settings.useOverrides) {
        if (Object.keys(patch).length) {
          this.settings.presetDrafts[this.settings[key]] = patch;
          this.settings[key] = editedPreset(this.settings[key]);
        }
      } else {
        // Older versions kept edits on disk while their override switch was off.
        const edited = getPresetPatch({ ...DEFAULT_PRESET_VALUES, ...legacy }, DEFAULT_PRESET_VALUES, mode);
        if (Object.keys(edited).length && Object.keys(patch).length) {
          this.settings.presetDrafts[this.settings[key]] = patch;
        }
      }
    }
    this.openPreset(colorMode());
  }

  async saveSettings(refreshPanel = true) {
    this.rememberDraft();
    this.applySettings();
    const snapshot = structuredClone(this.settings);
    const save = this.pendingSave.then(() => this.saveData(snapshot));
    this.pendingSave = save.catch(() => {});
    await save;
    if (refreshPanel) this.refreshOpenPanel();
  }

  async resetAllSettings() {
    const { savedPresets, deletedPresets, customFonts } = this.settings;
    this.settings = { ...cloneDefaults(), savedPresets, deletedPresets, customFonts };
    for (const mode of ["light", "dark"] as const) {
      const key = paletteKey(mode);
      if (!Object.prototype.hasOwnProperty.call(this.presetOptions(mode), this.settings[key])) this.settings[key] = obsidianPreset(mode);
    }
    this.openPreset(colorMode());
    await this.saveSettings();
  }

  private clearBodyState() {
    for (const doc of new Set([...this.styledDocuments, ...this.targetDocuments()])) {
      if (doc.defaultView?.closed) continue;
      const body = doc.body;
      Array.from(body.classList)
        .filter((cls) => cls.startsWith("cv-"))
        .forEach((cls) => body.classList.remove(cls));

      body.style.removeProperty("--cv-fold-duration");
      for (const [, token] of PRESET_VARIABLES) {
        body.style.removeProperty(`--override-${token}`);
      }
    }
  }

  applySettings() {
    this.clearBodyState();

    const s = this.settings;
    const mode = colorMode(this.mainDocument());
    if (this.workingMode !== mode) {
      this.rememberDraft();
      this.openPreset(mode);
      const id = s[paletteKey(mode)];
      s.useOverrides = this.editorState(id)?.visible ?? isEditedPreset(id);
    }

    const patch = this.effectivePatch();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_CUSTOM_VISUALS)) {
      if (leaf.view instanceof CustomVisualsSidePanelView) leaf.view.syncPresetPreview();
    }

    const darkCls = this.basePreset(s.darkPalette);
    const lightCls = this.basePreset(s.lightPalette);
    const foldDuration = `${s.foldDuration}ms`;
    const hasPatch = Object.keys(patch).length > 0;

    for (const doc of this.targetDocuments()) {
      this.styledDocuments.add(doc);
      const body = doc.body;
      body.classList.add(darkCls, lightCls);
      body.style.setProperty("--cv-fold-duration", foldDuration);
      if (!hasPatch) continue;

      body.classList.add("cv-use-overrides", s.overrideLinkStyle);

      if (patch.overrideFontSize !== undefined) body.classList.add("cv-override-font-size");
      if (patch.overrideLinkUnresolved !== undefined || patch.overrideLink !== undefined) {
        body.classList.add("cv-override-link-unresolved");
      }
      if (patch.overrideIndent !== undefined || patch.overrideLinePadTop !== undefined || patch.overrideLinePadBottom !== undefined) {
        body.classList.add("cv-override-paragraph-box");
      }
      if (patch.overrideLinePadTop !== undefined || patch.overrideLinePadBottom !== undefined) {
        body.classList.add("cv-override-line-pad");
      }
      if (patch.overrideListSpacing !== undefined || patch.overrideSublistSpacing !== undefined) {
        body.classList.add("cv-override-lists");
      }
      if (patch.overrideSublistSpacing !== undefined) body.classList.add("cv-override-sublist");
      if (patch.overridePSpacing !== undefined) body.classList.add("cv-override-p-spacing");
      if (patch.overrideHeadingSpacing !== undefined || patch.overridePSpacing !== undefined) {
        body.classList.add("cv-override-heading-spacing");
      }
      if (patch.overrideCodeSize !== undefined || patch.overrideHeadingScale !== undefined || patch.overrideCodeBg !== undefined) {
        body.classList.add("cv-override-heading-code");
      }
      if (patch.overrideTextAlign !== undefined) body.classList.add("cv-override-text-align");

      if (s.tableCellHalign !== TABLE_HORIZONTAL_AUTO || s.tableCellValign !== TABLE_VERTICAL_AUTO) {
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

      for (const [key, token, unit = ""] of PRESET_VARIABLES) {
        const value = patch[key];
        if (value !== undefined) {
          body.style.setProperty(`--override-${token}`, presetCssValue(key, value, mode, unit));
        }
      }
    }
  }
}

const SIDEBAR_SETTING_ICONS: Record<string, string> = {
  Preset: "swatch-book",
  Bold: "bold",
  Italic: "italic",
  Code: "code",
  "Code Background": "paint-bucket",
  Links: "link",
  "Link Hover": "link-2",
  "Unresolved Links": "unlink",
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
    if (preview) this.plugin.updatePresetPreview(preview);
    if (!header) return;

    const modified = Object.keys(this.plugin.currentDraft()).length > 0;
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
    if (this.plugin.settings.foldDuration <= 0 || view.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new ResizeObserver(reveal);
    const timeout = view.setTimeout(() => {
      reveal();
      this.stopSectionReveal?.();
    }, this.plugin.settings.foldDuration + 50);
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
    const controls: ReactPortal[] = [];
    let stickyPreset!: HTMLElement;
    const syncStickyOffset = () => {
      if (stickyPreset) container.style.setProperty("--cv-sticky-offset", `${stickyPreset.offsetHeight}px`);
    };
    const mountControl = (host: HTMLElement, control: ReturnType<typeof createElement>) => {
      controls.push(createPortal(control, host, String(controls.length)));
    };
    const finishRender = () => {
      flushSync(() => root.render(controls));
      syncStickyOffset();
      const observer = new ResizeObserver(syncStickyOffset);
      observer.observe(stickyPreset);
      this.stopStickySync = () => {
        observer.disconnect();
        this.stopStickySync = null;
      };
      container.scrollTop = scrollTop;
    };

    this.plugin.ensureThemeBaseline();
    const s = this.plugin.settings;
    container.style.setProperty("--cv-fold-duration", `${s.foldDuration}ms`);
    const d = this.plugin.currentBaseline();
    const isDark = this.contentEl.ownerDocument.body.classList.contains("theme-dark");
    const modeKey = isDark ? "dark" : "light";
    const selectedPreset = s[paletteKey(modeKey)];
    if (selectedPreset !== this.renderedPreset) {
      this.openSections = { ...DEFAULT_OPEN_SECTIONS, ...this.plugin.editorState(selectedPreset)?.sections };
      this.renderedPreset = selectedPreset;
    }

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
        if (!active) this.plugin.setColorScheme(mode);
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
    resetPopover.id = `${this.panelId}-reset`;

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
          await this.plugin.resetAllSettings();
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
        const modal = new Modal(this.app);
        modal.contentEl.addClass("cv-panel-reset-modal");
        const cancel = renderResetPrompt(modal.contentEl, () => modal.close());
        modal.open();
        cancel.focus();
      });
    }

    // Helper builders
    const createControlGroup = (
      parent: HTMLElement,
      label: string,
      toggle?: { name: string; enabled: boolean; set: (enabled: boolean) => void }
    ) => {
      const group = parent.createEl("fieldset", { cls: "cv-panel-control-group" });
      const legend = group.createEl("legend");
      if (!toggle) {
        legend.setText(label);
        return group.createDiv({ cls: "cv-panel-control-surface" });
      }

      group.addClass("cv-panel-toggle-group");
      const id = `${this.panelId}-${label.toLowerCase().replace(/\s+/g, "-")}`;
      appendSettingIcon(legend, toggle.name);
      legend.createSpan({ text: label, attr: { id: `${id}-label` } });
      group.setAttribute("aria-labelledby", `${id}-label`);
      const switchHost = legend.createSpan({ cls: "cv-panel-switch-host" });
      const content = group.createDiv({ cls: "cv-panel-toggle-content", attr: { id } });
      const sync = (enabled: boolean) => {
        group.toggleAttribute("data-expanded", enabled);
        content.toggleAttribute("inert", !enabled);
      };
      sync(toggle.enabled);
      mountControl(switchHost, createElement(Switch, {
        label: toggle.name,
        "aria-controls": id,
        defaultChecked: toggle.enabled,
        onCheckedChange: (enabled: boolean) => {
          toggle.set(enabled);
          sync(enabled);
          if (enabled) this.revealElement(group, stickyPreset);
          else this.stopSectionReveal?.();
          void this.plugin.saveSettings(false);
        },
      }));
      return content.createDiv({ cls: "cv-panel-control-surface" });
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
      const row = parent.createDiv({ cls: "cv-panel-row cv-panel-select-row" });
      const lblWrap = row.createDiv({ cls: "cv-panel-label-wrap" });
      const dot = lblWrap.createSpan({ cls: "cv-panel-override-dot" });
      appendSettingIcon(lblWrap, label);
      lblWrap.createSpan({ cls: "cv-panel-label", text: label });

      const updateDot = () => dot.toggleClass("is-modified", get() !== defVal);
      updateDot();

      const host = row.createDiv({ cls: "cv-panel-select-host" });
      const choices = { ...options };
      if (!(defVal in choices)) choices[defVal] = "Preset value";
      const current = get();
      if (!(current in choices)) choices[current] = current;
      mountControl(host, createElement(Select, {
        label,
        options: choices,
        initialValue: current,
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
      const row = parent.createDiv({ cls: "cv-panel-row cv-panel-segmented-row" });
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
          attr: { "aria-label": opt.label, type: "button" },
        });
        if (opt.icon) {
          setIcon(btn, opt.icon);
        } else {
          btn.setText(opt.text ?? opt.label);
        }
        btn.addEventListener("click", () => {
          set(opt.value);
          syncUI();
          void this.plugin.saveSettings(false);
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
      fullCard = false
    ) => {
      const row = fullCard ? parent : parent.createDiv({ cls: "cv-panel-row" });
      if (!fullCard) {
        const caption = row.createDiv({ cls: "cv-panel-label-wrap" });
        appendSettingIcon(caption, label);
        caption.createSpan({ cls: "cv-panel-label", text: label });
      }

      const host = row.createDiv({ cls: "cv-panel-switch-host" });
      let toggleRevision = 0;
      mountControl(host, createElement(Switch, {
        label,
        cardIcon: fullCard ? "sliders-horizontal" : undefined,
        defaultChecked: get(),
        onCheckedChange: (next: boolean) => {
          const revision = ++toggleRevision;
          set(next);
          void (async () => {
            await this.plugin.saveSettings(false);
            if (fullCard) {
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
          })();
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
          void this.plugin.saveSettings(false);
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
          "aria-label": `Reset ${label} color to ${def[modeKey]}`,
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

      input.addEventListener("change", () => {
        void this.plugin.saveSettings(false);
      });

      resetBtn.addEventListener("click", () => {
        get()[modeKey] = def[modeKey];
        input.value = def[modeKey];
        syncDot();
        void this.plugin.saveSettings(false);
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
      details.open = Boolean(this.openSections[id]);
      section.toggleAttribute("data-open", details.open);
      const summary = details.createEl("summary");
      const caption = summary.createSpan({ cls: "cv-panel-section-caption" });
      setIcon(caption.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } }), icon);
      caption.createSpan({ text: title });
      const chevron = summary.createSpan({ cls: "cv-panel-section-chevron", attr: { "aria-hidden": "true" } });
      setIcon(chevron, "chevron-down");

      const resetLabel = `Reset ${title} section`;
      const resetBtn = summary.createEl("button", {
        cls: "cv-panel-mini-reset cv-panel-section-reset",
        attr: { type: "button", "aria-label": resetLabel },
      });
      setIcon(resetBtn, "rotate-ccw");
      resetBtn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const restoreFocus = container.ownerDocument.activeElement === resetBtn;
        void (async () => {
          await onReset();
          if (restoreFocus) {
            const replacement = Array.from(container.querySelectorAll<HTMLButtonElement>(".cv-panel-section-reset"))
              .find((button) => button.getAttribute("aria-label") === resetLabel);
            replacement?.focus({ preventScroll: true });
          }
        })();
      });

      details.addEventListener("toggle", () => {
        if (!container.contains(section)) return;
        const wasOpen = this.openSections[id];
        this.openSections[id] = details.open;
        section.toggleAttribute("data-open", details.open);
        if (wasOpen !== details.open) this.plugin.saveEditorSections(this.openSections);
        if (!details.open) this.stopSectionReveal?.();
        else if (!wasOpen) this.revealElement(section, stickyPreset);
      });
      return details.createDiv({ cls: "cv-panel-section-body" });
    };

    stickyPreset = container.createDiv({ cls: "cv-panel-sticky-preset" });
    const selection = stickyPreset.createDiv({ cls: "cv-panel-row cv-panel-preset-picker" });
    const presetLabel = "Preset";
    appendSettingIcon(selection, presetLabel);
    const presetHost = selection.createDiv({ cls: "cv-panel-select-host" });

    const preview = container.createDiv({
      cls: `cv-panel-preset-preview ${this.plugin.basePreset(selectedPreset)}`,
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

    const tablePreview = preview.createDiv({ cls: "cv-panel-preview-table markdown-rendered" });
    const table = tablePreview.createEl("table");
    const tableHead = table.createEl("thead").createEl("tr");
    for (const heading of ["Waypoint", "Distance"]) {
      tableHead.createEl("th", { text: heading, attr: { scope: "col" } });
    }
    const tableBody = table.createEl("tbody");
    for (const [waypoint, distance] of [["Pine Ridge", "3 km"], ["River Bend", "5 km"]]) {
      const row = tableBody.createEl("tr");
      row.createEl("td", { text: waypoint });
      row.createEl("td", { text: distance });
    }

    const pickerSlot = controls.length;
    const presetPicker = (value: string, options: Record<string, string>) => {
      const ids = Object.keys(options);
      const saved = this.plugin.settings.savedPresets;
      const isCustomOption = (id: string) => isEditedPreset(id) || Boolean(saved[id]);
      const separators = ids.filter((id, index) => index === 1
        || (index > 1 && isCustomOption(ids[index - 1]) && !isCustomOption(id)));
      return createElement(Select, {
        label: presetLabel,
        options,
        initialValue: value,
        selectedValue: value,
        mutedValue: obsidianPreset(modeKey),
        showModifiedIndicator: true,
        markedValues: ids.filter(isEditedPreset),
        separatorBefore: separators,
        onChange: (id: string) => void this.plugin.selectPreset(modeKey, id),
      });
    };
    const initialOptions = this.plugin.presetOptions(modeKey);
    let pickerState = JSON.stringify([selectedPreset, initialOptions]);
    mountControl(presetHost, presetPicker(selectedPreset, initialOptions));

    selection.createSpan({ cls: "cv-panel-preset-status", attr: { role: "status" } });
    const createPreset = selection.createEl("button", {
      cls: "cv-panel-mini-reset",
      attr: { type: "button", "aria-label": "New preset" },
    });
    setIcon(createPreset, "plus");
    createPreset.addEventListener("click", () => new PresetNameModal(this.plugin, modeKey).open());

    const savePreset = selection.createEl("button", {
      cls: "cv-panel-mini-reset cv-panel-preset-save",
      attr: { type: "button", "aria-label": "Save preset", hidden: "" },
    });
    setIcon(savePreset, "save");
    savePreset.addEventListener("click", () => new PresetNameModal(this.plugin, modeKey, s[paletteKey(modeKey)]).open());

    const remove = selection.createEl("button", { cls: "cv-panel-mini-reset", attr: { type: "button" } });
    setIcon(remove, "trash-2");
    const updateDeleteButton = (id: string, name: string) => {
      remove.hidden = id === obsidianPreset(modeKey);
      remove.setAttribute("aria-label", `Delete ${name}`);
    };
    updateDeleteButton(selectedPreset, initialOptions[selectedPreset]);
    remove.addEventListener("click", () => {
      const id = s[paletteKey(modeKey)];
      const name = this.plugin.presetOptions(modeKey)[id];
      const message = isEditedPreset(id) ? "This removes the edited version." : "This removes the preset and its manual changes.";
      new PresetConfirmModal(this.app, `Delete “${name}”?`, message, "Delete preset",
        () => this.plugin.deletePreset(modeKey, id),
      ).open();
    });

    this.updatePresetPicker = () => {
      const value = s[paletteKey(modeKey)];
      const options = this.plugin.presetOptions(modeKey);
      const state = JSON.stringify([value, options]);
      if (state === pickerState) return;
      pickerState = state;
      updateDeleteButton(value, options[value]);
      controls[pickerSlot] = createPortal(presetPicker(value, options), presetHost, String(pickerSlot));
      root.render([...controls]);
    };
    this.syncPresetPreview();

    const overrideCard = container.createDiv({ cls: "cv-panel-card cv-panel-edit-preset" });
    addToggleRow(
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

    // 1. Colors
    const colorsBody = createSection("colors", "Colors", "palette", async () => {
      s.overrideStrong[modeKey] = d.overrideStrong[modeKey];
      s.overrideEm[modeKey] = d.overrideEm[modeKey];
      s.overrideCode[modeKey] = d.overrideCode[modeKey];
      s.overrideCodeBg[modeKey] = d.overrideCodeBg[modeKey];
      s.overrideLink[modeKey] = d.overrideLink[modeKey];
      s.overrideLinkHover[modeKey] = d.overrideLinkHover[modeKey];
      s.overrideLinkUnresolved[modeKey] = d.overrideLinkUnresolved[modeKey];
      s.overrideHeader[modeKey] = d.overrideHeader[modeKey];
      await this.plugin.saveSettings(true);
    });
    const colorGrid = colorsBody.createDiv({ cls: "cv-panel-control-surface cv-panel-color-grid" });
    addColorItem(colorGrid, "Bold", () => s.overrideStrong, d.overrideStrong);
    addColorItem(colorGrid, "Italic", () => s.overrideEm, d.overrideEm);
    addColorItem(colorGrid, "Code", () => s.overrideCode, d.overrideCode);
    addColorItem(colorGrid, "Code Background", () => s.overrideCodeBg, d.overrideCodeBg);
    addColorItem(colorGrid, "Links", () => s.overrideLink, d.overrideLink);
    addColorItem(colorGrid, "Link Hover", () => s.overrideLinkHover, d.overrideLinkHover);
    addColorItem(colorGrid, "Unresolved Links", () => s.overrideLinkUnresolved, d.overrideLinkUnresolved);
    addColorItem(colorGrid, "Headers", () => s.overrideHeader, d.overrideHeader);

    // 2. Typography
    const typoBody = createSection("typography", "Typography", "case-sensitive", async () => {
      s.overrideFontInterface = d.overrideFontInterface;
      s.overrideFontText = d.overrideFontText;
      s.overrideFontMonospace = d.overrideFontMonospace;
      s.overrideFontSize = d.overrideFontSize;
      s.overrideHeadingScale = d.overrideHeadingScale;
      s.overrideCodeSize = d.overrideCodeSize;
      s.overrideLinkStyle = d.overrideLinkStyle;
      await this.plugin.saveSettings(true);
    });
    const fonts = createControlGroup(typoBody, "Fonts");
    addSelectRow(fonts, "UI Font", this.plugin.fontOptions("interface"), () => s.overrideFontInterface, (v) => (s.overrideFontInterface = v), d.overrideFontInterface);
    addSelectRow(fonts, "Text Font", this.plugin.fontOptions("text"), () => s.overrideFontText, (v) => (s.overrideFontText = v), d.overrideFontText);
    addSelectRow(fonts, "Mono Font", this.plugin.fontOptions("mono"), () => s.overrideFontMonospace, (v) => (s.overrideFontMonospace = v), d.overrideFontMonospace);
    const scale = createControlGroup(typoBody, "Size & Scale");
    addSliderRow(scale, "Body Font Size", 14, 24, 1, "px", () => s.overrideFontSize, (v) => (s.overrideFontSize = v), d.overrideFontSize);
    addSliderRow(scale, "Heading Scale", 0.8, 1.4, 0.05, "x", () => s.overrideHeadingScale, (v) => (s.overrideHeadingScale = v), d.overrideHeadingScale);
    addSliderRow(scale, "Code Size", 0.75, 1.1, 0.025, "em", () => s.overrideCodeSize, (v) => (s.overrideCodeSize = v), d.overrideCodeSize);
    const linksGroup = createControlGroup(typoBody, "Links");
    addSelectRow(
      linksGroup,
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

    // 3. Reading Layout
    const layoutBody = createSection("layout", "Reading Layout", "book-open", async () => {
      s.overrideLineHeight = d.overrideLineHeight;
      s.overrideLineWidth = d.overrideLineWidth;
      s.overrideTextAlign = d.overrideTextAlign;
      s.overridePSpacing = d.overridePSpacing;
      s.overrideIndent = d.overrideIndent;
      s.overrideLinePadTop = d.overrideLinePadTop;
      s.overrideLinePadBottom = d.overrideLinePadBottom;
      s.overrideListSpacing = d.overrideListSpacing;
      s.overrideSublistSpacing = d.overrideSublistSpacing;
      s.overrideHeadingSpacing = d.overrideHeadingSpacing;
      await this.plugin.saveSettings(true);
    });
    const measure = createControlGroup(layoutBody, "Page & Measure");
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

    // 4. Tables
    const tablesBody = createSection("tables", "Tables", "table", async () => {
      s.tableCellHalign = d.tableCellHalign;
      s.tableCellValign = d.tableCellValign;
      s.tableHeaderStyle = d.tableHeaderStyle;
      s.overrideTableHeaderBg[modeKey] = d.overrideTableHeaderBg[modeKey];
      s.overrideTableHeaderColor[modeKey] = d.overrideTableHeaderColor[modeKey];
      s.overrideTableHeaderSize = d.overrideTableHeaderSize;
      s.tableHeaderUppercase = d.tableHeaderUppercase;
      s.tableHeaderHalign = d.tableHeaderHalign;
      s.tableHeaderValign = d.tableHeaderValign;
      s.tableFirstcolStyle = d.tableFirstcolStyle;
      s.overrideTableFirstcolBg[modeKey] = d.overrideTableFirstcolBg[modeKey];
      s.overrideTableFirstcolColor[modeKey] = d.overrideTableFirstcolColor[modeKey];
      s.overrideTableFirstcolWeight = d.overrideTableFirstcolWeight;
      s.tableFirstcolHalign = d.tableFirstcolHalign;
      s.tableFirstcolValign = d.tableFirstcolValign;
      s.tableStriped = d.tableStriped;
      s.tableHover = d.tableHover;
      await this.plugin.saveSettings(true);
    });

    const cellAlignment = createControlGroup(tablesBody, "Cell Alignment");
    addSegmentedRow(
      cellAlignment,
      "H-Align",
      [
        { value: TABLE_HORIZONTAL_AUTO, label: "Default (Markdown)", text: "Auto" },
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
      cellAlignment,
      "V-Align",
      [
        { value: TABLE_VERTICAL_AUTO, label: "Default (Markdown)", text: "Auto" },
        { value: "cv-td-valign-top", label: "Top", icon: "arrow-up" },
        { value: "cv-td-valign-middle", label: "Middle", icon: "minus" },
        { value: "cv-td-valign-bottom", label: "Bottom", icon: "arrow-down" },
      ],
      () => s.tableCellValign,
      (v) => (s.tableCellValign = v),
      d.tableCellValign
    );

    const headerStyle = createControlGroup(tablesBody, "Table Header", {
      name: "Style Table Header",
      enabled: s.tableHeaderStyle,
      set: (value) => (s.tableHeaderStyle = value),
    });
    const thColors = headerStyle.createDiv({ cls: "cv-panel-color-grid" });
    addColorItem(thColors, "Header Background", () => s.overrideTableHeaderBg, d.overrideTableHeaderBg);
    addColorItem(thColors, "Header Text", () => s.overrideTableHeaderColor, d.overrideTableHeaderColor);
    addSliderRow(headerStyle, "Header Size", 0.75, 1.2, 0.05, "em", () => s.overrideTableHeaderSize, (v) => (s.overrideTableHeaderSize = v), d.overrideTableHeaderSize);
    addToggleRow(headerStyle, "Uppercase", () => s.tableHeaderUppercase, (v) => (s.tableHeaderUppercase = v));
    addSegmentedRow(
      headerStyle,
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
      headerStyle,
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

    const firstColumn = createControlGroup(tablesBody, "First Column", {
      name: "Style First Column",
      enabled: s.tableFirstcolStyle,
      set: (value) => (s.tableFirstcolStyle = value),
    });
    const fcColors = firstColumn.createDiv({ cls: "cv-panel-color-grid" });
    addColorItem(fcColors, "First Column Background", () => s.overrideTableFirstcolBg, d.overrideTableFirstcolBg);
    addColorItem(fcColors, "First Column Text", () => s.overrideTableFirstcolColor, d.overrideTableFirstcolColor);
    addSelectRow(
      firstColumn,
      "Weight",
      { "400": "Normal", "500": "Medium", "600": "Semibold", "700": "Bold" },
      () => s.overrideTableFirstcolWeight,
      (v) => (s.overrideTableFirstcolWeight = v),
      d.overrideTableFirstcolWeight
    );
    addSegmentedRow(
      firstColumn,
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
      firstColumn,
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

    const rowAppearance = createControlGroup(tablesBody, "Row Appearance");
    addToggleRow(rowAppearance, "Zebra Striped Rows", () => s.tableStriped, (v) => (s.tableStriped = v));
    addToggleRow(rowAppearance, "Row Hover Highlight", () => s.tableHover, (v) => (s.tableHover = v));

    finishRender();
  }
}

class PresetNameModal extends Modal {
  constructor(private plugin: CustomVisualsPlugin, private mode: ColorMode, private source?: string) {
    super(plugin.app);
  }

  onOpen() {
    this.modalEl.addClass("cv-preset-modal");
    const creating = this.source === undefined;
    const canOverwrite = !creating && this.source !== undefined && this.plugin.canOverwritePreset(this.mode, this.source);
    const targetName = canOverwrite && this.source
      ? (this.plugin.presetOptions(this.mode)[originalPreset(this.source)] ?? "preset")
      : "";
    this.setTitle(creating ? "New preset" : canOverwrite ? "Save preset" : "Save as preset");
    let updateButton: HTMLButtonElement | undefined;
    if (canOverwrite && this.source) {
      const source = this.source;
      const section = this.contentEl.createDiv({ cls: "cv-modal-card cv-preset-overwrite" });
      const copy = section.createDiv({ cls: "cv-modal-card-copy" });
      const head = copy.createDiv({ cls: "cv-modal-card-head" });
      const icon = head.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } });
      setIcon(icon, "save");
      head.createSpan({ cls: "cv-panel-preset-dot cv-panel-preset-option-dot", attr: { "aria-hidden": "true" } });
      head.createSpan({ cls: "cv-modal-card-title", text: targetName });
      copy.createEl("p", { cls: "cv-modal-card-desc", text: "Overwrite with current tweaks" });
      updateButton = section.createEl("button", {
        text: "Update",
        cls: "mod-cta cv-modal-btn",
        attr: { type: "button", "aria-label": `Update “${targetName}”` },
      });
      updateButton.addEventListener("click", () => {
        if (updateButton) updateButton.disabled = true;
        void (async () => {
          try {
            if (await this.plugin.updatePreset(this.mode, source)) {
              new Notice(`Updated “${targetName}”.`);
              this.close();
            } else {
              new Notice("The selected preset is no longer available.");
            }
          } finally {
            if (updateButton) updateButton.disabled = false;
          }
        })();
      });
    }
    const form = this.contentEl.createEl("form", { cls: "cv-preset-name-form", attr: { novalidate: "" } });
    const card = form.createDiv({ cls: "cv-modal-card cv-preset-new-card" });
    const inputId = `cv-preset-name-${crypto.randomUUID()}`;
    const errorId = `${inputId}-error`;
    if (canOverwrite) {
      const head = card.createEl("label", { cls: "cv-modal-card-head", attr: { for: inputId } });
      const plusIcon = head.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } });
      setIcon(plusIcon, "plus");
      head.createSpan({ cls: "cv-modal-card-title", text: "Save as new preset" });
    }
    const field = card.createDiv({ cls: "cv-modal-field" });
    if (!canOverwrite) {
      field.createEl("label", {
        cls: "cv-modal-field-label",
        text: "Preset name",
        attr: { for: inputId },
      });
    }
    const inputParent = canOverwrite ? field.createDiv({ cls: "cv-modal-input-row" }) : field;
    const input = inputParent.createEl("input", {
      type: "text",
      cls: "cv-modal-input",
      attr: {
        id: inputId,
        required: "",
        maxlength: "80",
        placeholder: canOverwrite ? `${targetName} Copy` : "e.g. Warm Serif",
        "aria-invalid": "false",
      },
    });
    let saveButton: HTMLButtonElement | undefined;
    if (canOverwrite) {
      saveButton = inputParent.createEl("button", {
        text: "Save as new",
        cls: "cv-modal-btn",
        attr: { type: "submit" },
      });
    }
    const errorEl = field.createDiv({ cls: "cv-modal-error", attr: { id: errorId, hidden: "" } });
    const setError = (message: string) => {
      input.setCustomValidity(message);
      if (message) {
        errorEl.textContent = message;
        errorEl.hidden = false;
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", errorId);
      } else {
        errorEl.textContent = "";
        errorEl.hidden = true;
        input.setAttribute("aria-invalid", "false");
        input.removeAttribute("aria-describedby");
      }
    };
    input.addEventListener("input", () => setError(""));
    let base: HTMLSelectElement | undefined;
    if (creating) {
      const baseField = card.createDiv({ cls: "cv-modal-field" });
      const baseId = `cv-preset-base-${crypto.randomUUID()}`;
      baseField.createEl("label", { cls: "cv-modal-field-label", text: "Base preset", attr: { for: baseId } });
      base = baseField.createEl("select", { cls: "dropdown cv-modal-select", attr: { id: baseId } });
      base.createEl("option", { value: obsidianPreset(this.mode), text: "Obsidian Default" });
      for (const [id, name] of Object.entries(this.plugin.presetOptions(this.mode))) {
        if (id !== obsidianPreset(this.mode)) base.createEl("option", { value: id, text: name });
      }
    }
    const footer = form.createDiv({ cls: "cv-modal-footer" });
    footer.createEl("button", { text: "Cancel", cls: "cv-modal-btn", attr: { type: "button" } }).onclick = () => this.close();
    if (!canOverwrite) {
      saveButton = footer.createEl("button", {
        text: creating ? "Create preset" : "Save preset",
        cls: "mod-cta cv-modal-btn",
        attr: { type: "submit" },
      });
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = input.value.trim();
      const names = Object.values(this.plugin.presetOptions(this.mode));
      if (!name || names.some((existing) => existing.toLowerCase() === name.toLowerCase())) {
        setError(name ? "A preset with that name already exists." : "Enter a preset name.");
        input.focus();
        return;
      }
      if (saveButton) saveButton.disabled = true;
      void (async () => {
        try {
          const source = this.source ?? (base?.value || obsidianPreset(this.mode));
          if (await this.plugin.savePreset(name, this.mode, source, creating)) {
            this.close();
          } else {
            setError("The base preset is no longer available.");
            input.focus();
          }
        } finally {
          if (saveButton) saveButton.disabled = false;
        }
      })();
    });
    if (updateButton) updateButton.focus();
    else input.focus();
  }
}

class PresetConfirmModal extends Modal {
  constructor(app: App, private heading: string, private message: string, private action: string, private confirm: () => Promise<void>) {
    super(app);
  }

  onOpen() {
    this.setTitle(this.heading);
    this.contentEl.createEl("p", { text: this.message });
    const actions = this.contentEl.createDiv({ cls: "cv-panel-reset-actions" });
    const cancel = actions.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancel.onclick = () => this.close();
    const button = actions.createEl("button", { text: this.action, cls: "mod-warning", attr: { type: "button" } });
    button.onclick = async () => {
      button.disabled = true;
      try {
        await this.confirm();
        this.close();
      } finally {
        button.disabled = false;
      }
    };
    cancel.focus();
  }
}

class CustomVisualsSettingTab extends PluginSettingTab {
  plugin: CustomVisualsPlugin;

  constructor(app: App, plugin: CustomVisualsPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  getSettingDefinitions() {
    const s = this.plugin.settings;
    const deletedCount = s.deletedPresets.length;

    return [
      {
        name: "Custom Visuals sidebar",
        desc: "Open the sidebar to select and edit presets.",
        render: (setting) => {
          this.plugin.ensureThemeBaseline();
          setting.addButton((button) => {
            button.setButtonText("Open sidebar").setCta().onClick(() => {
              void this.plugin.activateSidePanel();
            });
          });
        },
      },
      {
        name: "Fold animation",
        desc: "Duration in milliseconds for sidebar sections, switches, and note folding effects. Set to 0 to turn animation off.",
        render: (setting) => {
          setting.addSlider((slider) => {
            slider.setLimits(0, 400, 20).setValue(s.foldDuration).onChange(async (value) => {
              s.foldDuration = value;
              await this.plugin.saveSettings();
            });
          });
        },
      },
      {
        name: "Additional local fonts",
        desc: "Comma-separated font family names installed on your device to include in the sidebar font dropdowns.",
        render: (setting) => {
          setting.addText((text) => {
            text.setPlaceholder("Atkinson Hyperlegible, Berkeley Mono").setValue(s.customFonts.join(", "));
            text.inputEl.addEventListener("change", () => {
              s.customFonts = parseCustomFonts(text.getValue());
              text.setValue(s.customFonts.join(", "));
              void this.plugin.saveSettings();
            });
          });
        },
      },
      {
        name: "Import and export presets",
        desc: "Share or back up your saved custom presets as JSON.",
        render: (setting) => {
          const doc = setting.settingEl.ownerDocument;
          setting
            .addButton((button) => {
              button.setButtonText("Export").onClick(() => {
                if (!Object.keys(s.savedPresets).length) {
                  new Notice("No saved presets to export.");
                  return;
                }
                const blob = new Blob([this.plugin.exportPresetsJson()], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const link = doc.adoptNode(createEl("a", {
                  href: url,
                  attr: { download: "custom-visuals-presets.json" },
                }));
                link.click();
                URL.revokeObjectURL(url);
              });
            })
            .addButton((button) => {
              button.setButtonText("Import").onClick(() => {
                const input = doc.adoptNode(createEl("input", {
                  type: "file",
                  attr: { accept: ".json,application/json" },
                }));
                input.addEventListener("change", () => {
                  const file = input.files?.[0];
                  if (file) void this.importPresets(file);
                });
                input.click();
              });
            });
        },
      },
      {
        name: "Restore built-in presets",
        desc: deletedCount > 0
          ? `Restore ${deletedCount} deleted built-in preset${deletedCount === 1 ? "" : "s"} without affecting your custom presets.`
          : "All built-in presets are already available.",
        render: (setting) => {
          setting.addButton((button) => {
            button
              .setButtonText("Restore")
              .setDisabled(deletedCount === 0)
              .onClick(async () => {
                await this.plugin.restoreBuiltInPresets();
                new Notice("Built-in presets restored.");
                this.refreshSettings();
              });
          });
        },
      },
      {
        name: "Restore factory presets",
        desc: "Restore the original preset list and remove custom presets and preset edits.",
        render: (setting) => {
          setting.addButton((button) => {
            button.setButtonText("Restore factory presets").onClick(() => {
              new PresetConfirmModal(this.app, "Restore factory presets?", "Saved presets and manual changes to presets will be removed.", "Restore presets", async () => {
                await this.plugin.resetPresetLibrary();
                this.refreshSettings();
              }).open();
            });
            button.buttonEl.addClass("mod-warning");
          });
        },
      },
    ] satisfies SettingDefinitionRender[];
  }

  display(): void {
    this.renderLegacySettings();
  }

  private renderLegacySettings() {
    const { containerEl } = this;
    containerEl.empty();
    for (const { name, desc, render } of this.getSettingDefinitions()) {
      render(new Setting(containerEl).setName(name).setDesc(desc));
    }
  }

  private refreshSettings() {
    if (requireApiVersion("1.13.0")) {
      this.update();
    } else {
      this.renderLegacySettings();
    }
  }

  private async importPresets(file: File) {
    try {
      const count = await this.plugin.importPresetsJson(await file.text());
      if (count > 0) {
        new Notice(`Imported ${count} preset${count === 1 ? "" : "s"}.`);
        this.refreshSettings();
      } else {
        new Notice("No valid presets found in the selected file.");
      }
    } catch (err) {
      new Notice(err instanceof Error ? err.message : "Failed to import presets.");
    }
  }
}
