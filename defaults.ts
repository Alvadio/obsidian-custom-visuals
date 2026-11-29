import type { CustomVisualsSettings, PresetValues } from "./types";

export const TABLE_HORIZONTAL_AUTO = "cv-td-halign-default";
export const TABLE_VERTICAL_AUTO = "cv-td-valign-default";

export const DEFAULT_PRESET_VALUES: PresetValues = {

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

export const DEFAULT_SETTINGS: CustomVisualsSettings = {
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

export const cloneDefaults = (): CustomVisualsSettings =>
  structuredClone(DEFAULT_SETTINGS);

export const VIEW_TYPE_CUSTOM_VISUALS = "custom-visuals-panel";

export const DEFAULT_OPEN_SECTIONS: Record<string, boolean> = {
  colors: true,
  typography: false,
  layout: false,
  tables: false,
};

