import test from "node:test";
import assert from "node:assert/strict";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register();
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { loadComponent, requireFromHere } =
  await import("../helpers/load-tsx.js");
const { createElement: h, act } = requireFromHere("react");
const { createRoot } = requireFromHere("react-dom/client");
const { Button } = loadComponent("Button");

async function render(element) {
  const target = document.createElement("div");
  document.body.append(target);
  const root = createRoot(target);
  await act(async () => root.render(element));
  return {
    root: target.firstElementChild,
    done: async () => {
      await act(async () => root.unmount());
      target.remove();
    },
  };
}

test("Button renders data-track and serialized data-track-props when provided", async () => {
  const { root, done } = await render(
    h(
      Button,
      { track: "cta_click", trackProps: { plan: "pro", step: 2, featured: true } },
      "Upgrade",
    ),
  );
  try {
    assert.equal(root.getAttribute("data-track"), "cta_click");
    assert.deepEqual(JSON.parse(root.getAttribute("data-track-props")), {
      plan: "pro",
      step: 2,
      featured: true,
    });
  } finally {
    await done();
  }
});

test("Button still renders when trackProps cannot be serialized", async () => {
  const circular = {};
  circular.self = circular;
  for (const trackProps of [circular, { n: 1n }]) {
    const { root, done } = await render(
      h(Button, { track: "cta_click", trackProps }, "Upgrade"),
    );
    try {
      assert.equal(root.getAttribute("data-track"), "cta_click");
      assert.equal(root.getAttribute("data-track-props"), null);
    } finally {
      await done();
    }
  }
});

test("Button omits data-track attributes when not provided", async () => {
  const { root, done } = await render(h(Button, null, "Plain"));
  try {
    assert.equal(root.getAttribute("data-track"), null);
    assert.equal(root.getAttribute("data-track-props"), null);
  } finally {
    await done();
  }
});
