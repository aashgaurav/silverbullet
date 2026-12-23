type ProgramRoutineOrderItem = {
  name: string;
  dayOfWeek?: string | null;
};

type ProgramRoutineOrderContext = {
  daysPerWeek: number;
  mesocycleWeeks?: number | null;
  routineCount: number;
};

const WEEKDAY_ORDER = new Map([
  ["monday", 1],
  ["tuesday", 2],
  ["wednesday", 3],
  ["thursday", 4],
  ["friday", 5],
  ["saturday", 6],
  ["sunday", 7],
]);

function getWeekBlockStart(dayOfWeek: string | null | undefined): number | null {
  const match = dayOfWeek?.match(/\bWeeks?\s+(\d+)\s*[–—-]\s*\d+\b/i);
  return match ? Number(match[1]) : null;
}

function getWeekdayOrder(dayOfWeek: string | null | undefined): number | null {
  const match = dayOfWeek?.match(/·\s*(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s*$/i);
  return match ? WEEKDAY_ORDER.get(match[1].toLowerCase()) ?? null : null;
}

function getRoutineLetterOrder(name: string): number | null {
  const match = name.trim().match(/(?:^|\s)([A-Z]+)$/i);
  if (!match) return null;

  return [...match[1].toUpperCase()].reduce(
    (value, character) => value * 26 + character.charCodeAt(0) - 64,
    0,
  );
}

export function orderProgramRoutines<T extends ProgramRoutineOrderItem>(
  routines: readonly T[],
  program: ProgramRoutineOrderContext,
): T[] {
  if (
    program.mesocycleWeeks == null
    || program.routineCount <= program.daysPerWeek
  ) {
    return [...routines];
  }

  return routines
    .map((routine, originalIndex) => ({
      routine,
      originalIndex,
      weekBlockStart: getWeekBlockStart(routine.dayOfWeek) ?? Number.MAX_SAFE_INTEGER,
      weekdayOrder: getWeekdayOrder(routine.dayOfWeek) ?? Number.MAX_SAFE_INTEGER,
      routineLetterOrder: getRoutineLetterOrder(routine.name) ?? Number.MAX_SAFE_INTEGER,
    }))
    .sort((left, right) =>
      left.weekBlockStart - right.weekBlockStart
      || left.weekdayOrder - right.weekdayOrder
      || left.routineLetterOrder - right.routineLetterOrder
      || left.originalIndex - right.originalIndex,
    )
    .map(({ routine }) => routine);
}
