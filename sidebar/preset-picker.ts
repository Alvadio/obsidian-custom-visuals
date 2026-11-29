import { setIcon } from "obsidian";
import { createElement } from "react";
import { Select } from "../ui/controls";
import type { ColorMode } from "../types";
import type { CustomVisualsController } from "../controller";
import { paletteKey, obsidianPreset, isEditedPreset } from "../presets/identifiers";
import { PresetNameModal, PresetConfirmModal } from "../modals/presets";
import type { ControlBuilders } from "./controls";
import type { MountControl } from "./control-portals";

interface PresetPickerContext {
  container: HTMLElement;
  modeKey: ColorMode;
  selectedPreset: string;
  controller: CustomVisualsController;
  appendSettingIcon: ControlBuilders["appendSettingIcon"];
  mountControl: MountControl;
}

export function renderPresetPicker({ container, modeKey, selectedPreset, controller, appendSettingIcon, mountControl }: PresetPickerContext) {
  const stickyPreset = container.createDiv({ cls: "cv-panel-sticky-preset" });
  const selection = stickyPreset.createDiv({ cls: "cv-panel-row cv-panel-preset-picker" });
  const presetLabel = "Preset";
  appendSettingIcon(selection, presetLabel);
  const presetHost = selection.createDiv({ cls: "cv-panel-select-host" });

  const preview = container.createDiv({
    cls: `cv-panel-preset-preview ${controller.basePreset(selectedPreset)}`,
    attr: { "aria-hidden": "true" },
  });
  preview.createSpan({ cls: "cv-panel-preview-heading", text: "Field notes" });
  const sample = preview.createEl("p", { cls: "cv-panel-preview-line" });
  sample.createEl("strong", { text: "Take the long way." });
  sample.append(" Bring a ");
  sample.createSpan({ cls: "cv-panel-preview-link", text: "map" });
  sample.append(", ");
  sample.createEl("em", { text: "leave no trace" });
  sample.append(", and log it in ");
  sample.createEl("code", { text: "trail.md" });
  sample.append(".");

  const tablePreview = preview.createDiv({ cls: "cv-panel-preview-table markdown-rendered" });
  const table = tablePreview.createEl("table");
  const tableHead = table.createEl("thead").createEl("tr");
  for (const heading of ["Waypoint", "Distance"]) {
    tableHead.createEl("th", { text: heading, attr: { scope: "col" } });
  }
  const tableBody = table.createEl("tbody");
  for (const [waypoint, distance] of [["Pine Ridge", "3 km"], ["River Bend", "5 km"]]) {
    const row = tableBody.createEl("tr");
    row.createEl("td", { text: waypoint });
    row.createEl("td", { text: distance });
  }

  const presetPicker = (value: string, options: Record<string, string>) => {
    const ids = Object.keys(options);
    const saved = controller.settings.savedPresets;
    const isCustomOption = (id: string) => isEditedPreset(id) || Boolean(saved[id]);
    const separators = ids.filter((id, index) => index === 1
      || (index > 1 && isCustomOption(ids[index - 1]) && !isCustomOption(id)));
    return createElement(Select, {
      label: presetLabel,
      options,
      initialValue: value,
      selectedValue: value,
      mutedValue: obsidianPreset(modeKey),
      showModifiedIndicator: true,
      markedValues: ids.filter(isEditedPreset),
      separatorBefore: separators,
      onChange: (id: string) => void controller.selectPreset(modeKey, id),
    });
  };
  const initialOptions = controller.presetOptions(modeKey);
  let pickerState = JSON.stringify([selectedPreset, initialOptions]);
  const updateControl = mountControl(presetHost, presetPicker(selectedPreset, initialOptions));

  selection.createSpan({ cls: "cv-panel-preset-status", attr: { role: "status" } });
  const createPreset = selection.createEl("button", {
    cls: "cv-panel-mini-reset",
    attr: { type: "button", "aria-label": "New preset" },
  });
  setIcon(createPreset, "plus");
  createPreset.addEventListener("click", () => new PresetNameModal(controller, modeKey).open());

  const savePreset = selection.createEl("button", {
    cls: "cv-panel-mini-reset cv-panel-preset-save",
    attr: { type: "button", "aria-label": "Save preset", hidden: "" },
  });
  setIcon(savePreset, "save");
  savePreset.addEventListener("click", () => new PresetNameModal(controller, modeKey, controller.settings[paletteKey(modeKey)]).open());

  const remove = selection.createEl("button", { cls: "cv-panel-mini-reset", attr: { type: "button" } });
  setIcon(remove, "trash-2");
  const updateDeleteButton = (id: string, name: string) => {
    remove.hidden = id === obsidianPreset(modeKey);
    remove.setAttribute("aria-label", `Delete ${name}`);
  };
  updateDeleteButton(selectedPreset, initialOptions[selectedPreset]);
  remove.addEventListener("click", () => {
    const id = controller.settings[paletteKey(modeKey)];
    const name = controller.presetOptions(modeKey)[id];
    const message = isEditedPreset(id) ? "This removes the edited version." : "This removes the preset and its manual changes.";
    new PresetConfirmModal(controller.app, `Delete “${name}”?`, message, "Delete preset",
      () => controller.deletePreset(modeKey, id),
    ).open();
  });

  const updatePresetPicker = () => {
    const value = controller.settings[paletteKey(modeKey)];
    const options = controller.presetOptions(modeKey);
    const state = JSON.stringify([value, options]);
    if (state === pickerState) return;
    pickerState = state;
    preview.className = `cv-panel-preset-preview ${controller.basePreset(value)}`;
    updateDeleteButton(value, options[value]);
    updateControl(presetPicker(value, options));
  };

  return { stickyPreset, updatePresetPicker };
}
