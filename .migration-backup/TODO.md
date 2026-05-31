# Development TODO List

This file tracks tasks that are currently parked and need to be addressed.

### Pending Bug Fixes:

*All current bugs have been addressed or validated.*

### Future Feature Enhancements:

1.  **Food Logging - Live Database Integration:**
    *   **Goal:** Replace the current mock food database with a connection to a real, comprehensive food database API (e.g., FatSecret, Open Food Facts).
    *   **Implementation Idea:** Update the `searchFood` Genkit flow to call the external API. Securely manage API keys. Implement a caching strategy (e.g., in Firestore) to store frequently accessed food items and reduce API calls.

2.  **Flexible Rest Timer Controls:**
    *   **Goal:** Allow users to adjust the rest timer in more granular increments during a workout.
    *   **Implementation Idea:** Add more buttons to the rest timer modal (e.g., +/- 10s, +/- 15s) in `src/app/workouts/new/page.tsx`.

3.  **Workout Program Categorization:**
    *   **Goal:** Allow programs to be tagged with a specific training focus like "Bodybuilding," "Strength Training," or "General Fitness."
    *   **Implementation Idea:** Add a `category` or `focus` field to the `Program` type. Update the "Program Dialog" UI to include a `Select` dropdown for choosing the category when creating or editing a program. Display the category on the program list.

4.  **Mesocycle-Based Program Structure (RP-Inspired):**
    *   **Goal:** Structure workout programs around the concept of mesocycles, which typically involve progressive overload over several weeks followed by a deload week.
    *   **Implementation Idea:** This is a larger feature. It could involve:
        *   Defining a "Mesocycle" structure within a Program (e.g., 4 weeks of accumulation, 1 week of deload).
        *   Automatically adjusting volume (sets/reps) or intensity (RPE/weight) suggestions from week to week within the "New Workout" page based on the current week of the mesocycle.
        *   Visualizing the user's position within a mesocycle on the dashboard or workouts page.

5.  **Goal-Oriented App Setup and Progression:**
    *   **Goal:** Allow users to select a primary fitness goal (e.g., lose weight fast, gain muscle slowly) that automatically configures nutrition targets and suggests workout strategies.
    *   **Implementation Idea:**
        *   Based on the user's choice, use a formula to set the `dailyCalorieGoal` (e.g., Maintenance - 500 for fast loss, Maintenance + 300 for slow gain).
        *   Adjust macro splits based on the goal (e.g., higher protein for muscle gain).
        *   Suggest relevant program types (e.g., "Bodybuilding" for muscle gain, adding more cardio for weight loss).

6.  **Intelligent Fatigue Management & Recovery Tracking:**
    *   **Goal:** Advise users against training muscle groups that are still in their recovery window from a recent workout, helping to prevent overtraining and promote better recovery.
    *   **Implementation Idea:**
        *   **State Management:** After a workout is completed, store a timestamp for each primary muscle group that was trained.
        *   **Warning Logic:** When a user starts a routine or adds an exercise on the "New Workout" page, check the muscle groups against the recovery timestamps and display a non-blocking `toast` warning.

### Final Quality Assurance Checks:

1.  **Data Input Validation**:
    *   Ensure all numeric fields (Weight, Reps, Measurements, Macros) strictly prevent non-numeric characters (e.g., '8-', '7*').
    *   Verify that `type="number"` inputs are backed by robust state casting to prevent "NaN" or string contamination.
2.  **End-to-End Export Verification**:
    *   Perform a final pass on all CSV exports (Body Metrics, Exercises, Programs, Routines) after the final data integration to ensure 100% data fidelity.
3.  **UI/UX Accessibility**:
    *   Verify all Dialogs and Modals have correct ARIA descriptions and labels to silence console warnings and aid screen readers.

### Completed:
- **CSV Export Logic**: Validated that programs and routines export with correct exercise-specific sets and metadata.
- **Workout Timer Audio Fix**: Switched to Web Audio API synthesized tones to avoid file-loading errors.
- **Asymmetry Analysis**: Implemented 5% threshold detection for limb measurements on Profile page.
- **Theme Persistence**: Fixed the bug where theme selection was lost when toggling night mode.
- **Account Deletion**: Added a "Danger Zone" with a confirmation dialog to the Settings page.
- **Live Workout Set Management**: Added ability to add/remove sets during a live workout and improved routine set editing.
