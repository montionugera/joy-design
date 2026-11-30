import test from "node:test";
import assert from "node:assert";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
globalThis.__svelteCompile = "client";
const { registerSvelteHooks } = await import("../helpers/svelte-hooks.js");
registerSvelteHooks();

const { mount, unmount, flushSync, tick } = await import("svelte");
const { SvelteSet } = await import("svelte/reactivity");
const load = async (name) =>
  (await import(`../../src/lib/${name}.svelte`)).default;
const Modal = await load("Modal");
const Drawer = await load("Drawer");
const Popconfirm = await load("Popconfirm");
const CommandPalette = await load("CommandPalette");
const ThinkingDots = await load("ThinkingDots");
const Table = await load("Table");
const MetricTile = await load("MetricTile");
const Statistic = await load("Statistic");

const setReducedMotion = (reduced) => {
  window.matchMedia = (query) => ({
    matches: reduced && query.includes("prefers-reduced-motion"),
  });
};

function render(Component, props) {
  const target = document.createElement("div");
  document.body.append(target);
  const app = mount(Component, { target, props });
  flushSync();
  return {
    target,
    done: () => {
      unmount(app);
      flushSync();
      target.remove();
    },
  };
}

const settle = async () => {
  flushSync();
  await tick();
  flushSync();
};
const wait = async (ms) => {
  await new Promise((resolve) => setTimeout(resolve, ms));
  await settle();
};

const cases = [
  ["Modal", Modal, { title: "t" }, ".joy-modal-backdrop", ".joy-modal"],
  ["Drawer", Drawer, { title: "t" }, ".joy-drawer-backdrop", ".joy-drawer"],
  [
    "CommandPalette",
    CommandPalette,
    { items: [] },
    ".joy-command-palette-backdrop",
    ".joy-command-palette",
  ],
  [
    "Popconfirm",
    Popconfirm,
    {},
    ".joy-popconfirm__panel",
    ".joy-popconfirm__panel",
  ],
];

const mountToggle = (Component, props) => {
  const flag = new SvelteSet(["open"]);
  const r = render(Component, {
    ...props,
    get open() {
      return flag.has("open");
    },
  });
  return {
    ...r,
    close: () => {
      flag.delete("open");
      return settle();
    },
    reopen: () => {
      flag.add("open");
      return settle();
    },
  };
};

for (const [name, Component, props, outerSel, surfaceSel] of cases) {
  test(`svelte ${name}: lingers with data-state=closed and inert, then unmounts after the 140ms exit`, async () => {
    setReducedMotion(false);
    const r = mountToggle(Component, props);
    assert.strictEqual(
      r.target.querySelector(outerSel).getAttribute("data-state"),
      "open",
    );
    assert.strictEqual(
      r.target.querySelector(surfaceSel).getAttribute("data-state"),
      "open",
    );
    await r.close();
    const outer = r.target.querySelector(outerSel);
    assert.ok(outer, "still mounted right after close");
    assert.strictEqual(outer.getAttribute("data-state"), "closed");
    assert.strictEqual(
      r.target.querySelector(surfaceSel).getAttribute("data-state"),
      "closed",
    );
    assert.ok(outer.hasAttribute("inert"), "inert while exiting");
    await wait(200);
    assert.strictEqual(
      r.target.querySelector(outerSel),
      null,
      "removed after the exit",
    );
    r.done();
  });

  test(`svelte ${name}: re-opening during the exit cancels the old exit timer`, async () => {
    setReducedMotion(false);
    const r = mountToggle(Component, props);
    await r.close();
    await wait(60);
    await r.reopen();
    assert.strictEqual(
      r.target.querySelector(outerSel).getAttribute("data-state"),
      "open",
    );
    assert.ok(!r.target.querySelector(outerSel).hasAttribute("inert"));
    await r.close();
    await wait(100);
    const outer = r.target.querySelector(outerSel);
    assert.ok(
      outer,
      "a leaked first timer would have unmounted it 80ms into the second exit",
    );
    assert.strictEqual(outer.getAttribute("data-state"), "closed");
    await wait(150);
    assert.strictEqual(r.target.querySelector(outerSel), null);
    r.done();
  });

  test(`svelte ${name}: unmounts at once under prefers-reduced-motion`, async () => {
    setReducedMotion(true);
    const r = mountToggle(Component, props);
    await r.close();
    await settle();
    assert.strictEqual(r.target.querySelector(outerSel), null);
    r.done();
    setReducedMotion(false);
  });
}

test("svelte ThinkingDots: status role, polite, three hidden dots, label and size class", () => {
  const r = render(ThinkingDots, { size: "md", label: "Working", class: "x" });
  const root = r.target.querySelector(".joy-thinking-dots");
  assert.strictEqual(root.getAttribute("role"), "status");
  assert.strictEqual(root.getAttribute("aria-live"), "polite");
  assert.ok(
    root.classList.contains("joy-thinking-dots--md") &&
      root.classList.contains("x"),
  );
  const dots = root.querySelectorAll(".joy-thinking-dots__dot");
  assert.strictEqual(dots.length, 3);
  assert.ok([...dots].every((d) => d.getAttribute("aria-hidden") === "true"));
  assert.strictEqual(
    root.querySelector(".joy-thinking-dots__label").textContent,
    "Working",
  );
  r.done();

  const d = render(ThinkingDots, {});
  const def = d.target.querySelector(".joy-thinking-dots");
  assert.ok(def.classList.contains("joy-thinking-dots--sm"));
  assert.strictEqual(def.textContent.trim(), "Thinking...");
  d.done();
});

test("svelte Table, MetricTile and Statistic carry joy-tabular-nums", () => {
  const table = render(Table, {
    columns: [{ key: "a", title: "A" }],
    data: [{ a: 1 }],
  });
  assert.ok(
    table.target.querySelector("table").classList.contains("joy-tabular-nums"),
  );
  table.done();
  const tile = render(MetricTile, { title: "t", value: "1" });
  assert.ok(
    tile.target
      .querySelector(".joy-metric-tile")
      .classList.contains("joy-tabular-nums"),
  );
  tile.done();
  const stat = render(Statistic, { title: "t", value: 1 });
  assert.ok(
    stat.target
      .querySelector(".joy-statistic")
      .classList.contains("joy-tabular-nums"),
  );
  stat.done();
});

test("svelte Modal: Escape while the dialog is exiting does not call onclose again", async () => {
  setReducedMotion(false);
  let closed = 0;
  const r = mountToggle(Modal, { title: "t", onclose: () => closed++ });
  await r.close();
  window.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    }),
  );
  await settle();
  assert.strictEqual(closed, 0);
  await wait(200);
  r.done();
});
