import type { ColorMode } from "../types";

export const paletteKey = (mode: ColorMode) => mode === "dark" ? "darkPalette" : "lightPalette";
export const obsidianPreset = (mode: ColorMode) => `cv-${mode}-none`;

const editedSuffix = "::edited";
export const isEditedPreset = (id: string) => id.endsWith(editedSuffix);
export const originalPreset = (id: string) => isEditedPreset(id) ? id.slice(0, -editedSuffix.length) : id;
export const editedPreset = (id: string) => `${id}${editedSuffix}`;
