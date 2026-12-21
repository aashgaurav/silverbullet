import assert from "node:assert/strict";
import test from "node:test";
import {
  clampMeasurementHistoryPage,
  getMeasuredMeasurementFields,
  getMeasurementHistoryPageCount,
  getNextMeasurementHistoryPage,
  getPreviousMeasurementHistoryPage,
  hasMoreMeasurementHistory,
  MEASUREMENT_HISTORY_DEFAULT_PAGE_SIZE,
  MEASUREMENT_HISTORY_PAGE_SIZES,
  MEASUREMENT_HISTORY_PREVIEW_SIZE,
  openMeasurementHistory,
} from "./body-history.ts";

const summaryFields = [
  ["weight", "Weight", "weight"],
  ["bodyFat", "Body fat", "percent"],
  ["neck", "Neck", "length"],
  ["waist", "Waist", "length"],
];

test("measurement summaries include the actual recorded fields, including body fat alone", () => {
  assert.deepEqual(getMeasuredMeasurementFields({ bodyFat: 25, waist: null }, summaryFields), [
    ["bodyFat", "Body fat", "percent"],
  ]);
  assert.deepEqual(getMeasuredMeasurementFields({ weight: 79, bodyFat: null, waist: 82.5 }, summaryFields), [
    ["weight", "Weight", "weight"],
    ["waist", "Waist", "length"],
  ]);
});

test("measurement summaries do not invent entries for blank logs", () => {
  assert.deepEqual(getMeasuredMeasurementFields({ weight: null, bodyFat: null, waist: undefined }, summaryFields), []);
});

test("View More appears only when history extends beyond the five-entry preview", () => {
  assert.equal(MEASUREMENT_HISTORY_PREVIEW_SIZE, 5);
  assert.equal(hasMoreMeasurementHistory(0), false);
  assert.equal(hasMoreMeasurementHistory(5), false);
  assert.equal(hasMoreMeasurementHistory(6), true);
});

test("opening history resets to its first page and opens the dialog", () => {
  const calls = [];
  openMeasurementHistory((page) => calls.push(["page", page]), (open) => calls.push(["open", open]));
  assert.deepEqual(calls, [["page", 0], ["open", true]]);
});

test("history starts at 10 entries and retains the 25- and 50-entry options", () => {
  assert.equal(MEASUREMENT_HISTORY_DEFAULT_PAGE_SIZE, 10);
  assert.deepEqual(MEASUREMENT_HISTORY_PAGE_SIZES, [10, 25, 50]);
  assert.equal(getMeasurementHistoryPageCount(101, MEASUREMENT_HISTORY_DEFAULT_PAGE_SIZE), 11);
  assert.equal(getMeasurementHistoryPageCount(101, 25), 5);
  assert.equal(getMeasurementHistoryPageCount(101, 50), 3);
});

test("history navigation stays within the first and last pages", () => {
  assert.equal(getPreviousMeasurementHistoryPage(0), 0);
  assert.equal(getPreviousMeasurementHistoryPage(2), 1);
  assert.equal(getNextMeasurementHistoryPage(0, 3), 1);
  assert.equal(getNextMeasurementHistoryPage(2, 3), 2);
  assert.equal(getNextMeasurementHistoryPage(0, 0), 0);
  assert.equal(clampMeasurementHistoryPage(5, 3), 2);
  assert.equal(clampMeasurementHistoryPage(1, 0), 0);
});
