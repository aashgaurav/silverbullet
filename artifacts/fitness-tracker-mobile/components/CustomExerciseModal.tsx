import { getListExercisesQueryKey, useCreateExercise } from "@workspace/api-client-react";
import type { ExerciseInput } from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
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

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { useColors } from "@/hooks/useColors";

export type ExerciseModality =
  | "strength" | "power" | "cardio" | "hypertrophy" | "yoga" | "stretching"
  | "hiit" | "amrap" | "emom" | "ladders" | "for-time" | "timed";

const MUSCLE_GROUPS = [
  "chest", "back", "shoulders", "biceps", "triceps", "forearms",
  "quadriceps", "hamstrings", "glutes", "calves", "core",
];

const EQUIPMENT_OPTIONS = [
  "Bodyweight", "Barbell", "Dumbbell", "Kettlebell", "Machine",
  "Cable", "Resistance Band", "Weight Plate", "Landmine", "Foam Roller",
  "Mini band/Glute loop", "Heavy Bag", "Double-ended Bag", "Cardio", "Other",
];

const MODALITIES: { value: ExerciseInput["modality"]; label: string }[] = [
  { value: "strength", label: "Strength" },
  { value: "power", label: "Power" },
  { value: "cardio", label: "Cardio" },
  { value: "hypertrophy", label: "Hypertrophy" },
  { value: "yoga", label: "Yoga" },
  { value: "stretching", label: "Stretching" },
  { value: "hiit", label: "HIIT" },
  { value: "timed", label: "Timed Hold" },
];
const CATEGORY_OPTIONS = ["compound", "isolation", "cardio", "mobility", "timed/effort"];
const defaultCategoryForModality = (value: string) => {
  if (value === "cardio") return "cardio";
  if (value === "yoga" || value === "stretching") return "mobility";
  if (["hiit", "amrap", "emom", "for-time", "timed"].includes(value)) return "timed/effort";
  return "compound";
};
const LEGACY_MODALITY_LABELS: Record<string, string> = {
  amrap: "AMRAP · legacy",
  emom: "EMOM · legacy",
  ladders: "Ladders · legacy",
  "for-time": "For Time · legacy",
};
export const modalityLabel = (value: ExerciseModality) =>
  MODALITIES.find((item) => item.value === value)?.label ?? LEGACY_MODALITY_LABELS[value] ?? value;

type CreatedExercise = {
  id: number;
  name: string;
  muscleGroup: string;
  modality: ExerciseModality;
  secondaryMuscles: string[];
  category: string;
  equipment?: string | null;
};

