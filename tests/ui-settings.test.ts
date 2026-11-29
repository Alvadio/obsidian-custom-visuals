import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { App, Plugin, Setting } from "obsidian";
import type { ReactElement, ReactPortal } from "react";
import type { Root } from "react-dom/client";
import { cloneDefaults } from "../defaults";
import type { ColorMode, CustomVisualsSettings } from "../types";
import type { CustomVisualsController } from "../controller";
import { presetOptions } from "../presets/catalog";
import { originalPreset } from "../presets/identifiers";
import { renderPresetPicker } from "../sidebar/preset-picker";
import type { ControlBuilders } from "../sidebar/controls";
import { createControlPortals } from "../sidebar/control-portals";
import { CustomVisualsSettingTab } from "../settings/tab";
import { notices, openedModals } from "./support/obsidian";

class Element {
  readonly nodeType = 1;
  readonly children: Element[] = [];
  readonly attributes: Record<string, string> = {};
  readonly listeners = new Map<string, (() => void)[]>();
  hidden = false;
  textContent = "";
  className = "";

  createEl(_tag: string, options: { cls?: string; text?: string; attr?: Record<string, string> } = {}) {
    const child = new Element();
    child.className = options.cls ?? "";
    child.textContent = options.text ?? "";
    Object.assign(child.attributes, options.attr);
    this.children.push(child);
    return child;
  }
  createDiv(options = {}) { return this.createEl("div", options); }
  createSpan(options = {}) { return this.createEl("span", options); }
  append() { }
  setAttribute(name: string, value: string) { this.attributes[name] = value; }
  addClass(name: string) { this.className += ` ${name}`; }
  addEventListener(name: string, callback: () => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), callback]);
  }
  fire(name: string) { for (const callback of this.listeners.get(name) ?? []) callback(); }
  find(predicate: (element: Element) => boolean): Element | undefined {
    if (predicate(this)) return this;
    for (const child of this.children) { const match = child.find(predicate); if (match) return match; }
  }
}

function harness(t: TestContext) {
  let settings = cloneDefaults();
  const saves: CustomVisualsSettings[] = [];
  const deletions: [ColorMode, string][] = [];
  let failSave = false;
  const controller = {
    app: {} as App,
    get settings() { return settings; },
    presetOptions: (mode: ColorMode) => presetOptions(settings, mode),
    basePreset: originalPreset,
    saveSettings: async () => { if (failSave) throw new Error("Disk full"); saves.push(settings); },
    deletePreset: async (mode: ColorMode, id: string) => { deletions.push([mode, id]); },
    exportPresetsJson: () => JSON.stringify({ version: 1, presets: Object.values(settings.savedPresets) }),
  } as unknown as CustomVisualsController;
  openedModals.length = 0;
  notices.length = 0;
  t.after(() => { openedModals.length = 0; notices.length = 0; });
  return { controller, saves, deletions, replace: (next: CustomVisualsSettings) => { settings = next; }, failSave: () => { failSave = true; } };
}

function picker(controller: CustomVisualsController) {
  const container = new Element();
  let rendered: ReactPortal[] = [];
  let renders = 0;
  const root = { render: (next: ReactPortal[]) => { rendered = next; renders++; } } as unknown as Root;
  const controls = createControlPortals(root);
  const result = renderPresetPicker({
    container: container as unknown as HTMLElement, modeKey: "light", selectedPreset: controller.settings.lightPalette,
    controller, appendSettingIcon: (() => {}) as ControlBuilders["appendSettingIcon"], mountControl: controls.mount,
  });
  controls.render();
  return { ...result, container, renders: () => renders,
    selected: () => (rendered[0].children as ReactElement<{ selectedValue: string }>).props.selectedValue };
}

test("preset preview synchronization leaves React controls untouched while dragging overrides", (t) => {
  const h = harness(t);
  const view = picker(h.controller);
  const renders = view.renders();
  for (let size = 15; size < 30; size++) {
    h.controller.settings.overrideFontSize = size;
    view.updatePresetPicker();
  }
  assert.equal(view.renders(), renders);
});

test("preset callbacks use replaced settings even when persistence fails before panel refresh", async (t) => {
  const h = harness(t);
  const old = h.controller.settings;
  old.lightPalette = "cv-light-editorial::edited";
  old.presetDrafts["cv-light-editorial"] = { overrideFontSize: 22 };
  const view = picker(h.controller);
  h.replace(cloneDefaults());
  h.failSave();
  await assert.rejects(h.controller.saveSettings(), /Disk full/);
  view.updatePresetPicker();
  assert.equal(view.selected(), "cv-light-nordic");
  assert.ok(view.container.find((element) => element.className === "cv-panel-preset-preview cv-light-nordic"));
  const remove = view.container.find((element) => element.attributes["aria-label"]?.startsWith("Delete "))!;
  assert.equal(remove.attributes["aria-label"], "Delete Nordic Forest");
  remove.fire("click");
  const modal = openedModals.at(-1) as { heading: string; confirm: () => Promise<void> };
  assert.equal(modal.heading, "Delete “Nordic Forest”?");
  await modal.confirm();
  assert.deepEqual(h.deletions, [["light", "cv-light-nordic"]]);
  const save = view.container.find((element) => element.attributes["aria-label"] === "Save preset")!;
  save.fire("click");
  assert.equal((openedModals.at(-1) as { source: string }).source, "cv-light-nordic");
});

