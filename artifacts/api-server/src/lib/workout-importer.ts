import { parse } from "csv-parse/sync";
import { resolveTimestamp } from "./timezone";
import type { ExerciseModality } from "../routes/types";

export type ImportSource = "hevy" | "strong" | "fitbod";

export interface LibraryExercise {
  id: number;
  name: string;
  muscleGroup: string;
  category: string;
  modality: ExerciseModality;
  equipment: string | null;
}

export interface ParsedImportSet {
  sourceExerciseName: string;
  setNumber: number;
  setType: string | null;
  reps: number | null;
  weight: number | null;
  rpe: number | null;
  durationSeconds: number | null;
  distanceKm: number | null;
  notes: string | null;
}

export interface ParsedImportSession {
  sessionKey: string;
  title: string;
  date: string;
  sourceTimestamp: string;
  sourceTimezone: string | null;
  resolvedTimezone: string;
  durationMinutes: number | null;
  notes: string | null;
  duplicateWarning: string | null;
  sets: ParsedImportSet[];
}

export interface FieldMappingItem {
  sourceColumn: string;
  targetField: string;
  note: string | null;
}

export interface ExerciseCandidate {
  id: number;
  name: string;
  muscleGroup: string;
  modality: ExerciseModality;
  equipment: string | null;
}

export interface ExerciseMatchItem {
  sourceName: string;
  normalizedName: string;
  status: "matched" | "ambiguous" | "unmatched";
  confidence: "exact" | "alias" | "ambiguous" | "none";
  suggestedExerciseId: number | null;
  suggestedExerciseName: string | null;
  candidates: ExerciseCandidate[];
  inferredModality: ExerciseModality;
  occurrenceCount: number;
}

export interface ParsedImportResult {
  source: ImportSource;
  effectiveTimezone: string;
  totalRows: number;
  fieldMappings: FieldMappingItem[];
  sessions: ParsedImportSession[];
  warnings: string[];
}

const LB_TO_KG = 0.45359237;
const MI_TO_KM = 1.609344;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function parseOptionalNumber(raw: string | undefined): number | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseOptionalInt(raw: string | undefined): number | null {
  const n = parseOptionalNumber(raw);
  if (n === null) return null;
  return Math.round(n);
}

