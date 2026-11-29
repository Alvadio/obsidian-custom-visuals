import { test } from "node:test";
import assert from "node:assert/strict";
import { cloneDefaults, DEFAULT_PRESET_VALUES } from "../defaults";
import { PresetState } from "../presets/state";
import { getPresetPatch } from "../presets/patch";
import type { ColorMode } from "../types";

function setup() {
  const store = { settings: cloneDefaults() };
  let mode: ColorMode = "light";
  const state = new PresetState(store, () => mode, () => structuredClone(DEFAULT_PRESET_VALUES));
  const open = () => state.openPreset(mode);
  const select = (id: string) => {
    state.rememberDraft();
    assert.equal(state.selectPreset(mode, id), true);
    open();
  };
  const overwrite = (id: string) => {
    state.rememberDraft();
    assert.equal(state.updatePreset(mode, id), true);
    open();
  };
  open();
  return { store, state, open, select, overwrite, setMode(next: ColorMode) { mode = next; } };
}

test("drafts preserve independent modes, editor visibility, and section snapshots", () => {
  const { store, state, open, setMode } = setup();
  const sections = { colors: false, typography: true };
  store.settings.useOverrides = true;
  store.settings.overrideStrong.light = "#112233";
  state.rememberDraft({ ...sections });
  sections.typography = false;
  assert.equal(state.editorState(store.settings.lightPalette)?.sections?.typography, true);
  assert.equal(store.settings.lightPalette, "cv-light-nordic::edited");
  assert.equal(state.editorState(store.settings.lightPalette)?.visible, true);
  state.saveEditorSections({ colors: true, typography: true });
  state.rememberDraft();
  setMode("dark");
  open();
  assert.equal(state.currentDraft().overrideStrong, undefined);
  store.settings.overrideStrong.dark = "#ABCDEF";
  state.rememberDraft();
  setMode("light");
  open();
  assert.equal(store.settings.overrideStrong.light, "#112233");
  assert.equal(state.editorState(store.settings.lightPalette)?.sections?.typography, true);
  assert.equal(store.settings.presetDrafts["cv-dark-dracula"].overrideStrong?.dark, "#ABCDEF");
  store.settings.overrideStrong = structuredClone(state.currentBaseline().overrideStrong);
  state.rememberDraft();
  assert.equal(store.settings.lightPalette, "cv-light-nordic");
  assert.equal(store.settings.presetDrafts["cv-light-nordic"], undefined);
  assert.equal(store.settings.presetEditors["cv-light-nordic"], undefined);
});

test("patch comparison uses only the active color mode and ignores color casing", () => {
  const values = structuredClone(DEFAULT_PRESET_VALUES);
  values.overrideStrong.dark = "#000000";
  values.overrideStrong.light = values.overrideStrong.light.toLowerCase();
  assert.deepEqual(getPresetPatch(values, DEFAULT_PRESET_VALUES, "light"), {});
  assert.deepEqual(getPresetPatch(values, DEFAULT_PRESET_VALUES, "dark"), { overrideStrong: values.overrideStrong });
});

test("overwriting a built-in removes its shadow when reverted to factory values", () => {
  const { store, state, overwrite } = setup();
  store.settings.overrideFontSize = 22;
  state.rememberDraft();
  overwrite(store.settings.lightPalette);
  assert.equal(store.settings.savedPresets["cv-light-nordic"].values.overrideFontSize, 22);
  assert.equal(store.settings.useOverrides, false);
  assert.equal(Object.keys(state.presetOptions("light")).filter((id) => id === "cv-light-nordic").length, 1);
  store.settings.overrideFontSize = DEFAULT_PRESET_VALUES.overrideFontSize;
  state.rememberDraft();
  overwrite(store.settings.lightPalette);
  assert.equal(store.settings.savedPresets["cv-light-nordic"], undefined);
});

