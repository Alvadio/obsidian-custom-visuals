#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runStaticChecks } from "./static.mjs";
import { createObsidianClient, QaInterruptedError, runLiveSession } from "./runtime.mjs";
import { cleanupInteractionFixtures, runInteractionTests } from "./interactions.mjs";

const QA_DIR = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(QA_DIR, "..");
const VAULT = "test-vault";
const VAULT_DIR = process.env.CV_QA_VAULT_DIR
  ? path.resolve(process.env.CV_QA_VAULT_DIR)
  : [path.join(PLUGIN_DIR, VAULT), path.resolve(PLUGIN_DIR, "..", VAULT)].find(existsSync) ?? path.join(PLUGIN_DIR, VAULT);
const VAULT_PLUGIN_DIR = path.join(VAULT_DIR, ".obsidian", "plugins", "custom visuals");
const VAULT_DATA_JSON = path.join(VAULT_PLUGIN_DIR, "data.json");
let client;
let liveSignal;

const results = [];

function record(status, category, name, detail = "") {
  results.push({ status, category, name, detail });
  const badge = status === "PASS" ? "PASS" : status === "WARN" ? "WARN" : "FAIL";
  const suffix = detail ? ` — ${detail}` : "";
  console.log(`[${badge}] (${category}) ${name}${suffix}`);
}

function check(category, name, condition, detail = "") {
  record(condition ? "PASS" : "FAIL", category, name, detail);
}

function obsidianCmd(args) { return client.command(args, { signal: liveSignal }); }
function obsidianEval(fn) { return client.evaluate(fn, { signal: liveSignal }); }


