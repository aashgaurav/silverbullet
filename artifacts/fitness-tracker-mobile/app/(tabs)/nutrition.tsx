import {
  useGetDailyNutritionSummary,
  useListNutritionLogs,
} from "@workspace/api-client-react";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import React from "react";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/hooks/useColors";

function MacroBar({
  label,
  current,
  goal,
  color,
  colors,
}: {
  label: string;
  current: number;
  goal: number;
  color: string;
  colors: ReturnType<typeof useColors>;
}) {
  const pct = goal > 0 ? Math.min(current / goal, 1) : 0;
  return (
    <View style={styles.macroRow}>
      <View style={styles.macroLabelRow}>
        <Text style={[styles.macroLabel, { color: colors.foreground }]}>
          {label}
        </Text>
        <Text style={[styles.macroValue, { color: colors.mutedForeground }]}>
          {Math.round(current)}g / {goal}g
        </Text>
      </View>
      <View style={[styles.barTrack, { backgroundColor: colors.muted }]}>
        <View
          style={[
            styles.barFill,
            { backgroundColor: color, width: `${pct * 100}%` as any },
          ]}
        />
      </View>
    </View>
  );
}

function FoodLogItem({
  item,
  colors,
}: {
  item: any;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View style={[styles.logItem, { borderTopColor: colors.border }]}>
      <View style={{ flex: 1 }}>
        <Text
          style={[styles.logName, { color: colors.foreground }]}
          numberOfLines={1}
        >
          {item.foodName ?? item.name ?? "Food"}
        </Text>
        <Text style={[styles.logMeta, { color: colors.mutedForeground }]}>
          {item.servingSize ?? item.amount ?? ""}{" "}
          {item.servingUnit ?? ""}
        </Text>
      </View>
      <Text style={[styles.logCal, { color: colors.primary }]}>
        {Math.round(item.calories ?? 0)} kcal
      </Text>
    </View>
  );
}

export default function NutritionScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const today = new Date().toISOString().split("T")[0];
  // @ts-ignore
  const { data: summary, isLoading: loadingSummary } =
    useGetDailyNutritionSummary({ date: today });
  const { data: logs, isLoading: loadingLogs } = useListNutritionLogs({
    date: today,
  } as any);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 100;

  const s: any = summary ?? {};
  const calCurrent = Math.round(s.calories ?? 0);
  const calGoal = s.dailyCalorieGoal ?? s.calorieGoal ?? 2500;
  const calPct = calGoal > 0 ? Math.min(calCurrent / calGoal, 1) : 0;

  const mealGroups: Record<string, any[]> = {};
  ((logs as any[]) ?? []).forEach((log: any) => {
    const meal = log.mealType ?? log.meal ?? "Other";
    if (!mealGroups[meal]) mealGroups[meal] = [];
    mealGroups[meal].push(log);
  });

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
        NUTRITION
      </Text>
      <Text style={[styles.subheading, { color: colors.mutedForeground }]}>
        {new Date().toLocaleDateString("en-US", {
          weekday: "long",
          month: "long",
          day: "numeric",
        })}
      </Text>

      {loadingSummary ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginVertical: 24 }}
        />
      ) : (
        <View
          style={[
            styles.calorieCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.calorieRow}>
            <View>
              <Text style={[styles.calNumber, { color: colors.foreground }]}>
                {calCurrent}
              </Text>
              <Text style={[styles.calLabel, { color: colors.mutedForeground }]}>
                of {calGoal} kcal
              </Text>
            </View>
            <View
              style={[
                styles.calorieRing,
                { borderColor: colors.primary },
              ]}
            >
              <MaterialCommunityIcons
                name="fire"
                size={24}
                color={colors.primary}
              />
              <Text style={[styles.ringPct, { color: colors.primary }]}>
                {Math.round(calPct * 100)}%
              </Text>
            </View>
          </View>

          <View
            style={[styles.calTrack, { backgroundColor: colors.muted }]}
          >
            <View
              style={[
                styles.calFill,
                {
                  backgroundColor: colors.primary,
                  width: `${calPct * 100}%` as any,
                },
              ]}
            />
          </View>

          <View style={styles.macros}>
            <MacroBar
              label="Protein"
              current={s.protein ?? 0}
              goal={s.proteinGoal ?? s.dailyProteinGoal ?? 150}
              color="#3b82f6"
              colors={colors}
            />
            <MacroBar
              label="Carbs"
              current={s.carbs ?? s.carbohydrates ?? 0}
              goal={s.carbGoal ?? s.dailyCarbGoal ?? 250}
              color="#f59e0b"
              colors={colors}
            />
            <MacroBar
              label="Fat"
              current={s.fat ?? 0}
              goal={s.fatGoal ?? s.dailyFatGoal ?? 80}
              color="#10b981"
              colors={colors}
            />
          </View>
        </View>
      )}

      {loadingLogs ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginVertical: 16 }}
        />
      ) : Object.keys(mealGroups).length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Feather name="coffee" size={32} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            No food logged today
          </Text>
        </View>
      ) : (
        Object.entries(mealGroups).map(([meal, items]) => (
          <View
            key={meal}
            style={[
              styles.mealSection,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.mealTitle, { color: colors.foreground }]}>
              {meal.charAt(0).toUpperCase() + meal.slice(1)}
            </Text>
            {items.map((item: any, idx: number) => (
              <FoodLogItem key={idx} item={item} colors={colors} />
            ))}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  heading: { fontSize: 28, fontFamily: "Inter_700Bold", letterSpacing: 2 },
  subheading: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
    marginBottom: 16,
  },
  calorieCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  calorieRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  calNumber: { fontSize: 40, fontFamily: "Inter_700Bold" },
  calLabel: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  calorieRing: {
    alignItems: "center",
    borderWidth: 2,
    borderRadius: 40,
    width: 72,
    height: 72,
    justifyContent: "center",
  },
  ringPct: { fontSize: 12, fontFamily: "Inter_700Bold" },
  calTrack: {
    height: 6,
    borderRadius: 3,
    marginBottom: 16,
    overflow: "hidden",
  },
  calFill: { height: 6, borderRadius: 3 },
  macros: { gap: 10 },
  macroRow: { gap: 4 },
  macroLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  macroLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  macroValue: { fontSize: 12, fontFamily: "Inter_400Regular" },
  barTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  barFill: { height: 6, borderRadius: 3 },
  mealSection: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  mealTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 4,
    textTransform: "capitalize",
  },
  logItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  logName: { fontSize: 14, fontFamily: "Inter_500Medium" },
  logMeta: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  logCal: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    marginLeft: 8,
  },
  emptyCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 32,
    alignItems: "center",
    gap: 8,
  },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
});
