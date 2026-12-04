import { test, expect, type Page } from "@playwright/test";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTheme } from "./helpers";

// F-112: adaptive eye polarity, live YojiRig motion, the 12 x 6 matrix fit and the sidebar version badge.

const releaseVersion = JSON.parse(
  fs.readFileSync(
    path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../../../.release.json",
    ),
    "utf8",
  ),
).last_promoted_version;

const INK = "rgb(31, 28, 19)";
const CREAM = "rgb(253, 250, 243)";

async function openMascots(page: Page) {
  await page.goto("/#mascots");
  await expect(page.locator("#view-mascots")).toHaveClass(/active/);
  await page.locator("#hub-yoji-rig").scrollIntoViewIfNeeded();
}

const rigIn = (page: Page, group: string, mood?: string) =>
  page.locator(
    `#hub-yoji-rig .hub-yoji-live[data-yoji-group="${group}"] .joy-yoji${mood ? `[data-mood="${mood}"]` : ""}`,
  );

const gazeOf = (page: Page, group: string, mood?: string) =>
  rigIn(page, group, mood)
    .locator(".joy-yoji__gaze")
    .evaluate((g) => (g as SVGGElement).style.transform);

/** Moves the mouse toward (dx, dy) from the rig's centre, kept inside the viewport so the event fires. */
async function pointFrom(
  page: Page,
  box: { x: number; y: number; width: number; height: number },
  dx: number,
  dy: number,
) {
  const { width, height } = page.viewportSize()!;
  const clamp = (v: number, max: number) => Math.min(max - 2, Math.max(2, v));
  await page.mouse.move(
    clamp(box.x + box.width / 2 + dx, width),
    clamp(box.y + box.height / 2 + dy, height),
  );
}

const xy = (transform: string) => {
  const m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(transform);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: NaN, y: NaN };
};

/** Waits for the page script to swap the static rig for a mounted one (its id comes from mountYojiRig). */
async function waitLive(page: Page, group: string, mood?: string) {
  await expect
    .poll(() =>
      rigIn(page, group, mood)
        .locator("radialGradient, filter")
        .first()
        .getAttribute("id"),
    )
    .toMatch(/^joy-yoji-rig-/);
}

for (const palette of ["classic", "quantum"] as const) {
  test(`eye polarity resolves to ink/cream tokens on ${palette} dark (no palette override)`, async ({
    page,
  }) => {
    await openMascots(page);
    await page.evaluate(
      (p) => document.documentElement.setAttribute("data-palette", p),
      palette,
    );
    await setTheme(page, "dark");
    const colors = await page.evaluate(() => {
      const pick = (tone: string, kind: string, prop: "fill" | "stroke") => {
        const out = new Set<string>();
        document
          .querySelectorAll(`.joy-yoji--eyes-${tone} .joy-yoji__eye--${kind}`)
          .forEach((el) => out.add(getComputedStyle(el)[prop]));
        return [...out];
      };
      return {
        inkFill: pick("ink", "fill", "fill"),
        inkLine: pick("ink", "line", "stroke"),
        creamFill: pick("cream", "fill", "fill"),
        creamLine: pick("cream", "line", "stroke"),
        honeyTone: document
          .querySelector('.joy-yoji[data-color="honey"][data-finish="flat"]')
          ?.getAttribute("data-eye-tone"),
      };
    });
    expect(colors.inkFill).toEqual([INK]);
    expect(colors.inkLine).toEqual([INK]);
    expect(colors.creamFill).toEqual([CREAM]);
    expect(colors.creamLine).toEqual([CREAM]);
    expect(colors.honeyTone).toBe("ink");
  });
}

test("playground and sleepy/cheer bubbles follow the pointer and hop on tap; thinking keeps its up-glance", async ({
  page,
}) => {
  await openMascots(page);
  for (const [group, mood] of [
    ["playground", undefined],
    ["bubbles", "sleepy"],
    ["bubbles", "cheer"],
  ] as const) {
    await waitLive(page, group, mood);
    const rig = rigIn(page, group, mood);
    const box = (await rig.boundingBox())!;
    await pointFrom(page, box, 300, 200);
    await expect
      .poll(() => gazeOf(page, group, mood))
      .not.toBe("translate(0px, 0px)");
    const g = xy(await gazeOf(page, group, mood));
    expect(g.x, `${group} ${mood} looks right`).toBeGreaterThan(0);
    await page.waitForTimeout(400);
    await rig.dispatchEvent("pointerdown");
    await expect(rig).toHaveClass(/joy-yoji--hop/);
  }
  await waitLive(page, "bubbles", "thinking");
  const thinking = rigIn(page, "bubbles", "thinking");
  const tb = (await thinking.boundingBox())!;
  for (const [dx, dy] of [
    [-300, 300],
    [300, 300],
  ]) {
    await pointFrom(page, tb, dx, dy);
    await page.waitForTimeout(50);
    expect(
      xy(await gazeOf(page, "bubbles", "thinking")).y,
      "thinking ignores a pointer below it",
    ).toBeLessThan(0);
  }
});

