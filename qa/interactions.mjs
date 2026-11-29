export async function cleanupInteractionFixtures(client, { initialDark } = {}) {
  // No cancelled signal: close UI and restore mode even after interruption.
  await client.evaluate(async (dark) => {
    const errors = [];
    const docs = new Set([app.workspace.containerEl.ownerDocument,
      app.setting?.activeTab?.containerEl?.ownerDocument, app.setting?.modalEl?.ownerDocument]);
    for (const doc of docs) {
      try { doc?.querySelector("#cv-qa-file-transfer")?.dispatchEvent(new Event("dispose")); }
      catch (error) { errors.push(error.message); }
    }
    try { await app.setting?.close?.(); }
    catch (error) { errors.push(error.message); }
    const controller = app.plugins?.plugins?.["custom-visuals"]?.controller;
    try {
      if (typeof dark === "boolean") {
        if (controller) controller.setColorScheme(dark ? "dark" : "light");
        else if (typeof app.changeTheme === "function") app.changeTheme(dark ? "obsidian" : "moonstone");
        else if (app.workspace.containerEl.ownerDocument.body.classList.contains("theme-dark") !== dark) {
          app.commands.executeCommandById("theme:toggle-light-dark");
        }
      }
    }
    catch (error) { errors.push(error.message); }
    // Blur/change handlers may enqueue saves when Settings closes.
    await controller?.store?.pendingSave;
    if (errors.length) throw new Error(`Interaction cleanup failed: ${errors.join("; ")}`);
    return true;
  }, { args: [initialDark ?? null] });
}

export async function withInteractionCleanup(operation, cleanup, onCleanupError = () => {}) {
  let failure;
  try { return await operation(); }
  catch (error) { failure = error; throw error; }
  finally {
    try { await cleanup(); }
    catch (error) {
      if (!failure) throw error;
      try { onCleanupError(error); }
      catch (reported) { failure.message += `; cleanup reporting failed: ${reported.message}`; }
    }
  }
}