async function runLiveTests() {
  await obsidianCmd(["plugin:reload", "id=custom-visuals"]);

  const report = await obsidianEval(async () => {
    const out = [];
    const ok = (cat, name, cond, detail = "") => out.push({ status: cond ? "PASS" : "FAIL", cat, name, detail });
    const flag = (cat, name, detail = "") => out.push({ status: "WARN", cat, name, detail });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));

    const p = app.plugins.plugins["custom-visuals"];
    ok("Live", "Plugin loaded in test-vault", Boolean(p));
    if (!p) return out;
    ok("Live", "Plugin compatibility accessors and delegates use the controller",
      p.settings === p.controller.settings
      && JSON.stringify(p.presetOptions("light")) === JSON.stringify(p.controller.presetOptions("light")));

    // Clear preset dialogs left by an interrupted prior QA run.
    for (const cancel of activeDocument.querySelectorAll('.cv-preset-modal .cv-modal-footer button[type="button"]')) cancel.click();
    await wait(40);
    const initialDark = activeDocument.body.classList.contains("theme-dark");
    const restoreScheme = async () => {
      const wantDark = initialDark;
      if (activeDocument.body.classList.contains("theme-dark") !== wantDark) {
        p.controller.setColorScheme(wantDark ? "dark" : "light");
        await wait(120);
      }
    };

    try {
      // 1. Styles readiness & baseline probe across dark/light themes (automatic without manual ensureThemeBaseline)
      await wait(120);
      ok("Live", "stylesReady is true automatically after reload", p.controller.themeStylesReady === true);

      const editorialFactory = p.controller.factoryValues("cv-light-editorial", "light");
      ok(
        "Live",
        "Aperture Editorial factoryValues match CSS",
        editorialFactory.overrideIndent === 1.5 &&
          editorialFactory.overrideFontSize === 18 &&
          editorialFactory.overrideLinkUnresolved.light.toLowerCase() === "#64748b",
        JSON.stringify({
          indent: editorialFactory.overrideIndent,
          fontSize: editorialFactory.overrideFontSize,
          unresolved: editorialFactory.overrideLinkUnresolved.light,
        })
      );

      const draculaFactory = p.controller.factoryValues("cv-dark-dracula", "dark");
      ok(
        "Live",
        "Dracula Classic unresolved link token loaded",
        draculaFactory.overrideLinkUnresolved.dark.toLowerCase() === "#bd93f9",
        draculaFactory.overrideLinkUnresolved.dark
      );

      // Switch to light mode for Editorial preset and editor layout checks
      if (initialDark) {
        p.controller.setColorScheme("light");
        await wait(120);
      }

      // 2. Obsidian Default stays untouched & probes true Obsidian defaults
      const mainDoc = app.workspace.containerEl.ownerDocument;
      await p.controller.selectPreset("light", "cv-light-none");
      ok(
        "Live",
        "Obsidian Default leaves body untouched",
        !mainDoc.body.classList.contains("cv-use-overrides") &&
          !mainDoc.body.style.getPropertyValue("--override-indent"),
        `classes=${[...mainDoc.body.classList].filter((c) => c.startsWith("cv-")).join(",")}`
      );

      const accentProbe = mainDoc.body.createDiv();
      accentProbe.style.display = "none";
      accentProbe.style.color = "var(--text-accent)";
      const accentRgb = (mainDoc.defaultView || activeWindow).getComputedStyle(accentProbe).color;
      accentProbe.remove();
      const accentMatch = accentRgb.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
      const expectedAccentHex = accentMatch
        ? `#${[accentMatch[1], accentMatch[2], accentMatch[3]].map((n) => Number.parseInt(n, 10).toString(16).padStart(2, "0")).join("")}`.toLowerCase()
        : "";
      const defaultLightFactory = p.controller.factoryValues("cv-light-none", "light");
      ok(
        "Live",
        "Obsidian Default factoryValues honor vanilla Obsidian defaults",
        defaultLightFactory.overrideLineHeight === 1.5 &&
          defaultLightFactory.overrideListSpacing === 0.075 &&
          Boolean(expectedAccentHex) &&
          defaultLightFactory.overrideLink.light.toLowerCase() === expectedAccentHex &&
          defaultLightFactory.overrideLink.light.toLowerCase() !== "#0284c7",
        JSON.stringify({
          lineHeight: defaultLightFactory.overrideLineHeight,
          listSpacing: defaultLightFactory.overrideListSpacing,
          link: defaultLightFactory.overrideLink.light,
          expectedAccentHex,
        })
      );

      // Editing only Bold color on Obsidian Default must not add unrelated cv-override-* classes or reset Obsidian Font Size
      mainDoc.body.style.setProperty("--font-text-size", "19px");
      try {
        p.settings.overrideStrong = { ...p.settings.overrideStrong, light: "#FF0000" };
        p.controller.applySettings();
        const mdView = app.workspace.getLeavesOfType("markdown")[0]?.view?.contentEl?.querySelector(".markdown-preview-view, .markdown-source-view");
        const viewFontSize = (mainDoc.defaultView || activeWindow).getComputedStyle(mdView || mainDoc.body).getPropertyValue("--font-text-size").trim();
        const unintendedOverrides = [
          "cv-override-font-size",
          "cv-override-link-unresolved",
          "cv-override-paragraph-box",
          "cv-override-heading-spacing",
          "cv-override-lists",
          "cv-override-sublist",
          "cv-override-text-align",
        ].filter((cls) => mainDoc.body.classList.contains(cls));
        ok(
          "Live",
          "Single color edit on Obsidian Default preserves Obsidian font size and layout",
          unintendedOverrides.length === 0 && viewFontSize === "19px",
          `unintended=${unintendedOverrides.join(",")}, viewFontSize=${viewFontSize}`
        );

        p.settings.overrideFontSize = 20;
        p.controller.applySettings();
        const win = mainDoc.defaultView || activeWindow;
        const zoom = Number.parseFloat(win.getComputedStyle(mainDoc.body).getPropertyValue("--zoom-factor")) || 1;
        const expectedFontPx = `${20 * zoom}px`;
        const activeMdLeaf = app.workspace.getLeavesOfType("markdown")[0];
        const activeViewSel = activeMdLeaf?.view?.getMode?.() === "preview" ? ".markdown-preview-view" : ".markdown-source-view";
        const activeViewEl = activeMdLeaf?.view?.contentEl?.querySelector(activeViewSel);
        const renderedFontPx = activeViewEl ? win.getComputedStyle(activeViewEl).fontSize : expectedFontPx;
        ok(
          "Live",
          "Explicit Body Font Size override adds cv-override-font-size & updates rendered fontSize",
          mainDoc.body.classList.contains("cv-override-font-size") &&
            mainDoc.body.style.getPropertyValue("--override-font-size") === "20px" &&
            renderedFontPx === expectedFontPx,
          `var=${mainDoc.body.style.getPropertyValue("--override-font-size")}, rendered=${renderedFontPx}, expected=${expectedFontPx}`
        );
      } finally {
        mainDoc.body.style.removeProperty("--font-text-size");
        await p.controller.selectPreset("light", "cv-light-none");
      }

      // 3. Aperture Editorial: setting First-Line Indent to 0em must actually apply 0em & not stay 1.5em
      await p.controller.selectPreset("light", "cv-light-editorial");
      const activeComputedBefore = getComputedStyle(activeDocument.body);
      ok(
        "Live",
        "Aperture Editorial unresolved link CSS overrides default lavender",
        activeComputedBefore.getPropertyValue("--link-unresolved-color").trim().toLowerCase() === "#64748b",
        activeComputedBefore.getPropertyValue("--link-unresolved-color").trim()
      );
      ok(
        "Live",
        "Aperture Editorial baseline active indent is 1.5em",
        activeComputedBefore.getPropertyValue("--active-indent").trim() === "1.5em",
        activeComputedBefore.getPropertyValue("--active-indent").trim()
      );

      const fixture = app.vault.getAbstractFileByPath("Custom Visuals QA.md");
      ok("Editor", "Dedicated Markdown fixture is available", Boolean(fixture));
      if (fixture) {
        const fixtureLeaf = app.workspace.getLeaf("tab");
        try {
          await fixtureLeaf.openFile(fixture);
          const state = fixtureLeaf.getViewState();
          const quoteStart = "This fixture quote is deliberately long";
          const codeText = "qa-heading-code";
          const near = (actual, expected, tolerance = 0.1) => Math.abs(actual - expected) < tolerance;
          const codeSize = (host, selector, text = codeText) => {
            const code = [...host.querySelectorAll(selector)].find((el) => el.textContent === text);
            return code ? parseFloat(getComputedStyle(code).fontSize) : NaN;
          };
          await fixtureLeaf.setViewState({ ...state, state: { ...state.state, mode: "preview" } });
          const readingHost = fixtureLeaf.view.contentEl;
          const preview = readingHost.querySelector(".markdown-preview-view");
          if (preview) preview.scrollTop = 0;
          for (let attempt = 0; attempt < 12 && !readingHost.querySelector("blockquote p"); attempt++) {
            await wait(80);
          }
          const readingCode = codeSize(readingHost, "h2 code");
          const bodyCode = "qa-body-code";
          const readingBodyCode = codeSize(readingHost, "p code", bodyCode);
          const renderedQuote = [...readingHost.querySelectorAll("blockquote p")].find((el) => el.textContent.startsWith(quoteStart));
          const readingIndent = renderedQuote ? parseFloat(getComputedStyle(renderedQuote).textIndent) : NaN;
          ok("Editor", "Reading heading code is marked during Markdown processing", Boolean(readingHost.querySelector("h2.cv-heading-code code")));

          for (const [mode, source] of [["Live Preview", false], ["Source mode", true]]) {
            await fixtureLeaf.setViewState({ ...state, state: { ...state.state, mode: "source", source } });
            await wait(120);
            const editor = fixtureLeaf.view.editor;
            const host = fixtureLeaf.view.contentEl;
            const lines = editor.getValue().split("\n");
            const scrollTo = async (line) => {
              if (line < 0) return;
              const pos = { line, ch: 0 };
              editor.setCursor(pos);
              editor.scrollIntoView({ from: pos, to: pos }, true);
              await wait(120);
            };
            await scrollTo(lines.findIndex((line) => line.includes(codeText)));
            const editingCode = codeSize(host, ".HyperMD-header .cm-inline-code:not(.cm-formatting)");
            ok("Editor", `${mode} heading code matches Reading view`, near(editingCode, readingCode), `${editingCode}px / ${readingCode}px`);
            ok("Editor", `${mode} heading code is marked by the editor probe`, Boolean(host.querySelector(".HyperMD-header.cv-heading-code .cm-inline-code")));

            const editingBodyCode = codeSize(host, ".cm-line:not(.HyperMD-header) .cm-inline-code:not(.cm-formatting)", bodyCode);
            ok("Editor", `${mode} body code matches Reading view`, near(editingBodyCode, readingBodyCode), `${editingBodyCode}px / ${readingBodyCode}px`);

            if (!source) {
              const cmLines = [...host.querySelectorAll(".cm-content > .cm-line")];
              const findLine = (prefix) => cmLines.find((line) => line.textContent.startsWith(prefix));
              const first = findLine("First line of the fixture paragraph");
              const softBreak = findLine("The paragraph continues here");
              const last = findLine("The final line of the same paragraph");
              const next = findLine("A new paragraph begins");
              const indent = (line) => line ? parseFloat(getComputedStyle(line).textIndent) : NaN;
              const indents = [first, softBreak, last, next].map(indent);
              ok(
                "Editor",
                "Live Preview indents paragraph starts and aligns soft continuations",
                indents[0] > 0 && indents[1] === 0 && indents[2] === 0 && near(indents[3], indents[0]),
                indents.join(", ")
              );

              const plainAnimation = softBreak && getComputedStyle(softBreak).animationName;
              ok("Editor", "Plain editor lines have no click-away reveal animation", plainAnimation === "none", plainAnimation);
              if (softBreak && p.settings.foldDuration > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
                softBreak.classList.add("cv-unfold-line");
                const animation = getComputedStyle(softBreak).animationName;
                softBreak.classList.remove("cv-unfold-line");
                ok("Editor", "Unfolded lines use the reveal animation", animation === "cv-unfold-reveal", animation);
              }

              const blank = last?.nextElementSibling;
              ok("Editor", "Paragraphs have a blank separator in Live Preview", blank?.matches(".cm-line:has(> br:only-child)") && blank.nextElementSibling === next);
              if (blank) {
                const spacing = p.settings.overridePSpacing;
                try {
                  p.settings.overridePSpacing = 2.5;
                  p.controller.applySettings();
                  const large = blank.getBoundingClientRect().height;
                  p.settings.overridePSpacing = 0.5;
                  p.controller.applySettings();
                  const small = blank.getBoundingClientRect().height;
                  const rem = parseFloat(getComputedStyle(host.ownerDocument.documentElement).fontSize);
                  ok("Editor", "Paragraph Space scales the blank separator", near(large, 2.5 * rem, 1) && near(small, 0.5 * rem, 1), `${large}px / ${small}px`);
                } finally {
                  p.settings.overridePSpacing = spacing;
                  p.controller.applySettings();
                }
              }

              for (const item of ["Parent list item", "Nested list item"]) {
                const index = lines.findIndex((line) => line.endsWith(item));
                const cm = editor.cm;
                await scrollTo(index);
                const offset = index < 0 ? null : cm.state.doc.line(index + 1).from + lines[index].indexOf(item);
                const before = offset === null ? NaN : cm.coordsAtPos(offset, -1)?.left ?? NaN;
                const after = offset === null ? NaN : cm.coordsAtPos(offset, 1)?.left ?? NaN;
                ok("Editor", `Live Preview caret meets the text after the ${item.toLowerCase()} marker`, near(before, after), `${before}px / ${after}px`);
              }
            }

            const nextParagraph = lines.findIndex((line) => line.startsWith("A new paragraph begins"));
            const separator = nextParagraph - 1;
            ok("Editor", `${mode} caret test has a blank paragraph separator`, separator >= 0 && lines[separator] === "");
            if (separator >= 0 && lines[separator] === "") {
              const start = { line: separator, ch: 0 };
              const caretX = () => {
                const cm = editor.cm;
                const offset = cm.state.selection.main.head;
                return cm.coordsAtPos(offset)?.left ?? NaN;
              };
              await scrollTo(separator);
              // This separator follows a nonblank line, so it is itself a continuation.
              // Insert a second blank line to move the caret to a new paragraph.
              editor.replaceRange("\n", start);
              const paragraphStart = { line: separator + 1, ch: 0 };
              try {
                editor.setCursor(paragraphStart);
                await wait(120);
                const before = caretX();
                editor.replaceRange(" ", paragraphStart);
                editor.setCursor({ ...paragraphStart, ch: 1 });
                await wait(120);
                const after = caretX();
                ok("Editor", `${mode} leading space advances the caret from the preset indent`, after > before && after - before < readingIndent, `${before}px → ${after}px`);

                const following = [...host.querySelectorAll(".cm-content > .cm-line")]
                  .find((line) => line.textContent.startsWith("A new paragraph begins"));
                const followingIndent = following ? parseFloat(getComputedStyle(following).textIndent) : NaN;
                ok("Editor", `${mode} treats a spaces-only line as a paragraph separator`, near(followingIndent, readingIndent), `${followingIndent}px`);
              } finally {
                editor.replaceRange("", start, { ...paragraphStart, ch: editor.getLine(paragraphStart.line).length });
              }
            }

            await scrollTo(lines.findIndex((line) => line.includes(quoteStart)));
            const quotes = [...host.querySelectorAll(".cm-line.HyperMD-quote")];
            const first = quotes.find((line) => line.textContent.includes(quoteStart));
            const continuation = quotes.find((line) => line.textContent.includes("This explicit continuation belongs"));
            const textFragments = (line) => {
              const span = line?.querySelector(".cm-quote:not(.cm-formatting)");
              if (!span) return [];
              const range = span.ownerDocument.createRange();
              range.selectNodeContents(span);
              return [...range.getClientRects()].filter((rect) => rect.width > 0);
            };
            const [firstLine, wrappedLine] = textFragments(first);
            const [continuationLine] = textFragments(continuation);
            const visualIndent = firstLine && wrappedLine ? firstLine.left - wrappedLine.left : NaN;
            const continuationMargin = continuation ? continuation.getBoundingClientRect().left + parseFloat(getComputedStyle(continuation).paddingInlineStart) : NaN;
            const continuationOffset = continuationLine ? continuationLine.left - continuationMargin : NaN;
            ok(
              "Editor",
              `${mode} indents only the first line of the fixture blockquote`,
              readingIndent > 0 && near(visualIndent, readingIndent, 2) && near(continuationOffset, 0, 2),
              `first=${visualIndent}px, continuation=${continuationOffset}px, Reading=${readingIndent}px`
            );

            const originalIndent = p.settings.overrideIndent;
            try {
              p.settings.overrideIndent = 0;
              p.controller.applySettings();
              await wait(120);
              const [resetFirst, resetWrapped] = textFragments(first);
              const resetIndent = resetFirst && resetWrapped ? resetFirst.left - resetWrapped.left : NaN;
              ok("Editor", `${mode} resets the quote indent to zero live`, near(resetIndent, 0, 2), `${resetIndent}px`);
            } finally {
              p.settings.overrideIndent = originalIndent;
              p.controller.applySettings();
            }
          }
        } finally {
          fixtureLeaf.detach();
        }
      }

      p.settings.overrideIndent = 0;
      p.controller.applySettings();
      const activeIndentAtZero = getComputedStyle(activeDocument.body).getPropertyValue("--active-indent").trim();
      ok(
        "Live",
        "Aperture Editorial overrideIndent=0 applies 0em (not 1.5em)",
        activeIndentAtZero === "0em" && activeDocument.body.style.getPropertyValue("--override-indent") === "0em",
        `--override-indent=${activeDocument.body.style.getPropertyValue("--override-indent")}, --active-indent=${activeIndentAtZero}`
      );

      // Override Unresolved Links live
      p.settings.overrideLinkUnresolved = { ...p.settings.overrideLinkUnresolved, light: "#D97706" };
      p.controller.applySettings();
      const customUnresolved = getComputedStyle(activeDocument.body).getPropertyValue("--link-unresolved-color").trim().toLowerCase();
      ok("Live", "overrideLinkUnresolved updates --link-unresolved-color live", customUnresolved === "#d97706", customUnresolved);

      // Edit mode blockquote tokens keep semantic colors instead of falling back to --blockquote-color
      p.settings.overrideStrong = { ...p.settings.overrideStrong, light: "#D97706" };
      p.settings.overrideEm = { ...p.settings.overrideEm, light: "#0F766E" };
      p.controller.applySettings();
      const cmHost = mainDoc.body.createDiv({ cls: "cm-s-obsidian" });
      cmHost.style.display = "none";
      const qStrong = cmHost.createSpan({ cls: "cm-quote cm-strong", text: "Bold" });
      const qEm = cmHost.createSpan({ cls: "cm-quote cm-em", text: "Italic" });
      const qWin = mainDoc.defaultView || activeWindow;
      const qStrongColor = qWin.getComputedStyle(qStrong).color;
      const qEmColor = qWin.getComputedStyle(qEm).color;
      cmHost.remove();
      ok(
        "Live",
        "Edit mode blockquote bold/italic spans apply preset colors",
        qStrongColor === "rgb(217, 119, 6)" && qEmColor === "rgb(15, 118, 110)",
        `strong=${qStrongColor}, em=${qEmColor}`
      );
      p.settings.overrideStrong = { ...editorialFactory.overrideStrong };
      p.settings.overrideEm = { ...editorialFactory.overrideEm };
      p.controller.applySettings();

      // Setting fonts to "initial" (Theme Default) must include real default stacks, not bare "??"
      p.settings.overrideFontInterface = "initial";
      p.settings.overrideFontText = "initial";
      p.settings.overrideFontMonospace = "initial";
      p.controller.applySettings();
      const fontStyle = getComputedStyle(activeDocument.body);
      const fontIface = fontStyle.getPropertyValue("--font-interface").trim();
      const fontText = fontStyle.getPropertyValue("--font-text").trim();
      const fontMono = fontStyle.getPropertyValue("--font-monospace").trim();
      ok(
        "Live",
        "Theme Default font overrides fall back to real default stacks (not bare \"??\")",
        fontIface !== '"??"' &&
          fontIface.includes("sans-serif") &&
          fontText !== '"??"' &&
          fontText.includes("sans-serif") &&
          fontMono !== '"??"' &&
          fontMono.includes("monospace"),
        JSON.stringify({ interface: fontIface, text: fontText, mono: fontMono })
      );
      p.settings.overrideFontInterface = editorialFactory.overrideFontInterface;
      p.settings.overrideFontText = editorialFactory.overrideFontText;
      p.settings.overrideFontMonospace = editorialFactory.overrideFontMonospace;
      p.controller.applySettings();

      // 4. Preset Overwrite & Save As lifecycle
      ok("Live", "canOverwritePreset false on Obsidian Default", p.controller.canOverwritePreset("light", "cv-light-none") === false);
      ok("Live", "canOverwritePreset false on edited Obsidian Default", p.controller.canOverwritePreset("light", "cv-light-none::edited") === false);

      p.controller.rememberDraft();
      ok(
        "Live",
        "Editing Aperture Editorial enters ::edited and allows overwrite",
        p.settings.lightPalette === "cv-light-editorial::edited" && p.controller.canOverwritePreset("light", "cv-light-editorial::edited") === true
      );

      const updated = await p.controller.updatePreset("light", "cv-light-editorial::edited");
      const editorialOpts = Object.entries(p.controller.presetOptions("light")).filter(([k, v]) => k === "cv-light-editorial" || v === "Aperture Editorial");
      ok(
        "Live",
        "updatePreset overwrites built-in in place with 1 dropdown entry",
        updated === true && p.settings.lightPalette === "cv-light-editorial" && editorialOpts.length === 1 && p.settings.useOverrides === false,
        `count=${editorialOpts.length}, palette=${p.settings.lightPalette}`
      );

      // Revert overridden built-in back to factory -> savedPresets override cleaned up
      p.settings.overrideIndent = 1.5;
      p.settings.overrideLinkUnresolved = { ...p.settings.overrideLinkUnresolved, light: "#64748B" };
      p.controller.rememberDraft();
      await p.controller.updatePreset("light", "cv-light-editorial::edited");
      ok("Live", "Reverting built-in deletes savedPresets override", !p.settings.savedPresets["cv-light-editorial"]);

      // Custom preset create -> edit -> update -> export/import -> delete
      const savedNew = await p.controller.savePreset("QA Temp Theme", "light", "cv-light-editorial", false);
      const customId = p.settings.lightPalette;
      ok("Live", "savePreset creates custom preset", savedNew && customId.startsWith("cv-custom-"));
      p.settings.overrideStrong = { ...p.settings.overrideStrong, light: "#112233" };
      p.controller.rememberDraft();
      await p.controller.updatePreset("light", p.settings.lightPalette);
      ok("Live", "updatePreset updates custom preset", p.settings.savedPresets[customId]?.values?.overrideStrong?.light === "#112233");

      // Revert custom preset to base -> must keep custom preset alive
      p.settings.overrideStrong = { ...p.settings.overrideStrong, light: editorialFactory.overrideStrong.light };
      p.controller.rememberDraft();
      await p.controller.updatePreset("light", p.settings.lightPalette);
      ok("Live", "Reverting custom preset keeps it in savedPresets", Boolean(p.settings.savedPresets[customId]));

      // Export/Import round-trip & invalid JSON handling
      const exported = p.controller.exportPresetsJson();
      let badImportThrew = false;
      try {
        await p.controller.importPresetsJson("{bad json");
      } catch {
        badImportThrew = true;
      }
      const importedCount = await p.controller.importPresetsJson(exported);
      ok("Live", "Export/Import JSON round-trip & invalid JSON guard", badImportThrew && importedCount >= 1, `imported=${importedCount}`);
      await p.controller.deletePreset("light", customId);

      // 5. Sidebar UI/UX Audit
      await p.controller.activateSidePanel();
      await wait(120);
      const leaf = app.workspace.getLeavesOfType("custom-visuals-panel")[0];
      ok("UI/UX", "Sidebar panel opens cleanly", Boolean(leaf?.view));

      if (leaf?.view) {
        await p.controller.selectPreset("light", "cv-light-editorial");
        p.settings.useOverrides = true;
        leaf.view.openSections = { colors: true, typography: true, layout: true, tables: true };
        leaf.view.render();
        await wait(80);

        const panel = leaf.view.contentEl;
        const titles = panel.querySelectorAll("[title]");
        ok("UI/UX", "Zero native [title] attributes in sidebar", titles.length === 0, `found=${titles.length}`);

        const unlabeledBtns = [...panel.querySelectorAll("button")].filter(
          (b) => !b.textContent?.trim() && !b.getAttribute("aria-label")?.trim()
        );
        ok("UI/UX", "All sidebar buttons have accessible names", unlabeledBtns.length === 0, `unlabeled=${unlabeledBtns.length}`);

      const colorsSection = [...panel.querySelectorAll(".cv-panel-section")].find((sec) =>
          sec.querySelector(".cv-panel-section-caption")?.textContent?.trim() === "Colors"
        );
        const swatches = colorsSection?.querySelectorAll(".cv-panel-color-grid .cv-panel-color-item") ?? [];
        ok("UI/UX", "Colors grid has 8 even swatches (4x2)", swatches.length === 8, `count=${swatches.length}`);
        const colorInputs = [...(colorsSection?.querySelectorAll('input[type="color"]') ?? [])].map((el) => el.value.toLowerCase());
        const mdoc = app.workspace.containerEl.ownerDocument;
        const mwin = mdoc.defaultView || activeWindow;
        const mb = mwin.getComputedStyle(mdoc.body);
        ok(
          "UI/UX",
          "Sidebar color swatches match active Aperture Editorial preset & body tokens",
          colorInputs[0] === "#111827" &&
            colorInputs[4] === "#2563eb" &&
            colorInputs[7] === "#1e3a8a" &&
            mb.getPropertyValue("--bold-color").trim().toLowerCase() === colorInputs[0] &&
            mb.getPropertyValue("--link-color").trim().toLowerCase() === colorInputs[4] &&
            mb.getPropertyValue("--h1-color").trim().toLowerCase() === colorInputs[7],
          JSON.stringify({ inputs: colorInputs, bold: mb.getPropertyValue("--bold-color").trim() })
        );

        const sectionTitles = [...panel.querySelectorAll(".cv-panel-disclosure > summary .cv-panel-section-caption")].map((el) =>
          el.textContent?.trim()
        );
        ok(
          "UI/UX",
          "Sidebar section headings match structure",
          JSON.stringify(sectionTitles) === JSON.stringify(["Colors", "Typography", "Reading Layout", "Tables"]),
          sectionTitles.join(", ")
        );

        const groupLegends = [...panel.querySelectorAll(".cv-panel-control-group > legend")].map((el) => el.textContent?.trim());
        ok(
          "UI/UX",
          "Reorganized control group legends match expected layout",
          JSON.stringify(groupLegends) ===
            JSON.stringify([
              "Fonts",
              "Size & Scale",
              "Links",
              "Page & Measure",
              "Paragraphs",
              "Lists",
              "Headings",
              "Cell Alignment",
              "Table Header",
              "First Column",
              "Row Appearance",
            ]),
          groupLegends.join(" | ")
        );

        // Layout overflow checks
        const overflowEls = [...panel.querySelectorAll(".cv-panel-card, .cv-panel-control-surface, .cv-panel-row")].filter(
          (el) => el.scrollWidth > el.clientWidth + 2
        );
        ok(
          "UI/UX",
          "No horizontal overflow in panel cards/rows",
          panel.scrollWidth <= panel.clientWidth + 2 && overflowEls.length === 0,
          `panel=${panel.clientWidth}/${panel.scrollWidth}, rowOverflows=${overflowEls.length}`
        );

        // Tables section should not stretch to full viewport height
        const lastSection = panel.querySelector(".cv-panel-section:last-child");
        const lastMinHeight = lastSection ? getComputedStyle(lastSection).minBlockSize : "";
        ok("UI/UX", "Last section has no forced min-block-size", lastMinHeight === "0px" || lastMinHeight === "auto", lastMinHeight);

        // 5b. Narrow-sidebar sweep with Table Header & First Column subsections expanded
        p.settings.tableHeaderStyle = true;
        p.settings.tableFirstcolStyle = true;
        leaf.view.openSections = { colors: true, typography: true, layout: true, tables: true };
        leaf.view.render();
        await wait(80);

        const prevWidth = panel.style.width;
        const prevMaxWidth = panel.style.maxWidth;
        const prevMinWidth = panel.style.minWidth;
        const findBrokenWords = (el) => {
          const broken = [];
          const doc = el.ownerDocument;
          const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          let node;
          while ((node = walker.nextNode())) {
            const text = node.textContent || "";
            const wordRegex = /\S+/g;
            let m;
            while ((m = wordRegex.exec(text)) !== null) {
              const word = m[0];
              const range = doc.createRange();
              range.setStart(node, m.index);
              range.setEnd(node, m.index + word.length);
              const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
              if (rects.length > 1) {
                const lineTops = [];
                for (const r of rects) {
                  if (!lineTops.some((y) => Math.abs(y - r.top) < 2)) lineTops.push(r.top);
                }
                if (lineTops.length > 1) broken.push(word);
              }
            }
          }
          return broken;
        };

        try {
          for (const w of [360, 280, 260, 220]) {
            panel.style.width = `${w}px`;
            panel.style.maxWidth = `${w}px`;
            panel.style.minWidth = "0";
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

            ok("Narrow@" + w, "Panel resized to target width", Math.abs(panel.clientWidth - w) <= 2, `clientWidth=${panel.clientWidth}`);
            const panelRight = panel.getBoundingClientRect().right;

            const boxOverflows = [
              ...panel.querySelectorAll(".cv-panel-header, .cv-panel-preset-picker, .cv-panel-card, .cv-panel-control-surface, .cv-panel-row"),
            ]
              .filter((el) => {
                if (el.closest("[inert]") || el.getBoundingClientRect().height === 0) return false;
                return el.scrollWidth > el.clientWidth + 1;
              })
              .map((el) => `${el.className.split(" ")[0]}(${el.scrollWidth}>${el.clientWidth})`);
            ok(
              `Narrow@${w}`,
              "Zero horizontal overflow in panel boxes",
              panel.scrollWidth <= panel.clientWidth + 1 && boxOverflows.length === 0,
              `panel=${panel.scrollWidth}/${panel.clientWidth}` + (boxOverflows.length ? ` [${boxOverflows.slice(0, 4).join(", ")}]` : "")
            );

            const clippedControls = [...panel.querySelectorAll("button, input, .cv-panel-seg-group")]
              .filter((el) => {
                if (el.hidden || el.closest("[inert]")) return false;
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && r.right > panelRight + 1;
              })
              .map((el) => `${el.getAttribute("aria-label") || el.textContent?.trim() || el.className}(+${Math.round(el.getBoundingClientRect().right - panelRight)}px)`);
            ok(
              `Narrow@${w}`,
              "No controls clipped past right edge",
              clippedControls.length === 0,
              clippedControls.slice(0, 4).join(", ")
            );

            const midWordBreaks = [];
            for (const labelEl of panel.querySelectorAll(".cv-panel-color-text, .cv-panel-label, .cv-panel-title, .cv-panel-section-caption")) {
              if (labelEl.closest("[inert]") || labelEl.getBoundingClientRect().height === 0) continue;
              const broken = findBrokenWords(labelEl);
              if (broken.length) {
                midWordBreaks.push(`"${labelEl.textContent?.trim()}" [${broken.join(",")}]`);
              }
            }
            ok(
              `Narrow@${w}`,
              "No mid-word breaks in labels",
              midWordBreaks.length === 0,
              midWordBreaks.slice(0, 4).join("; ")
            );

            if (w <= 275) {
              const resetLabelEl = panel.querySelector(".cv-panel-reset-label");
              const hiddenDisplay = resetLabelEl ? getComputedStyle(resetLabelEl).display : "";
              ok(`Narrow@${w}`, "Reset label hidden below 275px", hiddenDisplay === "none", hiddenDisplay);
            }
            if (w <= 280) {
              const selectRows = [...panel.querySelectorAll(".cv-panel-row:has(.cv-panel-select-host):not(.cv-panel-preset-picker)")].filter(
                (el) => !el.closest("[inert]") && el.getBoundingClientRect().height > 0
              );
              const allStacked = selectRows.length > 0 && selectRows.every((row) => getComputedStyle(row).flexDirection === "column");
              ok(`Narrow@${w}`, "Select rows stack vertically at <= 280px", allStacked, `rows=${selectRows.length}`);
            }
          }
        } finally {
          panel.style.width = prevWidth;
          panel.style.maxWidth = prevMaxWidth;
          panel.style.minWidth = prevMinWidth;
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        }

        // Modal test: open Save preset modal on edited built-in
        p.settings.overrideStrong = { ...p.settings.overrideStrong, light: "#123456" };
        p.controller.rememberDraft();
        leaf.view.render();
        await wait(60);
        const saveBtn = panel.querySelector(".cv-panel-preset-save");
        ok("UI/UX", "Sidebar Save button visible when preset modified", Boolean(saveBtn && !saveBtn.hasAttribute("hidden")));
        if (saveBtn) {
          saveBtn.click();
          await wait(80);
          const modal = activeDocument.querySelector(".modal.cv-preset-modal");
          ok("UI/UX", "Polished PresetNameModal opens", Boolean(modal));
          if (modal) {
            ok("UI/UX", "Modal contains no h1-h6 heading tags", !modal.querySelector("h1, h2, h3, h4, h5, h6"));
            const updateBtn = modal.querySelector(".cv-preset-overwrite button.mod-cta");
            const saveNewBtn = modal.querySelector(".cv-preset-new-card button[type=submit]");
            const input = modal.querySelector(".cv-modal-input");
            ok("UI/UX", "Modal shows Update + Save as new", updateBtn?.textContent === "Update" && saveNewBtn?.textContent === "Save as new");
            saveNewBtn?.click();
            await wait(40);
            const errEl = modal.querySelector(".cv-modal-error");
            ok(
              "UI/UX",
              "Empty submit shows inline .cv-modal-error + aria-invalid",
              Boolean(errEl && !errEl.hasAttribute("hidden") && input?.getAttribute("aria-invalid") === "true")
            );
            // Use the dialog's own Cancel handler across Obsidian versions.
            modal.querySelector('.cv-modal-footer button[type="button"]')?.click();
            await wait(40);
            ok("UI/UX", "Preset dialog closes after validation test", !modal.isConnected);
          }
        }
      }

      // 6. Settings tab renders cleanly & Restore factory presets uses destructive styling
      const tab = app.setting?.pluginTabs?.find((t) => t.plugin === p);
      if (tab) {
        if (Array.isArray(tab.settingItems)) {
          const settings = app.setting;
          settings.open();
          try {
            settings.openTabById("custom-visuals");
            await wait(120);
            const rows = [...tab.containerEl.querySelectorAll(".setting-item-name")].map((row) => row.textContent.trim());
            const expected = tab.getSettingDefinitions().map((definition) => definition.name);
            ok("Live", "Native settings renders every registered Custom Visuals row", rows.length === 6 && JSON.stringify(rows) === JSON.stringify(expected));

            const search = settings.modalEl.querySelector("input[type='search']");
            if (search) {
              search.value = "Additional local fonts";
              search.dispatchEvent(new Event("input", { bubbles: true }));
              await wait(650);
            }
            const results = [...settings.modalEl.querySelectorAll(".setting-search-result-item")];
            ok("Live", "Additional local fonts appears in native settings search", results.some((result) => result.textContent.includes("Additional local fonts")));
            if (search) {
              search.value = "";
              search.dispatchEvent(new Event("input", { bubbles: true }));
            }
          } finally {
            settings.close();
          }
        }

        tab.display();
        const destructiveBtn = [...tab.containerEl.querySelectorAll("button")].find(
          (b) => b.textContent === "Restore factory presets"
        );
        ok(
          "Live",
          "Legacy settings tab renders a destructive Restore button",
          Boolean(
            destructiveBtn &&
              (destructiveBtn.classList.contains("mod-destructive") || destructiveBtn.classList.contains("mod-warning"))
          ),
          destructiveBtn?.className ?? "button not found"
        );
        tab.containerEl.empty();
      } else {
        flag("Live", "Could not locate registered CustomVisualsSettingTab instance");
      }
    } finally {
      await restoreScheme();
    }
    return out;
  });

  for (const item of report) {
    record(item.status, item.cat, item.name, item.detail);
  }
}

