import type { ColorMode, CustomVisualsSettings, PresetPatch, PresetValues, SavedPreset } from "../types";
import { cloneDefaults, DEFAULT_PRESET_VALUES, DEFAULT_SETTINGS, TABLE_HORIZONTAL_AUTO, TABLE_VERTICAL_AUTO } from "../defaults";
import { paletteKey, obsidianPreset, originalPreset, editedPreset } from "../presets/identifiers";
import { DARK_PALETTES, LIGHT_PALETTES, presetOptions } from "../presets/catalog";
import { getPresetPatch, sanitizePresetPatch } from "../presets/patch";
import { parseCustomFonts } from "./fonts";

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

type StoredSettings = Partial<Omit<CustomVisualsSettings, "customFonts" | "savedPresets" | "presetDrafts" | "presetSelectionVersion">> & LegacyTableAlignment & {
  overrideFoldDuration?: number;
  presetSelectionVersion?: number;
  customFonts?: unknown;
  savedPresets?: Record<string, SavedPreset & { values: LegacyTableAlignment }>;
  presetDrafts?: Record<string, PresetPatch & LegacyTableAlignment>;
};

export function normalizeSettings(rawData: unknown, factoryValues: (id: string, mode: ColorMode) => PresetValues): CustomVisualsSettings {
  const { overrideFoldDuration, ...stored }: StoredSettings =
    rawData && typeof rawData === "object" ? rawData : {};
  const loaded = stored.presetSelectionVersion === 2 ? stored : migrateTableAlignment(stored);
  const settings: CustomVisualsSettings = {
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
    settings.savedPresets = Object.fromEntries(
      Object.entries(presets).map(([id, preset]): [string, SavedPreset] => [
        id, { ...preset, values: migrateTableAlignment(preset.values) },
      ])
    );
    settings.presetDrafts = Object.fromEntries(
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
    const imported = settings.savedPresets[legacyId];
    if (imported) {
      delete settings.savedPresets[legacyId];
      const builtIns = mode === "dark" ? DARK_PALETTES : LIGHT_PALETTES;
      const baseValid =
        (Object.prototype.hasOwnProperty.call(builtIns, imported.base) &&
          !settings.deletedPresets.includes(imported.base)) ||
        Object.prototype.hasOwnProperty.call(settings.savedPresets, imported.base);
      const baseId = baseValid ? imported.base : obsidianPreset(mode);
      const combined = { ...imported.values, ...settings.presetDrafts[legacyId] };
      delete settings.presetDrafts[legacyId];
      delete settings.presetEditors[legacyId];
      if (Object.keys(combined).length > 0 && !settings.presetDrafts[baseId]) {
        settings.presetDrafts[baseId] = combined;
      }
      if (originalPreset(settings[key]) === legacyId) {
        settings[key] = Object.keys(settings.presetDrafts[baseId] ?? {}).length
          ? editedPreset(baseId)
          : baseId;
      }
    }
    const id = settings[key];
    const options = presetOptions(settings, mode);
    if (!Object.prototype.hasOwnProperty.call(options, id)) {
      const original = originalPreset(id);
      settings[key] = Object.prototype.hasOwnProperty.call(options, original) ? original : obsidianPreset(mode);
    }
    if (loaded.presetDrafts) {
      if (!loaded.presetSelectionVersion && Object.keys(settings.presetDrafts[id] ?? {}).length) {
        settings[key] = editedPreset(id);
      }
      continue;
    }
    const legacy = sanitizePresetPatch(
      Object.fromEntries(Object.entries(loaded).filter(([, value]) => value !== "initial"))
    );
    const base = factoryValues(settings[key], mode);
    const patch = getPresetPatch({ ...base, ...legacy }, base, mode);
    if (settings.useOverrides) {
      if (Object.keys(patch).length) {
        settings.presetDrafts[settings[key]] = patch;
        settings[key] = editedPreset(settings[key]);
      }
    } else {
      // Older versions kept edits on disk while their override switch was off.
      const edited = getPresetPatch({ ...DEFAULT_PRESET_VALUES, ...legacy }, DEFAULT_PRESET_VALUES, mode);
      if (Object.keys(edited).length && Object.keys(patch).length) {
        settings.presetDrafts[settings[key]] = patch;
      }
    }
  }
  return settings;
}
