import test from "node:test";
import assert from "node:assert/strict";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
globalThis.__svelteCompile = "client";
const { registerSvelteHooks } = await import("../helpers/svelte-hooks.js");
registerSvelteHooks();

const { mount, unmount, flushSync } = await import("svelte");
const Button = (await import("../../src/lib/Button.svelte")).default;

function render(props) {
  const target = document.createElement("div");
  document.body.append(target);
  const app = mount(Button, { target, props });
  flushSync();
  return {
    root: target.firstElementChild,
    done: () => {
      unmount(app);
      flushSync();
      target.remove();
    },
  };
}

test("Button renders data-track and serialized data-track-props when provided", () => {
  const { root, done } = render({
    track: "cta_click",
    trackProps: { plan: "pro", step: 2, featured: true },
  });
  try {
    assert.equal(root.getAttribute("data-track"), "cta_click");
    assert.deepEqual(JSON.parse(root.getAttribute("data-track-props")), {
      plan: "pro",
      step: 2,
      featured: true,
    });
  } finally {
    done();
  }
});

test("Button still renders when trackProps cannot be serialized", () => {
  const circular = {};
  circular.self = circular;
  for (const trackProps of [circular, { n: 1n }]) {
    const { root, done } = render({ track: "cta_click", trackProps });
    try {
      assert.equal(root.getAttribute("data-track"), "cta_click");
      assert.equal(root.getAttribute("data-track-props"), null);
    } finally {
      done();
    }
  }
});

test("Button omits data-track attributes when not provided", () => {
  const { root, done } = render({});
  try {
    assert.equal(root.getAttribute("data-track"), null);
    assert.equal(root.getAttribute("data-track-props"), null);
  } finally {
    done();
  }
});
