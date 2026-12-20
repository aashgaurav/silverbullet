import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { and, eq, isNull, ne, or } from "drizzle-orm";
import { db, exercisesTable, pool } from "@workspace/db";
import {
  applyStaticHoldModalityUpdates,
  getStaticHoldModalityUpdates,
  isStaticHoldExercise,
} from "./static-holds";

type LegacyExercise = {
  exercise?: unknown;
  demoVideo?: unknown;
  difficultyLevel?: unknown;
  targetMuscleGroup?: unknown;
  primaryEquipment?: unknown;
  primaryExerciseClassification?: unknown;
};

type CatalogExercise = {
  name: string;
  targetMuscleGroup: string;
  difficultyLevel: string | null;
  primaryEquipment: string | null;
  primaryExerciseClassification: string | null;
  videoUrl: string | null;
  alternateVideoUrls: string[];
};

type ExistingExercise = typeof exercisesTable.$inferSelect;
type ExerciseInsert = typeof exercisesTable.$inferInsert;

type Match = {
  catalog: CatalogExercise;
  existing: ExistingExercise;
  kind: "exact" | "punctuation" | "reordered";
};

const REORDERED_MATCHES = new Map<string, string>([
  ["cable kneeling crunch", "Kneeling Cable Crunch"],
  ["barbell overhead press", "Overhead Press (Barbell)"],
  ["ez bar skull crusher", "Skull Crusher (EZ-Bar)"],
  ["bodyweight hip thrust", "Hip Thrust (Bodyweight)"],
  ["dumbbell overhead tricep extension", "Overhead Tricep Extension (Dumbbell)"],
  ["cable rope tricep pushdown", "Cable Tricep Pushdown (Rope)"],
  ["bodyweight reverse hyperextension", "Reverse Hyperextension (Bodyweight)"],
  ["barbell skull crusher", "Skull Crusher (Barbell)"],
]);

const MUSCLE_GROUP_MAP: Record<string, string> = {
  abdominals: "core",
  abductors: "legs",
  adductors: "legs",
  back: "back",
  biceps: "biceps",
  calves: "legs",
  chest: "chest",
  forearms: "forearms",
  glutes: "legs",
  hamstrings: "legs",
  "hip flexors": "legs",
  quadriceps: "legs",
  shins: "legs",
  shoulders: "shoulders",
  trapezius: "back",
  triceps: "triceps",
};

const EQUIPMENT_MAP: Record<string, string> = {
  "bulgarian bag": "sandbag",
  "gymnastic rings": "rings",
  "heavy sandbag": "sandbag",
  miniband: "bands",
  "resistance band": "bands",
  sandbag: "sandbag",
  superband: "bands",
  "suspension trainer": "trx",
  "weight plate": "plate",
};

function cleanText(value: unknown): string | null {
  return typeof value === "string" && value.trim()
    ? value.trim().replace(/\s+/g, " ")
    : null;
}

function exactNameKey(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function normalizedNameKey(name: string): string {
  return name
    .toLocaleLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function parseRawData(source: string): LegacyExercise[] {
  const marker = "const rawData: any[] =";
  const markerIndex = source.indexOf(marker);
  if (markerIndex < 0) throw new Error("Could not find the legacy rawData array.");

  const arrayStart = source.indexOf("[", markerIndex + marker.length);
  if (arrayStart < 0) throw new Error("Could not find the start of the legacy rawData array.");

  let arrayDepth = 0;
  let inString = false;
  let escaped = false;

  for (let index = arrayStart; index < source.length; index += 1) {
    const character = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === "\"") inString = false;
      continue;
    }

    if (character === "\"") {
      inString = true;
    } else if (character === "[") {
      arrayDepth += 1;
    } else if (character === "]") {
      arrayDepth -= 1;
      if (arrayDepth === 0) {
        const parsed: unknown = JSON.parse(source.slice(arrayStart, index + 1));
        if (!Array.isArray(parsed)) throw new Error("The legacy rawData value is not an array.");
        return parsed as LegacyExercise[];
      }
    }
  }

  throw new Error("The legacy rawData array was not closed.");
}

function validVideoUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function videoIdentity(value: string): string {
  const url = new URL(value);
  if (url.hostname.endsWith("youtu.be")) return url.pathname.replace(/^\/+/, "");
  if (url.hostname.includes("youtube.com")) {
    const videoId = url.searchParams.get("v");
    if (videoId) return videoId;
    const shortsId = url.pathname.match(/\/shorts\/([^/]+)/)?.[1];
    if (shortsId) return shortsId;
  }
  url.search = "";
  url.hash = "";
  return url.toString();
}

function readCatalog(rows: LegacyExercise[]): CatalogExercise[] {
  const groups = new Map<string, LegacyExercise[]>();

  for (const row of rows) {
    const name = cleanText(row.exercise);
    if (!name) throw new Error("Found a catalog row without an exercise name.");
    const key = normalizedNameKey(name);
    groups.set(key, [...(groups.get(key) ?? []), { ...row, exercise: name }]);
  }

  return [...groups.values()].map((group) => {
    const first = group[0];
    const name = cleanText(first.exercise)!;
    const targetMuscleGroup = cleanText(first.targetMuscleGroup);
    if (!targetMuscleGroup) throw new Error(`Missing target muscle group for ${name}.`);

    const metadata = (row: LegacyExercise) => [
      cleanText(row.difficultyLevel),
      cleanText(row.targetMuscleGroup),
      cleanText(row.primaryEquipment),
      cleanText(row.primaryExerciseClassification),
    ].join("|");
    if (group.some((row) => metadata(row) !== metadata(first))) {
      throw new Error(`Duplicate catalog rows disagree on metadata for ${name}.`);
    }

    const videos = [...new Set(group.map((row) => validVideoUrl(row.demoVideo)).filter(
      (url): url is string => Boolean(url),
    ))];
    const videoIds = new Set(videos.map(videoIdentity));
    return {
      name,
      targetMuscleGroup,
      difficultyLevel: cleanText(first.difficultyLevel),
      primaryEquipment: cleanText(first.primaryEquipment),
      primaryExerciseClassification: cleanText(first.primaryExerciseClassification),
      videoUrl: videos[0] ?? null,
      alternateVideoUrls: videoIds.size > 1 ? videos.slice(1) : [],
    };
  });
}

function mapMuscleGroup(targetMuscleGroup: string): string {
  const key = targetMuscleGroup.toLocaleLowerCase();
  return MUSCLE_GROUP_MAP[key] ?? key;
}

function mapEquipment(primaryEquipment: string | null): string | null {
  if (!primaryEquipment) return null;
  const key = primaryEquipment.toLocaleLowerCase().replace(/\s+/g, " ");
  return EQUIPMENT_MAP[key] ?? key;
}

function indexBy<T>(rows: T[], getKey: (row: T) => string): Map<string, T[]> {
  const index = new Map<string, T[]>();
  for (const row of rows) {
    const key = getKey(row);
    index.set(key, [...(index.get(key) ?? []), row]);
  }
  return index;
}

function getMatch(
  catalog: CatalogExercise,
  exactIndex: Map<string, ExistingExercise[]>,
  normalizedIndex: Map<string, ExistingExercise[]>,
  allByExactName: Map<string, ExistingExercise[]>,
): { existing?: ExistingExercise; kind?: Match["kind"]; ambiguous?: number } {
  const exact = exactIndex.get(exactNameKey(catalog.name)) ?? [];
  if (exact.length === 1) return { existing: exact[0], kind: "exact" };
  if (exact.length > 1) return { ambiguous: exact.length };

  const normalized = normalizedIndex.get(normalizedNameKey(catalog.name)) ?? [];
  if (normalized.length === 1) return { existing: normalized[0], kind: "punctuation" };
  if (normalized.length > 1) return { ambiguous: normalized.length };

  const reorderedTarget = REORDERED_MATCHES.get(exactNameKey(catalog.name));
  if (reorderedTarget) {
    const reordered = allByExactName.get(exactNameKey(reorderedTarget)) ?? [];
    if (reordered.length === 1) return { existing: reordered[0], kind: "reordered" };
    if (reordered.length > 1) return { ambiguous: reordered.length };
  }

  return {};
}

