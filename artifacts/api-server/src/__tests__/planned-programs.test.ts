import assert from "node:assert/strict";
import test from "node:test";
import express, { type Request, type Response, type NextFunction } from "express";
import { and, eq, inArray } from "drizzle-orm";
import {
  db,
  exercisesTable,
  gymProfilesTable,
  programsTable,
  routinesTable,
  type AppUser,
} from "@workspace/db";
import programsRouter from "../routes/programs";
import { buildFitnessExport } from "../lib/data-export";

const userId = `planned_program_owner_${Date.now()}`;
const otherUserId = `planned_program_other_${Date.now()}`;
const exerciseIds: number[] = [];
const programIds: number[] = [];
const profileIds: number[] = [];
let server: ReturnType<ReturnType<typeof express>["listen"]> | undefined;

function programInput(ids: number[], equipmentContext: Record<string, unknown> = {
  setupType: "bodyweight",
  gymProfileId: null,
  profileName: null,
  availableEquipment: ["bodyweight"],
}) {
  return {
    name: "Test plan",
    description: "A planner test block",
    daysPerWeek: 1,
    goal: "muscle_gain",
    mesocycleWeeks: 8,
    exerciseVariety: "standard",
    sessionMinutes: 35,
    equipmentContext,
    routines: [{
      name: "Full body A",
      dayOfWeek: "Monday",
      exercises: ids.map((exerciseId, order) => ({
        exerciseId,
        sets: 3,
        reps: "8–12",
        restSeconds: 90,
        order,
      })),
    }],
    healthScreen: { highBloodPressure: true },
  };
}

