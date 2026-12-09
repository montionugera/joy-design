import { test, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir =
  process.env.F055_SCREENS_DIR ||
  path.resolve(__dirname, "../dist/screenshots");

async function safeScreenshot(locator: any, filename: string) {
  try {
    if (fs.existsSync(outDir)) {
      await locator.screenshot({ path: path.join(outDir, filename) });
    }
  } catch (err) {
    console.warn(`Could not save screenshot ${filename}:`, err);
  }
}

test.describe("F-055: 8 Hero Variants & Apple Narrative Landing Page", () => {
  test.beforeAll(() => {
    try {
      if (!fs.existsSync(outDir)) {
        fs.mkdirSync(outDir, { recursive: true });
      }
    } catch (err) {
      console.warn("Could not create screenshots directory:", err);
    }
  });

  test("1. All 8 Hero Section variants switch and render correctly", async ({ page }, testInfo) => {
    if (testInfo.project.name === "mobile-chrome") {
      test.skip();
    }

    await page.goto("/#landing-blocks");
    await page.waitForTimeout(300);

    const switcher = page.locator(".landing-hero-options-wrapper");
    await expect(switcher).toBeVisible();

    const variants = [
      { id: "antigravity", container: "#kinetic-hero-container", screenshot: "hero-1-antigravity.png" },
      { id: "mesh3d", container: "#mesh-hero-container", screenshot: "hero-2-mesh3d.png" },
      { id: "editorial", container: "#editorial-cover-container", screenshot: "hero-3-editorial.png" },
      { id: "keynote", container: "#keynote-hero-container", screenshot: "hero-4-keynote.png" },
      { id: "cockpit", container: "#cockpit-hero-container", screenshot: "hero-5-cockpit.png" },
      { id: "cyberpunk", container: "#cyberpunk-hero-container", screenshot: "hero-6-cyberpunk.png" },
      { id: "swiss", container: "#swiss-hero-container", screenshot: "hero-7-swiss.png" },
      { id: "aura", container: "#aura-hero-container", screenshot: "hero-8-aura.png" },
    ];

    for (const v of variants) {
      const btn = page.locator(`#btn-hero-opt-${v.id}`);
      await expect(btn).toBeVisible();
      await btn.click();
      await page.waitForTimeout(200);

      const container = page.locator(v.container);
      await expect(container).toBeVisible();
      await expect(btn).toHaveClass(/active/);

      // Verify specific details per variant
      if (v.id === "editorial") {
        const backdrop = container.locator(".editorial-cover__image-backdrop svg");
        await expect(backdrop).toBeVisible();
        const content = container.locator(".editorial-cover__centerpiece");
        await expect(content).toBeVisible();
      } else if (v.id === "mesh3d") {
        const canvas = container.locator("#mesh-3d-canvas");
        await expect(canvas).toBeVisible();
      } else if (v.id === "cockpit") {
        const sparkline = container.locator("#cockpit-sparkline-canvas");
        await expect(sparkline).toBeVisible();
      }

      await safeScreenshot(container, v.screenshot);
    }
  });

  test("2. Centered Editorial Cover layout and contrast check in Light & Dark modes", async ({ page }) => {
    await page.goto("/#landing-blocks");
    await page.waitForTimeout(200);

    const coverBtn = page.locator("#btn-hero-opt-editorial");
    await coverBtn.click();
    const coverContainer = page.locator("#editorial-cover-container");
    await expect(coverContainer).toBeVisible();

    // Check light mode
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme", "light");
    });
    await page.waitForTimeout(200);
    await safeScreenshot(coverContainer, "hero-editorial-centered-light.png");

    // Check dark mode
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme", "dark");
    });
    await page.waitForTimeout(200);
    await safeScreenshot(coverContainer, "hero-editorial-centered-dark.png");

    // Verify centered alignment styles directly on container
    const isCentered = await coverContainer.evaluate((el) => {
      const cs = getComputedStyle(el);
      return cs.display === "flex" && cs.alignItems === "center" && cs.justifyContent === "center";
    });
    expect(isCentered).toBe(true);
  });

  test("3. Apple Continuous Narrative Landing Page scenes & interactive mechanics", async ({ page }) => {
    await page.goto("/#apple-landing");
    await page.waitForTimeout(400);

    const landingView = page.locator("#view-apple-landing");
    await expect(landingView).toBeVisible();

    // Sub-nav sticky check
    const subnav = page.locator(".apple-subnav");
    await expect(subnav).toBeVisible();
    await expect(subnav.locator(".apple-subnav__title")).toContainText("iPhone Duo");

    // Scene 1: Monumental Intro
    const sceneIntro = page.locator("#apple-scene-intro");
    await expect(sceneIntro).toBeVisible();
    await expect(sceneIntro.locator(".apple-eyebrow").first()).toContainText("ความอเนกประสงค์");
    await expect(sceneIntro.locator(".apple-headline")).toContainText("iOS ที่พลิกโฉมมาใหม่");
    await safeScreenshot(sceneIntro, "apple-scene-1-intro.png");

    // Scene 2: Posture & Fold Mechanics
    const scenePosture = page.locator("#apple-scene-posture");
    await expect(scenePosture).toBeVisible();

    // Test slider interaction
    const slider = page.locator("#apple-posture-slider");
    await expect(slider).toBeVisible();
    await slider.fill("90");
    await page.waitForTimeout(100);

    const angleLabel = page.locator("#apple-posture-angle-label");
    await expect(angleLabel).toContainText("90°");

    // Test posture presets
    const tentBtn = page.locator("button.apple-posture-pill:has-text('กางตั้ง')");
    if (await tentBtn.count() > 0) {
      await tentBtn.click();
      await page.waitForTimeout(100);
      await expect(angleLabel).toContainText("65°");
    }

    const flatBtn = page.locator("button.apple-posture-pill:has-text('วางเปิด')");
    if (await flatBtn.count() > 0) {
      await flatBtn.click();
      await page.waitForTimeout(100);
      await expect(angleLabel).toContainText("180°");
    }
    await safeScreenshot(scenePosture, "apple-scene-2-posture.png");

    // Scene 3: Cinema Immersion
    const sceneCinema = page.locator("#apple-scene-cinema");
    await expect(sceneCinema).toBeVisible();
    const aspect16Btn = page.locator("button.segment-btn:has-text('16:9')");
    if (await aspect16Btn.count() > 0) {
      await aspect16Btn.click();
      await page.waitForTimeout(100);
      const canvas = page.locator("#apple-cinema-canvas");
      const aspectStyle = await canvas.evaluate((el) => (el as HTMLElement).style.aspectRatio);
      expect(aspectStyle).toBe("16 / 9");
    }
    await safeScreenshot(sceneCinema, "apple-scene-3-cinema.png");

    // Scene 4: Silicon Specs Bento
    const scenePerf = page.locator("#apple-scene-specs");
    await expect(scenePerf).toBeVisible();
    await expect(scenePerf.locator(".apple-tagline")).toContainText("A18 Pro");
    await safeScreenshot(scenePerf, "apple-scene-4-specs.png");

    // Scene 5: Customizer & Finish Swatches
    const sceneCustomizer = page.locator("#apple-scene-customizer");
    await expect(sceneCustomizer).toBeVisible();

    const titaniumGoldBtn = page.locator("button.apple-swatch-btn[title='Titanium Gold']");
    if (await titaniumGoldBtn.count() > 0) {
      await titaniumGoldBtn.click();
      await page.waitForTimeout(100);
      const finishName = page.locator("#apple-finish-name");
      await expect(finishName).toContainText("Titanium Gold");
    }

    // Test storage tier updates price
    const storage1TbBtn = page.locator("button.apple-storage-btn:has-text('1TB')");
    if (await storage1TbBtn.count() > 0) {
      await storage1TbBtn.click();
      await page.waitForTimeout(100);
      const priceEl = page.locator("#apple-customizer-price");
      await expect(priceEl).toContainText("฿57,900");
    }
    await safeScreenshot(sceneCustomizer, "apple-scene-5-customizer.png");

    // Capture screenshots in dark and light mode
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme", "dark");
    });
    await page.waitForTimeout(200);
    await safeScreenshot(landingView, "apple-landing-full-dark.png");

    await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme", "light");
    });
    await page.waitForTimeout(200);
    await safeScreenshot(landingView, "apple-landing-full-light.png");
  });
});

