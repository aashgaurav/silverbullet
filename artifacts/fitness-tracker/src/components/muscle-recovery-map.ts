import type { MuscleGroup, MuscleRecovery, MuscleRecoveryState } from "@workspace/api-client-react";

export type ManualFatigueState = Extract<MuscleRecoveryState, "recent" | "partial" | "rested">;

const fatigueRank: Record<MuscleRecoveryState, number> = {
  no_history: 0,
  unknown: 1,
  rested: 2,
  partial: 3,
  recent: 4,
};

export function isManualFatigueOverlap(
  workoutState: MuscleRecoveryState,
  manualState: ManualFatigueState | undefined,
): boolean {
  return !!manualState
    && (manualState === "recent" || manualState === "partial")
    && (workoutState === "recent" || workoutState === "partial");
}

export function mergeFatigueStates(
  workoutState: MuscleRecoveryState,
  manualState: ManualFatigueState | undefined,
): MuscleRecoveryState {
  if (!manualState || fatigueRank[workoutState] >= fatigueRank[manualState]) return workoutState;
  return manualState;
}

export function recoveryGroupForAnatomyRegion(id: string): MuscleGroup | null {
  if (id.startsWith("chest-")) return "chest";
  if (id.startsWith("shoulder-") || id.startsWith("deltoid-rear-")) return "shoulders";
  if (id.startsWith("biceps-")) return "biceps";
  if (id.startsWith("triceps-")) return "triceps";
  if (id.startsWith("forearm-")) return "forearms";
  if (id.startsWith("abs-")) return "abs";
  if (id.startsWith("obliques-") || id.startsWith("serratus-anterior-")) return "obliques";
  if (id.startsWith("lats-")) return "lats";
  if (id.startsWith("traps-")) return "upperBack";
  if (id.startsWith("lower-back-") || id === "spine") return "lowerBack";
  if (id.startsWith("quads-")) return "quads";
  if (id.startsWith("gluteus-")) return "glutes";
  if (id.startsWith("hamstrings-")) return "hamstrings";
  if (id.startsWith("adductors-")) return "adductors";
  if (id.startsWith("calves-") || id.startsWith("tibialis-anterior-")) return "calves";
  return null;
}

export function getManualFatigueOverlapGroups(
  groups: MuscleRecovery[],
  manualFatigue: Record<string, ManualFatigueState>,
): Set<MuscleGroup> {
  const groupsWithOverlap = new Set<MuscleGroup>();
  for (const [regionId, manualState] of Object.entries(manualFatigue)) {
    const group = recoveryGroupForAnatomyRegion(regionId);
    const workoutState = groups.find((item) => item.group === group)?.state;
    if (group && workoutState && isManualFatigueOverlap(workoutState, manualState)) {
      groupsWithOverlap.add(group);
    }
  }
  return groupsWithOverlap;
}

export function getManualRecoveryGroups(
  groups: MuscleRecovery[],
  manualFatigue: Record<string, ManualFatigueState>,
): MuscleRecovery[] {
  const manualByGroup = new Map<MuscleGroup, ManualFatigueState[]>();
  for (const [regionId, state] of Object.entries(manualFatigue)) {
    const group = recoveryGroupForAnatomyRegion(regionId);
    if (!group) continue;
    manualByGroup.set(group, [...(manualByGroup.get(group) ?? []), state]);
  }

  return groups.map((group) => {
    const manualStates = manualByGroup.get(group.group);
    if (!manualStates?.length) return group;
    const mostFatiguedManualState = manualStates.reduce((mostFatigued, state) =>
      fatigueRank[state] > fatigueRank[mostFatigued] ? state : mostFatigued,
    );
    const mergedState = mergeFatigueStates(group.state, mostFatiguedManualState);
    if (mergedState === group.state) return group;
    return { ...group, state: mergedState, lastExposure: null, hoursSinceExposure: null, recoveryHours: null };
  });
}