async function runLifecycleTests() {
  const report = await obsidianEval(async () => {
    const out = [];
    const ok = (name, cond, detail = "") => out.push({ status: cond ? "PASS" : "FAIL", cat: "Lifecycle", name, detail });
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const id = "custom-visuals";
    const type = "custom-visuals-panel";
    const p = app.plugins.plugins[id];
    const mainDoc = app.workspace.containerEl.ownerDocument;
    let popoutDoc;
    try {
      p.settings.foldDuration = 0;
      p.settings.useOverrides = true;
      await p.controller.saveSettings();
      await p.controller.activateSidePanel();
      await wait(80);
      let leaf = app.workspace.getLeavesOfType(type)[0];
      let view = leaf.view;
      let panel = view.contentEl;
      for (const details of panel.querySelectorAll("details")) details.open = true;
      await wait(80);
      panel.scrollTop = Math.min(180, panel.scrollHeight - panel.clientHeight);
      const beforeScroll = panel.scrollTop;
      view.render();
      ok("Rerender preserves sidebar scroll position", Math.abs(panel.scrollTop - beforeScroll) <= 1, `${beforeScroll} -> ${panel.scrollTop}`);

      const trigger = panel.querySelector(".cv-panel-preset-picker .cv-ui-select");
      trigger?.click();
      await wait(80);
      ok("Preset select opens a portal popup", Boolean(mainDoc.querySelector(".cv-ui-select-popup")));
      view.render();
      await wait(40);
      ok("Rerender removes an open select portal", !mainDoc.querySelector(".cv-ui-select-popup"));

      const reset = panel.querySelector('[aria-label="Reset Colors section"]');
      reset?.focus({ preventScroll: true });
      reset?.click();
      await wait(100);
      ok("Section reset restores focus after rerender", mainDoc.activeElement?.getAttribute("aria-label") === "Reset Colors section");

      const edit = panel.querySelector('[role="switch"][aria-label="Edit preset"]');
      edit?.focus({ preventScroll: true });
      edit?.click();
      await wait(100);
      ok("Edit toggle restores focus after replacing controls", mainDoc.activeElement?.getAttribute("aria-label") === "Edit preset");

      const previousView = view;
      leaf.detach();
      await wait(60);
      ok("Closing sidebar disposes its root and observers", previousView.controlsRoot === null && previousView.stopSectionReveal === null && previousView.stopStickySync === null);
      await p.controller.activateSidePanel();
      await wait(60);
      leaf = app.workspace.getLeavesOfType(type)[0];
      view = leaf.view;
      panel = view.contentEl;
      ok("Reopening sidebar creates working controls", view !== previousView && Boolean(view.controlsRoot) && Boolean(panel.querySelector(".cv-panel-preset-picker")));

      const popout = app.workspace.openPopoutLeaf({ size: { width: 500, height: 600 } });
      await popout.openFile(app.vault.getAbstractFileByPath("Custom Visuals QA.md"));
      await wait(240);
      popoutDoc = popout.view.containerEl.ownerDocument;
      p.controller.applySettings();
      ok("Popout receives palette classes and fold duration", popoutDoc !== mainDoc && popoutDoc.body.classList.contains(p.controller.basePreset(p.settings.darkPalette)) && popoutDoc.body.style.getPropertyValue("--cv-fold-duration") === "0ms");

      // Leave a popout fold observer pending so unload exercises its timer cleanup.
      p.settings.foldDuration = 180;
      const foldContent = popoutDoc.body.createDiv({ cls: "cm-content" });
      try {
        const indicator = foldContent.createDiv({ cls: "collapse-indicator is-collapsed" });
        p.unfold.pointerDown({ target: indicator });
        ok("Popout fold arms an observer before unload", Boolean(p.unfold.activeUnfoldObserver) && Boolean(p.unfold.activeUnfoldTimer));
      } finally {
        foldContent.remove();
      }

      await app.plugins.unloadPlugin(id);
      const clean = (doc) => ![...doc.body.classList].some((cls) => cls.startsWith("cv-"))
        && ![...doc.body.style].some((name) => name.startsWith("--override-") || name === "--cv-fold-duration")
        && !doc.querySelector(".cv-heading-code, .cv-quote-content, .cv-quote-text");
      ok("Unload clears main and popout document styling", clean(mainDoc) && clean(popoutDoc));
      ok("Unload disposes sidebar root and fold observer", view.controlsRoot === null && p.unfold.activeUnfoldObserver === null && p.unfold.activeUnfoldTimer === null);
      await app.plugins.loadPlugin(id);
      await wait(120);
      ok("Reload reapplies styles to the existing popout", popoutDoc.body.style.getPropertyValue("--cv-fold-duration") === "0ms");
    } finally {
      if (popoutDoc && popoutDoc !== mainDoc) popoutDoc.defaultView?.close();
      if (!app.plugins.plugins[id]) await app.plugins.loadPlugin(id);
      await app.plugins.plugins[id].controller.activateSidePanel();
    }
    return out;
  });
  for (const item of report) record(item.status, item.cat, item.name, item.detail);
}