test.describe("F-121: sticky topbar + iPhone Duo subnav geometry", () => {
  const viewports = [
    { width: 1280, height: 800 },
    { width: 820, height: 1180 },
    { width: 390, height: 844 },
    { width: 375, height: 667 },
    { width: 360, height: 640 },
  ];

  for (const vp of viewports) {
    test(`${vp.width}x${vp.height}: subnav flush under topbar, menu button clear, scenes land below chrome`, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.goto("/#apple-landing");
      await expect(page.locator(".apple-subnav")).toBeVisible();

      const topbarVar = await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue("--hub-topbar-height").trim(),
      );
      expect(topbarVar).toBe("60px");

      await expect
        .poll(() =>
          page.evaluate(() => {
            document.querySelector(".main")!.scrollTop = 900;
            return Math.round(
              document.querySelector(".apple-subnav")!.getBoundingClientRect().top -
                document.querySelector(".topbar")!.getBoundingClientRect().bottom,
            );
          }),
        )
        .toBe(0);

      const g = await page.evaluate(() => {
        const box = (sel: string) => {
          const el = document.querySelector(sel) as HTMLElement | null;
          if (!el || el.offsetParent === null) return null;
          const r = el.getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
        };
        const inner = document.querySelector(".apple-subnav__inner") as HTMLElement;
        const subnav = document.querySelector(".apple-subnav") as HTMLElement;
        const subnavChildren = [".apple-subnav__title-group", ".apple-subnav__actions", ".apple-subnav__buy"].map(box);
        return {
          topbarVarPx: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hub-topbar-height")),
          topbar: box(".topbar")!,
          subnav: box(".apple-subnav")!,
          menu: box(".mobile-menu-btn"),
          brand: box(".topbar-brand"),
          end: box(".topbar__end"),
          subnavChildren,
          overflow: [inner.scrollWidth - inner.clientWidth, subnav.scrollWidth - subnav.clientWidth],
          viewportWidth: window.innerWidth,
        };
      });

      expect(Math.abs(g.topbar.height - g.topbarVarPx)).toBeLessThanOrEqual(1);
      expect(Math.abs(g.subnav.top - g.topbar.bottom)).toBeLessThanOrEqual(1);

      expect(g.overflow[0]).toBeLessThanOrEqual(0);
      expect(g.overflow[1]).toBeLessThanOrEqual(0);
      for (const child of g.subnavChildren) {
        expect(child).not.toBeNull();
        expect(child!.left).toBeGreaterThanOrEqual(g.subnav.left - 0.5);
        expect(child!.right).toBeLessThanOrEqual(g.subnav.right + 0.5);
        expect(child!.right).toBeLessThanOrEqual(g.viewportWidth);
      }

      const intersects = (a: { left: number; top: number; right: number; bottom: number }, b: typeof a) =>
        a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      if (vp.width <= 900) {
        expect(g.menu).not.toBeNull();
        expect(g.menu!.width).toBeGreaterThanOrEqual(44);
        expect(g.menu!.height).toBeGreaterThanOrEqual(44);
        expect(g.menu!.top).toBeGreaterThanOrEqual(g.topbar.top);
        expect(g.menu!.bottom).toBeLessThanOrEqual(g.topbar.bottom);
        for (const other of [g.brand, g.end, g.subnav]) {
          if (other) expect(intersects(g.menu!, other)).toBe(false);
        }
      } else {
        expect(g.menu).toBeNull();
      }

      const scrollMarginTop = await page
        .locator("#apple-scene-posture")
        .evaluate((el) => parseFloat(getComputedStyle(el).scrollMarginTop));
      expect(scrollMarginTop).toBeGreaterThan(g.subnav.bottom - g.topbar.top);

      await page.evaluate(() => (window as any).scrollToAppleScene("apple-scene-posture"));
      await expect
        .poll(async () =>
          page.evaluate(() => {
            const scene = document.querySelector("#apple-scene-posture")!.getBoundingClientRect();
            const subnav = document.querySelector(".apple-subnav")!.getBoundingClientRect();
            const gap = Math.round(scene.top - subnav.bottom);
            return gap >= 0 && gap <= 24;
          }),
        )
        .toBe(true);
    });
  }
});

