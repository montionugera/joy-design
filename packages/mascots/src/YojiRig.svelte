<script lang="ts">
  import './mascot.css';
  import { rigModel, SPARKLES, ZZ, LUMA_MATRIX, plushFailed } from './yoji-rig.js';
  import { createYojiMotion, prefersReducedMotion } from './yoji-motion.js';
  import { PLUSH_ASSETS } from './plush-assets.js';
  import type { YojiRigProps } from './yoji-rig.js';

  let { shape, finish, set, palette, color, mood, eyes, size, interactive, showBubble, label, decorative }: YojiRigProps = $props();

  const uid = $props.id();
  let failedKey: string | null = $state(null);
  const rigProps = $derived({ shape, finish, set, palette, color, mood, eyes, size, interactive, showBubble, label, decorative });
  const asked = $derived(rigModel(rigProps));
  // A plush picture that failed to load renders flat; a different picture gets a fresh try.
  const m = $derived(asked.plush && asked.plush.key === failedKey ? rigModel({ ...rigProps, finish: 'flat' }) : asked);
  const moodKey = $derived(m.mood);
  const isInteractive = $derived(m.interactive);
  const REST = { blink: false, x: 0, y: 0, hop: false };
  let motion = $state(REST);
  let root: HTMLSpanElement | undefined = $state();

  $effect(() => {
    const el = root;
    if (!el) return;
    const engine = createYojiMotion({ mood: moodKey, reducedMotion: prefersReducedMotion(), onChange: (s) => (motion = s) });
    engine.start();
    const follow = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      engine.pointAt(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    };
    const tap = () => engine.hop();
    if (isInteractive) {
      window.addEventListener('pointermove', follow);
      el.addEventListener('pointerdown', tap);
    }
    return () => {
      window.removeEventListener('pointermove', follow);
      el.removeEventListener('pointerdown', tap);
      engine.stop();
      motion = REST;
    };
  });
</script>

<span
  bind:this={root}
  class="{m.className}{motion.blink ? ' joy-yoji--blink' : ''}{motion.hop ? ' joy-yoji--hop' : ''}"
  data-shape={m.shape}
  data-color={m.color}
  data-mood={m.mood}
  data-eyes={m.eyes}
  data-finish={m.finish}
  data-eye-tone={m.eyeTone}
  data-set={m.plush ? m.set : undefined}
  data-palette={m.plush ? m.palette : undefined}
  style={m.style}
>
  <svg class="joy-yoji__svg" viewBox="0 0 100 100" width={m.size} height={m.size} focusable="false" {...m.svgA11y}>
    <defs>
      {#if m.plush}
        <filter id="{uid}-tint" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values={LUMA_MATRIX} />
          <feComponentTransfer>
            <feFuncR type="table" tableValues={m.plush.table.r} />
            <feFuncG type="table" tableValues={m.plush.table.g} />
            <feFuncB type="table" tableValues={m.plush.table.b} />
          </feComponentTransfer>
        </filter>
      {:else}
        <radialGradient id="{uid}-body" cx="0.38" cy="0.3" r="0.78">
          <stop class="joy-yoji__stop joy-yoji__stop--hi" offset="0" />
          <stop class="joy-yoji__stop joy-yoji__stop--mid" offset="0.55" />
          <stop class="joy-yoji__stop joy-yoji__stop--lo" offset="1" />
        </radialGradient>
      {/if}
    </defs>
    <g class="joy-yoji__rig">
      <g class="joy-yoji__motion">
        {#if m.plush}
          {@const key = m.plush.key}
          <image
            class="joy-yoji__plush"
            href={PLUSH_ASSETS[key]}
            x="0"
            y="0"
            width="100"
            height="100"
            filter="url(#{uid}-tint)"
            onerror={() => (failedKey = plushFailed(key))}
          />
        {:else}
          <path class="joy-yoji__body" d={m.bodyPath} fill="url(#{uid}-body)" />
          <path class="joy-yoji__rim" d={m.bodyPath} />
          <path class="joy-yoji__shine" d={m.shinePath} />
        {/if}
        <g class="joy-yoji__gaze" style="transform:{m.gazeTransform(motion.x, motion.y)}">
          <g class="joy-yoji__face" transform={m.faceTransform}>
            {#key m.eyes}
              <g class="joy-yoji__eyes">
                {#each m.eyePaths as eye}
                  <path class="joy-yoji__eye-shadow joy-yoji__eye-shadow--{eye.kind}" d={eye.d} transform="translate(0 3)" />
                {/each}
                {#each m.eyePaths as eye}
                  <path class="joy-yoji__eye joy-yoji__eye--{eye.kind}" d={eye.d} />
                {/each}
              </g>
            {/key}
          </g>
        </g>
      </g>
    </g>
    {#if m.accessory === 'zz'}
      <g class="joy-yoji__accessory joy-yoji__zz">
        {#each ZZ as d}<path {d} />{/each}
      </g>
    {:else if m.accessory === 'sparkles'}
      <g class="joy-yoji__accessory joy-yoji__sparkles">
        {#each SPARKLES as d}<path {d} />{/each}
      </g>
    {/if}
  </svg>
  {#if m.accessory === 'dots'}
    <span class="joy-yoji__bubble joy-thinking-dots joy-thinking-dots--sm" {...m.bubbleA11y}>
      <span class="joy-thinking-dots__dot" aria-hidden="true"></span>
      <span class="joy-thinking-dots__dot" aria-hidden="true"></span>
      <span class="joy-thinking-dots__dot" aria-hidden="true"></span>
      <span class="joy-thinking-dots__label">Thinking...</span>
    </span>
  {/if}
</span>
