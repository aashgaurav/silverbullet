import {
  buildWorkoutPlan,
  equipmentContextFromProfile,
  goalLabel,
  hasHealthLimitation,
  PLANNER_ADVISORY,
  PLANNER_CLEARANCE_WARNING,
  PLANNER_EQUIPMENT_OPTIONS,
  PLANNER_EQUIPMENT_PRESETS,
  PLANNER_SESSION_MINUTES,
  PLANNER_SOURCES,
  getOptionalCardioAvailability,
  useCreatePlannedProgram,
  useListExercises,
  useListGymProfiles,
  getListProgramsQueryKey,
  getListRoutinesQueryKey,
  formatProgramEquipment,
} from "@workspace/api-client-react";
import type {
  PlannerEquipment,
  PlannerEquipmentContext,
  PlannerExerciseVariety,
  PlannerGoal,
  PlannerSetupType,
} from "@workspace/api-client-react";
import { Feather } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useColors } from "@/hooks/useColors";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";

const goals: { value: PlannerGoal; label: string }[] = [
  { value: "weight_loss", label: "Weight loss" },
  { value: "muscle_gain", label: "Muscle gain" },
  { value: "muscle_maintenance", label: "Muscle maintenance" },
  { value: "muscle_endurance", label: "Muscle endurance" },
  { value: "cardio_capacity", label: "Cardio capacity" },
];
const setups: { value: PlannerSetupType; label: string }[] = [
  { value: "saved_profile", label: "Saved gym" },
  { value: "bodyweight", label: "Bodyweight" },
  { value: "home_gym", label: "Home gym" },
  { value: "full_commercial_gym", label: "Full gym" },
];
const frequencies = [1, 2, 3, 4, 5, 6];
const exerciseVarieties: { value: PlannerExerciseVariety; label: string; description: string }[] = [
  { value: "standard", label: "Standard", description: "Use distinct sessions each week, then repeat those routines through the program." },
  { value: "high", label: "High variety", description: "Use distinct sessions each week and rotate exercise lists every two weeks." },
];
const healthQuestions = [
  { key: "highBloodPressure", label: "Do you have high blood pressure?" },
  { key: "heartOrCirculatoryCondition", label: "Do you have a heart or circulatory condition?" },
  { key: "otherLimitation", label: "Do you have another health condition or injury limitation?" },
] as const;

type HealthFlags = {
  highBloodPressure: boolean;
  heartOrCirculatoryCondition: boolean;
  otherLimitation: boolean;
};

function Choice({
  label,
  selected,
  onPress,
  colors,
  disabled = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  colors: ReturnType<typeof useColors>;
  disabled?: boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      onPress={onPress}
      style={[
        styles.choice,
        {
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? `${colors.primary}18` : colors.card,
          opacity: disabled ? 0.55 : 1,
        },
      ]}
    >
      <Text style={[styles.choiceText, { color: disabled ? colors.mutedForeground : selected ? colors.primary : colors.foreground }]}>{label}</Text>
    </Pressable>
  );
}

