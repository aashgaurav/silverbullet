import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const loadClientHelper = async (fileName: string) => {
  const moduleUrl = new URL(`../../lib/api-client-react/src/${fileName}.ts`, import.meta.url);
  return import(moduleUrl.href) as Promise<Record<string, (...args: any[]) => any>>;
};

test("abbreviates picker labels without modifying canonical exercise names", () => {
  return Promise.all([
    loadClientHelper("exercise-display"),
    loadClientHelper("exercise-search"),
  ]).then(([display, search]) => {
    const canonicalName = "Bodyweight Alternating Single Arm Dumbbell Row";

    assert.equal(
      display.formatExercisePickerName(canonicalName),
      "Bodywt. Alt. 1-Arm DB Row",
    );
    assert.equal(
      search.matchesExerciseSearch({ name: canonicalName }, "Alternating Single Arm"),
      true,
    );
    assert.equal(canonicalName, "Bodyweight Alternating Single Arm Dumbbell Row");
  });
});

test("uses formatted labels and canonical accessible names in all four pickers", () => {
  const pickerFlows = [
    {
      path: "../../artifacts/fitness-tracker/src/pages/new-workout.tsx",
      labelExpression: "formatExercisePickerName(ex.name)",
      accessibleName: "aria-label={`Add ${ex.name}`}",
    },
    {
      path: "../../artifacts/fitness-tracker/src/pages/programs.tsx",
      labelExpression: "formatExercisePickerName(exercise.name)",
      accessibleName: "aria-label={`Add ${exercise.name}`}",
    },
    {
      path: "../../artifacts/fitness-tracker-mobile/app/workout-new.tsx",
      labelExpression: "formatExercisePickerName(item.name)",
      accessibleName: "accessibilityLabel={`Add ${item.name}`}",
    },
    {
      path: "../../artifacts/fitness-tracker-mobile/components/RoutineEditorModal.tsx",
      labelExpression: "formatExercisePickerName(exercise.name)",
      accessibleName: "accessibilityLabel={`Add ${exercise.name}`}",
    },
  ];

  for (const flow of pickerFlows) {
    const source = readFileSync(new URL(flow.path, import.meta.url), "utf8");
    assert.ok(source.includes(flow.labelExpression), `${flow.path} formats the picker label`);
    assert.ok(source.includes(flow.accessibleName), `${flow.path} retains the canonical accessible name`);
    assert.ok(source.includes("matchesExerciseSearch"), `${flow.path} searches canonical exercise records`);
  }
});
