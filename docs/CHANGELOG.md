# Changelog

## S-20261228 - Draft for testing (not released)

**Summary:** Reconciled the roadmap with released work, strengthened workspace dependency-audit coverage, added incomplete-rotation warnings, fixed the web preview's Google OAuth handoff, and prepared a focused test sheet. User validation and sign-off are pending.

### Changed

- T158 Reconcile roadmap with released work — Removed completed features from active roadmap sections and separated shipped behavior from remaining scope for partially delivered items.
- T136 Warn when a saved rotation loses a session — Web and mobile program overviews identify incomplete High-variety week blocks, including empty blocks, while leaving remaining routines startable; Standard and manual routines keep their existing behavior.

### Regression coverage

- T154 Keep mobile SVG selectors working after parser updates — Added a focused regression test against the installed `react-native-svg` adapter for tag and class selectors.
- T153 Block releases when workspace dependencies have active vulnerabilities — The active workspace audit now fails on every reported vulnerability severity and retains affected manifests and dependency paths. Archived dependency snapshots remain separate.

### Added

- T121 Prepare a test sheet for selected release checks — Added a task-by-task validation sheet for the six tasks selected for S-20261228, with expected results and a regression checklist.

### Fixed

- T160 Fix Google Sign-In Preview — Configured web sign-in and sign-up to use same-tab OAuth redirects instead of leaving the preview in an about:blank popup.

### Technical notes

- The workspace audit no longer uses a reviewed-finding allowlist. A clean active workspace audit is required; archived migration-backup alerts are not merged into this check.
- The SVG selector test exercises the custom adapter supplied by the installed `react-native-svg` package. No mobile dependency or lockfile change was needed.
- Incomplete rotation warnings derive the expected two-week blocks from the saved program length and expected weekly session count. No API or database changes were made.
- The web Clerk UI uses its supported `oauthFlow="redirect"` option on both sign-in and sign-up; server-side Clerk proxy behavior is unchanged.

### Testing and sign-off

- `pnpm run typecheck` passed.
- `pnpm --filter @workspace/scripts run test:dependency-audit` passed (5 tests); scripts typecheck passed; the current active-workspace audit reported zero vulnerabilities.
- `node --experimental-strip-types --test lib/api-client-react/src/program-overview.test.mjs` passed (5 tests).
- `pnpm --filter @workspace/fitness-tracker-mobile run test:svg-selectors` passed (1 test).
- `pnpm --filter @workspace/fitness-tracker run test:google-oauth` passed (2 configuration regression tests); the web package typecheck and production build passed.
- The development web preview and both OAuth callback routes returned successfully. The user confirmed Google sign-in completed in a standalone browser after the same-tab redirect change; cancellation recovery and email/password regression checks remain unverified.
- The production web build and mobile iOS/Android bundles completed successfully. The web build reported existing sourcemap and large-chunk warnings.
- User validation and sprint sign-off are pending. See `docs/test-sheets/S-20261228.md`; the signed-in program screens were not visually verified in the unauthenticated preview.

## S-20261224 - Released 2026-12-24 (tag S-20261224)

**Summary:** Patched the active transitive dependencies identified by the workspace audit. The user signed off the sprint, approved the final documentation, and authorized release to main.

### Fixed

- T151 Review high-severity dependency alerts in SilverBullet — Updated affected transitive dependency resolutions to patched releases and added scoped pnpm overrides for the impacted dependency chains.

### Technical notes

- The lockfile now resolves patched `http-cache-semantics`, `plist`, and `domutils` versions through scoped overrides. The `domutils` 4.x resolution depends on `react-native-svg` continuing to provide its custom `css-select` adapter.

### Testing and sign-off

- The local pnpm dependency audit reported zero vulnerabilities, the full workspace typecheck passed, and the GitHub dependency-audit workflow passed on CERT (run 51562688715).
- The user confirmed the mobile SVG views render and signed off the sprint on 2026-12-24. The user did not run the frozen install or workspace typecheck; the existing local checks and GitHub audit passed.
- The user approved the final documentation and authorized release to main on 2026-12-24.

## S-20261223 - Released 2026-12-23 (tag S-20261223)

**Summary:** Added gym-aware exercise filtering, guided program creation and variety, recovery-aware quick workouts, focused muscle coverage, and front/back anatomy maps. The user validated the sprint and approved its release to main.

### Added

- T117 Document SilverBullet Release Workflow — Added a repository guide for task selection, CERT implementation, testing, documentation, approvals, and release. The user reviewed and approved the guide.
- T120 Maintain Pre-release Check Docket — Added a candidate list of verification tasks; the user approved the draft. The docket does not start or authorize those checks.
- T125 Add a goal-based workout planner — Added guided web and mobile planning by goal, compatible equipment, and a seven-position weekly Workout Day/Rest Day schedule. Generated plans cap at six sessions and show a recovery reminder for six-session plans. The user validated the schedule.
- T130 Add recovery-aware quick workouts — Added history-informed, editable quick-workout suggestions with estimated muscle recovery and equipment compatibility. The user validated this task.
- T133 Add exercise variety options to generated plans — Added random compatible exercise selection, non-overlapping routines within each week, Standard weekly routines, and High variety variants that rotate every two weeks. The user validated the variety behavior and saved routine order.
- T139 Add quick workout muscle focus — Body pump can balance the six show muscles or focus one; Strength offers checkboxes for all muscle groups; Full body, Energy, and Cardio do not expose muscle choices. Cardio suggestions use compatible cardio machines when the selected setup includes machines. The user validated this task.
- T129 Add Time-Aware Program Planning — Added session-time estimates and an optional ten-minute cardio block for non-cardio goals. The option enables when at least one compatible cardio exercise is available; the planner reuses compatible exercises across sessions when needed. The user validated that the option enables and the plan generates.
- T140 Rive Muscle Heatmap — Replaced the hand-drawn Quick workout recovery figures with an interactive front/back SVG atlas that colors mapped muscle groups by estimated recovery and supports temporary manual fatigue estimates. The user approved the SVG alternative to the task's Rive request.

