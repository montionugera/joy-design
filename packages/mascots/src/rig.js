// F-110 @montionugera/joy-mascots/rig: YojiRig without Svelte or React, for plain Vite/TS apps.
// renderYojiRig() is the markup YojiRig.svelte and react/YojiRig.tsx produce (test/yoji-rig.test.js pins all three);
// mountYojiRig() puts it in the DOM and drives the same motion engine. Style it with mascot.css.
import {
  rigModel,
  SPARKLES,
  ZZ,
  LUMA_MATRIX,
  plushFailed,
} from "./yoji-rig.js";
import { createYojiMotion, prefersReducedMotion } from "./yoji-motion.js";
import { PLUSH_URLS } from "./plush-urls.js";

export * from "./yoji-rig.js";
export { createYojiMotion, prefersReducedMotion } from "./yoji-motion.js";
export { PLUSH_URLS } from "./plush-urls.js";

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
const attrs = (o) =>
  Object.entries(o)
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join("");

const plushUrl = (key) => PLUSH_URLS[key];

function markup(m, id, urlOf) {
  const eyes = (cls, extra) =>
    m.eyePaths
      .map((e) => `<path class="${cls}--${e.kind}" d="${e.d}"${extra}></path>`)
      .join("");
  const accessory =
    m.accessory === "zz"
      ? `<g class="joy-yoji__accessory joy-yoji__zz">${ZZ.map((d) => `<path d="${d}"></path>`).join("")}</g>`
      : m.accessory === "sparkles"
        ? `<g class="joy-yoji__accessory joy-yoji__sparkles">${SPARKLES.map((d) => `<path d="${d}"></path>`).join("")}</g>`
        : "";
  const bubble =
    m.accessory === "dots"
      ? `<span class="joy-yoji__bubble joy-thinking-dots joy-thinking-dots--sm"${attrs(m.bubbleA11y)}>` +
        '<span class="joy-thinking-dots__dot" aria-hidden="true"></span>'.repeat(
          3,
        ) +
        '<span class="joy-thinking-dots__label">Thinking...</span></span>'
      : "";
  const t = m.plush?.table;
  const defs = m.plush
    ? `<filter id="${id}-tint" color-interpolation-filters="sRGB">` +
      `<feColorMatrix type="matrix" values="${LUMA_MATRIX}"></feColorMatrix>` +
      `<feComponentTransfer><feFuncR type="table" tableValues="${t.r}"></feFuncR>` +
      `<feFuncG type="table" tableValues="${t.g}"></feFuncG>` +
      `<feFuncB type="table" tableValues="${t.b}"></feFuncB></feComponentTransfer></filter>`
    : `<radialGradient id="${id}-body" cx="0.38" cy="0.3" r="0.78">` +
      '<stop class="joy-yoji__stop joy-yoji__stop--hi" offset="0"></stop>' +
      '<stop class="joy-yoji__stop joy-yoji__stop--mid" offset="0.55"></stop>' +
      '<stop class="joy-yoji__stop joy-yoji__stop--lo" offset="1"></stop>' +
      "</radialGradient>";
  const href = m.plush && urlOf(m.plush.key);
  if (m.plush && !href)
    throw new RangeError(`joy-mascots: no picture URL for ${m.plush.key}`);
  const body = m.plush
    ? `<image class="joy-yoji__plush" href="${esc(href)}" x="0" y="0" width="100" height="100" filter="url(#${id}-tint)"></image>`
    : `<path class="joy-yoji__body" d="${m.bodyPath}" fill="url(#${id}-body)"></path>` +
      `<path class="joy-yoji__rim" d="${m.bodyPath}"></path>` +
      `<path class="joy-yoji__shine" d="${m.shinePath}"></path>`;
  const plushData = m.plush
    ? ` data-set="${m.set}" data-palette="${m.palette}"`
    : "";
  return (
    `<span class="${m.className}" data-shape="${m.shape}" data-color="${m.color}" data-mood="${m.mood}" data-eyes="${m.eyes}" data-finish="${m.finish}" data-eye-tone="${m.eyeTone}"${plushData} style="${m.style}">` +
    `<svg class="joy-yoji__svg" viewBox="0 0 100 100" width="${m.size}" height="${m.size}" focusable="false"${attrs(m.svgA11y)}>` +
    `<defs>${defs}</defs>` +
    '<g class="joy-yoji__rig"><g class="joy-yoji__motion">' +
    body +
    `<g class="joy-yoji__gaze" style="transform:${m.gazeTransform(0, 0)}">` +
    `<g class="joy-yoji__face" transform="${m.faceTransform}"><g class="joy-yoji__eyes">` +
    eyes(
      "joy-yoji__eye-shadow joy-yoji__eye-shadow",
      ' transform="translate(0 3)"',
    ) +
    eyes("joy-yoji__eye joy-yoji__eye", "") +
    "</g></g></g></g></g>" +
    accessory +
    "</svg>" +
    bubble +
    "</span>"
  );
}

