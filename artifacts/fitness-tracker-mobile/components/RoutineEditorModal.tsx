import {
  getListRoutinesQueryKey,
  matchesExerciseSearch,
  formatExercisePickerName,
  useCreateRoutine,
  useGetProfile,
  useListExercises,
  useUpdateRoutine,
} from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";

import { CustomExerciseModal, modalityLabel, type ExerciseModality } from "@/components/CustomExerciseModal";
import { fromMetricDistance, fromMetricWeight, getDistanceUnit, getWeightUnit, toMetricDistance, toMetricWeight } from "@workspace/body-composition";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { useColors } from "@/hooks/useColors";

type RoutineExercise = {
  exerciseId: number;
  exerciseName: string;
  modality: ExerciseModality;
  sets: string;
  reps: string;
  weight: string;
  duration: string;
  distance: string;
};
const isWeightedModality = (modality: ExerciseModality) =>
  modality === "strength" || modality === "power" || modality === "hypertrophy";

type RoutineRecord = {
  id: number;
  programId?: number | null;
  name: string;
  dayOfWeek?: string | null;
  exercises: Array<{
    exerciseId: number;
    exerciseName: string;
    sets: number;
    reps?: string | null;
    weight?: number | null;
    durationSeconds?: number | null;
    distanceKm?: number | null;
  }>;
};

