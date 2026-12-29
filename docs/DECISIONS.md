# Decision Records

## D-024 - Use same-tab Google OAuth in web preview (S-20261228, T160)

- **Context:** Google sign-in in the development web preview opened an about:blank window and did not return, blocking validation of the sprint's signed-in features.
- **Options considered:** Keep Clerk's automatic OAuth window handling, or explicitly use its redirect flow for the web sign-in and sign-up pages.
- **Decision:** Use same-tab OAuth redirects for both web sign-in and sign-up.
- **Reasoning:** T160 requires Google sign-in to open the intended authorization flow and return to SilverBullet rather than remain on about:blank.
- **Consequences:** OAuth leaves the sign-in page while authorization is in progress and returns through the existing callback route. Standalone-browser completion and cancellation still require user verification.
- **Status:** Accepted after the user confirmed Google sign-in completes in the standalone browser; cancellation recovery remains unverified (S-20261228, T160).

## D-022 - Block the active workspace audit on every vulnerability (S-20261228, T153)

- **Context:** The active dependency audit previously allowed reviewed findings and ignored severities below high, even though active lockfile advisories were found only after they were reported.
- **Options considered:** Keep the high/critical threshold and reviewed-finding baseline, or fail the release check for every vulnerability reported by the active workspace audit.
- **Decision:** Require zero active workspace findings, regardless of severity, and remove the exception baseline. Keep archived dependency snapshots as a separate review.
- **Reasoning:** T153 asks for a release check against the current workspace graph, where nonzero findings block the check and package/dependency paths remain visible.
- **Consequences:** Any active advisory must be resolved before the check passes. The archived migration-backup snapshot is still handled separately.
- **Status:** Draft; awaiting S-20261228 testing and sign-off.

## D-023 - Warn about incomplete High-variety rotations (S-20261228, T136)

- **Context:** Users can delete routines individually, which can leave a saved High-variety week block with fewer sessions than its program requires.
- **Options considered:** Prevent routine deletion when it would break a rotation, or allow edits and explain the incomplete block.
- **Decision:** Show the affected week block and missing-session count on web and mobile. Keep remaining routine start actions available; do not add warnings to Standard or manual programs.
- **Reasoning:** T136 asks the program overview to explain the incomplete rotation while keeping remaining routines startable and preserving Standard/manual edit and delete behavior.
- **Consequences:** The program can remain incomplete until the user adds a routine, but the overview makes that state visible without blocking usable sessions.
- **Status:** Draft; awaiting S-20261228 testing and sign-off.

## D-021 - Patch affected transitive dependency chains (S-20261224, T151)

- **Context:** The active workspace dependency audit identified vulnerable transitive packages, including packages in Expo and SVG selector dependency chains.
- **Options considered:** Wait for upstream dependency updates, replace direct dependencies, or apply scoped pnpm overrides and update the lockfile for the affected transitive chains.
- **Decision:** Use scoped overrides for the affected package relationships and resolve the lockfile to patched versions.
- **Reasoning:** T151 was to review high-severity dependency alerts in SilverBullet; the selected remediation cleared the active audit without replacing the direct dependencies.
- **Consequences:** The `css-select` chain resolves `domutils` 4.x, so `react-native-svg` must continue providing its custom selector adapter. Recheck that compatibility and run a selector smoke test if either package changes.
- **Status:** Accepted (S-20261224, T151).

## D-020 - Use a licensed SVG atlas for Quick workout recovery (S-20261223, T140)

- **Context:** T140 requested a web Rive map with front and back muscle views, dynamic recovery colors, and redistribution rights. The reviewed Rive candidate lacked suitable front/back coloring and had restrictions on modifying or redistributing its asset.
- **Options considered:** Use the reviewed Rive candidate with its missing capabilities and licensing limits, or use a free Apache-2.0 SVG anatomy atlas with front/back views and configurable region colors.
- **Decision:** Use the SVG atlas for the Quick workout recovery map, with front/back views, selectable regions, accessible keyboard navigation, reduced-motion support, and a loading/runtime fallback.
- **Reasoning:** The user explicitly accepted the SVG alternative after the difference from the requested Rive implementation and the candidate's limits were explained.
- **Consequences:** The implementation is not Rive-based. The atlas license and attribution ship with the web app; workout recovery heuristics and saved history remain unchanged.
- **Status:** Accepted (S-20261223, T140).

