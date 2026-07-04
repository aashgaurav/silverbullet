import {
  useListExercises,
  useCreateWorkout,
  useListRoutines,
  useGetProfile,
} from "@workspace/api-client-react";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";

import { useColors } from "@/hooks/useColors";

type WorkoutSet = { weight: string; reps: string; done: boolean };
type ExerciseBlock = {
  exerciseId: number;
  exerciseName: string;
  sets: WorkoutSet[];
};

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
  onUpdate,
  onRemove,
  onToggleDone,
  colors,
}: {
  setIndex: number;
  set: WorkoutSet;
  onUpdate: (f: "weight" | "reps", v: string) => void;
  onRemove: () => void;
  onToggleDone: () => void;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={[styles.setRow, set.done && { opacity: 0.5 }]}>
      <Text style={[styles.setNum, { color: colors.mutedForeground }]}>
        {setIndex + 1}
      </Text>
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
      <Pressable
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
      <Pressable onPress={onRemove}>
        <Feather name="trash-2" size={14} color={colors.mutedForeground} />
      </Pressable>
    </View>
  );
}

export default function WorkoutNewScreen() {
  const colors = useColors();
  const queryClient = useQueryClient();
  const { routineId } = useLocalSearchParams<{ routineId?: string }>();
  const { seconds, display: timerDisplay } = useTimer();

  const { data: profile } = useGetProfile();
  const { data: allExercises } = useListExercises({});
  const { data: routines } = useListRoutines();
  const createWorkout = useCreateWorkout();

  const defaultSets = (profile as any)?.defaultSets ?? 3;
  const defaultReps = (profile as any)?.defaultReps ?? 10;

  const [blocks, setBlocks] = useState<ExerciseBlock[]>([]);
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (routineId && routines && allExercises) {
      const routine = (routines as any[]).find(
        (r: any) => String(r.id) === routineId
      );
      if (!routine?.exercises) return;
      const preloaded: ExerciseBlock[] = routine.exercises.map((re: any) => {
        const ex = (allExercises as any[]).find(
          (e: any) => e.id === re.exerciseId
        );
        const sets = re.sets ?? defaultSets;
        const reps = re.reps ?? defaultReps;
        return {
          exerciseId: re.exerciseId,
          exerciseName: ex?.name ?? `Exercise ${re.exerciseId}`,
          sets: Array.from({ length: sets }, () => ({
            weight: "",
            reps: String(reps),
            done: false,
          })),
        };
      });
      setBlocks(preloaded);
    }
  }, [routineId, routines, allExercises]);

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
    field: "weight" | "reps",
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
        sets: Array.from({ length: defaultSets }, () => ({
          weight: "",
          reps: String(defaultReps),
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
        .map((s) => ({
          exerciseId: block.exerciseId,
          exerciseName: block.exerciseName,
          weight: parseFloat(s.weight) || 0,
          reps: parseInt(s.reps) || 0,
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
          name: "Workout",
          durationSeconds: seconds,
          sets: doneSets,
        } as any,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/workouts"] });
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
    const q = search.toLowerCase();
    return list
      .filter((e: any) => e.name?.toLowerCase().includes(q))
      .slice(0, 20);
  }, [allExercises, search]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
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
                kg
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
                reps
              </Text>
              <View style={{ width: 60 }} />
            </View>

            {block.sets.map((set, setIdx) => (
              <SetRow
                key={setIdx}
                setIndex={setIdx}
                set={set}
                onUpdate={(f, v) => updateSet(blockIdx, setIdx, f, v)}
                onRemove={() => removeSet(blockIdx, setIdx)}
                onToggleDone={() => toggleDone(blockIdx, setIdx)}
                colors={colors}
              />
            ))}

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
          />
        </View>
      )}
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
});
