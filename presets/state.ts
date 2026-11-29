import type { ColorMode, CustomVisualsSettings, PresetEditorState, PresetPatch, PresetValues } from "../types";
import { cloneDefaults, DEFAULT_SETTINGS } from "../defaults";
import { DARK_PALETTES, LIGHT_PALETTES, presetOptions } from "./catalog";
import { paletteKey, obsidianPreset, originalPreset, editedPreset, isEditedPreset } from "./identifiers";
import { getPresetPatch, sanitizePresetPatch } from "./patch";

interface PresetStateHost {
  settings: CustomVisualsSettings;
}

/** State transitions are synchronous; the controller handles their side effects. */
export class PresetState {
  workingMode: ColorMode | null = null;
  private baseValues!: PresetValues;
  private presetBaseline!: PresetValues;

  constructor(
    private readonly store: PresetStateHost,
    private readonly colorMode: () => ColorMode,
    private readonly factoryValues: (id: string, mode: ColorMode) => PresetValues,
  ) { }

  get settings() { return this.store.settings; }

  presetOptions(mode: ColorMode) { return presetOptions(this.settings, mode); }

  basePreset(id: string): string {
    const original = originalPreset(id);
    return this.settings.savedPresets[original]?.base ?? original;
  }

  openPreset(mode: ColorMode) {
    const id = this.settings[paletteKey(mode)];
    this.baseValues = this.factoryValues(this.basePreset(id), mode);
    const original = originalPreset(id);
    this.presetBaseline = { ...this.baseValues, ...structuredClone(this.settings.savedPresets[original]?.values ?? {}) };
    const draft = isEditedPreset(id) ? this.settings.presetDrafts[original] : undefined;
    Object.assign(this.settings, structuredClone({ ...this.presetBaseline, ...draft }));
    this.workingMode = mode;
  }

  rememberDraft(sections?: Record<string, boolean>) {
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
        editor.sections = sections;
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
    const id = this.settings[paletteKey(this.colorMode())];
    if (!isEditedPreset(id)) return false;
    const editor = this.settings.presetEditors[originalPreset(id)] ??= { visible: this.settings.useOverrides };
    editor.sections = { ...sections };
    return true;
  }

  currentBaseline(): PresetValues {
    return this.presetBaseline;
  }

  currentDraft(): PresetPatch {
    return getPresetPatch(this.settings, this.presetBaseline, this.workingMode ?? this.colorMode());
  }

  effectivePatch(): PresetPatch {
    return getPresetPatch(this.settings, this.baseValues, this.workingMode ?? this.colorMode());
  }

  selectPreset(mode: ColorMode, id: string) {
    if (!Object.prototype.hasOwnProperty.call(this.presetOptions(mode), id)) return false;
    this.settings[paletteKey(mode)] = id;
    if (mode === this.colorMode()) {
      this.settings.useOverrides = this.editorState(id)?.visible ?? isEditedPreset(id);
    }
    return true;
  }

  savePreset(name: string, mode: ColorMode, source: string, startEditing: boolean) {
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
    if (mode === this.colorMode()) this.settings.useOverrides = startEditing;
    return true;
  }

  canOverwritePreset(mode: ColorMode, source: string): boolean {
    if (!Object.prototype.hasOwnProperty.call(this.presetOptions(mode), source)) return false;
    return originalPreset(source) !== obsidianPreset(mode);
  }

  updatePreset(mode: ColorMode, source: string): boolean {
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
    if (mode === this.colorMode()) this.settings.useOverrides = false;
    return true;
  }

  deletePreset(mode: ColorMode, id: string) {
    if (id === obsidianPreset(mode) || !Object.prototype.hasOwnProperty.call(this.presetOptions(mode), id)) return false;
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
      if (mode === this.colorMode()) this.settings.useOverrides = false;
    }
    return true;
  }

  exportPresetsJson(): string {
    return JSON.stringify(
      { version: 1, presets: Object.values(this.settings.savedPresets) },
      null,
      2
    );
  }

  importPresetsJson(raw: string): number {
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

    return imported;
  }

  restoreBuiltInPresets() {
    this.settings.deletedPresets = [];
  }

  resetPresetLibrary() {
    Object.assign(this.settings, {
      savedPresets: {}, deletedPresets: [], presetDrafts: {}, presetEditors: {}, useOverrides: false,
      darkPalette: DEFAULT_SETTINGS.darkPalette, lightPalette: DEFAULT_SETTINGS.lightPalette,
    });
  }

  resetAllSettings() {
    const { savedPresets, deletedPresets, customFonts } = this.settings;
    this.store.settings = { ...cloneDefaults(), savedPresets, deletedPresets, customFonts };
    for (const mode of ["light", "dark"] as const) {
      const key = paletteKey(mode);
      if (!Object.prototype.hasOwnProperty.call(this.presetOptions(mode), this.settings[key])) this.settings[key] = obsidianPreset(mode);
    }
  }

}