## D-019 - Reuse the Quick Workout anatomy atlas (S-20261223, T134)

- **Context:** The Body comparison map used block-like figures that did not clearly distinguish front and back views or male and female anatomy.
- **Options considered:** Continue refining the separate block-style illustration, or use the detailed anatomy atlas already used by Quick Workout as a shared visual base.
- **Decision:** Use the Quick Workout atlas for distinct anterior and posterior Body maps, add profile-specific silhouette proportions, and keep the map focused on the circumference areas it can represent.
- **Reasoning:** The user asked to use the Quick Workout anatomy view as the base, with less granular detail, and later approved the final female silhouette and ponytail treatment.
- **Consequences:** The Body map reuses the same licensed anatomy asset as Quick Workout. Color highlights show relative circumference change and remain proxies, not direct measures of muscle mass.
- **Status:** Accepted (S-20261223, T134).

## D-016 - Show rest days in generated weekly schedules (S-20261223, T125)

- **Context:** Generated plans listed workout sessions without showing how workout and rest days should be distributed across a week.
- **Options considered:** Continue labeling sessions with consecutive weekday names, or show a repeating seven-position schedule using workout and rest labels.
- **Decision:** Show generic Workout Day and Rest Day labels, use balanced weekly patterns for one through six sessions, and cap generated plans at six sessions so every pattern includes a full rest day.
- **Reasoning:** The user asked to call out workout days and rest days rather than weekday names, gave three- and four-session examples, and chose to cap plans at six sessions.
- **Consequences:** Seven-session generated plans are unavailable. Six-session plans have one full rest day and display a reminder that rest between workouts supports muscle recovery. Manual program creation remains unchanged.
- **Status:** Accepted (S-20261223, T125).

## D-017 - Balance quick-workout muscle coverage (S-20261223, T139)

- **Context:** A universal muscle-focus control made Full body and Energy appear optional, while Strength needed multiple selectable targets and Cardio was reusing jump rope even when machine equipment was selected.
- **Options considered:** Keep one muscle dropdown for every workout style, or expose controls only for styles where users need muscle selection and use equipment-aware cardio recommendations.
- **Decision:** Body pump can balance the six show muscles or focus one. Strength uses a multi-select checklist across all muscle groups, selected all by default. Full body and Energy use automatic broad coverage; Cardio has no muscle control and favors machine activities when machines are available.
- **Reasoning:** The user requested show-muscle choices for hypertrophy/pump, all-muscle checkboxes for Strength, automatic full-body routines for Full body and Energy, and better use of commercial-gym cardio options.
- **Consequences:** Resistance exercises use two sets. Body pump plans with a selected muscle reserve one compatible focus exercise; broad plans may omit groups when time, equipment, or exercise metadata limits coverage.
- **Status:** Accepted (S-20261223, T139).

## D-018 - Keep the selected Body pump muscle in the draft (S-20261223, T145)

- **Context:** A selected Body pump muscle could disappear from the generated workout when other groups had better recovery scores, even though a compatible exercise for the focus muscle existed.
- **Options considered:** Treat the focus as a small ranking bonus, or reserve a compatible focus exercise and balance the remaining exercise choices.
- **Decision:** Include at least one compatible exercise for the selected Body pump muscle whenever one fits the selected equipment and duration. Select the remaining exercises using recovery and coverage. If no compatible focus exercise exists, keep the other compatible exercises and explain why the focus was omitted.
- **Reasoning:** The user reported a Biceps-focused hypertrophy workout containing no biceps exercises and asked to restore the intended focus behavior.
- **Consequences:** A focus exercise can be included even when its estimated recovery score is lower than other groups. The remaining recommendations continue to favor recovery and broad coverage.
- **Status:** Accepted (S-20261223, T145).

