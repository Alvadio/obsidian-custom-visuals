import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanupInteractionFixtures, withInteractionCleanup } from "../interactions.mjs";

function fixture(t, { activeTab = true, closeFails = false } = {}) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "app");
  t.after(() => { if (previous) Object.defineProperty(globalThis, "app", previous); else Reflect.deleteProperty(globalThis, "app"); });
  const ui = { patched: true, open: true, mode: "light", savesDrained: false };
  const main = { querySelector: () => null };
  const settings = { querySelector: () => ({ dispatchEvent(event) { assert.equal(event.type, "dispose"); ui.patched = false; } }) };
  const controller = { setColorScheme: (mode) => { ui.mode = mode; }, store: { pendingSave: Promise.resolve() } };
  Object.defineProperty(globalThis, "app", { configurable: true, value: {
    workspace: { containerEl: { ownerDocument: main } },
    plugins: { plugins: { "custom-visuals": { controller } } },
    setting: {
      activeTab: activeTab ? { containerEl: { ownerDocument: settings } } : null,
      modalEl: { ownerDocument: settings },
      close: () => {
        ui.open = false;
        controller.store.pendingSave = Promise.resolve().then(() => { ui.savesDrained = true; });
        if (closeFails) throw new Error("close failed");
      },
    },
  } });
  const client = { evaluate: async (fn, { args = [], signal } = {}) => {
    assert.equal(signal, undefined, "cleanup must not inherit a cancelled test signal");
    return fn(...args);
  } };
  return { client, ui };
}

test("cleanup restores separate-window fixtures, closes Settings, restores theme, and drains blur saves", async (t) => {
  const { client, ui } = fixture(t);
  await cleanupInteractionFixtures(client, { initialDark: true });
  assert.deepEqual(ui, { patched: false, open: false, mode: "dark", savesDrained: true });
});

test("cleanup tolerates a null Settings tab and can restore light mode", async (t) => {
  const { client, ui } = fixture(t, { activeTab: false });
  ui.mode = "dark";
  await cleanupInteractionFixtures(client, { initialDark: false });
  assert.equal(ui.open, false);
  assert.equal(ui.mode, "light");
  assert.equal(ui.patched, false, "the retained modal document is cleaned even without an active tab");
});

test("cleanup restores the theme even when the plugin is temporarily unloaded", async (t) => {
  const { client, ui } = fixture(t, { activeTab: false });
  globalThis.app.plugins.plugins = {};
  globalThis.app.changeTheme = (theme) => { ui.mode = theme === "obsidian" ? "dark" : "light"; };
  await cleanupInteractionFixtures(client, { initialDark: true });
  assert.equal(ui.mode, "dark");
  assert.equal(ui.open, false);
});

test("cleanup still restores theme and drains saves if closing Settings fails", async (t) => {
  const { client, ui } = fixture(t, { closeFails: true });
  await assert.rejects(cleanupInteractionFixtures(client, { initialDark: true }), /close failed/);
  assert.equal(ui.patched, false);
  assert.equal(ui.mode, "dark");
  assert.equal(ui.savesDrained, true);
});

test("cleanup and its reporter cannot mask the original interaction failure", async () => {
  const original = new Error("original protocol failure");
  const cleanup = new Error("cleanup failure");
  const reports = [];
  await assert.rejects(withInteractionCleanup(async () => { throw original; }, async () => { throw cleanup; },
    (error) => { reports.push(error); throw new Error("report failure"); }), (error) => error === original);
  assert.deepEqual(reports, [cleanup]);
});

test("a cleanup failure after successful interactions fails the test", async () => {
  await assert.rejects(withInteractionCleanup(async () => {}, async () => { throw new Error("cleanup failure"); }), /cleanup failure/);
});
