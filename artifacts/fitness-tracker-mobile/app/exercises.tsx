import { matchesExerciseSearch, matchesGymEquipment, useListExercises, useListGymProfiles } from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { CustomExerciseModal, modalityLabel } from "@/components/CustomExerciseModal";
import { useColors } from "@/hooks/useColors";

const MUSCLE_GROUPS = [
  "All",
  "chest",
  "back",
  "shoulders",
  "biceps",
  "triceps",
  "legs",
  "core",
  "glutes",
];

const equipmentLabel = (value?: string | null) => {
  if (!value) return value;
  if (["plate", "weight plate"].includes(value.toLowerCase())) return "Weight Plate";
  return value.replace(/\b\w/g, (letter) => letter.toUpperCase());
};

function ExerciseItem({
  exercise,
  colors,
}: {
  exercise: any;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View
      style={[
        styles.item,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={[styles.itemIcon, { backgroundColor: colors.muted }]}>
        <Feather name="zap" size={16} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={[styles.itemName, { color: colors.foreground }]}
          numberOfLines={1}
        >
          {exercise.name}
        </Text>
        <Text
          style={[styles.itemMeta, { color: colors.mutedForeground }]}
          numberOfLines={2}
        >
          {[
            exercise.targetMuscleGroup,
            exercise.primaryExerciseClassification,
            exercise.difficultyLevel,
            equipmentLabel(exercise.primaryEquipment ?? exercise.equipment),
            modalityLabel(exercise.modality ?? "strength"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </View>
    </View>
  );
}

export default function ExercisesScreen() {
  const colors = useColors();
  const [search, setSearch] = useState("");
  const [selectedMuscle, setSelectedMuscle] = useState("All");
  const [gymProfileId, setGymProfileId] = useState<number | null>(null);
  const [customExerciseOpen, setCustomExerciseOpen] = useState(false);
  const { data: gymProfiles } = useListGymProfiles();
  const selectedGymProfile = gymProfiles?.find((gym) => gym.id === gymProfileId);

  const { data: exercises, isLoading } = useListExercises(
    selectedMuscle !== "All" ? { muscleGroup: selectedMuscle } : {}
  );

  const filtered = useMemo(() => {
    const list = (exercises as any[]) ?? [];
    return list
      .filter((exercise: any) => matchesGymEquipment(exercise, selectedGymProfile))
      .filter((exercise: any) => !search || matchesExerciseSearch(exercise, search));
  }, [exercises, search, selectedGymProfile]);

  const bottomPad = Platform.OS === "web" ? 34 : 16;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.searchBar,
          { backgroundColor: colors.input, borderColor: colors.border },
        ]}
      >
        <Feather name="search" size={16} color={colors.mutedForeground} />
        <TextInput
          style={[styles.searchInput, { color: colors.foreground }]}
          placeholder="Search exercises..."
          placeholderTextColor={colors.mutedForeground}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch("")}>
            <Feather name="x" size={16} color={colors.mutedForeground} />
          </Pressable>
        )}
      </View>

      <FlatList
        horizontal
        data={MUSCLE_GROUPS}
        keyExtractor={(item) => item}
        renderItem={({ item }) => (
          <Pressable
            style={[
              styles.filterChip,
              {
                backgroundColor:
                  item === selectedMuscle ? colors.primary : colors.muted,
                borderColor:
                  item === selectedMuscle ? colors.primary : colors.border,
              },
            ]}
            onPress={() => setSelectedMuscle(item)}
          >
            <Text
              style={[
                styles.filterText,
                {
                  color:
                    item === selectedMuscle ? "#fff" : colors.mutedForeground,
                },
              ]}
            >
              {item.charAt(0).toUpperCase() + item.slice(1)}
            </Text>
          </Pressable>
        )}
        contentContainerStyle={styles.filterList}
        showsHorizontalScrollIndicator={false}
      />
      {!!gymProfiles?.length && (
        <FlatList
          horizontal
          data={[{ id: null, name: "All equipment" }, ...gymProfiles.map((gym) => ({ id: gym.id, name: gym.name }))]}
          keyExtractor={(item) => item.id == null ? "all-equipment" : String(item.id)}
          renderItem={({ item }) => {
            const selected = item.id === gymProfileId;
            return (
              <Pressable
                testID={item.id == null ? "select-exercise-gym-all" : `select-exercise-gym-${item.id}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: selected ? colors.primary : colors.muted,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => setGymProfileId(item.id)}
              >
                <Text style={[styles.filterText, { color: selected ? "#fff" : colors.mutedForeground }]}>
                  {item.name}
                </Text>
              </Pressable>
            );
          }}
          contentContainerStyle={styles.filterList}
          showsHorizontalScrollIndicator={false}
        />
      )}

      {isLoading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginTop: 40 }}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <ExerciseItem exercise={item} colors={colors} />
          )}
          contentContainerStyle={{
            padding: 12,
            paddingBottom: bottomPad,
            gap: 8,
          }}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Feather name="search" size={32} color={colors.mutedForeground} />
              <Text
                style={[styles.emptyText, { color: colors.mutedForeground }]}
              >
                {selectedGymProfile
                  ? `No exercises match the equipment at ${selectedGymProfile.name}. Try another gym or show all equipment.`
                  : "No exercises found"}
              </Text>
              {selectedGymProfile && (
                <Pressable
                  testID="clear-exercise-gym-filter"
                  accessibilityRole="button"
                  onPress={() => setGymProfileId(null)}
                  style={[styles.createButton, { backgroundColor: colors.muted, marginBottom: 8 }]}
                >
                  <Text style={[styles.createButtonText, { color: colors.foreground }]}>Show all equipment</Text>
                </Pressable>
              )}
              <Pressable
                testID="add-custom-exercise-from-empty"
                onPress={() => setCustomExerciseOpen(true)}
                style={[styles.createButton, { backgroundColor: colors.primary }]}
              >
                <Feather name="plus" size={15} color="#fff" />
                <Text style={styles.createButtonText}>Create “{search.trim() || "custom"}” exercise</Text>
              </Pressable>
            </View>
          }
        />
      )}
      <CustomExerciseModal
        visible={customExerciseOpen}
        initialName={search.trim()}
        onClose={() => setCustomExerciseOpen(false)}
        onCreated={(exercise) => setSearch(exercise.name)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    margin: 12,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  filterList: { paddingHorizontal: 12, paddingBottom: 8, gap: 8 },
  filterChip: {
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 1,
  },
  filterText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  itemIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  itemName: { fontSize: 15, fontFamily: "Inter_500Medium" },
  itemMeta: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
    textTransform: "capitalize",
  },
  empty: { alignItems: "center", paddingTop: 60, gap: 8, paddingHorizontal: 20 },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  createButton: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, marginTop: 8 },
  createButtonText: { color: "#fff", fontSize: 13, fontFamily: "Inter_600SemiBold" },
});
