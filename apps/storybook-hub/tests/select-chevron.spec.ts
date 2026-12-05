import { test, expect } from "@playwright/test";
import { setTheme, settle, type Theme } from "./helpers";

// F-116: native .joy-select chevron must be a themed data-URI stroke with >= 3:1 contrast on the control background.

const luminance = ([r, g, b]: number[]) => {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};
const ratio = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const hex = (h: string) =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

for (const theme of ["light", "dark"] as Theme[]) {
  test(`native .joy-select chevron is legible (${theme})`, async ({ page }) => {
    await page.goto("/#select");
    await setTheme(page, theme);
    await settle(page);
    const { image, background } = await page
      .locator("#demo-order-select")
      .evaluate((el) => {
        const image = getComputedStyle(el).backgroundImage;
        let node: Element | null = el;
        let background = "rgba(0, 0, 0, 0)";
        while (node) {
          background = getComputedStyle(node).backgroundColor;
          if (
            !/rgba\(.*,\s*0\)$/.test(background) &&
            background !== "transparent"
          )
            break;
          node = node.parentElement;
        }
        return { image, background };
      });
    expect(image).toContain("data:image/svg+xml");
    expect(image).not.toContain("currentColor");
    const stroke = decodeURIComponent(image).match(
      /stroke=['"](#[0-9a-fA-F]{6})['"]/,
    )?.[1];
    expect(stroke, image).toBeTruthy();
    const bg = background
      .match(/\d+(\.\d+)?/g)!
      .slice(0, 3)
      .map(Number);
    const r = ratio(hex(stroke!), bg);
    console.log(
      `chevron ${theme}: stroke ${stroke} on rgb(${bg}) = ${r.toFixed(2)}:1`,
    );
    expect(r).toBeGreaterThanOrEqual(3);
  });
}