export function normalizeExerciseName(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  // Reorder parenthetical equipment suffix like "Bench Press (Dumbbell)" -> "dumbbell bench press"
  const parenMatch = trimmed.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
  const reordered = parenMatch ? `${parenMatch[2].trim()} ${parenMatch[1].trim()}` : trimmed;
  return reordered
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizePlainName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Curated common-name alias map from normalized Hevy / Strong / Fitbod names
 * to canonical normalized SilverBullet library names.
 */
const CURATED_EXERCISE_ALIASES: Record<string, string[]> = {
  "dumbbell bench press": ["dumbbell bench press", "flat dumbbell bench press"],
  "barbell bench press": ["barbell bench press", "flat barbell bench press"],
  "dumbbell romanian deadlift": ["dumbbell romanian deadlift", "romanian deadlift"],
  "dumbbell arnold press": ["arnold press", "dumbbell arnold press"],
  "dumbbell shoulder press": ["dumbbell shoulder press", "seated dumbbell shoulder press", "dumbbell overhead press"],
  "dumbbell lateral raise": ["dumbbell lateral raise", "lateral raise"],
  "dumbbell front raise": ["dumbbell front raise", "front raise"],
  "dumbbell chest fly": ["dumbbell chest fly", "dumbbell fly", "dumbbell flyes"],
  "dumbbell bicep curl": ["dumbbell bicep curl", "dumbbell curl", "standing dumbbell curl"],
  "dumbell curl": ["dumbbell bicep curl", "dumbbell curl", "standing dumbbell curl"],
  "barbell bicep curl": ["barbell bicep curl", "barbell curl"],
  "cable bicep curl": ["cable bicep curl", "cable curl"],
  "dumbbell concentration curl": ["concentration curl", "dumbbell concentration curl"],
  "dumbbell bent over row": ["dumbbell row", "bent over dumbbell row", "dumbbell bent over row"],
  "dumbbell bent over one arm row": ["one arm dumbbell row", "single arm dumbbell row", "dumbbell row"],
  "dumbbell row": ["dumbbell row", "one arm dumbbell row", "bent over dumbbell row"],
  "dumbbell deadlift": ["dumbbell deadlift"],
  "kettlebell deadlift": ["kettlebell deadlift"],
  "dumbbell front squat": ["dumbbell front squat"],
  "kettlebell goblet squat": ["goblet squat", "kettlebell goblet squat"],
  "goblet squat": ["goblet squat", "dumbbell goblet squat", "kettlebell goblet squat"],
  "chin up": ["chin up", "chin-up", "chin ups"],
  "pull up": ["pull up", "pull-up", "pull ups"],
  "dead hang": ["dead hang"],
  "dead hangs": ["dead hang"],
  "dead bug": ["dead bug"],
  "face pull": ["face pull", "cable face pull"],
  "close grip bench press": ["close grip bench press", "close-grip bench press"],
  "chest dip": ["chest dip", "dips", "parallel bar dip"],
  "bench dip": ["bench dip", "tricep bench dip"],
  "decline push up": ["decline push up", "decline push-up"],
  "standing calf raise": ["standing calf raise", "calf raise"],
  "machine seated leg curl": ["seated leg curl", "machine seated leg curl"],
  "cable core pallof press": ["pallof press", "cable pallof press"],
  "dumbbell pullover": ["dumbbell pullover"],
  "dumbbell kickback": ["dumbbell tricep kickback", "tricep kickback", "dumbbell kickback"],
};

function tokenize(norm: string): string[] {
  return norm.split(/\s+/).filter((t) => t.length > 1);
}

function tokenSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let overlap = 0;
  for (const token of setA) {
    if (setB.has(token)) overlap++;
  }
  return overlap / Math.max(setA.size, setB.size);
}

