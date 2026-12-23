import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { parse as parseCsv } from "csv-parse/sync";
import {
  bodyMetricsTable,
  db,
  exercisesTable,
  foodsTable,
  nutritionLogsTable,
  profileTable,
  programsTable,
  routinesTable,
  workoutsTable,
} from "@workspace/db";
import {
  attachDuplicateWarnings,
  matchImportedExercises,
  parseWorkoutImportCsv,
  type LibraryExercise,
} from "../lib/workout-importer";
import { isValidIanaTimezone, resolveTimestamp } from "../lib/timezone";
import { buildFitnessExport, validateExportDateRange } from "../lib/data-export";
import { resolveWorkoutSetModality } from "../lib/workout-set-modality";
import { ExportFitnessDataResponse, ListWorkoutsResponse } from "@workspace/api-zod";

const ROOT = path.resolve(process.cwd(), "../..");
const HEVY_CSV_PATH = path.join(ROOT, "attached_assets/Hevy_workouts_20261219_1797662441372.csv");
const STRONG_CSV_PATH = path.join(ROOT, "attached_assets/strong_workouts_20261218_115848_1797662238723.csv");

async function runTests() {
  console.log("1. Testing IANA timezone validation & timestamp precedence...");
  assert.equal(resolveWorkoutSetModality(
    { modality: "strength", reps: 10, durationSeconds: null },
    { modality: "timed", category: "timed/effort" },
  ), "strength", "Historical set modality remains unchanged after its exercise is reclassified");
  assert.equal(resolveWorkoutSetModality(
    { reps: 10, durationSeconds: null },
    { modality: "timed", category: "timed/effort" },
  ), "strength", "Legacy rep-only hold records remain readable without a stored modality");
  assert.equal(resolveWorkoutSetModality(
    { modality: "timed", reps: null, durationSeconds: 42 },
    { modality: "timed", category: "timed/effort" },
  ), "timed", "New timed sets use their persisted timed modality");
  assert.equal(isValidIanaTimezone("Asia/Kolkata"), true);
  assert.equal(isValidIanaTimezone("America/New_York"), true);
  assert.equal(isValidIanaTimezone("UTC"), true);
  assert.equal(isValidIanaTimezone("Mars/Olympus_Mons"), false);
  assert.equal(isValidIanaTimezone(""), false);

  // Source offset takes precedence over profile timezone
  const offsetRes = resolveTimestamp("2026-12-03T23:30:00-05:00", null, "Asia/Kolkata");
  assert.ok(offsetRes);
  assert.equal(offsetRes.date, "2026-12-03");
  assert.equal(offsetRes.resolvedTimezone, "-05:00");

  // Source timezone column takes precedence over profile timezone
  const strongTzRes = resolveTimestamp("2023-11-08 07:14:28", "Asia/Kolkata (+05:30) [device]", "America/New_York");
  assert.ok(strongTzRes);
  assert.equal(strongTzRes.date, "2023-11-08");
  assert.equal(strongTzRes.resolvedTimezone, "Asia/Kolkata");

  // Timestamp without zone falls back to profile timezone
  const hevyTzRes = resolveTimestamp("3 Dec 2026, 18:42", null, "Asia/Kolkata");
  assert.ok(hevyTzRes);
  assert.equal(hevyTzRes.date, "2026-12-03");
  assert.equal(hevyTzRes.resolvedTimezone, "Asia/Kolkata");

  console.log("2. Testing Hevy fixture parsing...");
  const hevyCsv = fs.readFileSync(HEVY_CSV_PATH, "utf8");
  const hevyParsed = parseWorkoutImportCsv("hevy", hevyCsv, "Asia/Kolkata");
  assert.equal(hevyParsed.totalRows, 32);
  assert.equal(hevyParsed.sessions.length, 2);
  assert.equal(hevyParsed.sessions.reduce((s, w) => s + w.sets.length, 0), 32);

  const wedSession = hevyParsed.sessions.find((s) => s.title === "Full Body B (Wed)");
  const monSession = hevyParsed.sessions.find((s) => s.title === "Full Body A (Mon)");
  assert.ok(wedSession && monSession);
  assert.equal(wedSession.date, "2026-12-03");
  assert.equal(wedSession.durationMinutes, 44);
  assert.equal(monSession.date, "2026-12-01");
  assert.equal(monSession.durationMinutes, 40);

  // Verify 0-based set_index -> 1-based setNumber & empty fields preserved as null (not 0)
  const chinUpSets = wedSession.sets.filter((s) => s.sourceExerciseName === "Chin Up");
  assert.equal(chinUpSets.length, 2);
  assert.equal(chinUpSets[0].setNumber, 1);
  assert.equal(chinUpSets[0].weight, null);
  assert.equal(chinUpSets[0].reps, 10);
  assert.equal(chinUpSets[0].distanceKm, null);
  assert.equal(chinUpSets[0].durationSeconds, null);

  const deadHangSets = monSession.sets.filter((s) => s.sourceExerciseName === "Dead Hang");
  assert.equal(deadHangSets.length, 2);
  assert.equal(deadHangSets[0].durationSeconds, 40);
  assert.equal(deadHangSets[0].weight, null);
  assert.equal(deadHangSets[0].reps, null);

  console.log("3. Testing Strong fixture parsing (sessions, units, W/D/F sets)...");
  const strongCsv = fs.readFileSync(STRONG_CSV_PATH, "utf8");
  const strongParsed = parseWorkoutImportCsv("strong", strongCsv, "America/New_York");
  assert.equal(strongParsed.totalRows, 901);
  assert.equal(strongParsed.sessions.length, 90);
  assert.equal(strongParsed.sessions.reduce((s, w) => s + w.sets.length, 0), 901);

  const morningWorkouts = strongParsed.sessions.filter((s) => s.title === "Morning Workout");
  assert.equal(morningWorkouts.length, 29, "Same workout title on different dates must produce 29 separate sessions");
  assert.equal(morningWorkouts[0].resolvedTimezone, "Asia/Kolkata", "Source Timezone column must override profile timezone");

  // Test meters -> km and lbs -> kg conversion on synthetic Strong CSV
  const unitCsv = [
    "Date,Timezone,Workout,Workout Duration (s),Group,Exercise,Set,Weight (lbs),Reps,RPE,Distance (m),Duration (s),Rest Timer (s),Workout Notes,Exercise Notes",
    "2026-06-15 08:00:00,UTC,Unit Check,3600,,Treadmill Run,1,,,,2500,900,,,",
    "2026-06-15 08:00:00,UTC,Unit Check,3600,,Barbell Bench Press,W,220.46,5,8.5,,,,,",
  ].join("\n");
  const unitParsed = parseWorkoutImportCsv("strong", unitCsv, "UTC");
  assert.equal(unitParsed.sessions.length, 1);
  assert.equal(unitParsed.sessions[0].durationMinutes, 60);
  assert.equal(unitParsed.sessions[0].sets[0].distanceKm, 2.5);
  assert.equal(unitParsed.sessions[0].sets[0].weight, null);
  assert.equal(unitParsed.sessions[0].sets[0].reps, null);
  assert.equal(unitParsed.sessions[0].sets[1].weight, 100);
  assert.equal(unitParsed.sessions[0].sets[1].setType, "warmup");
  assert.equal(unitParsed.sessions[0].sets[1].distanceKm, null);

  console.log("4. Testing Fitbod CSV fallback & malformed CSV rejection...");
  const fitbodCsv = [
    "Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),isWarmup,Note",
    "2026-09-10 17:30:00 +0530,Barbell Bench Press,8,80,,,false,Good set",
    "2026-09-10 17:30:00 +0530,Running,,,1200,3000,false,",
  ].join("\n");
  const fitbodParsed = parseWorkoutImportCsv("fitbod", fitbodCsv, "UTC");
  assert.equal(fitbodParsed.sessions.length, 1);
  assert.equal(fitbodParsed.sessions[0].date, "2026-09-10");
  assert.equal(fitbodParsed.sessions[0].sets[1].distanceKm, 3);
  assert.equal(fitbodParsed.sessions[0].sets[1].weight, null);

  assert.throws(() => parseWorkoutImportCsv("hevy", "", "UTC"), /empty/i);
  assert.throws(() => parseWorkoutImportCsv("hevy", "col1,col2\n1,2", "UTC"), /Missing required column/i);
  assert.throws(() => parseWorkoutImportCsv("strong", "Date,Workout\n2026-01-01,Test", "UTC"), /Missing required column/i);
  assert.throws(() => parseWorkoutImportCsv("hevy", '"unterminated quote', "UTC"), /Could not parse CSV/i);

  console.log("5. Testing exercise matching (exact, alias, ambiguous/unmatched)...");
  const sampleLibrary: LibraryExercise[] = [
    { id: 1, name: "Barbell Bench Press", muscleGroup: "chest", category: "compound", modality: "strength", equipment: "barbell" },
    { id: 2, name: "Dumbbell Bench Press", muscleGroup: "chest", category: "compound", modality: "strength", equipment: "dumbbell" },
    { id: 3, name: "Chin-Up", muscleGroup: "back", category: "compound", modality: "strength", equipment: "bodyweight" },
    { id: 4, name: "Dead Hang", muscleGroup: "forearms", category: "isolation", modality: "timed", equipment: "bodyweight" },
  ];
  const matchCsv = [
    "title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe",
    "Test,3 Dec 2026 18:00,3 Dec 2026 18:30,,Bench Press (Dumbbell),,,0,normal,20,10,,,8",
    "Test,3 Dec 2026 18:00,3 Dec 2026 18:30,,Chin Up,,,0,normal,,10,,,",
    "Test,3 Dec 2026 18:00,3 Dec 2026 18:30,,Mystery Custom Movement XYZ,,,0,normal,15,12,,,",
  ].join("\n");
  const matchParsed = parseWorkoutImportCsv("hevy", matchCsv, "UTC");
  const matches = matchImportedExercises(matchParsed.sessions, sampleLibrary);
  const dbBench = matches.find((m) => m.sourceName === "Bench Press (Dumbbell)");
  const chinUp = matches.find((m) => m.sourceName === "Chin Up");
  const mystery = matches.find((m) => m.sourceName === "Mystery Custom Movement XYZ");
  assert.equal(dbBench?.status, "matched");
  assert.equal(dbBench?.suggestedExerciseId, 2);
  assert.equal(chinUp?.status, "matched");
  assert.equal(chinUp?.suggestedExerciseId, 3);
  assert.equal(mystery?.status, "unmatched");
  assert.equal(mystery?.suggestedExerciseId, null);

  console.log("6. Testing duplicate warning detection...");
  attachDuplicateWarnings(hevyParsed.sessions, [
    { date: "2026-12-03", durationMinutes: 44, notes: "Full Body B (Wed)", setCount: 16, totalVolume: 2000 },
  ]);
  assert.ok(wedSession.duplicateWarning);
  assert.equal(monSession.duplicateWarning, null);

  console.log("7. Testing export date-range boundaries...");
  assert.throws(() => validateExportDateRange("workouts", "2026-12-10", "2026-12-01", "UTC"), /on or before/i);
  assert.throws(() => validateExportDateRange("workouts", "2024-01-01", "2026-12-19", "UTC"), /two years/i);
  assert.throws(() => validateExportDateRange("workouts", "not-a-date", "2026-12-19", "UTC"), /Invalid date/i);
  const validRange = validateExportDateRange("workouts", "2025-01-01", "2026-12-19", "UTC");
  assert.equal(validRange.start, "2025-01-01");
  assert.equal(validRange.end, "2026-12-19");
  const staticRange = validateExportDateRange("exercises", "2020-01-01", "2026-12-19", "UTC");
  assert.equal(staticRange.start, null);
  assert.equal(staticRange.end, null);

  console.log("8. Testing DB-backed export fidelity & user isolation...");
  const userA = `test_portability_a_${Date.now()}`;
  const userB = `test_portability_b_${Date.now()}`;
  const cleanupIds = {
    profiles: [userA, userB],
    exercises: [] as number[],
    foods: [] as number[],
    programs: [] as number[],
    routines: [] as number[],
    workouts: [] as number[],
    nutritionLogs: [] as number[],
    bodyMetrics: [] as number[],
  };

  try {
    // Seed profile with custom IANA timezone
    await db.insert(profileTable).values([
      { userId: userA, name: "User A", timezone: "Asia/Kolkata" },
      { userId: userB, name: "User B", timezone: "America/New_York" },
    ]);

    // Seed custom exercise for User A
    const [exA] = await db.insert(exercisesTable).values({
      userId: userA,
      name: "User A Macebell 360",
      muscleGroup: "shoulders",
      category: "compound",
      modality: "emom",
      secondaryMuscles: ["core", "forearms"],
      equipment: "macebell",
      notes: "Keep ribs down",
      isCustom: true,
    }).returning();
    cleanupIds.exercises.push(exA.id);

    const [holdExercise] = await db.insert(exercisesTable).values({
      userId: userA,
      name: "Weighted Side Plank Hold",
      muscleGroup: "core",
      category: "timed/effort",
      modality: "timed",
      equipment: "bodyweight+weight",
      isCustom: true,
    }).returning();
    cleanupIds.exercises.push(holdExercise.id);

    // Seed Program + Routine (ordered exercises with prescriptions) for User A
    const [progA] = await db.insert(programsTable).values({
      userId: userA,
      name: "User A Hypertrophy",
      description: "4-day upper/lower split",
      daysPerWeek: 4,
      isActive: true,
      goal: "muscle_gain",
      mesocycleWeeks: 8,
      equipmentContext: {
        setupType: "saved_profile",
        gymProfileId: 71,
        profileName: "User A Home Gym",
        availableEquipment: ["dumbbell", "bodyweight"],
      },
    }).returning();
    cleanupIds.programs.push(progA.id);

    const [routineA] = await db.insert(routinesTable).values({
      userId: userA,
      programId: progA.id,
      name: "Upper A",
      dayOfWeek: "Monday",
      exercises: [
        { exerciseId: exA.id, exerciseName: exA.name, sets: 4, reps: "10-12", weight: 12.5, restSeconds: 90, durationSeconds: null, distanceKm: null, notes: "Tempo 3-1-1", order: 1 },
        { exerciseId: exA.id, exerciseName: exA.name, sets: 3, reps: "15", weight: null, restSeconds: 60, durationSeconds: 45, distanceKm: null, notes: "Warmup", order: 0 },
      ],
    }).returning();
    cleanupIds.routines.push(routineA.id);

    // Seed Workout for User A
    const [workoutA] = await db.insert(workoutsTable).values({
      userId: userA,
      routineId: routineA.id,
      date: "2026-12-10",
      durationMinutes: 52,
      notes: "Solid session",
      setup: {
        type: "amrap",
        amrapMode: "reps",
        intervalSeconds: 60,
        exercises: [{ exerciseId: exA.id, exerciseName: exA.name }],
        results: [{ kind: "round", index: 1, exerciseId: exA.id, reps: 14, completed: true }],
      },
      setupSegments: [
        { id: "segment-strength", setup: { type: "strength" } },
        {
          id: "segment-amrap",
          setup: {
            type: "amrap",
            amrapMode: "reps",
            intervalSeconds: 60,
            exercises: [{ exerciseId: exA.id, exerciseName: exA.name, intervalCount: 5 }],
            results: [{ kind: "round", index: 1, exerciseId: exA.id, reps: 14, completed: true }],
          },
        },
      ],
      sets: [
        { exerciseId: exA.id, exerciseName: exA.name, setNumber: 1, reps: 12, weight: 12.5, rpe: 8, completed: true, modality: "strength", durationSeconds: null, distanceKm: null, setupSegmentId: "segment-strength" },
        { exerciseId: exA.id, exerciseName: exA.name, setNumber: 2, reps: 14, weight: null, rpe: null, completed: true, modality: "amrap", setupSegmentId: "segment-amrap" },
        { exerciseId: holdExercise.id, exerciseName: holdExercise.name, setNumber: 1, reps: null, weight: null, completed: true, modality: "timed", durationSeconds: 37 },
        { exerciseId: holdExercise.id, exerciseName: holdExercise.name, setNumber: 2, reps: null, weight: 7.5, completed: true, modality: "timed", durationSeconds: 42 },
      ],
      totalVolume: 150,
    }).returning();
    cleanupIds.workouts.push(workoutA.id);

    // Seed Food + Nutrition Log for User A
    const [foodA] = await db.insert(foodsTable).values({
      userId: userA,
      name: "Paneer Bhurji",
      brand: "Homemade",
      servingSize: 150,
      servingUnit: "g",
      calories: 320,
      protein: 22,
      carbs: 8,
      fat: 22,
      fiber: 2.5,
      isCustom: true,
    }).returning();
    cleanupIds.foods.push(foodA.id);

    const [nutLogA] = await db.insert(nutritionLogsTable).values({
      userId: userA,
      foodId: foodA.id,
      date: "2026-12-10",
      meal: "lunch",
      servings: 1.5,
    }).returning();
    cleanupIds.nutritionLogs.push(nutLogA.id);

    // Seed Body Metric for User A
    const [bmA] = await db.insert(bodyMetricsTable).values({
      userId: userA,
      date: "2026-12-10",
      programId: progA.id,
      weight: 76.4,
      bodyFat: 16.2,
      waist: 81.5,
      leftBiceps: 36.2,
      rightBiceps: null,
      notes: "Morning fasted",
    }).returning();
    cleanupIds.bodyMetrics.push(bmA.id);

    // Export ALL (JSON) for User A and verify round-trip fidelity + Zod OpenAPI contract
    const allExportA = await buildFitnessExport({
      userId: userA,
      category: "all",
      format: "json",
      startDate: "2026-01-01",
      endDate: "2026-12-19",
    });
    assert.equal(allExportA.kind, "json");
    const parsedAllExportA = ExportFitnessDataResponse.parse(allExportA.payload);
    assert.equal(parsedAllExportA.timezone, "Asia/Kolkata");

    // Verify workouts export and GET /api/workouts ListWorkoutsResponse contract with nullable set fields
    const workoutsExportA = await buildFitnessExport({
      userId: userA,
      category: "workouts",
      format: "json",
      startDate: "2026-01-01",
      endDate: "2026-12-19",
    });
    assert.equal(workoutsExportA.kind, "json");
    const parsedWorkoutsExportA = ExportFitnessDataResponse.parse(workoutsExportA.payload);
    const parsedListWorkoutsA = ListWorkoutsResponse.parse(parsedWorkoutsExportA.workouts ?? []);
    assert.equal(parsedListWorkoutsA.length, 1);
    assert.equal(parsedListWorkoutsA[0].sets[0].durationSeconds, null);
    assert.equal(parsedListWorkoutsA[0].sets[0].distanceKm, null);
    assert.equal(parsedListWorkoutsA[0].sets[1].modality, "timed", "legacy set modality values are normalized when exported");
    assert.equal(parsedListWorkoutsA[0].setup?.results?.[0].reps, 14);
    assert.deepEqual(parsedListWorkoutsA[0].setupSegments?.map((segment) => segment.id), ["segment-strength", "segment-amrap"]);
    assert.equal(parsedListWorkoutsA[0].sets[1].setupSegmentId, "segment-amrap");
    assert.deepEqual(parsedListWorkoutsA[0].sets.slice(2).map((set) => ({
      modality: set.modality,
      durationSeconds: set.durationSeconds,
      weight: set.weight,
      reps: set.reps,
    })), [
      { modality: "timed", durationSeconds: 37, weight: null, reps: null },
      { modality: "timed", durationSeconds: 42, weight: 7.5, reps: null },
    ]);

    const exportedWorkouts = parsedAllExportA.workouts ?? [];
    assert.equal(exportedWorkouts.length, 1);
    assert.equal(exportedWorkouts[0].routineName, "Upper A");
    assert.equal(exportedWorkouts[0].sets[0].durationSeconds, null);
    assert.equal(exportedWorkouts[0].sets[0].weight, 12.5);
    assert.equal((exportedWorkouts[0].setup as any).amrapMode, "reps");
    assert.equal((exportedWorkouts[0].setup as any).results[0].reps, 14);
    assert.equal((exportedWorkouts[0].setupSegments as any[]).length, 2);
    assert.equal((exportedWorkouts[0].sets[1] as any).setupSegmentId, "segment-amrap");
    assert.equal(exportedWorkouts[0].sets[2].durationSeconds, 37);
    assert.equal(exportedWorkouts[0].sets[2].weight, null);
    assert.equal(exportedWorkouts[0].sets[3].durationSeconds, 42);
    assert.equal(exportedWorkouts[0].sets[3].weight, 7.5);

    const workoutCsv = await buildFitnessExport({
      userId: userA,
      category: "workouts",
      format: "csv",
      startDate: "2026-01-01",
      endDate: "2026-12-19",
    });
    if (workoutCsv.kind !== "csv") throw new Error("Expected a CSV workout export");
    assert.match(workoutCsv.csv, /"amrap"/, "CSV export includes the workout setup and results");
    assert.match(workoutCsv.csv, /segment-strength/, "CSV export retains setup segment boundaries");
    const workoutCsvRows = parseCsv(workoutCsv.csv) as string[][];
    const setupSegmentColumn = workoutCsvRows[0].indexOf("setup_segment_id");
    assert.notEqual(setupSegmentColumn, -1, "CSV export includes a set-to-segment column");
    assert.equal(workoutCsvRows[2][setupSegmentColumn], "segment-amrap", "CSV export associates each set with its setup segment");
    const csvDurationColumn = workoutCsvRows[0].indexOf("duration_seconds");
    const csvWeightColumn = workoutCsvRows[0].indexOf("weight_kg");
    assert.equal(workoutCsvRows[3][csvDurationColumn], "37", "CSV export retains unweighted hold duration");
    assert.equal(workoutCsvRows[3][csvWeightColumn], "", "CSV export keeps optional hold weight empty");
    assert.equal(workoutCsvRows[4][csvDurationColumn], "42", "CSV export retains corrected weighted hold duration");
    assert.equal(workoutCsvRows[4][csvWeightColumn], "7.5", "CSV export retains optional hold weight");

    const exportedNutrition = allExportA.payload.nutrition as any[];
    assert.equal(exportedNutrition.length, 1);
    assert.equal(exportedNutrition[0].foodName, "Paneer Bhurji");
    assert.equal(exportedNutrition[0].brand, "Homemade");
    assert.equal(exportedNutrition[0].calories, 480);
    assert.equal(exportedNutrition[0].fiberPerServing, 2.5);

    const exportedBody = allExportA.payload.bodyMetrics as any[];
    assert.equal(exportedBody.length, 1);
    assert.equal(exportedBody[0].programName, "User A Hypertrophy");
    assert.equal(exportedBody[0].weight, 76.4);
    assert.equal(exportedBody[0].leftBiceps, 36.2);
    assert.equal(exportedBody[0].rightBiceps, null);
    assert.equal("leftArm" in exportedBody[0], false);
    assert.equal("rightArm" in exportedBody[0], false);

    const exportedExercises = allExportA.payload.exercises as any[];
    const customExExport = exportedExercises.find((e) => e.id === exA.id);
    assert.ok(customExExport);
    assert.equal(customExExport.modality, "timed", "legacy exercise modalities are normalized in exports");
    assert.deepEqual(customExExport.secondaryMuscles, ["core", "forearms"]);
    assert.equal(customExExport.isCustom, true);

    const exportedPrograms = allExportA.payload.programs as any[];
    assert.equal(exportedPrograms.length, 1);
    assert.equal(exportedPrograms[0].daysPerWeek, 4);
    assert.equal(exportedPrograms[0].isActive, true);
    assert.equal(exportedPrograms[0].routineCount, 1);
    assert.equal(exportedPrograms[0].goal, "muscle_gain");
    assert.equal(exportedPrograms[0].mesocycleWeeks, 8);
    assert.equal(exportedPrograms[0].exerciseVariety, null);
    assert.equal(exportedPrograms[0].sessionMinutes, null);
    assert.deepEqual(exportedPrograms[0].equipmentContext, {
      setupType: "saved_profile",
      gymProfileId: 71,
      profileName: "User A Home Gym",
      availableEquipment: ["dumbbell", "bodyweight"],
    });

    const programsCsv = await buildFitnessExport({
      userId: userA,
      category: "programs",
      format: "csv",
    });
    if (programsCsv.kind !== "csv") throw new Error("Expected a CSV programs export");
    const programCsvRows = parseCsv(programsCsv.csv) as string[][];
    assert.ok(programCsvRows[0].includes("goal"));
    assert.ok(programCsvRows[0].includes("mesocycle_weeks"));
    assert.ok(programCsvRows[0].includes("exercise_variety"));
    assert.ok(programCsvRows[0].includes("session_minutes"));
    assert.ok(programCsvRows[0].includes("equipment_context"));
    assert.equal(programCsvRows[1][programCsvRows[0].indexOf("goal")], "muscle_gain");

    const exportedRoutines = allExportA.payload.routines as any[];
    assert.equal(exportedRoutines.length, 1);
    assert.equal(exportedRoutines[0].programName, "User A Hypertrophy");
    assert.equal(exportedRoutines[0].exercises[0].order, 0, "Routine exercises must be sorted by order");
    assert.equal(exportedRoutines[0].exercises[1].order, 1);
    assert.equal(exportedRoutines[0].exercises[1].reps, "10-12");

    // Verify CSV exports parse cleanly via RFC 4180 parser & preserve nulls as empty strings
    const bmCsvResult = await buildFitnessExport({
      userId: userA,
      category: "body_metrics",
      format: "csv",
      startDate: "2026-12-01",
      endDate: "2026-12-19",
    });
    assert.equal(bmCsvResult.kind, "csv");
    const bmCsvRows = parseCsv(bmCsvResult.csv, { columns: true }) as Record<string, string>[];
    assert.equal(bmCsvRows.length, 1);
    assert.equal(bmCsvRows[0]["weight_kg"], "76.4");
    assert.equal(bmCsvRows[0]["left_biceps_cm"], "36.2");
    assert.equal(bmCsvRows[0]["right_biceps_cm"], "", "Nullable fields must export as empty CSV cells, never 0");

    // Verify date-range filtering excludes out-of-range records
    const outOfRange = await buildFitnessExport({
      userId: userA,
      category: "workouts",
      format: "json",
      startDate: "2026-01-01",
      endDate: "2026-12-09",
    });
    assert.equal(outOfRange.kind, "json");
    assert.equal((outOfRange.payload.workouts as any[]).length, 0);

    // Verify USER ISOLATION: User B sees ZERO of User A's records or custom exercises
    const allExportB = await buildFitnessExport({
      userId: userB,
      category: "all",
      format: "json",
      startDate: "2026-01-01",
      endDate: "2026-12-19",
    });
    assert.equal(allExportB.kind, "json");
    assert.equal((allExportB.payload.workouts as any[]).length, 0);
    assert.equal((allExportB.payload.nutrition as any[]).length, 0);
    assert.equal((allExportB.payload.bodyMetrics as any[]).length, 0);
    assert.equal((allExportB.payload.programs as any[]).length, 0);
    assert.equal((allExportB.payload.routines as any[]).length, 0);
    assert.equal((allExportB.payload.exercises as any[]).some((e) => e.id === exA.id), false);

    console.log("ALL PORTABILITY TESTS PASSED!");
  } finally {
    if (cleanupIds.nutritionLogs.length) await db.delete(nutritionLogsTable).where(inArray(nutritionLogsTable.id, cleanupIds.nutritionLogs));
    if (cleanupIds.foods.length) await db.delete(foodsTable).where(inArray(foodsTable.id, cleanupIds.foods));
    if (cleanupIds.workouts.length) await db.delete(workoutsTable).where(inArray(workoutsTable.id, cleanupIds.workouts));
    if (cleanupIds.bodyMetrics.length) await db.delete(bodyMetricsTable).where(inArray(bodyMetricsTable.id, cleanupIds.bodyMetrics));
    if (cleanupIds.routines.length) await db.delete(routinesTable).where(inArray(routinesTable.id, cleanupIds.routines));
    if (cleanupIds.programs.length) await db.delete(programsTable).where(inArray(programsTable.id, cleanupIds.programs));
    if (cleanupIds.exercises.length) await db.delete(exercisesTable).where(inArray(exercisesTable.id, cleanupIds.exercises));
    for (const uid of cleanupIds.profiles) {
      await db.delete(profileTable).where(eq(profileTable.userId, uid));
    }
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("TEST FAILED:", err);
    process.exit(1);
  });