export function CustomExerciseModal({
  visible,
  initialName = "",
  onClose,
  onCreated,
}: {
  visible: boolean;
  initialName?: string;
  onClose: () => void;
  onCreated?: (exercise: CreatedExercise) => void;
}) {
  const colors = useColors();
  const queryClient = useQueryClient();
  const createExercise = useCreateExercise();
  const [name, setName] = useState(initialName);
  const [modality, setModality] = useState<ExerciseInput["modality"]>("strength");
  const [category, setCategory] = useState("compound");
  const [muscleGroup, setMuscleGroup] = useState("chest");
  const [secondaryMuscles, setSecondaryMuscles] = useState<string[]>([]);
  const [equipment, setEquipment] = useState("Bodyweight");
  const [error, setError] = useState("");

  useEffect(() => {
    if (visible) {
      setName(initialName);
      setError("");
    }
  }, [visible, initialName]);

  const toggleSecondaryMuscle = (muscle: string) => {
    setSecondaryMuscles((current) =>
      current.includes(muscle)
        ? current.filter((item) => item !== muscle)
        : [...current, muscle],
    );
  };

  const saveExercise = async () => {
    if (!name.trim()) {
      setError("Enter an exercise name.");
      return;
    }
    if (!muscleGroup) {
      setError("Choose a primary muscle.");
      return;
    }

    setError("");
    try {
      const exercise = await createExercise.mutateAsync({
        data: {
          name: name.trim(),
          muscleGroup,
          category,
          modality,
          secondaryMuscles,
          equipment,
        },
      });
      await queryClient.invalidateQueries({ queryKey: getListExercisesQueryKey() });
      onCreated?.(exercise as CreatedExercise);
      onClose();
    } catch {
      setError("Could not save this exercise. Check your connection and try again.");
    }
  };

  const Choice = ({
    label,
    selected,
    onPress,
    testID,
  }: {
    label: string;
    selected: boolean;
    onPress: () => void;
    testID: string;
  }) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.choice,
        {
          backgroundColor: selected ? colors.primary : colors.muted,
          borderColor: selected ? colors.primary : colors.border,
        },
      ]}
    >
      <Text style={[styles.choiceText, { color: selected ? "#fff" : colors.foreground }]}>
        {label}
      </Text>
    </Pressable>
  );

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
            <Text style={[styles.title, { color: colors.foreground }]}>Custom exercise</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Save it once, then use it in any workout.
            </Text>
          </View>
          <Pressable testID="close-custom-exercise" onPress={onClose} accessibilityLabel="Close custom exercise form">
            <Feather name="x" size={22} color={colors.mutedForeground} />
          </Pressable>
        </View>

        <KeyboardAwareScrollViewCompat
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          bottomOffset={24}
        >
          <Text style={[styles.label, { color: colors.mutedForeground }]}>Exercise name</Text>
          <TextInput
            testID="custom-exercise-name"
            accessibilityLabel="Exercise name"
            autoCapitalize="words"
            value={name}
            onChangeText={setName}
            placeholder="e.g. Incline dumbbell press"
            placeholderTextColor={colors.mutedForeground}
            style={[styles.input, { backgroundColor: colors.input, borderColor: colors.border, color: colors.foreground }]}
          />

          <Text style={[styles.label, { color: colors.mutedForeground }]}>Modality</Text>
          <View style={styles.choices}>
            {MODALITIES.map((item) => (
              <Choice
                key={item.value}
                testID={`exercise-modality-${item.value}`}
                label={item.label}
                selected={modality === item.value}
                onPress={() => { const nextModality = item.value ?? "strength"; setModality(nextModality); setCategory(defaultCategoryForModality(nextModality)); }}
              />
            ))}
          </View>

          <Text style={[styles.label, { color: colors.mutedForeground }]}>Category</Text>
          <View style={styles.choices}>
            {CATEGORY_OPTIONS.map((item) => (
              <Choice
                key={item}
                testID={`exercise-category-${item}`}
                label={item === "timed/effort" ? "Timed/Effort" : item.charAt(0).toUpperCase() + item.slice(1)}
                selected={category === item}
                onPress={() => setCategory(item)}
              />
            ))}
          </View>

          <Text style={[styles.label, { color: colors.mutedForeground }]}>Primary muscle</Text>
          <View style={styles.choices}>
            {MUSCLE_GROUPS.map((muscle) => (
              <Choice
                key={muscle}
                testID={`primary-muscle-${muscle}`}
                label={muscle}
                selected={muscleGroup === muscle}
                onPress={() => setMuscleGroup(muscle)}
              />
            ))}
          </View>

          <Text style={[styles.label, { color: colors.mutedForeground }]}>Secondary muscles</Text>
          <View style={styles.choices}>
            {MUSCLE_GROUPS.filter((muscle) => muscle !== muscleGroup).map((muscle) => (
              <Choice
                key={muscle}
                testID={`secondary-muscle-${muscle}`}
                label={muscle}
                selected={secondaryMuscles.includes(muscle)}
                onPress={() => toggleSecondaryMuscle(muscle)}
              />
            ))}
          </View>

          <Text style={[styles.label, { color: colors.mutedForeground }]}>Equipment</Text>
          <View style={styles.choices}>
            {EQUIPMENT_OPTIONS.map((item) => (
              <Choice
                key={item}
                testID={`exercise-equipment-${item.toLowerCase().replaceAll(" ", "-")}`}
                label={item}
                selected={equipment === item}
                onPress={() => setEquipment(item)}
              />
            ))}
          </View>

          {error ? (
            <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive }]}>
              {error}
            </Text>
          ) : null}
          <Pressable
            testID="save-custom-exercise"
            onPress={saveExercise}
            disabled={createExercise.isPending}
            style={[styles.saveButton, { backgroundColor: colors.primary, opacity: createExercise.isPending ? 0.7 : 1 }]}
          >
            {createExercise.isPending
              ? <ActivityIndicator color="#fff" />
              : <Text style={styles.saveText}>Save exercise</Text>}
          </Pressable>
        </KeyboardAwareScrollViewCompat>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 20, fontFamily: "Inter_700Bold" },
  subtitle: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 3 },
  scroll: { flex: 1 },
  content: { padding: 20, paddingBottom: 36, gap: 10 },
  label: { fontSize: 12, fontFamily: "Inter_600SemiBold", marginTop: 8, textTransform: "uppercase", letterSpacing: 0.5 },
  input: { minHeight: 46, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 15, fontFamily: "Inter_400Regular" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  choice: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 11, paddingVertical: 7 },
  choiceText: { fontSize: 12, fontFamily: "Inter_500Medium", textTransform: "capitalize" },
  error: { fontSize: 13, fontFamily: "Inter_500Medium" },
  saveButton: { minHeight: 48, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 8 },
  saveText: { color: "#fff", fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