export function matchImportedExercises(
  sessions: ParsedImportSession[],
  library: LibraryExercise[],
): ExerciseMatchItem[] {
  // Group occurrences and infer modality hints from sets
  const sourceStats = new Map<string, { count: number; hasDistance: boolean; hasDurationOnly: boolean }>();
  for (const session of sessions) {
    for (const set of session.sets) {
      const existing = sourceStats.get(set.sourceExerciseName) ?? {
        count: 0,
        hasDistance: false,
        hasDurationOnly: false,
      };
      existing.count += 1;
      if (set.distanceKm !== null && set.distanceKm > 0) existing.hasDistance = true;
      if (set.durationSeconds !== null && set.durationSeconds > 0 && set.reps === null && set.weight === null) {
        existing.hasDurationOnly = true;
      }
      sourceStats.set(set.sourceExerciseName, existing);
    }
  }

  // Index library by normalized names
  const exactPlainIndex = new Map<string, LibraryExercise[]>();
  const exactReorderedIndex = new Map<string, LibraryExercise[]>();
  const libraryWithTokens = library.map((ex) => {
    const plain = normalizePlainName(ex.name);
    const reordered = normalizeExerciseName(ex.name);
    if (!exactPlainIndex.has(plain)) exactPlainIndex.set(plain, []);
    exactPlainIndex.get(plain)!.push(ex);
    if (!exactReorderedIndex.has(reordered)) exactReorderedIndex.set(reordered, []);
    exactReorderedIndex.get(reordered)!.push(ex);
    return {
      ex,
      plain,
      reordered,
      tokens: tokenize(reordered),
    };
  });

  const toCandidate = (ex: LibraryExercise): ExerciseCandidate => ({
    id: ex.id,
    name: ex.name,
    muscleGroup: ex.muscleGroup,
    modality: ex.modality,
    equipment: ex.equipment,
  });

  const results: ExerciseMatchItem[] = [];

  for (const [sourceName, stats] of sourceStats.entries()) {
    const normalizedName = normalizeExerciseName(sourceName);
    const plainSource = normalizePlainName(sourceName);
    const inferredModality: ExerciseModality = stats.hasDistance
      ? "cardio"
      : stats.hasDurationOnly
        ? "timed"
        : "strength";

    // 1. Exact normalized match
    const exactMatches = exactPlainIndex.get(plainSource) ?? exactReorderedIndex.get(normalizedName) ?? [];
    if (exactMatches.length === 1) {
      const match = exactMatches[0];
      results.push({
        sourceName,
        normalizedName,
        status: "matched",
        confidence: "exact",
        suggestedExerciseId: match.id,
        suggestedExerciseName: match.name,
        candidates: [toCandidate(match)],
        inferredModality,
        occurrenceCount: stats.count,
      });
      continue;
    }
    if (exactMatches.length > 1) {
      results.push({
        sourceName,
        normalizedName,
        status: "ambiguous",
        confidence: "ambiguous",
        suggestedExerciseId: null,
        suggestedExerciseName: null,
        candidates: exactMatches.slice(0, 6).map(toCandidate),
        inferredModality,
        occurrenceCount: stats.count,
      });
      continue;
    }

    // 2. Curated common-name alias match
    const aliasTargets = CURATED_EXERCISE_ALIASES[normalizedName] ?? CURATED_EXERCISE_ALIASES[plainSource];
    if (aliasTargets) {
      const aliasMatches: LibraryExercise[] = [];
      const seenIds = new Set<number>();
      for (const target of aliasTargets) {
        const targetNorm = normalizePlainName(target);
        const found = exactPlainIndex.get(targetNorm) ?? exactReorderedIndex.get(targetNorm) ?? [];
        for (const item of found) {
          if (!seenIds.has(item.id)) {
            seenIds.add(item.id);
            aliasMatches.push(item);
          }
        }
        if (aliasMatches.length === 1) break;
      }

      if (aliasMatches.length === 1) {
        const match = aliasMatches[0];
        results.push({
          sourceName,
          normalizedName,
          status: "matched",
          confidence: "alias",
          suggestedExerciseId: match.id,
          suggestedExerciseName: match.name,
          candidates: [toCandidate(match)],
          inferredModality,
          occurrenceCount: stats.count,
        });
        continue;
      }
      if (aliasMatches.length > 1) {
        results.push({
          sourceName,
          normalizedName,
          status: "ambiguous",
          confidence: "ambiguous",
          suggestedExerciseId: null,
          suggestedExerciseName: null,
          candidates: aliasMatches.slice(0, 6).map(toCandidate),
          inferredModality,
          occurrenceCount: stats.count,
        });
        continue;
      }
    }

    // 3. Token similarity for ambiguous suggestions (never auto-matched without user confirmation)
    const sourceTokens = tokenize(normalizedName);
    const scored = libraryWithTokens
      .map((entry) => {
        let score = tokenSimilarity(sourceTokens, entry.tokens);
        if (entry.plain.includes(plainSource) || plainSource.includes(entry.plain)) {
          score = Math.max(score, 0.72);
        }
        return { ex: entry.ex, score };
      })
      .filter((item) => item.score >= 0.5)
      .sort((a, b) => b.score - a.score || a.ex.name.localeCompare(b.ex.name))
      .slice(0, 6);

    if (scored.length > 0) {
      results.push({
        sourceName,
        normalizedName,
        status: "ambiguous",
        confidence: "ambiguous",
        suggestedExerciseId: null,
        suggestedExerciseName: null,
        candidates: scored.map((s) => toCandidate(s.ex)),
        inferredModality,
        occurrenceCount: stats.count,
      });
    } else {
      results.push({
        sourceName,
        normalizedName,
        status: "unmatched",
        confidence: "none",
        suggestedExerciseId: null,
        suggestedExerciseName: null,
        candidates: [],
        inferredModality,
        occurrenceCount: stats.count,
      });
    }
  }

  // Sort: unmatched/ambiguous first so user sees what needs action immediately
  const priority = { unmatched: 0, ambiguous: 1, matched: 2 };
  return results.sort((a, b) => priority[a.status] - priority[b.status] || a.sourceName.localeCompare(b.sourceName));
}

