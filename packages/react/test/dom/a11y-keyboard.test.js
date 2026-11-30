// F-102 (WCAG 2.2 AA P0): keyboard and focus behaviour in a real DOM. Runs under `node --conditions=browser`.
import test from "node:test";
import assert from "node:assert";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { loadComponent, requireFromHere } =
  await import("../helpers/load-tsx.js");
const { createElement: h, act } = requireFromHere("react");
const { createRoot } = requireFromHere("react-dom/client");

const { CommandPalette } = loadComponent("CommandPalette");
const { Modal } = loadComponent("Modal");
const { DatePicker } = loadComponent("DatePicker");
const { DateRangePicker } = loadComponent("DateRangePicker");
const { Popconfirm } = loadComponent("Popconfirm");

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

const press = (el, key, init = {}) =>
  act(async () =>
    el.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    ),
  );

// Reduced motion: no 140ms exit (overlay-motion.ts), so a closed overlay leaves the DOM at once.
window.matchMedia = (query) => ({
  matches: query.includes("prefers-reduced-motion"),
});

const items = [
  { id: "a", label: "Alpha" },
  { id: "b", label: "Beta" },
];

test("react CommandPalette: focus moves in, Tab wraps, scroll locks, Escape closes, focus returns to the opener", async () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  let closed = 0;
  const palette = (open) =>
    h(CommandPalette, { open, items, onClose: () => closed++ });
  const r = await render(palette(true));
  const dialog = r.target.querySelector('[role="dialog"]');
  assert.strictEqual(
    document.activeElement,
    dialog.querySelector(".joy-command-palette__input"),
    "search input focused",
  );
  assert.strictEqual(
    document.body.style.overflow,
    "hidden",
    "body scroll locked",
  );

  const options = dialog.querySelectorAll('[role="option"]');
  options[options.length - 1].focus();
  await press(document.activeElement, "Tab");
  assert.strictEqual(
    document.activeElement,
    dialog.querySelector(".joy-command-palette__input"),
    "Tab from the last item wraps",
  );
  await press(document.activeElement, "Tab", { shiftKey: true });
  assert.strictEqual(
    document.activeElement,
    options[options.length - 1],
    "Shift+Tab from the first wraps back",
  );

  await press(document.activeElement, "Escape");
  assert.strictEqual(closed, 1, "Escape asks to close");
  await r.rerender(palette(false));
  assert.strictEqual(
    document.activeElement,
    opener,
    "focus back on the opener",
  );
  assert.strictEqual(document.body.style.overflow, "", "scroll lock released");
  await r.done();
  opener.remove();
});

test("react CommandPalette: Escape closes only the topmost dialog", async () => {
  let paletteClosed = 0;
  let modalClosed = 0;
  const r = await render(
    h(
      "div",
      null,
      h(CommandPalette, { open: true, items, onClose: () => paletteClosed++ }),
      h(
        Modal,
        { open: true, title: "On top", onClose: () => modalClosed++ },
        "body",
      ),
    ),
  );
  await press(document.activeElement, "Escape");
  assert.deepStrictEqual([modalClosed, paletteClosed], [1, 0]);
  await r.done();
});

test("react DatePicker: opens on the selected day, arrow/Page keys move focus across months, Escape returns focus to the input", async () => {
  const r = await render(h(DatePicker, { defaultValue: "2026-01-31" }));
  const input = r.target.querySelector(".joy-date-picker__input");
  input.focus();
  await press(input, "Enter");
  const panel = r.target.querySelector(".joy-calendar-overlay");
  assert.ok(panel, "calendar open");
  await act(async () => {});
  assert.strictEqual(
    document.activeElement.dataset.date,
    "2026-01-31",
    "selected day focused",
  );
  assert.strictEqual(
    panel.querySelectorAll('[role="gridcell"][tabindex="0"]').length,
    1,
    "one roving tab stop",
  );
  const rows = panel.querySelectorAll('[role="grid"] > [role="row"]');
  assert.strictEqual(rows.length, 7, "header row + 6 weeks");
  assert.deepStrictEqual(
    [...rows].map((r) => r.children.length),
    [7, 7, 7, 7, 7, 7, 7],
  );

  await press(document.activeElement, "ArrowRight");
  assert.strictEqual(document.activeElement.dataset.date, "2026-02-01");
  assert.match(
    panel.querySelector(".joy-calendar__title").textContent,
    /February/,
    "view follows focus",
  );
  await press(document.activeElement, "ArrowUp");
  assert.strictEqual(document.activeElement.dataset.date, "2026-01-25");
  await press(document.activeElement, "End");
  assert.strictEqual(document.activeElement.dataset.date, "2026-01-31");
  await press(document.activeElement, "PageDown");
  assert.strictEqual(document.activeElement.dataset.date, "2026-02-28");

  const today = panel.querySelector(".joy-calendar__action-btn");
  today.focus();
  await press(today, "Tab");
  assert.strictEqual(
    document.activeElement,
    panel.querySelector('[aria-label="Previous Year"]'),
    "Tab wraps inside the calendar",
  );

  await press(document.activeElement, "Escape");
  assert.strictEqual(
    r.target.querySelector(".joy-calendar-overlay"),
    null,
    "closed",
  );
  assert.strictEqual(document.activeElement, input, "focus back on the input");
  await r.done();
});

