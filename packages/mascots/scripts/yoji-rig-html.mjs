// F-108: static YojiRig markup for the Storybook hub, which builds plain HTML and cannot import .svelte/.tsx.
// test/yoji-rig.test.js pins it to the Svelte and React output, so it cannot drift from the components.
import { rigModel, SPARKLES, ZZ } from "../src/yoji-rig.js";

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");

export function yojiRigHtml(props, id) {
  const m = rigModel(props);
  const a11y = Object.entries(m.svgA11y)
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join("");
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
      ? '<span class="joy-yoji__bubble joy-thinking-dots joy-thinking-dots--sm" role="status" aria-live="polite">' +
        '<span class="joy-thinking-dots__dot" aria-hidden="true"></span>'.repeat(
          3,
        ) +
        '<span class="joy-thinking-dots__label">Thinking...</span></span>'
      : "";
  return (
    `<span class="${m.className}" data-shape="${m.shape}" data-color="${m.color}" data-mood="${m.mood}" data-eyes="${m.eyes}" data-finish="${m.finish}" style="width:${m.size}px;height:${m.size}px">` +
    `<svg class="joy-yoji__svg" viewBox="0 0 100 100" width="${m.size}" height="${m.size}" focusable="false"${a11y}>` +
    `<defs><radialGradient id="${id}-body" cx="0.38" cy="0.3" r="0.78">` +
    '<stop class="joy-yoji__stop joy-yoji__stop--hi" offset="0"></stop>' +
    '<stop class="joy-yoji__stop joy-yoji__stop--mid" offset="0.55"></stop>' +
    '<stop class="joy-yoji__stop joy-yoji__stop--lo" offset="1"></stop>' +
    "</radialGradient></defs>" +
    '<g class="joy-yoji__rig"><g class="joy-yoji__motion">' +
    `<path class="joy-yoji__body" d="${m.bodyPath}" fill="url(#${id}-body)"></path>` +
    `<path class="joy-yoji__rim" d="${m.bodyPath}"></path>` +
    `<path class="joy-yoji__shine" d="${m.shinePath}"></path>` +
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
