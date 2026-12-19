import type { WorkoutSetup } from "../routes/types";

export function validateWorkoutSetup(setup?: WorkoutSetup | null): string | null {
  if (!setup || setup.type === "strength") return null;

  const exercises = setup.exercises ?? [];
  const results = setup.results ?? [];
  if (setup.type === "emom") {
    if (setup.intervalSeconds !== 60 || exercises.length === 0) return "EMOM requires exercises and one-minute intervals";
    if (results.some((result) => {
      if (result.kind !== "interval") return true;
      const exercise = result.exerciseId == null ? undefined : exercises.find((item) => item.exerciseId === result.exerciseId);
      if (result.exerciseId != null && !exercise) return true;
      return result.index > (exercise?.intervalCount ?? 5);
    })) {
      return "EMOM results must fit within each exercise's interval count";
    }
    return null;
  }

  if (setup.type === "amrap") {
    if (setup.amrapMode === "reps") {
      if (!setup.intervalSeconds || exercises.length !== 1) {
        return "AMRAP Reps requires one exercise and an interval duration";
      }
      const intervalCount = exercises[0].intervalCount ?? 5;
      if (results.some((result) => result.kind !== "round" || result.index > intervalCount || (result.exerciseId != null && result.exerciseId !== exercises[0].exerciseId))) {
        return `AMRAP Reps results must fit within the configured ${intervalCount} intervals`;
      }
      return null;
    }
    if (setup.amrapMode === "rounds") {
      if (!setup.timeCapSeconds || exercises.length === 0 || exercises.some((exercise) => !exercise.repsTarget)) {
        return "AMRAP Rounds requires a time cap and circuit exercises with rep targets";
      }
      if (results.some((result) => result.kind !== "round")) return "AMRAP Rounds results must be round scores";
      return null;
    }
    return "Choose an AMRAP mode";
  }

  if (setup.type === "ladders") {
    const direction = setup.ladderDirection ?? "ascending";
    if (!setup.ladderStartReps || !setup.ladderIncrement || !setup.ladderStopAt || exercises.length === 0) {
      return "Ladders requires an exercise, starting count, step, and stopping rung";
    }
    if (direction === "descending") {
      if (setup.ladderStartReps < setup.ladderStopAt) {
        return "Descending ladders must start at or above the stopping rung";
      }
    } else if (setup.ladderStopAt < setup.ladderStartReps) {
      return "The stopping rung must be at or above the starting reps";
    }
    const span = Math.abs(setup.ladderStopAt - setup.ladderStartReps);
    const oneWayRungs = Math.ceil(span / setup.ladderIncrement) + 1;
    const totalRungs = direction === "both" ? oneWayRungs * 2 - 1 : oneWayRungs;
    if (totalRungs > 100) {
      return "Ladders can contain at most 100 rungs";
    }
    if (results.some((result) => result.kind !== "rung")) return "Ladders results must be recorded as rungs";
    return null;
  }

  if (setup.type === "for-time") {
    if (exercises.length === 0 || exercises.some((exercise) => !exercise.repsTarget)) {
      return "For Time requires circuit exercises with rep targets";
    }
    if (results.some((result) => result.kind !== "attempt")) return "For Time results must be recorded as attempts";
    return null;
  }

  return "Unsupported workout setup";
}
