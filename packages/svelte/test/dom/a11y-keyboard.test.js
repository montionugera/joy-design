// F-102 (WCAG 2.2 AA P0): keyboard and focus behaviour in a real DOM. Runs under `node --conditions=browser`.
import test from "node:test";
import assert from "node:assert";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
globalThis.__svelteCompile = "client";
const { registerSvelteHooks } = await import("../helpers/svelte-hooks.js");
registerSvelteHooks();

const { mount, unmount, flushSync, tick, createRawSnippet } =
  await import("svelte");
const load = async (name) =>
  (await import(`../../src/lib/${name}.svelte`)).default;
const CommandPalette = await load("CommandPalette");
const Modal = await load("Modal");
const DatePicker = await load("DatePicker");
const DateRangePicker = await load("DateRangePicker");
const Popconfirm = await load("Popconfirm");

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

const press = async (el, key, init = {}) => {
  el.dispatchEvent(
    new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
      ...init,
    }),
  );
  await settle();
};

// Reduced motion: no 140ms exit (overlay-motion.ts), so a closed overlay leaves the DOM at once.
window.matchMedia = (query) => ({
  matches: query.includes("prefers-reduced-motion"),
});

const snippet = (html) => createRawSnippet(() => ({ render: () => html }));

const items = [
  { id: "a", label: "Alpha" },
  { id: "b", label: "Beta" },
];

test("svelte CommandPalette: focus moves in, Tab wraps, scroll locks, Escape closes, focus returns to the opener", async () => {
  const opener = document.createElement("button");
  document.body.append(opener);
  opener.focus();
  let closed = 0;
  const r = render(CommandPalette, {
    open: true,
    items,
    onclose: () => closed++,
  });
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
  r.done();
  assert.strictEqual(
    document.activeElement,
    opener,
    "focus back on the opener",
  );
  assert.strictEqual(document.body.style.overflow, "", "scroll lock released");
  opener.remove();
});

test("svelte CommandPalette: Escape closes only the topmost dialog", async () => {
  let paletteClosed = 0;
  let modalClosed = 0;
  const palette = render(CommandPalette, {
    open: true,
    items,
    onclose: () => paletteClosed++,
  });
  const modal = render(Modal, {
    open: true,
    title: "On top",
    onclose: () => modalClosed++,
    children: snippet("<p>body</p>"),
  });
  await press(document.activeElement, "Escape");
  assert.deepStrictEqual([modalClosed, paletteClosed], [1, 0]);
  modal.done();
  palette.done();
});

test("svelte DatePicker: opens on the selected day, arrow/Page keys move focus across months, Escape returns focus to the input", async () => {
  const r = render(DatePicker, { value: "2026-01-31" });
  const input = r.target.querySelector(".joy-date-picker__input");
  input.focus();
  await press(input, "Enter");
  const panel = r.target.querySelector(".joy-calendar-overlay");
  assert.ok(panel, "calendar open");
  await settle();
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
  r.done();
});

test("svelte DatePicker: a disabled day stays focusable for navigation but cannot be picked", async () => {
  const picked = [];
  const r = render(DatePicker, {
    value: "2026-01-14",
    blackoutDates: ["2026-01-15"],
    onchange: (d) => picked.push(d),
  });
  const input = r.target.querySelector(".joy-date-picker__input");
  input.focus();
  await press(input, "Enter");
  await settle();
  await press(document.activeElement, "ArrowRight");
  assert.strictEqual(document.activeElement.dataset.date, "2026-01-15");
  assert.strictEqual(
    document.activeElement.getAttribute("aria-disabled"),
    "true",
  );
  document.activeElement.click();
  await settle();
  assert.deepStrictEqual(picked, []);
  r.done();
});

test("svelte DateRangePicker: Enter on an input opens the calendar", async () => {
  const r = render(DateRangePicker, {});
  const [start] = r.target.querySelectorAll(".joy-date-range-picker__input");
  await press(start, "Enter");
  assert.ok(r.target.querySelector(".joy-calendar-overlay"), "calendar open");
  r.done();
});

test("svelte Popconfirm: a text-only trigger becomes a keyboard button; Escape closes and returns focus to it", async () => {
  const r = render(Popconfirm, {
    title: "Delete?",
    children: snippet("<span>Delete</span>"),
  });
  await settle();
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
  r.done();
});

test("svelte Popconfirm: a trigger with its own button keeps the wrapper non-interactive", async () => {
  const r = render(Popconfirm, {
    children: snippet('<button type="button">Delete</button>'),
  });
  await settle();
  const trigger = r.target.querySelector(".joy-popconfirm__trigger");
  assert.strictEqual(trigger.getAttribute("role"), null);
  assert.strictEqual(trigger.getAttribute("tabindex"), null);
  r.done();
});

test("svelte DatePicker: month buttons keep one roving stop and reopening focuses the selected day", async () => {
  const r = render(DatePicker, { value: "2026-01-14" });
  const input = r.target.querySelector(".joy-date-picker__input");
  input.focus();
  await press(input, "Enter");
  await settle();
  r.target.querySelector('[aria-label="Next Month"]').click();
  await settle();
  const stops = r.target.querySelectorAll('[role="gridcell"][tabindex="0"]');
  assert.deepStrictEqual(
    [...stops].map((c) => c.dataset.date),
    ["2026-02-14"],
  );
  await press(document.activeElement, "Escape");
  await press(input, "Enter");
  await settle();
  assert.strictEqual(document.activeElement.dataset.date, "2026-01-14");
  r.done();
});

