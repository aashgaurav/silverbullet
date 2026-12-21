import {
  useGetDashboardSummary,
  useGetProfile,
  useGetRecentActivity,
  useGetWeeklyWorkoutStats,
} from "@workspace/api-client-react";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import React from "react";
import { useRouter } from "expo-router";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";
import { fromMetricWeight, getWeightUnit } from "@workspace/body-composition";

function StatCard({
  label,
  value,
  unit,
  icon,
  colors,
}: {
  label: string;
  value: string | number;
  unit?: string;
  icon: React.ReactNode;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View
      style={[
        styles.statCard,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={styles.statHeader}>
        <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
          {label}
        </Text>
        {icon}
      </View>
      <View style={styles.statValue}>
        <Text style={[styles.statNumber, { color: colors.foreground }]}>
          {value}
        </Text>
        {unit && (
          <Text style={[styles.statUnit, { color: colors.mutedForeground }]}>
            {unit}
          </Text>
        )}
      </View>
    </View>
  );
}

function WeekBar({
  day,
  volume,
  maxVolume,
  colors,
}: {
  day: string;
  volume: number;
  maxVolume: number;
  colors: ReturnType<typeof useColors>;
}) {
  const fill = maxVolume > 0 ? volume / maxVolume : 0;
  return (
    <View style={styles.barWrapper}>
      <View style={[styles.barTrack, { backgroundColor: colors.muted }]}>
        <View
          style={[
            styles.barFill,
            {
              backgroundColor: colors.primary,
              height: `${fill * 100}%` as any,
            },
          ]}
        />
      </View>
      <Text style={[styles.barLabel, { color: colors.mutedForeground }]}>
        {day}
      </Text>
    </View>
  );
}

export default function DashboardScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { data: summary, isLoading: loadingSummary } = useGetDashboardSummary();
  const { data: recent, isLoading: loadingRecent } = useGetRecentActivity();
  const { data: weekly, isLoading: loadingWeekly } = useGetWeeklyWorkoutStats();
  const { data: profile } = useGetProfile();
  const weightUnit = getWeightUnit(profile);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 100;

  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  // @ts-ignore
  const volumes: number[] = weekly?.map((w: any) => fromMetricWeight(w.totalVolume ?? 0, weightUnit)) ?? [];
  const maxVol = Math.max(...volumes, 1);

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
        SILVERBULLET
      </Text>
      <Text style={[styles.subheading, { color: colors.mutedForeground }]}>
        Your progress at a glance
      </Text>

      {loadingSummary ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginVertical: 24 }}
        />
      ) : (
        summary && (
          <View style={styles.statsGrid}>
            <StatCard
              label="STREAK"
              // @ts-ignore
              value={summary.streakDays ?? 0}
              unit="days"
              icon={<Feather name="zap" size={16} color={colors.primary} />}
              colors={colors}
            />
            <StatCard
              label="THIS WEEK"
              // @ts-ignore
              value={summary.workoutsThisWeek ?? 0}
              unit="sessions"
              icon={
                <MaterialCommunityIcons
                  name="dumbbell"
                  size={16}
                  color={colors.primary}
                />
              }
              colors={colors}
            />
            <StatCard
              label="CALORIES"
              // @ts-ignore
              value={Math.round(summary.caloriesConsumedToday ?? 0)}
              // @ts-ignore
              unit={`/ ${summary.dailyCalorieGoal ?? 0}`}
              icon={
                <Feather name="activity" size={16} color={colors.primary} />
              }
              colors={colors}
            />
            <StatCard
              label="TOTAL"
              // @ts-ignore
              value={summary.totalWorkouts ?? 0}
              unit="workouts"
              icon={
                <Feather name="trending-up" size={16} color={colors.primary} />
              }
              colors={colors}
            />
          </View>
        )
      )}

      <View
        style={[
          styles.section,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          Weekly Volume · {weightUnit}
        </Text>
        {loadingWeekly ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <View style={styles.chart}>
            {days.map((day, i) => (
              <WeekBar
                key={day}
                day={day}
                volume={volumes[i] ?? 0}
                maxVolume={maxVol}
                colors={colors}
              />
            ))}
          </View>
        )}
      </View>

      <View
        style={[
          styles.section,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
          Recent Activity
        </Text>
        {loadingRecent ? (
          <ActivityIndicator color={colors.primary} />
        ) : !recent || (recent as any[]).length === 0 ? (
          <Text style={[styles.empty, { color: colors.mutedForeground }]}>
            No recent activity yet
          </Text>
        ) : (
          (recent as any[]).slice(0, 5).map((item: any, idx: number) => (
            <Pressable
              key={idx}
              accessibilityRole={item.type === "workout" && item.metadata?.workoutId ? "button" : undefined}
              disabled={item.type !== "workout" || !item.metadata?.workoutId}
              onPress={() => {
                const workoutId = item.metadata?.workoutId;
                if (item.type === "workout" && typeof workoutId === "number") {
                  router.push(`/workout/${workoutId}` as any);
                }
              }}
              style={[
                styles.activityRow,
                {
                  borderTopColor: colors.border,
                  borderTopWidth: idx > 0 ? 1 : 0,
                },
              ]}
            >
              <View
                style={[
                  styles.activityDot,
                  { backgroundColor: colors.primary },
                ]}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[styles.activityTitle, { color: colors.foreground }]}
                >
                  {item.description ?? item.type ?? "Activity"}
                </Text>
              </View>
              <Text
                style={[styles.activityTime, { color: colors.mutedForeground }]}
              >
                {item.date ?? ""}
              </Text>
            </Pressable>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  heading: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    letterSpacing: 2,
  },
  subheading: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
    marginBottom: 20,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    minWidth: "44%",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
  },
  statHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1,
  },
  statValue: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
    marginTop: 8,
  },
  statNumber: { fontSize: 28, fontFamily: "Inter_700Bold" },
  statUnit: { fontSize: 12, fontFamily: "Inter_400Regular" },
  section: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 16,
    letterSpacing: 0.5,
  },
  chart: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: 80,
    gap: 6,
  },
  barWrapper: { flex: 1, alignItems: "center", gap: 4 },
  barTrack: {
    width: "100%",
    height: 64,
    borderRadius: 4,
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  barFill: { width: "100%", borderRadius: 4 },
  barLabel: { fontSize: 10, fontFamily: "Inter_400Regular" },
  activityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  activityDot: { width: 8, height: 8, borderRadius: 4 },
  activityTitle: { fontSize: 14, fontFamily: "Inter_500Medium" },
  activityTime: { fontSize: 12, fontFamily: "Inter_400Regular" },
  empty: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    paddingVertical: 12,
  },
});
