import { useListPrograms } from "@workspace/api-client-react";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";

function ProgramCard({
  program,
  isExpanded,
  onToggle,
  colors,
}: {
  program: any;
  isExpanded: boolean;
  onToggle: () => void;
  colors: ReturnType<typeof useColors>;
}) {
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: isExpanded ? colors.primary : colors.border,
        },
      ]}
    >
      <Pressable style={styles.cardHeader} onPress={onToggle}>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Text style={[styles.cardTitle, { color: colors.foreground }]}>
              {program.name}
            </Text>
            {program.isActive && (
              <View
                style={[
                  styles.activeBadge,
                  { backgroundColor: colors.primary },
                ]}
              >
                <Text style={styles.activeBadgeText}>ACTIVE</Text>
              </View>
            )}
          </View>
          {program.description && (
            <Text
              style={[styles.cardDesc, { color: colors.mutedForeground }]}
              numberOfLines={2}
            >
              {program.description}
            </Text>
          )}
          <Text style={[styles.cardMeta, { color: colors.mutedForeground }]}>
            {program.daysPerWeek} days/week · {program.routineCount} routines
          </Text>
        </View>
        <Feather
          name={isExpanded ? "chevron-up" : "chevron-down"}
          size={18}
          color={colors.mutedForeground}
        />
      </Pressable>

      {isExpanded && program.routines?.length > 0 && (
        <View
          style={[styles.routineList, { borderTopColor: colors.border }]}
        >
          {program.routines.map((routine: any, idx: number) => (
            <View
              key={idx}
              style={[
                styles.routineRow,
                {
                  borderTopColor: colors.border,
                  borderTopWidth: idx > 0 ? 1 : 0,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="calendar-blank"
                size={14}
                color={colors.primary}
              />
              <Text
                style={[styles.routineName, { color: colors.foreground }]}
              >
                {routine.name}
              </Text>
              {routine.exercises && (
                <Text
                  style={[
                    styles.routineCount,
                    { color: colors.mutedForeground },
                  ]}
                >
                  {routine.exercises.length} exercises
                </Text>
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export default function ProgramsScreen() {
  const colors = useColors();
  const { data: programs, isLoading } = useListPrograms();
  const [expanded, setExpanded] = useState<number | null>(null);

  const bottomPad = Platform.OS === "web" ? 34 : 16;
  const list = (programs as any[]) ?? [];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {isLoading ? (
        <ActivityIndicator
          color={colors.primary}
          style={{ marginTop: 60 }}
        />
      ) : list.length === 0 ? (
        <View style={styles.empty}>
          <MaterialCommunityIcons
            name="calendar-check"
            size={48}
            color={colors.mutedForeground}
          />
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            No programs yet
          </Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Create a training program on the web app to see it here
          </Text>
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <ProgramCard
              program={item}
              isExpanded={expanded === item.id}
              onToggle={() =>
                setExpanded(expanded === item.id ? null : item.id)
              }
              colors={colors}
            />
          )}
          contentContainerStyle={{
            padding: 12,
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
  card: { borderRadius: 12, borderWidth: 1 },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  cardTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  activeBadge: { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 },
  activeBadgeText: {
    fontSize: 10,
    fontFamily: "Inter_700Bold",
    color: "#fff",
    letterSpacing: 0.5,
  },
  cardDesc: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 4 },
  cardMeta: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 4 },
  routineList: { borderTopWidth: 1, paddingHorizontal: 16, paddingBottom: 8 },
  routineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
  },
  routineName: { flex: 1, fontSize: 14, fontFamily: "Inter_500Medium" },
  routineCount: { fontSize: 12, fontFamily: "Inter_400Regular" },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 32,
  },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold" },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
});