export function ProgramPlannerModal({ onSaved }: { onSaved?: (programId: number) => void }) {
  const colors = useColors();
  const queryClient = useQueryClient();
  const exercisesQuery = useListExercises({});
  const profilesQuery = useListGymProfiles();
  const createPlan = useCreatePlannedProgram();
  const [visible, setVisible] = useState(false);
  const [goal, setGoal] = useState<PlannerGoal>("muscle_gain");
  const [daysPerWeek, setDaysPerWeek] = useState(3);
  const [sessionMinutes, setSessionMinutes] = useState("35");
  const [exerciseVariety, setExerciseVariety] = useState<PlannerExerciseVariety>("standard");
  const [includeCardio, setIncludeCardio] = useState(false);
  const [setupType, setSetupType] = useState<PlannerSetupType>("bodyweight");
  const [selectedProfileId, setSelectedProfileId] = useState<number | null>(null);
  const [availableEquipment, setAvailableEquipment] = useState<PlannerEquipment[]>(["bodyweight"]);
  const [health, setHealth] = useState<HealthFlags>({
    highBloodPressure: false,
    heartOrCirculatoryCondition: false,
    otherLimitation: false,
  });
  const [preview, setPreview] = useState(false);
  const [programName, setProgramName] = useState("");
  const [saveError, setSaveError] = useState("");

  const profiles = profilesQuery.data ?? [];
  const selectedProfile = profiles.find((profile) => profile.id === selectedProfileId) ?? null;
  const planResult = useMemo(() => {
    if (!exercisesQuery.data) return null;
    return buildWorkoutPlan({
      goal,
      exerciseVariety,
      daysPerWeek,
      sessionMinutes: Number(sessionMinutes),
      includeCardio,
      equipmentContext: {
        setupType,
        gymProfileId: selectedProfile?.id ?? null,
        profileName: selectedProfile?.name ?? null,
        availableEquipment,
      },
      exercises: exercisesQuery.data,
    });
  }, [availableEquipment, daysPerWeek, exercisesQuery.data, exerciseVariety, goal, includeCardio, selectedProfile, sessionMinutes, setupType]);

  useEffect(() => {
    if (!profiles.length) return;
    const preferred = profiles.find((profile) => profile.isDefault) ?? profiles[0];
    if (selectedProfileId == null || !profiles.some((profile) => profile.id === selectedProfileId)) {
      setSelectedProfileId(preferred.id);
    }
  }, [profiles, selectedProfileId]);

  const openPlanner = () => {
    setVisible(true);
    setPreview(false);
    setSaveError("");
  };
  const closePlanner = () => {
    setVisible(false);
    setPreview(false);
    setSaveError("");
    setHealth({ highBloodPressure: false, heartOrCirculatoryCondition: false, otherLimitation: false });
  };

  const selectSetup = (nextSetup: PlannerSetupType) => {
    setSetupType(nextSetup);
    setPreview(false);
    setSaveError("");
    if (nextSetup === "saved_profile") {
      const profile = selectedProfile ?? profiles.find((item) => item.isDefault) ?? profiles[0];
      if (profile) {
        setSelectedProfileId(profile.id);
        setAvailableEquipment([...new Set(profile.equipmentItems.map((item) => item.equipmentType))] as PlannerEquipment[]);
      } else {
        setAvailableEquipment([]);
      }
    } else {
      setAvailableEquipment([...PLANNER_EQUIPMENT_PRESETS[nextSetup]]);
    }
  };

  const equipmentContext: PlannerEquipmentContext | null = setupType === "saved_profile"
    ? selectedProfile
      ? equipmentContextFromProfile(selectedProfile, availableEquipment)
      : null
    : { setupType, gymProfileId: null, profileName: null, availableEquipment };
  const cardioAvailability = getOptionalCardioAvailability(
    goal,
    daysPerWeek,
    availableEquipment,
    exercisesQuery.data ?? [],
  );

  const save = () => {
    if (!planResult?.plan || !equipmentContext) return;
    setSaveError("");
    createPlan.mutate({
      data: {
        name: programName.trim() || `${goalLabel(goal)} plan`,
        description: `${goalLabel(goal)} · ${planResult.plan.mesocycleWeeks}-week block. ${planResult.plan.progression}`,
        daysPerWeek,
        goal,
        mesocycleWeeks: planResult.plan.mesocycleWeeks,
        exerciseVariety: planResult.plan.exerciseVariety,
        sessionMinutes: planResult.plan.routines[0]?.timeEstimate.targetMinutes,
        equipmentContext,
        routines: planResult.plan.routines.map((routine) => ({
          name: routine.name,
          dayOfWeek: routine.dayOfWeek,
          exercises: routine.exercises,
        })),
      },
    }, {
      onSuccess: (program) => {
        void queryClient.invalidateQueries({ queryKey: getListProgramsQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getListRoutinesQueryKey() });
        closePlanner();
        onSaved?.(program.id);
      },
      onError: () => setSaveError("This plan could not be saved. No program was created. Check your connection and try again."),
    });
  };

  return (
    <>
      <Pressable
        testID="open-program-planner"
        onPress={openPlanner}
        style={[styles.openButton, { backgroundColor: colors.primary }]}
      >
        <Feather name="compass" size={16} color="#fff" />
        <Text style={styles.openButtonText}>Build a plan</Text>
      </Pressable>

      <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={closePlanner}>
        <View style={[styles.modalRoot, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: colors.primary }]}>Guided planner</Text>
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>{preview ? "Review your plan" : "Build a program"}</Text>
            </View>
            <Pressable onPress={closePlanner} accessibilityLabel="Cancel planner" style={styles.closeButton}>
              <Feather name="x" size={21} color={colors.foreground} />
            </Pressable>
          </View>

          {exercisesQuery.isLoading || profilesQuery.isLoading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 40 }} />
          ) : exercisesQuery.isError || profilesQuery.isError ? (
            <View style={styles.loadError}>
              <Text style={{ color: colors.destructive }}>Planner data could not be loaded. Check your connection and retry.</Text>
            </View>
          ) : (
            <KeyboardAwareScrollViewCompat
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              bottomOffset={48}
              showsVerticalScrollIndicator={false}
            >
              {!preview ? (
                <>
                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>What is your goal?</Text>
                  <View style={styles.choiceWrap}>
                    {goals.map((option) => (
                      <Choice key={option.value} label={option.label} selected={goal === option.value} onPress={() => { setGoal(option.value); setPreview(false); }} colors={colors} />
                    ))}
                  </View>

                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Workouts per week</Text>
                  <View style={styles.choiceWrap}>
                    {frequencies.map((frequency) => (
                      <Choice key={frequency} label={`${frequency}`} selected={daysPerWeek === frequency} onPress={() => { setDaysPerWeek(frequency); setPreview(false); }} colors={colors} />
                    ))}
                  </View>
                  {daysPerWeek === 6 && (
                    <Text testID="note-six-session-recovery" style={[styles.helper, { color: colors.mutedForeground }]}>
                      With six workouts per week, rest days between workouts are recommended to let your muscles recover. This schedule includes one full rest day; choose fewer sessions if you need more recovery.
                    </Text>
                  )}

                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Minutes per session</Text>
                  <TextInput
                    testID="planner-session-minutes"
                    accessibilityLabel="Available workout minutes per session"
                    keyboardType="number-pad"
                    value={sessionMinutes}
                    onChangeText={(value) => { setSessionMinutes(value); setPreview(false); }}
                    placeholder={`${PLANNER_SESSION_MINUTES.min}–${PLANNER_SESSION_MINUTES.max}`}
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.nameInput, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                  />
                  <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                    Choose {PLANNER_SESSION_MINUTES.min}–{PLANNER_SESSION_MINUTES.max} whole minutes. Estimates include warm-up, work, rest, and transitions.
                  </Text>
                  {planResult?.reason === "duration" && (
                    <Text testID="invalid-planner-session-minutes" accessibilityRole="alert" style={[styles.errorText, { color: colors.destructive }]}>
                      Enter a whole number from {PLANNER_SESSION_MINUTES.min} to {PLANNER_SESSION_MINUTES.max}.
                    </Text>
                  )}

                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Exercise variety</Text>
                  <View accessibilityRole="radiogroup" accessibilityLabel="Exercise variety" style={styles.choiceWrap}>
                    {exerciseVarieties.map((option) => (
                      <Pressable
                        key={option.value}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: exerciseVariety === option.value }}
                        onPress={() => { setExerciseVariety(option.value); setPreview(false); }}
                        style={[
                          styles.choice,
                          {
                            borderColor: exerciseVariety === option.value ? colors.primary : colors.border,
                            backgroundColor: exerciseVariety === option.value ? `${colors.primary}18` : colors.card,
                            minWidth: "100%",
                          },
                        ]}
                      >
                        <Text style={[styles.choiceText, { color: colors.foreground }]}>{option.label}</Text>
                        <Text style={[styles.helper, { color: colors.mutedForeground }]}>{option.description}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Available equipment</Text>
                  <View style={styles.choiceWrap}>
                    {setups.map((option) => (
                      <Choice key={option.value} label={option.label} selected={setupType === option.value} onPress={() => selectSetup(option.value)} colors={colors} />
                    ))}
                  </View>
                  {setupType === "saved_profile" && (
                    <>
                      {!profiles.length ? (
                        <Text style={[styles.helper, { color: colors.mutedForeground }]}>No saved gym profiles yet. Choose another setup or add one from Gym Profiles.</Text>
                      ) : (
                        <>
                          <Text style={[styles.label, { color: colors.mutedForeground }]}>Saved gym profile</Text>
                          <View style={styles.choiceWrap}>
                            {profiles.map((profile) => (
                              <Choice
                                key={profile.id}
                                label={profile.name}
                                selected={selectedProfileId === profile.id}
                                onPress={() => {
                                  setSelectedProfileId(profile.id);
                                  setAvailableEquipment([...new Set(profile.equipmentItems.map((item) => item.equipmentType))] as PlannerEquipment[]);
                                  setPreview(false);
                                }}
                                colors={colors}
                              />
                            ))}
                          </View>
                        </>
                      )}
                    </>
                  )}
                  {setupType !== "saved_profile" || selectedProfile ? (
                    <>
                      <Text style={[styles.label, { color: colors.mutedForeground }]}>Refine equipment available for this plan</Text>
                      <View style={styles.choiceWrap}>
                        {PLANNER_EQUIPMENT_OPTIONS.map((option) => {
                          const allowed = setupType === "saved_profile"
                            ? selectedProfile?.equipmentItems.some((item) => item.equipmentType === option.value)
                            : PLANNER_EQUIPMENT_PRESETS[setupType].includes(option.value);
                          if (!allowed) return null;
                          const selected = availableEquipment.includes(option.value);
                          return (
                            <Choice
                              key={option.value}
                              label={option.label}
                              selected={selected}
                              onPress={() => {
                                setAvailableEquipment((current) => selected
                                  ? current.filter((item) => item !== option.value)
                                  : [...current, option.value]);
                                setPreview(false);
                              }}
                              colors={colors}
                            />
                          );
                        })}
                      </View>
                    </>
                  ) : null}

                  {cardioAvailability.showOption && (
                    <View style={styles.cardioChoice}>
                      <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Dedicated cardio</Text>
                      <Text style={[styles.helper, { color: colors.mutedForeground }]}>Choose whether to add a 10-minute cardio block to every weekly session.</Text>
                      <View style={styles.choiceWrap}>
                        <Choice
                          label="Include it"
                          selected={includeCardio}
                          disabled={!cardioAvailability.canInclude && !includeCardio}
                          onPress={() => { setIncludeCardio(true); setPreview(false); }}
                          colors={colors}
                        />
                        <Choice
                          label="Plan separately"
                          selected={!includeCardio}
                          onPress={() => { setIncludeCardio(false); setPreview(false); }}
                          colors={colors}
                        />
                      </View>
                      <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                        {cardioAvailability.canInclude
                          ? `Your setup has enough compatible cardio exercises for all ${cardioAvailability.requiredExerciseCount} weekly sessions.`
                          : cardioAvailability.compatibleExerciseCount === 0
                            ? "No compatible cardio exercises are available in this setup. Choose a setup with cardio equipment or adjust available equipment to see this option."
                            : `Only ${cardioAvailability.compatibleExerciseCount} compatible cardio exercises are available; ${cardioAvailability.requiredExerciseCount} are needed to add one to every weekly session. Choose a setup with more compatible equipment.`}
                      </Text>
                    </View>
                  )}

                  <View style={[styles.healthBox, { borderColor: colors.border, backgroundColor: colors.card }]}>
                    <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Optional safety check</Text>
                    <Text style={[styles.helper, { color: colors.mutedForeground }]}>These answers are used only to show a safety reminder in this planning flow. They are not saved.</Text>
                    {healthQuestions.map((question) => (
                      <Pressable
                        key={question.key}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: health[question.key] }}
                        onPress={() => setHealth((current) => ({ ...current, [question.key]: !current[question.key] }))}
                        style={styles.healthRow}
                      >
                        <Feather name={health[question.key] ? "check-square" : "square"} size={18} color={health[question.key] ? colors.primary : colors.mutedForeground} />
                        <Text style={[styles.healthLabel, { color: colors.foreground }]}>{question.label}</Text>
                      </Pressable>
                    ))}
                  </View>

                  {planResult?.reason === "insufficient_equipment" && (
                    <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.destructive }]}>
                      Only {planResult.availableExerciseCount} compatible exercises are available. Choose a different setup or enable more equipment to continue; the planner will not substitute exercises that do not match.
                    </Text>
                  )}
                  {planResult?.reason === "insufficient_variety" && (
                    <View>
                      <Text testID="insufficient-planner-variety" accessibilityRole="alert" style={[styles.errorText, { color: colors.destructive }]}>
                        {exerciseVariety === "high"
                          ? "High variety needs enough compatible exercises to give every session a different list in each two-week block."
                          : "There are not enough compatible exercises to keep each weekly session distinct."}
                        {" "}Enable more equipment, add compatible exercises, or choose fewer sessions.
                      </Text>
                      {exerciseVariety === "high" && (
                        <Pressable
                          testID="use-standard-variety"
                          accessibilityRole="button"
                          onPress={() => { setExerciseVariety("standard"); setPreview(false); }}
                          style={[styles.secondaryButton, { borderColor: colors.border }]}
                        >
                          <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>Use Standard instead</Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                  <Pressable
                    testID="preview-program-plan"
                    onPress={() => { setProgramName(`${goalLabel(goal)} plan`); setPreview(true); }}
                    disabled={!planResult?.plan || !equipmentContext}
                    style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: planResult?.plan && equipmentContext ? 1 : 0.5 }]}
                  >
                    <Text style={styles.primaryButtonText}>Preview plan</Text>
                  </Pressable>
                  <Pressable onPress={closePlanner} style={[styles.secondaryButton, { borderColor: colors.border }]}>
                    <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>Cancel</Text>
                  </Pressable>
                </>
              ) : planResult?.plan ? (
                <>
                  <Text style={[styles.helper, { color: colors.mutedForeground }]}>{goalLabel(goal)} · {planResult.plan.mesocycleWeeks} weeks · {daysPerWeek} sessions per week · {sessionMinutes} min per session</Text>
                  <Text style={[styles.helper, { color: colors.mutedForeground }]}>Exercise variety: {planResult.plan.exerciseVariety === "high" ? "High" : "Standard"}</Text>
                  <Text style={[styles.helper, { color: colors.mutedForeground }]}>Equipment: {formatProgramEquipment(equipmentContext)}</Text>
                  <Text style={[styles.helper, { color: colors.mutedForeground }]}>{planResult.plan.mesocycleRationale}</Text>
                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Program name</Text>
                  <TextInput
                    testID="planned-program-name"
                    value={programName}
                    onChangeText={setProgramName}
                    placeholder="Program name"
                    placeholderTextColor={colors.mutedForeground}
                    style={[styles.nameInput, { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground }]}
                  />
                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Weekly structure</Text>
                  <Text style={[styles.bodyText, { color: colors.foreground }]}>{planResult.plan.weeklyStructure}</Text>
                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Routines</Text>
                  {planResult.plan.routines.map((routine) => (
                    <View key={routine.dayOfWeek} style={[styles.routineCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
                      <Text style={[styles.routineTitle, { color: colors.foreground }]}>{routine.dayOfWeek} · {routine.name} · ~{routine.timeEstimate.totalMinutes}/{routine.timeEstimate.targetMinutes} min</Text>
                      {routine.exercises.map((item) => (
                        <Text key={item.exerciseId} style={[styles.bodyText, { color: colors.mutedForeground }]}>
                          {item.exerciseName} · {item.sets} {item.sets === 1 ? "set" : "sets"}{item.reps ? ` × ${item.reps} reps` : ""}{item.durationSeconds ? ` · ${item.durationSeconds < 60 ? `${item.durationSeconds}s` : `${Math.round(item.durationSeconds / 60)} min`}` : ""}{item.restSeconds ? ` · ${item.restSeconds}s rest` : ""}
                        </Text>
                      ))}
                      <Text style={[styles.helper, { color: colors.mutedForeground }]}>
                        Warm-up {routine.timeEstimate.warmupMinutes}m · work {routine.timeEstimate.exerciseMinutes}m · rest {routine.timeEstimate.restMinutes}m · transitions {routine.timeEstimate.transitionMinutes}m
                      </Text>
                      {routine.timeEstimate.overTargetMinutes > 0 && (
                        <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.destructive }]}>
                          The minimum goal-aligned plan is about {routine.timeEstimate.overTargetMinutes} minutes over target. Increase session time rather than cutting below the starting structure.
                        </Text>
                      )}
                    </View>
                  ))}
                  <Text style={[styles.helper, { color: colors.mutedForeground }]}>{planResult.plan.timeEstimateAssumptions}</Text>
                  <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Progression and recovery</Text>
                  <Text style={[styles.bodyText, { color: colors.foreground }]}>{planResult.plan.progression}</Text>
                  <Text style={[styles.bodyText, { color: colors.foreground }]}>{planResult.plan.recovery}</Text>
                  {PLANNER_SOURCES.map((source) => (
                    <Pressable key={source.url} onPress={() => { void Linking.openURL(source.url); }} style={styles.sourceLink}>
                      <Text style={[styles.sourceTitle, { color: colors.primary }]}>{source.label}</Text>
                      <Text style={[styles.helper, { color: colors.mutedForeground }]}>{source.note}</Text>
                    </Pressable>
                  ))}
                  <Text style={[styles.helper, { color: colors.mutedForeground }]}>Evidence describes group-level findings in generally healthy populations. These rules are a starting framework, not a guarantee of results or a personalized medical prescription.</Text>
                  {hasHealthLimitation(health) && (
                    <Text accessibilityRole="alert" style={[styles.warningBox, { color: colors.foreground, backgroundColor: `${colors.primary}18`, borderColor: colors.primary }]}>{PLANNER_CLEARANCE_WARNING}</Text>
                  )}
                  <Text style={[styles.warningBox, { color: colors.foreground, backgroundColor: colors.card, borderColor: colors.border }]}>{PLANNER_ADVISORY}</Text>
                  {saveError ? <Text accessibilityRole="alert" style={[styles.errorText, { color: colors.destructive }]}>{saveError}</Text> : null}
                  <Pressable
                    testID="save-planned-program"
                    onPress={save}
                    disabled={createPlan.isPending || !programName.trim() || !equipmentContext}
                    style={[styles.primaryButton, { backgroundColor: colors.primary, opacity: createPlan.isPending || !programName.trim() ? 0.6 : 1 }]}
                  >
                    {createPlan.isPending ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Save program</Text>}
                  </Pressable>
                  <Pressable onPress={() => { setPreview(false); setSaveError(""); }} style={[styles.secondaryButton, { borderColor: colors.border }]}>
                    <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>Edit inputs</Text>
                  </Pressable>
                  <Pressable onPress={closePlanner} style={styles.cancelTextButton}>
                    <Text style={[styles.secondaryButtonText, { color: colors.mutedForeground }]}>Cancel</Text>
                  </Pressable>
                </>
              ) : null}
            </KeyboardAwareScrollViewCompat>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  openButton: { minHeight: 44, borderRadius: 11, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  openButtonText: { color: "#fff", fontSize: 14, fontFamily: "Inter_600SemiBold" },
  modalRoot: { flex: 1, paddingTop: 38 },
  modalHeader: { flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, paddingHorizontal: 18, paddingVertical: 14 },
  eyebrow: { fontSize: 10, letterSpacing: 1, textTransform: "uppercase", fontFamily: "Inter_700Bold" },
  modalTitle: { fontSize: 21, fontFamily: "Inter_700Bold", marginTop: 2 },
  closeButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  modalContent: { padding: 18, paddingBottom: 42, gap: 12 },
  sectionTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginTop: 8 },
  label: { fontSize: 12, fontFamily: "Inter_600SemiBold", marginTop: 4 },
  helper: { fontSize: 12, lineHeight: 18, fontFamily: "Inter_400Regular" },
  choiceWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { minHeight: 40, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, justifyContent: "center" },
  choiceText: { fontSize: 12, fontFamily: "Inter_500Medium" },
  cardioChoice: { borderWidth: 1, borderRadius: 12, padding: 13, gap: 8 },
  healthBox: { borderWidth: 1, borderRadius: 12, padding: 13, marginTop: 4 },
  healthRow: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 9 },
  healthLabel: { flex: 1, fontSize: 13, lineHeight: 19, fontFamily: "Inter_400Regular" },
  primaryButton: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 11, marginTop: 7, paddingHorizontal: 16 },
  primaryButtonText: { color: "#fff", fontSize: 14, fontFamily: "Inter_700Bold" },
  secondaryButton: { minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 11, borderWidth: 1 },
  secondaryButtonText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  cancelTextButton: { minHeight: 40, alignItems: "center", justifyContent: "center" },
  errorText: { fontSize: 13, lineHeight: 19, fontFamily: "Inter_500Medium", marginTop: 5 },
  nameInput: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, fontSize: 14, fontFamily: "Inter_400Regular" },
  bodyText: { fontSize: 13, lineHeight: 20, fontFamily: "Inter_400Regular", marginTop: 3 },
  routineCard: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  routineTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", marginBottom: 3 },
  sourceLink: { paddingVertical: 7 },
  sourceTitle: { fontSize: 12, lineHeight: 18, fontFamily: "Inter_600SemiBold" },
  warningBox: { borderWidth: 1, borderRadius: 11, padding: 12, fontSize: 12, lineHeight: 19, fontFamily: "Inter_400Regular" },
  loadError: { padding: 20 },
});
