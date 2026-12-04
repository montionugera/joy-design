// Runs under `node --conditions=browser`. Gaze is engine px shown in view-box units: at size 64, 1px = 1.5625 units.
// Timers are mocked (node:test MockTimers) so the 3.2s+ blink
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
const { default: RigHost } = await import("./fixtures/RigHost.svelte");
const { YojiRig: ReactRig } = await import("../../src/react/YojiRig.tsx");
const { mountYojiRig } = await import("../../src/rig.js");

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
      const app = mount(RigHost, { target, props: { initial: props } });
      flushSync();
      return {
        target,
        tick: (ms) => (mock.timers.tick(ms), flushSync()),
        update: (next) => (app.set(next), flushSync()),
        done: () => unmount(app),
      };
    },
  },
  react: {
    async render(props) {
      const target = document.createElement("div");
      document.body.append(target);
      const root = createRoot(target);
      let current = props;
      await act(async () => root.render(h(ReactRig, current)));
      return {
        target,
        tick: (ms) => act(async () => mock.timers.tick(ms)),
        update: (next) =>
          act(async () =>
            root.render(h(ReactRig, (current = { ...current, ...next }))),
          ),
        done: () => act(async () => root.unmount()),
      };
    },
  },
  rig: {
    async render(props) {
      const target = document.createElement("div");
      document.body.append(target);
      const rig = mountYojiRig(target, props);
      return {
        target,
        tick: (ms) => mock.timers.tick(ms),
        update: (next) => rig.update(next),
        done: () => rig.destroy(),
      };
    },
  },
};

const rig = (t) => t.querySelector(".joy-yoji");
const gaze = (t) =>
  t.querySelector(".joy-yoji__gaze").style.transform.replace(/\s/g, "");