async function postPlan(body: unknown) {
  const address = server?.address();
  if (!address || typeof address === "string") throw new Error("Test server is not listening");
  return fetch(`http://127.0.0.1:${address.port}/programs/planned`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function getProgramRoutines(programId: number) {
  const address = server?.address();
  if (!address || typeof address === "string") throw new Error("Test server is not listening");
  return fetch(`http://127.0.0.1:${address.port}/routines?programId=${programId}`);
}

async function getPrograms() {
  const address = server?.address();
  if (!address || typeof address === "string") throw new Error("Test server is not listening");
  return fetch(`http://127.0.0.1:${address.port}/programs`);
}

test("planned programs save atomically, enforce ownership, and omit transient health answers", async () => {
  try {
    const seeded = await db.insert(exercisesTable).values([
      { userId, name: "Plan Test Push Up", muscleGroup: "chest", category: "compound", modality: "strength", equipment: "bodyweight", primaryEquipment: "bodyweight", isCustom: true },
      { userId, name: "Plan Test Squat", muscleGroup: "legs", category: "compound", modality: "strength", equipment: "bodyweight", primaryEquipment: "bodyweight", isCustom: true },
      { userId, name: "Plan Test Bridge", muscleGroup: "glutes", category: "compound", modality: "strength", equipment: "bodyweight", primaryEquipment: "bodyweight", isCustom: true },
      { userId, name: "Plan Test Lunge", muscleGroup: "legs", category: "compound", modality: "strength", equipment: "bodyweight", primaryEquipment: "bodyweight", isCustom: true },
      { userId: otherUserId, name: "Private Other Exercise", muscleGroup: "chest", category: "compound", modality: "strength", equipment: "bodyweight", primaryEquipment: "bodyweight", isCustom: true },
    ]).returning({ id: exercisesTable.id, userId: exercisesTable.userId });
    const ownedExerciseIds = seeded.filter((row) => row.userId === userId).map((row) => row.id);
    const privateExerciseId = seeded.find((row) => row.userId === otherUserId)!.id;
    exerciseIds.push(...seeded.map((row) => row.id));

    const otherProfile = await db.insert(gymProfilesTable).values({
      userId: otherUserId,
      name: "Other person's gym",
    }).returning({ id: gymProfilesTable.id });
    profileIds.push(otherProfile[0].id);

    const app = express();
    app.use(express.json());
    app.use((req: Request, _res: Response, next: NextFunction) => {
      (req as Request & { appUser: AppUser }).appUser = {
        id: 1,
        clerkUserId: userId,
        email: "planner-test@example.invalid",
        role: "user",
        active: true,
        createdBy: null,
        createdAt: new Date(),
        revokedAt: null,
      };
      next();
    });
    app.use(programsRouter);
    app.use((_error: unknown, _req: Request, res: Response, _next: NextFunction) => {
      res.status(500).json({ error: "Internal server error" });
    });
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server!.once("listening", resolve));

    const savedResponse = await postPlan(programInput(ownedExerciseIds.slice(0, 3)));
    assert.equal(savedResponse.status, 201);
    const saved = await savedResponse.json() as Record<string, any>;
    programIds.push(saved.id);
    assert.equal(saved.goal, "muscle_gain");
    assert.equal(saved.mesocycleWeeks, 8);
    assert.equal(saved.exerciseVariety, "standard");
    assert.equal(saved.sessionMinutes, 35);
    assert.equal(saved.routineCount, 1);
    assert.equal("healthScreen" in saved, false);
    assert.equal("healthScreen" in saved.equipmentContext, false);
    assert.deepEqual(saved.equipmentContext.availableEquipment, ["bodyweight"]);
    const listedProgramsResponse = await getPrograms();
    assert.equal(listedProgramsResponse.status, 200);
    const listedPrograms = await listedProgramsResponse.json() as Array<Record<string, any>>;
    const listedSavedProgram = listedPrograms.find((item) => item.id === saved.id);
    assert.equal(listedSavedProgram?.exerciseVariety, "standard");
    assert.equal(listedSavedProgram?.sessionMinutes, 35);

    const programExport = await buildFitnessExport({ userId, category: "programs", format: "json" });
    assert.equal(programExport.kind, "json");
    if (programExport.kind === "json") {
      const exportedProgram = (programExport.payload.programs as Array<Record<string, any>>).find((item) => item.id === saved.id);
      assert.equal(exportedProgram?.goal, "muscle_gain");
      assert.equal(exportedProgram?.mesocycleWeeks, 8);
      assert.equal(exportedProgram?.exerciseVariety, "standard");
      assert.equal(exportedProgram?.sessionMinutes, 35);
      assert.deepEqual(exportedProgram?.equipmentContext?.availableEquipment, ["bodyweight"]);
    }
    const programsCsv = await buildFitnessExport({ userId, category: "programs", format: "csv" });
    assert.equal(programsCsv.kind, "csv");
    if (programsCsv.kind === "csv") {
      assert.match(programsCsv.csv, /muscle_gain/);
      assert.match(programsCsv.csv, /mesocycle_weeks/);
      assert.match(programsCsv.csv, /exercise_variety/);
      assert.match(programsCsv.csv, /session_minutes/);
      assert.match(programsCsv.csv, /equipment_context/);
    }

    const savedRoutines = await db.select().from(routinesTable).where(and(
      eq(routinesTable.programId, saved.id),
      eq(routinesTable.userId, userId),
    ));
    assert.equal(savedRoutines.length, 1);
    assert.equal((savedRoutines[0].exercises as Array<Record<string, unknown>>).length, 3);

    const routineExercises = [
      ownedExerciseIds.slice(0, 3),
      [ownedExerciseIds[1], ownedExerciseIds[2], ownedExerciseIds[3]],
      [ownedExerciseIds[2], ownedExerciseIds[3], ownedExerciseIds[0]],
      [ownedExerciseIds[3], ownedExerciseIds[0], ownedExerciseIds[1]],
    ];
    const highVarietyPayload = {
      ...programInput(ownedExerciseIds.slice(0, 3)),
      exerciseVariety: "high",
      routines: routineExercises.map((ids, blockIndex) => ({
        name: `Full body ${String.fromCharCode(65 + blockIndex)}`,
        dayOfWeek: `Weeks ${blockIndex * 2 + 1}–${blockIndex * 2 + 2} · Workout Day 1`,
        exercises: ids.map((exerciseId, order) => ({
          exerciseId,
          sets: 3,
          reps: "8–12",
          restSeconds: 90,
          order,
        })),
      })),
    };
    const highVarietyResponse = await postPlan(highVarietyPayload);
    assert.equal(highVarietyResponse.status, 201);
    const highVarietyProgram = await highVarietyResponse.json() as Record<string, any>;
    programIds.push(highVarietyProgram.id);
    assert.equal(highVarietyProgram.routineCount, 4);
    assert.equal(highVarietyProgram.exerciseVariety, "high");
    assert.equal(highVarietyProgram.sessionMinutes, 35);
    const highVarietyRoutines = await db.select().from(routinesTable).where(and(
      eq(routinesTable.programId, highVarietyProgram.id),
      eq(routinesTable.userId, userId),
    ));
    assert.equal(highVarietyRoutines.length, 4, "the API saves all two-week routine variants");
    assert.deepEqual(
      highVarietyRoutines.map((routine) => routine.dayOfWeek).sort(),
      // Database ordering is not a contract; compare the saved phase labels.
      ["Weeks 1–2 · Workout Day 1", "Weeks 3–4 · Workout Day 1", "Weeks 5–6 · Workout Day 1", "Weeks 7–8 · Workout Day 1"],
      "every saved phase keeps its week range and session slot",
    );
    const routineResponse = await getProgramRoutines(highVarietyProgram.id);
    assert.equal(routineResponse.status, 200);
    const returnedRoutines = await routineResponse.json() as Array<Record<string, any>>;
    assert.equal(returnedRoutines.length, 4, "all rotation variants remain available to start");
    assert.ok(returnedRoutines.every((routine) => routine.exercises.length === 3));

    const mismatchedVariety = await postPlan({
      ...programInput(ownedExerciseIds.slice(0, 3)),
      exerciseVariety: "high",
    });
    assert.equal(mismatchedVariety.status, 400, "the API rejects saved routines that do not match their declared variety");

    const repeatedWithinWeek = await postPlan({
      ...programInput(ownedExerciseIds.slice(0, 3)),
      routines: [{
        name: "Repeated session",
        dayOfWeek: "Monday",
        exercises: [ownedExerciseIds[0], ownedExerciseIds[0], ownedExerciseIds[1]].map((exerciseId, order) => ({
          exerciseId,
          sets: 3,
          reps: "8–12",
          order,
        })),
      }],
    });
    assert.equal(repeatedWithinWeek.status, 400, "the API rejects duplicate exercises in a weekly session");

    const unchangedHighVariety = await postPlan({
      ...highVarietyPayload,
      routines: highVarietyPayload.routines.map((routine, blockIndex) => ({
        ...routine,
        name: `Repeated ${blockIndex}`,
        exercises: highVarietyPayload.routines[0].exercises,
      })),
    });
    assert.equal(unchangedHighVariety.status, 400, "the API rejects high-variety routines that do not change between blocks");

    const unauthorizedProfileResponse = await postPlan(programInput(ownedExerciseIds, {
      setupType: "saved_profile",
      gymProfileId: otherProfile[0].id,
      profileName: "forged",
      availableEquipment: ["bodyweight"],
    }));
    assert.equal(unauthorizedProfileResponse.status, 404, "a user cannot use another account's gym profile");

    const privateExerciseResponse = await postPlan(programInput([...ownedExerciseIds.slice(0, 2), privateExerciseId]));
    assert.equal(privateExerciseResponse.status, 400, "a user cannot include another account's private exercise");

    const beforeFailure = await db.select({ id: programsTable.id }).from(programsTable).where(eq(programsTable.userId, userId));
    const database = db as any;
    const originalTransaction = database.transaction.bind(db);
    database.transaction = (callback: (transaction: any) => unknown) => originalTransaction((transaction: any) => Promise.resolve(callback(new Proxy(transaction, {
      get(target, property) {
        if (property === "insert") {
          const insert = target.insert.bind(target);
          return (table: unknown) => {
            if (table === routinesTable) throw new Error("Simulated routine insert failure");
            return insert(table);
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    }))));
    try {
      const failedResponse = await postPlan(programInput(ownedExerciseIds));
      assert.equal(failedResponse.status, 500);
    } finally {
      database.transaction = originalTransaction;
    }
    const afterFailure = await db.select({ id: programsTable.id }).from(programsTable).where(eq(programsTable.userId, userId));
    assert.deepEqual(afterFailure.map((row) => row.id), beforeFailure.map((row) => row.id), "a failed routine insert rolls back its program insert");
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server!.close((error) => error ? reject(error) : resolve()));
    if (programIds.length) await db.delete(programsTable).where(inArray(programsTable.id, programIds));
    if (profileIds.length) await db.delete(gymProfilesTable).where(inArray(gymProfilesTable.id, profileIds));
    if (exerciseIds.length) await db.delete(exercisesTable).where(inArray(exercisesTable.id, exerciseIds));
  }
});