## D-015 - Generate distinct weekly routines by variety setting (S-20261223, T133)

- **Context:** Generated plans were selecting the same first exercises repeatedly and did not let users choose how often routine lists should change.
- **Options considered:** Keep the same generated routines for every user, or let the user choose a repeatable weekly pattern or rotating two-week blocks.
- **Decision:** Randomly select equipment-compatible exercises, keep sessions within each week non-overlapping, and offer Standard routines that repeat weekly or High variety routines that change every two-week block.
- **Reasoning:** The user requested both a Standard option that can repeat A/B/C through the mesocycle and a High variety option with distinct sessions and exercise-list changes every two weeks.
- **Consequences:** High variety saves multiple labeled routines for the block; programs with too few compatible exercises cannot be generated at the requested variety. Users select the labeled routine to start; the planner does not automatically advance a calendar schedule.
- **Status:** Accepted (S-20261223, T133).

## D-014 - Size generated routines to available session time (S-20261223, T129)

- **Context:** Goal-based routines used fixed exercise counts and set prescriptions, so users with different available workout times received the same-sized plan.
- **Options considered:** Keep fixed routines, or estimate a session time budget and adjust compatible exercises and sets while preserving a goal-appropriate minimum.
- **Decision:** Use a five-minute warm-up allowance, four seconds per repetition, prescribed rest between sets, and one minute between exercises. Add a ten-minute dedicated cardio block only when the user opts in and at least one compatible cardio exercise exists; reuse available exercises across sessions when needed. Keep cardio-capacity plans focused on cardio. If the minimum goal-aligned plan exceeds the target, preserve it and show the overage instead of cutting below the minimum.
- **Reasoning:** Task #129 asks the planner to size routines to available minutes, make 35- and 50-minute sessions meaningfully different, and let users choose whether dedicated cardio belongs in non-cardio plans.
- **Consequences:** Estimates are approximate and shown with their assumptions. The selected time and cardio preference are not added to the saved-program schema; the existing exercise prescription contract remains unchanged.
- **Status:** Accepted after the user validated session timing, the optional cardio selection, and generated plan (S-20261223, T129).

## D-008 - Store unit preferences per category (S-20261221, T14, T98, T99)

- **Context:** The all-or-nothing Metric/US setting did not let users choose familiar units independently for weight, distance, and body measurements.
- **Options considered:** Keep one shared unit system, or save a preference for each measurement category; store values in the displayed unit, or preserve canonical values.
- **Decision:** Save independent kg/lb, km/mi, and cm/in preferences while retaining kg, km, and cm as canonical stored values. Convert body measurements to centimeters for the Navy equation and preserve an exact saved equipment weight when a displayed rounded value was left unchanged.
- **Reasoning:** The task asks for familiar per-category choices while keeping histories consistent; the Navy formula requires centimeters, and converting a rounded display value back to kilograms can change equipment inventory during an unrelated edit.
- **Consequences:** Changing one preference does not rewrite history or alter the other preferences. Existing Metric/US choices provide defaults for the new fields.
- **Status:** Accepted (S-20261221).

## D-009 - Keep password changes in Clerk (S-20261221, T94, T95)

- **Context:** Signed-in users need to set or change a password from Profile, including users who signed in with an email code and cannot recall an old password.
- **Options considered:** Send password fields through the SilverBullet profile API, or use the configured Clerk account flow and keep credential handling outside profile updates.
- **Decision:** Use Clerk for password updates. Allow a blank current-password field to enter Clerk's configured verification flow. For password-policy failures, show Clerk's bounded plain-text guidance when available, suppress it if it echoes the submitted password, and use a neutral fallback otherwise.
- **Reasoning:** The task requires password values never to reach the SilverBullet API. The user specifically requested a recovery path for email-code sign-ins and for forgotten-password flows that did not reset the old password.
- **Consequences:** Clerk decides whether reverification succeeds and enforces its configured password rules; the app avoids guessing those rules and reports recoverable failures separately from profile-save errors. Password changes remain web Profile functionality.
- **Status:** Accepted (S-20261221).

