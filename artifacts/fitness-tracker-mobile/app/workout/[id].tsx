import {
  getGetDashboardSummaryQueryKey,
  getGetRecentActivityQueryKey,
  getGetWeeklyWorkoutStatsQueryKey,
  getGetWorkoutQueryKey,
  getListWorkoutsQueryKey,
  useGetProfile,
  useGetWorkout,
  useUpdateWorkout,
} from "@workspace/api-client-react";
import type { WorkoutSet } from "@workspace/api-client-react";
import { fromMetricDistance, fromMetricWeight, getDistanceUnit, getWeightUnit } from "@workspace/body-composition";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

const EDIT_WINDOW_MS = 48 * 60 * 60 * 1000;

export default function WorkoutDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const workoutId = Number(rawId);
  const validId = Number.isInteger(workoutId) && workoutId > 0;
  const { data: workout, isLoading, isError } = useGetWorkout(workoutId, {
    query: {
      enabled: validId,
      queryKey: getGetWorkoutQueryKey(workoutId),
    },
  });
  const { data: profile } = useGetProfile();
  const weightUnit = getWeightUnit(profile);
  const distanceUnit = getDistanceUnit(profile);
  const updateWorkout = useUpdateWorkout();
  const [sets, setSets] = useState<WorkoutSet[]>([]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (workout) setSets(workout.sets);
  }, [workout?.id, workout?.createdAt, workout?.sets]);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, []);

  const editAge = workout ? now - new Date(workout.createdAt).getTime() : -1;
  const canEdit = Boolean(workout && editAge >= 0 && editAge < EDIT_WINDOW_MS);
  const exercises = useMemo(() => {
    const grouped = new Map<number, WorkoutSet[]>();
    for (const set of sets) {
      const group = grouped.get(set.exerciseId) ?? [];
      group.push(set);
      grouped.set(set.exerciseId, group);
    }
    return [...grouped.entries()];
  }, [sets]);

  const updateReps = (exerciseId: number, setNumber: number, value: string) => {
    const reps = value === "" ? null : Number(value);
    setSets((current) => current.map((set) =>
      set.exerciseId === exerciseId && set.setNumber === setNumber
        ? { ...set, reps: reps !== null && Number.isFinite(reps) ? Math.floor(reps) : null }
        : set,
    ));
  };

  const changeSetCount = (exerciseId: number, delta: number) => {
    setSets((current) => {
      const exerciseSets = current.filter((set) => set.exerciseId === exerciseId);
      const count = exerciseSets.length;
      if (delta < 0 && count <= 1) return current;
      if (delta > 0 && count >= 100) return current;
      if (delta < 0) {
        const lastSet = exerciseSets.reduce((last, set) => set.setNumber > last.setNumber ? set : last);
        return current.filter((set) => set !== lastSet);
      }
      const template = exerciseSets.reduce((last, set) => set.setNumber > last.setNumber ? set : last);
      return [...current, { ...template, setNumber: count + 1 }];
    });
  };

  const save = () => {
    if (!workout || !canEdit) return;
    updateWorkout.mutate({
      id: workout.id,
      data: {
        sets: sets.map((set) => ({
          exerciseId: set.exerciseId,
          setNumber: set.setNumber,
          reps: set.reps == null ? undefined : set.reps,
          completed: set.completed,
        })),
      },
    }, {
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: getGetWorkoutQueryKey(workout.id) });
        void queryClient.invalidateQueries({ queryKey: getListWorkoutsQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetWeeklyWorkoutStatsQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetRecentActivityQueryKey() });
      },
    });
  };

  const safeTop = Math.max(insets.top, 12);
  if (isLoading) {
    return <View style={[styles.center, { backgroundColor: colors.background }]}><ActivityIndicator color={colors.primary}/></View>;
  }
  if (isError || !workout) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorTitle, { color: colors.foreground }]}>Workout unavailable</Text>
        <Text style={[styles.bodyText, { color: colors.mutedForeground }]}>This workout could not be loaded.</Text>
        <Pressable onPress={() => router.back()} style={[styles.secondaryButton, { borderColor: colors.border }]}>
          <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const title = workout.routineName ?? "Workout";
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[styles.content, { paddingTop: safeTop + 16, paddingBottom: Math.max(insets.bottom, 24) + 24 }]}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable onPress={() => router.back()} style={styles.backLink} testID="button-back-workout-detail">
        <Feather name="arrow-left" size={18} color={colors.primary}/>
        <Text style={[styles.backText, { color: colors.primary }]}>Workout history</Text>
      </Pressable>
      <Text style={[styles.heading, { color: colors.foreground }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
        {new Date(workout.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
        {workout.durationMinutes ? ` · ${workout.durationMinutes} min` : ""}
      </Text>
      {workout.gymProfileName && <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>{workout.gymProfileName}</Text>}
      {(workout.setupSegments?.length ?? 0) > 0 && <View testID="mobile-workout-setup-segments" style={[styles.windowNotice, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.exerciseTitle, { color: colors.foreground }]}>Workout setup segments</Text>
        {workout.setupSegments?.map((segment) => (
          <View key={segment.id} style={{ borderTopWidth: 1, borderTopColor: colors.border, marginTop: 10, paddingTop: 10 }}>
            <Text style={[styles.noticeText, { color: colors.primary }]}>{segment.setup.type === "amrap" ? `AMRAP ${segment.setup.amrapMode === "rounds" ? "Rounds" : "Reps"}` : segment.setup.type.replace("-", " ").toUpperCase()}</Text>
            {!!segment.setup.exercises?.length && <Text style={[styles.mutedSmall, { color: colors.mutedForeground }]}>{segment.setup.exercises.map((exercise) => exercise.exerciseName).join(", ")}</Text>}
            <Text style={[styles.mutedSmall, { color: colors.mutedForeground }]}>
              {segment.setup.results?.length
                ? segment.setup.results.map((result) => `${result.kind} ${result.index}${result.reps == null ? "" : ` · ${result.reps} reps`}${result.elapsedSeconds == null ? "" : ` · ${result.elapsedSeconds}s`}${result.completed === false ? " · incomplete" : ""}`).join(" / ")
                : "No scored results"}
            </Text>
          </View>
        ))}
      </View>}

      <View style={[styles.windowNotice, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.noticeText, { color: colors.mutedForeground }]}>
          {canEdit ? "Set count and reps can be corrected for 48 hours after completion." : "This workout is read-only because the 48-hour correction window has ended."}
        </Text>
      </View>

      {exercises.map(([exerciseId, exerciseSets]) => (
        <View key={exerciseId} style={[styles.exerciseCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.exerciseHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.exerciseTitle, { color: colors.foreground }]}>
                {exerciseSets[0]?.exerciseName ?? `Exercise ${exerciseId}`}
              </Text>
              <Text style={[styles.mutedSmall, { color: colors.mutedForeground }]}>{exerciseSets.length} set{exerciseSets.length === 1 ? "" : "s"}</Text>
            </View>
            {canEdit && (
              <View style={styles.countControls}>
                <Pressable
                  accessibilityLabel={`Remove a set from ${exerciseSets[0]?.exerciseName ?? "exercise"}`}
                  disabled={exerciseSets.length <= 1 || updateWorkout.isPending}
                  onPress={() => changeSetCount(exerciseId, -1)}
                  style={[styles.countButton, { backgroundColor: colors.muted }]}
                  testID={`button-remove-set-${exerciseId}`}
                >
                  <Feather name="minus" size={16} color={colors.foreground}/>
                </Pressable>
                <Pressable
                  accessibilityLabel={`Add a set to ${exerciseSets[0]?.exerciseName ?? "exercise"}`}
                  disabled={exerciseSets.length >= 100 || updateWorkout.isPending}
                  onPress={() => changeSetCount(exerciseId, 1)}
                  style={[styles.countButton, { backgroundColor: colors.muted }]}
                  testID={`button-add-set-${exerciseId}`}
                >
                  <Feather name="plus" size={16} color={colors.foreground}/>
                </Pressable>
              </View>
            )}
          </View>
          <View style={[styles.setHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.columnLabel, { color: colors.mutedForeground }]}>SET</Text>
            <Text style={[styles.columnLabel, { color: colors.mutedForeground }]}>REPS</Text>
            <Text style={[styles.columnLabel, { color: colors.mutedForeground }]}>LOAD / DISTANCE</Text>
          </View>
          {exerciseSets.slice().sort((a, b) => a.setNumber - b.setNumber).map((set) => (
            <View key={`${set.exerciseId}-${set.setNumber}`} style={styles.setRow}>
              <View style={{ flex: 1 }}>
                {set.setupSegmentId && <Text style={[styles.mutedSmall, { color: colors.primary }]}>{workout.setupSegments?.find((segment) => segment.id === set.setupSegmentId)?.setup.type === "amrap"
                  ? `AMRAP ${workout.setupSegments?.find((segment) => segment.id === set.setupSegmentId)?.setup.amrapMode === "rounds" ? "Rounds" : "Reps"}`
                  : workout.setupSegments?.find((segment) => segment.id === set.setupSegmentId)?.setup.type.replace("-", " ")}</Text>}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Text style={[styles.setValue, { color: colors.foreground }]}>{set.setNumber}</Text>
                  {!!set.prTypes?.length && <Feather
                    name="star"
                    size={13}
                    color={colors.primary}
                    accessibilityLabel={set.prTypes.map((type) => type === "top_set_weight" ? "Top set record" : "Exercise volume record").join(" and ")}
                    testID={`workout-set-pr-${exerciseId}-${set.setNumber}`}
                  />}
                </View>
              </View>
              {canEdit ? (
                <TextInput
                  accessibilityLabel={`Reps for set ${set.setNumber}`}
                  keyboardType="number-pad"
                  value={set.reps == null ? "" : String(set.reps)}
                  onChangeText={(value) => updateReps(exerciseId, set.setNumber, value)}
                  editable={!updateWorkout.isPending}
                  placeholder="—"
                  placeholderTextColor={colors.mutedForeground}
                  style={[styles.repInput, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }]}
                  testID={`input-reps-${exerciseId}-${set.setNumber}`}
                />
              ) : (
                <Text style={[styles.setValue, { color: colors.foreground }]}>{set.reps ?? "—"}</Text>
              )}
              <Text style={[styles.setValue, { color: colors.mutedForeground }]}>
                {set.weight != null ? `${fromMetricWeight(set.weight, weightUnit)} ${weightUnit}` : set.distanceKm != null ? `${fromMetricDistance(set.distanceKm, distanceUnit)} ${distanceUnit}` : set.durationSeconds ? `${set.durationSeconds}s` : "—"}
              </Text>
            </View>
          ))}
        </View>
      ))}

      {canEdit && (
        <Pressable
          disabled={updateWorkout.isPending}
          onPress={save}
          style={[styles.saveButton, { backgroundColor: colors.primary, opacity: updateWorkout.isPending ? 0.65 : 1 }]}
          testID="button-save-workout-corrections"
        >
          {updateWorkout.isPending ? <ActivityIndicator color="#fff"/> : <Text style={styles.saveButtonText}>Save corrections</Text>}
        </Pressable>
      )}
      {updateWorkout.isError && <Text style={styles.errorText}>Could not save corrections. The edit window may have ended; reload the workout and try again.</Text>}
      {updateWorkout.isSuccess && <Text style={[styles.successText, { color: colors.primary }]}>Workout corrections saved.</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 10 },
  content: { paddingHorizontal: 16, gap: 12 },
  backLink: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start" },
  backText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  heading: { fontSize: 26, fontFamily: "Inter_700Bold", marginTop: 8 },
  subtitle: { fontSize: 13, fontFamily: "Inter_400Regular" },
  windowNotice: { padding: 14, borderRadius: 10, borderWidth: 1, marginVertical: 4 },
  noticeText: { fontSize: 13, lineHeight: 19, fontFamily: "Inter_400Regular" },
  exerciseCard: { padding: 14, borderRadius: 12, borderWidth: 1, marginBottom: 2 },
  exerciseHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  exerciseTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  mutedSmall: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 3 },
  countControls: { flexDirection: "row", gap: 8 },
  countButton: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  setHeader: { flexDirection: "row", paddingVertical: 10, marginTop: 10, borderBottomWidth: 1 },
  columnLabel: { flex: 1, fontSize: 10, letterSpacing: 1, fontFamily: "Inter_600SemiBold" },
  setRow: { flexDirection: "row", alignItems: "center", minHeight: 42, paddingVertical: 4 },
  setValue: { flex: 1, fontSize: 14, fontFamily: "Inter_500Medium" },
  repInput: { flex: 1, height: 34, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, fontSize: 14, fontFamily: "Inter_500Medium" },
  saveButton: { minHeight: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", marginTop: 4 },
  saveButtonText: { color: "#fff", fontSize: 14, fontFamily: "Inter_700Bold" },
  secondaryButton: { borderWidth: 1, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20, marginTop: 8 },
  secondaryButtonText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  errorTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  bodyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  errorText: { color: "#b42318", fontSize: 13, fontFamily: "Inter_500Medium", textAlign: "center" },
  successText: { fontSize: 13, fontFamily: "Inter_600SemiBold", textAlign: "center" },
});
