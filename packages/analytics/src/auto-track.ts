import type { JoyAnalyticsClient } from './client.js';

export interface AutoTrackOptions {
  root?: EventTarget;
  getPath?: () => string | undefined;
}

const activeTeardowns = new WeakMap<EventTarget, () => void>();

function isElementDisabledOrLoading(el: Element): boolean {
  if (el.hasAttribute('disabled')) return true;
  if ('disabled' in el && (el as HTMLButtonElement).disabled === true) return true;
  if (el.getAttribute('aria-disabled') === 'true') return true;
  if (el.getAttribute('aria-busy') === 'true') return true;
  if (el.classList && el.classList.contains('joy-button--loading')) return true;
  return false;
}

function parseTrackProps(raw: string | null): Record<string, unknown> | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Malformed JSON: fail-silent
  }
  return undefined;
}

/**
 * Installs delegated click auto-tracking on `[data-track]` elements.
 * Idempotent per root target; returns a teardown function.
 */
export function installAutoTrack(
  client: JoyAnalyticsClient,
  options: AutoTrackOptions = {}
): () => void {
  const root: EventTarget | undefined =
    options.root ??
    (typeof globalThis !== 'undefined' && 'document' in globalThis
      ? (globalThis as { document?: EventTarget }).document
      : undefined);

  if (!root || typeof root.addEventListener !== 'function') {
    return () => {};
  }

  const existing = activeTeardowns.get(root);
  if (existing) {
    return existing;
  }

  const getPath =
    options.getPath ??
    (() => {
      if (typeof globalThis !== 'undefined' && 'location' in globalThis) {
        const loc = (globalThis as { location?: { pathname?: string } }).location;
        return loc?.pathname;
      }
      return undefined;
    });

  const handler = (event: Event): void => {
    const target = event.target as Element | null;
    if (!target || typeof target.closest !== 'function') return;

    const tracked = target.closest('[data-track]');
    if (!tracked) return;
    if (isElementDisabledOrLoading(tracked)) return;

    const name = tracked.getAttribute('data-track');
    if (!name) return;

    const props = parseTrackProps(tracked.getAttribute('data-track-props'));
    client.track(name, props, getPath());
  };

  root.addEventListener('click', handler, { capture: true });

  const teardown = (): void => {
    root.removeEventListener('click', handler, { capture: true });
    // A stale teardown must not unregister a newer install on the same root
    if (activeTeardowns.get(root) === teardown) activeTeardowns.delete(root);
  };

  activeTeardowns.set(root, teardown);
  return teardown;
}