test("reduced motion: the pointer moves no eyes and a tap does not hop", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openMascots(page);
  await waitLive(page, "playground");
  const rig = rigIn(page, "playground");
  const box = (await rig.boundingBox())!;
  await pointFrom(page, box, 300, 200);
  await page.waitForTimeout(200);
  expect(await gazeOf(page, "playground")).toBe("translate(0px, 0px)");
  await rig.dispatchEvent("pointerdown");
  await page.waitForTimeout(50);
  await expect(rig).not.toHaveClass(/joy-yoji--hop/);
  await expect(rig).not.toHaveClass(/joy-yoji--blink/);
});

test("playground controls re-render the live rig; Live Motion animates the matrix and is off by default", async ({
  page,
}) => {
  await openMascots(page);
  await waitLive(page, "playground");
  const form = page.getByRole("form", { name: "YojiRig playground controls" });
  await form.getByLabel("color").selectOption("cobalt");
  await expect(rigIn(page, "playground")).toHaveAttribute(
    "data-eye-tone",
    "cream",
  );
  await form.getByLabel("shape").selectOption("ghost");
  await expect(rigIn(page, "playground")).toHaveAttribute(
    "data-shape",
    "ghost",
  );
  const toggle = page.getByRole("button", { name: "Live Motion" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  const liveCells = () =>
    page
      .locator(
        '#hub-yoji-matrix .hub-yoji-live radialGradient[id^="joy-yoji-rig-"]',
      )
      .count();
  expect(await liveCells()).toBe(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect.poll(liveCells).toBe(72);
  await toggle.click();
  await expect.poll(liveCells).toBe(0);
});

test("12 x 6 matrix: the oops column is not clipped at 1280x800", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop-chrome", "desktop layout check");
  await page.setViewportSize({ width: 1280, height: 800 });
  await openMascots(page);
  const m = await page.evaluate(() => {
    const box = document.getElementById("hub-yoji-matrix")!;
    const ths = [...box.querySelectorAll("thead th")];
    const oops = ths.find((th) => th.textContent?.trim() === "oops")!;
    return {
      columns: ths.length,
      scrollWidth: box.scrollWidth,
      clientWidth: box.clientWidth,
      oopsScroll: oops.scrollWidth,
      oopsClient: oops.clientWidth,
      oopsRight: oops.getBoundingClientRect().right,
      boxRight: box.getBoundingClientRect().right,
    };
  });
  expect(m.columns).toBe(13);
  expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth + 1);
  expect(m.oopsScroll).toBeLessThanOrEqual(m.oopsClient + 1);
  expect(m.oopsRight).toBeLessThanOrEqual(m.boxRight + 1);
});

test("sidebar subtitle shows the release version", async ({ page }) => {
  await page.goto("/design/#mascots");
  const subtitle = page.locator("#hub-sidebar .brand-info span");
  await expect(subtitle).toHaveText(`v${releaseVersion} Design System`);
  await expect(page.locator("body")).not.toContainText(
    "v2.2 OpenDesign Integrated",
  );
});

test("switching reduced motion on mid-session freezes the already-live playground", async ({
  page,
}) => {
  await openMascots(page);
  await waitLive(page, "playground");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await waitLive(page, "playground");
  const rig = rigIn(page, "playground");
  await rig.dispatchEvent("pointerdown");
  await page.waitForTimeout(50);
  await expect(rig).not.toHaveClass(/joy-yoji--hop/);
});

test("leaving the matrix does not cancel the strip's staggered start", async ({
  page,
}) => {
  await openMascots(page);
  await page.locator("#hub-yoji-matrix").focus();
  await page.locator("#hub-yoji-live-toggle").focus();
  await expect
    .poll(
      () =>
        page
          .locator(
            '#hub-yoji-rig .hub-yoji-live[data-yoji-group="strip"] radialGradient[id^="joy-yoji-rig-"]',
          )
          .count(),
      { timeout: 8000 },
    )
    .toBe(16);
});

const hash8 = (body: Buffer) =>
  crypto.createHash("sha256").update(body).digest("hex").slice(0, 8);

test("F-113: every runtime URL carries a ?v= equal to the sha256 of its served body", async ({
  page,
}) => {
  const failed: string[] = [];
  page.on("requestfailed", (r) => failed.push(r.url()));
  page.on("response", (r) => r.status() >= 400 && failed.push(r.url()));
  await openMascots(page);
  await waitLive(page, "playground");
  const html = await (await page.request.get("/design/")).text();
  const rigUrl =
    /import\s*\{[^}]*\}\s*from\s*"(\/design\/yoji\/rig\.js\?v=[0-9a-f]{8})"/.exec(
      html,
    )?.[1];
  expect(rigUrl, "page imports a versioned rig.js").toBeTruthy();
  const rigBody = await (await page.request.get(rigUrl!)).body();
  const leaves = [
    ...rigBody
      .toString("utf8")
      .matchAll(/from\s+"\.\/([\w-]+\.js)\?v=([0-9a-f]{8})"/g),
  ].map((m) => [m[1], m[2]]);
  expect(new Set(leaves.map(([f]) => f))).toEqual(
    new Set(["yoji-rig.js", "yoji-motion.js", "plush-urls.js"]),
  );
  expect(rigBody.toString("utf8")).not.toMatch(/from\s+"\.\/[\w-]+\.js"/);
  expect(hash8(rigBody)).toBe(rigUrl!.split("?v=")[1]);
  for (const [file, v] of leaves) {
    const body = await (
      await page.request.get(`/design/yoji/${file}?v=${v}`)
    ).body();
    expect(hash8(body), file).toBe(v);
  }
  expect(failed).toEqual([]);
});