## D-010 - Paginate older history behind a short preview (S-20261221, T97, T109)

- **Context:** The Dashboard and Body pages need recent entries visible without loading an unbounded history inline.
- **Options considered:** Show all history on the page, or keep a five-entry preview and provide a separate paginated history view.
- **Decision:** Show up to five recent entries and expose a conditional “View more” action when older records exist. Open history at 10 entries per page, with 25- and 50-entry choices and bounded previous/next navigation.
- **Reasoning:** The task specifies a compact recent view with older records available on demand; T109 keeps the Body action visible without changing that interaction.
- **Consequences:** Workout detail access and body-entry editing/deletion remain available in history. The new dialogs are web-only; mobile history behavior is unchanged.
- **Status:** Accepted (S-20261221).

## D-011 - Remove retired fields but keep workout setup formats (S-20261221, T82)

- **Context:** Legacy left/right arm measurements and workout-format values were still exposed as body fields or exercise modalities.
- **Options considered:** Keep those app-level fields for compatibility, or remove the obsolete fields and modality values while retaining workout-level setup behavior.
- **Decision:** Remove the retired arm fields and exercise-level AMRAP, EMOM, Ladders, and For Time modalities. Keep those four formats as workout setups, and use date of birth—not a legacy age value—for displayed age.
- **Reasoning:** The task says development data is disposable and explicitly keeps workout setup formats and age storage/API compatibility in scope.
- **Consequences:** The development database, API contracts, exports, and generated clients no longer expose the removed measurement fields. Workout setup history remains supported.
- **Status:** Accepted (S-20261221).

## D-012 - Keep strength progression on Profile (S-20261221, T78)

- **Context:** Users need a historical view of exercise strength progress, separate from the Body page's measurement graph.
- **Options considered:** Add a second body-style graph to Body, or show a strength-specific chart on Profile using completed workout history.
- **Decision:** Add a web Profile chart with one chronological point per workout, using that workout's highest eligible completed set weight. Include only performed strength exercises belonging to the signed-in user.
- **Reasoning:** The task explicitly places the chart below Profile personal details and excludes duplicating body-measurement trends or including non-strength modalities.
- **Consequences:** The view uses actual account-scoped history, marks the all-time best, and does not add mobile Profile or non-strength progress charts.
- **Status:** Accepted (S-20261221).

## D-013 - Use aligned dropdowns for Profile unit controls (S-20261221, T106)

- **Context:** Showing every unit as a clickable option made the Profile settings visually crowded.
- **Options considered:** Keep all unit choices visible as buttons, or place each preference in a labeled dropdown.
- **Decision:** Use aligned dropdowns for weight, distance, and body-measurement preferences while keeping their existing choices and independent save behavior.
- **Reasoning:** The user asked for dropdowns to avoid multiple unit options being visible and to align each control with its label, matching the supplied reference.
- **Consequences:** The settings take less visible space; users open a dropdown to see the available units.
- **Status:** Accepted (S-20261221).

## D-006 - Update audited shared static-hold records (S-20261220-2, T85)

- **Context:** The timed-hold logger uses an exercise's saved modality, but existing static-hold records still had `strength`, so they continued to show repetitions.
- **Options considered:** Infer timed behavior in the workout UI from exercise names, or update the curated shared exercise records.
- **Decision:** Update only shared records whose names match the audited static-hold list. Keep user-created exercise records and workout history unchanged.
- **Reasoning:** The user reported that Bodyweight Hollow Body Hold and Bodyweight Forearm Plank still showed repetitions; Deep Squat Hold was also confirmed as an explicit static hold.
- **Consequences:** The development catalog now marks 108 audited shared records as timed. New workouts use duration fields and the timer; historical set modalities remain as originally logged.
- **Status:** Accepted.

