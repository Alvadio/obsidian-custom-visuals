import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { UnfoldAnimation } from "../editor/unfold";

function windowFixture() {
  const timers = new Map<number, () => void>();
  let nextId = 1;
  const win = {
    matchMedia: () => ({ matches: false }),
    setTimeout: (callback: () => void) => { const id = nextId++; timers.set(id, callback); return id; },
    clearTimeout: (id: number) => { timers.delete(id); },
  };
  const content = { ownerDocument: { defaultView: win } };
  const event = { target: { closest: () => ({ closest: () => content }) } } as unknown as PointerEvent;
  return { win, timers, event };
}

function fixture(t: TestContext) {
  const observers: { disconnected: boolean; disconnect: () => void; observe: () => void }[] = [];
  const main = windowFixture();
  const popout = windowFixture();
  const originals = new Map(["window", "MutationObserver"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.defineProperty(globalThis, "window", { configurable: true, value: main.win });
  Object.defineProperty(globalThis, "MutationObserver", { configurable: true, value: class {
    disconnected = false;
    constructor() { observers.push(this); }
    observe() { }
    disconnect() { this.disconnected = true; }
  } });
  const unfold = new UnfoldAnimation(() => 180);
  t.after(() => {
    unfold.dispose();
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  return { unfold, observers, main, popout };
}

test("disposing a popout fold cancels its own timer without clearing a main-window timer with the same ID", (t) => {
  const { unfold, observers, main, popout } = fixture(t);
  main.win.setTimeout(() => {});
  unfold.pointerDown(popout.event);
  assert.equal(popout.timers.size, 1);
  unfold.dispose();
  assert.equal(popout.timers.size, 0);
  assert.equal(main.timers.size, 1);
  assert.equal(observers[0].disconnected, true);
  unfold.dispose();
  assert.equal(main.timers.size, 1);
});

test("starting a fold in another window disconnects and cancels the previous window's observer", (t) => {
  const { unfold, observers, main, popout } = fixture(t);
  unfold.pointerDown(popout.event);
  unfold.pointerDown(main.event);
  assert.equal(popout.timers.size, 0);
  assert.equal(observers[0].disconnected, true);
  assert.equal(observers[1].disconnected, false);
  assert.equal(main.timers.size, 1);
  unfold.dispose();
  assert.equal(main.timers.size, 0);
  assert.equal(observers[1].disconnected, true);
});

test("popout observer timeout disconnects and leaves no timer pending", (t) => {
  const { unfold, observers, popout } = fixture(t);
  unfold.pointerDown(popout.event);
  const expire = [...popout.timers.values()][0];
  expire();
  assert.equal(observers[0].disconnected, true);
  assert.equal(popout.timers.size, 0);
});
