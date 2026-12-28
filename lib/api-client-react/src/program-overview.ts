import type { Program, ProgramEquipmentContext } from "./generated/api.schemas";

const goalLabels = {
  weight_loss: "Weight loss",
  muscle_gain: "Muscle gain",
  muscle_maintenance: "Muscle maintenance",
  muscle_endurance: "Muscle endurance",
  cardio_capacity: "Cardio capacity",
} as const;

const setupLabels: Record<ProgramEquipmentContext["setupType"], string> = {
  saved_profile: "Saved gym profile",
  bodyweight: "Bodyweight",
  home_gym: "Home gym",
  full_commercial_gym: "Full commercial gym",
};

const equipmentLabels: Record<string, string> = {
  dumbbell: "Dumbbells",
  kettlebell: "Kettlebells",
  bands: "Resistance bands",
  trx: "Suspension trainer",
  plate: "Weight plates",
  macebell: "Macebell",
  "bodyweight+weight": "Weighted bodyweight equipment",
  "foam roller": "Foam roller",
  "mini band/glute loop": "Mini bands",
  "heavy bag": "Heavy bag",
  "double-ended bag": "Double-ended bag",
  cardio: "Cardio equipment",
  other: "Other equipment",
};

export function formatProgramEquipment(context: ProgramEquipmentContext | null | undefined): string | null {
  if (!context) return null;
  const setup = context.profileName || setupLabels[context.setupType];
  const available = context.availableEquipment.map((equipment) =>
    equipmentLabels[equipment] ?? equipment.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()));
  return available.length ? `${setup} · ${available.join(", ")}` : setup;
}

export function getProgramOverviewSummary(
  program: Pick<Program, "goal" | "daysPerWeek" | "mesocycleWeeks" | "sessionMinutes" | "exerciseVariety" | "equipmentContext">,
): string[] {
  if (!program.exerciseVariety) return [];
  return [
    program.goal ? goalLabels[program.goal] : null,
    `${program.daysPerWeek} ${program.daysPerWeek === 1 ? "session" : "sessions"} / week`,
    program.mesocycleWeeks ? `${program.mesocycleWeeks}-week block` : null,
    program.sessionMinutes ? `${program.sessionMinutes} min / session` : null,
    program.exerciseVariety === "high" ? "High variety" : "Standard variety",
    formatProgramEquipment(program.equipmentContext),
  ].filter((item): item is string => Boolean(item));
}

export function getLegacyProgramOverviewSummary(
  program: Pick<Program, "goal" | "daysPerWeek" | "mesocycleWeeks" | "exerciseVariety" | "routineCount" | "equipmentContext">,
): string[] {
  if (program.exerciseVariety || (!program.goal && !program.mesocycleWeeks && !program.equipmentContext)) return [];
  return [
    program.goal ? goalLabels[program.goal] : null,
    program.mesocycleWeeks ? `${program.mesocycleWeeks}-week block` : null,
    program.mesocycleWeeks
      ? program.routineCount > program.daysPerWeek ? "High variety" : "Standard variety"
      : null,
    program.equipmentContext?.profileName
      ?? program.equipmentContext?.setupType.replaceAll("_", " "),
  ].filter((item): item is string => Boolean(item));
}

export function getProgramRotationSchedule(
  routines: readonly { name: string; dayOfWeek?: string | null }[],
): string[] {
  const phases = new Map<string, { start: number; end: number; sessions: { order: number; label: string }[] }>();
  for (const routine of routines) {
    const match = routine.dayOfWeek?.match(/\bWeeks?\s+(\d+)\s*[–—-]\s*(\d+)\b/i);
    if (!match) continue;
    const start = Number(match[1]);
    const end = Number(match[2]);
    const key = `${start}-${end}`;
    const phase = phases.get(key) ?? { start, end, sessions: [] };
    const dayOrder = routine.dayOfWeek?.match(/Workout Day\s+(\d+)/i);
    const letter = routine.name.trim().match(/([A-Z]+)$/i)?.[1]?.toUpperCase();
    phase.sessions.push({
      order: dayOrder ? Number(dayOrder[1]) : phase.sessions.length + 1,
      label: letter ?? routine.name,
    });
    phases.set(key, phase);
  }
  return [...phases.values()]
    .sort((left, right) => left.start - right.start)
    .map((phase) =>
      `Weeks ${phase.start}–${phase.end}: ${phase.sessions
        .sort((left, right) => left.order - right.order)
        .map((session) => session.label)
        .join("/")}`);
}

export type IncompleteRotationBlock = {
  startWeek: number;
  endWeek: number;
  weekBlock: string;
  expectedSessions: number;
  actualSessions: number;
  missingSessions: number;
};

export function getIncompleteRotationBlocks(
  routines: readonly { name: string; dayOfWeek?: string | null }[],
  program: Pick<Program, "daysPerWeek" | "mesocycleWeeks" | "exerciseVariety">,
): IncompleteRotationBlock[] {
  if (
    program.exerciseVariety !== "high"
    || program.mesocycleWeeks == null
    || !Number.isInteger(program.mesocycleWeeks)
    || program.mesocycleWeeks < 1
    || !Number.isInteger(program.daysPerWeek)
    || program.daysPerWeek < 1
  ) {
    return [];
  }

  const phases = new Map<number, {
    startWeek: number;
    endWeek: number;
    sessions: Set<string>;
  }>();
  for (let startWeek = 1; startWeek <= program.mesocycleWeeks; startWeek += 2) {
    phases.set(startWeek, {
      startWeek,
      endWeek: Math.min(startWeek + 1, program.mesocycleWeeks),
      sessions: new Set(),
    });
  }

  for (const routine of routines) {
    const weekMatch = routine.dayOfWeek?.match(/\bWeeks?\s+(\d+)\s*[–—-]\s*(\d+)\b/i);
    if (!weekMatch) continue;

    const startWeek = Number(weekMatch[1]);
    const endWeek = Number(weekMatch[2]);
    const phase = phases.get(startWeek);
    if (!phase || phase.endWeek !== endWeek) continue;

    const sessionMatch = routine.dayOfWeek?.match(/Workout Day\s+(\d+)/i);
    phase.sessions.add(
      sessionMatch ? `day-${Number(sessionMatch[1])}` : `routine-${routine.name}`,
    );
  }

  return [...phases.values()]
    .filter((phase) => phase.sessions.size < program.daysPerWeek)
    .map((phase) => ({
      startWeek: phase.startWeek,
      endWeek: phase.endWeek,
      weekBlock: `Weeks ${phase.startWeek}–${phase.endWeek}`,
      expectedSessions: program.daysPerWeek,
      actualSessions: phase.sessions.size,
      missingSessions: program.daysPerWeek - phase.sessions.size,
    }));
}

export function formatIncompleteRotationWarning(block: IncompleteRotationBlock): string {
  const missingSession = block.missingSessions === 1 ? "session is" : "sessions are";
  const nextStep = block.actualSessions > 0
    ? "The remaining routines are still available to start."
    : "Add a routine to restore this block.";
  return `Incomplete rotation: ${block.weekBlock} has ${block.actualSessions} of ${block.expectedSessions} sessions; ${block.missingSessions} ${missingSession} missing. ${nextStep}`;
}
