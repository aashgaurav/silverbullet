import assert from "node:assert/strict";
import test from "node:test";
import {
  correctTimedHoldDuration,
  formatTimedHoldDuration,
  getTimedHoldCountdownCue,
  getTimedHoldElapsedSeconds,
  getTimedHoldStopCue,
} from "../../lib/api-client-react/src/timed-hold.ts";

test("timed hold countdown cues sound at 3, 2, and 1 before the start bell", () => {
  assert.deepEqual([3, 2, 1, 0].map(getTimedHoldCountdownCue), [
    "countdown-3",
    "countdown-2",
    "countdown-1",
    "start-bell",
  ]);
  assert.equal(getTimedHoldCountdownCue(4), null);
  assert.equal(getTimedHoldStopCue(), "stop-bell");
});

test("timed hold elapsed time uses the clock instead of counting interval ticks", () => {
  assert.equal(getTimedHoldElapsedSeconds(1_000, 6_900), 5);
  assert.equal(getTimedHoldElapsedSeconds(6_900, 1_000), 0);
});

test("timed hold duration corrections retain whole seconds and display elapsed time", () => {
  assert.equal(correctTimedHoldDuration("42"), 42);
  assert.equal(correctTimedHoldDuration("42.9"), 42);
  assert.equal(correctTimedHoldDuration("-3"), 0);
  assert.equal(correctTimedHoldDuration("invalid"), 0);
  assert.equal(formatTimedHoldDuration(125), "02:05");
});
