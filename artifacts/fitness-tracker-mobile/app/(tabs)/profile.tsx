import { useGetProfile, useUpdateProfile } from "@workspace/api-client-react";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";

import { useColors } from "@/hooks/useColors";

function NavRow({
  label,
  subtitle,
  icon,
  onPress,
  colors,
}: {
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  onPress?: () => void;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.navRow,
        { opacity: pressed ? 0.7 : 1, borderTopColor: colors.border },
      ]}
      onPress={onPress}
    >
      <View style={[styles.navIcon, { backgroundColor: colors.muted }]}>
        {icon}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.navLabel, { color: colors.foreground }]}>
          {label}
        </Text>
        {subtitle && (
          <Text style={[styles.navSub, { color: colors.mutedForeground }]}>
            {subtitle}
          </Text>
        )}
      </View>
      <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
    </Pressable>
  );
}

function WorkoutDefaults({
  profile,
  colors,
}: {
  profile: { defaultSets?: number | null; defaultReps?: number | null; defaultRestSeconds?: number | null };
  colors: ReturnType<typeof useColors>;
}) {
  const queryClient = useQueryClient();
  const updateProfile = useUpdateProfile();
  const [sets, setSets] = useState(String(profile.defaultSets ?? 3));
  const [reps, setReps] = useState(String(profile.defaultReps ?? 10));
  const [restSeconds, setRestSeconds] = useState(String(profile.defaultRestSeconds ?? 90));
  const [saved, setSaved] = useState(false);

  const save = () => {
    updateProfile.mutate({
      data: {
        defaultSets: Math.max(1, Math.min(20, parseInt(sets, 10) || 3)),
        defaultReps: Math.max(1, Math.min(100, parseInt(reps, 10) || 10)),
        defaultRestSeconds: Math.max(15, Math.min(900, parseInt(restSeconds, 10) || 90)),
      },
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/profile"] });
        setSaved(true);
        setTimeout(() => setSaved(false), 1200);
      },
    });
  };

  return (
    <View style={[styles.defaultsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Workout Defaults</Text>
      <Text style={[styles.defaultsHint, { color: colors.mutedForeground }]}>
        New exercises use these values. Rest changes by 15 seconds during workouts.
      </Text>
      <View style={styles.defaultsGrid}>
        {[
          { label: "Sets", value: sets, setValue: setSets },
          { label: "Reps", value: reps, setValue: setReps },
          { label: "Rest · sec", value: restSeconds, setValue: setRestSeconds },
        ].map((field) => (
          <View key={field.label} style={styles.defaultField}>
            <Text style={[styles.defaultLabel, { color: colors.mutedForeground }]}>{field.label}</Text>
            <TextInput
              testID={`default-${field.label.toLowerCase().replaceAll(" · ", "-")}`}
              accessibilityLabel={`Default ${field.label}`}
              style={[styles.defaultInput, { backgroundColor: colors.muted, color: colors.foreground }]}
              value={field.value}
              onChangeText={field.setValue}
              keyboardType="number-pad"
              selectTextOnFocus
            />
          </View>
        ))}
      </View>
      <Pressable
        testID="save-workout-defaults"
        style={[styles.saveDefaults, { backgroundColor: colors.primary, opacity: updateProfile.isPending ? 0.65 : 1 }]}
        onPress={save}
        disabled={updateProfile.isPending}
      >
        <Text style={styles.saveDefaultsText}>{saved ? "Saved" : updateProfile.isPending ? "Saving…" : "Save defaults"}</Text>
      </Pressable>
    </View>
  );
}

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { data: profile, isLoading } = useGetProfile();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 100;

  const p: any = profile ?? {};

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.background }]}
      contentContainerStyle={{
        paddingTop: topPad + 16,
        paddingBottom: bottomPad,
        paddingHorizontal: 16,
      }}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.heading, { color: colors.foreground }]}>
        PROFILE
      </Text>

      {isLoading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginTop: 24 }}
        />
      ) : (
        <>
          <View
            style={[
              styles.avatarCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.avatar, { backgroundColor: colors.primary }]}>
              <Text style={styles.avatarText}>
                {(p.name ?? p.username ?? "U").charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: colors.foreground }]}>
                {p.name ?? "Athlete"}
              </Text>
              {p.age && (
                <Text
                  style={[styles.nameDetail, { color: colors.mutedForeground }]}
                >
                  {p.age} years old{p.height ? ` · ${p.height} cm` : ""}
                </Text>
              )}
            </View>
          </View>

          <View
            style={[
              styles.goalsCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Daily Goals
            </Text>
            <View style={styles.goalsGrid}>
              <View
                style={[styles.goalItem, { backgroundColor: colors.muted }]}
              >
                <MaterialCommunityIcons
                  name="fire"
                  size={20}
                  color={colors.primary}
                />
                <Text style={[styles.goalNum, { color: colors.foreground }]}>
                  {p.dailyCalorieGoal ?? p.calorieGoal ?? "—"}
                </Text>
                <Text
                  style={[styles.goalLabel, { color: colors.mutedForeground }]}
                >
                  kcal
                </Text>
              </View>
              <View
                style={[styles.goalItem, { backgroundColor: colors.muted }]}
              >
                <MaterialCommunityIcons
                  name="food-steak"
                  size={20}
                  color="#3b82f6"
                />
                <Text style={[styles.goalNum, { color: colors.foreground }]}>
                  {p.dailyProteinGoal ?? p.proteinGoal ?? "—"}
                </Text>
                <Text
                  style={[styles.goalLabel, { color: colors.mutedForeground }]}
                >
                  protein g
                </Text>
              </View>
              <View
                style={[styles.goalItem, { backgroundColor: colors.muted }]}
              >
                <MaterialCommunityIcons
                  name="dumbbell"
                  size={20}
                  color="#10b981"
                />
                <Text style={[styles.goalNum, { color: colors.foreground }]}>
                  {p.defaultSets ?? 3}×{p.defaultReps ?? 10}
                </Text>
                <Text
                  style={[styles.goalLabel, { color: colors.mutedForeground }]}
                >
                  default sets
                </Text>
              </View>
            </View>
          </View>

          <WorkoutDefaults profile={p} colors={colors} />

          <View
            style={[
              styles.navCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              Quick Links
            </Text>
            <NavRow
              label="Programs"
              subtitle="Training plans & routines"
              icon={
                <MaterialCommunityIcons
                  name="calendar-check"
                  size={18}
                  color={colors.primary}
                />
              }
              onPress={() => router.push("/programs")}
              colors={colors}
            />
            <NavRow
              label="Exercise Library"
              subtitle="511 exercises"
              icon={
                <Feather name="book-open" size={18} color={colors.primary} />
              }
              onPress={() => router.push("/exercises")}
              colors={colors}
            />
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  heading: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    letterSpacing: 2,
    marginBottom: 16,
  },
  avatarCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 24, fontFamily: "Inter_700Bold", color: "#fff" },
  name: { fontSize: 18, fontFamily: "Inter_600SemiBold" },
  nameDetail: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  goalsCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  defaultsCard: { borderRadius: 12, borderWidth: 1, padding: 16, marginBottom: 14 },
  defaultsHint: { fontSize: 12, lineHeight: 18, fontFamily: "Inter_400Regular", marginTop: -4, marginBottom: 14 },
  defaultsGrid: { flexDirection: "row", gap: 8 },
  defaultField: { flex: 1, gap: 6 },
  defaultLabel: { fontSize: 10, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  defaultInput: { minHeight: 42, borderRadius: 9, paddingHorizontal: 8, textAlign: "center", fontSize: 16, fontFamily: "Inter_600SemiBold" },
  saveDefaults: { minHeight: 42, borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: 14 },
  saveDefaultsText: { color: "#fff", fontSize: 14, fontFamily: "Inter_600SemiBold" },
  sectionTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 12,
  },
  goalsGrid: { flexDirection: "row", gap: 10 },
  goalItem: {
    flex: 1,
    borderRadius: 10,
    padding: 12,
    alignItems: "center",
    gap: 4,
  },
  goalNum: { fontSize: 18, fontFamily: "Inter_700Bold" },
  goalLabel: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  navCard: { borderRadius: 12, borderWidth: 1, padding: 16 },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  navIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  navLabel: { fontSize: 15, fontFamily: "Inter_500Medium" },
  navSub: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 1 },
});
