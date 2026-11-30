<script lang="ts">
  interface Props {
    size?: 'sm' | 'md';
    label?: string;
    class?: string;
    ref?: HTMLSpanElement | null;
    [key: string]: any;
  }

  let {
    size = 'sm',
    label = 'Thinking...',
    class: className = '',
    ref = $bindable(null),
    ...rest
  }: Props = $props();
</script>

<span
  bind:this={ref}
  class="joy-thinking-dots joy-thinking-dots--{size} {className}"
  role="status"
  aria-live="polite"
  {...rest}
>
  <span class="joy-thinking-dots__dot" aria-hidden="true"></span>
  <span class="joy-thinking-dots__dot" aria-hidden="true"></span>
  <span class="joy-thinking-dots__dot" aria-hidden="true"></span>
  <span class="joy-thinking-dots__label">{label}</span>
</span>
