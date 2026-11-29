import type { ReactElement } from "react";
import { createPortal } from "react-dom";
import type { Root } from "react-dom/client";

export type MountControl = (host: HTMLElement, control: ReactElement) => (control: ReactElement) => void;

/** Own portal identity and replacement without exposing slots to control renderers. */
export function createControlPortals(root: Root) {
  const portals = new Map<HTMLElement, ReturnType<typeof createPortal>>();
  const render = () => root.render([...portals.values()]);
  const mount: MountControl = (host, control) => {
    const key = String(portals.size);
    portals.set(host, createPortal(control, host, key));
    return (next) => {
      portals.set(host, createPortal(next, host, key));
      render();
    };
  };
  return { mount, render };
}
