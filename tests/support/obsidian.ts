// Node test boundary for Obsidian UI callbacks; no browser rendering occurs here.
export const openedModals: unknown[] = [];
export const notices: string[] = [];
export class App { }
export class Plugin { }
export class Setting { }
export class Modal {
  constructor(readonly app: unknown) { }
  open() { openedModals.push(this); }
  close() { }
}
export class Notice {
  constructor(message: string) { notices.push(message); }
}
export class PluginSettingTab {
  constructor(readonly app: unknown, readonly plugin: unknown) { }
}
export const requireApiVersion = () => false;
export const setIcon = () => {};
