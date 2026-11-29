import type { CustomVisualsSettings } from "../types";

export function parseCustomFonts(raw: string): string[] {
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


export function fontOptions(settings: CustomVisualsSettings, kind: "interface" | "text" | "mono"): Record<string, string> {
  const base = kind === "interface" ? INTERFACE_FONTS : kind === "text" ? TEXT_FONTS : MONO_FONTS;
  const existingLabels = new Set(Object.values(base).map((label) => label.toLowerCase()));
  const options: Record<string, string> = { ...base };
  for (const font of settings.customFonts) {
    if (existingLabels.has(font.toLowerCase())) continue;
    existingLabels.add(font.toLowerCase());
    const stack = kind === "mono" ? `'${font}', ui-monospace, monospace` : `'${font}', sans-serif`;
    options[stack] = font;
  }
  return options;
}
