/** Overlay exit length; matches --joy-duration-overlay (140ms, --joy-ease-overlay out-quint) in joy-tokens. */
export const OVERLAY_EXIT_MS = 140;

/**
 * How long a closing Modal / Drawer / Popconfirm / CommandPalette stays mounted with data-state="closed" so its
 * exit animation can play. 0 under prefers-reduced-motion (and without matchMedia), so it unmounts at once.
 */
export function overlayExitMs(): number {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 0;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : OVERLAY_EXIT_MS;
}
