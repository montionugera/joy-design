<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Close } from '@montionugera/joy-icons';
  import { lockBodyScroll, registerDialog, trapFocus, type DialogHandle } from './overlay-utils.js';
  import { createOpenerTracker } from './dialog-opener.js';
  import { overlayExitMs } from './overlay-motion.js';

  interface Props {
    open?: boolean;
    title?: string;
    placement?: 'right' | 'left';
    onclose?: () => void;
    children?: Snippet;
    footer?: Snippet;
    class?: string;
    /** The drawer panel (`.joy-drawer`). */
    ref?: HTMLDivElement | null;
    [key: string]: any;
  }

  let {
    open = false,
    title = '',
    placement = 'right',
    onclose,
    children,
    footer,
    class: className = '',
    ref = $bindable(null),
    ...rest
  }: Props = $props();

  // Unique per instance, so several drawers/modals never share a label id.
  const uid = $props.id();
  const titleId = `${uid}-title`;

  // Set while open; only the topmost dialog answers Escape (a modal opened from a drawer closes alone).
  let dialog: DialogHandle | null = null;

  function handleKeydown(e: KeyboardEvent) {
    // A popover/menu/tooltip inside the drawer claims Escape (preventDefault) to close itself first, and so do
    // dialogs: the claim keeps an outer dialog listening later in the same event from closing too.
    if (e.key === 'Escape' && open && !e.defaultPrevented && dialog?.isTopmost()) {
      e.preventDefault();
      onclose?.();
    }
  }

  // Captured before the dialog's children mount, so an autofocused child cannot become the "opener" (see dialog-opener.ts).
  const opener = createOpenerTracker();
  $effect.pre(() => opener.sync(open));

  // Keeps the dialog mounted with data-state="closed" for the 140ms exit animation (0 under reduced motion).
  let present = $state(false);
  $effect(() => {
    if (open) {
      present = true;
      return;
    }
    const ms = overlayExitMs();
    if (ms === 0) {
      present = false;
      return;
    }
    const timer = setTimeout(() => (present = false), ms);
    return () => clearTimeout(timer);
  });

  $effect(() => {
    if (!open || !ref) return;
    const previouslyFocused = opener.current;
    const unlock = lockBodyScroll();
    const handle = registerDialog();
    dialog = handle;
    const cleanupTrap = trapFocus(ref);
    return () => {
      cleanupTrap();
      handle.unregister();
      if (dialog === handle) dialog = null;
      unlock();
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  });
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open || present}
  <div
    class="joy-drawer-backdrop"
    class:joy-drawer-backdrop--left={placement === 'left'}
    role="presentation"
    data-state={open ? 'open' : 'closed'}
    inert={!open}
    onclick={(e) => { if (open && e.target === e.currentTarget) onclose?.(); }}
  >
    <div
      {...rest}
      bind:this={ref}
      data-state={open ? 'open' : 'closed'}
      class="joy-drawer {className}"
      class:joy-drawer--left={placement === 'left'}
      role="dialog"
      aria-modal="true"
      aria-labelledby={rest['aria-labelledby'] ?? (title ? titleId : undefined)}
      aria-label={rest['aria-label'] ?? (title ? undefined : 'Drawer')}
    >
      <div class="joy-drawer__header">
        {#if title}
          <h3 id={titleId} class="joy-drawer__title">{title}</h3>
        {/if}
        <button
          type="button"
          class="joy-drawer__close"
          onclick={() => onclose?.()}
          aria-label="Close drawer"
        >
          <Close size="1.25rem" />
        </button>
      </div>

      <div class="joy-drawer__body">
        {#if children}
          {@render children()}
        {/if}
      </div>

      {#if footer}
        <div class="joy-drawer__footer">
          {@render footer()}
        </div>
      {/if}
    </div>
  </div>
{/if}
