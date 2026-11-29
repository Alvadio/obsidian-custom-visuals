import { test } from "node:test";
import assert from "node:assert/strict";
import { cloneDefaults, DEFAULT_PRESET_VALUES, TABLE_HORIZONTAL_AUTO, TABLE_VERTICAL_AUTO } from "../defaults";
import { normalizeSettings } from "../settings/migrations";
import { SettingsStore } from "../settings/store";
import { parseCustomFonts, fontOptions } from "../settings/fonts";

const factory = () => structuredClone(DEFAULT_PRESET_VALUES);

test("empty settings get independent defaults without drafts", () => {
  const first = normalizeSettings(null, factory);
  const second = normalizeSettings(undefined, factory);
  assert.deepEqual(first, cloneDefaults());
  first.overrideStrong.light = "#123456";
  first.savedPresets.example = { name: "Example", mode: "light", base: "cv-light-none", values: {} };
  assert.equal(second.overrideStrong.light, DEFAULT_PRESET_VALUES.overrideStrong.light);
  assert.deepEqual(second.savedPresets, {});
});

test("pre-v2 table alignment migrates saved values and inherited draft overrides", () => {
  const result = normalizeSettings({
    overrideFoldDuration: 310,
    customFonts: ["Georgia Pro", 123, "georgia pro", "'Iosevka'"],
    savedPresets: {
      custom: { name: "Legacy", mode: "dark", base: "cv-dark-dracula", values: { tableAlignStyle: true, tableCellHalign: "cv-td-halign-center" } },
    },
    presetDrafts: {
      custom: { tableAlignStyle: false },
      "cv-light-nordic": { tableAlignStyle: false, tableCellHalign: "cv-td-halign-right" },
    },
  }, factory);
  assert.equal(result.presetSelectionVersion, 2);
  assert.equal(result.foldDuration, 310);
  assert.deepEqual(result.customFonts, ["Georgia Pro", "Iosevka"]);
  assert.deepEqual(result.savedPresets.custom.values, { tableCellHalign: "cv-td-halign-center", tableCellValign: "cv-td-valign-top" });
  assert.deepEqual(result.presetDrafts.custom, { tableCellHalign: TABLE_HORIZONTAL_AUTO, tableCellValign: TABLE_VERTICAL_AUTO });
  assert.equal(result.presetDrafts["cv-light-nordic"], undefined);
});

test("v2 preserves library, drafts, editor state, and repairs invalid selections", () => {
  const raw = cloneDefaults();
  raw.savedPresets.custom = { name: "Kept", mode: "dark", base: "cv-dark-dracula", values: { tableCellHalign: "cv-td-halign-center" } };
  raw.presetDrafts.custom = { overrideIndent: 2 };
  raw.presetEditors.custom = { visible: true, sections: { tables: true } };
  raw.darkPalette = "custom::edited";
  raw.lightPalette = "missing::edited";
  const result = normalizeSettings(structuredClone(raw), factory);
  assert.deepEqual(result.savedPresets, raw.savedPresets);
  assert.deepEqual(result.presetDrafts, raw.presetDrafts);
  assert.deepEqual(result.presetEditors, raw.presetEditors);
  assert.equal(result.darkPalette, "custom::edited");
  assert.equal(result.lightPalette, "cv-light-none");
});

test("synthetic legacy custom presets become drafts on their original base", () => {
  const raw = cloneDefaults();
  raw.lightPalette = "cv-custom-legacy-light::edited";
  raw.savedPresets["cv-custom-legacy-light"] = { name: "Legacy", mode: "light", base: "cv-light-editorial", values: { overrideIndent: 1 } };
  raw.presetDrafts["cv-custom-legacy-light"] = { overrideIndent: 2 };
  raw.presetEditors["cv-custom-legacy-light"] = { visible: true };
  const result = normalizeSettings(raw, factory);
  assert.deepEqual(result.savedPresets, {});
  assert.deepEqual(result.presetEditors, {});
  assert.equal(result.lightPalette, "cv-light-editorial::edited");
  assert.deepEqual(result.presetDrafts["cv-light-editorial"], { overrideIndent: 2 });
});

test("legacy disabled overrides retain dormant edits without selecting them", () => {
  const result = normalizeSettings({ useOverrides: false, overrideIndent: 2 }, factory);
  assert.equal(result.lightPalette, "cv-light-nordic");
  assert.equal(result.darkPalette, "cv-dark-dracula");
  assert.equal(result.presetDrafts["cv-light-nordic"].overrideIndent, 2);
  assert.equal(result.presetDrafts["cv-dark-dracula"].overrideIndent, 2);
  const enabled = normalizeSettings({ useOverrides: true, overrideIndent: 2 }, factory);
  assert.equal(enabled.lightPalette, "cv-light-nordic::edited");
});

test("font parsing sanitizes and deduplicates local names and honors built-in choices", () => {
  assert.deepEqual(parseCustomFonts("'Local';, local\nSecond{}\n"), ["Local", "Second"]);
  const settings = cloneDefaults();
  settings.customFonts = ["Inter", "Local", "local"];
  const options = fontOptions(settings, "interface");
  assert.equal(Object.values(options).filter((name) => name === "Inter").length, 1);
  assert.equal(options["'Local', sans-serif"], "Local");
  assert.equal(fontOptions(settings, "mono")["'Local', ui-monospace, monospace"], "Local");
});

test("saves snapshot at invocation and serialize writes across settings replacement", async () => {
  const writes: ReturnType<typeof cloneDefaults>[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const store = new SettingsStore(async (settings) => {
    writes.push(settings);
    if (writes.length === 1) await gate;
  });
  store.settings.overrideIndent = 1;
  const first = store.save();
  store.settings = cloneDefaults();
  store.settings.overrideIndent = 2;
  const second = store.save();
  store.settings.overrideIndent = 3;
  await Promise.resolve();
  assert.deepEqual(writes.map((settings) => settings.overrideIndent), [1]);
  release();
  await Promise.all([first, second]);
  assert.deepEqual(writes.map((settings) => settings.overrideIndent), [1, 2]);
});

test("failed save rejects its caller and allows already queued writes to continue", async () => {
  const writes: number[] = [];
  const store = new SettingsStore(async (settings) => {
    writes.push(settings.overrideIndent);
    if (writes.length === 1) throw new Error("Disk full");
  });
  store.settings.overrideIndent = 1;
  const failure = assert.rejects(store.save(), /Disk full/);
  store.settings.overrideIndent = 2;
  const next = store.save();
  await Promise.all([failure, next]);
  assert.deepEqual(writes, [1, 2]);
});
