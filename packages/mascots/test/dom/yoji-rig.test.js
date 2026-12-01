// Runs under `node --conditions=browser`. Timers are mocked (node:test MockTimers) so the 3.2s+ blink
// delay is stepped, not waited; Math.random is pinned so the delays are known (0.75 -> blink at 5150ms, single; saccade at 5500ms).
import test, { mock } from "node:test";
import assert from "node:assert";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.__mascotCompile = "client";
await import("../helpers.js");

const { mount, unmount, flushSync } = await import("svelte");
const { createElement: h, act } = await import("react");
const { createRoot } = await import("react-dom/client");
const { default: SvelteRig } = await import("../../src/YojiRig.svelte");
const { YojiRig: ReactRig } = await import("../../src/react/YojiRig.tsx");

const realMatchMedia = window.matchMedia;
const setReducedMotion = (reduce) => {
  window.matchMedia = (q) => ({
    matches: reduce && q.includes("prefers-reduced-motion: reduce"),
    media: q,
    addEventListener() {},
    removeEventListener() {},
  });
};

const twins = {
  svelte: {
    async render(props) {
      const target = document.createElement("div");
      document.body.append(target);
      const app = mount(SvelteRig, { target, props });
      flushSync();
      return {
        target,
        tick: (ms) => (mock.timers.tick(ms), flushSync()),
        done: () => unmount(app),
      };
    },
  },
  react: {
    async render(props) {
      const target = document.createElement("div");
      document.body.append(target);
      const root = createRoot(target);
      await act(async () => root.render(h(ReactRig, props)));
      return {
        target,
        tick: (ms) => act(async () => mock.timers.tick(ms)),
        done: () => act(async () => root.unmount()),
      };
    },
  },
};

const rig = (t) => t.querySelector(".joy-yoji");
const gaze = (t) =>
  t.querySelector(".joy-yoji__gaze").style.transform.replace(/\s/g, "");

for (const [twin, { render }] of Object.entries(twins)) {
  test(`${twin}: with motion allowed, the eyes blink after the drawn delay and reopen 70ms later`, async (t) => {
    setReducedMotion(false);
    mock.timers.enable({ apis: ["setTimeout"] });
    t.mock.method(Math, "random", () => 0.75);
    const m = await render({ label: "Yoji" });
    try {
      await m.tick(5149);
      assert.ok(
        !rig(m.target).classList.contains("joy-yoji--blink"),
        "open before 5.15s",
      );
      await m.tick(1);
      assert.ok(
        rig(m.target).classList.contains("joy-yoji--blink"),
        "closed at 5.15s",
      );
      await m.tick(70);
      assert.ok(
        !rig(m.target).classList.contains("joy-yoji--blink"),
        "open again",
      );
      assert.strictEqual(
        gaze(m.target),
        "translate(0px,0px)",
        "centred before the saccade",
      );
      await m.tick(300);
      assert.strictEqual(
        gaze(m.target),
        "translate(1.75px,1.05px)",
        "the 5.5s saccade moved the eyes",
      );
    } finally {
      await m.done();
      mock.timers.reset();
      window.matchMedia = realMatchMedia;
    }
  });

  test(`${twin}: reduced motion disables blink, gaze and the tap hop`, async (t) => {
    setReducedMotion(true);
    mock.timers.enable({ apis: ["setTimeout"] });
    t.mock.method(Math, "random", () => 0.5);
    const m = await render({ interactive: true });
    try {
      const el = rig(m.target);
      await m.tick(60000);
      assert.ok(!el.classList.contains("joy-yoji--blink"), "never blinks");
      assert.strictEqual(gaze(m.target), "translate(0px,0px)", "centred gaze");
      window.dispatchEvent(
        new window.PointerEvent("pointermove", { clientX: 900, clientY: 900 }),
      );
      el.dispatchEvent(new window.PointerEvent("pointerdown"));
      await m.tick(10);
      assert.strictEqual(
        gaze(m.target),
        "translate(0px,0px)",
        "no pointer follow",
      );
      assert.ok(!el.classList.contains("joy-yoji--hop"), "no hop");
    } finally {
      await m.done();
      mock.timers.reset();
      window.matchMedia = realMatchMedia;
    }
  });

  test(`${twin}: reduced-motion thinking holds a still up-right glance`, async () => {
    setReducedMotion(true);
    mock.timers.enable({ apis: ["setTimeout"] });
    const m = await render({ mood: "thinking", showBubble: true });
    try {
      const [x, y] = gaze(m.target)
        .match(/-?[\d.]+/g)
        .map(Number);
      assert.ok(x > 0 && y < 0, `up-right, got ${gaze(m.target)}`);
      await m.tick(10000);
      assert.strictEqual(
        gaze(m.target)
          .match(/-?[\d.]+/g)
          .map(Number)[0],
        x,
        "does not alternate",
      );
      assert.strictEqual(
        m.target.querySelector(".joy-yoji__bubble").getAttribute("role"),
        "status",
      );
    } finally {
      await m.done();
      mock.timers.reset();
      window.matchMedia = realMatchMedia;
    }
  });

  test(`${twin}: interactive pointer follow moves the eyes, clamped, and a tap hops for 320ms`, async (t) => {
    setReducedMotion(false);
    mock.timers.enable({ apis: ["setTimeout"] });
    t.mock.method(Math, "random", () => 0.5);
    const m = await render({ interactive: true });
    try {
      const el = rig(m.target);
      await (twin === "react"
        ? act(async () =>
            window.dispatchEvent(
              new window.PointerEvent("pointermove", {
                clientX: 5000,
                clientY: -5000,
              }),
            ),
          )
        : (window.dispatchEvent(
            new window.PointerEvent("pointermove", {
              clientX: 5000,
              clientY: -5000,
            }),
          ),
          flushSync()));
      assert.strictEqual(gaze(m.target), "translate(3.5px,-3.5px)");
      await (twin === "react"
        ? act(async () =>
            el.dispatchEvent(new window.PointerEvent("pointerdown")),
          )
        : (el.dispatchEvent(new window.PointerEvent("pointerdown")),
          flushSync()));
      assert.ok(el.classList.contains("joy-yoji--hop"));
      await m.tick(320);
      assert.ok(!el.classList.contains("joy-yoji--hop"));
    } finally {
      await m.done();
      mock.timers.reset();
      window.matchMedia = realMatchMedia;
    }
  });
}
