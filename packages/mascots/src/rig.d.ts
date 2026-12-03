import type { YojiRigProps } from "./yoji-rig.js";

export * from "./yoji-rig.js";
export { createYojiMotion, prefersReducedMotion } from "./yoji-motion.js";
export type { YojiMotion, YojiMotionState } from "./yoji-motion.js";
export { PLUSH_URLS } from "./plush-urls.js";

/** Maps a plush key such as "yoji-fluffy-honey@2x" to the picture URL. Defaults to PLUSH_URLS. */
export type YojiPlushUrl = (key: string) => string;

export interface MountedYojiRig {
  /** The rig's root span, or null after destroy(). */
  readonly element: HTMLSpanElement | null;
  /** Merges the props into the current ones and re-renders in place. Does nothing after destroy(). */
  update(next?: YojiRigProps): void;
  /** Stops the motion timers, removes the listeners and removes the rig from the DOM. Safe to call twice. */
  destroy(): void;
}

/** Static YojiRig markup, identical to the Svelte and React components. `id` must be a unique plain identifier (letter, then letters, digits, _ or -); anything else throws. */
export function renderYojiRig(
  props: YojiRigProps | undefined,
  id: string,
  urlOf?: YojiPlushUrl,
): string;

/** Mounts a live YojiRig at the end of `container`. Decorative when `decorative` is true or `label` is empty. */
export function mountYojiRig(
  container: Element,
  props?: YojiRigProps,
  urlOf?: YojiPlushUrl,
): MountedYojiRig;
