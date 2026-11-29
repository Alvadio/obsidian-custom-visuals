import { App, Notice, Plugin, PluginSettingTab, Setting, requireApiVersion } from "obsidian";
import type { CustomVisualsController } from "../controller";
import { parseCustomFonts } from "./fonts";
import { PresetConfirmModal } from "../modals/presets";

// Structural shape also supported when the host predates native settings search.
interface SettingDefinition {
  name: string;
  desc: string;
  render: (setting: Setting) => void;
}

export class CustomVisualsSettingTab extends PluginSettingTab {
  private readonly controller: CustomVisualsController;

  constructor(app: App, plugin: Plugin, controller: CustomVisualsController) {
    super(app, plugin);
    this.controller = controller;
  }

  getSettingDefinitions() {
    const deletedCount = this.controller.settings.deletedPresets.length;

    return [
      {
        name: "Custom Visuals sidebar",
        desc: "Open the sidebar to select and edit presets.",
        render: (setting) => {
          this.controller.ensureThemeBaseline();
          setting.addButton((button) => {
            button.setButtonText("Open sidebar").setCta().onClick(() => {
              void this.controller.activateSidePanel();
            });
          });
        },
      },
      {
        name: "Fold animation",
        desc: "Duration in milliseconds for sidebar sections, switches, and note folding effects. Set to 0 to turn animation off.",
        render: (setting) => {
          setting.addSlider((slider) => {
            slider.setLimits(0, 400, 20).setValue(this.controller.settings.foldDuration).onChange(async (value) => {
              this.controller.settings.foldDuration = value;
              await this.controller.saveSettings();
            });
          });
        },
      },
      {
        name: "Additional local fonts",
        desc: "Comma-separated font family names installed on your device to include in the sidebar font dropdowns.",
        render: (setting) => {
          setting.addText((text) => {
            text.setPlaceholder("Atkinson Hyperlegible, Berkeley Mono").setValue(this.controller.settings.customFonts.join(", "));
            text.inputEl.addEventListener("change", () => {
              this.controller.settings.customFonts = parseCustomFonts(text.getValue());
              text.setValue(this.controller.settings.customFonts.join(", "));
              void this.controller.saveSettings();
            });
          });
        },
      },
      {
        name: "Import and export presets",
        desc: "Share or back up your saved custom presets as JSON.",
        render: (setting) => {
          const doc = setting.settingEl.ownerDocument;
          setting
            .addButton((button) => {
              button.setButtonText("Export").onClick(() => {
                if (!Object.keys(this.controller.settings.savedPresets).length) {
                  new Notice("No saved presets to export.");
                  return;
                }
                const blob = new Blob([this.controller.exportPresetsJson()], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const link = doc.adoptNode(createEl("a", {
                  href: url,
                  attr: { download: "custom-visuals-presets.json" },
                }));
                link.click();
                URL.revokeObjectURL(url);
              });
            })
            .addButton((button) => {
              button.setButtonText("Import").onClick(() => {
                const input = doc.adoptNode(createEl("input", {
                  type: "file",
                  attr: { accept: ".json,application/json" },
                }));
                input.addEventListener("change", () => {
                  const file = input.files?.[0];
                  if (file) void this.importPresets(file);
                });
                input.click();
              });
            });
        },
      },
      {
        name: "Restore built-in presets",
        desc: deletedCount > 0
          ? `Restore ${deletedCount} deleted built-in preset${deletedCount === 1 ? "" : "s"} without affecting your custom presets.`
          : "All built-in presets are already available.",
        render: (setting) => {
          setting.addButton((button) => {
            button
              .setButtonText("Restore")
              .setDisabled(this.controller.settings.deletedPresets.length === 0)
              .onClick(async () => {
                await this.controller.restoreBuiltInPresets();
                new Notice("Built-in presets restored.");
                this.refreshSettings();
              });
          });
        },
      },
      {
        name: "Restore factory presets",
        desc: "Restore the original preset list and remove custom presets and preset edits.",
        render: (setting) => {
          setting.addButton((button) => {
            button.setButtonText("Restore factory presets").onClick(() => {
              new PresetConfirmModal(this.app, "Restore factory presets?", "Saved presets and manual changes to presets will be removed.", "Restore presets", async () => {
                await this.controller.resetPresetLibrary();
                this.refreshSettings();
              }).open();
            });
            button.buttonEl.addClass("mod-warning");
          });
        },
      },
    ] satisfies SettingDefinition[];
  }

  display(): void {
    this.renderLegacySettings();
  }

  private renderLegacySettings() {
    const { containerEl } = this;
    containerEl.empty();
    for (const { name, desc, render } of this.getSettingDefinitions()) {
      render(new Setting(containerEl).setName(name).setDesc(desc));
    }
  }

  private refreshSettings() {
    if (requireApiVersion("1.13.0") && "update" in this && typeof this.update === "function") {
      this.update();
    } else {
      this.renderLegacySettings();
    }
  }

  private async importPresets(file: File) {
    try {
      const count = await this.controller.importPresetsJson(await file.text());
      if (count > 0) {
        new Notice(`Imported ${count} preset${count === 1 ? "" : "s"}.`);
        this.refreshSettings();
      } else {
        new Notice("No valid presets found in the selected file.");
      }
    } catch (err) {
      new Notice(err instanceof Error ? err.message : "Failed to import presets.");
    }
  }
}
