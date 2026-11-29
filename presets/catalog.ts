import type { ColorMode, CustomVisualsSettings } from "../types";
import { obsidianPreset, editedPreset } from "./identifiers";

export const DARK_PALETTES: Record<string, string> = {
  "cv-dark-none": "Obsidian Default",
  "cv-dark-dracula": "Dracula Classic",
  "cv-dark-noir": "Aperture Noir",
  "cv-dark-nordic": "Nordic Night",
  "cv-dark-cyber": "Cyberpunk Neon",
};

export const LIGHT_PALETTES: Record<string, string> = {
  "cv-light-none": "Obsidian Default",
  "cv-light-dracula": "Dracula Day-Mode",
  "cv-light-editorial": "Aperture Editorial",
  "cv-light-nordic": "Nordic Forest",
  "cv-light-warm": "Warm Espresso & Rosegold",
};

export function presetOptions(settings: CustomVisualsSettings, mode: ColorMode): Record<string, string> {
  const { savedPresets, deletedPresets, presetDrafts } = settings;
  const builtIns = mode === "dark" ? DARK_PALETTES : LIGHT_PALETTES;
  const defaultId = obsidianPreset(mode);
  const custom: [string, string][] = Object.entries(savedPresets)
    .filter(([, preset]) => preset.mode === mode)
    .reverse()
    .map(([id, preset]): [string, string] => [id, preset.name]);
  const preinstalled: [string, string][] = Object.entries(builtIns)
    .filter(([id]) => id !== defaultId && !deletedPresets.includes(id) && !savedPresets[id]);
  const defaultEntry: [string, string] = [defaultId, builtIns[defaultId]];
  const clean: Record<string, string> = Object.fromEntries([defaultEntry, ...custom, ...preinstalled]);
  const edited: [string, string][] = Object.entries(presetDrafts)
    .reverse()
    .filter(([id, draft]) => clean[id] && Object.keys(draft).length > 0)
    .map(([id]): [string, string] => [editedPreset(id), `${clean[id]} (edited)`]);
  return Object.fromEntries([defaultEntry, ...edited, ...custom, ...preinstalled]);
}