/** Real Obsidian UI input through its DevTools protocol, inside the QA backup session. */
export async function runInteractionTests({ client, signal, record, state = {} }) {
  const evaluate = async (fn, ...args) => {
    try { return await client.evaluate(fn, { args, signal }); }
    catch (error) { throw new Error(`${error.message}; interaction: ${fn.toString().slice(0, 180)}`, { cause: error }); }
  };
  let settingsDocument = false;
  let inputTarget;
  const cdp = (method, params) => client.cdp(method, params, { signal, targetId: inputTarget });
  const reportCleanup = (error) => record("FAIL", "Cleanup", "Interaction cleanup failed", error.message);
  const check = (name, condition, detail = "") => {
    record(condition ? "PASS" : "FAIL", "Interactions", name, detail);
    if (!condition) throw new Error(`Interaction check failed: ${name}${detail ? ` (${detail})` : ""}`);
  };
  const waitFor = async (fn, ...args) => {
    const deadline = Date.now() + 5_000;
    while (!await evaluate(fn, ...args)) {
      signal?.throwIfAborted();
      if (Date.now() >= deadline) throw new Error(`UI did not settle: ${fn.toString().slice(0, 160)}`);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };
  const key = async (key, code, virtualKey, modifiers = 0) => {
    const params = { key, code, windowsVirtualKeyCode: virtualKey, modifiers };
    await cdp("Input.dispatchKeyEvent", { ...params, type: "keyDown", text: key === "Enter" ? "\r" : key === " " ? " " : undefined });
    await cdp("Input.dispatchKeyEvent", { ...params, type: "keyUp" });
  };
  const click = async (selector, text) => {
    const point = await evaluate((selector, text, settingsDocument) => {
      const doc = settingsDocument ? app.setting.activeTab.containerEl.ownerDocument : app.workspace.containerEl.ownerDocument;
      const element = [...doc.querySelectorAll(selector)].find((el) => el.getClientRects().length > 0
        && getComputedStyle(el).visibility !== "hidden" && (!text || el.textContent.trim() === text));
      if (!element) throw new Error(`Missing UI target: ${selector} ${text ?? ""}`);
      element.scrollIntoView({ block: "center" });
      const rect = element.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    }, selector, text, settingsDocument);
    await cdp("Input.dispatchMouseEvent", { ...point, type: "mouseMoved" });
    await cdp("Input.dispatchMouseEvent", { ...point, type: "mousePressed", button: "left", clickCount: 1 });
    await cdp("Input.dispatchMouseEvent", { ...point, type: "mouseReleased", button: "left", clickCount: 1 });
  };
  const type = (text) => cdp("Input.insertText", { text });
  const name = `QA UI ${Date.now()}`;
  const pState = () => {
    const p = app.plugins.plugins["custom-visuals"];
    const doc = app.workspace.containerEl.ownerDocument;
    return { selected: p.settings.lightPalette, size: p.settings.overrideFontSize,
      saved: p.settings.savedPresets, active: doc.activeElement?.getAttribute("aria-label"),
      modal: Boolean(doc.querySelector(".cv-preset-name-form")) };
  };

  if (typeof state.initialDark !== "boolean") {
    state.initialDark = await evaluate(() => app.workspace.containerEl.ownerDocument.body.classList.contains("theme-dark"));
  }
  return withInteractionCleanup(async () => {
    await evaluate(async () => {
      const p = app.plugins.plugins["custom-visuals"];
      p.controller.setColorScheme("light");
      await p.controller.selectPreset("light", "cv-light-editorial");
      p.settings.useOverrides = true;
      p.settings.foldDuration = 0;
      await p.controller.saveSettings();
      await p.controller.activateSidePanel();
      return true;
    });
    await waitFor(() => Boolean(document.querySelector('.cv-panel [aria-label="New preset"]')));
    await click('.cv-panel [aria-label="New preset"]');
    await waitFor(() => Boolean(document.querySelector(".cv-modal-input")));
    check("New-preset dialog initially focuses its name input", await evaluate(() => document.activeElement?.matches(".cv-modal-input")));
    await key("Tab", "Tab", 9);
    check("Tab moves from name to base preset", await evaluate(() => document.activeElement?.matches(".cv-modal-select")));
    await key("Tab", "Tab", 9);
    check("Tab reaches Cancel inside the dialog", await evaluate(() => document.activeElement?.textContent === "Cancel"));
    let focusContained = true;
    for (let step = 0; step < 5; step++) {
      await key("Tab", "Tab", 9);
      focusContained &&= await evaluate(() => document.querySelector(".cv-preset-modal")?.contains(document.activeElement) === true);
    }
    check("Tab cycles inside the open preset dialog", focusContained);
    await key("Escape", "Escape", 27);
    await waitFor(() => !document.querySelector(".cv-preset-name-form"));
    check("Escape closes the dialog and restores its trigger", (await evaluate(pState)).active === "New preset");

    await click('.cv-panel [aria-label="New preset"]');
    await waitFor(() => document.activeElement?.matches(".cv-modal-input") === true);
    await type(name);
    check("Native text input reaches the preset-name field", await evaluate((name) => document.querySelector(".cv-modal-input")?.value === name, name));
    await key("Enter", "Enter", 13);
    await waitFor((name) => Object.values(app.plugins.plugins["custom-visuals"].settings.savedPresets).some((p) => p.name === name), name);
    let state = await evaluate(pState);
    const id = Object.keys(state.saved).find((id) => state.saved[id].name === name);
    check("Submitting the name dialog creates and selects a preset", state.selected === id);

    // Open Typography through its disclosure, then use the real slider keyboard handler.
    await click('.cv-panel summary', "Typography");
    await waitFor(() => Boolean(document.querySelector('.cv-panel [aria-label="Body Font Size"]')));
    await click('.cv-panel [aria-label="Body Font Size"]');
    const before = (await evaluate(pState)).size;
    await key("ArrowRight", "ArrowRight", 39);
    await waitFor((size) => app.plugins.plugins["custom-visuals"].settings.overrideFontSize !== size, before);
    state = await evaluate(pState);
    const editedSize = state.size;
    check("Slider keyboard input updates settings and the applied font size", editedSize > before && await evaluate((size) => {
      const doc = app.workspace.containerEl.ownerDocument;
      const zoom = parseFloat(getComputedStyle(doc.body).getPropertyValue("--zoom-factor")) || 1;
      const leaf = app.workspace.getLeavesOfType("markdown")[0];
      const selector = leaf?.view?.getMode?.() === "preview" ? ".markdown-preview-view" : ".markdown-source-view";
      const view = leaf?.view?.contentEl?.querySelector(selector);
      return Boolean(view) && Math.abs(parseFloat(getComputedStyle(view).fontSize) - size * zoom) < 0.1;
    }, editedSize), `slider=${before}->${editedSize}`);
    await click('.cv-panel [aria-label="Save preset"]');
    await click('.cv-preset-overwrite button');
    await waitFor(() => !document.querySelector(".cv-preset-name-form"));
    check("Update button overwrites the selected custom preset", (await evaluate(pState)).saved[id]?.values.overrideFontSize === editedSize);
    await client.command(["plugin:reload", "id=custom-visuals"], { signal });
    await waitFor((id, size) => {
      const p = app.plugins.plugins["custom-visuals"];
      return p?.settings.lightPalette === id && p.settings.overrideFontSize === size;
    }, id, editedSize);
    check("UI changes survive a plugin reload", true);

    // Intercept only OS file transfer. The real settings buttons, Blob, File,
    // import handler, validation, persistence, and native settings rendering run.
    await evaluate(() => {
      app.setting.open();
      // Obsidian may retain a removed tab instance as active across plugin reload.
      app.setting.openTabById("appearance");
      app.setting.openTabById("custom-visuals");
      const doc = app.setting.activeTab.containerEl.ownerDocument;
      const fixture = doc.body.createDiv({ attr: { id: "cv-qa-file-transfer", hidden: "" } });
      const payload = fixture.createEl("textarea");
      const createURL = URL.createObjectURL;
      const windows = new Set([window, doc.defaultView]);
      const originals = [...windows].map((win) => ({ win, anchorClick: win.HTMLAnchorElement.prototype.click, inputClick: win.HTMLInputElement.prototype.click }));
      URL.createObjectURL = function (blob) {
        if (blob.type === "application/json") void blob.text().then((text) => { payload.value = text; });
        return createURL.call(this, blob);
      };
      for (const { win, anchorClick, inputClick } of originals) {
        win.HTMLAnchorElement.prototype.click = function () {
          if (this.download === "custom-visuals-presets.json") {
            fixture.dataset.filename = this.download;
            return;
          }
          return anchorClick.call(this);
        };
        win.HTMLInputElement.prototype.click = function () {
          if (this.type === "file" && this.accept === ".json,application/json") {
            const transfer = new win.DataTransfer();
            transfer.items.add(new win.File([payload.value], "presets.json", { type: "application/json" }));
            this.files = transfer.files;
            this.dispatchEvent(new Event("change", { bubbles: true }));
            return;
          }
          return inputClick.call(this);
        };
      }
      fixture.addEventListener("dispose", () => {
        URL.createObjectURL = createURL;
        for (const { win, anchorClick, inputClick } of originals) {
          if (win.closed) continue;
          win.HTMLAnchorElement.prototype.click = anchorClick;
          win.HTMLInputElement.prototype.click = inputClick;
        }
        fixture.remove();
      }, { once: true });
      return true;
    });
    await withInteractionCleanup(async () => {
      settingsDocument = true;
      if (await evaluate(() => app.setting.activeTab.containerEl.ownerDocument !== app.workspace.containerEl.ownerDocument)) {
        const mainTarget = await client.cdp("Target.getTargetInfo", {}, { signal });
        const { targetInfos } = await client.cdp("Target.getTargets", {}, { signal });
        const target = targetInfos.find((target) => target.openerId === mainTarget.targetInfo.targetId && target.title.startsWith("Settings - "));
        if (!target) throw new Error("Could not locate the test vault's Settings renderer");
        inputTarget = target.targetId;
      }
      await waitFor(() => Boolean(app.setting.activeTab.containerEl.querySelector('input[placeholder="Atkinson Hyperlegible, Berkeley Mono"]')));
      await click(".setting-item button", "Export");
      await waitFor(() => Boolean(app.setting.activeTab.containerEl.ownerDocument.querySelector("#cv-qa-file-transfer textarea")?.value));
      check("Settings Export produces the download name and current preset JSON", await evaluate((name, size) => {
        const fixture = app.setting.activeTab.containerEl.ownerDocument.querySelector("#cv-qa-file-transfer");
        const data = JSON.parse(fixture.querySelector("textarea").value);
        return fixture.dataset.filename === "custom-visuals-presets.json"
          && data.presets.some((preset) => preset.name === name && preset.values.overrideFontSize === size);
      }, name, editedSize));
      const count = Object.keys((await evaluate(pState)).saved).length;
      await click(".setting-item button", "Import");
      await waitFor((count) => Object.keys(app.plugins.plugins["custom-visuals"].settings.savedPresets).length > count, count);
      check("Settings Import reads the file and resolves the existing name collision", Object.values((await evaluate(pState)).saved)
        .some((preset) => preset.name === `${name} (2)` && preset.values.overrideFontSize === editedSize));

      // Keep the native Settings controls mounted across settings replacement.
      await evaluate(async () => { await app.plugins.plugins["custom-visuals"].controller.resetAllSettings(); return true; });
      await click('input[placeholder="Atkinson Hyperlegible, Berkeley Mono"]');
      await key("a", "KeyA", 65, process.platform === "darwin" ? 4 : 2);
      await type("QA Current Settings Font");
      await key("Tab", "Tab", 9);
      await waitFor(() => app.plugins.plugins["custom-visuals"].settings.customFonts.includes("QA Current Settings Font"));
      check("Settings input writes the current settings after reset while Settings stays open", true);
    }, async () => {
      settingsDocument = false;
      inputTarget = undefined;
      if (!signal?.aborted) {
        await cleanupInteractionFixtures(client);
      }
    }, reportCleanup);

    // Reset while a dropdown is open; the native click must dismiss its portal safely.
    await click('.cv-panel [aria-label="Preset"]');
    await waitFor(() => Boolean(document.querySelector(".cv-ui-select-popup")));
    await key("Home", "Home", 36);
    await key("Enter", "Enter", 13);
    await waitFor(() => app.plugins.plugins["custom-visuals"].settings.lightPalette === "cv-light-none");
    check("Keyboard preset selection changes settings through the dropdown", true);

    await click('.cv-panel [aria-label="Preset"]');
    await waitFor(() => Boolean(document.querySelector(".cv-ui-select-popup")));
    await click('.cv-panel [aria-label="Reset all settings to defaults"]');
    await click('.cv-panel-reset-actions button', "Reset all");
    await waitFor(() => app.plugins.plugins["custom-visuals"].settings.lightPalette === "cv-light-nordic");
    check("Reset with an open select preserves custom presets and removes its popup",
      Boolean((await evaluate(pState)).saved[id]) && await evaluate(() => !document.querySelector(".cv-ui-select-popup")));

    // Select our saved preset with a pointer, then exercise delete cancellation and confirmation.
    await click('.cv-panel [aria-label="Preset"]');
    await click('.cv-ui-select-item', name);
    await waitFor((id) => app.plugins.plugins["custom-visuals"].settings.lightPalette === id, id);
    await click('.cv-panel button[aria-label^="Delete "]');
    await click('.modal button', "Cancel");
    check("Cancelling deletion preserves the selected preset", Boolean((await evaluate(pState)).saved[id]));
    await click('.cv-panel button[aria-label^="Delete "]');
    await click('.modal button', "Delete preset");
    await waitFor((id) => !app.plugins.plugins["custom-visuals"].settings.savedPresets[id], id);
    check("Confirming deletion removes the preset", true);
  }, async () => {
    if (!signal?.aborted) await cleanupInteractionFixtures(client, state);
  }, reportCleanup);
}
