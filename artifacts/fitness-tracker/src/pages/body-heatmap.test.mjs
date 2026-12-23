import assert from "node:assert/strict";
import test from "node:test";
import {
  getBodyHeatmapChange,
  getHeatmapComparisonEndpoints,
  selectHeatmapModel,
} from "./body-heatmap.ts";

test("relative increases use a bounded graduated green scale", () => {
  const small = getBodyHeatmapChange(100, 102);
  const large = getBodyHeatmapChange(100, 110);
  const brightness = (color) => color.match(/[a-f\d]{2}/gi).reduce((sum, value) => sum + Number.parseInt(value, 16), 0);
  assert.equal(small.state, "increase");
  assert.equal(large.state, "increase");
  assert.ok(small.intensity > 0 && small.intensity < 1);
  assert.equal(large.intensity, 1);
  assert.notEqual(small.color, large.color);
  assert.ok(brightness(large.color) < brightness(small.color));
  assert.match(small.color, /^#[0-9a-f]{6}$/);
});

test("relative decreases use a reddish scale", () => {
  const change = getBodyHeatmapChange(100, 96);
  assert.equal(change.state, "decrease");
  assert.equal(change.relativePercent, -4);
  assert.ok(change.color.startsWith("#"));
  const [red, green] = change.color.slice(1).match(/[a-f\d]{2}/gi).slice(0, 2).map((value) => Number.parseInt(value, 16));
  assert.ok(red > green);
  assert.ok(change.intensity > 0 && change.intensity < 1);
});

test("near-zero relative changes are neutral and unchanged", () => {
  const exact = getBodyHeatmapChange(100, 100);
  const tiny = getBodyHeatmapChange(100, 100.1);
  assert.equal(exact.state, "unchanged");
  assert.equal(tiny.state, "unchanged");
  assert.equal(exact.color, tiny.color);
});

test("missing, invalid, and unusable baselines stay visually distinct", () => {
  for (const [start, end] of [[null, 100], [100, undefined], ["invalid", 100], ["", 100], [0, 3], [100, 0]]) {
    const change = getBodyHeatmapChange(start, end);
    assert.equal(change.state, "unmeasured");
    assert.equal(change.relativePercent, null);
    assert.equal(change.intensity, 0);
  }
  assert.notEqual(getBodyHeatmapChange(100, 100).color, getBodyHeatmapChange(null, 100).color);
});

test("comparison endpoints use the selected program's earliest and latest logs", () => {
  const metrics = [
    { id: 1, date: "2026-01-01", programId: 1 },
    { id: 2, date: "2026-03-01", programId: 2 },
    { id: 3, date: "2026-02-01", programId: 1 },
    { id: 4, date: "2026-04-01", programId: 1 },
  ];
  assert.deepEqual(
    getHeatmapComparisonEndpoints(metrics, "1"),
    { earlier: metrics[0], latest: metrics[3] },
  );
  assert.deepEqual(
    getHeatmapComparisonEndpoints(metrics, "all"),
    { earlier: metrics[0], latest: metrics[3] },
  );
  assert.deepEqual(getHeatmapComparisonEndpoints(metrics, "2"), { earlier: metrics[1], latest: metrics[1] });
});

test("profile model selection supports both models and defaults unknown values to male", () => {
  assert.equal(selectHeatmapModel("female"), "female");
  assert.equal(selectHeatmapModel("male"), "male");
  assert.equal(selectHeatmapModel(null), "male");
  assert.equal(selectHeatmapModel(undefined), "male");
  assert.equal(selectHeatmapModel("unknown"), "male");
});
