import { useEffect, useId, useRef, useState } from "react";
import type { YojiRigProps } from "../../src/yoji-rig.js";
import { rigModel, SPARKLES, ZZ } from "../../src/yoji-rig.js";
import {
  createYojiMotion,
  prefersReducedMotion,
} from "../../src/yoji-motion.js";
import type { YojiMotionState } from "../../src/yoji-motion.js";

export type { YojiRigProps };

const REST: YojiMotionState = { blink: false, x: 0, y: 0, hop: false };

export function YojiRig(props: YojiRigProps) {
  const m = rigModel(props);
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
      style={{ width: `${m.size}px`, height: `${m.size}px` }}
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
          <radialGradient id={`${uid}-body`} cx="0.38" cy="0.3" r="0.78">
            <stop className="joy-yoji__stop joy-yoji__stop--hi" offset="0" />
            <stop
              className="joy-yoji__stop joy-yoji__stop--mid"
              offset="0.55"
            />
            <stop className="joy-yoji__stop joy-yoji__stop--lo" offset="1" />
          </radialGradient>
        </defs>
        <g className="joy-yoji__rig">
          <g className="joy-yoji__motion">
            <path
              className="joy-yoji__body"
              d={m.bodyPath}
              fill={`url(#${uid}-body)`}
            />
            <path className="joy-yoji__rim" d={m.bodyPath} />
            <path className="joy-yoji__shine" d={m.shinePath} />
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
          role="status"
          aria-live="polite"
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
