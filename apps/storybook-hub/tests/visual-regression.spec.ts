import { test, expect, type Page } from "@playwright/test";
import { modalContainer, setTheme, settle, type Theme } from "./helpers";

interface PrimitiveTarget {
  name: string;
  slug: string;
  view: string;
  locator: string;
  open?: (page: Page) => Promise<void>;
}

const PRIMITIVES: PrimitiveTarget[] = [
  {
    name: "Button",
    slug: "button",
    view: "button",
    locator: "#button-canvas",
  },
  {
    name: "Input",
    slug: "input",
    view: "input",
    locator: "#view-input .canvas",
  },
  {
    name: "Modal",
    slug: "modal",
    view: "modal",
    locator: `${modalContainer} .joy-modal`,
    open: async (page) => {
      await page.locator('#view-modal [onclick="openDemoModal()"]').click();
      await expect(page.locator(`${modalContainer} .joy-modal`)).toBeVisible();
      await settle(page, modalContainer);
    },
  },
  {
    name: "Drawer",
    slug: "drawer",
    view: "drawer",
    locator: "#demo-drawer-container .joy-drawer",
    open: async (page) => {
      await page
        .locator("#view-drawer [onclick=\"openDemoDrawer('right')\"]")
        .click();
      await expect(
        page.locator("#demo-drawer-container .joy-drawer"),
      ).toBeVisible();
      await settle(page, "#demo-drawer-container");
    },
  },
  {
    name: "CommandPalette",
    slug: "command-palette",
    view: "modal",
    locator: "#demo-command-palette-container .joy-command-palette",
    open: async (page) => {
      await page
        .locator('#view-modal [onclick="openDemoCommandPalette()"]')
        .click();
      await expect(
        page.locator("#demo-command-palette-container .joy-command-palette"),
      ).toBeVisible();
      await settle(page, "#demo-command-palette-container");
    },
  },
  {
    name: "DatePicker",
    slug: "date-picker",
    view: "date-picker",
    locator: "#demo-single-calendar-popover",
    open: async (page) => {
      await page.locator("#demo-date-picker-wrap").click();
      await expect(page.locator("#demo-single-calendar-popover")).toBeVisible();
      await settle(page, "#view-date-picker");
    },
  },
  {
    name: "Popconfirm",
    slug: "popconfirm",
    view: "modal",
    locator: "#hub-popconfirm-modal",
    open: async (page) => {
      await page.locator('#view-modal [onclick="openDemoModal()"]').click();
      await expect(page.locator(`${modalContainer} .joy-modal`)).toBeVisible();
      await settle(page, modalContainer);
      await page
        .locator(`${modalContainer} .joy-popconfirm__trigger button`)
        .click();
      await expect(page.locator("#hub-popconfirm-modal")).toBeVisible();
      await settle(page, modalContainer);
    },
  },
  {
    name: "Tabs",
    slug: "tabs",
    view: "tabs",
    locator: "#view-tabs .joy-tabs-container",
  },
  {
    name: "Table",
    slug: "table",
    view: "table",
    locator: "#view-table .joy-table-container",
  },
  {
    name: "Segmented",
    slug: "segmented",
    view: "primitives",
    locator: "#demo-segmented",
  },
];

const THEMES: Theme[] = ["light", "dark"];

const VIEWPORTS: Record<string, { width: number; height: number }> = {
  "desktop-chrome": { width: 1440, height: 900 },
  "mobile-chrome": { width: 390, height: 844 },
};

test.describe("Visual regression gate (top 10 shared primitives)", () => {
  for (const primitive of PRIMITIVES) {
    for (const theme of THEMES) {
      test(`${primitive.name} (${theme}) matches deterministic baseline`, async ({
        page,
      }, testInfo) => {
        const viewport = VIEWPORTS[testInfo.project.name];
        if (viewport) {
          await page.setViewportSize(viewport);
        }

        await page.goto(`/#${primitive.view}`);
        await expect(page.locator(`#view-${primitive.view}`)).toHaveClass(
          /active/,
        );

        await setTheme(page, theme);

        if (primitive.open) {
          await primitive.open(page);
        }

        await page.evaluate(async () => {
          await document.fonts.ready;
        });

        await settle(page);

        const target = page.locator(primitive.locator);
        await expect(target).toBeVisible();
        if (!primitive.open) {
          await target.scrollIntoViewIfNeeded();
          await settle(page);
        }

        await expect(target).toHaveScreenshot(
          `${primitive.slug}-${theme}.png`,
          {
            animations: "disabled",
            caret: "hide",
            maxDiffPixelRatio: 0.01,
          },
        );
      });
    }
  }
});
