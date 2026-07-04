import {
  useListBodyMetrics,
  useGetBodyProgress,
} from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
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

function MetricRow({
  metric,
  colors,
}: {
  metric: any;
  colors: ReturnType<typeof useColors>;
}) {
  const date = new Date(
    metric.date ?? metric.recordedAt ?? metric.createdAt
  );
  const label = date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  return (
    <View
      style={[styles.metricRow, { borderTopColor: colors.border }]}
    >
      <Text style={[styles.metricDate, { color: colors.mutedForeground }]}>
        {label}
      </Text>
      {metric.weight != null && (
        <View style={styles.metricValue}>
          <Text style={[styles.metricNum, { color: colors.foreground }]}>
            {Number(metric.weight).toFixed(1)}
          </Text>
          <Text style={[styles.metricUnit, { color: colors.mutedForeground }]}>
            kg
          </Text>
        </View>
      )}
      {metric.bodyFat != null && (
        <View style={styles.metricValue}>
          <Text style={[styles.metricNum, { color: colors.foreground }]}>
            {Number(metric.bodyFat).toFixed(1)}
          </Text>
          <Text style={[styles.metricUnit, { color: colors.mutedForeground }]}>
            %bf
          </Text>
        </View>
      )}
    </View>
  );
}

function MiniChart({
  data,
  colors,
}: {
  data: number[];
  colors: ReturnType<typeof useColors>;
}) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  return (
    <View style={styles.miniChart}>
      {data.map((v, i) => {
        const fill = range > 0 ? (v - min) / range : 0.5;
        return (
          <View
            key={i}
            style={[
              styles.miniBar,
              { backgroundColor: colors.muted, height: 48 },
            ]}
          >
            <View
              style={[
                styles.miniBarFill,
                {
                  backgroundColor: colors.primary,
                  height: `${fill * 100}%` as any,
                },
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}

export default function BodyScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { data: metrics, isLoading } = useListBodyMetrics();
  const { data: progress } = useGetBodyProgress();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : 100;

  const metricList = (metrics as any[]) ?? [];
  const weights = metricList
    .map((m: any) => Number(m.weight))
    .filter((v) => !isNaN(v) && v > 0);
  const latest = metricList[metricList.length - 1];
  const oldest = metricList[0];
  const delta =
    latest && oldest && latest.weight && oldest.weight
      ? Number(latest.weight) - Number(oldest.weight)
      : null;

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
      <Text style={[styles.heading, { color: colors.foreground }]}>BODY</Text>
      <Text style={[styles.subheading, { color: colors.mutedForeground }]}>
        Metrics & progress
      </Text>

      {isLoading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginVertical: 24 }}
        />
      ) : (
        <>
          <View style={styles.statsRow}>
            <View
              style={[
                styles.statCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text
                style={[styles.statLabel, { color: colors.mutedForeground }]}
              >
                CURRENT
              </Text>
              <Text style={[styles.statNum, { color: colors.foreground }]}>
                {latest?.weight
                  ? `${Number(latest.weight).toFixed(1)} kg`
                  : "—"}
              </Text>
            </View>
            <View
              style={[
                styles.statCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text
                style={[styles.statLabel, { color: colors.mutedForeground }]}
              >
                CHANGE
              </Text>
              <Text
                style={[
                  styles.statNum,
                  {
                    color:
                      delta != null && delta < 0
                        ? "#10b981"
                        : delta != null && delta > 0
                        ? colors.destructive
                        : colors.foreground,
                  },
                ]}
              >
                {delta != null
                  ? `${delta > 0 ? "+" : ""}${delta.toFixed(1)} kg`
                  : "—"}
              </Text>
            </View>
            <View
              style={[
                styles.statCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text
                style={[styles.statLabel, { color: colors.mutedForeground }]}
              >
                ENTRIES
              </Text>
              <Text style={[styles.statNum, { color: colors.foreground }]}>
                {metricList.length}
              </Text>
            </View>
          </View>

          {weights.length > 1 && (
            <View
              style={[
                styles.chartCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text
                style={[styles.sectionTitle, { color: colors.foreground }]}
              >
                Weight Trend
              </Text>
              <MiniChart data={weights.slice(-14)} colors={colors} />
              <View style={styles.chartLabels}>
                <Text
                  style={[
                    styles.chartLabel,
                    { color: colors.mutedForeground },
                  ]}
                >
                  {weights.length > 14 ? "14 days ago" : `${weights.length} entries`}
                </Text>
                <Text
                  style={[
                    styles.chartLabel,
                    { color: colors.mutedForeground },
                  ]}
                >
                  Today
                </Text>
              </View>
            </View>
          )}

          <View
            style={[
              styles.historyCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
              History
            </Text>
            {metricList.length === 0 ? (
              <View style={styles.emptyState}>
                <Feather
                  name="activity"
                  size={32}
                  color={colors.mutedForeground}
                />
                <Text
                  style={[styles.emptyText, { color: colors.mutedForeground }]}
                >
                  No measurements yet
                </Text>
              </View>
            ) : (
              [...metricList].reverse().map((m: any, idx: number) => (
                <MetricRow key={idx} metric={m} colors={colors} />
              ))
            )}
          </View>
        </>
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
  statsRow: { flexDirection: "row", gap: 10, marginBottom: 14 },
  statCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    alignItems: "center",
  },
  statLabel: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1,
    marginBottom: 6,
  },
  statNum: { fontSize: 18, fontFamily: "Inter_700Bold" },
  chartCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 12,
  },
  miniChart: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: 48,
    gap: 3,
  },
  miniBar: { flex: 1, borderRadius: 3, overflow: "hidden", justifyContent: "flex-end" },
  miniBarFill: { width: "100%", borderRadius: 3 },
  chartLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
  },
  chartLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  historyCard: { borderRadius: 12, borderWidth: 1, padding: 16 },
  metricRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 16,
  },
  metricDate: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1 },
  metricValue: { flexDirection: "row", alignItems: "baseline", gap: 3 },
  metricNum: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  metricUnit: { fontSize: 12, fontFamily: "Inter_400Regular" },
  emptyState: { alignItems: "center", paddingVertical: 24, gap: 8 },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular" },
});