export function RoutineEditorModal({
  visible,
  programId,
  routine,
  onClose,
}: {
  visible: boolean;
  programId: number;
  routine?: RoutineRecord | null;
  onClose: () => void;
}) {
  const colors = useColors();
  const queryClient = useQueryClient();
  const createRoutine = useCreateRoutine();
  const updateRoutine = useUpdateRoutine();
  const { data: exercises } = useListExercises({});
  const { data: profile } = useGetProfile();
  const weightUnit = getWeightUnit(profile);
  const distanceUnit = getDistanceUnit(profile);
  const [name, setName] = useState("");
  const [dayOfWeek, setDayOfWeek] = useState("");
  const [routineExercises, setRoutineExercises] = useState<RoutineExercise[]>([]);
  const [search, setSearch] = useState("");
  const [customExerciseOpen, setCustomExerciseOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible) return;
    setName(routine?.name ?? "");
    setDayOfWeek(routine?.dayOfWeek ?? "");
    setSearch("");
    setError("");
    const exerciseList = (exercises as any[] | undefined) ?? [];
    setRoutineExercises((routine?.exercises ?? []).map((item) => {
      const exercise = exerciseList.find((candidate) => candidate.id === item.exerciseId);
      const modality: ExerciseModality = exercise?.modality ?? "strength";
      return {
        exerciseId: item.exerciseId,
        exerciseName: exercise?.name ?? item.exerciseName,
        modality,
        sets: String(isWeightedModality(modality) ? item.sets ?? 3 : 1),
        reps: item.reps ?? "10",
        weight: item.weight == null ? "" : String(fromMetricWeight(item.weight, weightUnit)),
        duration: item.durationSeconds == null ? "" : String(item.durationSeconds / 60),
        distance: item.distanceKm == null ? "" : String(fromMetricDistance(item.distanceKm, distanceUnit)),
      };
    }));
  }, [visible, routine, exercises, weightUnit, distanceUnit]);

  const filteredExercises = useMemo(() => {
    const query = search.trim();
    return ((exercises as any[]) ?? [])
      .filter((exercise) => matchesExerciseSearch(exercise, query))
      .slice(0, 8);
  }, [exercises, search]);

  const addExercise = (exercise: any) => {
    setRoutineExercises((current) => [
      ...current,
      {
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        modality: exercise.modality ?? "strength",
        sets: isWeightedModality(exercise.modality ?? "strength") ? "3" : "1",
        reps: "10",
        weight: "",
        duration: "",
        distance: "",
      },
    ]);
    setSearch("");
    setCustomExerciseOpen(false);
  };

  const updateExercise = (index: number, field: keyof RoutineExercise, value: string) => {
    setRoutineExercises((current) => current.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [field]: value } : item,
    ));
  };

  const save = async () => {
    if (!name.trim()) {
      setError("Enter a routine name.");
      return;
    }
    setError("");
    const inputExercises = routineExercises.map((item, index) => ({
      exerciseId: item.exerciseId,
      sets: isWeightedModality(item.modality) ? Math.max(1, Number.parseInt(item.sets, 10) || 1) : 1,
      order: index,
      ...(isWeightedModality(item.modality)
        ? {
            reps: item.reps || "10",
            ...(item.weight.trim() ? { weight: toMetricWeight(Number(item.weight), weightUnit) } : {}),
          }
        : {
            ...(item.duration.trim()
              ? { durationSeconds: Math.max(0, Math.round(Number(item.duration) * 60)) }
              : {}),
            ...(item.modality === "cardio" && item.distance.trim()
              ? { distanceKm: toMetricDistance(Math.max(0, Number(item.distance)), distanceUnit) }
              : {}),
          }),
    }));

    try {
      if (routine) {
        await updateRoutine.mutateAsync({
          id: routine.id,
          data: {
            name: name.trim(),
            ...(dayOfWeek.trim() ? { dayOfWeek: dayOfWeek.trim() } : {}),
            exercises: inputExercises,
          },
        });
      } else {
        await createRoutine.mutateAsync({
          data: {
            programId,
            name: name.trim(),
            ...(dayOfWeek.trim() ? { dayOfWeek: dayOfWeek.trim() } : {}),
            exercises: inputExercises,
          },
        });
      }
      await queryClient.invalidateQueries({ queryKey: getListRoutinesQueryKey() });
      await queryClient.invalidateQueries({ queryKey: ["/api/programs"] });
      onClose();
    } catch {
      setError("Could not save the routine. Check your connection and try again.");
    }
  };

  const isSaving = createRoutine.isPending || updateRoutine.isPending;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <View>
            <Text style={[styles.title, { color: colors.foreground }]}>
              {routine ? "Edit routine" : "New routine"}
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Add exercises and modality-specific targets.
            </Text>
          </View>
          <Pressable testID="close-routine-editor" onPress={onClose} accessibilityLabel="Close routine editor">
            <Feather name="x" size={22} color={colors.mutedForeground} />
          </Pressable>
        </View>

        <KeyboardAwareScrollViewCompat
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          bottomOffset={24}
        >
          <Text style={[styles.label, { color: colors.mutedForeground }]}>Routine name</Text>
          <TextInput
            testID="routine-name-input"
            value={name}
            onChangeText={setName}
            placeholder="Push, Pull, or Legs"
            placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
          />
          <Text style={[styles.label, { color: colors.mutedForeground }]}>Training day</Text>
          <TextInput
            testID="routine-day-input"
            value={dayOfWeek}
            onChangeText={setDayOfWeek}
            placeholder="Monday"
            placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
          />

          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Exercises</Text>
          <View style={[styles.searchBar, { backgroundColor: colors.input, borderColor: colors.border }]}>
            <Feather name="search" size={15} color={colors.mutedForeground} />
            <TextInput
              testID="routine-exercise-search"
              value={search}
              onChangeText={setSearch}
              placeholder="Search exercise library"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.searchInput, { color: colors.foreground }]}
            />
          </View>
          {filteredExercises.slice(0, search ? 8 : 4).map((exercise: any) => (
            <Pressable
              key={exercise.id}
              testID={`routine-add-exercise-${exercise.id}`}
              onPress={() => addExercise(exercise)}
              accessibilityRole="button"
              accessibilityLabel={`Add ${exercise.name}`}
              style={[styles.exerciseResult, { borderBottomColor: colors.border }]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.exerciseName, { color: colors.foreground }]}>{formatExercisePickerName(exercise.name)}</Text>
                <Text style={[styles.exerciseMeta, { color: colors.mutedForeground }]}>
                  {exercise.muscleGroup} · {modalityLabel(exercise.modality ?? "strength")}
                </Text>
              </View>
              <Feather name="plus-circle" size={19} color={colors.primary} />
            </Pressable>
          ))}
          <Pressable
            testID="routine-create-custom-exercise"
            onPress={() => setCustomExerciseOpen(true)}
            style={[styles.createExerciseButton, { borderColor: colors.primary }]}
          >
            <Feather name="plus" size={15} color={colors.primary} />
            <Text style={[styles.createExerciseText, { color: colors.primary }]}>Create custom exercise</Text>
          </Pressable>

          {routineExercises.map((exercise, index) => (
            <View key={`${exercise.exerciseId}-${index}`} style={[styles.exerciseCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.exerciseCardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.exerciseName, { color: colors.foreground }]}>{exercise.exerciseName}</Text>
                  <Text style={[styles.exerciseMeta, { color: colors.mutedForeground }]}>{modalityLabel(exercise.modality ?? "strength")}</Text>
                </View>
                <Pressable
                  testID={`routine-remove-exercise-${index}`}
                  onPress={() => setRoutineExercises((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  accessibilityLabel={`Remove ${exercise.exerciseName}`}
                >
                  <Feather name="trash-2" size={16} color={colors.mutedForeground} />
                </Pressable>
              </View>
              <View style={styles.targetRow}>
                {isWeightedModality(exercise.modality) ? (
                  <>
                    <View style={styles.targetField}>
                      <Text style={[styles.targetLabel, { color: colors.mutedForeground }]}>Sets</Text>
                      <TextInput
                        testID={`routine-exercise-${index}-sets`}
                        value={exercise.sets}
                        onChangeText={(value) => updateExercise(index, "sets", value)}
                        keyboardType="number-pad"
                        style={[styles.smallInput, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
                      />
                    </View>
                    <View style={styles.targetField}>
                      <Text style={[styles.targetLabel, { color: colors.mutedForeground }]}>Reps</Text>
                      <TextInput
                        testID={`routine-exercise-${index}-reps`}
                        value={exercise.reps}
                        onChangeText={(value) => updateExercise(index, "reps", value)}
                        keyboardType="number-pad"
                        style={[styles.smallInput, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
                      />
                    </View>
                    <View style={styles.targetField}>
                      <Text style={[styles.targetLabel, { color: colors.mutedForeground }]}>Weight</Text>
                      <TextInput
                        testID={`routine-exercise-${index}-weight`}
                        value={exercise.weight}
                        onChangeText={(value) => updateExercise(index, "weight", value)}
                        keyboardType="decimal-pad"
                        placeholder={weightUnit}
                        placeholderTextColor={colors.mutedForeground}
                        style={[styles.smallInput, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
                      />
                    </View>
                  </>
                ) : (
                  <>
                    <View style={styles.targetField}>
                      <Text style={[styles.targetLabel, { color: colors.mutedForeground }]}>Duration (min)</Text>
                      <TextInput
                        testID={`routine-exercise-${index}-duration`}
                        value={exercise.duration}
                        onChangeText={(value) => updateExercise(index, "duration", value)}
                        keyboardType="decimal-pad"
                        placeholder="Optional"
                        placeholderTextColor={colors.mutedForeground}
                        style={[styles.smallInput, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
                      />
                    </View>
                    {exercise.modality === "cardio" && (
                      <View style={styles.targetField}>
                        <Text style={[styles.targetLabel, { color: colors.mutedForeground }]}>Distance ({distanceUnit})</Text>
                        <TextInput
                          testID={`routine-exercise-${index}-distance`}
                          value={exercise.distance}
                          onChangeText={(value) => updateExercise(index, "distance", value)}
                          keyboardType="decimal-pad"
                          placeholder="Optional"
                          placeholderTextColor={colors.mutedForeground}
                          style={[styles.smallInput, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
                        />
                      </View>
                    )}
                  </>
                )}
              </View>
            </View>
          ))}

          {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive }]}>{error}</Text> : null}
          <Pressable
            testID="save-routine"
            onPress={save}
            disabled={isSaving}
            style={[styles.saveButton, { backgroundColor: colors.primary, opacity: isSaving ? 0.7 : 1 }]}
          >
            {isSaving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Save routine</Text>}
          </Pressable>
        </KeyboardAwareScrollViewCompat>
        <CustomExerciseModal
          visible={customExerciseOpen}
          initialName={search.trim()}
          onClose={() => setCustomExerciseOpen(false)}
          onCreated={addExercise}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 20, fontFamily: "Inter_700Bold" },
  subtitle: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 3 },
  scroll: { flex: 1 },
  content: { padding: 18, paddingBottom: 34, gap: 9 },
  label: { fontSize: 12, fontFamily: "Inter_600SemiBold", marginTop: 5, textTransform: "uppercase", letterSpacing: 0.5 },
  input: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15, fontFamily: "Inter_400Regular" },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold", marginTop: 10 },
  searchBar: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12 },
  searchInput: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular" },
  exerciseResult: { minHeight: 49, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  exerciseName: { flexShrink: 1, fontSize: 14, fontFamily: "Inter_600SemiBold", textTransform: "capitalize" },
  exerciseMeta: { fontSize: 12, fontFamily: "Inter_400Regular", textTransform: "capitalize", marginTop: 2 },
  createExerciseButton: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderWidth: 1, borderStyle: "dashed", borderRadius: 10, marginBottom: 4 },
  createExerciseText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  exerciseCard: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 9, marginTop: 5 },
  exerciseCardHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  targetRow: { flexDirection: "row", gap: 8 },
  targetField: { flex: 1, gap: 5 },
  targetLabel: { fontSize: 10, fontFamily: "Inter_600SemiBold", textTransform: "uppercase" },
  smallInput: { minHeight: 38, borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, fontSize: 13, textAlign: "center" },
  error: { fontSize: 13, fontFamily: "Inter_500Medium" },
  saveButton: { minHeight: 48, borderRadius: 12, justifyContent: "center", alignItems: "center", marginTop: 10 },
  saveText: { color: "#fff", fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
