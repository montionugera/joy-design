import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test.describe("Storybook Hub Palette Preset Switcher & Bauhaus Showcase (F-049)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => {
      try {
        localStorage.clear();
      } catch (e) {}
    });
  });

  test("palette switcher defaults to classic preset", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-palette", "classic");
    const label = page.locator("#hub-palette-label");
    await expect(label).toHaveText("Joy Classic");
  });

  test("clicking palette toggle opens dropdown with all 5 curated presets", async ({
    page,
  }) => {
    await page.goto("/");
    const btn = page.locator("#btn-palette-toggle");
    await btn.click();

    const dropdown = page.locator("#hub-palette-dropdown");
    await expect(dropdown).toBeVisible();

    const items = dropdown.locator(".hub-palette-item");
    await expect(items).toHaveCount(15);

    const palettes = await items.evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-palette")),
    );
    expect(palettes).toEqual([
      "classic",
      "bauhaus-primary",
      "clay-court",
      "nordic-slate",
      "verdant-lawn",
      "outdoor",
      "modern",
      "cyberpunk",
      "obsidian",
      "astral",
      "quantum",
      "titanium",
      "honey",
      "studio",
      "linear",
    ]);
  });

  test("selecting a palette preset applies data-palette and persists across reload", async ({
    page,
  }) => {
    await page.goto("/");
    const btn = page.locator("#btn-palette-toggle");
    await btn.click();

    const clayOption = page.locator(
      '.hub-palette-item[data-palette="clay-court"]',
    );
    await clayOption.click();

    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-palette", "clay-court");
    await expect(page.locator("#hub-palette-label")).toHaveText("Clay Court");

    // Verify localStorage
    const saved = await page.evaluate(() =>
      localStorage.getItem("joy-palette"),
    );
    expect(saved).toBe("clay-court");

    // Reload page and verify persistence
    await page.reload();
    await expect(html).toHaveAttribute("data-palette", "clay-court");
    await expect(page.locator("#hub-palette-label")).toHaveText("Clay Court");
  });

  for (const [id, name] of [
    ["outdoor", "Outdoor"],
    ["modern", "Joy Modern"],
  ]) {
    for (const theme of ["light", "dark"]) {
      test(`selecting ${id} in ${theme} marks it active and survives reload`, async ({
        page,
      }) => {
        await page.evaluate((t) => localStorage.setItem("joy-theme", t), theme);
        await page.goto("/");
        await page.locator("#btn-palette-toggle").click();
        await page.locator(`.hub-palette-item[data-palette="${id}"]`).click();

        const html = page.locator("html");
        const item = page.locator(`.hub-palette-item[data-palette="${id}"]`);
        for (let pass = 0; pass < 2; pass++) {
          await expect(html).toHaveAttribute("data-palette", id);
          await expect(html).toHaveAttribute("data-theme", theme);
          await expect(page.locator("#hub-palette-label")).toHaveText(name);
          await expect(item).toHaveClass(/active/);
          await expect(item).toHaveAttribute("aria-selected", "true");
          if (pass === 0) await page.reload();
        }
      });
    }
  }

  test("switching to bauhaus-primary, nordic-slate and verdant-lawn works cleanly", async ({
    page,
  }) => {
    await page.goto("/");
    const btn = page.locator("#btn-palette-toggle");

    // Switch to bauhaus-primary
    await btn.click();
    await page
      .locator('.hub-palette-item[data-palette="bauhaus-primary"]')
      .click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-palette",
      "bauhaus-primary",
    );

    // Switch to nordic-slate
    await btn.click();
    await page
      .locator('.hub-palette-item[data-palette="nordic-slate"]')
      .click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-palette",
      "nordic-slate",
    );

    // Switch to verdant-lawn
    await btn.click();
    await page
      .locator('.hub-palette-item[data-palette="verdant-lawn"]')
      .click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-palette",
      "verdant-lawn",
    );
  });

  test("bauhaus view renders editorial and performance dual registers", async ({
    page,
  }) => {
    await page.goto("/#bauhaus");
    const bauhausView = page.locator("#view-bauhaus");
    await expect(bauhausView).toHaveCount(1);
    await expect(bauhausView).toHaveClass(/active/);

    // Editorial voice card
    const editorialCard = bauhausView.locator(".joy-voice-card--editorial");
    await expect(editorialCard).toHaveCount(1);
    await expect(
      editorialCard.locator(".joy-stat-card--editorial"),
    ).toBeVisible();
    await expect(editorialCard.locator(".joy-emblem")).toBeVisible();

    // Performance voice card
    const perfCard = bauhausView.locator(".joy-voice-card--performance");
    await expect(perfCard).toHaveCount(1);
    await expect(perfCard.locator(".joy-performance-figure")).toBeVisible();
    await expect(perfCard.locator(".joy-performance-bars")).toBeVisible();
    await expect(perfCard.locator(".joy-trend-line")).toBeVisible();
    await expect(perfCard.locator(".joy-mono-chip")).toHaveCount(4);
  });

  test("calibrated primary action buttons reflect architectural palettes (no destructive red)", async ({
    page,
  }) => {
    await page.goto("/#button");
    await expect(page.locator("#view-button")).toHaveClass(/active/);

    await page.addStyleTag({
      content:
        "*, *::before, *::after { transition: none !important; animation: none !important; }",
    });

    // 1. Bauhaus Light -> Architectural Cobalt rgb(30, 64, 175) (#1e40af)
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme", "light");
      document.documentElement.setAttribute("data-palette", "bauhaus-primary");
    });
    let bg = await page
      .locator("#view-button #demo-btn")
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(bg).toBe("rgb(30, 64, 175)");

    // 2. Bauhaus Dark -> Architectural Cobalt rgb(37, 99, 235) (#2563eb)
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme", "dark");
      document.documentElement.setAttribute("data-palette", "bauhaus-primary");
    });
    bg = await page
      .locator("#view-button #demo-btn")
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(bg).toBe("rgb(37, 99, 235)");

    // 3. Clay Court Light -> Fired Terracotta rgb(156, 66, 33) (#9c4221)
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme", "light");
      document.documentElement.setAttribute("data-palette", "clay-court");
    });
    bg = await page
      .locator("#view-button #demo-btn")
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(bg).toBe("rgb(156, 66, 33)");

    // 4. Clay Court Dark -> Fired Terracotta rgb(217, 119, 70) (#d97746)
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme", "dark");
      document.documentElement.setAttribute("data-palette", "clay-court");
    });
    bg = await page
      .locator("#view-button #demo-btn")
      .evaluate((el) => window.getComputedStyle(el).backgroundColor);
    expect(bg).toBe("rgb(217, 119, 70)");
  });

  test("solid buttons meet WCAG 2.2 AA contrast (>= 4.5:1) across all 5 palettes in light and dark themes", async ({
    page,
  }) => {
    await page.goto("/#button");
    await expect(page.locator("#view-button")).toHaveClass(/active/);

    // Suppress CSS transitions so computed colors settle immediately
    await page.addStyleTag({
      content:
        "*, *::before, *::after { transition: none !important; animation: none !important; }",
    });

    const palettes = [
      "classic",
      "bauhaus-primary",
      "clay-court",
      "nordic-slate",
      "verdant-lawn",
      "outdoor",
      "modern",
      "cyberpunk",
      "obsidian",
      "astral",
      "quantum",
      "titanium",
      "honey",
      "studio",
      "linear",
    ];
    const themes = ["light", "dark"];

    for (const palette of palettes) {
      for (const theme of themes) {
        await page.evaluate(
          ({ p, t }) => {
            document.documentElement.setAttribute("data-theme", t);
            document.documentElement.setAttribute("data-palette", p);
          },
          { p: palette, t: theme },
        );

        const solidBtn = page.locator("#view-button #demo-btn");
        await expect(solidBtn).toBeVisible();

        const contrastData = await solidBtn.evaluate((el) => {
          const style = window.getComputedStyle(el);
          const fg = style.color;
          const bg = style.backgroundColor;

          function parseRgb(colorStr) {
            const m = colorStr.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
            if (!m) return [0, 0, 0];
            return [Number(m[1]), Number(m[2]), Number(m[3])];
          }
          function srgbToLinear(c) {
            const norm = c / 255;
            return norm <= 0.04045
              ? norm / 12.92
              : Math.pow((norm + 0.055) / 1.055, 2.4);
          }
          function luminance(r, g, b) {
            return (
              0.2126 * srgbToLinear(r) +
              0.7152 * srgbToLinear(g) +
              0.0722 * srgbToLinear(b)
            );
          }
          const rgb1 = parseRgb(fg);
          const rgb2 = parseRgb(bg);
          const l1 = luminance(rgb1[0], rgb1[1], rgb1[2]);
          const l2 = luminance(rgb2[0], rgb2[1], rgb2[2]);
          const lighter = Math.max(l1, l2);
          const darker = Math.min(l1, l2);
          const ratio = (lighter + 0.05) / (darker + 0.05);

          return { fg, bg, ratio };
        });

        expect(
          contrastData.ratio,
          `Preset "${palette}" (${theme}) button text contrast ${contrastData.ratio.toFixed(2)}:1 (${contrastData.fg} on ${contrastData.bg}) must be >= 4.5:1`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  for (const theme of ["light", "dark"]) {
    test(`modern turns the overview hero into First Light, classic is left as it was (F-100, ${theme})`, async ({
      page,
    }) => {
      await page.evaluate((t) => localStorage.setItem("joy-theme", t), theme);
      await page.goto("/design/");
      const hero = page.locator("#view-overview .joy-hero");
      await expect(hero).toBeVisible();
      const read = () =>
        hero.evaluate((el) => {
          const box = (p: string) => {
            const s = getComputedStyle(el, p);
            return {
              content: s.content,
              width: parseFloat(s.width) || 0,
              height: parseFloat(s.height) || 0,
            };
          };
          const s = getComputedStyle(el);
          return {
            image: s.backgroundImage,
            color: s.backgroundColor,
            diamond: box("::before"),
            seam: box("::after"),
          };
        });
      const pick = async (id: string) => {
        await page.locator("#btn-palette-toggle").click();
        await page.locator(`.hub-palette-item[data-palette="${id}"]`).click();
        await expect(page.locator("html")).toHaveAttribute("data-palette", id);
      };

      const classic = await read();
      await pick("modern");
      const modern = await read();
      expect(modern.image).toContain("linear-gradient");
      for (const part of [modern.diamond, modern.seam]) {
        expect(part.content).not.toBe("none");
        expect(part.width).toBeGreaterThan(0);
        expect(part.height).toBeGreaterThan(0);
      }
      await pick("classic");
      expect(await read()).toEqual(classic);
    });

    test(`Joy Modern's picker dots differ from Joy Classic's and Outdoor's (F-100, ${theme})`, async ({
      page,
    }) => {
      await page.evaluate((t) => localStorage.setItem("joy-theme", t), theme);
      await page.goto("/design/");
      await page.locator("#btn-palette-toggle").click();
      const dots = (id: string) =>
        page
          .locator(`.hub-palette-item[data-palette="${id}"] .swatch-dot`)
          .evaluateAll((els) =>
            els.map((el) => {
              const s = getComputedStyle(el);
              return `${s.backgroundColor} ${s.backgroundImage}`;
            }),
          );
      const modern = await dots("modern");
      // The first dot is the ember end of the sky (--joy-sky-5): at 8px a navy-topped gradient read as Joy Classic's navy.
      expect(modern[0]).toContain("rgb(199, 116, 63)");
      expect(modern[0]).not.toContain("rgb(11, 18, 38)");
      for (const other of ["classic", "outdoor"]) {
        expect(modern).not.toEqual(await dots(other));
      }
    });
  }

  test("captures visual verification screenshots across all 5 palettes in light and dark themes", async ({
    page,
  }, testInfo) => {
    test.skip(
      !process.env.PALETTE_SCREENS ||
        testInfo.project.name !== "desktop-chrome",
      "set PALETTE_SCREENS=1 to capture screenshots",
    );

    await page.goto("/#button");
    await expect(page.locator("#view-button")).toHaveClass(/active/);

    await page.addStyleTag({
      content:
        "*, *::before, *::after { transition: none !important; animation: none !important; }",
    });

    const outDir =
      process.env.SCREENSHOT_DIR ||
      path.resolve(__dirname, "../dist/screenshots");
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

    const palettes = [
      "classic",
      "bauhaus-primary",
      "clay-court",
      "nordic-slate",
      "verdant-lawn",
      "outdoor",
      "modern",
    ];
    const themes = ["light", "dark"];

    for (const palette of palettes) {
      for (const theme of themes) {
        await page.evaluate(
          ({ p, t }) => {
            document.documentElement.setAttribute("data-theme", t);
            document.documentElement.setAttribute("data-palette", p);
          },
          { p: palette, t: theme },
        );

        const canvas = page.locator("#button-canvas");
        await canvas.screenshot({
          path: path.join(outDir, `button-${palette}-${theme}.png`),
        });
      }
    }
  });
});
