import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { App } from "obsidian";
import { CustomVisualsController } from "../controller";
import { CustomVisualsSidePanelView } from "../sidebar/view";
import { cloneDefaults } from "../defaults";
import type { ColorMode, CustomVisualsSettings } from "../types";

function styleValues(onSet: (name: string) => void = () => {}) {
  const values = new Map<string, string>();
  return {
    setProperty(name: string, value: string) { values.set(name, value); onSet(name); },
    getPropertyValue(name: string) { return values.get(name) ?? ""; },
    removeProperty(name: string) { const previous = values.get(name) ?? ""; values.delete(name); return previous; },
  };
}

function tokenList(initial: string[]) {
  const values = new Set(initial);
  return {
    contains: (name: string) => values.has(name),
    add: (...names: string[]) => names.forEach((name) => values.add(name)),
    remove: (...names: string[]) => names.forEach((name) => values.delete(name)),
    [Symbol.iterator]: () => values.values(),
  };
}

/** Browser boundary: computed CSS values are inputs; styling services stay real. */
function documentFixture(mode: ColorMode, onApply: () => void = () => {}) {
  const probes = new Set<object>();
  const palettes: Record<string, Record<string, string>> = {
    "cv-light-nordic": { "--theme-strong": "#203040", "--theme-font-size": "17px" },
    "cv-dark-dracula": { "--theme-strong": "#DADADA", "--theme-font-size": "16px" },
  };
  const body = {
    querySelectorAll: () => [],
    classList: tokenList([`theme-${mode}`, "obsidian-app"]),
    style: styleValues((name) => { if (name === "--cv-fold-duration") onApply(); }),
    createDiv: ({ cls }: { cls: string }) => {
      const probe = { classList: tokenList(cls.split(" ")), style: styleValues(), remove: () => probes.delete(probe) };
      probes.add(probe);
      return probe;
    },
  };
  const fixture = {
    ready: true,
    palettes,
    probes,
    body,
    defaultView: {
      closed: false,
      getComputedStyle: (element: typeof body) => ({
        color: "rgb(34, 34, 34)",
        getPropertyValue: (name: string) => {
          if (element === body) return name === "--font-text-size" ? "16px" : body.style.getPropertyValue(name);
          if (!fixture.ready) return "";
          const palette = [...element.classList].find((cls) => palettes[cls]);
          return palette ? palettes[palette][name] ?? "" : "";
        },
      }),
    },
    setMode(next: ColorMode) {
      body.classList.remove("theme-dark", "theme-light");
      body.classList.add(`theme-${next}`);
    },
  };
  return Object.assign(fixture, { document: fixture as unknown as Document });
}

async function setup(t: TestContext, write: (snapshot: CustomVisualsSettings) => Promise<void> = async () => {}) {
  const events: string[] = [];
  const snapshots: CustomVisualsSettings[] = [];
  const renderedSettings: CustomVisualsSettings[] = [];
  const doc = documentFixture("light", () => events.push("apply"));
  let controller: CustomVisualsController;
  t.after(() => controller?.dispose());
  const sections = { colors: false, typography: true, tables: true };
  const panel = Object.assign(Object.create(CustomVisualsSidePanelView.prototype), {
    containerEl: { ownerDocument: doc.document },
    sectionState: () => ({ ...sections }),
    syncPresetPreview: () => {},
    resetSectionContext: () => events.push("reset-section-context"),
    render: () => { events.push("refresh"); renderedSettings.push(controller.settings); },
  }) as CustomVisualsSidePanelView;
  const otherDocuments: Document[] = [];
  const app = {
    workspace: {
      containerEl: { ownerDocument: doc.document },
      getLeavesOfType: () => [{ view: panel }],
      iterateAllLeaves: (visit: (leaf: unknown) => void) => {
        visit({ view: panel });
        for (const document of otherDocuments) visit({ view: { containerEl: { ownerDocument: document } } });
      },
    },
    changeTheme: (theme: string) => doc.setMode(theme === "obsidian" ? "dark" : "light"),
  } as unknown as App;
  controller = new CustomVisualsController(app, async () => cloneDefaults(), async (snapshot) => {
    events.push("save-start");
    snapshots.push(snapshot);
    await write(snapshot);
    events.push("save-done");
  });
  await controller.loadSettings();
  controller.applySettings();
  events.length = 0;
  return { controller, doc, panel, sections, events, snapshots, renderedSettings, otherDocuments };
}

test("theme switching preserves separate drafts, colors, visibility, and editor sections", async (t) => {
  const { controller: c, doc, sections } = await setup(t);
  c.settings.useOverrides = true;
  c.settings.overrideFontSize = 21;
  c.settings.overrideStrong.light = "#112233";
  c.toggleColorScheme();
  c.cssChanged();
  assert.equal(c.workingMode, "dark");
  assert.equal(c.settings.overrideFontSize, 16);
  assert.equal(c.settings.useOverrides, false);
  assert.equal(c.settings.lightPalette, "cv-light-nordic::edited");
  assert.deepEqual(c.editorState(c.settings.lightPalette)?.sections, sections);

  c.settings.useOverrides = true;
  c.settings.overrideFontSize = 23;
  c.settings.overrideStrong.dark = "#ABCDEF";
  c.toggleColorScheme();
  c.cssChanged();
  assert.equal(c.settings.overrideFontSize, 21);
  assert.equal(c.settings.overrideStrong.light, "#112233");
  assert.equal(c.settings.useOverrides, true);
  assert.equal(c.settings.presetDrafts["cv-dark-dracula"].overrideFontSize, 23);
  assert.equal(doc.body.style.getPropertyValue("--override-strong"), "#112233");
  c.toggleColorScheme();
  c.cssChanged();
  assert.equal(c.settings.overrideStrong.dark, "#ABCDEF");
  assert.equal(c.settings.overrideFontSize, 23);
  assert.equal(doc.probes.size, 0);
});

