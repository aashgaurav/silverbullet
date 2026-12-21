import { formatTimedHoldDuration, useGetProfile, useListWorkouts } from "@workspace/api-client-react";
import { fromMetricDistance, fromMetricWeight, getDistanceUnit, getWeightUnit, type DistanceUnit, type WeightUnit } from "@workspace/body-composition";
import { MaterialCommunityIcons, Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import React from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import type { ExerciseModality } from "@/components/CustomExerciseModal";
import type { WorkoutSetup } from "@workspace/api-client-react";

const isWeightedModality = (modality?: ExerciseModality) =>
  modality == null || modality === "strength" || modality === "power" || modality === "hypertrophy";

function workoutSetupSummary(setup?: WorkoutSetup | null) {
  if (!setup) return null;
  const results = setup.results ?? [];
  if (setup.type === "strength") return "Strength setup";
  if (setup.type === "emom") {
    const intervalCount = setup.exercises?.length
      ? setup.exercises.reduce((sum, exercise) => sum + (exercise.intervalCount ?? 5), 0)
      : 5;
    return `EMOM · ${results.filter((item) => item.kind === "interval" && item.completed).length}/${intervalCount} intervals`;
  }
  if (setup.type === "amrap" && setup.amrapMode === "reps") {
    const rounds = results.filter((item) => item.kind === "round" && item.completed);
    const intervalCount = setup.exercises?.[0]?.intervalCount ?? 5;
    return `AMRAP Reps · ${rounds.length}/${intervalCount} · ${rounds.reduce((sum, item) => sum + (item.reps ?? 0), 0)} reps`;
  }
  if (setup.type === "amrap") {
    const rounds = new Set(results.filter((item) => item.kind === "round" && item.completed).map((item) => item.index));
    return `AMRAP Rounds · ${rounds.size} rounds · ${Math.round((setup.timeCapSeconds ?? 0) / 60)} min cap`;
  }
  if (setup.type === "ladders") {
    const rungs = results.filter((item) => item.kind === "rung" && item.completed).length;
    const dir = setup.ladderDirection ?? "ascending";
    if (dir === "descending") return `Ladders (Descending) · ${rungs} rungs · ${setup.ladderStartReps ?? "?"} -${setup.ladderIncrement ?? "?"} to ${setup.ladderStopAt ?? "?"}`;
    if (dir === "both") return `Ladders (Up & Down) · ${rungs} rungs · ${setup.ladderStartReps ?? "?"} ±${setup.ladderIncrement ?? "?"} peak ${setup.ladderStopAt ?? "?"}`;
    return `Ladders · ${rungs} rungs · ${setup.ladderStartReps ?? "?"} +${setup.ladderIncrement ?? "?"} to ${setup.ladderStopAt ?? "?"}`;
  }
  const attempts = results.filter((item) => item.kind === "attempt" && item.exerciseId == null && item.elapsedSeconds != null);
  const best = attempts.length ? Math.min(...attempts.map((item) => item.elapsedSeconds!)) : null;
  return `For Time · ${attempts.length} attempts${best === null ? "" : ` · best ${Math.floor(best / 60)}:${String(best % 60).padStart(2, "0")}`}`;
}

function WorkoutCard({
  workout,
  colors,
  weightUnit,
  distanceUnit,
  onPress,
}: {
  workout: any;
  colors: ReturnType<typeof useColors>;
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  onPress: () => void;
}) {
  const date = new Date(workout.date ?? workout.createdAt);
  const label = date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const sets = workout.sets ?? [];
  const exercises = [
    ...new Set(sets.map((s: any) => s.exerciseName).filter(Boolean)),
  ];
  const totalVolume = sets.reduce(
    (acc: number, s: any) => acc + (isWeightedModality(s.modality) ? (s.weight ?? 0) * (s.reps ?? 0) : 0),
    0
  );
  const durationMin = workout.durationMinutes ?? null;
  const cardioSets = sets.filter((set: any) => set.modality === "cardio");
  const timedSets = sets.filter((set: any) => set.modality !== "cardio" && !isWeightedModality(set.modality));
  const timedHoldSets = sets.filter((set: any) => set.modality === "timed");
  const cardioDuration = cardioSets.reduce((total: number, set: any) => total + (set.durationSeconds ?? 0), 0);
  const cardioDistance = cardioSets.reduce((total: number, set: any) => total + (set.distanceKm ?? 0), 0);
  const timedDuration = timedSets.reduce((total: number, set: any) => total + (set.durationSeconds ?? 0), 0);
  const workoutTitle = workout.routineName
    ?? (typeof workout.notes === "string" && workout.notes.startsWith("Program: ") ? workout.notes.slice(9) : "Workout");

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`View ${workoutTitle} workout details`}
      testID={`button-open-workout-${workout.id}`}
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={styles.cardHeader}>
        <View>
          <Text style={[styles.cardTitle, { color: colors.foreground }]}>
            {workoutTitle}
          </Text>
          <Text style={[styles.cardDate, { color: colors.mutedForeground }]}>
            {label}
          </Text>
          {workout.gymProfileName && (
            <View style={styles.gymLabel} testID={`text-workout-gym-${workout.id}`}>
              <Feather name="map-pin" size={12} color={colors.primary} />
              <Text style={[styles.cardDate, { color: colors.mutedForeground }]}>{workout.gymProfileName}</Text>
            </View>
          )}
        </View>
        {durationMin && (
          <View style={[styles.badge, { backgroundColor: colors.muted }]}>
            <Feather name="clock" size={12} color={colors.mutedForeground} />
            <Text style={[styles.badgeText, { color: colors.mutedForeground }]}>
              {durationMin}m
            </Text>
          </View>
        )}
      </View>

      <View style={styles.cardMeta}>
        <View style={styles.metaItem}>
          <MaterialCommunityIcons
            name="dumbbell"
            size={14}
            color={colors.primary}
          />
          <Text style={[styles.metaText, { color: colors.mutedForeground }]}>
            {sets.length} logged entries
          </Text>
        </View>
        {totalVolume > 0 && (
          <View style={styles.metaItem}>
            <Feather name="trending-up" size={14} color={colors.primary} />
            <Text style={[styles.metaText, { color: colors.mutedForeground }]}>
            {fromMetricWeight(totalVolume, weightUnit).toLocaleString()} {weightUnit}
            </Text>
          </View>
        )}
      </View>

      {(cardioSets.length > 0 || timedSets.length > 0) && (
        <Text testID={`text-workout-modality-summary-${workout.id}`} style={[styles.modalitySummary, { color: colors.mutedForeground }]}>
          {[
            cardioSets.length > 0
              ? `Cardio ${cardioDuration > 0 ? `${Math.round(cardioDuration / 60)} min` : ""}${cardioDistance > 0 ? `${cardioDuration > 0 ? " · " : ""}${fromMetricDistance(cardioDistance, distanceUnit).toFixed(1)} ${distanceUnit}` : ""}`
              : "",
            timedSets.length > 0 && timedDuration > 0 ? `Timed/Effort ${Math.round(timedDuration / 60)} min` : "",
          ].filter(Boolean).join(" · ")}
        </Text>
      )}
      {timedHoldSets.length > 0 && (
        <View style={styles.timedHoldDetails} testID={`list-timed-hold-sets-${workout.id}`}>
          {timedHoldSets.map((set: any, index: number) => (
            <Text key={`${set.exerciseId}-${set.setNumber}-${index}`} style={[styles.modalitySummary, { color: colors.mutedForeground }]}>
              {set.exerciseName} · Set {set.setNumber} · {formatTimedHoldDuration(set.durationSeconds ?? 0)}
              {set.weight == null ? " · Bodyweight" : ` · ${fromMetricWeight(set.weight, weightUnit)} ${weightUnit}`}
            </Text>
          ))}
        </View>
      )}
      {(workout.setupSegments?.length ?? 0) > 1
        ? workout.setupSegments.map((segment: any) => (
          <Text key={segment.id} testID={`text-workout-setup-${workout.id}-${segment.id}`} style={[styles.modalitySummary, { color: colors.primary }]}>
            {workoutSetupSummary(segment.setup)}
          </Text>
        ))
        : workoutSetupSummary(workout.setup) && (
          <Text testID={`text-workout-setup-${workout.id}`} style={[styles.modalitySummary, { color: colors.primary }]}>
            {workoutSetupSummary(workout.setup)}
          </Text>
        )}

      {exercises.length > 0 && (
        <View style={styles.exerciseChips}>
          {(exercises as string[]).slice(0, 4).map((name, i) => (
            <View
              key={i}
              style={[styles.chip, { backgroundColor: colors.muted }]}
            >
              <Text
                style={[styles.chipText, { color: colors.mutedForeground }]}
                numberOfLines={1}
              >
                {name}
              </Text>
            </View>
          ))}
          {exercises.length > 4 && (
            <View style={[styles.chip, { backgroundColor: colors.muted }]}>
              <Text
                style={[styles.chipText, { color: colors.mutedForeground }]}
              >
                +{exercises.length - 4}
              </Text>
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}

export default function WorkoutsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { data: workouts, isLoading } = useListWorkouts();
  const { data: profile } = useGetProfile();
  const weightUnit = getWeightUnit(profile);
  const distanceUnit = getDistanceUnit(profile);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 100;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          { paddingTop: topPad + 16, backgroundColor: colors.background },
        ]}
      >
        <View>
          <Text style={[styles.heading, { color: colors.foreground }]}>
            WORKOUTS
          </Text>
          <Text style={[styles.subheading, { color: colors.mutedForeground }]}>
            {(workouts as any[])?.length ?? 0} logged
          </Text>
        </View>
        <Pressable
          style={[styles.newBtn, { backgroundColor: colors.primary }]}
          onPress={() => router.push("/workout-new")}
        >
          <Feather name="plus" size={20} color="#fff" />
        </Pressable>
      </View>

      {isLoading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginTop: 40 }}
        />
      ) : !workouts || (workouts as any[]).length === 0 ? (
        <View style={styles.empty}>
          <MaterialCommunityIcons
            name="dumbbell"
            size={48}
            color={colors.mutedForeground}
          />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            No workouts yet
          </Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Tap + to log your first session
          </Text>
        </View>
      ) : (
        <FlatList
          data={workouts as any[]}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <WorkoutCard
              workout={item}
              colors={colors}
              weightUnit={weightUnit}
              distanceUnit={distanceUnit}
              onPress={() => router.push(`/workout/${item.id}` as any)}
            />
          )}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: bottomPad,
            gap: 12,
          }}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  heading: { fontSize: 28, fontFamily: "Inter_700Bold", letterSpacing: 2 },
  subheading: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  newBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  card: { borderRadius: 12, borderWidth: 1, padding: 16 },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  cardTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  cardDate: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  gymLabel: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  cardMeta: { flexDirection: "row", gap: 16, marginTop: 12 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { fontSize: 13, fontFamily: "Inter_400Regular" },
  exerciseChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  chip: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: 140,
  },
  chipText: { fontSize: 12, fontFamily: "Inter_400Regular" },
  modalitySummary: { fontSize: 12, fontFamily: "Inter_500Medium", marginTop: 10 },
  timedHoldDetails: { gap: 3, marginTop: 6 },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 24,
  },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold" },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
});
