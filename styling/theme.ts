import type { ColorMode, PresetValues } from "../types";
import { DEFAULT_PRESET_VALUES } from "../defaults";
import { obsidianPreset } from "../presets/identifiers";

export const colorMode = (doc: Document = activeDocument): ColorMode => doc.body.classList.contains("theme-dark") ? "dark" : "light";

export const PRESET_VARIABLES: [keyof PresetValues, string, string?][] = [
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

export function presetCssValue(key: keyof PresetValues, value: PresetValues[keyof PresetValues], mode: ColorMode, unit: string): string {
  if (value === "initial") return INITIAL_PRESET_VALUES[key] ?? value;
  return typeof value === "object" ? value[mode] : `${value}${unit}`;
}


export function factoryValues(doc: Document, id: string, mode: ColorMode): PresetValues {
  const values: PresetValues = structuredClone(DEFAULT_PRESET_VALUES);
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


export function areThemeStylesLoaded(doc: Document): boolean {
  const probe = doc.body.createDiv({ cls: "cv-panel-preset-preview cv-preset-probe cv-dark-dracula" });
  const loaded = Boolean((doc.defaultView ?? activeWindow).getComputedStyle(probe).getPropertyValue("--theme-strong").trim());
  probe.remove();
  return loaded;
}