function parseCsvRecords(csvContent: string): { headers: string[]; rows: Record<string, string>[] } {
  const trimmed = csvContent.trim();
  if (!trimmed) {
    throw new Error("The uploaded CSV file is empty.");
  }

  let rawRows: Record<string, string>[];
  try {
    rawRows = parse(csvContent, {
      columns: (header: string[]) => header.map((h) => h.trim()),
      bom: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: false,
    }) as Record<string, string>[];
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid CSV syntax";
    throw new Error(`Could not parse CSV: ${message}`);
  }

  if (rawRows.length === 0) {
    throw new Error("The CSV file contains headers but no workout rows.");
  }

  const headers = Object.keys(rawRows[0] ?? {});
  return { headers, rows: rawRows };
}

function requireHeaders(headers: string[], required: string[], sourceLabel: string): void {
  const headerSet = new Set(headers);
  const missing = required.filter((col) => !headerSet.has(col));
  if (missing.length > 0) {
    throw new Error(
      `This file does not match the ${sourceLabel} CSV format. Missing required column(s): ${missing.join(", ")}.`,
    );
  }
}

function parseHevyRows(
  rows: Record<string, string>[],
  headers: string[],
  profileTimezone: string,
): ParsedImportResult {
  requireHeaders(headers, ["title", "start_time", "exercise_title", "set_index"], "Hevy");

  const warnings: string[] = [];
  const sessionsMap = new Map<string, ParsedImportSession>();
  const setCounters = new Map<string, Map<string, number>>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 2;
    const title = (row["title"] ?? "").trim() || "Hevy Workout";
    const startRaw = (row["start_time"] ?? "").trim();
    const endRaw = (row["end_time"] ?? "").trim();
    const exerciseName = (row["exercise_title"] ?? "").trim();

    if (!startRaw || !exerciseName) {
      warnings.push(`Row ${rowNum} skipped: missing start_time or exercise_title.`);
      continue;
    }

    const startResolved = resolveTimestamp(startRaw, null, profileTimezone);
    if (!startResolved) {
      warnings.push(`Row ${rowNum} skipped: could not parse start_time "${startRaw}".`);
      continue;
    }

    const endResolved = endRaw ? resolveTimestamp(endRaw, null, profileTimezone) : null;
    let durationMinutes: number | null = null;
    if (startResolved.epochMs !== null && endResolved?.epochMs !== null && endResolved?.epochMs !== undefined) {
      const diffMin = Math.round((endResolved.epochMs - startResolved.epochMs) / 60_000);
      if (diffMin >= 0 && diffMin <= 1440) {
        durationMinutes = diffMin;
      }
    }

    // Group by timestamp + title (not title alone)
    const sessionKey = `${startRaw}::${endRaw}::${title}`;
    let session = sessionsMap.get(sessionKey);
    if (!session) {
      const desc = (row["description"] ?? "").trim();
      const notes = desc ? `${title} — ${desc}` : title;
      session = {
        sessionKey,
        title,
        date: startResolved.date,
        sourceTimestamp: startRaw,
        sourceTimezone: startResolved.sourceTimezone,
        resolvedTimezone: startResolved.resolvedTimezone,
        durationMinutes,
        notes,
        duplicateWarning: null,
        sets: [],
      };
      sessionsMap.set(sessionKey, session);
      setCounters.set(sessionKey, new Map());
    }

    const exCounters = setCounters.get(sessionKey)!;
    const parsedIndex = parseOptionalInt(row["set_index"]);
    const nextSeq = (exCounters.get(exerciseName) ?? 0) + 1;
    const setNumber = parsedIndex !== null && parsedIndex >= 0 ? parsedIndex + 1 : nextSeq;
    exCounters.set(exerciseName, Math.max(nextSeq, setNumber));

    const weight = parseOptionalNumber(row["weight_kg"]);
    const reps = parseOptionalInt(row["reps"]);
    const distanceKm = parseOptionalNumber(row["distance_km"]);
    const durationSeconds = parseOptionalInt(row["duration_seconds"]);
    const rpe = parseOptionalNumber(row["rpe"]);
    const setType = (row["set_type"] ?? "").trim() || null;
    const exNotes = (row["exercise_notes"] ?? "").trim() || null;

    session.sets.push({
      sourceExerciseName: exerciseName,
      setNumber,
      setType,
      reps,
      weight: weight !== null ? round2(weight) : null,
      rpe,
      durationSeconds,
      distanceKm: distanceKm !== null ? round3(distanceKm) : null,
      notes: exNotes,
    });
  }

  const fieldMappings: FieldMappingItem[] = [
    { sourceColumn: "start_time", targetField: "workout.date", note: `Interpreted in profile timezone (${profileTimezone}); calendar date stored` },
    { sourceColumn: "start_time / end_time", targetField: "workout.durationMinutes", note: "Computed from session start and end timestamps" },
    { sourceColumn: "title / description", targetField: "workout.notes", note: "Preserved as session title and notes" },
    { sourceColumn: "exercise_title", targetField: "set.exerciseId", note: "Mapped to SilverBullet exercise library" },
    { sourceColumn: "set_index", targetField: "set.setNumber", note: "Converted from 0-based to 1-based set numbering" },
    { sourceColumn: "weight_kg", targetField: "set.weight (kg)", note: "Stored in kg; empty values preserved as null" },
    { sourceColumn: "reps", targetField: "set.reps", note: "Empty values preserved as null" },
    { sourceColumn: "distance_km", targetField: "set.distanceKm (km)", note: "Stored in km; empty values preserved as null" },
    { sourceColumn: "duration_seconds", targetField: "set.durationSeconds (s)", note: "Stored in seconds; empty values preserved as null" },
    { sourceColumn: "rpe", targetField: "set.rpe", note: "Empty values preserved as null" },
  ];

  const sessions = Array.from(sessionsMap.values()).sort((a, b) => b.date.localeCompare(a.date));
  return {
    source: "hevy",
    effectiveTimezone: profileTimezone,
    totalRows: rows.length,
    fieldMappings,
    sessions,
    warnings,
  };
}