async function runUpgradeMigrationTests() {
  // Scenario A: Realistic 1.0.2 data.json reloaded under current plugin version + re-saved
  const v102Data = {
    darkPalette: "cv-custom-user-dark",
    lightPalette: "cv-light-editorial::edited",
    useOverrides: true,
    foldDuration: 240,
    customFonts: ["Atkinson Hyperlegible", "Iosevka"],
    savedPresets: {
      "cv-custom-user-dark": {
        name: "My Midnight Ink",
        mode: "dark",
        base: "cv-dark-dracula",
        values: {
          overrideStrong: { light: "#1E293B", dark: "#FF5555" },
          overrideFontSize: 17,
          tableStriped: true,
        },
      },
      "cv-custom-user-light": {
        name: "My Paper Light",
        mode: "light",
        base: "cv-light-nordic",
        values: {
          overrideIndent: 0,
          overrideLineWidth: 820,
        },
      },
      "cv-dark-nordic": {
        name: "Nordic Night",
        mode: "dark",
        base: "cv-dark-nordic",
        values: {
          overrideLink: { light: "#0284C7", dark: "#88C0D0" },
        },
      },
    },
    deletedPresets: ["cv-dark-cyber"],
    presetDrafts: {
      "cv-light-editorial": {
        overrideIndent: 0,
        overrideStrong: { light: "#223344", dark: "#FFB86C" },
      },
    },
    presetEditors: {
      "cv-light-editorial": {
        visible: true,
        sections: { colors: true, fonts: true, layout: false, tables: false },
      },
    },
    presetSelectionVersion: 2,
  };

  writeFileSync(VAULT_DATA_JSON, JSON.stringify(v102Data, null, 2));
  await obsidianCmd(["plugin:reload", "id=custom-visuals"]);

  const reportA = await obsidianEval(async () => {
    const out = [];
    const ok = (cat, name, cond, detail = "") => out.push({ status: cond ? "PASS" : "FAIL", cat, name, detail });
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const p = app.plugins.plugins["custom-visuals"];
    ok("Upgrade", "Plugin reloaded with 1.0.2 data.json", Boolean(p));
    if (!p) return out;

    // Clear preset dialogs left by an interrupted prior QA run.
    for (const cancel of activeDocument.querySelectorAll('.cv-preset-modal .cv-modal-footer button[type="button"]')) cancel.click();
    await wait(40);
    const initialDark = activeDocument.body.classList.contains("theme-dark");
    try {
      p.controller.ensureThemeBaseline();
      const sp = p.settings.savedPresets;
      ok(
        "Upgrade",
        "1.0.2 savedPresets survive reload (3 presets)",
        sp["cv-custom-user-dark"]?.name === "My Midnight Ink" &&
          sp["cv-custom-user-dark"]?.base === "cv-dark-dracula" &&
          sp["cv-custom-user-light"]?.name === "My Paper Light" &&
          sp["cv-custom-user-light"]?.values?.overrideLineWidth === 820 &&
          sp["cv-dark-nordic"]?.values?.overrideLink?.dark === "#88C0D0",
        Object.keys(sp).join(", ")
      );
      ok(
        "Upgrade",
        "1.0.2 palettes, foldDuration, deletedPresets, customFonts, and drafts survive reload",
        p.settings.darkPalette === "cv-custom-user-dark" &&
          p.settings.lightPalette === "cv-light-editorial::edited" &&
          p.settings.foldDuration === 240 &&
          p.settings.deletedPresets.includes("cv-dark-cyber") &&
          JSON.stringify(p.settings.customFonts) === JSON.stringify(["Atkinson Hyperlegible", "Iosevka"]) &&
          p.settings.presetDrafts["cv-light-editorial"]?.overrideIndent === 0 &&
          p.settings.presetDrafts["cv-light-editorial"]?.overrideStrong?.light === "#223344"
      );

      const darkOpts = p.controller.presetOptions("dark");
      const lightOpts = p.controller.presetOptions("light");
      ok(
        "Upgrade",
        "presetOptions keeps user custom presets and respects deletedPresets",
        darkOpts["cv-custom-user-dark"] === "My Midnight Ink" &&
          !("cv-dark-cyber" in darkOpts) &&
          lightOpts["cv-custom-user-light"] === "My Paper Light" &&
          Boolean(lightOpts["cv-light-editorial::edited"])
      );

      if (!activeDocument.body.classList.contains("theme-dark")) {
        p.controller.setColorScheme("dark");
        await wait(120);
      } else {
        p.controller.applySettings();
      }
      ok(
        "Upgrade",
        "Dark custom preset applies saved values & inherits 1.1.0 overrideLinkUnresolved cleanly",
        p.settings.overrideStrong?.dark === "#FF5555" &&
          p.settings.overrideFontSize === 17 &&
          p.settings.tableStriped === true &&
          p.settings.overrideLinkUnresolved?.dark?.toLowerCase() === "#bd93f9",
        JSON.stringify({
          strong: p.settings.overrideStrong?.dark,
          fontSize: p.settings.overrideFontSize,
          striped: p.settings.tableStriped,
          unresolved: p.settings.overrideLinkUnresolved?.dark,
        })
      );

      await p.controller.saveSettings(false);
      ok(
        "Upgrade",
        "Post-upgrade saveSettings preserves all presets, drafts, fonts, and deletedPresets",
        Object.keys(p.settings.savedPresets).length === 3 &&
          Boolean(p.settings.presetDrafts["cv-light-editorial"]) &&
          p.settings.deletedPresets.includes("cv-dark-cyber") &&
          p.settings.customFonts.length === 2
      );
    } finally {
      if (activeDocument.body.classList.contains("theme-dark") !== initialDark) {
        p.controller.setColorScheme(initialDark ? "dark" : "light");
        await wait(120);
      }
    }
    return out;
  });

  for (const item of reportA) {
    record(item.status, item.cat, item.name, item.detail);
  }

  const savedDisk = JSON.parse(readFileSync(VAULT_DATA_JSON, "utf8"));
  check(
    "Upgrade",
    "Persisted data.json on disk retains all 3 presets, draft, deletedPresets, and fonts",
    Boolean(
      savedDisk.savedPresets?.["cv-custom-user-dark"] &&
        savedDisk.savedPresets?.["cv-custom-user-light"] &&
        savedDisk.savedPresets?.["cv-dark-nordic"] &&
        savedDisk.presetDrafts?.["cv-light-editorial"] &&
        Array.isArray(savedDisk.deletedPresets) &&
        savedDisk.deletedPresets.includes("cv-dark-cyber") &&
        Array.isArray(savedDisk.customFonts) &&
        savedDisk.customFonts.includes("Atkinson Hyperlegible")
    )
  );

  // Scenario B: Pre-v2 legacy data.json migration
  const legacyV1Data = {
    darkPalette: "cv-custom-user-v1",
    lightPalette: "cv-light-nordic",
    useOverrides: false,
    overrideFoldDuration: 310,
    customFonts: ["Georgia Pro"],
    savedPresets: {
      "cv-custom-user-v1": {
        name: "Legacy Custom",
        mode: "dark",
        base: "cv-dark-dracula",
        values: {
          tableAlignStyle: true,
          tableCellHalign: "cv-td-halign-center",
          overrideCode: { light: "#0369A1", dark: "#00FFAA" },
        },
      },
    },
  };

  writeFileSync(VAULT_DATA_JSON, JSON.stringify(legacyV1Data, null, 2));
  await obsidianCmd(["plugin:reload", "id=custom-visuals"]);

  const reportB = await obsidianEval(async () => {
    const out = [];
    const ok = (cat, name, cond, detail = "") => out.push({ status: cond ? "PASS" : "FAIL", cat, name, detail });
    const p = app.plugins.plugins["custom-visuals"];
    ok("Upgrade", "Plugin reloaded with pre-v2 legacy data.json", Boolean(p));
    if (!p) return out;
    const migrated = p.settings.savedPresets["cv-custom-user-v1"];
    ok(
      "Upgrade",
      "Pre-v2 legacy data.json migrates without losing custom preset",
      p.settings.presetSelectionVersion === 2 &&
        p.settings.foldDuration === 310 &&
        JSON.stringify(p.settings.customFonts) === JSON.stringify(["Georgia Pro"]) &&
        migrated?.name === "Legacy Custom" &&
        migrated?.values?.overrideCode?.dark === "#00FFAA" &&
        migrated?.values?.tableCellHalign === "cv-td-halign-center" &&
        migrated?.values?.tableCellValign === "cv-td-valign-top" &&
        migrated?.values?.tableAlignStyle === undefined,
      JSON.stringify({
        ver: p.settings.presetSelectionVersion,
        fold: p.settings.foldDuration,
        migratedValues: migrated?.values,
      })
    );
    return out;
  });

  for (const item of reportB) {
    record(item.status, item.cat, item.name, item.detail);
  }
}

