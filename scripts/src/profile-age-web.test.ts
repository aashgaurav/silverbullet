import assert from "node:assert/strict";
import test from "node:test";
import { getProfileAgeDisplay } from "../../lib/body-composition/src/index.ts";

const today = new Date(Date.UTC(2026, 11, 21));

test("web profile keeps the neutral prompt when stored age has no date of birth", () => {
  const display = getProfileAgeDisplay(
    { age: 42, dateOfBirth: null },
    "",
    today,
    "Add your date of birth to calculate age.",
  );

  assert.deepEqual(display, {
    age: null,
    label: "Add your date of birth to calculate age.",
  });
});

test("web profile derives displayed age from a valid date of birth", () => {
  const display = getProfileAgeDisplay(
    { age: 42, dateOfBirth: null },
    "2000-12-20",
    today,
    "Add your date of birth to calculate age.",
  );

  assert.deepEqual(display, { age: 26, label: "26 years old" });
});
