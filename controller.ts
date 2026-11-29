import type { App } from "obsidian";
import type { ColorMode, CustomVisualsSettings } from "./types";
import { VIEW_TYPE_CUSTOM_VISUALS } from "./defaults";
import { SettingsStore } from "./settings/store";
import { normalizeSettings } from "./settings/migrations";
import { fontOptions } from "./settings/fonts";
import { PresetState } from "./presets/state";
import { paletteKey, isEditedPreset } from "./presets/identifiers";
import { DocumentStyles } from "./styling/documents";
import { colorMode, factoryValues, areThemeStylesLoaded } from "./styling/theme";
import { updatePresetPreview } from "./styling/preview";
import { CustomVisualsSidePanelView } from "./sidebar/view";

/** Coordinates side effects; domain transitions and UI construction live in their owners. */
export class CustomVisualsController {
  readonly presets: PresetState;
  readonly styles = new DocumentStyles();
  private readonly store: SettingsStore;
  private stylesReady = false;

  constructor(
    readonly app: App,
    private readonly readData: () => Promise<unknown>,
    writeData: (settings: CustomVisualsSettings) => Promise<void>,
  ) {
    this.store = new SettingsStore(writeData);
    this.presets = new PresetState(this.store, () => colorMode(this.mainDocument()), (id, mode) => this.factoryValues(id, mode));
  }

  get settings() { return this.store.settings; }
  set settings(settings: CustomVisualsSettings) { this.store.settings = settings; }
  get themeStylesReady() { return this.stylesReady; }
  get workingMode() { return this.presets.workingMode; }

  mainDocument(): Document { return this.app.workspace.containerEl.ownerDocument; }

  private targetDocuments(): Document[] {
    const documents = [this.mainDocument()];
    this.app.workspace.iterateAllLeaves((leaf) => documents.push(leaf.view.containerEl.ownerDocument));
    return this.styles.targetDocuments(documents);
  }

  private panels(): CustomVisualsSidePanelView[] {
    return this.app.workspace.getLeavesOfType(VIEW_TYPE_CUSTOM_VISUALS)
      .map((leaf) => leaf.view)
      .filter((view): view is CustomVisualsSidePanelView => view instanceof CustomVisualsSidePanelView);
  }

  private factoryValues(id: string, mode: ColorMode) { return factoryValues(this.mainDocument(), id, mode); }
  private areThemeStylesLoaded() { return areThemeStylesLoaded(this.mainDocument()); }

  private openPreset(mode: ColorMode) {
    this.stylesReady = this.areThemeStylesLoaded();
    this.presets.openPreset(mode);
  }

  cssChanged() {
    const mode = colorMode(this.mainDocument());
    if (!this.stylesReady && this.areThemeStylesLoaded()) this.openPreset(mode);
    else if (this.presets.workingMode === mode) {
      this.rememberDraft();
      this.openPreset(mode);
    }
    this.applySettings();
    this.refreshOpenPanel();
  }

  syncWhenStylesReady() {
    if (this.stylesReady || !this.areThemeStylesLoaded()) return false;
    this.openPreset(colorMode(this.mainDocument()));
    this.applySettings();
    this.refreshOpenPanel();
    return true;
  }