test("custom presets survive empty overrides; saving a draft as new consumes that draft", () => {
  const { store, state, open, overwrite } = setup();
  store.settings.overrideFontSize = 22;
  state.rememberDraft();
  assert.equal(state.savePreset("Reader", "light", store.settings.lightPalette, false), true);
  const custom = store.settings.lightPalette;
  open();
  assert.match(custom, /^cv-custom-/);
  assert.equal(store.settings.presetDrafts["cv-light-nordic"], undefined);
  assert.equal(store.settings.savedPresets[custom].values.overrideFontSize, 22);
  store.settings.overrideFontSize = DEFAULT_PRESET_VALUES.overrideFontSize;
  state.rememberDraft();
  overwrite(store.settings.lightPalette);
  assert.deepEqual(store.settings.savedPresets[custom].values, {});
  assert.equal(state.canOverwritePreset("light", "cv-light-none"), false);
  assert.equal(state.updatePreset("light", "cv-light-none"), false);
});

test("deleting drafts preserves their original; deleted built-ins can be restored", () => {
  const { store, state, open } = setup();
  store.settings.overrideIndent = 2;
  state.rememberDraft();
  assert.equal(state.deletePreset("light", store.settings.lightPalette), true);
  open();
  assert.equal(store.settings.lightPalette, "cv-light-nordic");
  assert.deepEqual(store.settings.deletedPresets, []);
  assert.equal(state.deletePreset("light", "cv-light-nordic"), true);
  open();
  assert.equal(store.settings.lightPalette, "cv-light-none");
  assert.equal(state.presetOptions("light")["cv-light-nordic"], undefined);
  state.restoreBuiltInPresets();
  assert.equal(state.presetOptions("light")["cv-light-nordic"], "Nordic Forest");
  assert.equal(state.deletePreset("light", "cv-light-none"), false);
});

test("imports validate shape, sanitize patches, and resolve names independently by mode", () => {
  const { store, state } = setup();
  assert.throws(() => state.importPresetsJson("{}"), /Invalid presets JSON/);
  assert.throws(() => state.importPresetsJson("{"), SyntaxError);
  const items = [
    null, { name: " ", mode: "light" }, { name: "Bad", mode: "other" },
    { name: "Nordic Forest", mode: "light", base: "missing", values: { overrideFontSize: 20, overrideIndent: "bad", tableHover: true, overrideStrong: { light: "#111111" }, unexpected: 1 } },
    { name: "nordic forest", mode: "light", base: "cv-light-editorial", values: { overrideStrong: { light: "#111111", dark: "#222222" } } },
    { name: "Nordic Forest", mode: "dark", values: {} },
  ];
  assert.equal(state.importPresetsJson(JSON.stringify({ version: 1, presets: items })), 3);
  const presets = Object.values(store.settings.savedPresets);
  assert.deepEqual(presets.map((preset) => preset.name), ["Nordic Forest (2)", "nordic forest (3)", "Nordic Forest"]);
  assert.equal(presets[0].base, "cv-light-none");
  assert.deepEqual(presets[0].values, { overrideFontSize: 20, tableHover: true });
  assert.equal(presets[1].base, "cv-light-editorial");
  assert.deepEqual(JSON.parse(state.exportPresetsJson()), { version: 1, presets });
  assert.equal(state.importPresetsJson("[]"), 0);
});

test("reset settings replaces the current object while retaining the preset library and fonts", () => {
  const { store, state, open } = setup();
  state.savePreset("Kept", "light", "cv-light-nordic", false);
  open();
  const custom = store.settings.lightPalette;
  store.settings.customFonts = ["Local Font"];
  store.settings.deletedPresets = ["cv-dark-dracula"];
  store.settings.overrideIndent = 2;
  state.rememberDraft();
  const previous = store.settings;
  state.resetAllSettings();
  open();
  assert.notEqual(store.settings, previous);
  assert.equal(state.settings, store.settings);
  assert.equal(store.settings.savedPresets[custom].name, "Kept");
  assert.deepEqual(store.settings.customFonts, ["Local Font"]);
  assert.deepEqual(store.settings.presetDrafts, {});
  assert.equal(store.settings.darkPalette, "cv-dark-none");
  state.resetPresetLibrary();
  open();
  assert.deepEqual(store.settings.savedPresets, {});
  assert.deepEqual(store.settings.deletedPresets, []);
  assert.deepEqual(store.settings.customFonts, ["Local Font"]);
  assert.equal(store.settings.darkPalette, "cv-dark-dracula");
});
