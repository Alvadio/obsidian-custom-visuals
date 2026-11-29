import { Plugin } from "obsidian";
import { ViewPlugin } from "@codemirror/view";
import type { CustomVisualsSettings } from "./types";
import { VIEW_TYPE_CUSTOM_VISUALS } from "./defaults";
import { CustomVisualsController } from "./controller";
import { CustomVisualsSidePanelView } from "./sidebar/view";
import { CustomVisualsSettingTab } from "./settings/tab";
import { colorMode } from "./styling/theme";
import { watchStylesReady } from "./styling/readiness";
import { UnfoldAnimation } from "./editor/unfold";
import { EditorLineStyles } from "./editor/line-styles";
import { markHeadingsWithCode } from "./styling/content-flags";
import { paragraphIndent } from "./editor/paragraph-indent";

export default class CustomVisualsPlugin extends Plugin {
  private controller!: CustomVisualsController;
  private unfold!: UnfoldAnimation;

  declare settings: CustomVisualsSettings;

  async onload() {
    this.controller = new CustomVisualsController(this.app, () => this.loadData(), (settings) => this.saveData(settings));
    // Plugin declares settings as a field; bind it to the store without a second copy.
    Object.defineProperty(this, "settings", {
      configurable: true,
      enumerable: true,
      get: () => this.controller.settings,
      set: (settings: CustomVisualsSettings) => { this.controller.settings = settings; },
    });
    this.unfold = new UnfoldAnimation(() => this.settings.foldDuration);
    await this.loadSettings();
    this.registerEditorExtension([ViewPlugin.fromClass(EditorLineStyles), paragraphIndent]);
    this.registerMarkdownPostProcessor(markHeadingsWithCode);
    this.registerView(VIEW_TYPE_CUSTOM_VISUALS, (leaf) => new CustomVisualsSidePanelView(leaf, this.controller));
    this.addRibbonIcon("swatch-book", "Open Custom Visuals panel", () => { void this.toggleSidePanel(); });
    this.addCommand({ id: "open-panel", name: "Open side panel", callback: () => this.activateSidePanel() });
    this.addSettingTab(new CustomVisualsSettingTab(this.app, this, this.controller));

    this.registerEvent(this.app.workspace.on("css-change", () => this.controller.cssChanged()));
    // Obsidian may change body classes after emitting css-change.
    const themeObserver = new MutationObserver(() => {
      if (this.controller.workingMode === colorMode(this.controller.mainDocument())) return;
      this.applySettings();
      this.refreshOpenPanel();
    });
    themeObserver.observe(this.controller.mainDocument().body, { attributes: true, attributeFilter: ["class"] });
    this.register(() => themeObserver.disconnect());
    this.registerEvent(this.app.workspace.on("window-open", (_win, win) => {
      this.controller.styles.add(win.document);
      this.applySettings();
    }));
    this.registerEvent(this.app.workspace.on("window-close", (_win, win) => this.controller.styles.delete(win.document)));
    this.app.workspace.onLayoutReady(() => { this.controller.syncWhenStylesReady(); });
    this.register(watchStylesReady(this.controller));
    this.registerDomEvent(this.app.workspace.containerEl, "pointerdown", (event) => this.unfold.pointerDown(event), true);
    this.applySettings();
  }

  onunload() {
    this.unfold.dispose();
    this.controller.dispose();
  }

  // Compatibility surface: argument types follow the controller; QA targets service owners.
  activateSidePanel() { return this.controller.activateSidePanel(); }
  toggleSidePanel() { return this.controller.toggleSidePanel(); }
  setColorScheme(...args: Parameters<CustomVisualsController["setColorScheme"]>) { return this.controller.setColorScheme(...args); }
  toggleColorScheme() { return this.controller.toggleColorScheme(); }
  refreshOpenPanel() { return this.controller.refreshOpenPanel(); }
  presetOptions(...args: Parameters<CustomVisualsController["presetOptions"]>) { return this.controller.presetOptions(...args); }
  basePreset(...args: Parameters<CustomVisualsController["basePreset"]>) { return this.controller.basePreset(...args); }
  ensureThemeBaseline() { return this.controller.ensureThemeBaseline(); }
  editorState(...args: Parameters<CustomVisualsController["editorState"]>) { return this.controller.editorState(...args); }
  saveEditorSections(...args: Parameters<CustomVisualsController["saveEditorSections"]>) { return this.controller.saveEditorSections(...args); }
  currentBaseline() { return this.controller.currentBaseline(); }
  currentDraft() { return this.controller.currentDraft(); }
  updatePresetPreview(...args: Parameters<CustomVisualsController["updatePresetPreview"]>) { return this.controller.updatePresetPreview(...args); }
  selectPreset(...args: Parameters<CustomVisualsController["selectPreset"]>) { return this.controller.selectPreset(...args); }
  savePreset(...args: Parameters<CustomVisualsController["savePreset"]>) { return this.controller.savePreset(...args); }
  canOverwritePreset(...args: Parameters<CustomVisualsController["canOverwritePreset"]>) { return this.controller.canOverwritePreset(...args); }
  updatePreset(...args: Parameters<CustomVisualsController["updatePreset"]>) { return this.controller.updatePreset(...args); }
  deletePreset(...args: Parameters<CustomVisualsController["deletePreset"]>) { return this.controller.deletePreset(...args); }
  fontOptions(...args: Parameters<CustomVisualsController["fontOptions"]>) { return this.controller.fontOptions(...args); }
  exportPresetsJson() { return this.controller.exportPresetsJson(); }
  importPresetsJson(...args: Parameters<CustomVisualsController["importPresetsJson"]>) { return this.controller.importPresetsJson(...args); }
  restoreBuiltInPresets() { return this.controller.restoreBuiltInPresets(); }
  resetPresetLibrary() { return this.controller.resetPresetLibrary(); }
  loadSettings() { return this.controller.loadSettings(); }
  saveSettings(...args: Parameters<CustomVisualsController["saveSettings"]>) { return this.controller.saveSettings(...args); }
  resetAllSettings() { return this.controller.resetAllSettings(); }
  applySettings() { return this.controller.applySettings(); }
}
