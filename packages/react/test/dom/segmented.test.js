// F-107: SegmentedControl sunken track + sliding thumb. The svelte twin asserts the same MARKUP literal.
import test from "node:test";
import assert from "node:assert";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { loadComponent, requireFromHere } =
  await import("../helpers/load-tsx.js");
const { createElement: h, act } = requireFromHere("react");
const { createRoot } = requireFromHere("react-dom/client");
const { Segmented } = loadComponent("Segmented");

async function render(element) {
  const target = document.createElement("div");
  document.body.append(target);
  const root = createRoot(target);
  await act(async () => root.render(element));
  return {
    root: target.firstElementChild,
    done: async () => {
      await act(async () => root.unmount());
      target.remove();
    },
  };
}

const press = (el, key) =>
  act(async () =>
    el.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    ),
  );

const describe = (el) =>
  [el, ...el.children].map((n) =>
    [
      n.tagName.toLowerCase(),
      n.className,
      n.getAttribute("role"),
      n.getAttribute("aria-checked"),
      n.getAttribute("aria-hidden"),
      n.getAttribute("tabindex"),
    ].join("|"),
  );

const MARKUP = [
  "div|joy-segmented|radiogroup|||",
  "span|joy-segmented__thumb|||true|",
  "button|joy-segmented__item joy-segmented__item--active|radio|true||0",
  "button|joy-segmented__item|radio|false||-1",
];

const thumbVars = (root) => {
  const s = root.querySelector(".joy-segmented__thumb").style;
  return [
    s.getPropertyValue("--joy-segmented-count").trim(),
    s.getPropertyValue("--joy-segmented-index").trim(),
  ];
};

test("react Segmented: sunken track, aria-hidden thumb sized and placed by CSS vars, radiogroup markup", async () => {
  const r = await render(
    h(Segmented, { options: ["EN", "ไทย"], defaultValue: "EN" }),
  );
  assert.deepStrictEqual(describe(r.root), MARKUP);
  assert.deepStrictEqual(thumbVars(r.root), ["2", "0"]);
  await r.done();
});

test("react Segmented: arrow keys move the checked option, roving tabindex, focus and the thumb together", async () => {
  const changes = [];
  const r = await render(
    h(Segmented, {
      options: ["EN", "ไทย", "JA"],
      defaultValue: "EN",
      onChange: (v) => changes.push(v),
    }),
  );
  const radios = () => [...r.root.querySelectorAll('[role="radio"]')];
  radios()[0].focus();
  await press(radios()[0], "ArrowRight");
  assert.deepStrictEqual(changes, ["ไทย"]);
  assert.strictEqual(document.activeElement, radios()[1]);
  assert.deepStrictEqual(
    radios().map((b) => b.getAttribute("aria-checked")),
    ["false", "true", "false"],
  );
  assert.deepStrictEqual(
    radios().map((b) => b.tabIndex),
    [-1, 0, -1],
  );
  assert.deepStrictEqual(thumbVars(r.root), ["3", "1"]);
  await press(radios()[1], "ArrowLeft");
  await press(radios()[0], "ArrowLeft");
  assert.deepStrictEqual(
    changes,
    ["ไทย", "EN", "JA"],
    "ArrowLeft wraps to the last option",
  );
  assert.deepStrictEqual(thumbVars(r.root), ["3", "2"]);
  await press(radios()[2], "Home");
  assert.deepStrictEqual(thumbVars(r.root), ["3", "0"]);
  await r.done();
});

test("react Segmented: no checked option renders no thumb", async () => {
  const r = await render(h(Segmented, { options: ["EN", "ไทย"] }));
  assert.strictEqual(r.root.querySelector(".joy-segmented__thumb"), null);
  await r.done();
});
