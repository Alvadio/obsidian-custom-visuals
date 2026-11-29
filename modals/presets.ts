import { App, Modal, Notice, setIcon } from "obsidian";
import type { CustomVisualsController } from "../controller";
import type { ColorMode } from "../types";
import { obsidianPreset, originalPreset } from "../presets/identifiers";

export class PresetNameModal extends Modal {
  constructor(private plugin: CustomVisualsController, private mode: ColorMode, private source?: string) {
    super(plugin.app);
  }

  onOpen() {
    this.modalEl.addClass("cv-preset-modal");
    const creating = this.source === undefined;
    const canOverwrite = !creating && this.source !== undefined && this.plugin.canOverwritePreset(this.mode, this.source);
    const targetName = canOverwrite && this.source
      ? (this.plugin.presetOptions(this.mode)[originalPreset(this.source)] ?? "preset")
      : "";
    this.setTitle(creating ? "New preset" : canOverwrite ? "Save preset" : "Save as preset");
    let updateButton: HTMLButtonElement | undefined;
    if (canOverwrite && this.source) {
      const source = this.source;
      const section = this.contentEl.createDiv({ cls: "cv-modal-card cv-preset-overwrite" });
      const copy = section.createDiv({ cls: "cv-modal-card-copy" });
      const head = copy.createDiv({ cls: "cv-modal-card-head" });
      const icon = head.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } });
      setIcon(icon, "save");
      head.createSpan({ cls: "cv-panel-preset-dot cv-panel-preset-option-dot", attr: { "aria-hidden": "true" } });
      head.createSpan({ cls: "cv-modal-card-title", text: targetName });
      copy.createEl("p", { cls: "cv-modal-card-desc", text: "Overwrite with current tweaks" });
      updateButton = section.createEl("button", {
        text: "Update",
        cls: "mod-cta cv-modal-btn",
        attr: { type: "button", "aria-label": `Update “${targetName}”` },
      });
      updateButton.addEventListener("click", () => {
        if (updateButton) updateButton.disabled = true;
        void (async () => {
          try {
            if (await this.plugin.updatePreset(this.mode, source)) {
              new Notice(`Updated “${targetName}”.`);
              this.close();
            } else {
              new Notice("The selected preset is no longer available.");
            }
          } finally {
            if (updateButton) updateButton.disabled = false;
          }
        })();
      });
    }
    const form = this.contentEl.createEl("form", { cls: "cv-preset-name-form", attr: { novalidate: "" } });
    const card = form.createDiv({ cls: "cv-modal-card cv-preset-new-card" });
    const inputId = `cv-preset-name-${crypto.randomUUID()}`;
    const errorId = `${inputId}-error`;
    if (canOverwrite) {
      const head = card.createEl("label", { cls: "cv-modal-card-head", attr: { for: inputId } });
      const plusIcon = head.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } });
      setIcon(plusIcon, "plus");
      head.createSpan({ cls: "cv-modal-card-title", text: "Save as new preset" });
    }
    const field = card.createDiv({ cls: "cv-modal-field" });
    if (!canOverwrite) {
      field.createEl("label", {
        cls: "cv-modal-field-label",
        text: "Preset name",
        attr: { for: inputId },
      });
    }
    const inputParent = canOverwrite ? field.createDiv({ cls: "cv-modal-input-row" }) : field;
    const input = inputParent.createEl("input", {
      type: "text",
      cls: "cv-modal-input",
      attr: {
        id: inputId,
        required: "",
        maxlength: "80",
        placeholder: canOverwrite ? `${targetName} Copy` : "e.g. Warm Serif",
        "aria-invalid": "false",
      },
    });
    let saveButton: HTMLButtonElement | undefined;
    if (canOverwrite) {
      saveButton = inputParent.createEl("button", {
        text: "Save as new",
        cls: "cv-modal-btn",
        attr: { type: "submit" },
      });
    }
    const errorEl = field.createDiv({ cls: "cv-modal-error", attr: { id: errorId, hidden: "" } });
    const setError = (message: string) => {
      input.setCustomValidity(message);
      if (message) {
        errorEl.textContent = message;
        errorEl.hidden = false;
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-describedby", errorId);
      } else {
        errorEl.textContent = "";
        errorEl.hidden = true;
        input.setAttribute("aria-invalid", "false");
        input.removeAttribute("aria-describedby");
      }
    };
    input.addEventListener("input", () => setError(""));
    let base: HTMLSelectElement | undefined;
    if (creating) {
      const baseField = card.createDiv({ cls: "cv-modal-field" });
      const baseId = `cv-preset-base-${crypto.randomUUID()}`;
      baseField.createEl("label", { cls: "cv-modal-field-label", text: "Base preset", attr: { for: baseId } });
      base = baseField.createEl("select", { cls: "dropdown cv-modal-select", attr: { id: baseId } });
      base.createEl("option", { value: obsidianPreset(this.mode), text: "Obsidian Default" });
      for (const [id, name] of Object.entries(this.plugin.presetOptions(this.mode))) {
        if (id !== obsidianPreset(this.mode)) base.createEl("option", { value: id, text: name });
      }
    }
    const footer = form.createDiv({ cls: "cv-modal-footer" });
    footer.createEl("button", { text: "Cancel", cls: "cv-modal-btn", attr: { type: "button" } }).onclick = () => this.close();
    if (!canOverwrite) {
      saveButton = footer.createEl("button", {
        text: creating ? "Create preset" : "Save preset",
        cls: "mod-cta cv-modal-btn",
        attr: { type: "submit" },
      });
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = input.value.trim();
      const names = Object.values(this.plugin.presetOptions(this.mode));
      if (!name || names.some((existing) => existing.toLowerCase() === name.toLowerCase())) {
        setError(name ? "A preset with that name already exists." : "Enter a preset name.");
        input.focus();
        return;
      }
      if (saveButton) saveButton.disabled = true;
      void (async () => {
        try {
          const source = this.source ?? (base?.value || obsidianPreset(this.mode));
          if (await this.plugin.savePreset(name, this.mode, source, creating)) {
            this.close();
          } else {
            setError("The base preset is no longer available.");
            input.focus();
          }
        } finally {
          if (saveButton) saveButton.disabled = false;
        }
      })();
    });
    if (updateButton) updateButton.focus();
    else input.focus();
  }
}

export class PresetConfirmModal extends Modal {
  constructor(app: App, private heading: string, private message: string, private action: string, private confirm: () => Promise<void>) {
    super(app);
  }

  onOpen() {
    this.setTitle(this.heading);
    this.contentEl.createEl("p", { text: this.message });
    const actions = this.contentEl.createDiv({ cls: "cv-panel-reset-actions" });
    const cancel = actions.createEl("button", { text: "Cancel", attr: { type: "button" } });
    cancel.onclick = () => this.close();
    const button = actions.createEl("button", { text: this.action, cls: "mod-warning", attr: { type: "button" } });
    button.onclick = async () => {
      button.disabled = true;
      try {
        await this.confirm();
        this.close();
      } finally {
        button.disabled = false;
      }
    };
    cancel.focus();
  }
}
