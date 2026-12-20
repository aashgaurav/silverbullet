# Decision Records

## D-001 - Keep workout formats separate from exercise modalities (S-20261220, T53)

- **Context:** EMOM, AMRAP, Ladders, and For Time describe how a workout is performed, not an individual exercise.
- **Options considered:** Keep these values as exercise modalities, or model them as workout-level setups.
- **Decision:** Store these formats at the workout level and leave existing exercise records unchanged.
- **Reasoning:** The task description states that these formats should describe how a workout is performed rather than changing an exercise's modality.
- **Consequences:** Workout setup configuration and results must be retained in history and exports, while legacy exercises remain readable.
- **Status:** Draft, awaiting sign-off.

## D-002 - Preserve each workout setup as a separate segment (S-20261220, T66)

- **Context:** Users can change a workout's format after completing sets.
- **Options considered:** Rebuild the current exercise rows under the newly selected format, or preserve prior entries with their original format.
- **Decision:** Keep prior completed work in its own setup segment and apply the new format to newly logged work.
- **Reasoning:** The task description requires each completed entry to remain in the format in which the user logged it.
- **Consequences:** Mixed workouts need segment-to-set associations in save, history, and export flows; legacy single-setup workouts remain compatible.
- **Status:** Draft, awaiting sign-off.

## D-003 - Enforce the completed-workout correction window on the server (S-20261220, T65)

- **Context:** Users need to fix recent set-count or rep errors without making old workout history mutable.
- **Options considered:** Enforce the 48-hour limit only in the client, or validate it on the server.
- **Decision:** Enforce the limit using the server-recorded completion timestamp and keep older workout details read-only.
- **Reasoning:** The task description requires the server to prevent clients from bypassing the limit.
- **Consequences:** The correction window cannot be extended by changing the workout date; read access remains available after it closes.
- **Status:** Draft, awaiting sign-off.

## D-004 - Keep completed mobile set values at full contrast (S-20261220, T72)

- **Context:** The user reported that mobile weight and rep values were not legible in completed set rows.
- **Options considered:** Keep dimming the entire completed row, or retain the completion indicator while preserving value contrast.
- **Decision:** Remove row-wide opacity and show numeric values with larger semibold tabular numerals.
- **Reasoning:** The user asked for the weight and rep numbers to be readable in the mobile view.
- **Consequences:** Completion remains indicated by the row's existing done control, while the logged values remain easier to read.
- **Status:** Draft, awaiting sign-off.

## D-005 - Use drag handles to reorder workout sets (S-20261220, project task #72)

- **Context:** Set values were difficult to read on narrow screens because each row reserved space for separate up and down controls.
- **Options considered:** Keep the directional buttons and further shrink their layout, or replace them with a dedicated drag handle.
- **Decision:** Replace the per-set arrows with a drag handle on web and mobile, while retaining keyboard and assistive-technology movement controls.
- **Reasoning:** The task asks to make narrow rows wide enough for complete values such as 127.5 kg and to support accessible reordering.
- **Consequences:** Set rows gain input width; mouse, touch, keyboard, and assistive-technology interactions must continue to preserve set values and completion state.
- **Status:** Draft, awaiting testing and sign-off.
