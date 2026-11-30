<script lang="ts">
  import type { Snippet } from 'svelte';
  import { AlertCircle } from '@montionugera/joy-icons';
  import { openOverlay, trapFocus } from './overlay-utils.js';
  import { overlayExitMs } from './overlay-motion.js';

  interface Props {
    title?: string;
    okText?: string;
    cancelText?: string;
    open?: boolean;
    /**
     * Called with the next open state whenever the user opens or closes the panel (trigger click,
     * Escape, outside click, confirm, cancel). Not called on mount, nor when the parent changes
     * `open` itself. Works alongside `bind:open`.
     */
    onopenchange?: (open: boolean) => void;
    onconfirm?: () => void;
    oncancel?: () => void;
    children?: Snippet;
    class?: string;
    /** The root element (`.joy-popconfirm`). */
    ref?: HTMLDivElement | null;
    [key: string]: any;
  }

  let {
    title = 'Are you sure?',
    okText = 'Confirm',
    cancelText = 'Cancel',
    open = $bindable(false),
    onopenchange,
    onconfirm,
    oncancel,
    children,
    class: className = '',
    ref = $bindable(null),
    ...rest
  }: Props = $props();

  const uid = $props.id();
  const titleId = `${uid}-title`;

  let triggerEl = $state<HTMLDivElement | null>(null);
  let panelEl = $state<HTMLDivElement | null>(null);

  // Single write path for user-driven open changes: keeps `bind:open` in sync and notifies once.
  function setOpen(next: boolean) {
    if (open === next) return;
    open = next;
    onopenchange?.(next);
  }

  const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

  // A trigger without its own focusable control (plain text, an icon) makes the wrapper the button.
  let selfTrigger = $state(false);
  $effect(() => {
    void children;
    if (triggerEl) selfTrigger = !triggerEl.querySelector(FOCUSABLE);
  });

  function focusTrigger() {
    (triggerEl?.querySelector<HTMLElement>(FOCUSABLE) ?? (selfTrigger ? triggerEl : null))?.focus();
  }

  function handleTriggerKeydown(e: KeyboardEvent) {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    setOpen(!open);
  }

  // openOverlay gives Escape + outside-click dismissal and fixed positioning (above the trigger's
  // overflow:hidden ancestors, in the popover layer). It does not focus anything, so focus the first
  // button on open and hand focus back to the trigger on every way out.
  $effect(() => {
    if (!open || !triggerEl || !panelEl) return;
    const handle = openOverlay({
      anchor: triggerEl,
      panel: panelEl,
      onClose: () => {
        setOpen(false);
        focusTrigger();
      },
      // The panel lingers 140ms with data-state="closed" and must not jump while it fades.
      keepPlacement: true
    });
    panelEl.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    const release = trapFocus(panelEl);
    return () => {
      release();
      handle.dispose();
    };
  });

  // Keeps the panel mounted with data-state="closed" for the 140ms exit animation (0 under reduced motion).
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

  function settle(callback?: () => void) {
    setOpen(false);
    focusTrigger();
    callback?.();
  }
</script>

<div bind:this={ref} class="joy-popconfirm {className}" {...rest}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions, a11y_no_noninteractive_tabindex -->
  <div
    bind:this={triggerEl}
    class="joy-popconfirm__trigger"
    role={selfTrigger ? 'button' : undefined}
    tabindex={selfTrigger ? 0 : undefined}
    aria-haspopup={selfTrigger ? 'dialog' : undefined}
    aria-expanded={selfTrigger ? open : undefined}
    onclick={() => setOpen(!open)}
    onkeydown={handleTriggerKeydown}
  >
    {#if children}
      {@render children()}
    {/if}
  </div>

  {#if open || present}
    <div bind:this={panelEl} class="joy-popconfirm__panel" data-state={open ? 'open' : 'closed'} inert={!open} role="alertdialog" aria-labelledby={titleId}>
      <div class="joy-popconfirm__title">
        <span class="joy-popconfirm__icon"><AlertCircle size="1rem" /></span>
        <span id={titleId}>{title}</span>
      </div>
      <div class="joy-popconfirm__buttons">
        <button
          type="button"
          class="joy-button joy-button--ghost joy-button--sm"
          onclick={() => settle(oncancel)}
        >
          {cancelText}
        </button>
        <button
          type="button"
          class="joy-button joy-button--solid joy-button--sm"
          onclick={() => settle(onconfirm)}
        >
          {okText}
        </button>
      </div>
    </div>
  {/if}
</div>
