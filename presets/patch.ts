import type { ColorMode, PresetPatch, PresetValues } from "../types";
import { DEFAULT_PRESET_VALUES } from "../defaults";

const presetKeys = Object.keys(DEFAULT_PRESET_VALUES) as (keyof PresetValues)[];

export function getPresetPatch(values: PresetValues, baseline: PresetValues, mode: ColorMode): PresetPatch {
  return Object.fromEntries(presetKeys.flatMap((key) => {
    const value = values[key];
    const base = baseline[key];
    const unchanged = typeof value === "object" && typeof base === "object"
      ? value[mode].toLowerCase() === base[mode].toLowerCase()
      : value === base;
    return unchanged ? [] : [[key, value]];
  }));
}


export function sanitizePresetPatch(raw: unknown): PresetPatch {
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
