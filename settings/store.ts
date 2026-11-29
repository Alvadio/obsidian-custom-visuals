import type { CustomVisualsSettings } from "../types";
import { cloneDefaults } from "../defaults";

/** Owns the current settings object and serializes immutable save snapshots. */
export class SettingsStore {
  settings = cloneDefaults();
  private pendingSave: Promise<void> = Promise.resolve();

  constructor(private readonly write: (settings: CustomVisualsSettings) => Promise<void>) { }

  save(): Promise<void> {
    const snapshot = structuredClone(this.settings);
    const save = this.pendingSave.then(() => this.write(snapshot));
    // A failed write must reject its caller without blocking subsequent writes.
    this.pendingSave = save.catch(() => { });
    return save;
  }
}