function normalizeStrongSetType(rawSet: string): string | null {
  const upper = rawSet.trim().toUpperCase();
  if (upper === "W") return "warmup";
  if (upper === "D") return "dropset";
  if (upper === "F") return "failure";
  return "normal";
}

function parseStrongRows(
  rows: Record<string, string>[],
  headers: string[],
  profileTimezone: string,
): ParsedImportResult {
  requireHeaders(headers, ["Date", "Workout", "Exercise", "Set"], "Strong");

  const hasWeightKg = headers.includes("Weight (kg)");
  const hasWeightLbs = headers.includes("Weight (lbs)");
  const hasDistanceM = headers.includes("Distance (m)");
  const hasDistanceKm = headers.includes("Distance (km)");
  const hasDistanceMi = headers.includes("Distance (mi)");

  const warnings: string[] = [];
  const sessionsMap = new Map<string, ParsedImportSession>();
  const setCounters = new Map<string, Map<string, number>>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 2;
    const dateRaw = (row["Date"] ?? "").trim();
    const tzRaw = (row["Timezone"] ?? "").trim() || null;
    const workoutTitle = (row["Workout"] ?? "").trim() || "Strong Workout";
    const exerciseName = (row["Exercise"] ?? "").trim();

    if (!dateRaw || !exerciseName) {
      warnings.push(`Row ${rowNum} skipped: missing Date or Exercise.`);
      continue;
    }

    const resolved = resolveTimestamp(dateRaw, tzRaw, profileTimezone);
    if (!resolved) {
      warnings.push(`Row ${rowNum} skipped: could not parse Date "${dateRaw}".`);
      continue;
    }

    const workoutDurationSec = parseOptionalNumber(row["Workout Duration (s)"]);
    const durationMinutes = workoutDurationSec !== null && workoutDurationSec >= 0
      ? Math.round(workoutDurationSec / 60)
      : null;

    // Group by timestamp + timezone + title (NOT title alone)
    const sessionKey = `${dateRaw}::${tzRaw ?? ""}::${workoutTitle}`;
    let session = sessionsMap.get(sessionKey);
    if (!session) {
      const workoutNotes = (row["Workout Notes"] ?? "").trim();
      const notes = workoutNotes ? `${workoutTitle} — ${workoutNotes}` : workoutTitle;
      session = {
        sessionKey,
        title: workoutTitle,
        date: resolved.date,
        sourceTimestamp: dateRaw,
        sourceTimezone: resolved.sourceTimezone,
        resolvedTimezone: resolved.resolvedTimezone,
        durationMinutes,
        notes,
        duplicateWarning: null,
        sets: [],
      };
      sessionsMap.set(sessionKey, session);
      setCounters.set(sessionKey, new Map());
    }

    const exCounters = setCounters.get(sessionKey)!;
    const rawSet = (row["Set"] ?? "").trim();
    const nextSeq = (exCounters.get(exerciseName) ?? 0) + 1;
    const parsedSetInt = /^\d+$/.test(rawSet) ? Number(rawSet) : null;
    const setNumber = parsedSetInt !== null && parsedSetInt > 0 ? parsedSetInt : nextSeq;
    exCounters.set(exerciseName, Math.max(nextSeq, setNumber));

    let weight: number | null = null;
    if (hasWeightKg) {
      weight = parseOptionalNumber(row["Weight (kg)"]);
    } else if (hasWeightLbs) {
      const lbs = parseOptionalNumber(row["Weight (lbs)"]);
      weight = lbs !== null ? round2(lbs * LB_TO_KG) : null;
    }

    let distanceKm: number | null = null;
    if (hasDistanceM) {
      const meters = parseOptionalNumber(row["Distance (m)"]);
      distanceKm = meters !== null ? round3(meters / 1000) : null;
    } else if (hasDistanceKm) {
      const km = parseOptionalNumber(row["Distance (km)"]);
      distanceKm = km !== null ? round3(km) : null;
    } else if (hasDistanceMi) {
      const mi = parseOptionalNumber(row["Distance (mi)"]);
      distanceKm = mi !== null ? round3(mi * MI_TO_KM) : null;
    }

    const reps = parseOptionalInt(row["Reps"]);
    const rpe = parseOptionalNumber(row["RPE"]);
    const durationSeconds = parseOptionalInt(row["Duration (s)"]);
    const exNotes = (row["Exercise Notes"] ?? "").trim() || null;

    session.sets.push({
      sourceExerciseName: exerciseName,
      setNumber,
      setType: normalizeStrongSetType(rawSet),
      reps,
      weight: weight !== null ? round2(weight) : null,
      rpe,
      durationSeconds,
      distanceKm,
      notes: exNotes,
    });
  }

  const fieldMappings: FieldMappingItem[] = [
    { sourceColumn: "Date + Timezone", targetField: "workout.date", note: `Source timezone takes precedence; falls back to profile timezone (${profileTimezone})` },
    { sourceColumn: "Workout Duration (s)", targetField: "workout.durationMinutes", note: "Converted from seconds to minutes" },
    { sourceColumn: "Workout / Workout Notes", targetField: "workout.notes", note: "Preserved as session title and notes" },
    { sourceColumn: "Exercise", targetField: "set.exerciseId", note: "Mapped to SilverBullet exercise library" },
    { sourceColumn: "Set", targetField: "set.setNumber", note: "Numeric sets preserved; W/D/F markers assigned sequential set numbers" },
    {
      sourceColumn: hasWeightLbs && !hasWeightKg ? "Weight (lbs)" : "Weight (kg)",
      targetField: "set.weight (kg)",
      note: hasWeightLbs && !hasWeightKg ? "Converted from lbs to kg; empty values preserved as null" : "Stored in kg; empty values preserved as null",
    },
    { sourceColumn: "Reps", targetField: "set.reps", note: "Empty values preserved as null" },
    {
      sourceColumn: hasDistanceM ? "Distance (m)" : hasDistanceMi ? "Distance (mi)" : "Distance (km)",
      targetField: "set.distanceKm (km)",
      note: hasDistanceM ? "Converted from meters to km (m ÷ 1000); empty values preserved as null" : "Stored in km; empty values preserved as null",
    },
    { sourceColumn: "Duration (s)", targetField: "set.durationSeconds (s)", note: "Stored in seconds; empty values preserved as null" },
    { sourceColumn: "RPE", targetField: "set.rpe", note: "Empty values preserved as null" },
  ];

  const sessions = Array.from(sessionsMap.values()).sort((a, b) => b.date.localeCompare(a.date));
  return {
    source: "strong",
    effectiveTimezone: profileTimezone,
    totalRows: rows.length,
    fieldMappings,
    sessions,
    warnings,
  };
}

