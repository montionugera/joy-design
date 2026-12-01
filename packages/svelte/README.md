# @montionugera/joy-svelte

Svelte 5 components for the Joy design system. Ships `.svelte` source (no build step), so your Svelte toolchain (Vite + `@sveltejs/vite-plugin-svelte` or SvelteKit) compiles it.

## Install

The package is published only to GitHub Packages (npmjs.org is no longer published to). Add an `.npmrc` to the consuming repo:

```ini
@montionugera:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${JOYMIFY_PACKAGES_READ_TOKEN}
```

`JOYMIFY_PACKAGES_READ_TOKEN` is a classic GitHub token with the `read:packages` scope, or the `GITHUB_TOKEN` of a GitHub Actions job whose repository has read access to the package. See the root `README.md` for CI and Docker builds.

Then install it with the tokens package (the stylesheet lives there):

```bash
pnpm add @montionugera/joy-svelte @montionugera/joy-tokens
```

`@montionugera/joy-icons` and `@montionugera/joy-brand` come in as dependencies. Peer dependency: `svelte` ^5.0.0.

## Styles

Import the stylesheet once, in your root layout or entry file:

```ts
import '@montionugera/joy-tokens/theme.css';
```

Light is the default; the OS dark preference (`prefers-color-scheme: dark`) switches to dark automatically. Set `data-theme="dark"` or `data-theme="light"` on `<html>` to force a theme.

## Usage (Svelte 5 runes)

```svelte
<script lang="ts">
  import { Button, Input } from '@montionugera/joy-svelte';

  let name = $state('');
  let count = $state(0);
</script>

<Input bind:value={name} placeholder="Your name" />

<Button variant="solid" size="md" onclick={() => count++}>
  Clicked {count} times
</Button>
```

Components take callback props (`onclick`, `oninput`) and snippet props (`children`, `iconStart`, `iconEnd`, `prefix`, `suffix`) instead of Svelte 4 events and slots.

## Components

Everything is a named export of `src/lib/index.ts` (buttons, inputs, forms, overlays, tables, charts, landing sections and more). Browse the source in `src/lib/` or the repository README for the full catalogue.

## License

MIT