test("react DatePicker: a disabled day stays focusable for navigation but cannot be picked", async () => {
  const picked = [];
  const r = await render(
    h(DatePicker, {
      defaultValue: "2026-01-14",
      blackoutDates: ["2026-01-15"],
      onChange: (d) => picked.push(d),
    }),
  );
  const input = r.target.querySelector(".joy-date-picker__input");
  input.focus();
  await press(input, "Enter");
  await act(async () => {});
  await press(document.activeElement, "ArrowRight");
  assert.strictEqual(document.activeElement.dataset.date, "2026-01-15");
  assert.strictEqual(
    document.activeElement.getAttribute("aria-disabled"),
    "true",
  );
  await act(async () => document.activeElement.click());
  assert.deepStrictEqual(picked, []);
  await r.done();
});

test("react DateRangePicker: Enter on an input opens the calendar", async () => {
  const r = await render(h(DateRangePicker, {}));
  const [start] = r.target.querySelectorAll(".joy-date-range-picker__input");
  assert.strictEqual(
    r.target.querySelector(".joy-date-range-picker").getAttribute("role"),
    "presentation",
  );
  await press(start, "Enter");
  assert.ok(r.target.querySelector(".joy-calendar-overlay"), "calendar open");
  await r.done();
});

test("react Popconfirm: a text-only trigger becomes a keyboard button; Escape closes and returns focus to it", async () => {
  const r = await render(h(Popconfirm, { title: "Delete?" }, "Delete"));
  const trigger = r.target.querySelector(".joy-popconfirm__trigger");
  assert.strictEqual(trigger.getAttribute("role"), "button");
  assert.strictEqual(trigger.getAttribute("tabindex"), "0");
  trigger.focus();
  await press(trigger, "Enter");
  assert.ok(r.target.querySelector('[role="alertdialog"]'), "opened by Enter");
  assert.strictEqual(trigger.getAttribute("aria-expanded"), "true");
  assert.ok(
    r.target
      .querySelector('[role="alertdialog"]')
      .contains(document.activeElement),
    "focus moved into the panel",
  );
  await press(document.activeElement, "Escape");
  assert.strictEqual(
    r.target.querySelector('[role="alertdialog"]'),
    null,
    "closed by Escape",
  );
  assert.strictEqual(
    document.activeElement,
    trigger,
    "focus back on the trigger",
  );
  await r.done();
});

test("react Popconfirm: Tab and Shift+Tab wrap inside the alertdialog", async () => {
  const r = await render(h(Popconfirm, { title: "Delete?" }, "Delete"));
  const trigger = r.target.querySelector(".joy-popconfirm__trigger");
  trigger.focus();
  await press(trigger, "Enter");
  const [cancel, confirm] = r.target.querySelectorAll(
    ".joy-popconfirm__buttons button",
  );
  for (const b of [cancel, confirm])
    Object.defineProperty(b, "offsetParent", { get: () => b.parentNode });
  confirm.focus();
  await press(confirm, "Tab");
  assert.ok(document.activeElement === cancel, "Tab wraps to first");
  await press(cancel, "Tab", { shiftKey: true });
  assert.ok(document.activeElement === confirm, "Shift+Tab wraps to last");
  await r.done();
});

test("react Popconfirm: a trigger with its own button keeps the wrapper non-interactive", async () => {
  const r = await render(
    h(Popconfirm, null, h("button", { type: "button" }, "Delete")),
  );
  const trigger = r.target.querySelector(".joy-popconfirm__trigger");
  assert.strictEqual(trigger.getAttribute("role"), null);
  assert.strictEqual(trigger.getAttribute("tabindex"), null);
  await r.done();
});

test("react DatePicker: month buttons keep one roving stop and reopening focuses the selected day", async () => {
  const r = await render(h(DatePicker, { defaultValue: "2026-01-14" }));
  const input = r.target.querySelector(".joy-date-picker__input");
  input.focus();
  await press(input, "Enter");
  await act(async () => {});
  await act(async () =>
    r.target.querySelector('[aria-label="Next Month"]').click(),
  );
  const stops = r.target.querySelectorAll('[role="gridcell"][tabindex="0"]');
  assert.deepStrictEqual(
    [...stops].map((c) => c.dataset.date),
    ["2026-02-14"],
  );
  await press(document.activeElement, "Escape");
  await press(input, "Enter");
  await act(async () => {});
  assert.strictEqual(document.activeElement.dataset.date, "2026-01-14");
  await r.done();
});

test("react DateRangePicker: Escape inside the panel closes it and returns focus to the input", async () => {
  const r = await render(h(DateRangePicker, {}));
  const [start] = r.target.querySelectorAll(".joy-date-range-picker__input");
  start.focus();
  await press(start, "Enter");
  const cell = r.target.querySelector(
    '.joy-calendar-overlay [role="gridcell"]',
  );
  cell.focus();
  await press(cell, "Escape");
  assert.strictEqual(
    r.target.querySelector(".joy-calendar-overlay"),
    null,
    "closed",
  );
  assert.strictEqual(document.activeElement, start);
  await r.done();
});

test("react DateRangePicker: the overlay is attached (outside pointerdown closes the calendar)", async () => {
  const r = await render(h(DateRangePicker, {}));
  const [start] = r.target.querySelectorAll(".joy-date-range-picker__input");
  await press(start, "Enter");
  assert.ok(
    r.target.querySelector(".joy-calendar-overlay.joy-overlay"),
    "positioned by openOverlay",
  );
  await act(async () =>
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })),
  );
  assert.strictEqual(r.target.querySelector(".joy-calendar-overlay"), null);
  await r.done();
});