test("F-113: palette is disabled and described on flat, enabled on plush, disabled again on flat", async ({
  page,
}) => {
  await openMascots(page);
  await waitLive(page, "playground");
  const form = page.getByRole("form", { name: "YojiRig playground controls" });
  const palette = form.getByLabel("palette");
  await expect(palette).toBeDisabled();
  const noteId = await palette.getAttribute("aria-describedby");
  expect(noteId).toBeTruthy();
  const note = page.locator(`[id="${noteId}"]`);
  await expect(note).toBeVisible();
  await expect(note).toContainText("Palette applies to the plush finish.");
  await form.getByLabel("finish").selectOption("plush");
  await expect(palette).toBeEnabled();
  const chosen = (await palette
    .locator("option")
    .nth(1)
    .getAttribute("value"))!;
  expect(chosen).not.toBe(await palette.inputValue());
  await palette.selectOption(chosen);
  await expect(
    page.locator(
      '#hub-yoji-rig .hub-yoji-live[data-yoji-group="playground"] .joy-yoji',
    ),
  ).toHaveAttribute("data-palette", chosen);
  await form.getByLabel("finish").selectOption("flat");
  await expect(palette).toBeDisabled();
});

test("F-113: a restored finish=plush (reload) enables palette and the rig matches the controls", async ({
  page,
}) => {
  await openMascots(page);
  await waitLive(page, "playground");
  const form = page.getByRole("form", { name: "YojiRig playground controls" });
  await form.getByLabel("finish").selectOption("plush");
  await form.getByLabel("palette").selectOption({ index: 1 });
  await page.goto("about:blank");
  await page.goBack();
  await expect(page.locator("#view-mascots")).toHaveClass(/active/);
  await waitLive(page, "playground");
  await expect(form.getByLabel("finish")).toHaveValue("plush");
  await expect(form.getByLabel("palette")).toBeEnabled();
  const shown = await form.getByLabel("palette").inputValue();
  await expect(
    page.locator(
      '#hub-yoji-rig .hub-yoji-live[data-yoji-group="playground"] .joy-yoji',
    ),
  ).toHaveAttribute("data-palette", shown);
});

test("F-113: plush caption sits outside the scroll box, inside the 390 viewport, and names the table", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile-chrome", "390px layout check");
  await openMascots(page);
  const table = page.getByRole("table", { name: /16 shapes \(rows\)/ });
  await expect(table).toHaveCount(1);
  const m = await table.evaluate((t) => {
    const p = document.getElementById(t.getAttribute("aria-labelledby")!)!;
    const r = p.getBoundingClientRect();
    return {
      text: p.textContent,
      inScroll: !!p.closest(".hub-scroll-x"),
      captionInTable: !!t.querySelector("caption"),
      right: r.right,
      scrollWidth: p.scrollWidth,
      clientWidth: p.clientWidth,
    };
  });
  expect(m.text).toContain("(5 shapes)");
  expect(m.inScroll).toBe(false);
  expect(m.captionInTable).toBe(false);
  expect(m.right).toBeLessThanOrEqual(390);
  expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth);
});

