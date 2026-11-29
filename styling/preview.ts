import type { ColorMode, PresetPatch } from "../types";
import { PRESET_VARIABLES, presetCssValue } from "./theme";

export function updatePresetPreview(preview: HTMLElement, patch: PresetPatch, mode: ColorMode) {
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
