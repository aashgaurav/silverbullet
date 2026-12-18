import { useListPrograms, useListRoutines, useUpdateProgram } from "@workspace/api-client-react";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";

function ProgramCard({
  program,
  isExpanded,
  onToggle,
  onStart,
  onEdit,
  isStarting,
  colors,
}: {
  program: any;
  isExpanded: boolean;
  onToggle: () => void;
  onStart: () => void;
  onEdit: () => void;
  isStarting: boolean;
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
      {program.routineCount === 0 && (
        <Text style={[styles.noRoutinesHint, { color: colors.mutedForeground }]}>
          No routines yet. Starting opens a custom workout; add structured workout days on the web app.
        </Text>
      )}
      <View style={styles.actionRow}>
        <Pressable
          testID={`edit-program-${program.id}`}
          accessibilityLabel={`Edit ${program.name}`}
          onPress={onEdit}
          style={[styles.editButton, { borderColor: colors.border }]}
        >
          <Feather name="edit-2" size={15} color={colors.foreground} />
          <Text style={[styles.editText, { color: colors.foreground }]}>Edit</Text>
        </Pressable>
        <Pressable
          testID={`start-program-${program.id}`}
          accessibilityLabel={`Start ${program.name}`}
          onPress={onStart}
          disabled={isStarting}
          style={[styles.startButton, { backgroundColor: colors.primary, opacity: isStarting ? 0.65 : 1 }]}
        >
          <Feather name="play" size={15} color="#fff" />
          <Text style={styles.startText}>{isStarting ? "Starting…" : "Start workout"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function ProgramsScreen() {
  const colors = useColors();
  const { data: programs, isLoading } = useListPrograms();
  const { data: routines, isLoading: routinesLoading, isError: routinesError } = useListRoutines({});
  const updateProgram = useUpdateProgram();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState<number | null>(null);
  const [editingProgram, setEditingProgram] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({ name: "", description: "", daysPerWeek: "3" });
  const [startError, setStartError] = useState("");
  const [editError, setEditError] = useState("");

  const bottomPad = Platform.OS === "web" ? 34 : 16;
  const list = (programs as any[]) ?? [];

  const startProgram = (programId: number) => {
    setStartError("");
    updateProgram.mutate({ id: programId, data: { isActive: true } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/programs"] });
        const firstRoutine = routines?.find((routine) => routine.programId === programId);
        if (firstRoutine) {
          router.push({ pathname: "/workout-new", params: { routineId: String(firstRoutine.id) } });
        } else {
          const program = list.find((item) => item.id === programId);
          router.push({ pathname: "/workout-new", params: { programName: program?.name ?? "Training Program" } });
        }
      },
      onError: () => setStartError("Could not start this program. Check your connection and try again."),
    });
  };
  const openEditor = (program: any) => {
    setEditError("");
    setEditingProgram(program);
    setEditForm({
      name: program.name,
      description: program.description ?? "",
      daysPerWeek: String(program.daysPerWeek ?? 3),
    });
  };
  const saveProgram = () => {
    if (!editingProgram || !editForm.name.trim()) {
      setEditError("Enter a program name.");
      return;
    }
    updateProgram.mutate({
      id: editingProgram.id,
      data: {
        name: editForm.name.trim(),
        description: editForm.description.trim(),
        daysPerWeek: Math.max(1, Math.min(7, Number.parseInt(editForm.daysPerWeek, 10) || 3)),
      },
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/programs"] });
        setEditingProgram(null);
      },
      onError: () => setEditError("Could not save this program. Check your connection and retry."),
    });
  };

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
        <>
        {startError && <Text accessibilityRole="alert" style={[styles.loadError, { color: colors.destructive }]}>{startError}</Text>}
        {routinesError && (
          <Text style={[styles.loadError, { color: colors.destructive }]}>
            Programs could not be started because their routines could not be loaded. Check your connection and try again.
          </Text>
        )}
        <FlatList
          data={list}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <ProgramCard
              program={item}
              isExpanded={expanded === item.id}
              isStarting={updateProgram.isPending || routinesLoading || routinesError}
              onStart={() => startProgram(item.id)}
              onEdit={() => openEditor(item)}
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
        </>
      )}
      <Modal
        visible={editingProgram !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingProgram(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>Edit program</Text>
            <Text style={[styles.modalLabel, { color: colors.mutedForeground }]}>Name</Text>
            <TextInput
              testID="program-name-input"
              accessibilityLabel="Program name"
              value={editForm.name}
              onChangeText={(name) => setEditForm((form) => ({ ...form, name }))}
              placeholder="Program name"
              placeholderTextColor={colors.mutedForeground}
              style={[styles.modalInput, { backgroundColor: colors.muted, borderColor: colors.border, color: colors.foreground }]}
            />
            <Text style={[styles.modalLabel, { color: colors.mutedForeground }]}>Description</Text>
            <TextInput
              testID="program-description-input"
              accessibilityLabel="Program description"
              value={editForm.description}
              onChangeText={(description) => setEditForm((form) => ({ ...form, description }))}
              placeholder="Description"
              placeholderTextColor={colors.mutedForeground}
              multiline
              style={[styles.modalInput, styles.descriptionInput, { backgroundColor: colors.muted, borderColor: colors.border, color: colors.foreground }]}
            />
            <Text style={[styles.modalLabel, { color: colors.mutedForeground }]}>Days per week</Text>
            <TextInput
              testID="program-days-input"
              accessibilityLabel="Days per week"
              value={editForm.daysPerWeek}
              onChangeText={(daysPerWeek) => setEditForm((form) => ({ ...form, daysPerWeek }))}
              keyboardType="number-pad"
              style={[styles.modalInput, { backgroundColor: colors.muted, borderColor: colors.border, color: colors.foreground }]}
            />
            {editError ? <Text accessibilityRole="alert" style={[styles.editError, { color: colors.destructive }]}>{editError}</Text> : null}
            <View style={styles.modalActions}>
              <Pressable onPress={() => setEditingProgram(null)} style={[styles.cancelButton, { borderColor: colors.border }]}>
                <Text style={[styles.editText, { color: colors.foreground }]}>Cancel</Text>
              </Pressable>
              <Pressable
                testID="save-program"
                onPress={saveProgram}
                disabled={updateProgram.isPending}
                style={[styles.saveButton, { backgroundColor: colors.primary, opacity: updateProgram.isPending ? 0.65 : 1 }]}
              >
                <Text style={styles.startText}>{updateProgram.isPending ? "Saving…" : "Save changes"}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  startButton: { flex: 1, minHeight: 44, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  actionRow: { flexDirection: "row", gap: 8, margin: 12, marginTop: 8 },
  editButton: { minHeight: 44, borderWidth: 1, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 14 },
  editText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  noRoutinesHint: { fontSize: 12, lineHeight: 17, fontFamily: "Inter_400Regular", paddingHorizontal: 16, paddingTop: 10 },
  modalOverlay: { flex: 1, backgroundColor: "#0008", alignItems: "center", justifyContent: "center", padding: 20 },
  modalCard: { width: "100%", maxWidth: 480, borderWidth: 1, borderRadius: 18, padding: 20 },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold", marginBottom: 16 },
  modalLabel: { fontSize: 11, fontFamily: "Inter_600SemiBold", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 6, marginTop: 10 },
  modalInput: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 14, fontFamily: "Inter_400Regular" },
  descriptionInput: { minHeight: 76, paddingTop: 10, textAlignVertical: "top" },
  editError: { fontSize: 12, marginTop: 10 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 9, marginTop: 18 },
  cancelButton: { minHeight: 44, borderWidth: 1, borderRadius: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  saveButton: { minHeight: 44, borderRadius: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  startText: { color: "#fff", fontSize: 14, fontFamily: "Inter_600SemiBold" },
  loadError: { paddingHorizontal: 16, paddingTop: 12, fontSize: 13, fontFamily: "Inter_500Medium" },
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