  dispose() { this.styles.dispose(this.targetDocuments()); }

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
    } else if (mode !== colorMode(this.mainDocument())) {
      internalApp.commands?.executeCommandById?.("theme:toggle-light-dark");
    }
  }

  toggleColorScheme() {
    const next: ColorMode = colorMode(this.mainDocument()) === "dark" ? "light" : "dark";
    this.setColorScheme(next);
  }

  refreshOpenPanel() { for (const panel of this.panels()) panel.render(); }

  ensureThemeBaseline() {
    if (this.stylesReady || !this.areThemeStylesLoaded()) return;
    this.openPreset(colorMode(this.mainDocument()));
    this.applySettings();
  }

  private rememberDraft() { this.presets.rememberDraft(this.panels()[0]?.sectionState()); }

  presetOptions(mode: ColorMode) { return this.presets.presetOptions(mode); }
  basePreset(id: string) { return this.presets.basePreset(id); }
  editorState(id: string) { return this.presets.editorState(id); }
  currentBaseline() { return this.presets.currentBaseline(); }
  currentDraft() { return this.presets.currentDraft(); }
  canOverwritePreset(mode: ColorMode, source: string) { return this.presets.canOverwritePreset(mode, source); }
  fontOptions(kind: "interface" | "text" | "mono") { return fontOptions(this.settings, kind); }
  exportPresetsJson() { return this.presets.exportPresetsJson(); }

  saveEditorSections(sections: Record<string, boolean>) {
    if (this.presets.saveEditorSections(sections)) void this.saveSettings(false);
  }

  updatePresetPreview(preview: HTMLElement) {
    updatePresetPreview(preview, this.presets.effectivePatch(), this.presets.workingMode ?? colorMode(this.mainDocument()));
  }

  async selectPreset(mode: ColorMode, id: string) {
    this.rememberDraft();
    if (!this.presets.selectPreset(mode, id)) return;
    if (mode === colorMode(this.mainDocument())) for (const panel of this.panels()) panel.resetSectionContext();
    this.openPreset(colorMode(this.mainDocument()));
    await this.saveSettings();
  }

  async savePreset(name: string, mode: ColorMode, source: string, startEditing: boolean) {
    this.rememberDraft();
    if (!this.presets.savePreset(name, mode, source, startEditing)) return false;
    this.openPreset(colorMode(this.mainDocument()));
    await this.saveSettings();
    return true;
  }

  async updatePreset(mode: ColorMode, source: string): Promise<boolean> {
    this.rememberDraft();
    if (!this.presets.updatePreset(mode, source)) return false;
    this.openPreset(colorMode(this.mainDocument()));
    await this.saveSettings();
    return true;
  }

  async deletePreset(mode: ColorMode, id: string) {
    this.rememberDraft();
    if (!this.presets.deletePreset(mode, id)) return;
    this.openPreset(colorMode(this.mainDocument()));
    await this.saveSettings();
  }

  async importPresetsJson(raw: string) {
    const imported = this.presets.importPresetsJson(raw);
    if (imported > 0) await this.saveSettings();
    return imported;
  }

  async restoreBuiltInPresets() {
    this.presets.restoreBuiltInPresets();
    await this.saveSettings();
  }

  async resetPresetLibrary() {
    this.presets.resetPresetLibrary();
    this.openPreset(colorMode(this.mainDocument()));
    await this.saveSettings();
  }

  async loadSettings() {
    this.settings = normalizeSettings(await this.readData(), (id, mode) => this.factoryValues(id, mode));
    this.openPreset(colorMode(this.mainDocument()));
  }

  async saveSettings(refreshPanel = true) {
    this.rememberDraft();
    this.applySettings();
    await this.store.save();
    if (refreshPanel) this.refreshOpenPanel();
  }

  async resetAllSettings() {
    this.presets.resetAllSettings();
    this.openPreset(colorMode(this.mainDocument()));
    await this.saveSettings();
  }

  applySettings() {
    this.styles.clearBodyState(this.targetDocuments());
    const s = this.settings;
    const mode = colorMode(this.mainDocument());
    if (this.presets.workingMode !== mode) {
      this.rememberDraft();
      this.openPreset(mode);
      const id = s[paletteKey(mode)];
      s.useOverrides = this.editorState(id)?.visible ?? isEditedPreset(id);
    }
    const patch = this.presets.effectivePatch();
    for (const panel of this.panels()) panel.syncPresetPreview();
    this.styles.applySettings(s, patch, mode, this.basePreset(s.darkPalette), this.basePreset(s.lightPalette), this.targetDocuments());
  }
}
