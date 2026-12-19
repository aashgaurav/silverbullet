const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

export function isValidIanaTimezone(tz: string): boolean {
  if (!tz || typeof tz !== "string" || tz.trim().length === 0) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz.trim() }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function formatDateInTimezone(date: Date, timeZone: string): string {
  const safeTz = isValidIanaTimezone(timeZone) ? timeZone : "UTC";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function parseOffsetMinutes(offsetStr: string): number | null {
  const trimmed = offsetStr.trim().toUpperCase();
  if (trimmed === "Z" || trimmed === "UTC" || trimmed === "GMT") return 0;
  const match = trimmed.match(/^([+-])(\d{2}):?(\d{2})$/);
  if (!match) return null;
  const sign = match[1] === "-" ? -1 : 1;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  if (hours > 14 || minutes > 59) return null;
  return sign * (hours * 60 + minutes);
}

export function formatDateAtOffset(instantMs: number, offsetMinutes: number): string {
  const shifted = new Date(instantMs + offsetMinutes * 60_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export interface ParsedSourceTimezone {
  iana: string | null;
  offsetMinutes: number | null;
  label: string | null;
}

export function parseSourceTimezone(raw: string | null | undefined): ParsedSourceTimezone {
  if (!raw || !raw.trim()) {
    return { iana: null, offsetMinutes: null, label: null };
  }
  const cleaned = raw.trim();
  const offsetMatch = cleaned.match(/([+-]\d{2}:?\d{2})/);
  const offsetMinutes = offsetMatch ? parseOffsetMinutes(offsetMatch[1]) : (cleaned.toUpperCase() === "UTC" || cleaned.toUpperCase() === "Z" ? 0 : null);

  // Extract candidate IANA token (e.g. "Asia/Kolkata" from "Asia/Kolkata (+05:30) [device]")
  const ianaCandidate = cleaned.split(/[\s(]/)[0]?.trim() ?? "";
  const iana = isValidIanaTimezone(ianaCandidate) ? ianaCandidate : null;

  return {
    iana,
    offsetMinutes,
    label: iana ?? (offsetMatch ? offsetMatch[1] : null),
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export interface ResolvedTimestamp {
  date: string; // YYYY-MM-DD in resolved timezone
  epochMs: number | null;
  sourceTimezone: string | null;
  resolvedTimezone: string;
}

/**
 * Resolves a source timestamp string into a local calendar date (YYYY-MM-DD)
 * and approximate epoch ms for duration calculations.
 *
 * Precedence:
 * 1. Explicit offset embedded in the timestamp (e.g. +05:30, -04:00, Z) or sourceTimezone column
 * 2. User's profile IANA timezone for timestamps without a zone
 */
export function resolveTimestamp(
  rawTimestamp: string,
  sourceTzRaw: string | null | undefined,
  profileTimezone: string,
): ResolvedTimestamp | null {
  const trimmed = rawTimestamp.trim();
  if (!trimmed) return null;

  const safeProfileTz = isValidIanaTimezone(profileTimezone) ? profileTimezone : "UTC";
  const parsedSourceTz = parseSourceTimezone(sourceTzRaw);

  // 1. ISO-8601 / Fitbod with explicit offset: e.g. 2026-12-03T23:30:00+05:30, 2026-12-03 18:42:00 +0000, 2026-12-03T18:42:00Z
  const isoWithZone = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})$/i,
  );
  if (isoWithZone) {
    const [, yStr, mStr, dStr, hhStr, mmStr, ssStr = "00", zoneStr] = isoWithZone;
    const y = Number(yStr), m = Number(mStr), d = Number(dStr);
    if (!isValidCalendarDate(y, m, d)) return null;
    const offsetMin = parseOffsetMinutes(zoneStr);
    if (offsetMin === null) return null;
    const utcMs = Date.UTC(y, m - 1, d, Number(hhStr), Number(mmStr), Number(ssStr)) - offsetMin * 60_000;

    // Source timezone column (if also present) or embedded offset takes precedence over profile timezone
    if (parsedSourceTz.iana) {
      return {
        date: formatDateInTimezone(new Date(utcMs), parsedSourceTz.iana),
        epochMs: utcMs,
        sourceTimezone: parsedSourceTz.label,
        resolvedTimezone: parsedSourceTz.iana,
      };
    }
    const normalizedZone = zoneStr.toUpperCase() === "Z" ? "UTC" : zoneStr;
    return {
      date: formatDateAtOffset(utcMs, offsetMin),
      epochMs: utcMs,
      sourceTimezone: normalizedZone,
      resolvedTimezone: normalizedZone,
    };
  }

  // 2. Wall-clock YYYY-MM-DD HH:MM(:SS)? (Strong format, or ISO without zone)
  const wallIso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (wallIso) {
    const [, yStr, mStr, dStr, hhStr = "12", mmStr = "00", ssStr = "00"] = wallIso;
    const y = Number(yStr), m = Number(mStr), d = Number(dStr);
    if (!isValidCalendarDate(y, m, d)) return null;
    const localUtcMs = Date.UTC(y, m - 1, d, Number(hhStr), Number(mmStr), Number(ssStr));
    const epochMs = parsedSourceTz.offsetMinutes !== null
      ? localUtcMs - parsedSourceTz.offsetMinutes * 60_000
      : localUtcMs;
    const resolvedTz = parsedSourceTz.iana ?? parsedSourceTz.label ?? safeProfileTz;
    return {
      date: `${yStr}-${mStr}-${dStr}`,
      epochMs,
      sourceTimezone: parsedSourceTz.label,
      resolvedTimezone: resolvedTz,
    };
  }

  // 3. Hevy format: "3 Dec 2026, 18:42" or "03 Dec 2026 18:42"
  const hevyMatch = trimmed.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4}),?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (hevyMatch) {
    const [, dStr, monStr, yStr, hhStr, mmStr, ssStr = "00"] = hevyMatch;
    const month = MONTH_MAP[monStr.toLowerCase()];
    const y = Number(yStr), d = Number(dStr);
    if (!month || !isValidCalendarDate(y, month, d)) return null;
    const epochMs = Date.UTC(y, month - 1, d, Number(hhStr), Number(mmStr), Number(ssStr));
    const resolvedTz = parsedSourceTz.iana ?? parsedSourceTz.label ?? safeProfileTz;
    return {
      date: `${yStr}-${pad2(month)}-${pad2(d)}`,
      epochMs,
      sourceTimezone: parsedSourceTz.label,
      resolvedTimezone: resolvedTz,
    };
  }

  // 4. Fallback: try native Date.parse for other valid date strings (e.g. "Dec 3, 2026 6:42 PM")
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    const targetTz = parsedSourceTz.iana ?? safeProfileTz;
    return {
      date: formatDateInTimezone(new Date(parsed), targetTz),
      epochMs: parsed,
      sourceTimezone: parsedSourceTz.label,
      resolvedTimezone: targetTz,
    };
  }

  return null;
}

export function isValidIsoDate(dateStr: string): boolean {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  return isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

export function daysBetweenIsoDates(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.round((endMs - startMs) / 86_400_000);
}