### Changed

- T51 Filter exercises by gym equipment — Exercise search respects the selected gym equipment, with an option to clear the gym filter or create a custom exercise when no match exists. The user validated this task.
- T134 Refine heatmap — Replaced the block-style Body comparison with front and back atlas views using profile-specific silhouettes. The user retested and approved the final ponytail color and placement; highlighted circumference changes remain proxies, not direct measures of muscle mass.

### Fixed

- T145 Preserve Hypertrophy Muscle Focus — Kept at least one compatible exercise for the selected Body pump muscle when equipment and duration allow, while selecting remaining exercises by recovery and coverage. If no matching focus exercise is available, the draft explains the fallback. The user validated this task.

### Testing and sign-off

- Focused tests passed: quick-workout planner (12), workout planner (16), routine order (4), Body heatmap (6), Quick workout recovery map (4), and profile age (4). The full workspace typecheck passed. The production web build passed with existing sourcemap and large-chunk warnings.
- The user retested and approved T134's final Body map silhouette, ponytail color, and placement; the six focused Body heatmap tests passed.
- The user validated T51, T117, T120, T125, T129, T130, T133, T134, T139, and T145, and approved the SVG alternative for T140. The saved High variety API integration test passed against the confirmed development/test database. The signed-in Quick workout map and Workout Log could not be visually verified in preview because the browser showed the sign-in page. The user confirmed plan saving works after the development database schema was synced.

## S-20261221 - Released 2026-12-21 (tag S-20261221)

**Summary:** This sprint expands Profile progress and password controls, lets users choose units independently, improves recent-history access, and removes obsolete body-measurement and exercise-modality fields.

### Added

- T78 Show exercise PR progress on Profile — Profile shows chronological strength progress from the signed-in user's completed weighted sets, with the all-time best highlighted.
- T94 Add Profile Password Management — Signed-in web users can set or change a password in Profile through Clerk without sending password values to the SilverBullet API.
- T97 Add paginated recent-entry dialogs to Dashboard and Body — Both pages show five recent entries with paginated dialogs for older workouts or measurements; Body summaries now show the fields actually recorded, including body-fat-only entries.

### Changed

- T14 Set Independent Unit Preferences — Weight, distance, and body-measurement units can be selected separately on web and mobile; height follows the body-measurement preference and saved quantities remain canonical.
- T82 Remove Obsolete Legacy Items — Removed retired left/right arm measurements and exercise-level workout-format modalities, while retaining EMOM, AMRAP, Ladders, and For Time as workout setup formats. Profiles without a date of birth now receive a neutral prompt rather than an age-on-file fallback.
- T106 Replace Profile unit buttons with dropdowns — Replaced the web Profile's visible unit-option buttons with aligned dropdowns without changing preference choices or save behavior.
- T109 Make Measurement History More Visible — Made the conditional Body Logbook “View More” action easier to notice while retaining its existing paging and edit/delete behavior.

### Fixed

- T95 Catch Profile password form regressions before release — Existing-password accounts can leave the current-password field blank for Clerk verification; password errors show Clerk's specific guidance when available, without echoing the submitted password or claiming an unverified minimum.
- T99 Confirm gym plate setups stay accurate in kilograms and pounds — Editing an unchanged rounded display value no longer alters the exact saved kilogram value; equivalent kilogram and pound plate setups retain matching results.

### Regression coverage

- T88 Catch missing-date-of-birth prompts regressing on web and mobile — Added checks for the neutral prompt and date-of-birth-derived age on both platforms.
- T98 Catch mixed-unit body-fat estimate errors before release — Added metric and US-customary cases to confirm equivalent estimates and composition results.

### Technical notes

- Profile unit preferences stay independent while stored workout, distance, and body measurements remain in canonical kg, km, and cm values. The Navy body-fat equation receives centimeter inputs.
- The Profile strength-history response is account-scoped and includes only eligible performed strength exercises. Existing workout setup formats remain distinct from exercise modality.
- Password updates use Clerk; profile-save payloads do not include password or confirmation fields.

### Testing and sign-off

- `pnpm --filter @workspace/fitness-tracker run test:profile-password` passed (12 tests); the web package typecheck passed.
- `pnpm --filter @workspace/fitness-tracker run test:body-history` passed (6 tests), including body-fat-only measurement summaries.
- `pnpm --filter @workspace/body-composition test` passed (10 tests).
- `pnpm --filter @workspace/scripts run test:profile-age` passed (4 tests).
- `pnpm --filter @workspace/scripts run test:profile-unit-preferences` exited successfully.
- The account-scoped exercise-progress API test passed.
- The user validated T14, T78, T82, T88, T94, T95, T97, T98, T99, T106, and T109.
- The user signed off the sprint and approved the final documentation on 2026-12-21.

## S-20261220-2 - Released 2026-12-20 (tag S-20261220-2)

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
- No Dependabot alerts were dismissed; the archived dependency snapshot was updated to patched versions.
- The user signed off the sprint and approved the final documentation on 2026-12-20.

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