test("F-113: the 390 scroll-edge shadow paints over body rows on the right edge and not the left", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop-chrome",
    "resizes the viewport itself",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await openMascots(page);
  const box = page.getByRole("region", { name: /16 shapes/ });
  await box.scrollIntoViewIfNeeded();
  const strip = async (side: "left" | "right") => {
    const r = (await box.boundingBox())!;
    const clip = {
      x: side === "right" ? r.x + r.width - 14 : r.x,
      y: r.y + r.height / 2,
      width: 14,
      height: Math.min(40, r.height / 3),
    };
    return page.screenshot({ clip, animations: "disabled" });
  };
  await box.evaluate((el) => (el.scrollLeft = 0));
  const rightWith = await strip("right");
  const leftWith = await strip("left");
  await box.evaluate((el) => (el.style.background = "none"));
  const rightWithout = await strip("right");
  const leftWithout = await strip("left");
  await box.evaluate((el) => (el.style.background = ""));
  expect(
    rightWith.equals(rightWithout),
    "right-edge shadow paints over body rows",
  ).toBe(false);
  expect(
    leftWith.equals(leftWithout),
    "no left-edge shadow at scrollLeft 0",
  ).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });
  expect(await box.evaluate((el) => getComputedStyle(el).backgroundImage)).toBe(
    "none",
  );
});

test("F-113: Quantum Dark playground chevron is painted with --joy-text-secondary, select has no data-URL background", async ({
  page,
}) => {
  await openMascots(page);
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-palette", "quantum"),
  );
  await setTheme(page, "dark");
  const m = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--joy-text-secondary)";
    document.body.append(probe);
    const secondary = getComputedStyle(probe).color;
    probe.remove();
    const field = document.querySelector(
      ".hub-yoji-playground__field:has(select[name=shape])",
    )!;
    const sel = field.querySelector("select")!;
    const after = getComputedStyle(field, "::after");
    return {
      secondary,
      chevron: after.backgroundColor,
      mask: after.maskImage || after.webkitMaskImage,
      selectBg: getComputedStyle(sel).backgroundImage,
      pe: after.pointerEvents,
      anySelectDataUrl: [
        ...document.querySelectorAll("#view-mascots select.joy-select"),
      ]
        .map((s) => getComputedStyle(s).backgroundImage)
        .filter((b) => b.includes("data:")),
    };
  });
  expect(m.chevron).toBe(m.secondary);
  expect(m.mask).not.toBe("none");
  expect(m.pe).toBe("none");
  expect(m.selectBg).toBe("none");
  expect(m.anySelectDataUrl).toEqual([]);
});

test("F-113: bubble thinking dots use --joy-text-secondary", async ({
  page,
}) => {
  await openMascots(page);
  await waitLive(page, "bubbles", "thinking");
  const m = await page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.color = "var(--joy-text-secondary)";
    document.body.append(probe);
    const secondary = getComputedStyle(probe).color;
    probe.remove();
    const dot = document.querySelector(
      ".joy-yoji__bubble .joy-thinking-dots__dot",
    )!;
    return { secondary, dot: getComputedStyle(dot).backgroundColor };
  });
  expect(m.dot).toBe(m.secondary);
});

for (const [w, h, cols, rows] of [
  [390, 844, 4, 4],
  [1280, 800, 8, 2],
] as const) {
  test(`F-113: 16-shape strip is ${cols} columns x ${rows} rows at ${w}px`, async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== "desktop-chrome",
      "resizes the viewport itself",
    );
    await page.setViewportSize({ width: w, height: h });
    await openMascots(page);
    const figs = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '#hub-yoji-rig .hub-yoji-live[data-yoji-group="strip"]',
        ),
      ].map((el) => {
        const r = el.closest("figure")!.getBoundingClientRect();
        return {
          x: Math.round(r.left),
          y: Math.round(r.top),
          w: Math.round(r.width),
        };
      }),
    );
    expect(figs).toHaveLength(16);
    expect(new Set(figs.map((f) => f.x)).size).toBe(cols);
    expect(new Set(figs.map((f) => f.y)).size, JSON.stringify(figs)).toBe(rows);
    expect(new Set(figs.map((f) => f.w)).size).toBe(1);
  });
}
