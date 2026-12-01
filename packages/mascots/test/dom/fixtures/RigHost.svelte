<script>
  import YojiRig from '../../../src/YojiRig.svelte';
  let { initial } = $props();
  let current = $state({ ...initial });
  export function set(next) {
    current = { ...current, ...next };
  }
</script>

<YojiRig {...current} />