test("svelte DateRangePicker: Escape inside the panel closes it and returns focus to the input", async () => {
  const r = render(DateRangePicker, {});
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
  assert.ok(
    document.activeElement === start,
    `focus on start input, got ${document.activeElement?.outerHTML.slice(0, 80)}`,
  );
  r.done();
});

test("svelte DateRangePicker: the overlay is attached (outside pointerdown closes the calendar)", async () => {
  const r = render(DateRangePicker, {});
  const [start] = r.target.querySelectorAll(".joy-date-range-picker__input");
  await press(start, "Enter");
  assert.ok(
    r.target.querySelector(".joy-calendar-overlay.joy-overlay"),
    "positioned by openOverlay",
  );
  document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  await settle();
  assert.strictEqual(r.target.querySelector(".joy-calendar-overlay"), null);
  r.done();
});

const openDatePicker = async (props) => {
  const r = render(DatePicker, props);
  const input = r.target.querySelector(".joy-date-picker__input");
  input.focus();
  await press(input, "Enter");
  await settle();
  return { r, input };
};

test("svelte DatePicker: ArrowLeft/ArrowDown/Home/PageUp/Shift+PageDown move the roving focus", async () => {
  const { r } = await openDatePicker({ value: "2026-03-18" });
  const at = () => document.activeElement.dataset.date;
  await press(document.activeElement, "ArrowLeft");
  assert.strictEqual(at(), "2026-03-17");
  await press(document.activeElement, "ArrowDown");
  assert.strictEqual(at(), "2026-03-24");
  await press(document.activeElement, "Home");
  assert.strictEqual(at(), "2026-03-22");
  await press(document.activeElement, "PageUp");
  assert.strictEqual(at(), "2026-02-22");
  await press(document.activeElement, "PageDown", { shiftKey: true });
  assert.strictEqual(at(), "2027-02-22");
  r.done();
});

for (const key of ["Enter", " "]) {
  test(`svelte DatePicker: ${JSON.stringify(key)} on a focused native day button picks it, closes and refocuses the input`, async () => {
    const picked = [];
    const { r, input } = await openDatePicker({
      value: "2026-03-18",
      onchange: (d) => picked.push(d),
    });
    await press(document.activeElement, "ArrowRight");
    const cell = document.activeElement;
    assert.strictEqual(cell.dataset.date, "2026-03-19");
    const down = new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
    });
    cell.dispatchEvent(down);
    assert.strictEqual(
      cell.tagName,
      "BUTTON",
      "native button activates on Enter/Space",
    );
    assert.ok(!down.defaultPrevented, "grid leaves native activation alone");
    cell.click();
    await settle();
    assert.deepStrictEqual(picked, ["2026-03-19"]);
    assert.strictEqual(r.target.querySelector(".joy-calendar-overlay"), null);
    assert.strictEqual(document.activeElement, input);
    r.done();
  });
}

test("svelte DatePicker: Space on the input opens, Escape on the focused cell closes and restores the input", async () => {
  const r = render(DatePicker, { value: "2026-03-18" });
  const input = r.target.querySelector(".joy-date-picker__input");
  input.focus();
  await press(input, " ");
  assert.ok(r.target.querySelector(".joy-calendar-overlay"), "opened by Space");
  const cell = document.activeElement;
  assert.ok(cell.dataset.date, "focus moved to a day cell");
  await press(cell, "Escape");
  assert.strictEqual(r.target.querySelector(".joy-calendar-overlay"), null);
  assert.strictEqual(document.activeElement, input);
  r.done();
});

const openPopconfirm = async (props = {}) => {
  const r = render(Popconfirm, {
    children: snippet("<span>Delete</span>"),
    ...props,
  });
  await settle();
  const trigger = r.target.querySelector(".joy-popconfirm__trigger");
  trigger.focus();
  return { r, trigger };
};

test("svelte Popconfirm: Space on the trigger opens it", async () => {
  const { r, trigger } = await openPopconfirm();
  await press(trigger, " ");
  assert.strictEqual(trigger.getAttribute("aria-expanded"), "true");
  r.done();
});

test("svelte Popconfirm: Tab and Shift+Tab wrap inside the alertdialog", async () => {
  const { r, trigger } = await openPopconfirm();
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
  r.done();
});

for (const [name, index, cb] of [
  ["cancel", 0, "oncancel"],
  ["confirm", 1, "onconfirm"],
]) {
  test(`svelte Popconfirm: ${name} closes, fires ${cb} once and restores focus to the trigger`, async () => {
    let calls = 0;
    const { r, trigger } = await openPopconfirm({ [cb]: () => calls++ });
    await press(trigger, "Enter");
    r.target.querySelectorAll(".joy-popconfirm__buttons button")[index].click();
    await settle();
    assert.strictEqual(calls, 1);
    assert.strictEqual(r.target.querySelector('[role="alertdialog"]'), null);
    assert.strictEqual(document.activeElement, trigger);
    r.done();
  });
}

test("svelte Popconfirm: an outside pointerdown closes it and restores focus to the trigger", async () => {
  const { r, trigger } = await openPopconfirm();
  await press(trigger, "Enter");
  document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
  await settle();
  assert.strictEqual(r.target.querySelector('[role="alertdialog"]'), null);
  assert.strictEqual(document.activeElement, trigger);
  r.done();
});