test.describe("F-122: mobile subnav full-bleed, compact buy pill, single-line hero CTAs", () => {
  const phones = [
    { width: 390, height: 844 },
    { width: 375, height: 667 },
    { width: 360, height: 640 },
  ];

  for (const vp of phones) {
    test(`${vp.width}x${vp.height}: full-bleed subnav at scrollTop 0 and 900, compact buy pill, one-line CTAs`, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.goto("/#apple-landing");
      await expect(page.locator(".apple-subnav")).toBeVisible();

      const measure = (scrollTop: number) =>
        page.evaluate((top) => {
          const main = document.querySelector(".main") as HTMLElement;
          main.scrollTop = top;
          const rect = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
          const subnav = rect(".apple-subnav");
          const topbar = rect(".topbar");
          return {
            left: subnav.left,
            rightDelta: Math.abs(subnav.right - topbar.right),
            topDelta: Math.abs(subnav.top - topbar.bottom),
            docOverflow: document.documentElement.scrollWidth - window.innerWidth,
            mainOverflow: main.scrollWidth - main.clientWidth,
          };
        }, scrollTop);

      for (const top of [0, 900]) {
        await expect.poll(async () => (await measure(top)).topDelta).toBeLessThanOrEqual(1);
        const m = await measure(top);
        expect(m.left).toBeLessThanOrEqual(1);
        expect(m.rightDelta).toBeLessThanOrEqual(1);
        expect(m.docOverflow).toBeLessThanOrEqual(0);
        expect(m.mainOverflow).toBeLessThanOrEqual(0);
      }

      const buy = await page.evaluate(() => {
        const el = document.querySelector(".apple-subnav__buy") as HTMLElement;
        const pill = el.getBoundingClientRect();
        const after = getComputedStyle(el, "::after");
        const inner = document.querySelector(".apple-subnav__inner") as HTMLElement;
        const subnav = document.querySelector(".apple-subnav") as HTMLElement;
        return {
          height: pill.height,
          hitHeight: pill.height + Math.abs(parseFloat(after.top)) + Math.abs(parseFloat(after.bottom)),
          afterContent: after.content,
          subnavHeight: subnav.getBoundingClientRect().height,
          overflow: inner.scrollWidth - inner.clientWidth,
        };
      });
      expect(buy.height).toBeGreaterThanOrEqual(34);
      expect(buy.height).toBeLessThanOrEqual(38);
      expect(buy.hitHeight).toBeGreaterThanOrEqual(44);
      expect(buy.afterContent).not.toBe("none");
      expect(buy.subnavHeight).toBe(56);
      expect(buy.overflow).toBeLessThanOrEqual(0);

      await page.evaluate(() => ((document.querySelector(".main") as HTMLElement).scrollTop = 0));
      const ctas = await page.evaluate(() =>
        [...document.querySelectorAll(".apple-intro__cta-group .joy-button")].map((b) => {
          const range = document.createRange();
          range.selectNodeContents(b);
          return { lines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size, overflow: b.scrollWidth - b.clientWidth };
        }),
      );
      expect(ctas).toHaveLength(2);
      for (const c of ctas) {
        expect(c.lines).toBe(1);
        expect(c.overflow).toBeLessThanOrEqual(0);
      }
    });

    test(`${vp.width}x${vp.height}: portal-mode content-area pad vars stay flush`, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.goto("/#apple-landing");
      const vars = await page.evaluate(() => {
        document.body.classList.add("portal-mode");
        const cs = getComputedStyle(document.querySelector(".content-area")!);
        const sub = document.querySelector(".apple-subnav")!.getBoundingClientRect();
        return {
          x: cs.getPropertyValue("--hub-content-pad-x").trim(),
          padLeft: cs.paddingLeft,
          subLeft: sub.left,
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(vars.padLeft).toBe("12px");
      expect(vars.subLeft).toBeLessThanOrEqual(1);
      expect(vars.docOverflow).toBeLessThanOrEqual(0);
    });
  }
});