function sourceMetadata(catalog: CatalogExercise) {
  return {
    difficultyLevel: catalog.difficultyLevel,
    primaryExerciseClassification: catalog.primaryExerciseClassification,
    targetMuscleGroup: catalog.targetMuscleGroup,
    primaryEquipment: catalog.primaryEquipment,
  };
}

function buildInsert(catalog: CatalogExercise): ExerciseInsert {
  const duplicateVideoNote = catalog.alternateVideoUrls.length
    ? `Additional source demo: ${catalog.alternateVideoUrls.join(", ")}`
    : null;

  return {
    userId: null,
    name: catalog.name,
    muscleGroup: mapMuscleGroup(catalog.targetMuscleGroup),
    targetMuscleGroup: catalog.targetMuscleGroup,
    category: "unclassified",
    primaryExerciseClassification: catalog.primaryExerciseClassification,
    difficultyLevel: catalog.difficultyLevel,
    modality: isStaticHoldExercise(catalog.name) ? "timed" : "strength",
    secondaryMuscles: [],
    equipment: mapEquipment(catalog.primaryEquipment),
    primaryEquipment: catalog.primaryEquipment,
    notes: duplicateVideoNote,
    videoUrl: catalog.videoUrl,
    isCustom: false,
  };
}

async function main() {
  const apply = process.argv.includes("--apply-development");
  const applyStaticHoldsOnly = process.argv.includes("--apply-static-holds");
  const unexpectedArgs = process.argv.slice(2).filter(
    (arg) => arg !== "--" && arg !== "--apply-development" && arg !== "--apply-static-holds",
  );
  if (unexpectedArgs.length) throw new Error(`Unknown argument(s): ${unexpectedArgs.join(", ")}`);
  if ((apply || applyStaticHoldsOnly) && process.env.NODE_ENV === "production") {
    throw new Error("Refusing to write while NODE_ENV is production.");
  }

  const assetPath = fileURLToPath(new URL("../../attached_assets/Exercises_1797604922625.ts", import.meta.url));
  const source = await readFile(assetPath, "utf8");
  const catalog = readCatalog(parseRawData(source));
  const existingRows = await db.select().from(exercisesTable).where(isNull(exercisesTable.userId));
  const exactIndex = indexBy(existingRows, (row) => exactNameKey(row.name));
  const normalizedIndex = indexBy(existingRows, (row) => normalizedNameKey(row.name));
  const allByExactName = indexBy(existingRows, (row) => exactNameKey(row.name));

  const matches: Match[] = [];
  const newExercises: CatalogExercise[] = [];
  const ambiguous: Array<{ name: string; candidates: number }> = [];
  const matchCounts = { exact: 0, punctuation: 0, reordered: 0 };

  for (const item of catalog) {
    const match = getMatch(item, exactIndex, normalizedIndex, allByExactName);
    if (match.ambiguous) {
      ambiguous.push({ name: item.name, candidates: match.ambiguous });
    } else if (match.existing && match.kind) {
      matches.push({ catalog: item, existing: match.existing, kind: match.kind });
      matchCounts[match.kind] += 1;
    } else {
      newExercises.push(item);
    }
  }

  const backfills = matches.filter(
    (match) => !match.existing.videoUrl?.trim() && match.catalog.videoUrl,
  );
  const metadataUpdates = matches.filter((match) =>
    Object.entries(sourceMetadata(match.catalog)).some(([key, value]) =>
      value && !match.existing[key as keyof ExistingExercise],
    ) || (isStaticHoldExercise(match.catalog.name) && match.existing.modality !== "timed"),
  );
  const holdModalityUpdates = getStaticHoldModalityUpdates(existingRows);
  const videoConflicts = catalog.filter((item) => item.alternateVideoUrls.length > 0);

  console.log(JSON.stringify({
    mode: applyStaticHoldsOnly ? "apply-static-holds" : apply ? "apply-development" : "dry-run",
    sourceRows: parseRawData(source).length,
    uniqueCatalogExercises: catalog.length,
    existingSharedExercises: existingRows.length,
    matches: matchCounts,
    ambiguousMatches: ambiguous,
    newExercises: newExercises.length,
    videoBackfills: backfills.length,
    metadataBackfills: metadataUpdates.length,
    staticHoldModalityUpdates: holdModalityUpdates.length,
    staticHoldModalityUpdateCandidates: holdModalityUpdates.map(({ id, name, modality }) => ({
      id,
      name,
      currentModality: modality,
      newModality: "timed",
    })),
    duplicateNamesWithDifferentVideoIds: videoConflicts.map((item) => ({
      name: item.name,
      chosenVideo: item.videoUrl,
      preservedAlternates: item.alternateVideoUrls,
    })),
  }, null, 2));

  if (!apply && !applyStaticHoldsOnly) {
    console.log("Dry run only. Use --apply-static-holds to update only audited shared static holds.");
    return;
  }
  if (apply && ambiguous.length) {
    throw new Error("Refusing to import while any catalog names have ambiguous existing matches.");
  }

  await db.transaction(async (tx) => {
    if (applyStaticHoldsOnly) {
      await applyStaticHoldModalityUpdates(existingRows, (exercise) =>
        tx.update(exercisesTable)
          .set({ modality: "timed" })
          .where(and(
            eq(exercisesTable.id, exercise.id),
            isNull(exercisesTable.userId),
            ne(exercisesTable.modality, "timed"),
          )),
      );
      return;
    }

    for (const match of matches) {
      const metadata = sourceMetadata(match.catalog);
      const update: Partial<ExerciseInsert> = {};
      if (!match.existing.difficultyLevel && metadata.difficultyLevel) update.difficultyLevel = metadata.difficultyLevel;
      if (!match.existing.primaryExerciseClassification && metadata.primaryExerciseClassification) {
        update.primaryExerciseClassification = metadata.primaryExerciseClassification;
      }
      if (!match.existing.targetMuscleGroup && metadata.targetMuscleGroup) update.targetMuscleGroup = metadata.targetMuscleGroup;
      if (!match.existing.primaryEquipment && metadata.primaryEquipment) update.primaryEquipment = metadata.primaryEquipment;
      if (Object.keys(update).length) {
        await tx.update(exercisesTable).set(update).where(eq(exercisesTable.id, match.existing.id));
      }
      if (!match.existing.videoUrl?.trim() && match.catalog.videoUrl) {
        await tx.update(exercisesTable)
          .set({ videoUrl: match.catalog.videoUrl })
          .where(and(
            eq(exercisesTable.id, match.existing.id),
            or(isNull(exercisesTable.videoUrl), eq(exercisesTable.videoUrl, "")),
          ));
      }

      if (!match.existing.notes && match.catalog.alternateVideoUrls.length) {
        await tx.update(exercisesTable)
          .set({ notes: `Additional source demo: ${match.catalog.alternateVideoUrls.join(", ")}` })
          .where(and(eq(exercisesTable.id, match.existing.id), isNull(exercisesTable.notes)));
      }
    }

    await applyStaticHoldModalityUpdates(existingRows, (exercise) =>
      tx.update(exercisesTable)
        .set({ modality: "timed" })
        .where(and(
          eq(exercisesTable.id, exercise.id),
          isNull(exercisesTable.userId),
          ne(exercisesTable.modality, "timed"),
        )),
    );

    const inserts = newExercises.map(buildInsert);
    for (let offset = 0; offset < inserts.length; offset += 250) {
      await tx.insert(exercisesTable).values(inserts.slice(offset, offset + 250));
    }
  });

  if (applyStaticHoldsOnly) {
    console.log(`Updated ${holdModalityUpdates.length} shared static holds to timed modality. Workout history was not changed.`);
  } else {
    console.log(`Applied ${newExercises.length} new exercises, ${backfills.length} video backfills, and ${metadataUpdates.length} metadata backfills.`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
