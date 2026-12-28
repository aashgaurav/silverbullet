import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import Module from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const svgPackageRoot = path.dirname(require.resolve("react-native-svg/package.json"));
const cssModulePath = path.join(svgPackageRoot, "lib/commonjs/css/css.js");
const originalLoad = Module._load;

let inlineStyles;
try {
  Module._load = function loadWithSvgStub(request, parent, isMain) {
    if (request === "react-native-svg" && parent?.filename === cssModulePath) {
      return {
        camelCase: (property) => property.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()),
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  inlineStyles = require(cssModulePath).inlineStyles;
} finally {
  Module._load = originalLoad;
}

function element(tag, props = {}, children = []) {
  const node = { tag, props, children, parent: null };
  for (const child of children) {
    if (typeof child === "object") child.parent = node;
  }
  return node;
}

test("react-native-svg's custom adapter applies tag and class selectors", () => {
  const targetRect = element("rect", { class: "highlight" });
  const otherCircle = element("circle", { class: "highlight" });
  const stylesheet = element("style", {}, [
    "rect { fill: #123456; } .highlight { stroke: #abcdef; }",
  ]);
  const document = element("svg", {}, [stylesheet, targetRect, otherCircle]);

  inlineStyles(document);

  assert.deepEqual(targetRect.props.style, {
    fill: "#123456",
    stroke: "#abcdef",
  });
  assert.deepEqual(otherCircle.props.style, {
    stroke: "#abcdef",
  });
});
