import assert from "node:assert/strict";
import { inArray } from "drizzle-orm";
import { db, exercisesTable, workoutsTable } from "@workspace/db";
import { GetExerciseProgressResponse } from "@workspace/api-zod";
import { getExerciseProgressForUser } from "../lib/exercise-progress";

const suffix = Date.now();
const userA = `exercise_progress_a_${suffix}`;
const userB = `exercise_progress_b_${suffix}`;
const userEmpty = `exercise_progress_empty_${suffix}`;
const userIds = [userA, userB, userEmpty];
const exerciseIds: number[] = [];
const workoutIds: number[] = [];

async function createExercise(userId: string, name: string, category: string, modality: string) {
  const [exercise] = await db.insert(exercisesTable).values({
    userId,
    name,
    muscleGroup: "full body",
    category,
    modality,
    secondaryMuscles: [],
    isCustom: true,
  }).returning();
  exerciseIds.push(exercise.id);
  return exercise;
}

async function createWorkout(userId: string, date: string, sets: unknown[]) {
  const [workout] = await db.insert(workoutsTable).values({
    userId,
    date,
    sets,
    totalVolume: 0,
  }).returning();
  workoutIds.push(workout.id);
  return workout;
}

function weightedSet(exerciseId: number, weight: number | null, options: {
  completed?: boolean;
  reps?: number | null;
  modality?: string;
} = {}) {
  return {
    exerciseId,
    setNumber: 1,
    reps: options.reps === undefined ? 8 : options.reps,
    weight,
    completed: options.completed ?? true,
    ...(options.modality ? { modality: options.modality } : {}),
  };
}

async function runTests() {
  try {
    const strength = await createExercise(userA, "Progress Squat", "compound", "strength");
    const cardio = await createExercise(userA, "Progress Bike", "cardio", "cardio");
    const legacyCardio = await createExercise(userA, "Legacy Cardio", "cardio", "strength");
    const yoga = await createExercise(userA, "Progress Yoga", "flexibility", "yoga");
    const timed = await createExercise(userA, "Progress Plank", "timed", "timed");
    const power = await createExercise(userA, "Progress Jump", "power", "power");
    const unperformed = await createExercise(userA, "Unperformed Press", "compound", "strength");
    const anotherUsersExercise = await createExercise(userB, "Private Other Exercise", "compound", "strength");
    const emptyStrength = await createExercise(userEmpty, "Incomplete Squat", "compound", "strength");
    let firstWorkoutId = 0;

    for (let index = 0; index < 55; index += 1) {
      const date = new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10);
      const sets = [
        weightedSet(strength.id, 25 + index),
        weightedSet(strength.id, 20 + index),
        weightedSet(strength.id, 999, { completed: false }),
        weightedSet(strength.id, null),
        weightedSet(strength.id, 500, { reps: 0 }),
        weightedSet(cardio.id, 1000, { modality: "strength" }),
        weightedSet(legacyCardio.id, 1000, { modality: "strength" }),
        weightedSet(yoga.id, 1000, { modality: "strength" }),
        weightedSet(timed.id, 1000, { modality: "strength" }),
        weightedSet(power.id, 1000, { modality: "strength" }),
        weightedSet(anotherUsersExercise.id, 1000, { modality: "strength" }),
      ];
      const workout = await createWorkout(userA, date, sets);
      if (index === 0) firstWorkoutId = workout.id;
    }

    const latestDate = "2026-03-01";
    await createWorkout(userB, latestDate, [weightedSet(anotherUsersExercise.id, 77)]);
    await createWorkout(userEmpty, latestDate, [weightedSet(emptyStrength.id, 50, { completed: false })]);

    const response = GetExerciseProgressResponse.parse(await getExerciseProgressForUser(userA));
    assert.equal(response.length, 1, "Only eligible, actually performed strength exercises are listed");
    assert.equal(response[0].exerciseId, strength.id);
    assert.equal(response[0].exerciseName, "Progress Squat");
    assert.equal(response[0].workouts.length, 55, "History includes records older than the default 50-workout page");
    assert.equal(response[0].workouts[0].workoutId, firstWorkoutId, "History is chronological by date");
    assert.deepEqual(response[0].workouts.map((point) => point.date), [...response[0].workouts.map((point) => point.date)].sort());
    assert.equal(response[0].workouts[0].bestWeightKg, 25, "One workout contributes its highest eligible completed set");
    assert.equal(response[0].workouts.at(-1)?.bestWeightKg, 79);
    assert.equal(response.some((item) => item.exerciseId === unperformed.id), false);
    assert.equal(response.some((item) => item.exerciseId === anotherUsersExercise.id), false, "Other users' custom exercises never leak into history");
    assert.deepEqual(await getExerciseProgressForUser(userEmpty), [], "No eligible completed weighted history returns an empty list");

    const otherUserResponse = GetExerciseProgressResponse.parse(await getExerciseProgressForUser(userB));
    assert.equal(otherUserResponse.length, 1);
    assert.equal(otherUserResponse[0].exerciseId, anotherUsersExercise.id);
    assert.equal(otherUserResponse[0].workouts[0].bestWeightKg, 77, "Each account sees only its own workout history");
  } finally {
    if (workoutIds.length) await db.delete(workoutsTable).where(inArray(workoutsTable.id, workoutIds));
    if (exerciseIds.length) await db.delete(exercisesTable).where(inArray(exercisesTable.id, exerciseIds));
    await db.$client.end();
  }

  console.log("Exercise progress history, eligibility, pagination depth, and account isolation passed.");
}

runTests().catch((error) => {
  console.error("Exercise progress tests failed:", error);
  process.exitCode = 1;
});