function parseFitbodRows(
  rows: Record<string, string>[],
  headers: string[],
  profileTimezone: string,
): ParsedImportResult {
  requireHeaders(headers, ["Date", "Exercise"], "Fitbod");

  const weightCol = headers.find((h) => /^Weight(\s*\((kg|lbs)\))?$/i.test(h));
  const isLbs = weightCol ? /\(lbs\)/i.test(weightCol) : false;
  const distCol = headers.find((h) => /^Distance(\s*\((m|km|mi)\))?$/i.test(h));
  const distIsMeters = distCol ? /\(m\)/i.test(distCol) : true;
  const distIsMiles = distCol ? /\(mi\)/i.test(distCol) : false;
  const durCol = headers.find((h) => /^Duration(\s*\(s\))?$/i.test(h));

  const warnings: string[] = [];
  const sessionsMap = new Map<string, ParsedImportSession>();
  const setCounters = new Map<string, Map<string, number>>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNum = i + 2;
    const dateRaw = (row["Date"] ?? "").trim();
    const exerciseName = (row["Exercise"] ?? "").trim();
    if (!dateRaw || !exerciseName) {
      warnings.push(`Row ${rowNum} skipped: missing Date or Exercise.`);
      continue;
    }

    const resolved = resolveTimestamp(dateRaw, null, profileTimezone);
    if (!resolved) {
      warnings.push(`Row ${rowNum} skipped: could not parse Date "${dateRaw}".`);
      continue;
    }

    const sessionKey = `${dateRaw}::fitbod`;
    let session = sessionsMap.get(sessionKey);
    if (!session) {
      session = {
        sessionKey,
        title: `Fitbod Workout (${resolved.date})`,
        date: resolved.date,
        sourceTimestamp: dateRaw,
        sourceTimezone: resolved.sourceTimezone,
        resolvedTimezone: resolved.resolvedTimezone,
        durationMinutes: null,
        notes: `Fitbod Import (${resolved.date})`,
        duplicateWarning: null,
        sets: [],
      };
      sessionsMap.set(sessionKey, session);
      setCounters.set(sessionKey, new Map());
    }

    const exCounters = setCounters.get(sessionKey)!;
    const setNumber = (exCounters.get(exerciseName) ?? 0) + 1;
    exCounters.set(exerciseName, setNumber);

    const rawWeight = weightCol ? parseOptionalNumber(row[weightCol]) : null;
    const weight = rawWeight !== null ? round2(isLbs ? rawWeight * LB_TO_KG : rawWeight) : null;

    const rawDist = distCol ? parseOptionalNumber(row[distCol]) : null;
    const distanceKm = rawDist !== null
      ? round3(distIsMeters ? rawDist / 1000 : distIsMiles ? rawDist * MI_TO_KM : rawDist)
      : null;

    const durationSeconds = durCol ? parseOptionalInt(row[durCol]) : null;
    const reps = parseOptionalInt(row["Reps"]);
    const isWarmup = (row["isWarmup"] ?? "").trim().toLowerCase() === "true";
    const note = (row["Note"] ?? "").trim() || null;

    session.sets.push({
      sourceExerciseName: exerciseName,
      setNumber,
      setType: isWarmup ? "warmup" : "normal",
      reps,
      weight,
      rpe: null,
      durationSeconds,
      distanceKm,
      notes: note,
    });
  }

  const fieldMappings: FieldMappingItem[] = [
    { sourceColumn: "Date", targetField: "workout.date", note: `Source offset takes precedence; falls back to profile timezone (${profileTimezone})` },
    { sourceColumn: "Exercise", targetField: "set.exerciseId", note: "Mapped to SilverBullet exercise library" },
    { sourceColumn: weightCol ?? "Weight(kg)", targetField: "set.weight (kg)", note: isLbs ? "Converted from lbs to kg" : "Stored in kg; empty values preserved as null" },
    { sourceColumn: "Reps", targetField: "set.reps", note: "Empty values preserved as null" },
    { sourceColumn: distCol ?? "Distance(m)", targetField: "set.distanceKm (km)", note: distIsMeters ? "Converted from meters to km" : "Stored in km" },
    { sourceColumn: durCol ?? "Duration(s)", targetField: "set.durationSeconds (s)", note: "Stored in seconds; empty values preserved as null" },
  ];

  const sessions = Array.from(sessionsMap.values()).sort((a, b) => b.date.localeCompare(a.date));
  return {
    source: "fitbod",
    effectiveTimezone: profileTimezone,
    totalRows: rows.length,
    fieldMappings,
    sessions,
    warnings,
  };
}

