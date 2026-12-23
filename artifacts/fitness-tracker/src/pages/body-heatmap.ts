export type HeatmapModel = "male" | "female";
export type HeatmapState = "increase" | "decrease" | "unchanged" | "unmeasured";

export type BodyHeatmapChange = {
  state: HeatmapState;
  relativePercent: number | null;
  intensity: number;
  color: string;
  label: string;
};

export type BodyComparisonEntry = {
  id: number;
  date: string;
  programId?: number | null;
};

const NEUTRAL_COLOR = "#d9e0e2";
const UNMEASURED_COLOR = "#edf0f1";
const INCREASE_LIGHT = [211, 242, 224] as const;
const INCREASE_DARK = [4, 112, 78] as const;
const DECREASE_LIGHT = [255, 218, 211] as const;
const DECREASE_DARK = [177, 54, 50] as const;

export const HEATMAP_NEAR_ZERO_PERCENT = 0.25;
export const HEATMAP_MAX_INTENSITY_PERCENT = 5;

export function selectHeatmapModel(biologicalSex?: string | null): HeatmapModel {
  return biologicalSex === "female" ? "female" : "male";
}

function interpolateColor(from: readonly number[], to: readonly number[], amount: number): string {
  const channels = from.map((start, index) => Math.round(start + (to[index] - start) * amount));
  return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
}

export function getBodyHeatmapChange(start: unknown, end: unknown): BodyHeatmapChange {
  const startValue = typeof start === "string" && start.trim() !== "" ? Number(start) : start;
  const endValue = typeof end === "string" && end.trim() !== "" ? Number(end) : end;
  if (
    startValue == null ||
    endValue == null ||
    !Number.isFinite(Number(startValue)) ||
    !Number.isFinite(Number(endValue)) ||
    Number(startValue) <= 0 ||
    Number(endValue) <= 0
  ) {
    return {
      state: "unmeasured",
      relativePercent: null,
      intensity: 0,
      color: UNMEASURED_COLOR,
      label: "Not measured in both entries",
    };
  }

  const relativePercent = ((Number(endValue) - Number(startValue)) / Number(startValue)) * 100;
  if (Math.abs(relativePercent) < HEATMAP_NEAR_ZERO_PERCENT) {
    return {
      state: "unchanged",
      relativePercent,
      intensity: 0,
      color: NEUTRAL_COLOR,
      label: "No meaningful change",
    };
  }

  const intensity = Math.min(
    1,
    (Math.abs(relativePercent) - HEATMAP_NEAR_ZERO_PERCENT) /
      (HEATMAP_MAX_INTENSITY_PERCENT - HEATMAP_NEAR_ZERO_PERCENT),
  );
  const state = relativePercent > 0 ? "increase" : "decrease";
  return {
    state,
    relativePercent,
    intensity,
    color: state === "increase"
      ? interpolateColor(INCREASE_LIGHT, INCREASE_DARK, intensity)
      : interpolateColor(DECREASE_LIGHT, DECREASE_DARK, intensity),
    label: `${relativePercent > 0 ? "Increased" : "Decreased"} ${Math.abs(relativePercent).toFixed(1)}% from baseline`,
  };
}

export function getHeatmapComparisonEndpoints<T extends BodyComparisonEntry>(
  metrics: readonly T[],
  programId: string,
): { earlier: T | undefined; latest: T | undefined } {
  const scoped = (programId === "all"
    ? [...metrics]
    : metrics.filter((metric) => metric.programId != null && String(metric.programId) === programId))
    .sort((left, right) => left.date.localeCompare(right.date) || left.id - right.id);
  return { earlier: scoped[0], latest: scoped.at(-1) };
}
