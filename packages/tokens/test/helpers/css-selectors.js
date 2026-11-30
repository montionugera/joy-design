/** Every style-rule selector in a stylesheet (comma lists split, whitespace collapsed); at-rule preludes are skipped. */
export function cssSelectors(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const out = new Set();
  let prelude = "";
  for (const ch of src) {
    if (ch === "{") {
      const p = prelude.trim().replace(/\s+/g, " ");
      if (
        p &&
        !p.startsWith("@") &&
        !/^(from|to|\d+(\.\d+)?%)(\s*,\s*(from|to|\d+(\.\d+)?%))*$/.test(p)
      ) {
        for (const s of p.split(",")) out.add(s.trim());
      }
      prelude = "";
    } else if (ch === "}" || ch === ";") {
      prelude = "";
    } else {
      prelude += ch;
    }
  }
  return out;
}
