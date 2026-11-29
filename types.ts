export interface ThemedColor {
  light: string;
  dark: string;
}

export interface PresetValues {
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

export type ColorMode = keyof ThemedColor;
export type PresetPatch = Partial<PresetValues>;

export interface SavedPreset {
  name: string;
  mode: ColorMode;
  base: string;
  values: PresetPatch;
}

export interface PresetEditorState {
  visible: boolean;
  sections?: Record<string, boolean>;
}

export interface CustomVisualsSettings extends PresetValues {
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
