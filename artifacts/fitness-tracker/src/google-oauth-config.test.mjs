import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const app = await readFile(new URL("./App.tsx", import.meta.url), "utf8");

test("web sign-in uses same-tab OAuth redirects", () => {
  assert.match(
    app,
    /<SignIn\b(?=[^>]*\brouting="path")(?=[^>]*\boauthFlow="redirect")[^>]*\/>/s,
  );
});

test("web sign-up uses same-tab OAuth redirects", () => {
  assert.match(
    app,
    /<SignUp\b(?=[^>]*\brouting="path")(?=[^>]*\boauthFlow="redirect")[^>]*\/>/s,
  );
});
