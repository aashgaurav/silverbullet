import {
  matchesExerciseSearch,
  matchesGymEquipment,
  formatExercisePickerName,
  correctTimedHoldDuration,
  formatTimedHoldDuration,
  getTimedHoldCountdownCue,
  getTimedHoldElapsedSeconds,
  getTimedHoldStopCue,
  useListExercises,
  useCreateWorkout,
  useListRoutines,
  useListGymProfiles,
  useGetProfile,
} from "@workspace/api-client-react";
import { calculatePlateLoad, fromMetricDistance, fromMetricWeight, getDistanceUnit, getWeightUnit, toMetricDistance, toMetricWeight, type WeightUnit } from "@workspace/body-composition";
import type { GymProfile, Workout } from "@workspace/api-client-react";
import type { WorkoutSetup, WorkoutSetupSegment, WorkoutSetInput } from "@workspace/api-client-react";
import { assembleWorkoutSetupSegments } from "@workspace/api-zod";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { router, Stack, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  AccessibilityInfo,
  findNodeHandle,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Platform,
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";

import { useColors } from "@/hooks/useColors";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { CustomExerciseModal, type ExerciseModality } from "@/components/CustomExerciseModal";

type WorkoutSet = {
  weight: string;
  reps: string;
  duration: string;
  distance: string;
  done: boolean;
};
type ExerciseBlock = {
  exerciseId: number;
  exerciseName: string;
  modality: ExerciseModality;
  equipment?: string | null;
  primaryEquipment?: string | null;
  sets: WorkoutSet[];
};
function getIntervalPosition(blocks: ExerciseBlock[], position: number) {
  let remaining = position - 1;
  for (let blockIdx = 0; blockIdx < blocks.length; blockIdx += 1) {
    if (remaining < blocks[blockIdx].sets.length) return { blockIdx, setIdx: remaining };
    remaining -= blocks[blockIdx].sets.length;
  }
  return null;
}

type LadderDirection = "ascending" | "descending" | "both";
function buildLadderRungs(direction: LadderDirection, startRaw: string | number, stepRaw: string | number, stopRaw: string | number): number[] {
  const start = Math.max(1, Math.min(100, Math.floor(Number(startRaw) || 1)));
  const step = Math.max(1, Math.min(100, Math.floor(Number(stepRaw) || 1)));
  const stop = Math.max(1, Math.min(100, Math.floor(Number(stopRaw) || start)));
  if (direction === "descending") {
    const top = Math.max(start, stop);
    const bottom = Math.min(start, stop);
    const rungs: number[] = [];
    for (let reps = top; reps > bottom && rungs.length < 99; reps -= step) {
      rungs.push(reps);
    }
    rungs.push(bottom);
    return rungs;
  }
  const low = Math.min(start, stop);
  const high = Math.max(start, stop);
  const ascending: number[] = [];
  for (let reps = low; reps < high && ascending.length < 99; reps += step) {
    ascending.push(reps);
  }
  ascending.push(high);
  if (direction === "ascending") return ascending;
  return [...ascending, ...ascending.slice(0, -1).reverse()].slice(0, 100);
}

const isWeightedModality = (modality: ExerciseModality) =>
  modality === "strength" || modality === "power" || modality === "hypertrophy";

function isBarbellEquipment(...values: Array<string | null | undefined>) {
  return values.some((value) => value?.trim().toLowerCase() === "barbell");
}

function BarbellPlateSetup({
  group,
  gymProfile,
  colors,
  weightUnit,
}: {
  group: ExerciseBlock;
  gymProfile?: GymProfile;
  colors: ReturnType<typeof useColors>;
  weightUnit: WeightUnit;
}) {
  const [open, setOpen] = useState(false);
  const savedBarWeight = gymProfile?.equipmentItems.find((item) => item.equipmentType === "barbell" && item.weightKg != null)?.weightKg;
  const [barWeight, setBarWeight] = useState(String(fromMetricWeight(savedBarWeight ?? 20, weightUnit)));
  useEffect(() => {
    setBarWeight(String(fromMetricWeight(savedBarWeight ?? 20, weightUnit)));
  }, [gymProfile?.id, savedBarWeight, weightUnit]);

  const inventory = gymProfile?.equipmentItems
    .filter((item) => item.equipmentType === "plate")
    .map((item) => ({ quantity: item.quantity, weightKg: item.weightKg })) ?? [];
  const targets = group.sets.flatMap((set, index) => set.weight.trim() ? [{
    setNumber: index + 1,
    targetWeight: Number(set.weight),
    result: calculatePlateLoad(toMetricWeight(Number(barWeight), weightUnit), toMetricWeight(Number(set.weight), weightUnit), inventory),
  }] : []);

  return (
    <View style={{ marginTop: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 }}>
      <Pressable
        testID={`button-plate-setup-${group.exerciseId}`}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        style={{ minHeight: 38, flexDirection: "row", alignItems: "center", gap: 7 }}
      >
        <Feather name="pie-chart" size={15} color={colors.primary} />
        <Text style={{ color: colors.primary, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
          {open ? "Hide plate setup" : "Plate setup"}
        </Text>
      </Pressable>
      {open && (
        <View
          testID={`plate-setup-${group.exerciseId}`}
          style={{ marginTop: 4, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, backgroundColor: colors.muted }}
        >
          <Text style={{ color: colors.foreground, fontFamily: "Inter_700Bold", fontSize: 12 }}>Plates per set</Text>
          <Text style={{ color: colors.mutedForeground, fontFamily: "Inter_400Regular", fontSize: 11, marginTop: 3 }}>
            Uses the set loads above and the selected gym’s inventory.
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 }}>
            <Text style={{ color: colors.foreground, fontFamily: "Inter_500Medium", fontSize: 12 }}>Bar · {weightUnit}</Text>
            <TextInput
              testID={`input-plate-bar-weight-${group.exerciseId}`}
              accessibilityLabel={`${group.exerciseName} bar weight in ${weightUnit}`}
              value={barWeight}
              onChangeText={setBarWeight}
              keyboardType="decimal-pad"
              style={{ minWidth: 76, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: colors.card, color: colors.foreground, textAlign: "center", fontFamily: "Inter_500Medium" }}
            />
          </View>
          {!gymProfile ? (
            <Text accessibilityRole="alert" style={{ color: colors.mutedForeground, fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 10 }}>
              Choose a gym above to use its saved Weight Plate inventory.
            </Text>
          ) : inventory.length === 0 || inventory.every((item) => item.weightKg == null) ? (
            <Text accessibilityRole="alert" style={{ color: colors.mutedForeground, fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 10 }}>
              Add Weight Plate items with a weight to this gym profile to calculate a setup.
            </Text>
          ) : targets.length === 0 ? (
            <Text style={{ color: colors.mutedForeground, fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 10 }}>
              Enter a set load above to see its plate setup.
            </Text>
          ) : (
            <View accessibilityLiveRegion="polite" style={{ gap: 6, marginTop: 10 }}>
              {targets.map(({ setNumber, targetWeight, result }) => (
                <View key={setNumber} testID={`plate-setup-result-${group.exerciseId}-${setNumber}`} style={{ borderRadius: 8, padding: 8, backgroundColor: colors.card }}>
                  <Text style={{ color: colors.foreground, fontFamily: "Inter_600SemiBold", fontSize: 12 }}>
                    Set {setNumber} · {targetWeight.toLocaleString(undefined, { maximumFractionDigits: 2 })} {weightUnit}
                  </Text>
                  <Text style={{ color: result.status === "invalid" ? colors.destructive : colors.mutedForeground, fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 }}>
                    {result.status === "invalid" ? result.reason === "target-below-bar" ? "Target is lighter than the bar." : "Enter valid bar and set weights."
                      : result.status === "unreachable" ? "No exact balanced setup with this gym’s saved plates."
                        : result.plates.length ? `${result.plates.map((plate) => `${plate.countPerSide} × ${fromMetricWeight(plate.weightKg, weightUnit).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${weightUnit}`).join(" + ")} per side.`
                          : "Bar only; no plates needed."}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

function useTimer() {
  const [seconds, setSeconds] = useState(0);
  const ref = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    ref.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      if (ref.current) clearInterval(ref.current);
    };
  }, []);
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return { display: `${mm}:${ss}`, seconds };
}

function SetRow({
  setIndex,
  setCount,
  set,
  modality,
  weightUnit,
  distanceUnit,
  onUpdate,
  onRemove,
  onToggleDone,
  onStartTimedSet,
  onDoneButtonRef,
  onMoveTo,
  repsOnly = false,
  timedHold = false,
  locked = false,
  colors,
}: {
  setIndex: number;
  setCount: number;
  set: WorkoutSet;
  modality: ExerciseModality;
  weightUnit: WeightUnit;
  distanceUnit: "km" | "mi";
  onUpdate: (f: "weight" | "reps" | "duration" | "distance", v: string) => void;
  onRemove: () => void;
  onToggleDone: () => void;
  onStartTimedSet: () => void;
  onDoneButtonRef: (node: any) => void;
  onMoveTo: (targetIndex: number) => void;
  repsOnly?: boolean;
  timedHold?: boolean;
  locked?: boolean;
  colors: ReturnType<typeof useColors>;
}) {
  const measuredRowHeight = useRef(56);
  const moveTo = (targetIndex: number) => {
    if (targetIndex < 0 || targetIndex >= setCount || targetIndex === setIndex) return;
    onMoveTo(targetIndex);
    AccessibilityInfo.announceForAccessibility(`Set ${setIndex + 1} moved to position ${targetIndex + 1} of ${setCount}.`);
  };
  const reorderPanResponder = useMemo(
    () => PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderRelease: (_, gesture) => {
        const rowSteps = Math.round(gesture.dy / measuredRowHeight.current);
        if (rowSteps !== 0) moveTo(setIndex + rowSteps);
      },
    }),
    [onMoveTo, setCount, setIndex],
  );

  return (
    <View
      style={styles.setRow}
      onLayout={(event) => {
        const nextHeight = event.nativeEvent.layout.height;
        if (nextHeight > 0) measuredRowHeight.current = nextHeight;
      }}
    >
      <Text style={[styles.setNum, { color: colors.mutedForeground }]}>
        {setIndex + 1}
      </Text>
      {repsOnly ? (
        <TextInput
          style={[styles.setInput, { backgroundColor: colors.muted, color: colors.foreground }]}
          placeholder="reps"
          placeholderTextColor={colors.mutedForeground}
          value={set.reps}
          onChangeText={(value) => onUpdate("reps", value)}
          keyboardType="numeric"
          editable={!locked}
          accessibilityLabel={`Interval ${setIndex + 1} reps`}
        />
      ) : timedHold ? (
        <>
          <TextInput
            style={[styles.setInput, { backgroundColor: colors.muted, color: colors.foreground }]}
            placeholder={weightUnit}
            placeholderTextColor={colors.mutedForeground}
            value={set.weight}
            onChangeText={(value) => onUpdate("weight", value)}
            keyboardType="decimal-pad"
            accessibilityLabel={`Added weight in ${weightUnit}`}
            editable={!locked}
          />
          <TextInput
            style={[styles.setInput, { backgroundColor: colors.muted, color: colors.foreground }]}
            placeholder="sec"
            placeholderTextColor={colors.mutedForeground}
            value={set.duration}
            onChangeText={(value) => onUpdate("duration", value)}
            keyboardType="numeric"
            accessibilityLabel="Hold duration in seconds"
            editable={!locked}
            testID={`input-timed-duration-${setIndex + 1}`}
          />
        </>
      ) : isWeightedModality(modality) ? (
        <>
          <TextInput
            style={[
              styles.setInput,
              { backgroundColor: colors.muted, color: colors.foreground },
            ]}
            placeholder={weightUnit}
            placeholderTextColor={colors.mutedForeground}
            value={set.weight}
            onChangeText={(v) => onUpdate("weight", v)}
            keyboardType="numeric"
            editable={!locked}
          />
          <TextInput
            style={[
              styles.setInput,
              { backgroundColor: colors.muted, color: colors.foreground },
            ]}
            placeholder="reps"
            placeholderTextColor={colors.mutedForeground}
            value={set.reps}
            onChangeText={(v) => onUpdate("reps", v)}
            keyboardType="numeric"
            editable={!locked}
          />
        </>
      ) : (
        <>
          <TextInput
            style={[
              styles.setInput,
              { backgroundColor: colors.muted, color: colors.foreground },
            ]}
            placeholder="min"
            placeholderTextColor={colors.mutedForeground}
            value={set.duration}
            onChangeText={(v) => onUpdate("duration", v)}
            keyboardType="decimal-pad"
            accessibilityLabel="Duration in minutes"
            editable={!locked}
          />
          {modality === "cardio" && (
            <TextInput
              style={[
                styles.setInput,
                { backgroundColor: colors.muted, color: colors.foreground },
              ]}
              placeholder={distanceUnit}
              placeholderTextColor={colors.mutedForeground}
              value={set.distance}
              onChangeText={(v) => onUpdate("distance", v)}
              keyboardType="decimal-pad"
              accessibilityLabel={`Distance in ${distanceUnit}`}
              editable={!locked}
            />
          )}
        </>
      )}
      <Pressable
        ref={onDoneButtonRef}
        testID={`complete-set-${setIndex + 1}`}
        style={[
          styles.doneBtn,
          { backgroundColor: set.done ? colors.primary : colors.muted },
        ]}
        onPress={timedHold && !set.done ? onStartTimedSet : onToggleDone}
        accessibilityLabel={timedHold && !set.done ? `Start timed set ${setIndex + 1}` : `Complete set ${setIndex + 1}`}
      >
        <Feather
          name={timedHold && !set.done ? "play" : "check"}
          size={14}
          color={set.done ? "#fff" : colors.mutedForeground}
        />
      </Pressable>
      <View style={styles.setActions}>
        <View
          {...reorderPanResponder.panHandlers}
          style={styles.dragHandle}
          testID={`drag-handle-${setIndex + 1}`}
          accessibilityRole="button"
          accessibilityLabel={`Reorder set ${setIndex + 1}, position ${setIndex + 1} of ${setCount}`}
          accessibilityHint="Drag up or down to change this set’s position."
          accessibilityActions={[
            { name: "increment", label: "Move set up" },
            { name: "decrement", label: "Move set down" },
          ]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === "increment") moveTo(setIndex - 1);
            if (event.nativeEvent.actionName === "decrement") moveTo(setIndex + 1);
          }}
        >
          <MaterialCommunityIcons name="drag" size={18} color={colors.mutedForeground} />
        </View>
        <View style={[styles.removeAction, { borderLeftColor: colors.border }]}>
        <Pressable style={styles.setActionButton} hitSlop={8} testID={`remove-set-${setIndex + 1}`} onPress={onRemove} disabled={locked} accessibilityLabel={`Remove set ${setIndex + 1}`}>
          <Feather name="trash-2" size={14} color={colors.mutedForeground} />
        </Pressable>
        </View>
      </View>
    </View>
  );
}

export default function WorkoutNewScreen() {
  const colors = useColors();
  const queryClient = useQueryClient();
  const { routineId, programName } = useLocalSearchParams<{ routineId?: string; programName?: string }>();
  const { seconds, display: timerDisplay } = useTimer();
  const bellPlayer = useAudioPlayer(require("../assets/sounds/boxing-bell.wav"));
  const countdownDingOne = useAudioPlayer(require("../assets/sounds/rest-ding-1.wav"));
  const countdownDingTwo = useAudioPlayer(require("../assets/sounds/rest-ding-2.wav"));
  const countdownDingThree = useAudioPlayer(require("../assets/sounds/rest-ding-3.wav"));

  const { data: profile } = useGetProfile();
  const { data: allExercises } = useListExercises({});
  const { data: routines } = useListRoutines();
  const { data: gymProfiles } = useListGymProfiles();
  const createWorkout = useCreateWorkout();
  const [completedWorkout, setCompletedWorkout] = useState<Workout | null>(null);
  const selectedRoutine = (routines as any[] | undefined)?.find((routine) => String(routine.id) === routineId);

  const defaultSets = (profile as any)?.defaultSets ?? 3;
  const defaultReps = (profile as any)?.defaultReps ?? 10;
  const defaultRestSeconds = (profile as any)?.defaultRestSeconds ?? 90;
  const weightUnit = getWeightUnit(profile);
  const distanceUnit = getDistanceUnit(profile);

  const [blocks, setBlocks] = useState<ExerciseBlock[]>([]);
  const [archivedSegments, setArchivedSegments] = useState<Array<WorkoutSetupSegment & { sets: WorkoutSetInput[]; blocks: ExerciseBlock[] }>>([]);
  const [activeSegmentId, setActiveSegmentId] = useState("segment-1");
  const nextSegmentId = useRef(2);
  const [setupType, setSetupType] = useState<WorkoutSetup["type"]>("strength");
  const [amrapMode, setAmrapMode] = useState<"reps" | "rounds">("reps");
  const [intervalMinutes, setIntervalMinutes] = useState("1");
  const [amrapExercisesConfirmed, setAmrapExercisesConfirmed] = useState(false);
  const [amrapRoundActive, setAmrapRoundActive] = useState(false);
  const [amrapRoundRemaining, setAmrapRoundRemaining] = useState(0);
  const [amrapRoundExpired, setAmrapRoundExpired] = useState(false);
  const [ladderDirection, setLadderDirection] = useState<LadderDirection>("ascending");
  const [ladderStartReps, setLadderStartReps] = useState("2");
  const [ladderIncrement, setLadderIncrement] = useState("2");
  const [ladderStopAt, setLadderStopAt] = useState("10");
  const [timeCapMinutes, setTimeCapMinutes] = useState("");
  const [restBetweenRounds, setRestBetweenRounds] = useState(false);
  const [setupResults, setSetupResults] = useState<NonNullable<WorkoutSetup["results"]>>([]);
  const [activeInterval, setActiveInterval] = useState<number | null>(null);
  const [intervalRemaining, setIntervalRemaining] = useState(0);
  const intervalDeadline = useRef<number | null>(null);
  const amrapRoundDeadline = useRef<number | null>(null);
  const [forTimeCountdown, setForTimeCountdown] = useState<number | null>(null);
  const [forTimeElapsed, setForTimeElapsed] = useState(0);
  const [forTimeRunning, setForTimeRunning] = useState(false);
  const forTimeCountdownDeadline = useRef<number | null>(null);
  const forTimeStart = useRef<number | null>(null);
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [customExerciseOpen, setCustomExerciseOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gymProfileId, setGymProfileId] = useState<number | null>(null);
  const selectedGymProfile = (gymProfiles ?? []).find((gym) => gym.id === gymProfileId);
  const [restOpen, setRestOpen] = useState(false);
  const [restRemaining, setRestRemaining] = useState(0);
  const restDeadline = useRef<number | null>(null);
  const [holdTimerOpen, setHoldTimerOpen] = useState(false);
  const [holdTimerPhase, setHoldTimerPhase] = useState<"countdown" | "running" | "stopped">("countdown");
  const [holdCountdown, setHoldCountdown] = useState(3);
  const [holdElapsed, setHoldElapsed] = useState(0);
  const [holdDurationInput, setHoldDurationInput] = useState("");
  const [activeHoldSet, setActiveHoldSet] = useState<{ blockIdx: number; setIdx: number } | null>(null);
  const holdCountdownDeadline = useRef<number | null>(null);
  const holdStartedAt = useRef<number | null>(null);
  const holdCountdownDingsPlayed = useRef(new Set<number>());
  const countdownDingsPlayed = useRef(new Set<number>());
  const intervalDingsPlayed = useRef(new Set<number>());
  const amrapRoundDingsPlayed = useRef(new Set<number>());
  const forTimeCountdownDingsPlayed = useRef(new Set<number>());
  const forTimeCapDingsPlayed = useRef(new Set<number>());
  const doneButtonRefs = useRef(new Map<string, any>());
  const addExerciseRef = useRef<any>(null);
  const nextFocusTarget = useRef<{ blockIdx: number; setIdx: number } | null>(null);
  const shouldAdvanceFocus = useRef(false);
  const routineLoaded = useRef(false);
  const gymDefaultInitialized = useRef(false);

  useEffect(() => {
    if (!gymProfiles || gymDefaultInitialized.current) return;
    const defaultGym = gymProfiles.find((gym) => gym.isDefault);
    setGymProfileId(defaultGym?.id ?? null);
    gymDefaultInitialized.current = true;
  }, [gymProfiles]);

  useEffect(() => {
    if (routineId && routines && allExercises && profile && !routineLoaded.current) {
      const routine = (routines as any[]).find(
        (r: any) => String(r.id) === routineId
      );
      if (!routine?.exercises) return;
      const preloaded: ExerciseBlock[] = routine.exercises.map((re: any) => {
        const ex = (allExercises as any[]).find(
          (e: any) => e.id === re.exerciseId
        );
        const modality: ExerciseModality = ex?.modality ?? "strength";
        const sets = isWeightedModality(modality) || modality === "timed" ? (re.sets ?? defaultSets) : Math.max(1, re.sets ?? 1);
        const reps = re.reps ?? defaultReps;
        const distance = re.distanceKm == null
          ? ""
          : String(fromMetricDistance(re.distanceKm, distanceUnit));
        return {
          exerciseId: re.exerciseId,
          exerciseName: ex?.name ?? `Exercise ${re.exerciseId}`,
          modality,
          equipment: ex?.equipment,
          primaryEquipment: ex?.primaryEquipment,
          sets: Array.from({ length: sets }, () => ({
            weight: re.weight == null ? "" : String(fromMetricWeight(re.weight, weightUnit)),
            reps: String(reps),
            duration: re.durationSeconds == null ? "" : String(modality === "timed" ? re.durationSeconds : re.durationSeconds / 60),
            distance,
            done: false,
          })),
        };
      });
      setBlocks(preloaded);
      routineLoaded.current = true;
    }
  }, [routineId, routines, allExercises, profile, defaultSets, defaultReps, distanceUnit, weightUnit]);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
  }, []);

  const playWorkoutHorn = () => {
    void bellPlayer.seekTo(0).then(() => bellPlayer.play()).catch(() => undefined);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const playTimerCountdown = (remaining: number, played: Set<number>) => {
    if (![5, 3, 1].includes(remaining) || played.has(remaining)) return;
    played.add(remaining);
    const player = remaining === 5 ? countdownDingOne : remaining === 3 ? countdownDingTwo : countdownDingThree;
    void player.seekTo(0).then(() => player.play()).catch(() => undefined);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  useEffect(() => {
    if (!restOpen || restDeadline.current === null) return;
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((restDeadline.current! - Date.now()) / 1000));
      setRestRemaining(remaining);
      if ([5, 3, 1].includes(remaining) && !countdownDingsPlayed.current.has(remaining)) {
        countdownDingsPlayed.current.add(remaining);
        const player = remaining === 5 ? countdownDingOne : remaining === 3 ? countdownDingTwo : countdownDingThree;
        void player.seekTo(0).then(() => player.play()).catch(() => undefined);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      if (remaining === 0 && restDeadline.current !== null) {
        restDeadline.current = null;
        void bellPlayer.seekTo(0).then(() => bellPlayer.play()).catch(() => undefined);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        shouldAdvanceFocus.current = true;
        setRestOpen(false);
      }
    }, 200);
    return () => clearInterval(interval);
  }, [restOpen, bellPlayer, countdownDingOne, countdownDingTwo, countdownDingThree]);

  useEffect(() => {
    if (!holdTimerOpen || holdTimerPhase !== "countdown" || holdCountdownDeadline.current === null) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((holdCountdownDeadline.current! - Date.now()) / 1000));
      setHoldCountdown(remaining);
      const cue = getTimedHoldCountdownCue(remaining);
      if (cue?.startsWith("countdown-") && !holdCountdownDingsPlayed.current.has(remaining)) {
        holdCountdownDingsPlayed.current.add(remaining);
        const player = cue === "countdown-3" ? countdownDingOne : cue === "countdown-2" ? countdownDingTwo : countdownDingThree;
        void player.seekTo(0).then(() => player.play()).catch(() => undefined);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      if (remaining !== 0) return;
      holdCountdownDeadline.current = null;
      holdStartedAt.current = Date.now();
      setHoldElapsed(0);
      setHoldTimerPhase("running");
      if (cue === "start-bell") playWorkoutHorn();
    }, 80);
    return () => clearInterval(timer);
  }, [holdTimerOpen, holdTimerPhase, bellPlayer, countdownDingOne, countdownDingTwo, countdownDingThree]);

  useEffect(() => {
    if (!holdTimerOpen || holdTimerPhase !== "running" || holdStartedAt.current === null) return;
    const timer = setInterval(() => setHoldElapsed(getTimedHoldElapsedSeconds(holdStartedAt.current!, Date.now())), 80);
    return () => clearInterval(timer);
  }, [holdTimerOpen, holdTimerPhase]);

  useEffect(() => {
    if (activeInterval === null || intervalDeadline.current === null) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((intervalDeadline.current! - Date.now()) / 1000));
      setIntervalRemaining(remaining);
      playTimerCountdown(remaining, intervalDingsPlayed.current);
      if (remaining !== 0) return;
      const kind = setupType === "emom" ? "interval" : "round";
      const target = getIntervalPosition(blocks, activeInterval);
      if (!target) {
        intervalDeadline.current = null;
        setActiveInterval(null);
        return;
      }
      const block = blocks[target.blockIdx];
      const localIndex = target.setIdx + 1;
      setBlocks((current) => current.map((item, index) => index === target.blockIdx
        ? { ...item, sets: item.sets.map((set, setIndex) => setIndex === target.setIdx ? { ...set, done: true } : set) }
        : item));
      setSetupResults((current) => [
        ...current.filter((result) => !(result.kind === kind && result.exerciseId === block.exerciseId && result.index === localIndex)),
        { kind, index: localIndex, exerciseId: block.exerciseId, reps: parseInt(block.sets[target.setIdx]?.reps ?? "0", 10) || 0, completed: true },
      ]);
      playWorkoutHorn();
      const totalIntervals = blocks.reduce((sum, item) => sum + item.sets.length, 0);
      if (activeInterval >= totalIntervals) {
        intervalDeadline.current = null;
        setActiveInterval(null);
      } else {
        const next = activeInterval + 1;
        const seconds = setupType === "emom" ? 60 : Math.max(1, Number(intervalMinutes) || 1) * 60;
        intervalDeadline.current = Date.now() + seconds * 1000;
        intervalDingsPlayed.current = new Set();
        setActiveInterval(next);
        setIntervalRemaining(seconds);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }, 200);
    return () => clearInterval(timer);
  }, [activeInterval, setupType, intervalMinutes, blocks]);

  useEffect(() => {
    if (activeInterval === null || (setupType !== "emom" && !(setupType === "amrap" && amrapMode === "reps"))) return;
    const intervalCount = setupType === "emom"
      ? blocks.reduce((sum, block) => sum + block.sets.length, 0)
      : blocks[0]?.sets.length ?? 0;
    if (intervalCount === 0 || activeInterval > intervalCount) {
      intervalDeadline.current = null;
      setActiveInterval(null);
      setIntervalRemaining(0);
    }
  }, [activeInterval, setupType, amrapMode, blocks]);

  useEffect(() => {
    if (!amrapRoundActive || amrapRoundDeadline.current === null) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((amrapRoundDeadline.current! - Date.now()) / 1000));
      setAmrapRoundRemaining(remaining);
      playTimerCountdown(remaining, amrapRoundDingsPlayed.current);
      if (remaining > 0) return;
      amrapRoundDeadline.current = null;
      setAmrapRoundActive(false);
      setAmrapRoundExpired(true);
      playWorkoutHorn();
      setSetupResults((current) => {
        const index = new Set(current.filter((item) => item.kind === "round").map((item) => item.index)).size + 1;
        return [...current, ...blocks.map((block) => ({ kind: "round" as const, index, exerciseId: block.exerciseId, completed: false }))];
      });
      setBlocks((current) => current.map((block) => ({ ...block, sets: block.sets.map((set) => ({ ...set, done: false })) })));
      if (restBetweenRounds) startRestTimer();
    }, 200);
    return () => clearInterval(timer);
  }, [amrapRoundActive, blocks, restBetweenRounds]);

  useEffect(() => {
    if (forTimeCountdown === null || forTimeCountdownDeadline.current === null) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((forTimeCountdownDeadline.current! - Date.now()) / 1000));
      setForTimeCountdown(remaining);
      if ([3, 2, 1].includes(remaining) && !forTimeCountdownDingsPlayed.current.has(remaining)) {
        forTimeCountdownDingsPlayed.current.add(remaining);
        const player = remaining === 3 ? countdownDingOne : remaining === 2 ? countdownDingTwo : countdownDingThree;
        void player.seekTo(0).then(() => player.play()).catch(() => undefined);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      if (remaining > 0) return;
      forTimeCountdownDeadline.current = null;
      setForTimeCountdown(null);
      forTimeCapDingsPlayed.current = new Set();
      forTimeStart.current = Date.now();
      setForTimeRunning(true);
      void bellPlayer.seekTo(0).then(() => bellPlayer.play()).catch(() => undefined);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }, 100);
    return () => clearInterval(timer);
  }, [forTimeCountdown, bellPlayer, countdownDingOne, countdownDingTwo, countdownDingThree]);

  useEffect(() => {
    if (!forTimeRunning || forTimeStart.current === null) return;
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - forTimeStart.current!) / 1000);
      setForTimeElapsed(elapsed);
      const cap = timeCapMinutes ? Number(timeCapMinutes) * 60 : null;
      if (cap) {
        const remainingToCap = Math.max(0, cap - elapsed);
        playTimerCountdown(remainingToCap, forTimeCapDingsPlayed.current);
      }
      if (cap && elapsed >= cap) {
        forTimeStart.current = null;
        setForTimeRunning(false);
        playWorkoutHorn();
        setSetupResults((current) => {
          const index = current.filter((result) => result.kind === "attempt" && result.exerciseId == null).length + 1;
          return [
            ...current,
            { kind: "attempt", index, elapsedSeconds: cap, completed: true },
            ...blocks.map((block) => ({ kind: "attempt" as const, index, exerciseId: block.exerciseId, reps: parseInt(block.sets[0]?.reps ?? "0", 10) || 0, completed: true })),
          ];
        });
        if (blocks.length > 0) startRestTimer();
      }
    }, 200);
    return () => clearInterval(timer);
  }, [forTimeRunning, timeCapMinutes, blocks]);

  useEffect(() => {
    if (restOpen || !shouldAdvanceFocus.current) return;
    shouldAdvanceFocus.current = false;
    requestAnimationFrame(() => {
      const target = nextFocusTarget.current;
      const node = target
        ? doneButtonRefs.current.get(`${target.blockIdx}:${target.setIdx}`)
        : addExerciseRef.current;
      if (Platform.OS === "web" && typeof node?.focus === "function") {
        node.focus();
      } else if (node) {
        const tag = findNodeHandle(node);
        if (tag != null) AccessibilityInfo.setAccessibilityFocus(tag);
      }
    });
  }, [restOpen]);

  const startRestTimer = () => {
    countdownDingsPlayed.current = new Set();
    setRestRemaining(defaultRestSeconds);
    restDeadline.current = Date.now() + defaultRestSeconds * 1000;
    setRestOpen(true);
  };

  const startTimedHold = (blockIdx: number, setIdx: number) => {
    setActiveHoldSet({ blockIdx, setIdx });
    setHoldTimerPhase("countdown");
    setHoldCountdown(3);
    setHoldElapsed(0);
    setHoldDurationInput("");
    holdCountdownDingsPlayed.current = new Set();
    holdStartedAt.current = null;
    holdCountdownDeadline.current = Date.now() + 3000;
    setHoldTimerOpen(true);
  };

  const stopTimedHold = () => {
    if (holdTimerPhase !== "running" || holdStartedAt.current === null) return;
    const seconds = getTimedHoldElapsedSeconds(holdStartedAt.current, Date.now());
    holdStartedAt.current = null;
    setHoldElapsed(seconds);
    setHoldDurationInput(String(seconds));
    setHoldTimerPhase("stopped");
    if (getTimedHoldStopCue() === "stop-bell") playWorkoutHorn();
  };

  const confirmTimedHold = () => {
    if (!activeHoldSet) return;
    const durationSeconds = correctTimedHoldDuration(holdDurationInput);
    setBlocks((current) => current.map((block, blockIdx) => blockIdx !== activeHoldSet.blockIdx
      ? block
      : {
          ...block,
          sets: block.sets.map((set, setIdx) => setIdx === activeHoldSet.setIdx
            ? { ...set, duration: String(durationSeconds), done: true }
            : set),
        }));
    setHoldTimerOpen(false);
    setActiveHoldSet(null);
    startRestTimer();
  };

  const closeTimedHold = () => {
    holdCountdownDeadline.current = null;
    holdStartedAt.current = null;
    setHoldTimerOpen(false);
    setActiveHoldSet(null);
  };

  const startIntervals = () => {
    if (blocks.length === 0) return;
    const seconds = setupType === "emom" ? 60 : Math.max(1, Number(intervalMinutes) || 1) * 60;
    setSetupResults([]);
    setBlocks((current) => current.map((block) => ({ ...block, sets: block.sets.map((set) => ({ ...set, done: false })) })));
    intervalDingsPlayed.current = new Set();
    playWorkoutHorn();
    setActiveInterval(1);
    setIntervalRemaining(seconds);
    intervalDeadline.current = Date.now() + seconds * 1000;
  };

  const confirmAmrapExercises = () => {
    if (!blocks.length || blocks.some((block) => !Number(block.sets[0]?.reps) || Number(block.sets[0]?.reps) < 1)) {
      Alert.alert("Check the exercise list", "Add at least one exercise and a positive reps target for each exercise.");
      return;
    }
    if (!Number(timeCapMinutes) || Number(timeCapMinutes) < 1) {
      Alert.alert("Add a time cap", "Enter the per-round time cap before confirming the exercises.");
      return;
    }
    setAmrapExercisesConfirmed(true);
    setAmrapRoundExpired(false);
  };

  const startAmrapRound = () => {
    if (!amrapExercisesConfirmed || blocks.length === 0 || amrapRoundActive || restOpen) return;
    const seconds = Math.max(1, Number(timeCapMinutes) || 1) * 60;
    amrapRoundDingsPlayed.current = new Set();
    setAmrapRoundExpired(false);
    setAmrapRoundRemaining(seconds);
    amrapRoundDeadline.current = Date.now() + seconds * 1000;
    setAmrapRoundActive(true);
    playWorkoutHorn();
  };

  const completeAmrapRound = () => {
    if (!amrapRoundActive || blocks.length === 0 || !blocks.every((block) => block.sets[0]?.done)) return;
    amrapRoundDeadline.current = null;
    setAmrapRoundActive(false);
    setAmrapRoundRemaining(0);
    playWorkoutHorn();
    const existingRounds = new Set(setupResults.filter((result) => result.kind === "round").map((result) => result.index));
    const index = existingRounds.size + 1;
    setSetupResults((current) => [
      ...current,
      ...blocks.map((block) => ({ kind: "round" as const, index, exerciseId: block.exerciseId, reps: parseInt(block.sets[0]?.reps ?? "0", 10) || 0, completed: true })),
    ]);
    setBlocks((current) => current.map((block) => ({
      ...block,
      sets: block.sets.map((set) => ({ ...set, done: false })),
    })));
    if (restBetweenRounds) startRestTimer();
  };

  const startForTimeAttempt = () => {
    if (blocks.length === 0 || forTimeRunning || forTimeCountdown !== null) return;
    forTimeCountdownDingsPlayed.current = new Set();
    forTimeCapDingsPlayed.current = new Set();
    setForTimeElapsed(0);
    forTimeCountdownDeadline.current = Date.now() + 3000;
    setForTimeCountdown(3);
  };

  const stopForTimeAttempt = () => {
    if (!forTimeRunning || forTimeStart.current === null) return;
    const elapsedSeconds = Math.min(
      Math.floor((Date.now() - forTimeStart.current) / 1000),
      timeCapMinutes ? Number(timeCapMinutes) * 60 : Number.MAX_SAFE_INTEGER,
    );
    forTimeStart.current = null;
    setForTimeRunning(false);
    playWorkoutHorn();
    setSetupResults((current) => {
      const index = current.filter((result) => result.kind === "attempt" && result.exerciseId == null).length + 1;
      return [
        ...current,
        { kind: "attempt", index, elapsedSeconds, completed: true },
        ...blocks.map((block) => ({ kind: "attempt" as const, index, exerciseId: block.exerciseId, reps: parseInt(block.sets[0]?.reps ?? "0", 10) || 0, completed: true })),
      ];
    });
    startRestTimer();
  };

  const selectSetup = (nextType: WorkoutSetup["type"]) => {
    applySetupType(nextType);
  };

  const switchSetup = (nextType: WorkoutSetup["type"], nextAmrapMode = amrapMode) => {
    if (nextType === setupType && nextAmrapMode === amrapMode) return;
    const previous = buildCurrentSegment();
    if (previous.blocks.length > 0 || previous.sets.length > 0 || (previous.setup.results?.length ?? 0) > 0) {
      setArchivedSegments((current) => [...current, previous]);
    }
    setSetupType(nextType);
    setAmrapMode(nextAmrapMode);
    setSetupResults([]);
    setActiveInterval(null);
    intervalDeadline.current = null;
    intervalDingsPlayed.current = new Set();
    setAmrapExercisesConfirmed(false);
    setAmrapRoundActive(false);
    setAmrapRoundRemaining(0);
    setAmrapRoundExpired(false);
    amrapRoundDeadline.current = null;
    setForTimeCountdown(null);
    setForTimeRunning(false);
    forTimeCountdownDeadline.current = null;
    forTimeStart.current = null;
    setBlocks([]);
    setActiveSegmentId(`segment-${nextSegmentId.current++}`);
  };

  const applySetupType = (nextType: WorkoutSetup["type"]) => switchSetup(nextType);

  const updateEmomIntervalCount = (blockIdx: number, count: number) => {
    const clampedCount = Math.max(1, Math.min(100, count));
    const currentBlock = blocks[blockIdx];
    if (currentBlock && setupType === "emom" && activeInterval !== null) {
      const pos = getIntervalPosition(blocks, activeInterval);
      if (pos && blockIdx < pos.blockIdx) {
        const delta = clampedCount - currentBlock.sets.length;
        setActiveInterval((current) => (current === null ? null : Math.max(1, current + delta)));
      }
    }
    setBlocks((current) => current.map((block, index) => index === blockIdx
      ? {
          ...block,
          sets: Array.from({ length: clampedCount }, (_, setIdx) => block.sets[setIdx] ?? ({
            weight: "",
            reps: String(defaultReps),
            duration: "",
            distance: "",
            done: false,
          })),
        }
      : block));
  };

  const rebuildLadderBlocks = (direction: LadderDirection, startVal: string, stepVal: string, stopVal: string) => {
    if (setupType !== "ladders") return;
    const rungs = buildLadderRungs(direction, startVal, stepVal, stopVal);
    setBlocks((current) => current.map((block) => ({
      ...block,
      sets: rungs.map((reps) => ({
        weight: "",
        reps: String(reps),
        duration: "",
        distance: "",
        done: false,
      })),
    })));
  };

  const updateLadderDirection = (nextDirection: LadderDirection) => {
    const startNum = Number(ladderStartReps) || 1;
    const stopNum = Number(ladderStopAt) || startNum;
    let nextStart = ladderStartReps;
    let nextStop = ladderStopAt;
    if (nextDirection === "descending" && startNum <= stopNum) {
      nextStart = ladderStopAt || "10";
      nextStop = ladderStartReps === "2" && ladderStopAt === "10" ? "1" : (ladderStartReps || "1");
    } else if (nextDirection !== "descending" && startNum > stopNum) {
      nextStart = ladderStopAt || "2";
      nextStop = ladderStartReps || "10";
    }
    setLadderDirection(nextDirection);
    setLadderStartReps(nextStart);
    setLadderStopAt(nextStop);
    rebuildLadderBlocks(nextDirection, nextStart, ladderIncrement, nextStop);
  };

  const updateLadderConfig = (field: "start" | "increment" | "stop", value: string) => {
    const nextStart = field === "start" ? value : ladderStartReps;
    const nextIncrement = field === "increment" ? value : ladderIncrement;
    const nextStop = field === "stop" ? value : ladderStopAt;
    if (field === "start") setLadderStartReps(value);
    if (field === "increment") setLadderIncrement(value);
    if (field === "stop") setLadderStopAt(value);
    rebuildLadderBlocks(ladderDirection, nextStart, nextIncrement, nextStop);
  };

  const adjustRestTimer = (delta: number) => {
    const next = Math.max(15, restRemaining + delta);
    countdownDingsPlayed.current = new Set();
    setRestRemaining(next);
    restDeadline.current = Date.now() + next * 1000;
    setRestOpen(true);
  };

  const addSet = (blockIdx: number) => {
    setBlocks((prev) => {
      const updated = [...prev];
      const last =
        updated[blockIdx].sets[updated[blockIdx].sets.length - 1];
      updated[blockIdx] = {
        ...updated[blockIdx],
        sets: [
          ...updated[blockIdx].sets,
          {
            weight: last?.weight ?? "",
            reps: last?.reps ?? String(defaultReps),
            duration: last?.duration ?? "",
            distance: last?.distance ?? "",
            done: false,
          },
        ],
      };
      return updated;
    });
  };

  const updateSet = (
    blockIdx: number,
    setIdx: number,
    field: "weight" | "reps" | "duration" | "distance",
    value: string
  ) => {
    if (setupType === "amrap" && amrapMode === "rounds" && field === "reps") setAmrapExercisesConfirmed(false);
    setBlocks((prev) => {
      const updated = [...prev];
      updated[blockIdx] = {
        ...updated[blockIdx],
        sets: updated[blockIdx].sets.map((s, i) =>
          i === setIdx ? { ...s, [field]: value } : s
        ),
      };
      return updated;
    });
  };

  const toggleDone = (blockIdx: number, setIdx: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const wasDone = blocks[blockIdx]?.sets[setIdx]?.done ?? false;
    if (!wasDone) {
      let target: { blockIdx: number; setIdx: number } | null = null;
      for (let nextBlock = blockIdx; nextBlock < blocks.length && !target; nextBlock += 1) {
        const firstSet = nextBlock === blockIdx ? setIdx + 1 : 0;
        for (let nextSet = firstSet; nextSet < blocks[nextBlock].sets.length; nextSet += 1) {
          if (!blocks[nextBlock].sets[nextSet].done) {
            target = { blockIdx: nextBlock, setIdx: nextSet };
            break;
          }
        }
      }
      nextFocusTarget.current = target;
      shouldAdvanceFocus.current = true;
    }
    setBlocks((prev) => {
      const updated = [...prev];
      updated[blockIdx] = {
        ...updated[blockIdx],
        sets: updated[blockIdx].sets.map((s, i) =>
          i === setIdx ? { ...s, done: !s.done } : s
        ),
      };
      return updated;
    });
    if (!wasDone && setupType === "strength") startRestTimer();
  };

  const moveSet = (blockIdx: number, from: number, to: number) => {
    setBlocks((prev) => {
      const updated = [...prev];
      const sets = [...updated[blockIdx].sets];
      if (from < 0 || from >= sets.length || to < 0 || to >= sets.length || from === to) return prev;
      const [movedSet] = sets.splice(from, 1);
      sets.splice(to, 0, movedSet);
      updated[blockIdx] = { ...updated[blockIdx], sets };
      return updated;
    });
  };

  const removeSet = (blockIdx: number, setIdx: number) => {
    if (setupType === "amrap" && amrapMode === "rounds") setAmrapExercisesConfirmed(false);
    if (setupType === "emom" && activeInterval !== null) {
      const pos = getIntervalPosition(blocks, activeInterval);
      if (pos && blockIdx < pos.blockIdx) {
        setActiveInterval((current) => (current === null ? null : Math.max(1, current - 1)));
      }
    }
    setBlocks((prev) => {
      const updated = [...prev];
      const newSets = updated[blockIdx].sets.filter((_, i) => i !== setIdx);
      if (newSets.length === 0) {
        return updated.filter((_, i) => i !== blockIdx);
      }
      updated[blockIdx] = { ...updated[blockIdx], sets: newSets };
      return updated;
    });
  };

  const addExercise = (exercise: any) => {
    if (setupType === "amrap" && amrapMode === "reps" && blocks.length > 0) return;
    if ((setupType === "emom" || (setupType === "amrap" && amrapMode === "rounds")) && blocks.some((block) => block.exerciseId === exercise.id)) {
      Alert.alert("Exercise already added", "This exercise is already in the workout.");
      return;
    }
    const ladderRungs = buildLadderRungs(ladderDirection, ladderStartReps, ladderIncrement, ladderStopAt);
    const setupOnly = setupType !== "strength";
    const setCount = setupType === "emom" || (setupType === "amrap" && amrapMode === "reps")
      ? 5 : setupType === "ladders" ? ladderRungs.length : setupOnly ? 1 : (isWeightedModality(exercise.modality ?? "strength") || exercise.modality === "timed") ? defaultSets : 1;
    setBlocks((prev) => [
      ...prev,
      {
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        modality: exercise.modality ?? "strength",
        equipment: exercise.equipment,
        primaryEquipment: exercise.primaryEquipment,
        sets: Array.from({ length: setCount }, (_, index) => ({
          weight: "",
          reps: String(setupType === "ladders" ? ladderRungs[index] : defaultReps),
          duration: "",
          distance: "",
          done: false,
        })),
      },
    ]);
    setSearch("");
    setShowSearch(false);
    if (setupType === "amrap" && amrapMode === "rounds") setAmrapExercisesConfirmed(false);
  };

  const serializeSegmentSet = (
    block: ExerciseBlock,
    set: WorkoutSet,
    setNumber: number,
    repsOverride?: number,
  ): WorkoutSetInput => ({
    exerciseId: block.exerciseId,
    exerciseName: block.exerciseName,
    setNumber,
    modality: block.modality,
    completed: true,
    setupSegmentId: activeSegmentId,
    ...(repsOverride != null ? { reps: repsOverride } : set.reps.trim() ? { reps: parseInt(set.reps, 10) || 0 } : {}),
    ...(set.weight.trim() ? { weight: toMetricWeight(parseFloat(set.weight), weightUnit) } : {}),
    ...(set.duration.trim() ? { durationSeconds: Math.round(parseFloat(set.duration) * (block.modality === "timed" ? 1 : 60)) } : {}),
    ...(set.distance.trim() ? { distanceKm: toMetricDistance(parseFloat(set.distance), distanceUnit) } : {}),
  });

  const buildCurrentSegment = (): WorkoutSetupSegment & { sets: WorkoutSetInput[]; blocks: ExerciseBlock[] } => {
    const setup: WorkoutSetup = { type: setupType };
    let sets: WorkoutSetInput[] = blocks.flatMap((block) => block.sets.flatMap((set, index) => set.done
      ? [serializeSegmentSet(block, set, index + 1)]
      : []));
    const completedIntervals = blocks.flatMap((block) => block.sets.flatMap((set, index) => set.done
      ? [{ kind: setupType === "emom" ? "interval" as const : "round" as const, index: index + 1, exerciseId: block.exerciseId, reps: parseInt(set.reps, 10) || 0, completed: true }]
      : []));

    if (setupType === "emom") {
      setup.intervalSeconds = 60;
      setup.exercises = blocks.map(({ exerciseId, exerciseName, sets: rows }) => ({ exerciseId, exerciseName, intervalCount: rows.length }));
      setup.results = completedIntervals;
    } else if (setupType === "amrap" && amrapMode === "reps") {
      setup.amrapMode = amrapMode;
      setup.intervalSeconds = Math.max(1, Number(intervalMinutes) || 1) * 60;
      setup.exercises = blocks.slice(0, 1).map(({ exerciseId, exerciseName, sets: rows }) => ({ exerciseId, exerciseName, intervalCount: rows.length }));
      setup.results = completedIntervals;
    } else if (setupType === "amrap" && amrapMode === "rounds") {
      setup.amrapMode = amrapMode;
      setup.timeCapSeconds = Math.max(1, Number(timeCapMinutes) || 1) * 60;
      setup.restBetweenRounds = restBetweenRounds;
      setup.restSeconds = defaultRestSeconds;
      setup.exercises = blocks.map(({ exerciseId, exerciseName, sets: rows }) => ({ exerciseId, exerciseName, repsTarget: parseInt(rows[0]?.reps ?? "0", 10) || defaultReps }));
      setup.results = setupResults;
      sets = setupResults.filter((result) => result.kind === "round" && result.completed && result.exerciseId != null).flatMap((result) => {
        const block = blocks.find((item) => item.exerciseId === result.exerciseId);
        return block ? [serializeSegmentSet(block, block.sets[0], result.index, result.reps ?? 0)] : [];
      });
    } else if (setupType === "ladders") {
      setup.ladderDirection = ladderDirection;
      setup.ladderStartReps = Number(ladderStartReps);
      setup.ladderIncrement = Number(ladderIncrement);
      setup.ladderStopAt = Number(ladderStopAt);
      setup.exercises = blocks.map(({ exerciseId, exerciseName }) => ({ exerciseId, exerciseName }));
      setup.results = blocks.flatMap((block) => block.sets.flatMap((set, index) => set.done
        ? [{ kind: "rung" as const, index: index + 1, exerciseId: block.exerciseId, reps: parseInt(set.reps, 10) || 0, completed: true }]
        : []));
    } else if (setupType === "for-time") {
      if (timeCapMinutes) setup.timeCapSeconds = Math.max(1, Number(timeCapMinutes)) * 60;
      setup.restSeconds = defaultRestSeconds;
      setup.exercises = blocks.map(({ exerciseId, exerciseName, sets: rows }) => ({ exerciseId, exerciseName, repsTarget: parseInt(rows[0]?.reps ?? "0", 10) || defaultReps }));
      setup.results = setupResults;
      sets = setupResults.filter((result) => result.kind === "attempt" && result.exerciseId != null).flatMap((result) => {
        const block = blocks.find((item) => item.exerciseId === result.exerciseId);
        return block ? [serializeSegmentSet(block, block.sets[0], result.index, result.reps ?? (parseInt(block.sets[0]?.reps ?? "0", 10) || 0))] : [];
      });
    }
    return { id: activeSegmentId, setup, sets, blocks };
  };

  const handleFinish = async () => {
    if (setupType !== "strength" && blocks.length === 0 && archivedSegments.length === 0) {
      Alert.alert("Add an exercise", "Choose at least one exercise before finishing this workout.");
      return;
    }
    if (blocks.length > 0 && setupType === "amrap" && amrapMode === "rounds" && (!Number(timeCapMinutes) || Number(timeCapMinutes) <= 0)) {
      Alert.alert("Add a round time cap", "AMRAP Rounds needs a per-round time cap.");
      return;
    }
    if (blocks.length > 0 && setupType === "amrap" && amrapMode === "rounds" && !amrapExercisesConfirmed) {
      Alert.alert("Confirm exercises", "Confirm the exercise list before saving this AMRAP workout.");
      return;
    }
    if (blocks.length > 0 && setupType === "ladders") {
      const start = Number(ladderStartReps);
      const step = Number(ladderIncrement);
      const stop = Number(ladderStopAt);
      if (start < 1 || step < 1 || stop < 1) {
        Alert.alert("Check ladder settings", "Use positive values for start, step, and stopping rung.");
        return;
      }
      if (ladderDirection === "descending" && start < stop) {
        Alert.alert("Check ladder settings", "For a descending ladder, start reps must be at or above the stopping rung.");
        return;
      }
      if (ladderDirection !== "descending" && stop < start) {
        Alert.alert("Check ladder settings", "The stopping/peak rung must be at or above the starting reps.");
        return;
      }
    }
    const regularDoneSets = blocks.flatMap((block) => block.sets.flatMap((set, index) =>
      set.done ? [serializeSegmentSet(block, set, index + 1)] : [],
    ));
    let doneSets = regularDoneSets;
    const intervalKind = setupType === "emom" ? "interval" : "round";
    const completedIntervals = blocks.flatMap((block) => block.sets.flatMap((set, index) => set.done
      ? [{ kind: intervalKind as "interval" | "round", index: index + 1, exerciseId: block.exerciseId, reps: parseInt(set.reps, 10) || 0, completed: true }]
      : []));
    let workoutSetup: WorkoutSetup = { type: setupType };
    if (setupType === "emom") {
      doneSets = blocks.flatMap((block) => block.sets.flatMap((set, index) => set.done
        ? [serializeSegmentSet(block, set, index + 1)]
        : []));
      workoutSetup = { type: setupType, intervalSeconds: 60, exercises: blocks.map(({ exerciseId, exerciseName, sets }) => ({ exerciseId, exerciseName, intervalCount: sets.length })), results: completedIntervals };
    } else if (setupType === "amrap" && amrapMode === "reps") {
      doneSets = blocks.flatMap((block) => block.sets.flatMap((set, index) => set.done
        ? [serializeSegmentSet(block, set, index + 1)]
        : []));
      workoutSetup = { type: setupType, amrapMode, intervalSeconds: Math.max(1, Number(intervalMinutes) || 1) * 60, exercises: blocks.slice(0, 1).map(({ exerciseId, exerciseName, sets }) => ({ exerciseId, exerciseName, intervalCount: sets.length })), results: completedIntervals };
    } else if (setupType === "amrap" && amrapMode === "rounds") {
      const scores = setupResults.filter((result) => result.kind === "round" && result.completed && result.exerciseId != null);
      doneSets = scores.map((result) => {
        const block = blocks.find((item) => item.exerciseId === result.exerciseId)!;
        return serializeSegmentSet(block, block.sets[0], result.index, result.reps ?? 0);
      });
      workoutSetup = {
        type: setupType, amrapMode, timeCapSeconds: Math.max(1, Number(timeCapMinutes) || 1) * 60,
        restBetweenRounds, restSeconds: defaultRestSeconds,
        exercises: blocks.map(({ exerciseId, exerciseName, sets }) => ({ exerciseId, exerciseName, repsTarget: parseInt(sets[0]?.reps ?? "0", 10) || defaultReps })),
        results: setupResults,
      };
    } else if (setupType === "ladders") {
      doneSets = blocks.flatMap((block) => block.sets.flatMap((set, index) => set.done
        ? [serializeSegmentSet(block, set, index + 1)]
        : []));
      workoutSetup = {
        type: setupType, ladderDirection, ladderStartReps: Number(ladderStartReps), ladderIncrement: Number(ladderIncrement), ladderStopAt: Number(ladderStopAt),
        exercises: blocks.map(({ exerciseId, exerciseName }) => ({ exerciseId, exerciseName })),
        results: blocks.flatMap((block) => block.sets.flatMap((set, index) => set.done
          ? [{ kind: "rung" as const, index: index + 1, exerciseId: block.exerciseId, reps: parseInt(set.reps, 10) || 0, completed: true }]
          : [])),
      };
    } else if (setupType === "for-time") {
      const exerciseScores = setupResults.filter((result) => result.kind === "attempt" && result.exerciseId != null);
      doneSets = exerciseScores.map((result) => {
        const block = blocks.find((item) => item.exerciseId === result.exerciseId)!;
        return serializeSegmentSet(block, block.sets[0], result.index, result.reps ?? (parseInt(block.sets[0]?.reps ?? "0", 10) || 0));
      });
      workoutSetup = {
        type: setupType, ...(timeCapMinutes ? { timeCapSeconds: Math.max(1, Number(timeCapMinutes)) * 60 } : {}),
        restSeconds: defaultRestSeconds,
        exercises: blocks.map(({ exerciseId, exerciseName, sets }) => ({ exerciseId, exerciseName, repsTarget: parseInt(sets[0]?.reps ?? "0", 10) || defaultReps })),
        results: setupResults,
      };
    }

    const currentSegment = {
      id: activeSegmentId,
      setup: workoutSetup,
      sets: doneSets.map((set) => ({ ...set, setupSegmentId: activeSegmentId })),
      blocks,
    };
    const compiledWorkout = assembleWorkoutSetupSegments([...archivedSegments, currentSegment], workoutSetup);
    const allDoneSets = compiledWorkout.sets;
    const setupSegments = compiledWorkout.setupSegments;
    if (allDoneSets.length === 0) {
      Alert.alert("No sets completed", "Mark at least one set as done before finishing.");
      return;
    }
    const finalWorkoutSetup = compiledWorkout.setup ?? workoutSetup;

    setSaving(true);
    try {
      const savedWorkout = await createWorkout.mutateAsync({
        data: {
          date: new Date().toISOString().slice(0, 10),
          routineId: routineId ? Number(routineId) : undefined,
          gymProfileId: gymProfileId ?? undefined,
          durationMinutes: Math.max(1, Math.round(seconds / 60)),
          notes: !routineId && programName ? `Program: ${programName}` : undefined,
          setup: finalWorkoutSetup,
          setupSegments,
          sets: allDoneSets,
        },
      });
      queryClient.invalidateQueries({ queryKey: ["/api/workouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/summary"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/recent-activity"] });
      restDeadline.current = null;
      setRestOpen(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCompletedWorkout(savedWorkout);
    } catch {
      Alert.alert("Error", "Could not save workout. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const filteredExercises = useMemo(() => {
    const list = (allExercises as any[]) ?? [];
    return list
      .filter((exercise: any) => matchesGymEquipment(exercise, selectedGymProfile))
      .filter((exercise: any) => !search || matchesExerciseSearch(exercise, search))
      .slice(0, 20);
  }, [allExercises, search, selectedGymProfile]);

  const applyAmrapMode = (mode: "reps" | "rounds") => {
    switchSetup("amrap", mode);
  };
  const isAmrapRounds = setupType === "amrap" && amrapMode === "rounds";
  const totalWorkoutIntervals = setupType === "emom"
    ? blocks.reduce((sum, block) => sum + block.sets.length, 0)
    : blocks[0]?.sets.length ?? 0;
  const activeIntervalPosition = activeInterval === null ? null : getIntervalPosition(blocks, activeInterval);
  const nextAmrapRound = new Set(setupResults.filter((item) => item.kind === "round").map((item) => item.index)).size + 1;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: selectedRoutine?.name ?? (programName ? `${programName} Workout` : "New Workout") }} />
      <View
        style={[
          styles.toolbar,
          {
            borderBottomColor: colors.border,
            backgroundColor: colors.background,
          },
        ]}
      >
        <View style={[styles.timer, { backgroundColor: colors.muted }]}>
          <Feather name="clock" size={14} color={colors.primary} />
          <Text style={[styles.timerText, { color: colors.foreground }]}>
            {timerDisplay}
          </Text>
        </View>
        <Pressable
          style={[
            styles.finishBtn,
            { backgroundColor: saving ? colors.muted : colors.primary },
          ]}
          onPress={handleFinish}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.finishText}>Finish</Text>
          )}
        </Pressable>
      </View>

      <KeyboardAwareScrollViewCompat
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 120,
          gap: 14,
        }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={120}
      >
        <View style={[styles.gymPicker, { backgroundColor: colors.card, borderColor: colors.border }]} testID="workout-gym-picker">
          <View style={styles.gymPickerHeading}>
            <Feather name="map-pin" size={14} color={colors.primary} />
            <Text style={[styles.gymPickerLabel, { color: colors.mutedForeground }]}>GYM · OPTIONAL</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gymChoices}>
            <Pressable
              testID="select-workout-gym-none"
              accessibilityRole="button"
              accessibilityState={{ selected: gymProfileId === null }}
              style={[styles.gymChoice, { borderColor: gymProfileId === null ? colors.primary : colors.border, backgroundColor: gymProfileId === null ? colors.primary : colors.muted }]}
              onPress={() => setGymProfileId(null)}
            >
              <Text style={[styles.gymChoiceText, { color: gymProfileId === null ? "#fff" : colors.foreground }]}>No gym</Text>
            </Pressable>
            {(gymProfiles ?? []).map((gym) => {
              const selected = gymProfileId === gym.id;
              return (
                <Pressable
                  key={gym.id}
                  testID={`select-workout-gym-${gym.id}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={[styles.gymChoice, { borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primary : colors.muted }]}
                  onPress={() => setGymProfileId(gym.id)}
                >
                  <Text style={[styles.gymChoiceText, { color: selected ? "#fff" : colors.foreground }]}>{gym.name}{gym.isDefault ? " · Default" : ""}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
        <View style={[styles.setupCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.setupHeading, { color: colors.mutedForeground }]}>WORKOUT SETUP</Text>
          <View style={styles.setupChoices}>
            {([
              ["strength", "Strength"], ["emom", "EMOM"], ["amrap", "AMRAP"], ["ladders", "Ladders"], ["for-time", "For Time"],
            ] as const).map(([value, label]) => {
              const selected = setupType === value;
              return <Pressable
                key={value}
                testID={`workout-setup-${value}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => selectSetup(value)}
                style={[styles.setupChoice, { backgroundColor: selected ? colors.primary : colors.muted, borderColor: selected ? colors.primary : colors.border }]}
              >
                <Text style={[styles.setupChoiceText, { color: selected ? "#fff" : colors.foreground }]}>{label}</Text>
              </Pressable>;
            })}
          </View>
          {setupType === "amrap" && <View style={styles.setupChoices}>
            {(["reps", "rounds"] as const).map((mode) => {
              const selected = amrapMode === mode;
              return <Pressable
                key={mode}
                testID={`amrap-mode-${mode}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => applyAmrapMode(mode)}
                style={[styles.setupChoice, { backgroundColor: selected ? colors.primary : colors.muted, borderColor: selected ? colors.primary : colors.border }]}
              >
                <Text style={[styles.setupChoiceText, { color: selected ? "#fff" : colors.foreground }]}>{mode === "reps" ? "Reps" : "Rounds"}</Text>
              </Pressable>;
            })}
          </View>}
          {(setupType === "amrap" && amrapMode === "reps") && <TextInput
            testID="input-mobile-amrap-interval-minutes"
            accessibilityLabel="AMRAP interval duration in minutes"
            value={intervalMinutes}
            onChangeText={setIntervalMinutes}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="Interval minutes"
            placeholderTextColor={colors.mutedForeground}
            style={[styles.setupInput, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
          />}
          {setupType === "emom" && <Text style={[styles.setupHint, { color: colors.mutedForeground }]}>One-minute intervals · adjust the count on each exercise below (5 by default)</Text>}
          {setupType === "ladders" && <View style={styles.setupChoices}>
            {([
              ["ascending", "Ascending"],
              ["descending", "Descending"],
              ["both", "Both"],
            ] as const).map(([value, label]) => {
              const selected = ladderDirection === value;
              return <Pressable
                key={value}
                testID={`ladder-direction-${value}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => updateLadderDirection(value)}
                style={[styles.setupChoice, { backgroundColor: selected ? colors.primary : colors.muted, borderColor: selected ? colors.primary : colors.border }]}
              >
                <Text style={[styles.setupChoiceText, { color: selected ? "#fff" : colors.foreground }]}>{label}</Text>
              </Pressable>;
            })}
          </View>}
          {setupType === "ladders" && <View style={styles.setupChoices}>
            {[
              ["start", "Start", ladderStartReps],
              ["increment", ladderDirection === "descending" ? "Decrement" : "Increment", ladderIncrement],
              ["stop", ladderDirection === "both" ? "Peak" : "Stop At", ladderStopAt],
            ].map(([field, label, value]) => <TextInput
              key={String(field)}
              accessibilityLabel={`${String(label)} reps`}
              value={String(value)}
              onChangeText={(nextValue) => updateLadderConfig(field as "start" | "increment" | "stop", nextValue)}
              keyboardType="number-pad"
              maxLength={3}
              placeholder={String(label)}
              placeholderTextColor={colors.mutedForeground}
              style={[styles.setupInput, styles.setupInputSmall, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
            />)}
          </View>}
          {setupType === "ladders" && blocks.length > 0 && <Text style={[styles.setupHint, { color: colors.mutedForeground }]}>Changing the ladder changes only this segment’s new rung rows.</Text>}
          {(setupType === "for-time" || (setupType === "amrap" && amrapMode === "rounds")) && <TextInput
            testID="input-mobile-workout-time-cap"
            accessibilityLabel={setupType === "for-time" ? "Time cap in minutes, optional" : "Per-round time cap in minutes"}
            value={timeCapMinutes}
            editable={!(isAmrapRounds && amrapRoundActive)}
            onChangeText={(value) => {
              setTimeCapMinutes(value);
              if (isAmrapRounds) setAmrapExercisesConfirmed(false);
            }}
            keyboardType="number-pad"
            maxLength={4}
            placeholder={setupType === "for-time" ? "Optional time cap · minutes" : "Per-round cap · minutes"}
            placeholderTextColor={colors.mutedForeground}
            style={[styles.setupInput, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
          />}
          {setupType === "amrap" && amrapMode === "rounds" && <Pressable
            testID="toggle-mobile-amrap-rest"
            accessibilityRole="button"
            accessibilityState={{ selected: restBetweenRounds }}
            onPress={() => setRestBetweenRounds((current) => !current)}
            style={[styles.setupToggle, { borderColor: colors.border }]}
          >
            <Text style={[styles.setupHint, { color: colors.foreground }]}>Rest timer between rounds · {restBetweenRounds ? "On" : "Off"}</Text>
          </Pressable>}
          {(setupType === "emom" || (setupType === "amrap" && amrapMode === "reps")) && <View style={[styles.setupTimer, { backgroundColor: colors.muted }]}>
            {activeInterval === null
              ? <Pressable testID="start-workout-intervals" onPress={startIntervals} disabled={blocks.length === 0} style={[styles.setupAction, { backgroundColor: colors.primary, opacity: blocks.length === 0 ? 0.55 : 1 }]}><Text style={styles.setupActionText}>Start {totalWorkoutIntervals} intervals</Text></Pressable>
              : <Text style={[styles.setupTimerText, { color: colors.primary }]} accessibilityRole="timer">
                {setupType === "emom" && activeIntervalPosition
                  ? `Interval ${activeInterval}/${totalWorkoutIntervals} · ${blocks[activeIntervalPosition.blockIdx].exerciseName} (${activeIntervalPosition.setIdx + 1}/${blocks[activeIntervalPosition.blockIdx].sets.length})`
                  : `Interval ${activeInterval}/${totalWorkoutIntervals}`} · {String(Math.floor(intervalRemaining / 60)).padStart(2, "0")}:{String(intervalRemaining % 60).padStart(2, "0")}
              </Text>}
          </View>}
          {isAmrapRounds && <View style={[styles.setupTimer, { backgroundColor: colors.muted }]}>
            {amrapRoundActive
              ? <Text style={[styles.setupTimerText, { color: colors.primary }]} accessibilityRole="timer">Round {nextAmrapRound} · {String(Math.floor(amrapRoundRemaining / 60)).padStart(2, "0")}:{String(amrapRoundRemaining % 60).padStart(2, "0")}</Text>
              : amrapExercisesConfirmed
                ? <Pressable testID="start-mobile-amrap-round" onPress={startAmrapRound} disabled={restOpen} style={[styles.setupAction, { backgroundColor: colors.primary, opacity: restOpen ? 0.55 : 1 }]}><Text style={styles.setupActionText}>Start Round {nextAmrapRound}</Text></Pressable>
                : <Text style={[styles.setupHint, { color: colors.mutedForeground }]}>Confirm the exercise list below to start a timed round.</Text>}
            {amrapRoundExpired && <Text style={[styles.setupHint, { color: colors.destructive }]}>Time cap reached. This round was not completed.</Text>}
            <Pressable
              testID="complete-mobile-amrap-round"
              disabled={!amrapRoundActive || blocks.length === 0 || !blocks.every((block) => block.sets[0]?.done)}
              onPress={completeAmrapRound}
              style={[styles.setupAction, { backgroundColor: colors.primary, opacity: !amrapRoundActive || blocks.length === 0 || !blocks.every((block) => block.sets[0]?.done) ? 0.55 : 1 }]}
            >
              <Text style={styles.setupActionText}>Complete Round</Text>
            </Pressable>
          </View>}
          {setupType === "for-time" && <View style={[styles.setupTimer, { backgroundColor: colors.muted }]}>
            <Text style={[styles.setupHint, { color: colors.foreground }]}>
              {forTimeCountdown !== null ? `Get ready · ${forTimeCountdown}` : forTimeRunning ? `Attempt · ${String(Math.floor(forTimeElapsed / 60)).padStart(2, "0")}:${String(forTimeElapsed % 60).padStart(2, "0")}` : `${setupResults.filter((result) => result.kind === "attempt" && result.exerciseId == null).length} attempts recorded`}
            </Text>
            {forTimeRunning
              ? <Pressable testID="stop-mobile-for-time" onPress={stopForTimeAttempt} style={[styles.setupAction, { backgroundColor: colors.destructive }]}><Text style={styles.setupActionText}>Stop attempt</Text></Pressable>
              : <Pressable testID="start-mobile-for-time" onPress={startForTimeAttempt} disabled={blocks.length === 0 || forTimeCountdown !== null} style={[styles.setupAction, { backgroundColor: colors.primary, opacity: blocks.length === 0 || forTimeCountdown !== null ? 0.55 : 1 }]}><Text style={styles.setupActionText}>Start · 3 second countdown</Text></Pressable>}
          </View>}
        </View>
        {archivedSegments.map((segment) => (
          <View key={segment.id} testID={`mobile-workout-segment-${segment.id}`} style={[styles.exerciseBlock, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.blockName, { color: colors.primary }]}>{segment.setup.type === "amrap" ? `AMRAP ${segment.setup.amrapMode === "rounds" ? "Rounds" : "Reps"}` : segment.setup.type.toUpperCase()} · PREVIOUS SEGMENT</Text>
            {segment.blocks.map((block, blockIndex) => (
              <Text key={`${block.exerciseId}-${blockIndex}`} style={[styles.setupHint, { color: colors.mutedForeground, marginTop: 8 }]}>
                {block.exerciseName} · {block.sets.filter((set) => set.done).map((set) => [
                  ...(set.weight.trim() ? [`${set.weight} ${weightUnit}`] : []),
                  ...(set.reps.trim() ? [`${set.reps} reps`] : []),
                  ...(set.duration.trim() ? [`${set.duration} min`] : []),
                  ...(set.distance.trim() ? [`${set.distance} ${distanceUnit}`] : []),
                ].join(" · ") || "Completed").join(" / ") || "No completed entries"}
              </Text>
            ))}
          </View>
        ))}
        {blocks.length === 0 && (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons
              name="dumbbell"
              size={40}
              color={colors.mutedForeground}
            />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              Search for an exercise below to get started
            </Text>
          </View>
        )}

        {blocks.map((block, blockIdx) => (
          <View
            key={blockIdx}
            style={[
              styles.exerciseBlock,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.blockHeader}>
              <Text
                style={[styles.blockName, { color: colors.foreground }]}
                numberOfLines={1}
              >
                {block.exerciseName}
              </Text>
              <View style={styles.blockHeaderActions}>
                {setupType === "emom" && <View style={[styles.intervalCounter, { borderColor: colors.border }]}>
                  <Pressable
                    style={styles.intervalCounterButton}
                    hitSlop={6}
                    disabled={block.sets.length <= 1}
                    onPress={() => updateEmomIntervalCount(blockIdx, block.sets.length - 1)}
                    accessibilityLabel={`Reduce ${block.exerciseName} intervals`}
                  >
                    <Feather name="minus" size={14} color={block.sets.length <= 1 ? colors.border : colors.foreground} />
                  </Pressable>
                  <Text style={[styles.intervalCounterText, { color: colors.foreground }]}>{block.sets.length}</Text>
                  <Pressable
                    style={styles.intervalCounterButton}
                    hitSlop={6}
                    disabled={block.sets.length >= 100}
                    onPress={() => updateEmomIntervalCount(blockIdx, block.sets.length + 1)}
                    accessibilityLabel={`Add ${block.exerciseName} interval`}
                  >
                    <Feather name="plus" size={14} color={block.sets.length >= 100 ? colors.border : colors.foreground} />
                  </Pressable>
                </View>}
                <Pressable
                  disabled={isAmrapRounds && amrapExercisesConfirmed}
                  accessibilityLabel={`Remove ${block.exerciseName}`}
                  onPress={() => {
                    const removedCount = blocks[blockIdx]?.sets.length ?? 0;
                    if (setupType === "emom" && activeInterval !== null) {
                      const pos = getIntervalPosition(blocks, activeInterval);
                      if (pos && blockIdx < pos.blockIdx) {
                        setActiveInterval((current) => (current === null ? null : Math.max(1, current - removedCount)));
                      }
                    }
                    setBlocks((prev) => prev.filter((_, i) => i !== blockIdx));
                    if (isAmrapRounds) setAmrapExercisesConfirmed(false);
                  }}
                  style={styles.blockDeleteButton}
                >
                  <Feather name="x" size={18} color={colors.mutedForeground} />
                </Pressable>
              </View>
            </View>

            <View style={styles.setHeader}>
              <Text
                style={[
                  styles.setHeaderText,
                  { color: colors.mutedForeground, width: 24 },
                ]}
              >
                #
              </Text>
              <Text
                style={[
                  styles.setHeaderText,
                  {
                    color: colors.mutedForeground,
                    flex: 1,
                    textAlign: "center",
                  },
                ]}
              >
                    {setupType !== "strength" ? "reps" : block.modality === "timed" ? weightUnit : isWeightedModality(block.modality) ? weightUnit : "min"}
              </Text>
              <Text
                style={[
                  styles.setHeaderText,
                  {
                    color: colors.mutedForeground,
                    flex: 1,
                    textAlign: "center",
                  },
                ]}
              >
                    {setupType !== "strength" ? "" : block.modality === "timed" ? "sec" : isWeightedModality(block.modality) ? "reps" : block.modality === "cardio" ? distanceUnit : ""}
              </Text>
              <View style={{ width: 65 }} />
            </View>

            {block.sets.map((set, setIdx) => (
              <SetRow
                key={setIdx}
                setIndex={setIdx}
                set={set}
                modality={block.modality}
                weightUnit={weightUnit}
                distanceUnit={distanceUnit}
                onUpdate={(f, v) => updateSet(blockIdx, setIdx, f, v)}
                onRemove={() => removeSet(blockIdx, setIdx)}
                onToggleDone={() => toggleDone(blockIdx, setIdx)}
                onStartTimedSet={() => startTimedHold(blockIdx, setIdx)}
                onDoneButtonRef={(node) => {
                  const key = `${blockIdx}:${setIdx}`;
                  if (node) doneButtonRefs.current.set(key, node);
                  else doneButtonRefs.current.delete(key);
                }}
                setCount={block.sets.length}
                onMoveTo={(targetIndex) => moveSet(blockIdx, setIdx, targetIndex)}
                repsOnly={setupType !== "strength"}
                timedHold={setupType === "strength" && block.modality === "timed"}
                locked={isAmrapRounds && amrapExercisesConfirmed}
                colors={colors}
              />
            ))}

            {isBarbellEquipment(block.equipment, block.primaryEquipment) && (
              <BarbellPlateSetup group={block} gymProfile={selectedGymProfile} colors={colors} weightUnit={weightUnit} />
            )}

            {setupType === "strength" && <Pressable
              style={[styles.addSetBtn, { borderColor: colors.border }]}
              onPress={() => addSet(blockIdx)}
            >
              <Feather name="plus" size={14} color={colors.primary} />
              <Text style={[styles.addSetText, { color: colors.primary }]}>
                Add Set
              </Text>
            </Pressable>}
          </View>
        ))}

        {isAmrapRounds && <Pressable
          testID={amrapExercisesConfirmed ? "edit-mobile-amrap-exercises" : "confirm-mobile-amrap-exercises"}
          disabled={amrapExercisesConfirmed
            ? amrapRoundActive || restOpen
            : !blocks.length || !Number(timeCapMinutes) || blocks.some((block) => !Number(block.sets[0]?.reps) || Number(block.sets[0]?.reps) < 1)}
          onPress={() => amrapExercisesConfirmed ? setAmrapExercisesConfirmed(false) : confirmAmrapExercises()}
          style={[styles.addExerciseBtn, { borderColor: colors.primary, backgroundColor: colors.muted }]}
        >
          <Feather name={amrapExercisesConfirmed ? "edit-2" : "check"} size={16} color={colors.primary} />
          <Text style={[styles.addExerciseText, { color: colors.primary }]}>{amrapExercisesConfirmed ? "Edit Exercise List" : "Confirm Exercise List"}</Text>
        </Pressable>}

        {!(isAmrapRounds && amrapExercisesConfirmed) && <Pressable
          ref={(node) => { addExerciseRef.current = node; }}
          style={[
            styles.addExerciseBtn,
            {
              borderColor: colors.primary,
              backgroundColor: colors.muted,
            },
          ]}
          onPress={() => setShowSearch(true)}
        >
          <Feather name="search" size={16} color={colors.primary} />
          <Text style={[styles.addExerciseText, { color: colors.primary }]}>
            Add Exercise
          </Text>
        </Pressable>}
      </KeyboardAwareScrollViewCompat>

      {showSearch && (
        <View
          style={[
            styles.searchPanel,
            {
              backgroundColor: colors.background,
              borderTopColor: colors.border,
            },
          ]}
        >
          <View
            style={[
              styles.searchBar,
              { backgroundColor: colors.muted, borderColor: colors.border },
            ]}
          >
            <Feather name="search" size={16} color={colors.mutedForeground} />
            <TextInput
              style={[styles.searchInput, { color: colors.foreground }]}
              placeholder="Search exercises..."
              placeholderTextColor={colors.mutedForeground}
              value={search}
              onChangeText={setSearch}
              autoFocus
            />
            <Pressable
              onPress={() => {
                setSearch("");
                setShowSearch(false);
              }}
            >
              <Feather name="x" size={16} color={colors.mutedForeground} />
            </Pressable>
          </View>
          <FlatList
            data={filteredExercises}
            keyExtractor={(item) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                style={[
                  styles.searchItem,
                  { borderBottomColor: colors.border },
                ]}
                onPress={() => addExercise(item)}
                accessibilityRole="button"
                accessibilityLabel={`Add ${item.name}`}
              >
                <Text
                  style={[styles.searchItemName, { color: colors.foreground }]}
                >
                  {formatExercisePickerName(item.name)}
                </Text>
                <Text
                  style={[
                    styles.searchItemMeta,
                    { color: colors.mutedForeground },
                  ]}
                >
                  {[item.muscleGroup, item.equipment]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </Pressable>
            )}
            style={{ maxHeight: 260 }}
            ListEmptyComponent={
              <View style={styles.noSearchResults}>
                <Text style={[styles.searchItemMeta, { color: colors.mutedForeground }]}>
                  {selectedGymProfile
                    ? `No matching exercises with equipment at ${selectedGymProfile.name}. Try another gym or clear the gym selection.`
                    : "No matching exercises."}
                </Text>
                {selectedGymProfile && (
                  <Pressable
                    testID="clear-workout-gym-filter"
                    accessibilityRole="button"
                    onPress={() => setGymProfileId(null)}
                    style={[styles.createExerciseButton, { backgroundColor: colors.muted }]}
                  >
                    <Text style={[styles.createExerciseText, { color: colors.foreground }]}>Clear gym selection</Text>
                  </Pressable>
                )}
                <Pressable
                  testID="create-exercise-from-workout"
                  onPress={() => setCustomExerciseOpen(true)}
                  style={[styles.createExerciseButton, { backgroundColor: colors.primary }]}
                >
                  <Feather name="plus" size={14} color="#fff" />
                  <Text style={styles.createExerciseText}>Create “{search.trim() || "custom"}” exercise</Text>
                </Pressable>
              </View>
            }
          />
        </View>
      )}

      {holdTimerOpen && (
        <View style={styles.restOverlay}>
          <View style={[styles.restCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <MaterialCommunityIcons name="timer-outline" size={28} color={colors.primary} />
            <Text style={[styles.restTitle, { color: colors.foreground }]}>
              {holdTimerPhase === "countdown" ? "GET READY" : holdTimerPhase === "running" ? "HOLD TIMER" : "RECORD HOLD"}
            </Text>
            <Text style={[styles.restHint, { color: colors.mutedForeground }]}>
              {activeHoldSet
                ? `${blocks[activeHoldSet.blockIdx]?.exerciseName ?? "Timed hold"} · Set ${activeHoldSet.setIdx + 1}`
                : "Timed hold"}
            </Text>
            {holdTimerPhase === "countdown" ? (
              <Text style={[styles.restClock, { color: colors.foreground }]} testID="text-hold-countdown">{holdCountdown}</Text>
            ) : holdTimerPhase === "running" ? (
              <Text style={[styles.restClock, { color: colors.foreground }]} testID="text-hold-elapsed">
                {formatTimedHoldDuration(holdElapsed)}
              </Text>
            ) : (
              <View style={{ width: "100%", gap: 8 }}>
                <Text style={[styles.restHint, { color: colors.mutedForeground }]}>Adjust the recorded duration in seconds.</Text>
                <TextInput
                  testID="input-hold-duration-correction"
                  accessibilityLabel="Recorded hold duration in seconds"
                  keyboardType="numeric"
                  value={holdDurationInput}
                  onChangeText={setHoldDurationInput}
                  style={[styles.setupInput, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
                />
              </View>
            )}
            {holdTimerPhase === "running" ? (
              <Pressable testID="button-stop-hold-timer" style={[styles.setupAction, { backgroundColor: colors.primary, width: "100%" }]} onPress={stopTimedHold}>
                <Text style={styles.setupActionText}>Stop hold</Text>
              </Pressable>
            ) : holdTimerPhase === "stopped" ? (
              <View style={styles.restActions}>
                <Pressable style={[styles.restAction, { borderColor: colors.border }]} onPress={closeTimedHold}>
                  <Text style={[styles.restActionText, { color: colors.foreground }]}>Cancel</Text>
                </Pressable>
                <Pressable testID="button-confirm-hold-duration" style={[styles.restAction, { borderColor: colors.primary, backgroundColor: colors.primary }]} onPress={confirmTimedHold}>
                  <Text style={[styles.restActionText, { color: "#fff" }]}>Record set</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable style={[styles.restAction, { borderColor: colors.border }]} onPress={closeTimedHold}>
                <Text style={[styles.restActionText, { color: colors.foreground }]}>Cancel</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
      {restOpen && (
        <View style={styles.restOverlay}>
          <View style={[styles.restCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <MaterialCommunityIcons name="bell-ring-outline" size={28} color={colors.primary} />
            <Text style={[styles.restTitle, { color: colors.foreground }]}>
              {restRemaining === 0 ? "REST COMPLETE" : "REST TIMER"}
            </Text>
            <Text style={[styles.restClock, { color: colors.foreground }]}>
              {String(Math.floor(restRemaining / 60)).padStart(2, "0")}:{String(restRemaining % 60).padStart(2, "0")}
            </Text>
            <Text style={[styles.restHint, { color: colors.mutedForeground }]}>
              {restRemaining === 0 ? "Ready for your next set." : "Started when you completed a set."}
            </Text>
            <View style={styles.restActions}>
              <Pressable testID="reduce-rest-15" style={[styles.restAction, { borderColor: colors.border }]} onPress={() => adjustRestTimer(-15)}>
                <Feather name="minus" size={16} color={colors.foreground} />
                <Text style={[styles.restActionText, { color: colors.foreground }]}>15s</Text>
              </Pressable>
              <Pressable testID="skip-rest" style={[styles.restAction, { borderColor: colors.border }]} onPress={() => { restDeadline.current = null; shouldAdvanceFocus.current = true; setRestOpen(false); }}>
                <Text style={[styles.restActionText, { color: colors.foreground }]}>Skip</Text>
              </Pressable>
              <Pressable testID="add-rest-15" style={[styles.restAction, { borderColor: colors.border }]} onPress={() => adjustRestTimer(15)}>
                <Feather name="plus" size={16} color={colors.foreground} />
                <Text style={[styles.restActionText, { color: colors.foreground }]}>15s</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
      <Modal
        visible={completedWorkout !== null}
        transparent
        animationType="slide"
        onRequestClose={() => router.back()}
      >
        <View style={[styles.completionOverlay, { backgroundColor: "rgba(0,0,0,0.55)" }]}>
          <View style={[styles.completionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.completionIcon, { backgroundColor: colors.primary + "20" }]}>
              <Feather name="award" size={28} color={colors.primary} />
            </View>
            <Text style={[styles.completionTitle, { color: colors.foreground }]}>Workout complete</Text>
            <Text style={[styles.completionMessage, { color: colors.mutedForeground }]} testID="text-workout-celebration">
              {completedWorkout?.celebration?.message ?? "Workout complete. Great work showing up!"}
            </Text>
            {!!completedWorkout?.personalRecords?.length && (
              <View style={[styles.completionRecords, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                <Text style={[styles.completionRecordsTitle, { color: colors.primary }]}>★ New personal records</Text>
                {completedWorkout.personalRecords.map((record) => (
                  <View key={record.exerciseId} testID={`workout-pr-${record.exerciseId}`} style={{ marginTop: 8 }}>
                    <Text style={[styles.completionRecordName, { color: colors.foreground }]}>{record.exerciseName}</Text>
                    <Text style={[styles.completionRecordDetail, { color: colors.mutedForeground }]}>
                      {record.records.map((type) => type === "top_set_weight"
                        ? `Top set · ${fromMetricWeight(record.maxSetWeight, weightUnit).toLocaleString()} ${weightUnit}`
                        : `Exercise volume · ${fromMetricWeight(record.workoutVolume, weightUnit).toLocaleString()} ${weightUnit}`).join(" · ")}
                    </Text>
                  </View>
                ))}
              </View>
            )}
            {!!completedWorkout?.sets.some((set) => set.prTypes?.length) && (
              <View style={[styles.completionRecords, { backgroundColor: colors.muted, borderColor: colors.border }]}>
                <Text style={[styles.completionRecordsTitle, { color: colors.foreground }]}>Starred sets in this workout</Text>
                {completedWorkout.sets.filter((set) => set.prTypes?.length).map((set, index) => (
                  <View key={`${set.exerciseId}-${set.setNumber}-${index}`} testID={`completion-pr-set-${set.exerciseId}-${set.setNumber}`} style={{ flexDirection: "row", alignItems: "flex-start", gap: 7, marginTop: 8 }}>
                    <Feather name="star" size={14} color={colors.primary} />
                    <Text style={[styles.completionRecordDetail, { color: colors.foreground, flex: 1 }]}>
                      {set.exerciseName || `Exercise ${set.exerciseId}`} · Set {set.setNumber}{" — "}
                      {set.prTypes?.map((type) => type === "top_set_weight" ? "Top set record" : "Exercise volume record").join(" · ")}
                    </Text>
                  </View>
                ))}
              </View>
            )}
            <Pressable
              style={[styles.completionButton, { backgroundColor: colors.primary }]}
              onPress={() => router.back()}
              testID="button-continue-workout-history"
              accessibilityRole="button"
            >
              <Text style={styles.completionButtonText}>Continue to workout history</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <CustomExerciseModal
        visible={customExerciseOpen}
        initialName={search.trim()}
        onClose={() => setCustomExerciseOpen(false)}
        onCreated={addExercise}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  completionOverlay: { flex: 1, justifyContent: "center", padding: 20 },
  completionCard: { width: "100%", maxWidth: 460, alignSelf: "center", borderWidth: 1, borderRadius: 22, padding: 22, gap: 12 },
  completionIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  completionTitle: { fontSize: 22, fontFamily: "Inter_700Bold", textAlign: "center" },
  completionMessage: { fontSize: 15, lineHeight: 22, fontFamily: "Inter_400Regular", textAlign: "center" },
  completionRecords: { borderWidth: 1, borderRadius: 14, padding: 14 },
  completionRecordsTitle: { fontSize: 14, fontFamily: "Inter_700Bold" },
  completionRecordName: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  completionRecordDetail: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  completionButton: { minHeight: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", paddingHorizontal: 14, marginTop: 4 },
  completionButtonText: { color: "#fff", fontSize: 14, fontFamily: "Inter_700Bold", textAlign: "center" },
  setupCard: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 },
  setupHeading: { fontSize: 10, fontFamily: "Inter_600SemiBold", letterSpacing: 1 },
  setupChoices: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  setupChoice: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 11, paddingVertical: 8 },
  setupChoiceText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  setupInput: { minHeight: 42, borderWidth: 1, borderRadius: 9, paddingHorizontal: 10, fontSize: 14, fontFamily: "Inter_400Regular" },
  setupInputSmall: { flex: 1, minWidth: 90 },
  setupHint: { fontSize: 13, fontFamily: "Inter_500Medium" },
  setupToggle: { minHeight: 40, justifyContent: "center", borderWidth: 1, borderRadius: 9, paddingHorizontal: 10 },
  setupTimer: { borderRadius: 10, padding: 10, gap: 8 },
  setupTimerText: { fontSize: 16, fontFamily: "Inter_700Bold" },
  setupAction: { minHeight: 42, alignItems: "center", justifyContent: "center", borderRadius: 9, paddingHorizontal: 14 },
  setupActionText: { color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderBottomWidth: 1,
  },
  gymPicker: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 },
  gymPickerHeading: { flexDirection: "row", alignItems: "center", gap: 6 },
  gymPickerLabel: { fontSize: 10, fontFamily: "Inter_600SemiBold", letterSpacing: 1 },
  gymChoices: { gap: 8 },
  gymChoice: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8 },
  gymChoiceText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  timer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  timerText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  finishBtn: { paddingHorizontal: 20, paddingVertical: 8, borderRadius: 20 },
  finishText: { color: "#fff", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  emptyState: { alignItems: "center", paddingVertical: 40, gap: 10 },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  exerciseBlock: { borderRadius: 12, borderWidth: 1, padding: 14 },
  blockHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
    gap: 12,
  },
  blockName: { fontSize: 16, fontFamily: "Inter_600SemiBold", flex: 1 },
  blockHeaderActions: { flexDirection: "row", alignItems: "center", gap: 12 },
  intervalCounter: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 8, paddingHorizontal: 4, paddingVertical: 2 },
  intervalCounterButton: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  intervalCounterText: { minWidth: 20, textAlign: "center", fontSize: 14, fontFamily: "Inter_600SemiBold" },
  blockDeleteButton: { minWidth: 32, height: 32, alignItems: "center", justifyContent: "center", marginLeft: 2 },
  setHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
    gap: 8,
  },
  setHeaderText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.5,
  },
  setRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  setActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  dragHandle: { width: 24, height: 32, alignItems: "center", justifyContent: "center" },
  removeAction: { borderLeftWidth: 1, paddingLeft: 6 },
  setActionButton: { width: 28, height: 32, alignItems: "center", justifyContent: "center" },
  setNum: {
    width: 24,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
  },
  setInput: {
    flex: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
  doneBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  addSetBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderRadius: 8,
    borderStyle: "dashed",
  },
  addSetText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  addExerciseBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
  },
  addExerciseText: { fontSize: 15, fontFamily: "Inter_500Medium" },
  searchPanel: { borderTopWidth: 1, paddingBottom: 20 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    margin: 12,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchInput: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular" },
  searchItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  searchItemName: { flexShrink: 1, fontSize: 15, fontFamily: "Inter_500Medium" },
  searchItemMeta: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
    textTransform: "capitalize",
  },
  noSearchResults: { alignItems: "center", paddingHorizontal: 20, paddingVertical: 18, gap: 10 },
  createExerciseButton: { flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9 },
  createExerciseText: { color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold" },
  restOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 20,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  restCard: {
    width: "100%",
    maxWidth: 360,
    borderWidth: 1,
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    gap: 12,
    elevation: 12,
  },
  restTitle: { fontSize: 15, fontFamily: "Inter_700Bold", letterSpacing: 1.2 },
  restClock: { fontSize: 52, fontFamily: "Inter_700Bold", fontVariant: ["tabular-nums"] },
  restHint: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center" },
  restActions: { width: "100%", flexDirection: "row", justifyContent: "space-between", gap: 8, marginTop: 8 },
  restAction: { minHeight: 42, flex: 1, borderWidth: 1, borderRadius: 10, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 4 },
  restActionText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
});
