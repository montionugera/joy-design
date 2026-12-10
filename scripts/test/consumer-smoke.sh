#!/usr/bin/env bash
# Tarball test for the six published packages (spec I-077, Phase 2 part 3).
#
# Packs @montionugera/joy-tokens, icons, brand, react, svelte and mascots exactly as `pnpm publish`
# would, installs the tarballs into a fresh Vite + React 19 app in a temporary folder outside
# this workspace, then type-checks, builds and renders that app, and server-renders
# joy-svelte through Vite (source-exported, so it is compiled by the consumer). It is the only check that
# loads the built output: the unit tests load src/ through their helpers.
#
# Usage: scripts/test/consumer-smoke.sh   (from anywhere; needs network for the app's own deps)
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)"
packages=(tokens icons brand react svelte mascots)

fail() {
  echo "consumer-smoke: FAIL: $*" >&2
  exit 1
}

work="$(mktemp -d "${TMPDIR:-/tmp}/joy-consumer-smoke.XXXXXX")"
work="$(cd "$work" && pwd -P)"
trap 'rm -rf "$work"' EXIT

case "$work/" in
  "$repo_root"/*) fail "temporary folder $work is inside the repo" ;;
esac

# Paths every tarball may contain, as one anchored pattern per package (the `files` table).
allowed_pattern() {
  case "$1" in
    tokens | react) echo '^package/(package\.json|LICENSE|dist/.+)$' ;;
    icons) echo '^package/(package\.json|PROVENANCE\.md|dist/.+|src/index\.ts|src/index\.d\.ts|src/[^/]+\.svelte)$' ;;
    brand) echo '^package/(package\.json|PROVENANCE\.md|src/.+|assets/.+)$' ;;
    svelte) echo '^package/(package\.json|LICENSE|README\.md|src/lib/.+)$' ;;
    mascots) echo '^package/(package\.json|PROVENANCE\.md|assets/[^/]+\.webp|assets-3d/[^/]+\.(glb|json)|dist/.+|src/(index\.ts|index\.d\.ts|data\.js|data\.d\.ts|urls\.js|assets\.js|assets\.d\.ts|mascot\.css|yoji-rig\.js|yoji-rig\.d\.ts|yoji-motion\.js|yoji-motion\.d\.ts|plush-urls\.js|plush-urls\.d\.ts|plush-assets\.js|plush-assets\.d\.ts|rig\.js|rig\.d\.ts|yoji-3d\.js|yoji-3d\.d\.ts)|src/[^/]+\.svelte)$' ;;
  esac
}

# Paths every tarball must contain: each entry point named in that package's exports.
required_files() {
  case "$1" in
    tokens) echo "dist/theme.css dist/tailwind-theme.css dist/index.js dist/index.cjs dist/index.d.ts" ;;
    icons) echo "dist/react.js dist/react.d.ts dist/react/Check.js dist/react/Check.d.ts src/index.ts src/index.d.ts src/Check.svelte PROVENANCE.md" ;;
    brand) echo "src/index.js src/index.d.ts src/sfx/index.js src/geometry.js src/render.js src/layout.js src/outlines.generated.js assets/mark.svg assets/favicon.svg assets/sfx/win.mp3 assets/sfx/milestone.mp3 PROVENANCE.md" ;;
    react) echo "dist/index.js dist/index.d.ts dist/Button.js dist/Button.d.ts dist/Tabs.js dist/BrandMark.js" ;;
    svelte) echo "LICENSE src/lib/index.ts src/lib/Badge.svelte src/lib/Button.svelte src/lib/Modal.svelte" ;;
    mascots) echo "assets/yoji-idle.webp assets/yoji-idle@2x.webp assets/yoji-fluffy-honey.webp assets/yoji-fluffy-star@2x.webp assets/yoji-velvet-cloud@2x.webp assets-3d/YojiFluffy.glb assets-3d/yoji-fluffy-clips.json src/rig.js src/rig.d.ts src/plush-urls.js src/plush-urls.d.ts src/plush-assets.js src/plush-assets.d.ts src/yoji-3d.js src/yoji-3d.d.ts dist/react.js dist/react.d.ts dist/react/Mascot.js src/index.ts src/data.js src/urls.js src/assets.js src/Mascot.svelte src/mascot.css PROVENANCE.md" ;;
  esac
}

tarball_of() {
  echo "$work/tarballs/$1"/*.tgz
}

echo "==> 1/7 Building joy-icons, joy-react and joy-mascots"
(cd "$repo_root" && pnpm --filter @montionugera/joy-icons build)
(cd "$repo_root" && pnpm --filter @montionugera/joy-react build)
(cd "$repo_root" && pnpm --filter @montionugera/joy-mascots build)

echo "==> 2/7 Packing the six packages"
for pkg in "${packages[@]}"; do
  mkdir -p "$work/tarballs/$pkg"
  (cd "$repo_root/packages/$pkg" && pnpm pack --pack-destination "$work/tarballs/$pkg" > /dev/null)
  [ -f "$(tarball_of "$pkg")" ] || fail "pnpm pack produced no single tarball for $pkg"
done

echo "==> 3/7 Checking tarball contents"
for pkg in "${packages[@]}"; do
  tgz="$(tarball_of "$pkg")"
  list="$work/tarballs/$pkg/files.txt"
  tar -tzf "$tgz" | sort > "$list"
  echo "--- $(basename "$tgz"): $(wc -l < "$list" | tr -d ' ') files"
  if grep -E '(^|/)(test|tests|__tests__)/|\.test\.|\.spec\.|\.stories\.' "$list"; then
    fail "$pkg tarball contains a test or story file (listed above)"
  fi
  if grep -Ev "$(allowed_pattern "$pkg")" "$list"; then
    fail "$pkg tarball contains a path outside its files allowlist (listed above)"
  fi
  for required in $(required_files "$pkg"); do
    grep -qx "package/$required" "$list" || fail "$pkg tarball is missing $required"
  done
  pkg_json="$work/tarballs/$pkg/package.json"
  tar -xOzf "$tgz" package/package.json > "$pkg_json"
  if grep -n 'workspace:' "$pkg_json"; then
    fail "$pkg tarball package.json still contains a workspace: range (listed above)"
  fi
  # The components pin the icons and tokens they were built against: a stale pin ships missing icons.
  if [ "$pkg" = react ] || [ "$pkg" = svelte ]; then
    for dep in icons tokens; do
      want="$(node -p 'require(process.argv[1]).version' "$repo_root/packages/$dep/package.json")"
      got="$(node -p 'require(process.argv[1]).dependencies["@montionugera/joy-" + process.argv[2]] ?? "(none)"' "$pkg_json" "$dep")"
      [ "$got" = "$want" ] || fail "$pkg tarball depends on @montionugera/joy-$dep $got, but packages/$dep is $want"
    done
  fi
done

echo "==> 4/7 Creating the consumer app in $work/app"
app="$work/app"
mkdir -p "$app/src"

TOKENS_TGZ="$(tarball_of tokens)" ICONS_TGZ="$(tarball_of icons)" BRAND_TGZ="$(tarball_of brand)" REACT_TGZ="$(tarball_of react)" SVELTE_TGZ="$(tarball_of svelte)" MASCOTS_TGZ="$(tarball_of mascots)" \
  node -e '
const fs = require("node:fs");
const tarballs = {
  "@montionugera/joy-tokens": "file:" + process.env.TOKENS_TGZ,
  "@montionugera/joy-icons": "file:" + process.env.ICONS_TGZ,
  "@montionugera/joy-brand": "file:" + process.env.BRAND_TGZ,
  "@montionugera/joy-react": "file:" + process.env.REACT_TGZ,
  "@montionugera/joy-svelte": "file:" + process.env.SVELTE_TGZ,
  "@montionugera/joy-mascots": "file:" + process.env.MASCOTS_TGZ,
};
const pkg = {
  name: "joy-consumer-smoke",
  private: true,
  version: "0.0.0",
  type: "module",
  dependencies: { ...tarballs, react: "^19.0.0", "react-dom": "^19.0.0", svelte: "^5.57.1" },
  devDependencies: {
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^5.0.0",
    "@sveltejs/vite-plugin-svelte": "^6.0.0",
    typescript: "^5.9.3",
    vite: "^7.0.0",
  },
  // joy-react depends on the other three by version; the overrides make those transitive
  // dependencies resolve to the local tarballs too, so nothing is fetched from the registry.
  pnpm: { overrides: tarballs, onlyBuiltDependencies: ["esbuild"] },
};
fs.writeFileSync(process.argv[1], JSON.stringify(pkg, null, 2) + "\n");
' "$app/package.json"

cat > "$app/index.html" << 'EOF'
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>joy consumer smoke</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
EOF

cat > "$app/vite.config.ts" << 'EOF'
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({ plugins: [react()] });
EOF

cat > "$app/tsconfig.json" << 'EOF'
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": false,
    "isolatedModules": true,
    "types": ["vite/client"]
  },
  "include": ["src"]
}
EOF

cat > "$app/src/main.tsx" << 'EOF'
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@montionugera/joy-tokens/theme.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
EOF

cat > "$app/src/App.tsx" << 'EOF'
import * as JoyReact from '@montionugera/joy-react';
import { Button, Tabs, BrandMark, SoundTile, SoundController, type ButtonProps, type TabItem, type BrandMarkProps } from '@montionugera/joy-react';
import { Check, type IconProps } from '@montionugera/joy-icons/react';
import { MARK } from '@montionugera/joy-brand';
import { tokens } from '@montionugera/joy-tokens';
import { Mascot } from '@montionugera/joy-mascots/react';
import '@montionugera/joy-mascots/mascot.css';
import { sfxUrl, SFX_NAMES, type SfxName } from '@montionugera/joy-brand/sfx';

const items: TabItem[] = [
  { key: 'overview', label: 'Overview', content: <p>Overview panel</p> },
  { key: 'usage', label: 'Usage', content: <p>Usage panel</p> },
];

// Guards against the published types degrading to `any`: if they did, these two assignments
// would compile, the expect-error comments would be unused, and the type-check would fail.
// @ts-expect-error variant is a closed union of five strings
export const badVariant: ButtonProps['variant'] = 'not-a-variant';
// @ts-expect-error size is number | string, never a boolean
export const badSize: IconProps['size'] = true;
// @ts-expect-error MARK viewBox is a string, never a number
export const badMark: typeof MARK.viewBox = 123;
// @ts-expect-error surface-canvas token is a string, never a number
export const badToken: typeof tokens['surface-canvas'] = 123;
// @ts-expect-error TabItem key is a string, never a number
export const badTabKey: TabItem['key'] = 123;
// @ts-expect-error BrandMark variant is 'tile' | 'bare'
export const badBrandMarkVariant: BrandMarkProps['variant'] = 'not-a-variant';
// @ts-expect-error SfxName is a closed union of 56 strings
export const badSfx: SfxName = 'not-a-sfx';

// joy-react has sideEffects: false, so a bare import * is tree-shaken; reading its keys keeps every export in the bundle.
export const joyReactExports = Object.keys(JoyReact).length;

export function App() {
  return (
    <main style={{ backgroundColor: tokens['surface-canvas'] }}>
      <BrandMark size={32} variant="tile" title={`Joymify ${MARK.viewBox}`} />
      <Button variant="solid" size="md" iconStart={<Check size={16} />}>
        Save
      </Button>
      <Tabs items={items} />
      <Mascot name="rex" pose="cheer" size={96} label="Rex" />
      <p data-sfx-url={sfxUrl('win')}>{SFX_NAMES.length} sounds</p>
      <SoundTile title="Win chime" category="SFX" duration="0:02" />
      <SoundController sfxVolume={30} />
      <p data-joy-react-exports={joyReactExports}>joy-react exports</p>
    </main>
  );
}
EOF

cat > "$app/ssr-check.mjs" << 'EOF'
// Renders the same four pieces to a string under plain Node. A Vite build only compiles the
// components; this calls them, and it resolves every package through its published exports.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import * as JoyReact from '@montionugera/joy-react';
import { Button, Tabs, BrandMark, SoundTile, SoundController } from '@montionugera/joy-react';
import { Check } from '@montionugera/joy-icons/react';
import { MARK } from '@montionugera/joy-brand';
import { Mascot } from '@montionugera/joy-mascots/react';
import { sfxUrl } from '@montionugera/joy-brand/sfx';
import * as tokens from '@montionugera/joy-tokens';

const require = createRequire(import.meta.url);
const cjsTokens = require('@montionugera/joy-tokens');

const html = renderToStaticMarkup(
  h(
    'main',
    null,
    h(BrandMark, { size: 32, variant: 'tile', title: 'Joymify' }),
    h(Button, { variant: 'solid', size: 'md', iconStart: h(Check, { size: 16 }) }, 'Save'),
    h(Mascot, { name: 'rex', pose: 'cheer', size: 96, label: 'Rex' }),
    h(Tabs, {
      items: [
        { key: 'overview', label: 'Overview', content: 'Overview panel' },
        { key: 'usage', label: 'Usage', content: 'Usage panel' },
      ],
    }),
    h(SoundTile, { title: 'Win chime', category: 'SFX', duration: '0:02' }),
    h(SoundController, { sfxVolume: 30 }),
  ),
);

const needles = [
  'joy-brand-mark',
  MARK.viewBox,
  'joy-button--solid',
  'joy-button__label',
  '<polyline points="20 6 9 17 4 12"',
  'joy-tabs-container',
  'role="tab"',
  'alt="Rex"',
  'rex-cheer',
];
// SoundTile draws Waveform, SoundController at 30% draws Volume1 and Music: icons added in joy-icons 0.3.1.
const soundNeedles = ['joy-sound-tile', '<path d="M10 3v18"', 'joy-sound-controller', '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"', '<path d="M9 18V5l12-2v13"'];
const missing = [...needles, ...soundNeedles].filter((needle) => !html.includes(needle));
if (missing.length > 0) {
  console.error('ssr-check: rendered markup is missing:', missing);
  process.exit(1);
}

const joyReactKeys = Object.keys(JoyReact).length;
if (joyReactKeys === 0) {
  console.error('ssr-check: the joy-react barrel exports nothing');
  process.exit(1);
}
// The consumer bundle: build App.tsx with every joy package bundled in, then render the bundled App.
await build({
  root: process.cwd(),
  configFile: false,
  logLevel: 'error',
  plugins: [react()],
  ssr: { noExternal: [/^@montionugera\//] },
  build: { ssr: 'src/App.tsx', outDir: 'dist-ssr', emptyOutDir: true },
});
const bundled = await import(new URL('./dist-ssr/App.js', import.meta.url).href);
if (bundled.joyReactExports !== joyReactKeys) {
  console.error('ssr-check: the bundled joy-react barrel has', bundled.joyReactExports, 'exports, the package has', joyReactKeys);
  process.exit(1);
}
const appHtml = renderToStaticMarkup(h(bundled.App));
const appMissing = [...soundNeedles, `data-joy-react-exports="${joyReactKeys}"`].filter((needle) => !appHtml.includes(needle));
if (appMissing.length > 0) {
  console.error('ssr-check: the bundled App markup is missing:', appMissing);
  process.exit(1);
}
console.log('ssr-check: bundled App keeps all', joyReactKeys, 'joy-react exports');

const themeCss = fs.readFileSync(fileURLToPath(import.meta.resolve('@montionugera/joy-tokens/theme.css')), 'utf8');
if (!themeCss.includes('--joy-surface-canvas')) {
  console.error('ssr-check: theme.css does not define --joy-surface-canvas');
  process.exit(1);
}
if (Object.keys(tokens).length === 0) {
  console.error('ssr-check: the joy-tokens JavaScript entry exports nothing');
  process.exit(1);
}
if (!cjsTokens || !cjsTokens.tokens || !cjsTokens.tokens['surface-canvas']) {
  console.error('ssr-check: the joy-tokens CommonJS entry failed to load tokens');
  process.exit(1);
}
const winSfx = sfxUrl('win');
if (!winSfx || typeof winSfx !== 'string' || !winSfx.includes('win.mp3')) {
  console.error('ssr-check: sfxUrl("win") did not resolve to a valid win.mp3 url:', winSfx);
  process.exit(1);
}

console.log('ssr-check: rendered', html.length, 'characters of markup');
EOF

cat > "$app/ssr-svelte-check.mjs" << 'EOF'
// joy-svelte ships .svelte/.ts source, so a consumer compiles it. Load the packed tarball through
// Vite SSR with the Svelte plugin and render a component, as an app such as play-joymify would.
import fs from 'node:fs';
import { build, createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

// A plush YojiRig must point at a URL the browser can fetch, never at a server file:/// path.
const checkPlushHtml = (where, html, urlPattern) => {
  const href = html.match(/<image class="joy-yoji__plush" href="([^"]*)"/)?.[1];
  if (!href || html.includes('file:') || !urlPattern.test(href)) {
    console.error(`ssr-svelte-check: ${where} plush YojiRig href is`, href, 'in', html);
    process.exit(1);
  }
  console.log(`ssr-svelte-check: ${where} plush YojiRig href:`, href);
};
// SoundTile draws Waveform, SoundController at 30% draws Volume1 and Music: icons added in joy-icons 0.3.1.
const soundMarkup = (render, lib) =>
  render(lib.SoundTile, { props: { title: 'Win chime', category: 'SFX', duration: '0:02' } }).body +
  render(lib.SoundController, { props: { sfxVolume: 30 } }).body;
const checkSoundHtml = (where, html) => {
  const needles = ['joy-sound-tile', '<path d="M10 3v18"', 'joy-sound-controller', '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"', '<path d="M9 18V5l12-2v13"'];
  const missing = needles.filter((needle) => !html.includes(needle));
  if (missing.length > 0) {
    console.error(`ssr-svelte-check: ${where} SoundTile/SoundController markup is missing`, missing, 'in', html);
    process.exit(1);
  }
  console.log(`ssr-svelte-check: ${where} rendered SoundTile and SoundController`);
};
let joySvelteKeys = 0;
const ssrConfig = {
  root: process.cwd(),
  configFile: false,
  logLevel: 'error',
  plugins: [svelte()],
  resolve: { dedupe: ['svelte', '@montionugera/joy-icons', '@montionugera/joy-brand'] },
  ssr: { noExternal: ['svelte', '@montionugera/joy-svelte', '@montionugera/joy-icons', '@montionugera/joy-mascots', '@montionugera/joy-brand'] },
};

const server = await createServer({
  root: process.cwd(),
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true },
  plugins: [svelte()],
  resolve: { dedupe: ['svelte', '@montionugera/joy-icons', '@montionugera/joy-brand'] },
  ssr: { noExternal: ['svelte', '@montionugera/joy-svelte', '@montionugera/joy-icons', '@montionugera/joy-mascots', '@montionugera/joy-brand'] },
});
try {
  // render() must come from the same svelte instance as the components, so load it through Vite too.
  const { render } = await server.ssrLoadModule('svelte/server');
  const mod = await server.ssrLoadModule('@montionugera/joy-svelte');
  const missingExports = ['Badge', 'Button', 'Modal', 'Tabs', 'Alert', 'Switch', 'Skeleton'].filter((name) => !mod[name]);
  if (missingExports.length > 0) {
    console.error('ssr-svelte-check: joy-svelte does not export:', missingExports);
    process.exit(1);
  }
  const { body } = render(mod.Badge, { props: { variant: 'brand', dot: true } });
  for (const needle of ['joy-badge', 'joy-badge--brand']) {
    if (!body.includes(needle)) {
      console.error('ssr-svelte-check: Badge markup is missing', needle, 'in', body);
      process.exit(1);
    }
  }
  console.log('ssr-svelte-check: rendered Badge:', body);
  joySvelteKeys = Object.keys(mod).length;
  if (joySvelteKeys === 0) {
    console.error('ssr-svelte-check: the joy-svelte barrel exports nothing');
    process.exit(1);
  }
  checkSoundHtml('Vite dev SSR', soundMarkup(render, mod));
  const mascots = await server.ssrLoadModule('@montionugera/joy-mascots');
  const mascotHtml = render(mascots.Mascot, { props: { name: 'rex', pose: 'cheer', label: 'Rex' } }).body;
  if (!mascotHtml.includes('rex-cheer')) {
    console.error('ssr-svelte-check: Mascot markup is missing rex-cheer in', mascotHtml);
    process.exit(1);
  }
  console.log('ssr-svelte-check: rendered Mascot:', mascotHtml);
  const devHtml = render(mascots.YojiRig, { props: { finish: 'plush', shape: 'octopus', label: 'Yoji' } }).body;
  checkPlushHtml('Vite dev SSR', devHtml, /^\/[^:]*yoji-fluffy-octopus\.webp$/);
  // The dev server serves root-relative paths from the app root and /@fs/ paths from disk: the file must be there.
  const devHref = devHtml.match(/<image class="joy-yoji__plush" href="([^"]*)"/)[1];
  const devFile = devHref.startsWith('/@fs/') ? devHref.slice(4) : process.cwd() + devHref;
  if (!fs.existsSync(devFile)) {
    console.error('ssr-svelte-check: Vite dev SSR plush href does not point at a file:', devFile);
    process.exit(1);
  }

  // Joy-brand/sfx smoke check: import SFX_NAMES and resolve sfxUrl('win')
  const sfx = await server.ssrLoadModule('@montionugera/joy-brand/sfx');
  const winUrl = sfx.sfxUrl('win');
  if (!winUrl || !winUrl.includes('win.mp3')) {
    console.error('ssr-svelte-check: sfxUrl("win") unexpected result:', winUrl);
    process.exit(1);
  }
  if (!Array.isArray(sfx.SFX_NAMES) || sfx.SFX_NAMES.length !== 56 || !sfx.SFX_NAMES.includes('milestone')) {
    console.error('ssr-svelte-check: sfx.SFX_NAMES does not contain 56 sounds:', sfx.SFX_NAMES?.length);
    process.exit(1);
  }
  console.log('ssr-svelte-check: sfxUrl("win") resolved to:', winUrl, 'with', sfx.SFX_NAMES.length, 'cues');
} finally {
  await server.close();
}

// Production SSR: vite build --ssr, then run the built server bundle.
await build({ ...ssrConfig, build: { ssr: 'yoji-ssr-entry.js', outDir: 'dist-ssr', emptyOutDir: true } });
const { html: builtHtml, joySvelteExports, soundHtml } = await import(new URL('./dist-ssr/yoji-ssr-entry.js', import.meta.url).href);
checkPlushHtml('vite build --ssr', builtHtml, /^\/assets\/yoji-fluffy-octopus-[\w-]+\.webp$/);
if (joySvelteExports !== joySvelteKeys) {
  console.error('ssr-svelte-check: the bundled joy-svelte barrel has', joySvelteExports, 'exports, the package has', joySvelteKeys);
  process.exit(1);
}
checkSoundHtml('vite build --ssr', soundHtml);
console.log('ssr-svelte-check: bundled entry keeps all', joySvelteKeys, 'joy-svelte exports');
EOF

cat > "$app/yoji-ssr-entry.js" << 'EOF'
import { render } from 'svelte/server';
import { YojiRig } from '@montionugera/joy-mascots';
import * as JoySvelte from '@montionugera/joy-svelte';

export const html = render(YojiRig, { props: { finish: 'plush', shape: 'octopus', label: 'Yoji' } }).body;
// joy-svelte has sideEffects: false, so a bare import * is tree-shaken; reading its keys keeps every export in the bundle.
export const joySvelteExports = Object.keys(JoySvelte).length;
export const soundHtml =
  render(JoySvelte.SoundTile, { props: { title: 'Win chime', category: 'SFX', duration: '0:02' } }).body +
  render(JoySvelte.SoundController, { props: { sfxVolume: 30 } }).body;
EOF

echo "==> 5/7 Installing the tarballs"
(cd "$app" && pnpm install --no-frozen-lockfile --ignore-workspace)

for pkg in "${packages[@]}"; do
  installed="$(cd "$app/node_modules/@montionugera/joy-$pkg" || fail "@montionugera/joy-$pkg not installed"; pwd -P)"
  case "$installed/" in
    "$work"/*) ;;
    *) fail "@montionugera/joy-$pkg resolves to $installed, which is outside the temporary folder" ;;
  esac
done
if grep -nF "$repo_root" "$app/package.json" "$app/pnpm-lock.yaml"; then
  fail "the consumer app has a path into this repo (listed above)"
fi
# A copy fetched from a registry would also sit inside $work, so the path check above cannot
# tell it from a tarball. The lockfile can: a registry resolution is keyed name@<version>,
# a tarball resolution is keyed name@file:<path>. This covers the three packages @montionugera/joy-react
# depends on, which are installed through the overrides and not as direct dependencies only.
if grep -nE "@montionugera/joy-(tokens|icons|brand|react|svelte|mascots)@[0-9]" "$app/pnpm-lock.yaml"; then
  fail "a @montionugera/joy-* package was resolved from a registry, not from its tarball (listed above)"
fi

echo "==> 6/7 Type-checking and building the consumer app"
(cd "$app" && pnpm exec tsc --noEmit -p tsconfig.json)
(cd "$app" && pnpm exec vite build)
[ -f "$app/dist/index.html" ] || fail "vite build produced no dist/index.html"
ls "$app"/dist/assets/rex-cheer*.webp >/dev/null || fail "the built app has no rex-cheer picture"
grep -rq -e '--joy-surface-canvas' "$app/dist/assets" || fail "the built CSS does not contain the joy-tokens theme"

echo "==> 7/7 Rendering Button, Tabs, the Check icon, BrandMark, SoundTile and SoundController, unbundled and bundled"
(cd "$app" && node ssr-check.mjs)

echo "==> 7b/7 Server-rendering joy-svelte through Vite"
(cd "$app" && node ssr-svelte-check.mjs)

echo "==> 7c/7 Plain Vite + TypeScript consumer of @montionugera/joy-mascots/rig (no Svelte, no React)"
rig_app="$work/rig-app"
mkdir -p "$rig_app/src"
MASCOTS_TGZ="$(tarball_of mascots)" node -e '
const fs = require("node:fs");
const pkg = {
  name: "joy-rig-consumer-smoke",
  private: true,
  version: "0.0.0",
  type: "module",
  dependencies: { "@montionugera/joy-mascots": "file:" + process.env.MASCOTS_TGZ },
  devDependencies: { typescript: "^5.9.3", vite: "^7.0.0" },
  pnpm: { onlyBuiltDependencies: ["esbuild"] },
};
fs.writeFileSync(process.argv[1], JSON.stringify(pkg, null, 2) + "\n");
' "$rig_app/package.json"
cat > "$rig_app/index.html" << 'EOF'
<!doctype html>
<html lang="en">
  <head><meta charset="UTF-8" /><title>joy rig consumer smoke</title></head>
  <body><div id="yoji"></div><script type="module" src="/src/main.ts"></script></body>
</html>
EOF
cp "$app/tsconfig.json" "$rig_app/tsconfig.json"
cat > "$rig_app/src/main.ts" << 'EOF'
import { mountYojiRig, renderYojiRig, rigModel, createYojiMotion, setYojiDefaults, SHAPES, type MountedYojiRig, type YojiRigProps } from '@montionugera/joy-mascots/rig';
import '@montionugera/joy-mascots/mascot.css';

setYojiDefaults({ palette: 'cozy' });
const props: YojiRigProps = { finish: 'plush', shape: 'octopus', color: 'lime', mood: 'cheer', decorative: true };
const rig: MountedYojiRig = mountYojiRig(document.getElementById('yoji')!, props);
rig.update({ label: 'Yoji cheers', decorative: false });
// @ts-expect-error YojiShape is a closed union of 16 shapes
export const badShape: YojiRigProps['shape'] = 'blob';
// @ts-expect-error a color is a ramp name or a #hex string
export const badColor: YojiRigProps['color'] = 'pink';
export const summary = `${SHAPES.length} ${rigModel(props).finish} ${renderYojiRig(props, 'smoke').length}`;
export const motion = createYojiMotion({ mood: 'idle' });
window.addEventListener('pagehide', () => rig.destroy());
EOF
cat > "$rig_app/node-check.mjs" << 'EOF'
// The /rig entry must load in plain Node (no DOM, no Svelte, no React) and render the same markup model.
import { renderYojiRig, rigModel, SHAPES } from '@montionugera/joy-mascots/rig';

const html = renderYojiRig({ finish: 'plush', shape: 'star', color: '#e879a8', mood: 'thinking', showBubble: true }, 'n');
const needles = ['joy-yoji--finish-plush', 'yoji-fluffy-star.webp', 'feComponentTransfer', 'aria-hidden="true"', 'joy-yoji__bubble'];
const missing = needles.filter((n) => !html.includes(n));
if (SHAPES.length !== 16 || missing.length > 0 || rigModel().finish !== 'flat') {
  console.error('rig node-check: unexpected output', SHAPES.length, missing);
  process.exit(1);
}
console.log('rig node-check: rendered', html.length, 'characters,', SHAPES.length, 'shapes');
EOF
(cd "$rig_app" && pnpm install --no-frozen-lockfile --ignore-workspace)
installed="$(cd "$rig_app/node_modules/@montionugera/joy-mascots" && pwd -P)"
case "$installed/" in
  "$work"/*) ;;
  *) fail "rig-app: @montionugera/joy-mascots resolves to $installed, outside the temporary folder" ;;
esac
for runtime in svelte react; do
  [ ! -e "$rig_app/node_modules/$runtime" ] || fail "rig-app installed $runtime: /rig must need no framework runtime"
done
(cd "$rig_app" && pnpm exec tsc --noEmit -p tsconfig.json)
(cd "$rig_app" && pnpm exec vite build)
ls "$rig_app"/dist/assets/yoji-fluffy-octopus-*.webp >/dev/null || fail "the /rig app build did not emit the plush picture"
(cd "$rig_app" && node node-check.mjs)

echo "consumer-smoke: PASS"
