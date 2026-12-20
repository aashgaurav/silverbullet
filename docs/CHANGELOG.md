# Changelog

## S-20261220 - Released 2026-12-20 (tag S-20261220)

**Summary:** This sprint added workout setup formats, completed-set corrections, mixed setup preservation, and clearer mobile set values. It also replaced set reorder arrows with accessible drag handles to give weight and rep values more room on narrow screens.

### Added

- T53 Add Workout Setup Formats — Users can log Strength, EMOM, AMRAP, Ladders, and For Time workouts on web and mobile, with setup settings and results retained in workout history and exports.
- T65 Edit Completed Workout Sets — Users can correct set count and reps for 48 hours after a workout; older workout details remain available as read-only history.

### Changed

- T66 Preserve Mixed Workout Sets — Switching formats keeps previously completed work in its original segment and applies the new format only to new logging.
- Project task #72 Replace Set Reorder Arrows — Web and mobile set rows use drag handles instead of up/down buttons, with accessible movement controls and more space for weight and rep values.

### Fixed

- T72 Improve mobile weight and reps readability in completed workout sets — Completed rows no longer fade, and numeric inputs use larger semibold tabular numerals.

### Technical notes

- Mixed workouts retain setup segments and associate each saved set with the segment that produced it. Legacy single-setup workouts remain supported.
- Completed-workout corrections are restricted by the server using the completion timestamp.
- Set reordering remains client-side and moves complete set records without changing the workout payload.

### Testing and sign-off

- `pnpm run typecheck` passed.
- Web and mobile app typechecks passed after the drag-handle changes.
- The focused workout setup validation and legacy compatibility test passed.
- The user confirmed T53, T65, and T66 worked correctly and signed off the sprint on 2026-12-20.
- The user verified the narrow workout-row layout. The supplied screenshot shows 127.5 kg, 225.25 kg, and 10 reps fully visible beside the new handles.
- Keyboard and assistive-technology actions are implemented; they were not independently tested with a connected screen reader.
- The signed-in workout screens could not be verified in the unauthenticated preview.
