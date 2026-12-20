import type { WorkoutSetInput } from "./generated/types/workoutSetInput";
import type { WorkoutSetup } from "./generated/types/workoutSetup";
import type { WorkoutSetupSegment } from "./generated/types/workoutSetupSegment";

type SegmentWithSets = WorkoutSetupSegment & { sets: WorkoutSetInput[] };

export function assembleWorkoutSetupSegments(
  segments: SegmentWithSets[],
  legacySetup?: WorkoutSetup,
): { setup: WorkoutSetup | undefined; setupSegments: WorkoutSetupSegment[]; sets: WorkoutSetInput[] } {
  const meaningfulSegments = segments.filter((segment) =>
    segment.sets.length > 0 || (segment.setup.results?.length ?? 0) > 0,
  );
  const highestSetNumber = new Map<number, number>();
  const sets = meaningfulSegments.flatMap((segment) => segment.sets.map((set) => {
    const previous = highestSetNumber.get(set.exerciseId) ?? 0;
    const setNumber = set.setNumber <= previous ? previous + 1 : set.setNumber;
    highestSetNumber.set(set.exerciseId, setNumber);
    return { ...set, setNumber };
  }));
  return {
    setup: meaningfulSegments.at(-1)?.setup ?? legacySetup,
    setupSegments: meaningfulSegments.map(({ id, setup }) => ({ id, setup })),
    sets,
  };
}
