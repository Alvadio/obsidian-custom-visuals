import { setIcon } from "obsidian";
import { createElement, type ReactNode, type ReactElement } from "react";
import { Select, SliderField, Switch } from "../ui/controls";
import type { ThemedColor } from "../types";
import type { CustomVisualsController } from "../controller";
import { SIDEBAR_SETTING_ICONS } from "./icons";

interface SegmentedOption {
  value: string;
  label: string;
  icon?: string;
  text?: string;
}

interface ControlContext {
  controller: CustomVisualsController;
  container: HTMLElement;
  panelId: string;
  modeKey: "dark" | "light";
  openSections: Record<string, boolean>;
  mountControl: (host: HTMLElement, control: ReactElement) => void;
  stickyPreset: () => HTMLElement;
  revealElement: (target: HTMLElement, stickyHeader: HTMLElement) => void;
  stopSectionReveal: () => void;
  render: () => void;
}

export function createControlBuilders(context: ControlContext) {
  const { container, modeKey, mountControl } = context;
  const createControlGroup = (
    parent: HTMLElement,
    label: string,
    toggle?: { name: string; enabled: boolean; set: (enabled: boolean) => void }
  ) => {
    const group = parent.createEl("fieldset", { cls: "cv-panel-control-group" });
    const legend = group.createEl("legend");
    if (!toggle) {
      legend.setText(label);
      return group.createDiv({ cls: "cv-panel-control-surface" });
    }

    group.addClass("cv-panel-toggle-group");
    const id = `${context.panelId}-${label.toLowerCase().replace(/\s+/g, "-")}`;
    appendSettingIcon(legend, toggle.name);
    legend.createSpan({ text: label, attr: { id: `${id}-label` } });
    group.setAttribute("aria-labelledby", `${id}-label`);
    const switchHost = legend.createSpan({ cls: "cv-panel-switch-host" });
    const content = group.createDiv({ cls: "cv-panel-toggle-content", attr: { id } });
    const sync = (enabled: boolean) => {
      group.toggleAttribute("data-expanded", enabled);
      content.toggleAttribute("inert", !enabled);
    };
    sync(toggle.enabled);
    mountControl(switchHost, createElement(Switch, {
      label: toggle.name,
      "aria-controls": id,
      defaultChecked: toggle.enabled,
      onCheckedChange: (enabled: boolean) => {
        toggle.set(enabled);
        sync(enabled);
        if (enabled) context.revealElement(group, context.stickyPreset());
        else context.stopSectionReveal();
        void context.controller.saveSettings(false);
      },
    }));
    return content.createDiv({ cls: "cv-panel-control-surface" });
  };

  const appendSettingIcon = (parent: HTMLElement, label: string) => {
    const icon = SIDEBAR_SETTING_ICONS[label];
    if (icon) {
      setIcon(parent.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } }), icon);
    }
  };

  const addSelectRow = (
    parent: HTMLElement,
    label: string,
    options: Record<string, string>,
    get: () => string,
    set: (v: string) => void,
    defVal: string
  ) => {
    const row = parent.createDiv({ cls: "cv-panel-row cv-panel-select-row" });
    const lblWrap = row.createDiv({ cls: "cv-panel-label-wrap" });
    const dot = lblWrap.createSpan({ cls: "cv-panel-override-dot" });
    appendSettingIcon(lblWrap, label);
    lblWrap.createSpan({ cls: "cv-panel-label", text: label });

    const updateDot = () => dot.toggleClass("is-modified", get() !== defVal);
    updateDot();

    const host = row.createDiv({ cls: "cv-panel-select-host" });
    const choices = { ...options };
    if (!(defVal in choices)) choices[defVal] = "Preset value";
    const current = get();
    if (!(current in choices)) choices[current] = current;
    mountControl(host, createElement(Select, {
      label,
      options: choices,
      initialValue: current,
      onChange: (value: string) => {
        set(value);
        updateDot();
        void context.controller.saveSettings(false);
      },
    }));
  };

  const addSegmentedRow = (
    parent: HTMLElement,
    label: string,
    options: SegmentedOption[],
    get: () => string,
    set: (v: string) => void,
    defVal: string
  ) => {
    const row = parent.createDiv({ cls: "cv-panel-row cv-panel-segmented-row" });
    const lblWrap = row.createDiv({ cls: "cv-panel-label-wrap" });
    const dot = lblWrap.createSpan({ cls: "cv-panel-override-dot" });
    appendSettingIcon(lblWrap, label);
    lblWrap.createSpan({ cls: "cv-panel-label", text: label });

    const group = row.createDiv({ cls: "cv-panel-seg-group", attr: { role: "group", "aria-label": label } });
    const buttons: { val: string; el: HTMLButtonElement }[] = [];

    const syncUI = () => {
      const cur = get();
      dot.toggleClass("is-modified", cur !== defVal);
      for (const b of buttons) {
        b.el.toggleClass("is-active", b.val === cur);
        b.el.setAttribute("aria-pressed", String(b.val === cur));
      }
    };

    for (const opt of options) {
      const btn = group.createEl("button", {
        cls: "cv-panel-seg-btn",
        attr: { "aria-label": opt.label, type: "button" },
      });
      if (opt.icon) {
        setIcon(btn, opt.icon);
      } else {
        btn.setText(opt.text ?? opt.label);
      }
      btn.addEventListener("click", () => {
        set(opt.value);
        syncUI();
        void context.controller.saveSettings(false);
      });
      buttons.push({ val: opt.value, el: btn });
    }
    syncUI();
  };

  const addToggleRow = (
    parent: HTMLElement,
    label: string,
    get: () => boolean,
    set: (v: boolean) => void,
    fullCard = false
  ) => {
    const row = fullCard ? parent : parent.createDiv({ cls: "cv-panel-row" });
    if (!fullCard) {
      const caption = row.createDiv({ cls: "cv-panel-label-wrap" });
      appendSettingIcon(caption, label);
      caption.createSpan({ cls: "cv-panel-label", text: label });
    }

    const host = row.createDiv({ cls: "cv-panel-switch-host" });
    let toggleRevision = 0;
    mountControl(host, createElement(Switch, {
      label,
      cardIcon: fullCard ? "sliders-horizontal" : undefined,
      defaultChecked: get(),
      onCheckedChange: (next: boolean) => {
        const revision = ++toggleRevision;
        set(next);
        void (async () => {
          await context.controller.saveSettings(false);
          if (fullCard) {
            // Let the switch finish moving before replacing it with the refreshed controls.
            await Promise.allSettled(host.getAnimations({ subtree: true }).map((animation) => animation.finished));
            if (revision !== toggleRevision || !container.contains(row)) return;
            const hadFocus = row.contains(row.ownerDocument.activeElement);
            context.render();
            if (hadFocus) {
              const replacement = Array.from(container.querySelectorAll<HTMLElement>('[role="switch"]'))
                .find((el) => el.getAttribute("aria-label") === label);
              replacement?.focus({ preventScroll: true });
            }
          }
        })();
      },
    }));
  };

  const addSliderRow = (
    parent: HTMLElement,
    label: string,
    min: number,
    max: number,
    step: number,
    unit: string,
    get: () => number,
    set: (v: number) => void,
    def: number,
    icon?: ReactNode
  ) => {
    const block = parent.createDiv({ cls: "cv-panel-slider-block" });
    mountControl(block, createElement(SliderField, {
      label, min, max, step, unit,
      icon,
      iconName: SIDEBAR_SETTING_ICONS[label],
      initialValue: get(),
      defaultValue: def,
      onChange: (value: number) => {
        set(value);
        context.controller.applySettings();
      },
      onCommit: () => {
        void context.controller.saveSettings(false);
      },
    }));
  };

  const addColorItem = (
    parent: HTMLElement,
    label: string,
    get: () => ThemedColor,
    def: ThemedColor
  ) => {
    const item = parent.createDiv({ cls: "cv-panel-color-item" });
    const left = item.createEl("label", { cls: "cv-panel-color-label" });
    const input = left.createEl("input", {
      cls: "cv-panel-color-input",
      type: "color",
      attr: { value: get()[modeKey], "aria-label": `${label} color (${modeKey})` },
    });
    const dot = left.createSpan({ cls: "cv-panel-override-dot" });
    const name = left.createSpan({ cls: "cv-panel-color-name" });
    appendSettingIcon(name, label);
    name.createSpan({ cls: "cv-panel-color-text", text: label });

    const resetBtn = item.createEl("button", {
      cls: "cv-panel-mini-reset",
      text: "↺",
      attr: {
        "aria-label": `Reset ${label} color to ${def[modeKey]}`,
        type: "button",
      },
    });

    const syncDot = () => {
      const modified = get()[modeKey].toLowerCase() !== def[modeKey].toLowerCase();
      dot.toggleClass("is-modified", modified);
      resetBtn.dataset.default = String(!modified);
    };
    syncDot();

    input.addEventListener("input", () => {
      get()[modeKey] = input.value;
      syncDot();
      context.controller.applySettings();
    });

    input.addEventListener("change", () => {
      void context.controller.saveSettings(false);
    });

    resetBtn.addEventListener("click", () => {
      get()[modeKey] = def[modeKey];
      input.value = def[modeKey];
      syncDot();
      void context.controller.saveSettings(false);
    });
  };

  const createSection = (
    id: string,
    title: string,
    icon: string,
    onReset: () => Promise<void>
  ): HTMLElement => {
    const section = container.createDiv({ cls: "cv-panel-section" });
    const details = section.createEl("details", { cls: "cv-panel-disclosure" });
    details.open = Boolean(context.openSections[id]);
    section.toggleAttribute("data-open", details.open);
    const summary = details.createEl("summary");
    const caption = summary.createSpan({ cls: "cv-panel-section-caption" });
    setIcon(caption.createSpan({ cls: "cv-panel-label-icon", attr: { "aria-hidden": "true" } }), icon);
    caption.createSpan({ text: title });
    const chevron = summary.createSpan({ cls: "cv-panel-section-chevron", attr: { "aria-hidden": "true" } });
    setIcon(chevron, "chevron-down");

    const resetLabel = `Reset ${title} section`;
    const resetBtn = summary.createEl("button", {
      cls: "cv-panel-mini-reset cv-panel-section-reset",
      attr: { type: "button", "aria-label": resetLabel },
    });
    setIcon(resetBtn, "rotate-ccw");
    resetBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const restoreFocus = container.ownerDocument.activeElement === resetBtn;
      void (async () => {
        await onReset();
        if (restoreFocus) {
          const replacement = Array.from(container.querySelectorAll<HTMLButtonElement>(".cv-panel-section-reset"))
            .find((button) => button.getAttribute("aria-label") === resetLabel);
          replacement?.focus({ preventScroll: true });
        }
      })();
    });

    details.addEventListener("toggle", () => {
      if (!container.contains(section)) return;
      const wasOpen = context.openSections[id];
      context.openSections[id] = details.open;
      section.toggleAttribute("data-open", details.open);
      if (wasOpen !== details.open) context.controller.saveEditorSections(context.openSections);
      if (!details.open) context.stopSectionReveal();
      else if (!wasOpen) context.revealElement(section, context.stickyPreset());
    });
    return details.createDiv({ cls: "cv-panel-section-body" });
  };


  return { createControlGroup, appendSettingIcon, addSelectRow, addSegmentedRow, addToggleRow, addSliderRow, addColorItem, createSection };
}

export type ControlBuilders = ReturnType<typeof createControlBuilders>;