test("a same-mode CSS change refreshes the baseline without discarding user edits", async (t) => {
  const { controller: c, doc } = await setup(t);
  c.settings.overrideFontSize = 22;
  doc.palettes["cv-light-nordic"]["--theme-font-size"] = "19px";
  c.cssChanged();
  assert.equal(c.currentBaseline().overrideFontSize, 19);
  assert.equal(c.currentDraft().overrideFontSize, 22);
  assert.equal(doc.body.style.getPropertyValue("--override-font-size"), "22px");
});

test("delayed stylesheet readiness refreshes defaults once without inventing drafts", async (t) => {
  const { controller: c, doc } = await setup(t);
  doc.ready = false;
  await c.loadSettings();
  assert.equal(c.themeStylesReady, false);
  assert.equal(c.settings.overrideFontSize, 16);
  doc.ready = true;
  assert.equal(c.syncWhenStylesReady(), true);
  assert.equal(c.themeStylesReady, true);
  assert.equal(c.settings.overrideFontSize, 17);
  assert.deepEqual(c.settings.presetDrafts, {});
  assert.equal(c.syncWhenStylesReady(), false);
});

test("save applies immediately, persists an immutable snapshot, then refreshes after success", async (t) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const { controller: c, doc, events, snapshots } = await setup(t, () => gate);
  c.settings.overrideFontSize = 22;
  const save = c.saveSettings();
  assert.equal(doc.body.style.getPropertyValue("--override-font-size"), "22px");
  await Promise.resolve();
  assert.deepEqual(events, ["apply", "save-start"]);
  c.settings.overrideFontSize = 23;
  assert.equal(snapshots[0].overrideFontSize, 22);
  release();
  await save;
  assert.deepEqual(events, ["apply", "save-start", "save-done", "refresh"]);
});

test("failed saves skip refresh and do not block the next save; refresh can be suppressed", async (t) => {
  let fail = true;
  const { controller: c, events } = await setup(t, async () => { if (fail) throw new Error("Disk full"); });
  c.settings.overrideFontSize = 22;
  await assert.rejects(c.saveSettings(), /Disk full/);
  assert.deepEqual(events, ["apply", "save-start"]);
  fail = false;
  events.length = 0;
  await c.saveSettings(false);
  assert.deepEqual(events, ["apply", "save-start", "save-done"]);
});

test("reset replaces settings consistently across preset state, styling, persistence, and UI", async (t) => {
  const { controller: c, doc, snapshots, renderedSettings } = await setup(t);
  await c.savePreset("Reader", "light", c.settings.lightPalette, false);
  const custom = c.settings.lightPalette;
  c.settings.customFonts = ["Kept Font"];
  c.settings.overrideFontSize = 22;
  await c.saveSettings(false);
  const previous = c.settings;
  await c.resetAllSettings();
  assert.notEqual(c.settings, previous);
  assert.equal(c.presets.settings, c.settings);
  assert.equal(renderedSettings.at(-1), c.settings);
  assert.deepEqual(snapshots.at(-1), c.settings);
  assert.equal(c.settings.savedPresets[custom].name, "Reader");
  assert.equal(c.fontOptions("text")["'Kept Font', sans-serif"], "Kept Font");
  assert.deepEqual(c.settings.presetDrafts, {});
  assert.equal(doc.body.style.getPropertyValue("--override-font-size"), "");
  previous.overrideFontSize = 99;
  await c.selectPreset("light", custom);
  assert.equal(c.settings.overrideFontSize, 17);
  assert.equal(c.currentBaseline().overrideFontSize, 17);
});

test("styling updates all documents and disposal clears owned state while preserving host classes", async (t) => {
  const { controller: c, doc, otherDocuments } = await setup(t);
  const popout = documentFixture("light");
  otherDocuments.push(popout.document);
  c.settings.overrideFontSize = 22;
  await c.saveSettings(false);
  assert.equal(popout.body.style.getPropertyValue("--override-font-size"), "22px");
  otherDocuments.length = 0; // It remains tracked until its window closes.
  c.dispose();
  for (const body of [doc.body, popout.body]) {
    assert.equal([...body.classList].some((cls) => cls.startsWith("cv-")), false);
    assert.equal(body.style.getPropertyValue("--override-font-size"), "");
    assert.equal(body.style.getPropertyValue("--cv-fold-duration"), "");
    assert.equal(body.classList.contains("obsidian-app"), true);
  }
});

test("preset actions use the main document's mode with an opposite-mode popout and no global document", async (t) => {
  const { controller: c, doc, otherDocuments } = await setup(t);
  const popout = documentFixture("dark");
  otherDocuments.push(popout.document);
  await c.selectPreset("dark", "cv-dark-nordic");
  assert.equal(c.workingMode, "light");
  await c.savePreset("Main reader", "light", c.settings.lightPalette, false);
  const custom = c.settings.lightPalette;
  c.settings.overrideFontSize = 21;
  await c.saveSettings();
  await c.updatePreset("light", c.settings.lightPalette);
  assert.equal(c.workingMode, "light");
  assert.equal(c.settings.savedPresets[custom].values.overrideFontSize, 21);
  assert.equal(doc.body.style.getPropertyValue("--override-font-size"), "21px");
  await c.deletePreset("light", custom);
  await c.resetPresetLibrary();
  await c.resetAllSettings();
  assert.equal(c.workingMode, "light");
  assert.equal(c.settings.overrideFontSize, 17);
  assert.equal(c.settings.lightPalette, "cv-light-nordic");
});