async function main() {
  try {
    const args = process.argv.slice(2);
    if (args.some((arg) => arg !== "--static")) throw new Error("Usage: node qa/test-vault-qa.mjs [--static]");
    runStaticChecks(record);
    if (args.includes("--static") || results.some((result) => result.status === "FAIL")) return;

    const timeoutMs = Number(process.env.CV_QA_TIMEOUT_MS ?? 30_000);
    client = createObsidianClient({ vault: VAULT, timeoutMs });
    const interactionState = {};
    await runLiveSession({
      dataFile: VAULT_DATA_JSON,
      preflight: async (signal) => {
        for (const file of ["main.js", "manifest.json", "styles.css"]) {
          if (!existsSync(path.join(VAULT_PLUGIN_DIR, file))) throw new Error(`Test-vault plugin is missing ${file}.`);
        }
        await client.preflight(signal);
        await client.cdp("Browser.getVersion", {}, { signal });
        interactionState.initialDark = await client.evaluate(() => app.workspace.containerEl.ownerDocument.body.classList.contains("theme-dark"), { signal });
        const environment = await client.evaluate(() => ({
          electron: process.versions.electron,
          platform: process.platform,
        }), { signal });
        environment.obsidian = (await client.command(["version"], { signal })).trim();
        check("Preflight", "Live environment recorded", Boolean(environment.obsidian), JSON.stringify(environment));
        check("Preflight", "Obsidian eval targets the test vault with Custom Visuals installed", true);
      },
      runTests: async (signal) => {
        liveSignal = signal;
        try {
          await runLiveTests();
          await runInteractionTests({ client, signal, record, state: interactionState });
          await runLifecycleTests();
          await runUpgradeMigrationTests();
        } finally {
          liveSignal = undefined;
        }
      },
      // Cleanup must not inherit the cancelled test signal.
      cleanup: () => cleanupInteractionFixtures(client, interactionState),
      reload: () => client.command(["plugin:reload", "id=custom-visuals"]),
      onCleanupError: (error) => record("FAIL", "Cleanup", "Failed to clean up QA session", error.message),
    });
  } catch (error) {
    record("FAIL", "Runner", "QA could not complete", error.message);
    if (error instanceof QaInterruptedError) process.exitCode = error.exitCode;
  } finally {
    const passed = results.filter((r) => r.status === "PASS").length;
    const warned = results.filter((r) => r.status === "WARN").length;
    const failed = results.filter((r) => r.status === "FAIL").length;
    console.log(`\nQA Summary: ${passed} passed, ${warned} warnings, ${failed} failed`);
    if (failed > 0 && !process.exitCode) process.exitCode = 1;
  }
}

main();