export function parseWorkoutImportCsv(
  source: ImportSource,
  csvContent: string,
  profileTimezone: string,
): ParsedImportResult {
  const { headers, rows } = parseCsvRecords(csvContent);
  if (source === "hevy") return parseHevyRows(rows, headers, profileTimezone);
  if (source === "strong") return parseStrongRows(rows, headers, profileTimezone);
  return parseFitbodRows(rows, headers, profileTimezone);
}

export function attachDuplicateWarnings(
  sessions: ParsedImportSession[],
  existingWorkouts: Array<{ date: string; durationMinutes: number | null; notes: string | null; setCount: number; totalVolume: number }>,
): void {
  for (const session of sessions) {
    const sameDate = existingWorkouts.filter((w) => w.date === session.date);
    if (sameDate.length === 0) continue;

    const sessionVolume = session.sets.reduce((acc, s) => acc + (s.reps ?? 0) * (s.weight ?? 0), 0);
    const match = sameDate.find((w) => {
      const sameTitle = w.notes && session.notes && w.notes.toLowerCase() === session.notes.toLowerCase();
      const sameShape = w.setCount === session.sets.length && Math.abs(w.totalVolume - sessionVolume) < 1;
      const sameDuration = w.durationMinutes !== null && session.durationMinutes !== null && w.durationMinutes === session.durationMinutes;
      return sameTitle || sameShape || (sameDuration && w.setCount === session.sets.length);
    });

    if (match) {
      session.duplicateWarning = `Possible duplicate of an existing workout logged on ${session.date} (${match.setCount} sets).`;
    }
  }
}
