import {
  matchesExerciseSearch,
  useListExercises,
  useCreateWorkout,
  useListRoutines,
  useListGymProfiles,
  useGetProfile,
} from "@workspace/api-client-react";
import { calculatePlateLoad } from "@workspace/body-composition";
import type { GymProfile } from "@workspace/api-client-react";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { router, Stack, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  AccessibilityInfo,
  findNodeHandle,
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
const isWeightedModality = (modality: ExerciseModality) =>
  modality === "strength" || modality === "power" || modality === "hypertrophy" || modality === "ladders";

function isBarbellEquipment(...values: Array<string | null | undefined>) {
  return values.some((value) => value?.trim().toLowerCase() === "barbell");
}

function BarbellPlateSetup({
  group,
  gymProfile,
  colors,
}: {
  group: ExerciseBlock;
  gymProfile?: GymProfile;
  colors: ReturnType<typeof useColors>;
}) {
  const [open, setOpen] = useState(false);
  const savedBarWeight = gymProfile?.equipmentItems.find((item) => item.equipmentType === "barbell" && item.weightKg != null)?.weightKg;
  const [barWeight, setBarWeight] = useState("20");
  useEffect(() => {
    setBarWeight(String(savedBarWeight ?? 20));
  }, [gymProfile?.id, savedBarWeight]);

  const inventory = gymProfile?.equipmentItems
    .filter((item) => item.equipmentType === "plate")
    .map((item) => ({ quantity: item.quantity, weightKg: item.weightKg })) ?? [];
  const targets = group.sets.flatMap((set, index) => set.weight.trim() ? [{
    setNumber: index + 1,
    targetWeight: Number(set.weight),
    result: calculatePlateLoad(Number(barWeight), Number(set.weight), inventory),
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
            <Text style={{ color: colors.foreground, fontFamily: "Inter_500Medium", fontSize: 12 }}>Bar · kg</Text>
            <TextInput
              testID={`input-plate-bar-weight-${group.exerciseId}`}
              accessibilityLabel={`${group.exerciseName} bar weight in kilograms`}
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
                    Set {setNumber} · {targetWeight.toLocaleString(undefined, { maximumFractionDigits: 2 })} kg
                  </Text>
                  <Text style={{ color: result.status === "invalid" ? colors.destructive : colors.mutedForeground, fontFamily: "Inter_400Regular", fontSize: 12, marginTop: 2 }}>
                    {result.status === "invalid" ? result.reason === "target-below-bar" ? "Target is lighter than the bar." : "Enter valid bar and set weights."
                      : result.status === "unreachable" ? "No exact balanced setup with this gym’s saved plates."
                        : result.plates.length ? `${result.plates.map((plate) => `${plate.countPerSide} × ${plate.weightKg.toLocaleString(undefined, { maximumFractionDigits: 2 })} kg`).join(" + ")} per side.`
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
  set,
  modality,
  distanceUnit,
  onUpdate,
  onRemove,
  onToggleDone,
  onDoneButtonRef,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  colors,
}: {
  setIndex: number;
  set: WorkoutSet;
  modality: ExerciseModality;
  distanceUnit: "km" | "mi";
  onUpdate: (f: "weight" | "reps" | "duration" | "distance", v: string) => void;
  onRemove: () => void;
  onToggleDone: () => void;
  onDoneButtonRef: (node: any) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={[styles.setRow, set.done && { opacity: 0.5 }]}>
      <Text style={[styles.setNum, { color: colors.mutedForeground }]}>
        {setIndex + 1}
      </Text>
      {isWeightedModality(modality) ? (
        <>
          <TextInput
            style={[
              styles.setInput,
              { backgroundColor: colors.muted, color: colors.foreground },
            ]}
            placeholder="kg"
            placeholderTextColor={colors.mutedForeground}
            value={set.weight}
            onChangeText={(v) => onUpdate("weight", v)}
            keyboardType="numeric"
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
        onPress={onToggleDone}
      >
        <Feather
          name="check"
          size={14}
          color={set.done ? "#fff" : colors.mutedForeground}
        />
      </Pressable>
      <View style={styles.setActions}>
        <Pressable testID={`move-set-${setIndex + 1}-up`} onPress={onMoveUp} disabled={!canMoveUp} accessibilityLabel={`Move set ${setIndex + 1} up`}>
          <Feather name="arrow-up" size={13} color={canMoveUp ? colors.mutedForeground : colors.border} />
        </Pressable>
        <Pressable testID={`move-set-${setIndex + 1}-down`} onPress={onMoveDown} disabled={!canMoveDown} accessibilityLabel={`Move set ${setIndex + 1} down`}>
          <Feather name="arrow-down" size={13} color={canMoveDown ? colors.mutedForeground : colors.border} />
        </Pressable>
        <Pressable testID={`remove-set-${setIndex + 1}`} onPress={onRemove} accessibilityLabel={`Remove set ${setIndex + 1}`}>
          <Feather name="trash-2" size={14} color={colors.mutedForeground} />
        </Pressable>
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
  const selectedRoutine = (routines as any[] | undefined)?.find((routine) => String(routine.id) === routineId);

  const defaultSets = (profile as any)?.defaultSets ?? 3;
  const defaultReps = (profile as any)?.defaultReps ?? 10;
  const defaultRestSeconds = (profile as any)?.defaultRestSeconds ?? 90;
  const distanceUnit = (profile as any)?.unitSystem === "imperial" ? "mi" : "km";

  const [blocks, setBlocks] = useState<ExerciseBlock[]>([]);
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [customExerciseOpen, setCustomExerciseOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gymProfileId, setGymProfileId] = useState<number | null>(null);
  const selectedGymProfile = (gymProfiles ?? []).find((gym) => gym.id === gymProfileId);
  const [restOpen, setRestOpen] = useState(false);
  const [restRemaining, setRestRemaining] = useState(0);
  const restDeadline = useRef<number | null>(null);
  const countdownDingsPlayed = useRef(new Set<number>());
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
    if (routineId && routines && allExercises && !routineLoaded.current) {
      const routine = (routines as any[]).find(
        (r: any) => String(r.id) === routineId
      );
      if (!routine?.exercises) return;
      const preloaded: ExerciseBlock[] = routine.exercises.map((re: any) => {
        const ex = (allExercises as any[]).find(
          (e: any) => e.id === re.exerciseId
        );
        const modality: ExerciseModality = ex?.modality ?? "strength";
        const sets = isWeightedModality(modality) ? (re.sets ?? defaultSets) : Math.max(1, re.sets ?? 1);
        const reps = re.reps ?? defaultReps;
        const distance = re.distanceKm == null
          ? ""
          : String(distanceUnit === "mi" ? re.distanceKm / 1.609344 : re.distanceKm);
        return {
          exerciseId: re.exerciseId,
          exerciseName: ex?.name ?? `Exercise ${re.exerciseId}`,
          modality,
          equipment: ex?.equipment,
          primaryEquipment: ex?.primaryEquipment,
          sets: Array.from({ length: sets }, () => ({
            weight: "",
            reps: String(reps),
            duration: re.durationSeconds ? String(re.durationSeconds / 60) : "",
            distance,
            done: false,
          })),
        };
      });
      setBlocks(preloaded);
      routineLoaded.current = true;
    }
  }, [routineId, routines, allExercises, defaultSets, defaultReps, distanceUnit]);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
  }, []);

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
    if (!wasDone) startRestTimer();
  };

  const moveSet = (blockIdx: number, setIdx: number, direction: -1 | 1) => {
    setBlocks((prev) => {
      const updated = [...prev];
      const sets = [...updated[blockIdx].sets];
      const destination = setIdx + direction;
      if (destination < 0 || destination >= sets.length) return prev;
      [sets[setIdx], sets[destination]] = [sets[destination], sets[setIdx]];
      updated[blockIdx] = { ...updated[blockIdx], sets };
      return updated;
    });
  };

  const removeSet = (blockIdx: number, setIdx: number) => {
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
    setBlocks((prev) => [
      ...prev,
      {
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        modality: exercise.modality ?? "strength",
        equipment: exercise.equipment,
        primaryEquipment: exercise.primaryEquipment,
        sets: Array.from({ length: isWeightedModality(exercise.modality ?? "strength") ? defaultSets : 1 }, () => ({
          weight: "",
          reps: String(defaultReps),
          duration: "",
          distance: "",
          done: false,
        })),
      },
    ]);
    setSearch("");
    setShowSearch(false);
  };

  const handleFinish = async () => {
    const doneSets = blocks.flatMap((block) =>
      block.sets
        .filter((s) => s.done)
        .map((s, index) => ({
          exerciseId: block.exerciseId,
          exerciseName: block.exerciseName,
          setNumber: index + 1,
          modality: block.modality,
          completed: true,
          ...(isWeightedModality(block.modality)
            ? {
                reps: parseInt(s.reps, 10) || 0,
                ...(s.weight.trim() ? { weight: parseFloat(s.weight) } : {}),
              }
            : {
                ...(s.duration.trim()
                  ? { durationSeconds: Math.round(parseFloat(s.duration) * 60) }
                  : {}),
                ...(block.modality === "cardio" && s.distance.trim()
                  ? {
                      distanceKm: parseFloat(s.distance) *
                        (distanceUnit === "mi" ? 1.609344 : 1),
                    }
                  : {}),
              }),
        }))
    );

    if (doneSets.length === 0) {
      Alert.alert(
        "No sets completed",
        "Mark at least one set as done before finishing."
      );
      return;
    }

    setSaving(true);
    try {
      await createWorkout.mutateAsync({
        data: {
          date: new Date().toISOString().slice(0, 10),
          routineId: routineId ? Number(routineId) : undefined,
          gymProfileId: gymProfileId ?? undefined,
          durationMinutes: Math.max(1, Math.round(seconds / 60)),
          notes: !routineId && programName ? `Program: ${programName}` : undefined,
          sets: doneSets,
        },
      });
      queryClient.invalidateQueries({ queryKey: ["/api/workouts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/summary"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/recent-activity"] });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch {
      Alert.alert("Error", "Could not save workout. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const filteredExercises = useMemo(() => {
    const list = (allExercises as any[]) ?? [];
    if (!search) return list.slice(0, 20);
    return list
      .filter((exercise: any) => matchesExerciseSearch(exercise, search))
      .slice(0, 20);
  }, [allExercises, search]);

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

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 120,
          gap: 14,
        }}
        keyboardShouldPersistTaps="handled"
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
              <Pressable
                onPress={() =>
                  setBlocks((prev) => prev.filter((_, i) => i !== blockIdx))
                }
              >
                <Feather name="x" size={18} color={colors.mutedForeground} />
              </Pressable>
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
                {isWeightedModality(block.modality) ? "kg" : "min"}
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
                {isWeightedModality(block.modality) ? "reps" : block.modality === "cardio" ? distanceUnit : ""}
              </Text>
              <View style={{ width: 60 }} />
            </View>

            {block.sets.map((set, setIdx) => (
              <SetRow
                key={setIdx}
                setIndex={setIdx}
                set={set}
                modality={block.modality}
                distanceUnit={distanceUnit}
                onUpdate={(f, v) => updateSet(blockIdx, setIdx, f, v)}
                onRemove={() => removeSet(blockIdx, setIdx)}
                onToggleDone={() => toggleDone(blockIdx, setIdx)}
                onDoneButtonRef={(node) => {
                  const key = `${blockIdx}:${setIdx}`;
                  if (node) doneButtonRefs.current.set(key, node);
                  else doneButtonRefs.current.delete(key);
                }}
                onMoveUp={() => moveSet(blockIdx, setIdx, -1)}
                onMoveDown={() => moveSet(blockIdx, setIdx, 1)}
                canMoveUp={setIdx > 0}
                canMoveDown={setIdx < block.sets.length - 1}
                colors={colors}
              />
            ))}

            {isBarbellEquipment(block.equipment, block.primaryEquipment) && (
              <BarbellPlateSetup group={block} gymProfile={selectedGymProfile} colors={colors} />
            )}

            <Pressable
              style={[styles.addSetBtn, { borderColor: colors.border }]}
              onPress={() => addSet(blockIdx)}
            >
              <Feather name="plus" size={14} color={colors.primary} />
              <Text style={[styles.addSetText, { color: colors.primary }]}>
                Add Set
              </Text>
            </Pressable>
          </View>
        ))}

        <Pressable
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
        </Pressable>
      </ScrollView>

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
              >
                <Text
                  style={[styles.searchItemName, { color: colors.foreground }]}
                >
                  {item.name}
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
                  No matching exercises.
                </Text>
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
  },
  blockName: { fontSize: 16, fontFamily: "Inter_600SemiBold", flex: 1 },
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
  setActions: { flexDirection: "row", alignItems: "center", gap: 8 },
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
    fontSize: 14,
    fontFamily: "Inter_400Regular",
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
  searchItemName: { fontSize: 15, fontFamily: "Inter_500Medium" },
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
