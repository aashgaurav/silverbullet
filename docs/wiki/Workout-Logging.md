# Workout logging

## Workout formats

Workout setup formats describe how a workout is performed. They are separate from an exercise's modality.

- **Strength** — log weight, reps, and completion for each set.
- **EMOM** — configure timed intervals and log the work performed in each interval.
- **AMRAP** — log results for a workout performed for as many rounds or reps as possible.
- **Ladders** — log results for a workout that changes reps across rounds.
- **For Time** — record a workout completed as quickly as possible against a running timer.

Workout setup and results are retained with workout history and exports.

## Timed static holds

Exercises classified as static holds use a duration field and a timer instead of repetitions. Start the timer for a set and save the elapsed time; optional added load can also be recorded. Existing workout history keeps the modality and values recorded at the time.

## Workout milestones and personal records

After a workout is saved, the completion response can include newly earned personal records and workout milestones.

## Exercise picker labels

Picker labels may abbreviate repeated exercise-name terms to fit the available space. Search, accessibility labels, and saved exercise names continue to use the full canonical name.

## Changing a workout setup

If the setup changes after work has been logged, previous work stays in its original segment. New work is logged in a separate segment using the new setup. Changing formats should not turn completed sets into rows for the new setup.

## Correcting completed workouts

Set count and repetitions can be corrected for up to 48 hours after a workout is completed. The server enforces this window using the workout's completion time. After the window closes, workout details remain available as read-only history.

## Mobile set values

Completed set rows retain full contrast. Weight and repetition inputs use larger semibold numerals to make values easier to read on mobile.

## Reordering sets

Use the grip handle at the end of a set row to drag that set to a new position. On web, keyboard users can focus the handle and use the up or down arrow key. On mobile, the handle supports touch dragging and exposes move-up and move-down accessibility actions. Reordering keeps the set's weight, reps, and completion state together.

## Related records

- [Sprint S-20261220-2 changelog](../CHANGELOG.md#s-20261220-2---released-2026-12-20-tag-s-20261220-2)
- [Decision records](../DECISIONS.md)

Last updated: S-20261220-2