function settingRecorder() {
  const slider = {
    value: 0, change: async (_value: number) => {},
    setLimits() { return this; }, setValue(value: number) { this.value = value; return this; },
    onChange(callback: (value: number) => Promise<void>) { this.change = callback; return this; },
  };
  const text = {
    value: "", inputEl: new Element(),
    setPlaceholder() { return this; }, setValue(value: string) { this.value = value; return this; }, getValue() { return this.value; },
  };
  const buttons: { click: () => void; disabled: boolean }[] = [];
  const setting = {
    settingEl: { ownerDocument: { adoptNode: (node: unknown) => node } },
    addSlider(callback: (value: typeof slider) => void) { callback(slider); return this; },
    addText(callback: (value: typeof text) => void) { callback(text); return this; },
    addButton(callback: (value: unknown) => void) {
      const button = {
        click: () => {}, disabled: false, buttonEl: new Element(),
        setButtonText() { return this; }, setCta() { return this; },
        setDisabled(value: boolean) { this.disabled = value; return this; },
        onClick(action: () => void) { this.click = action; return this; },
      };
      buttons.push(button); callback(button); return this;
    },
  };
  return { setting: setting as unknown as Setting, slider, text, buttons };
}

test("cached settings definitions and rendered controls read and mutate current settings", async (t) => {
  const h = harness(t);
  const tab = new CustomVisualsSettingTab({} as App, {} as Plugin, h.controller);
  const definitions = tab.getSettingDefinitions();
  const old = h.controller.settings;
  const fold = definitions.find((definition) => definition.name === "Fold animation")!;
  const fonts = definitions.find((definition) => definition.name === "Additional local fonts")!;
  const foldControl = settingRecorder();
  const fontsControl = settingRecorder();
  fold.render(foldControl.setting);
  fonts.render(fontsControl.setting);

  const current = cloneDefaults();
  current.foldDuration = 320;
  current.customFonts = ["Current Font"];
  h.replace(current);
  const cachedFold = settingRecorder();
  const cachedFonts = settingRecorder();
  fold.render(cachedFold.setting);
  fonts.render(cachedFonts.setting);
  assert.equal(cachedFold.slider.value, 320);
  assert.equal(cachedFonts.text.value, "Current Font");

  await foldControl.slider.change(200);
  fontsControl.text.value = "New Font, new font";
  fontsControl.text.inputEl.fire("change");
  assert.equal(current.foldDuration, 200);
  assert.deepEqual(current.customFonts, ["New Font"]);
  assert.equal(old.foldDuration, 180);
  assert.deepEqual(old.customFonts, []);
  assert.equal(h.saves.at(-1), current);
});

test("cached export and restore callbacks use the current preset library", async (t) => {
  const h = harness(t);
  const tab = new CustomVisualsSettingTab({} as App, {} as Plugin, h.controller);
  const definitions = tab.getSettingDefinitions();
  const exported = settingRecorder();
  definitions.find((definition) => definition.name === "Import and export presets")!.render(exported.setting);
  const current = cloneDefaults();
  current.savedPresets.reader = { name: "Current reader", mode: "light", base: "cv-light-none", values: {} };
  current.deletedPresets = ["cv-light-nordic"];
  h.replace(current);
  let blob: Blob | undefined;
  t.mock.method(URL, "createObjectURL", (value: Blob) => { blob = value; return "blob:test"; });
  t.mock.method(URL, "revokeObjectURL", () => {});
  const previous = Object.getOwnPropertyDescriptor(globalThis, "createEl");
  Object.defineProperty(globalThis, "createEl", { configurable: true, value: () => ({ click: () => {} }) });
  t.after(() => { if (previous) Object.defineProperty(globalThis, "createEl", previous); else Reflect.deleteProperty(globalThis, "createEl"); });
  exported.buttons[0].click();
  assert.equal(JSON.parse(await blob!.text()).presets[0].name, "Current reader");
  h.replace(cloneDefaults());
  exported.buttons[0].click();
  assert.equal(notices.at(-1), "No saved presets to export.");
  h.replace(current);
  const restore = settingRecorder();
  definitions.find((definition) => definition.name === "Restore built-in presets")!.render(restore.setting);
  assert.equal(restore.buttons[0].disabled, false);
});

test("legacy settings refresh renders again without the modern update API", async (t) => {
  const h = harness(t);
  let restores = 0;
  h.controller.restoreBuiltInPresets = async () => { restores++; };
  const tab = new CustomVisualsSettingTab({} as App, {} as Plugin, h.controller);
  const legacy = tab as unknown as { renderLegacySettings: () => void; update?: () => void };
  let renders = 0;
  legacy.renderLegacySettings = () => { renders++; };
  assert.equal(legacy.update, undefined);
  tab.display();
  const row = settingRecorder();
  tab.getSettingDefinitions().find((definition) => definition.name === "Restore built-in presets")!.render(row.setting);
  await row.buttons[0].click();
  assert.equal(restores, 1);
  assert.equal(renders, 2);
});
