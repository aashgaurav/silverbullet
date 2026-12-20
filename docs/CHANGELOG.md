# Changelog

## S-20261220 - Draft, awaiting testing and sign-off

**Summary:** This sprint groups workout setup formats, completed-set corrections, mixed setup preservation, and a mobile readability fix. The changes are on `CERT` and are not released to `main`.

### Added

- T53 Add Workout Setup Formats — Users can log Strength, EMOM, AMRAP, Ladders, and For Time workouts on web and mobile, with setup settings and results retained in workout history and exports.
- T65 Edit Completed Workout Sets — Users can correct set count and reps for 48 hours after a workout; older workout details remain available as read-only history.

### Changed

- T66 Preserve Mixed Workout Sets — Switching formats keeps previously completed work in its original segment and applies the new format only to new logging.

### Fixed

- T72 Improve mobile weight and reps readability in completed workout sets — Completed rows no longer fade, and numeric inputs use larger semibold tabular numerals.

### Technical notes

- Mixed workouts retain setup segments and associate each saved set with the segment that produced it. Legacy single-setup workouts remain supported.
- Completed-workout corrections are restricted by the server using the completion timestamp.

### Testing and sign-off

- `pnpm run typecheck` passed.
- The focused workout setup validation and legacy compatibility test passed.
- Manual testing and user sign-off are pending. The signed-in mobile workout screen could not be verified in the unauthenticated preview.
