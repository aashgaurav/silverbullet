# Changelog

## S-20261220-2 - Final review (signed off 2026-12-20)

**Summary:** This sprint added workout milestone and personal-record feedback, timed static-hold logging, clearer exercise-picker labels, and a clean archived dependency snapshot.

### Added

- T64 Log Timed Static Holds — Static holds use duration-based logging with a timer instead of repetitions; new timed sets retain their modality in workout history and exports.
- T71 Celebrate Workout Milestones and PRs — Completed workouts can return personal-record and milestone feedback.

### Changed

- T73 Close Four Archived Dependabot Alerts — Updated the archived migration-backup dependency snapshot; its lockfile-only audit now reports zero vulnerabilities. GitHub still reports the original four alerts on main until the CERT change is released; no alerts were dismissed.
- T81 Audit Timed Holds and Picker Names — Expanded the audited static-hold catalog and shortened picker labels while keeping canonical names for search and accessibility.

### Fixed

- T85 Repair Existing Static-Hold Records — Updated 108 audited shared exercise records to timed modality in the development database, including Bodyweight Hollow Body Hold, Bodyweight Forearm Plank, and Deep Squat Hold. User-created exercises and historical workout sets were not changed.

### Testing and sign-off

- `pnpm run typecheck` passed.
- `pnpm --filter @workspace/scripts run test:static-holds` passed.
- The workout-completion test passed for personal records, workout milestones, and celebration calculations.
- The development catalog dry run listed 108 shared records before the scoped update; a follow-up query confirmed the three reported exercises now use timed modality.
- The user verified the timed-hold duration fields and timer flow in web and mobile screenshots, and confirmed the picker labels read correctly.
- The user verified the Task #71 workout-completion celebration and personal-record display in a screenshot.
- `npm audit --prefix .migration-backup --package-lock-only` reported zero vulnerabilities after updating archived minimatch to 11.0.19.
- GitHub still reports four Dependabot alerts on the default branch because the fix is only on CERT; no alerts were dismissed.
- The user signed off the sprint on 2026-12-20. Main and the Wiki remain unchanged pending final documentation review.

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