for (const [twin, { render }] of Object.entries(twins)) {
  test(`${twin}: with motion allowed, the eyes blink after the drawn delay for one 140ms close-open`, async (t) => {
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
      await m.tick(140);
      assert.ok(
        !rig(m.target).classList.contains("joy-yoji--blink"),
        "open again",
      );
      assert.strictEqual(
        gaze(m.target),
        "translate(0px,0px)",
        "centred before the saccade",
      );
      await m.tick(230);
      assert.strictEqual(
        gaze(m.target),
        "translate(2.73px,1.64px)",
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
      // The components keep the bubble a live region; /rig without a label is decorative, so it is not one.
      assert.strictEqual(
        m.target.querySelector(".joy-yoji__bubble").getAttribute("role"),
        twin === "rig" ? null : "status",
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
      assert.strictEqual(gaze(m.target), "translate(5.47px,-5.47px)");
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
  test(`${twin}: changing mood after mount restarts the engine (idle -> thinking glances up-right, then up-left)`, async (t) => {
    setReducedMotion(false);
    mock.timers.enable({ apis: ["setTimeout"] });
    t.mock.method(Math, "random", () => 0.75);
    const m = await render({});
    try {
      assert.strictEqual(gaze(m.target), "translate(0px,0px)");
      await m.update({ mood: "thinking" });
      let [x, y] = gaze(m.target)
        .match(/-?[\d.]+/g)
        .map(Number);
      assert.ok(x > 0 && y < 0, `up-right, got ${gaze(m.target)}`);
      await m.tick(1200);
      [x, y] = gaze(m.target)
        .match(/-?[\d.]+/g)
        .map(Number);
      assert.ok(x < 0 && y < 0, `up-left, got ${gaze(m.target)}`);
      await m.update({ mood: "idle" });
      assert.strictEqual(
        gaze(m.target),
        "translate(0px,0px)",
        "leaving thinking re-centres the eyes",
      );
    } finally {
      await m.done();
      mock.timers.reset();
      window.matchMedia = realMatchMedia;
    }
  });

  test(`${twin}: cheer hops once on entry, and unmount leaves no rig timer running`, async (t) => {
    setReducedMotion(false);
    mock.timers.enable({ apis: ["setTimeout"] });
    t.mock.method(Math, "random", () => 0.75);
    const live = new Set();
    const set = globalThis.setTimeout;
    const clear = globalThis.clearTimeout;
    t.mock.method(globalThis, "setTimeout", (fn, ms) => {
      const id = set(() => (live.delete(id), fn()), ms);
      live.add(id);
      return id;
    });
    t.mock.method(
      globalThis,
      "clearTimeout",
      (id) => (live.delete(id), clear(id)),
    );
    const m = await render({ mood: "cheer" });
    try {
      const el = rig(m.target);
      assert.ok(el.classList.contains("joy-yoji--hop"), "hops on entry");
      assert.ok(
        m.target.querySelector(".joy-yoji__sparkles"),
        "sparkles without showBubble",
      );
      await m.tick(320);
      assert.ok(!el.classList.contains("joy-yoji--hop"), "one hop, then rest");
      assert.ok(live.size > 0, "blink and saccade are scheduled");
    } finally {
      await m.done();
      assert.strictEqual(live.size, 0, "every rig timer cleared on unmount");
      mock.timers.reset();
      window.matchMedia = realMatchMedia;
    }
  });
}

for (const [twin, { render }] of Object.entries(twins)) {
  test(`${twin}: a plush picture that fails to load falls back to the flat body`, async () => {
    setReducedMotion(true);
    const m = await render({ finish: "plush", shape: "star", color: "coral" });
    try {
      const picture = m.target.querySelector("image.joy-yoji__plush");
      assert.ok(picture, "plush renders a picture");
      assert.match(picture.getAttribute("href"), /yoji-fluffy-star\.webp$/);
      assert.ok(!m.target.querySelector(".joy-yoji__body"));
      const fire = () => picture.dispatchEvent(new window.Event("error"));
      await (twin === "react"
        ? act(async () => fire())
        : (fire(), twin === "svelte" && flushSync()));
      assert.ok(!m.target.querySelector("image"), "picture gone");
      assert.ok(m.target.querySelector(".joy-yoji__body"), "flat body drawn");
      assert.strictEqual(rig(m.target).dataset.finish, "flat");
      assert.match(rig(m.target).className, /joy-yoji--color-coral/);
      await m.update({ shape: "ghost" });
      assert.ok(
        m.target.querySelector("image.joy-yoji__plush"),
        "another picture gets a fresh try",
      );
    } finally {
      await m.done();
      window.matchMedia = realMatchMedia;
    }
  });
}

for (const [twin, { render }] of Object.entries(twins)) {
  test(`${twin}: F-112 a cozy/cobalt plush that fails to load switches data-eye-tone from ink to cream`, async () => {
    setReducedMotion(true);
    const m = await render({ finish: "plush", palette: "cozy", color: "cobalt" });
    try {
      assert.strictEqual(rig(m.target).dataset.eyeTone, "ink");
      assert.match(rig(m.target).className, /joy-yoji--eyes-ink/);
      const picture = m.target.querySelector("image.joy-yoji__plush");
      const fire = () => picture.dispatchEvent(new window.Event("error"));
      await (twin === "react"
        ? act(async () => fire())
        : (fire(), twin === "svelte" && flushSync()));
      assert.strictEqual(rig(m.target).dataset.finish, "flat");
      assert.strictEqual(rig(m.target).dataset.eyeTone, "cream");
      assert.match(rig(m.target).className, /joy-yoji--eyes-cream/);
      assert.doesNotMatch(rig(m.target).className, /joy-yoji--eyes-ink/);
    } finally {
      await m.done();
      window.matchMedia = realMatchMedia;
    }
  });
}

test("rig: mountYojiRig is decorative without a label, labelled with one, and destroy() removes DOM, listeners and timers", async (t) => {
  setReducedMotion(false);
  mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(Math, "random", () => 0.75);
  const target = document.createElement("div");
  document.body.append(target);
  const added = new Set();
  const realAdd = window.addEventListener;
  const realRemove = window.removeEventListener;
  window.addEventListener = function (type, fn, o) {
    added.add(fn);
    return realAdd.call(this, type, fn, o);
  };
  window.removeEventListener = function (type, fn, o) {
    added.delete(fn);
    return realRemove.call(this, type, fn, o);
  };
  try {
    const r = mountYojiRig(target, {
      mood: "thinking",
      showBubble: true,
      interactive: true,
    });
    const svgEl = () => target.querySelector("svg");
    assert.strictEqual(svgEl().getAttribute("aria-hidden"), "true");
    assert.ok(
      !target.querySelector("[role=status], [aria-live]"),
      "no live region when decorative",
    );
    r.update({ label: "Yoji is thinking", mood: "idle" });
    assert.strictEqual(svgEl().getAttribute("role"), "img");
    assert.strictEqual(svgEl().getAttribute("aria-label"), "Yoji is thinking");
    assert.strictEqual(
      target.querySelectorAll(".joy-yoji").length,
      1,
      "update re-renders in place",
    );
    r.update({ mood: "thinking", decorative: true });
    assert.strictEqual(
      svgEl().getAttribute("aria-hidden"),
      "true",
      "decorative wins over the label",
    );
    assert.ok(!target.querySelector("[role=status]"));
    r.update({ mood: "idle", decorative: false });
    assert.ok(added.size > 0, "interactive adds a window pointer listener");
    await mock.timers.tick(5150);
    assert.ok(
      r.element.classList.contains("joy-yoji--blink"),
      "the motion engine drives the DOM",
    );
    r.destroy();
    r.destroy();
    assert.strictEqual(target.children.length, 0, "rig removed");
    assert.strictEqual(r.element, null);
    assert.strictEqual(added.size, 0, "window listeners removed");
  } finally {
    window.addEventListener = realAdd;
    window.removeEventListener = realRemove;
    mock.timers.reset();
    window.matchMedia = realMatchMedia;
  }
});

test("rig: update() keeps the rig's place among siblings, update() after destroy() does nothing, a missing plush URL throws", () => {
  const target = document.createElement("div");
  const before = document.createElement("i");
  const after = document.createElement("b");
  target.append(before);
  const r = mountYojiRig(target, { label: "Yoji" });
  target.append(after);
  r.update({ color: "cobalt" });
  assert.deepStrictEqual(
    [...target.children].map((el) => el.tagName),
    ["I", "SPAN", "B"],
  );
  assert.strictEqual(r.element.dataset.color, "cobalt");
  r.destroy();
  r.update({ color: "lime" });
  assert.strictEqual(r.element, null);
  assert.deepStrictEqual(
    [...target.children].map((el) => el.tagName),
    ["I", "B"],
  );
  assert.throws(
    () => mountYojiRig(target, { finish: "plush" }, () => undefined),
    /no picture URL for yoji-fluffy-honey/,
  );
});
