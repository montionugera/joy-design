import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { YojiRigProps } from "../../src/yoji-rig.js";
import {
  rigModel,
  SPARKLES,
  ZZ,
  LUMA_MATRIX,
  plushFailed,
} from "../../src/yoji-rig.js";
import { PLUSH_URLS } from "../../src/plush-urls.js";
import {
  createYojiMotion,
  prefersReducedMotion,
} from "../../src/yoji-motion.js";
import type { YojiMotionState } from "../../src/yoji-motion.js";

export type { YojiRigProps };

const REST: YojiMotionState = { blink: false, x: 0, y: 0, hop: false };

/** The model's inline style string as a React style object (custom properties kept as-is). */
const styleObject = (css: string) =>
  Object.fromEntries(
    css.split(";").map((decl) => {
      const i = decl.indexOf(":");
      return [decl.slice(0, i), decl.slice(i + 1)];
    }),
  ) as CSSProperties;

export function YojiRig(props: YojiRigProps) {
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const asked = rigModel(props);
  // A plush picture that failed to load renders flat; a different picture gets a fresh try.
  const m =
    asked.plush && asked.plush.key === failedKey
      ? rigModel({ ...props, finish: "flat" })
      : asked;
  const plushKey = m.plush?.key;
  const uid = useId().replace(/[^\w-]/g, "");
  const root = useRef<HTMLSpanElement>(null);
  const [motion, setMotion] = useState(REST);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const engine = createYojiMotion({
      mood: m.mood,
      reducedMotion: prefersReducedMotion(),
      onChange: setMotion,
    });
    engine.start();
    const follow = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      engine.pointAt(
        e.clientX - (r.left + r.width / 2),
        e.clientY - (r.top + r.height / 2),
      );
    };
    const tap = () => engine.hop();
    if (m.interactive) {
      window.addEventListener("pointermove", follow);
      el.addEventListener("pointerdown", tap);
    }
    return () => {
      window.removeEventListener("pointermove", follow);
      el.removeEventListener("pointerdown", tap);
      engine.stop();
      setMotion(REST);
    };
  }, [m.mood, m.interactive]);

  return (
    <span
      ref={root}
      className={`${m.className}${motion.blink ? " joy-yoji--blink" : ""}${motion.hop ? " joy-yoji--hop" : ""}`}
      data-shape={m.shape}
      data-color={m.color}
      data-mood={m.mood}
      data-eyes={m.eyes}
      data-finish={m.finish}
      data-eye-tone={m.eyeTone}
      data-set={m.plush ? m.set : undefined}
      data-palette={m.plush ? m.palette : undefined}
      style={styleObject(m.style)}
    >
      <svg
        className="joy-yoji__svg"
        viewBox="0 0 100 100"
        width={m.size}
        height={m.size}
        focusable="false"
        {...m.svgA11y}
      >
        <defs>
          {m.plush ? (
            <filter id={`${uid}-tint`} colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={LUMA_MATRIX} />
              <feComponentTransfer>
                <feFuncR type="table" tableValues={m.plush.table.r} />
                <feFuncG type="table" tableValues={m.plush.table.g} />
                <feFuncB type="table" tableValues={m.plush.table.b} />
              </feComponentTransfer>
            </filter>
          ) : (
            <radialGradient id={`${uid}-body`} cx="0.38" cy="0.3" r="0.78">
              <stop className="joy-yoji__stop joy-yoji__stop--hi" offset="0" />
              <stop
                className="joy-yoji__stop joy-yoji__stop--mid"
                offset="0.55"
              />
              <stop className="joy-yoji__stop joy-yoji__stop--lo" offset="1" />
            </radialGradient>
          )}
        </defs>
        <g className="joy-yoji__rig">
          <g className="joy-yoji__motion">
            {plushKey ? (
              <image
                className="joy-yoji__plush"
                href={PLUSH_URLS[plushKey]}
                x="0"
                y="0"
                width="100"
                height="100"
                filter={`url(#${uid}-tint)`}
                onError={() => setFailedKey(plushFailed(plushKey))}
              />
            ) : (
              <>
                <path
                  className="joy-yoji__body"
                  d={m.bodyPath}
                  fill={`url(#${uid}-body)`}
                />
                <path className="joy-yoji__rim" d={m.bodyPath} />
                <path className="joy-yoji__shine" d={m.shinePath} />
              </>
            )}
            <g
              className="joy-yoji__gaze"
              style={{ transform: m.gazeTransform(motion.x, motion.y) }}
            >
              <g className="joy-yoji__face" transform={m.faceTransform}>
                <g className="joy-yoji__eyes" key={m.eyes}>
                  {m.eyePaths.map((eye, i) => (
                    <path
                      key={`s${i}`}
                      className={`joy-yoji__eye-shadow joy-yoji__eye-shadow--${eye.kind}`}
                      d={eye.d}
                      transform="translate(0 3)"
                    />
                  ))}
                  {m.eyePaths.map((eye, i) => (
                    <path
                      key={`e${i}`}
                      className={`joy-yoji__eye joy-yoji__eye--${eye.kind}`}
                      d={eye.d}
                    />
                  ))}
                </g>
              </g>
            </g>
          </g>
        </g>
        {m.accessory === "zz" && (
          <g className="joy-yoji__accessory joy-yoji__zz">
            {ZZ.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
        )}
        {m.accessory === "sparkles" && (
          <g className="joy-yoji__accessory joy-yoji__sparkles">
            {SPARKLES.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
        )}
      </svg>
      {m.accessory === "dots" && (
        <span
          className="joy-yoji__bubble joy-thinking-dots joy-thinking-dots--sm"
          {...m.bubbleA11y}
        >
          <span className="joy-thinking-dots__dot" aria-hidden="true"></span>
          <span className="joy-thinking-dots__dot" aria-hidden="true"></span>
          <span className="joy-thinking-dots__dot" aria-hidden="true"></span>
          <span className="joy-thinking-dots__label">Thinking...</span>
        </span>
      )}
    </span>
  );
}