## D-007 - Keep archived dependency remediation scoped (S-20261220-2, T73)

- **Context:** The archived lockfile's first dependency update left a new low minimatch advisory.
- **Options considered:** Re-resolve the archived dependency tree, or update only minimatch to a patched compatible release.
- **Decision:** Update the archived lockfile entry to minimatch 11.0.19 without changing the active pnpm workspace.
- **Reasoning:** The user approved upgrading the archived minimatch package, and the narrow update cleared the archived lockfile audit without unrelated dependency churn.
- **Consequences:** The archived migration-backup audit reports zero vulnerabilities. GitHub's four existing alerts remain on main until the CERT changes are released; no alerts were dismissed.
- **Status:** Accepted.

## D-001 - Keep workout formats separate from exercise modalities (S-20261220, T53)

- **Context:** EMOM, AMRAP, Ladders, and For Time describe how a workout is performed, not an individual exercise.
- **Options considered:** Keep these values as exercise modalities, or model them as workout-level setups.
- **Decision:** Store these formats at the workout level and leave existing exercise records unchanged.
- **Reasoning:** The task description states that these formats should describe how a workout is performed rather than changing an exercise's modality.
- **Consequences:** Workout setup configuration and results must be retained in history and exports, while legacy exercises remain readable.
- **Status:** Accepted.

## D-002 - Preserve each workout setup as a separate segment (S-20261220, T66)

- **Context:** Users can change a workout's format after completing sets.
- **Options considered:** Rebuild the current exercise rows under the newly selected format, or preserve prior entries with their original format.
- **Decision:** Keep prior completed work in its own setup segment and apply the new format to newly logged work.
- **Reasoning:** The task description requires each completed entry to remain in the format in which the user logged it.
- **Consequences:** Mixed workouts need segment-to-set associations in save, history, and export flows; legacy single-setup workouts remain compatible.
- **Status:** Accepted.

## D-003 - Enforce the completed-workout correction window on the server (S-20261220, T65)

- **Context:** Users need to fix recent set-count or rep errors without making old workout history mutable.
- **Options considered:** Enforce the 48-hour limit only in the client, or validate it on the server.
- **Decision:** Enforce the limit using the server-recorded completion timestamp and keep older workout details read-only.
- **Reasoning:** The task description requires the server to prevent clients from bypassing the limit.
- **Consequences:** The correction window cannot be extended by changing the workout date; read access remains available after it closes.
- **Status:** Accepted.

## D-004 - Keep completed mobile set values at full contrast (S-20261220, T72)

- **Context:** The user reported that mobile weight and rep values were not legible in completed set rows.
- **Options considered:** Keep dimming the entire completed row, or retain the completion indicator while preserving value contrast.
- **Decision:** Remove row-wide opacity and show numeric values with larger semibold tabular numerals.
- **Reasoning:** The user asked for the weight and rep numbers to be readable in the mobile view.
- **Consequences:** Completion remains indicated by the row's existing done control, while the logged values remain easier to read.
- **Status:** Accepted.

## D-005 - Use drag handles to reorder workout sets (S-20261220, project task #72)

- **Context:** Set values were difficult to read on narrow screens because each row reserved space for separate up and down controls.
- **Options considered:** Keep the directional buttons and further shrink their layout, or replace them with a dedicated drag handle.
- **Decision:** Replace the per-set arrows with a drag handle on web and mobile, while retaining keyboard and assistive-technology movement controls.
- **Reasoning:** The task asks to make narrow rows wide enough for complete values such as 127.5 kg and to support accessible reordering.
- **Consequences:** Set rows gain input width; mouse, touch, keyboard, and assistive-technology interactions must continue to preserve set values and completion state.
- **Status:** Accepted.
