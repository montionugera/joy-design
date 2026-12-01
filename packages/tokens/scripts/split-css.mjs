// Splits the component stylesheet into one chunk per `.joy-<block>` so consumers can load only what they render.
// Keyframes, utilities and rules with no .joy- selector land in `base`.

const BLOCK_RE = /\.joy-([a-z0-9]+(?:-[a-z0-9]+)*)/;
// `:is(.joy-modal, .joy-drawer) .joy-button` styles the button: a leading ancestor group is scope, not the block.
const LEADING_SCOPE_RE = /^:(?:is|where)\([^()]*\)\s+/;

/** Top-level items of a stylesheet: [{ prelude, body, text }], with any leading comments kept in `text`. */
function topLevelItems(css) {
  const items = [];
  let i = 0;
  let pending = "";
  while (i < css.length) {
    if (/\s/.test(css[i])) {
      pending += css[i++];
      continue;
    }
    if (css.startsWith("/*", i)) {
      const end = css.indexOf("*/", i + 2);
      const stop = end === -1 ? css.length : end + 2;
      pending += css.slice(i, stop);
      i = stop;
      continue;
    }
    const open = css.indexOf("{", i);
    if (open === -1) break;
    let depth = 0;
    let j = open;
    let quote = null;
    for (; j < css.length; j++) {
      const ch = css[j];
      if (quote) {
        if (ch === "\\") j++;
        else if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) break;
    }
    const prelude = css.slice(i, open).trim();
    items.push({
      prelude,
      body: css.slice(open + 1, j),
      text: pending + css.slice(i, j + 1),
    });
    pending = "";
    i = j + 1;
  }
  return items;
}

const UTILITIES = new Set(["tabular-nums", "bevel"]);
const FAMILIES = [
  { prefix: "syntax-", name: "syntax" },
  { prefix: "prop-", name: "props-table" },
];

/** Split a selector list on its top-level commas, so `:where(.a, .b)` stays inside its selector. */
export function topLevelSelectors(selectorList) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selectorList.length; i++) {
    const ch = selectorList[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) {
      parts.push(selectorList.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(selectorList.slice(start));
  return parts;
}

/** Block names a selector list touches: the first .joy- class of each comma-separated selector. */
function blocksOf(selectorList) {
  const names = new Set();
  for (const sel of topLevelSelectors(selectorList)) {
    const m = sel.trim().replace(LEADING_SCOPE_RE, "").match(BLOCK_RE) ?? sel.match(BLOCK_RE);
    const name = m ? m[1] : "base";
    names.add(
      UTILITIES.has(name)
        ? "base"
        : (FAMILIES.find((f) => name.startsWith(f.prefix))?.name ?? name),
    );
  }
  return [...names];
}

/** @returns {Map<string, string>} block name -> css, rules in source order */
export function splitComponentCss(css) {
  const entries = [];
  for (const item of topLevelItems(css)) {
    if (
      item.prelude.startsWith("@keyframes") ||
      item.prelude.startsWith("@font-face")
    ) {
      entries.push(["base", item.text]);
    } else if (item.prelude.startsWith("@")) {
      const groups = new Map();
      for (const inner of topLevelItems(item.body)) {
        for (const name of blocksOf(inner.prelude))
          groups.set(
            name,
            (groups.get(name) ?? "") + `  ${inner.text.trim()}\n`,
          );
      }
      for (const [name, body] of groups)
        entries.push([name, `${item.prelude} {\n${body}}`]);
    } else {
      for (const name of blocksOf(item.prelude))
        entries.push([name, item.text]);
    }
  }
  // Fold `modal-backdrop` into `modal`, `table-th` into `table`: the shortest block that prefixes the name.
  const names = [...new Set(entries.map(([n]) => n))].sort(
    (a, b) => a.length - b.length,
  );
  const parentOf = (name) =>
    names.find((n) => name.startsWith(`${n}-`)) ?? name;
  const out = new Map();
  for (const [name, text] of entries) {
    const parent = parentOf(name);
    out.set(parent, (out.get(parent) ?? "") + text.trim() + "\n\n");
  }
  return out;
}
