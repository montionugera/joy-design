import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { modalContainer, setTheme, settle, type Theme } from "./helpers";

// F-102: WCAG 2.2 AA gate. Zero critical/serious axe violations on the key surfaces, light + dark,
// at the desktop and phone projects of playwright.config.ts.

const TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"];

interface Surface {
  name: string;
  view: string;
  scope: string;
  open?: (page: Page) => Promise<void>;
}

const surfaces: Surface[] = [
  { name: "Button", view: "button", scope: "#view-button" },
  { name: "Input", view: "input", scope: "#view-input" },
  { name: "Select", view: "select", scope: "#view-select" },
  { name: "Tabs", view: "tabs", scope: "#view-tabs" },
  { name: "Dropdown", view: "dropdown", scope: "#view-dropdown" },
  { name: "DatePicker", view: "date-picker", scope: "#view-date-picker" },
  // F-108: the 12 eyes x 6 moods YojiRig grid, plus the labelled rigs with their bubble / zZ / sparkles.
  { name: "YojiRig", view: "mascots", scope: "#hub-yoji-rig" },
  { name: "YojiRig plush", view: "mascots", scope: "#hub-yoji-plush" },
  {
    name: "DatePicker calendar",
    view: "date-picker",
    scope: "#demo-single-calendar-popover",
    open: async (page) => {
      await page.locator("#demo-date-picker-wrap").click();
      await expect(page.locator("#demo-single-calendar-popover")).toBeVisible();
    },
  },
  {
    name: "Select native chevron",
    view: "select",
    scope: "#demo-order-select",
  },
  { name: "Cascader (closed)", view: "select", scope: "#demo-cascader" },
  {
    name: "Cascader (open)",
    view: "select",
    scope: "#demo-cascader",
    open: async (page) => {
      await page.locator("#demo-cascader .joy-cascader__control").click();
      await expect(page.locator("#demo-cascader-panel")).toBeVisible();
    },
  },
  { name: "TreeSelect (closed)", view: "select", scope: "#demo-treeselect" },
  {
    name: "TreeSelect (open)",
    view: "select",
    scope: "#demo-treeselect",
    open: async (page) => {
      await page
        .locator("#demo-treeselect .joy-treeselect__control")
        .click({ position: { x: 10, y: 10 } });
      await expect(page.locator("#demo-treeselect-panel")).toBeVisible();
    },
  },
  {
    name: "TimePicker (closed)",
    view: "forms",
    scope: "#view-forms .joy-time-picker",
  },
  {
    name: "TimePicker (open)",
    view: "forms",
    scope: "#view-forms .joy-time-picker",
    open: async (page) => {
      await page.locator("#demo-time-input").click();
      await expect(page.locator("#demo-time-panel")).toBeVisible();
    },
  },
  {
    name: "Modal",
    view: "modal",
    scope: modalContainer,
    open: async (page) => {
      await page.locator('#view-modal [onclick="openDemoModal()"]').click();
      await expect(page.locator(`${modalContainer} .joy-modal`)).toBeVisible();
    },
  },
  {
    name: "Popconfirm",
    view: "modal",
    scope: modalContainer,
    open: async (page) => {
      await page.locator('#view-modal [onclick="openDemoModal()"]').click();
      await settle(page, modalContainer);
      await page
        .locator(`${modalContainer} .joy-popconfirm__trigger button`)
        .click();
      await expect(page.locator("#hub-popconfirm-modal")).toBeVisible();
    },
  },
  {
    name: "Drawer",
    view: "drawer",
    scope: "#demo-drawer-container",
    open: async (page) => {
      await page
        .locator("#view-drawer [onclick=\"openDemoDrawer('right')\"]")
        .click();
      await expect(
        page.locator("#demo-drawer-container .joy-drawer"),
      ).toBeVisible();
    },
  },
  {
    name: "CommandPalette",
    view: "modal",
    scope: "#demo-command-palette-container",
    open: async (page) => {
      await page
        .locator('#view-modal [onclick="openDemoCommandPalette()"]')
        .click();
      await expect(
        page.locator("#demo-command-palette-container .joy-command-palette"),
      ).toBeVisible();
      await expect(page.locator(".joy-command-palette__input")).toBeFocused();
    },
  },
];

const themes: Theme[] = ["light", "dark"];

for (const surface of surfaces) {
  for (const theme of themes) {
    test(`${surface.name} (${theme}) has no critical or serious axe violations`, async ({
      page,
    }) => {
      await page.goto(`/#${surface.view}`);
      await expect(page.locator(`#view-${surface.view}`)).toHaveClass(/active/);
      await setTheme(page, theme);
      if (surface.open) await surface.open(page);
      await settle(page);

      const { violations } = await new AxeBuilder({ page })
        .include(surface.scope)
        .withTags(TAGS)
        .analyze();
      const blocking = violations
        .filter((v) => v.impact === "critical" || v.impact === "serious")
        .map(
          (v) =>
            `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(" ")} [${n.failureSummary?.replace(/\s+/g, " ")}]`).join(", ")}`,
        );
      expect(blocking).toEqual([]);
    });
  }
}

// F-119: picker demos mirror contract C2 (Clear / tag-remove are siblings of the combobox, which is named).
const pickerDemos = [
  { name: "Cascader", view: "select", scope: "#demo-cascader" },
  { name: "TreeSelect", view: "select", scope: "#demo-treeselect" },
  { name: "TimePicker", view: "forms", scope: "#view-forms .joy-time-picker" },
];

for (const demo of pickerDemos) {
  for (const theme of themes) {
    test(`F-119: ${demo.name} demo has no nested-interactive or unnamed combobox (${theme})`, async ({
      page,
    }) => {
      await page.goto(`/#${demo.view}`);
      await expect(page.locator(`#view-${demo.view}`)).toHaveClass(/active/);
      await setTheme(page, theme);
      await settle(page);
      const { violations } = await new AxeBuilder({ page })
        .include(demo.scope)
        .withRules(["nested-interactive", "aria-input-field-name"])
        .analyze();
      expect(violations.map((v) => v.id)).toEqual([]);
    });
  }
}

test("CommandPalette demo: Tab stays inside, Escape closes and returns focus to the opener", async ({
  page,
}) => {
  await page.goto("/#modal");
  const opener = page.locator(
    '#view-modal [onclick="openDemoCommandPalette()"]',
  );
  await opener.click();
  const palette = page.locator(
    "#demo-command-palette-container .joy-command-palette",
  );
  await expect(palette).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("Tab");
    expect(
      await palette.evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(palette).toBeHidden();
  await expect(opener).toBeFocused();
});