/** Static YojiRig markup (SSR, static sites). `id` must be unique on the page; `urlOf` maps a plush key to its URL. */
export function renderYojiRig(props, id, urlOf = plushUrl) {
  if (typeof id !== "string" || !/^[A-Za-z][\w-]*$/.test(id))
    throw new TypeError(
      `joy-mascots: renderYojiRig id must be a plain identifier, got ${JSON.stringify(id)}`,
    );
  return markup(rigModel(props), id, urlOf);
}

let seq = 0;

/**
 * Mounts a live YojiRig at the end of `container`. Decorative (aria-hidden, no live region) when `decorative` is
 * true or there is no label. A plush picture that fails to load re-renders the rig flat.
 */
export function mountYojiRig(container, props = {}, urlOf = plushUrl) {
  const win = container.ownerDocument.defaultView;
  const id = `joy-yoji-rig-${++seq}`;
  let current = { ...props };
  let failedKey = null;
  let root = null;
  let engine = null;
  let off = [];
  const on = (target, type, fn) => {
    target.addEventListener(type, fn);
    off.push(() => target.removeEventListener(type, fn));
  };

  let destroyed = false;
  function stop() {
    engine?.stop();
    off.forEach((fn) => fn());
    off = [];
    engine = null;
  }

  function render() {
    stop();
    const label = typeof current.label === "string" ? current.label.trim() : "";
    const decorative = current.decorative ?? !label;
    let m = rigModel({ ...current, decorative });
    if (m.plush && m.plush.key === failedKey)
      m = rigModel({ ...current, decorative, finish: "flat" });
    const tpl = container.ownerDocument.createElement("template");
    tpl.innerHTML = markup(m, id, urlOf);
    const el = tpl.content.firstElementChild;
    if (root) root.replaceWith(el);
    else container.append(el);
    root = el;
    const gaze = el.querySelector(".joy-yoji__gaze");
    const picture = el.querySelector(".joy-yoji__plush");
    if (picture)
      on(picture, "error", () => {
        failedKey = plushFailed(m.plush.key);
        render();
      });
    engine = createYojiMotion({
      mood: m.mood,
      reducedMotion: prefersReducedMotion(win),
      onChange: (s) => {
        el.classList.toggle("joy-yoji--blink", s.blink);
        el.classList.toggle("joy-yoji--hop", s.hop);
        gaze.style.transform = m.gazeTransform(s.x, s.y);
      },
    });
    engine.start();
    if (m.interactive) {
      on(win, "pointermove", (e) => {
        const r = el.getBoundingClientRect();
        engine.pointAt(
          e.clientX - (r.left + r.width / 2),
          e.clientY - (r.top + r.height / 2),
        );
      });
      on(el, "pointerdown", () => engine.hop());
    }
  }

  render();
  return {
    get element() {
      return root;
    },
    update(next = {}) {
      if (destroyed) return;
      current = { ...current, ...next };
      render();
    },
    destroy() {
      destroyed = true;
      stop();
      root?.remove();
      root = null;
    },
  };
}
