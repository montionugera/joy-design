import test from "node:test";
import assert from "node:assert";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { loadComponent, requireFromHere } =
  await import("../helpers/load-tsx.js");
const { createElement: h, act } = requireFromHere("react");
const { createRoot } = requireFromHere("react-dom/client");

const { Modal } = loadComponent("Modal");
const { Drawer } = loadComponent("Drawer");
const { Popconfirm } = loadComponent("Popconfirm");
const { CommandPalette } = loadComponent("CommandPalette");
const { ThinkingDots } = loadComponent("ThinkingDots");
const { Table } = loadComponent("Table");
const { MetricTile } = loadComponent("MetricTile");
const { Statistic } = loadComponent("Statistic");

const setReducedMotion = (reduced) => {
  window.matchMedia = (query) => ({
    matches: reduced && query.includes("prefers-reduced-motion"),
  });
};

async function render(element) {
  const target = document.createElement("div");
  document.body.append(target);
  const root = createRoot(target);
  await act(async () => root.render(element));
  return {
    target,
    rerender: (next) => act(async () => root.render(next)),
    done: async () => {
      await act(async () => root.unmount());
      target.remove();
    },
  };
}

const wait = (ms) =>
  act(async () => new Promise((resolve) => setTimeout(resolve, ms)));

const cases = [
  [
    "Modal",
    (open) => h(Modal, { open, title: "t" }, "body"),
    ".joy-modal-backdrop",
    ".joy-modal",
  ],
  [
    "Drawer",
    (open) => h(Drawer, { open, title: "t" }, "body"),
    ".joy-drawer-backdrop",
    ".joy-drawer",
  ],
  [
    "CommandPalette",
    (open) => h(CommandPalette, { open, items: [] }),
    ".joy-command-palette-backdrop",
    ".joy-command-palette",
  ],
  [
    "Popconfirm",
    (open) => h(Popconfirm, { open }, h("button", null, "go")),
    ".joy-popconfirm__panel",
    ".joy-popconfirm__panel",
  ],
];

for (const [name, make, outerSel, surfaceSel] of cases) {
  test(`react ${name}: lingers with data-state=closed and inert, then unmounts after the 140ms exit`, async () => {
    setReducedMotion(false);
    const r = await render(make(true));
    assert.strictEqual(
      r.target.querySelector(outerSel).getAttribute("data-state"),
      "open",
    );
    assert.strictEqual(
      r.target.querySelector(surfaceSel).getAttribute("data-state"),
      "open",
    );
    await r.rerender(make(false));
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
    await r.done();
  });

  test(`react ${name}: re-opening during the exit cancels the old exit timer`, async () => {
    setReducedMotion(false);
    const r = await render(make(true));
    await r.rerender(make(false));
    await wait(60);
    await r.rerender(make(true));
    assert.strictEqual(
      r.target.querySelector(outerSel).getAttribute("data-state"),
      "open",
    );
    assert.ok(!r.target.querySelector(outerSel).hasAttribute("inert"));
    await r.rerender(make(false));
    await wait(100);
    const outer = r.target.querySelector(outerSel);
    assert.ok(
      outer,
      "a leaked first timer would have unmounted it 80ms into the second exit",
    );
    assert.strictEqual(outer.getAttribute("data-state"), "closed");
    await wait(150);
    assert.strictEqual(r.target.querySelector(outerSel), null);
    await r.done();
  });

  test(`react ${name}: unmounts at once under prefers-reduced-motion`, async () => {
    setReducedMotion(true);
    const r = await render(make(true));
    await r.rerender(make(false));
    assert.strictEqual(r.target.querySelector(outerSel), null);
    await r.done();
    setReducedMotion(false);
  });
}

test("react ThinkingDots: status role, polite, three hidden dots, label and size class", async () => {
  const r = await render(
    h(ThinkingDots, { size: "md", label: "Working", className: "x" }),
  );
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
  await r.done();

  const d = await render(h(ThinkingDots));
  const def = d.target.querySelector(".joy-thinking-dots");
  assert.ok(def.classList.contains("joy-thinking-dots--sm"));
  assert.strictEqual(def.textContent, "Thinking...");
  await d.done();
});

test("react Table, MetricTile and Statistic carry joy-tabular-nums", async () => {
  const table = await render(
    h(Table, { columns: [{ key: "a", title: "A" }], data: [{ a: 1 }] }),
  );
  assert.ok(
    table.target.querySelector("table").classList.contains("joy-tabular-nums"),
  );
  await table.done();
  const tile = await render(h(MetricTile, { title: "t", value: "1" }));
  assert.ok(
    tile.target
      .querySelector(".joy-metric-tile")
      .classList.contains("joy-tabular-nums"),
  );
  await tile.done();
  const stat = await render(h(Statistic, { title: "t", value: 1 }));
  assert.ok(
    stat.target
      .querySelector(".joy-statistic")
      .classList.contains("joy-tabular-nums"),
  );
  await stat.done();
});

test("react Modal: Escape while the dialog is exiting does not call onClose again", async () => {
  setReducedMotion(false);
  let closed = 0;
  const modal = (open) =>
    h(Modal, { open, title: "t", onClose: () => closed++ }, "body");
  const r = await render(modal(true));
  await r.rerender(modal(false));
  await act(async () =>
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  assert.strictEqual(closed, 0);
  await wait(200);
  await r.done();
});
