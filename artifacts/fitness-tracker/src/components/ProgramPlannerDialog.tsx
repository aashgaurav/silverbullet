import { useMemo, useState } from "react";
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
  PlannedProgramInput,
  PlannerEquipment,
  PlannerExerciseVariety,
  PlannerGoal,
  PlannerSetupType,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, ArrowRight, Check, Dumbbell, HeartPulse, LoaderCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type HealthFlags = {
  highBloodPressure: boolean;
  heartOrCirculatoryCondition: boolean;
  otherLimitation: boolean;
};

const goals: PlannerGoal[] = [
  "weight_loss",
  "muscle_gain",
  "muscle_maintenance",
  "muscle_endurance",
  "cardio_capacity",
];
const exerciseVarieties: { value: PlannerExerciseVariety; label: string; description: string }[] = [
  { value: "standard", label: "Standard", description: "Use distinct sessions each week, then repeat those routines through the program." },
  { value: "high", label: "High variety", description: "Use distinct sessions each week and rotate exercise lists every two weeks." },
];
const setupLabels: Record<PlannerSetupType, string> = {
  saved_profile: "Saved gym profile",
  bodyweight: "Bodyweight",
  home_gym: "Home gym",
  full_commercial_gym: "Full commercial gym",
};
const emptyHealth: HealthFlags = {
  highBloodPressure: false,
  heartOrCirculatoryCondition: false,
  otherLimitation: false,
};
const prettyEquipment = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function ProgramPlannerDialog() {
  const queryClient = useQueryClient();
  const { data: exercises, isLoading: exercisesLoading, isError: exercisesError, refetch: refetchExercises } = useListExercises({});
  const { data: gymProfiles, isLoading: profilesLoading, isError: profilesError, refetch: refetchProfiles } = useListGymProfiles();
  const createPlannedProgram = useCreatePlannedProgram();

  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"inputs" | "review">("inputs");
  const [goal, setGoal] = useState<PlannerGoal>("muscle_gain");
  const [daysPerWeek, setDaysPerWeek] = useState("3");
  const [sessionMinutes, setSessionMinutes] = useState("35");
  const [exerciseVariety, setExerciseVariety] = useState<PlannerExerciseVariety>("standard");
  const [includeCardio, setIncludeCardio] = useState(false);
  const [setupType, setSetupType] = useState<PlannerSetupType>("bodyweight");
  const [gymProfileId, setGymProfileId] = useState("");
  const [equipment, setEquipment] = useState<PlannerEquipment[]>([...PLANNER_EQUIPMENT_PRESETS.bodyweight]);
  const [health, setHealth] = useState<HealthFlags>(emptyHealth);
  const [programName, setProgramName] = useState("");
  const [description, setDescription] = useState("");
  const [planResult, setPlanResult] = useState<ReturnType<typeof buildWorkoutPlan> | null>(null);
  const [saveError, setSaveError] = useState("");

  const selectedProfile = useMemo(
    () => gymProfiles?.find((profile) => String(profile.id) === gymProfileId),
    [gymProfiles, gymProfileId],
  );
  const plannerEquipmentContext = useMemo(
    () => setupType === "saved_profile" && selectedProfile
      ? equipmentContextFromProfile(selectedProfile, equipment)
      : {
          setupType: setupType as Exclude<PlannerSetupType, "saved_profile">,
          gymProfileId: null,
          profileName: null,
          availableEquipment: equipment,
        },
    [equipment, selectedProfile, setupType],
  );
  const hasHealthFlag = hasHealthLimitation(health);
  const cardioAvailability = getOptionalCardioAvailability(goal, Number(daysPerWeek), equipment, exercises ?? []);

  const resetDialog = () => {
    setStep("inputs");
    setGoal("muscle_gain");
    setDaysPerWeek("3");
    setSessionMinutes("35");
    setExerciseVariety("standard");
    setIncludeCardio(false);
    setSetupType("bodyweight");
    setGymProfileId("");
    setEquipment([...PLANNER_EQUIPMENT_PRESETS.bodyweight]);
    setHealth(emptyHealth);
    setProgramName("");
    setDescription("");
    setPlanResult(null);
    setSaveError("");
  };

  const changeSetup = (value: PlannerSetupType) => {
    setSetupType(value);
    setPlanResult(null);
    if (value === "saved_profile") {
      const profile = gymProfiles?.find((item) => String(item.id) === gymProfileId) ?? gymProfiles?.[0];
      setGymProfileId(profile ? String(profile.id) : "");
      setEquipment(profile ? [...new Set(profile.equipmentItems.map((item) => item.equipmentType))] : []);
    } else {
      setGymProfileId("");
      setEquipment([...PLANNER_EQUIPMENT_PRESETS[value]]);
    }
  };

  const chooseProfile = (id: string) => {
    setGymProfileId(id);
    const profile = gymProfiles?.find((item) => String(item.id) === id);
    if (profile) setEquipment([...new Set(profile.equipmentItems.map((item) => item.equipmentType))]);
    setPlanResult(null);
  };

  const toggleEquipment = (value: PlannerEquipment, checked: boolean) => {
    setEquipment((current) => checked
      ? [...new Set([...current, value])]
      : current.filter((item) => item !== value));
    setPlanResult(null);
  };

  const buildPreview = () => {
    if (!exercises || exercisesLoading || exercisesError) return;
    const frequency = Number(daysPerWeek);
    const duration = Number(sessionMinutes);
    const result = buildWorkoutPlan({
      goal,
      exerciseVariety,
      daysPerWeek: frequency,
      sessionMinutes: duration,
      includeCardio,
      equipmentContext: plannerEquipmentContext,
      exercises,
    });
    setPlanResult(result);
    setSaveError("");
    if (result.plan) {
      setProgramName(`${goalLabel(goal)} · ${frequency} days`);
      setDescription("");
      setStep("review");
    }
  };

  const savePlan = () => {
    if (!planResult?.plan || !programName.trim()) return;
    const plan = planResult.plan;
    // Deliberately construct only the PlannedProgramInput contract. Health answers stay local.
    const payload: PlannedProgramInput = {
      name: programName.trim(),
      description: description.trim() || `${plan.weeklyStructure}\n\nProgression: ${plan.progression}\n\nRecovery: ${plan.recovery}`,
      daysPerWeek: plan.daysPerWeek,
      goal: plan.goal,
      mesocycleWeeks: plan.mesocycleWeeks,
      exerciseVariety: plan.exerciseVariety,
      sessionMinutes: plan.routines[0]?.timeEstimate.targetMinutes,
      equipmentContext: plannerEquipmentContext,
      routines: plan.routines.map((routine) => ({
        name: routine.name,
        dayOfWeek: routine.dayOfWeek,
        exercises: routine.exercises.map(({ exerciseId, sets, reps, durationSeconds, restSeconds, order }) => ({
          exerciseId,
          sets,
          ...(reps === undefined ? {} : { reps }),
          ...(durationSeconds === undefined ? {} : { durationSeconds }),
          ...(restSeconds === undefined ? {} : { restSeconds }),
          order,
        })),
      })),
    };
    setSaveError("");
    createPlannedProgram.mutate({ data: payload }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListProgramsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getListRoutinesQueryKey() });
        setOpen(false);
        resetDialog();
      },
      onError: () => setSaveError("Your plan could not be saved. Your inputs are still here—please try again."),
    });
  };

  const closeDialog = (nextOpen: boolean) => {
    if (!nextOpen && createPlannedProgram.isPending) return;
    setOpen(nextOpen);
    if (!nextOpen) resetDialog();
  };

  return (
    <Dialog open={open} onOpenChange={closeDialog}>
      <DialogTrigger asChild>
        <Button data-testid="button-build-plan" variant="outline" className="rounded-full px-5 font-bold uppercase tracking-wider">
          <Dumbbell className="mr-2 h-4 w-4" /> Build a plan
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] max-w-3xl overflow-y-auto rounded-2xl p-0">
        <div className="border-b border-border/70 bg-secondary/35 px-5 py-5 sm:px-7">
          <DialogHeader className="text-left">
            <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-primary">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-primary/10"><Dumbbell className="h-4 w-4" /></span>
              SilverBullet planner
            </div>
            <DialogTitle className="text-2xl font-black tracking-tight">
              {step === "inputs" ? "Build a practical plan" : "Review your plan"}
            </DialogTitle>
            <DialogDescription>
              {step === "inputs" ? "A clear starting structure, built around your goal and the equipment you have." : "Check each session and prescription before adding this plan to Programs."}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex items-center gap-2" aria-label={`Step ${step === "inputs" ? "1" : "2"} of 2`}>
            <span className={`h-1.5 flex-1 rounded-full ${step === "inputs" ? "bg-primary" : "bg-primary"}`} />
            <span className={`h-1.5 flex-1 rounded-full ${step === "review" ? "bg-primary" : "bg-border"}`} />
            <span className="ml-1 text-xs font-semibold text-muted-foreground">{step === "inputs" ? "01 / 02" : "02 / 02"}</span>
          </div>
        </div>

        <div className="space-y-6 px-5 py-5 sm:px-7 sm:py-6">
          {step === "inputs" ? (
            <>
              <section className="grid gap-5 sm:grid-cols-3">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground" htmlFor="planner-goal">Training goal</label>
                  <Select value={goal} onValueChange={(value) => { setGoal(value as PlannerGoal); setPlanResult(null); }}>
                    <SelectTrigger id="planner-goal" data-testid="select-planner-goal"><SelectValue /></SelectTrigger>
                    <SelectContent>{goals.map((item) => <SelectItem key={item} value={item}>{goalLabel(item)}</SelectItem>)}</SelectContent>
                  </Select>
                  <p className="text-xs leading-relaxed text-muted-foreground">Choose the outcome you want your training to support.</p>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground" htmlFor="planner-frequency">Sessions each week</label>
                  <Select value={daysPerWeek} onValueChange={(value) => { setDaysPerWeek(value); setPlanResult(null); }}>
                    <SelectTrigger id="planner-frequency" data-testid="select-planner-frequency"><SelectValue /></SelectTrigger>
                    <SelectContent>{Array.from({ length: 6 }, (_, index) => String(index + 1)).map((value) => <SelectItem key={value} value={value}>{value} {value === "1" ? "session" : "sessions"}</SelectItem>)}</SelectContent>
                  </Select>
                  <p className="text-xs leading-relaxed text-muted-foreground">Pick a rhythm you can return to consistently.</p>
                  {Number(daysPerWeek) === 6 && (
                    <p data-testid="note-six-session-recovery" className="text-xs leading-relaxed text-muted-foreground">
                      With six workouts per week, rest days between workouts are recommended to let your muscles recover. This schedule includes one full rest day; choose fewer sessions if you need more recovery.
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground" htmlFor="planner-session-minutes">Minutes per session</label>
                  <Input
                    id="planner-session-minutes"
                    data-testid="input-planner-session-minutes"
                    type="number"
                    min={PLANNER_SESSION_MINUTES.min}
                    max={PLANNER_SESSION_MINUTES.max}
                    step="1"
                    inputMode="numeric"
                    aria-invalid={planResult?.reason === "duration"}
                    value={sessionMinutes}
                    onChange={(event) => { setSessionMinutes(event.target.value); setPlanResult(null); }}
                  />
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Choose {PLANNER_SESSION_MINUTES.min}–{PLANNER_SESSION_MINUTES.max} minutes. The estimate includes warm-up, work, rest, and transitions.
                  </p>
                </div>
              </section>

              <section className="space-y-2">
                <fieldset className="space-y-2">
                  <legend className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Exercise variety</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {exerciseVarieties.map((option) => (
                      <label
                        key={option.value}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${exerciseVariety === option.value ? "border-primary bg-primary/5" : "border-border/70 bg-card"}`}
                      >
                        <input
                          type="radio"
                          name="planner-exercise-variety"
                          data-testid={`radio-planner-variety-${option.value}`}
                          value={option.value}
                          checked={exerciseVariety === option.value}
                          onChange={() => { setExerciseVariety(option.value); setPlanResult(null); }}
                          className="mt-1 accent-primary"
                        />
                        <span>
                          <span className="block text-sm font-bold">{option.label}</span>
                          <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{option.description}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </section>

              <section className="space-y-3 rounded-xl border border-border/70 bg-card p-4 sm:p-5">
                <div>
                  <h3 className="text-sm font-bold">Where will you train?</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Start with a saved profile or a setup, then adjust what is available.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-muted-foreground" htmlFor="planner-setup">Equipment setup</label>
                    <Select value={setupType} onValueChange={(value) => changeSetup(value as PlannerSetupType)}>
                      <SelectTrigger id="planner-setup" data-testid="select-planner-setup"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {(["saved_profile", "bodyweight", "home_gym", "full_commercial_gym"] as PlannerSetupType[]).map((item) =>
                          <SelectItem key={item} value={item}>{setupLabels[item]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  {setupType === "saved_profile" && (
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-muted-foreground" htmlFor="planner-profile">Saved profile</label>
                      {profilesLoading ? <div className="h-9 animate-pulse rounded-md bg-muted" /> : profilesError ? (
                        <div className="flex items-center justify-between rounded-md border border-destructive/30 px-3 py-2 text-xs text-destructive">
                          Could not load gym profiles <button type="button" className="font-bold underline" onClick={() => refetchProfiles()}>Retry</button>
                        </div>
                      ) : (gymProfiles?.length ?? 0) > 0 ? (
                        <Select value={gymProfileId} onValueChange={chooseProfile}>
                          <SelectTrigger id="planner-profile" data-testid="select-planner-profile"><SelectValue placeholder="Choose a profile" /></SelectTrigger>
                          <SelectContent>{gymProfiles?.map((profile) => <SelectItem key={profile.id} value={String(profile.id)}>{profile.name}{profile.isDefault ? " · Default" : ""}</SelectItem>)}</SelectContent>
                        </Select>
                      ) : <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">No saved profiles yet. Choose a preset instead.</p>}
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-muted-foreground">Available equipment</p>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3">
                    {PLANNER_EQUIPMENT_OPTIONS.map((option) => {
                      const availableInSetup = setupType === "saved_profile"
                        ? selectedProfile?.equipmentItems.some((item) => item.equipmentType === option.value) ?? false
                        : PLANNER_EQUIPMENT_PRESETS[setupType].includes(option.value);
                      if (!availableInSetup) return null;
                      const checked = equipment.includes(option.value);
                      return (
                        <label key={option.value} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm hover:bg-secondary/60">
                          <Checkbox data-testid={`checkbox-equipment-${option.value.replaceAll("/", "-")}`} checked={checked} onCheckedChange={(value) => toggleEquipment(option.value, value === true)} />
                          <span>{option.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </section>

              {cardioAvailability.showOption && (
                <section className="space-y-2 rounded-xl border border-border/70 bg-card p-4">
                  <label className="flex cursor-pointer items-start gap-3">
                    <Checkbox
                      data-testid="checkbox-planner-include-cardio"
                      disabled={!cardioAvailability.canInclude && !includeCardio}
                      checked={includeCardio}
                      onCheckedChange={(value) => { setIncludeCardio(value === true); setPlanResult(null); }}
                    />
                    <span>
                      <span className="block text-sm font-semibold">Include a 10-minute cardio block</span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                        Leave this off to plan cardio separately from your {goalLabel(goal).toLowerCase()} workouts.
                      </span>
                    </span>
                  </label>
                  <p className="pl-7 text-xs leading-relaxed text-muted-foreground">
                    {exercisesLoading
                      ? "Checking compatible cardio exercises…"
                      : exercisesError
                        ? "Could not check cardio availability. Retry loading exercises to enable this option."
                        : cardioAvailability.canInclude
                          ? `Your setup has enough compatible cardio exercises for all ${cardioAvailability.requiredExerciseCount} weekly sessions.`
                          : cardioAvailability.compatibleExerciseCount === 0
                            ? "No compatible cardio exercises are available in this setup. Choose a setup with cardio equipment or adjust available equipment to see this option."
                            : `Only ${cardioAvailability.compatibleExerciseCount} compatible cardio exercises are available; ${cardioAvailability.requiredExerciseCount} are needed to add one to every weekly session. Choose a setup with more compatible equipment.`}
                  </p>
                </section>
              )}

              <section className="space-y-3">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 rounded-lg bg-accent p-2 text-accent-foreground"><HeartPulse className="h-4 w-4" /></span>
                  <div>
                    <h3 className="text-sm font-bold">A quick health check <span className="font-normal text-muted-foreground">· optional</span></h3>
                    <p className="mt-1 text-xs text-muted-foreground">Your answers stay in this dialog and are not saved with your plan.</p>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {([
                    ["highBloodPressure", "High blood pressure"],
                    ["heartOrCirculatoryCondition", "Heart or circulatory condition"],
                    ["otherLimitation", "Other health or injury limitation"],
                  ] as const).map(([key, label]) => (
                    <label key={key} className="flex cursor-pointer items-start gap-2 rounded-xl border border-border/70 p-3 text-xs leading-relaxed">
                      <Checkbox data-testid={`checkbox-health-${key}`} checked={health[key]} onCheckedChange={(value) => setHealth((current) => ({ ...current, [key]: value === true }))} />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </section>

              <div className="space-y-3">
                <div className="flex items-start gap-2 rounded-xl border border-border/70 bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <p>{PLANNER_ADVISORY}</p>
                </div>
                {hasHealthFlag && (
                  <div role="status" data-testid="warning-clinician-clearance" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs font-medium leading-relaxed text-destructive">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>{PLANNER_CLEARANCE_WARNING}</p>
                  </div>
                )}
              </div>

              {(exercisesError || exercisesLoading) && (
                <div className="flex items-center justify-between rounded-xl border border-border/70 p-3 text-sm text-muted-foreground">
                  {exercisesLoading ? <><span className="h-4 w-40 animate-pulse rounded bg-muted" /><LoaderCircle className="h-4 w-4 animate-spin" /></> : <>
                    Exercise library could not be loaded.
                    <Button type="button" variant="outline" size="sm" onClick={() => refetchExercises()}>Retry</Button>
                  </>}
                </div>
              )}
              {planResult?.reason === "insufficient_equipment" && (
                <div role="alert" data-testid="status-insufficient-exercises" className="rounded-xl border border-accent-border bg-accent/60 p-4 text-sm">
                  <p className="font-bold">Not enough compatible exercises yet</p>
                  <p className="mt-1 text-muted-foreground">
                    This goal needs at least {planResult.requiredExerciseCount} compatible exercises per session; {planResult.availableExerciseCount} match your current setup. Select more equipment above, switch to a broader preset, or choose another goal. No plan has been created.
                  </p>
                </div>
              )}
              {planResult?.reason === "insufficient_variety" && (
                <div role="alert" data-testid="status-insufficient-variety" className="rounded-xl border border-accent-border bg-accent/60 p-4 text-sm">
                  <p className="font-bold">Not enough compatible exercises for this variety setting</p>
                  <p className="mt-1 text-muted-foreground">
                    {exerciseVariety === "high"
                      ? "High variety needs enough compatible exercises to give every session a different list in each two-week block."
                      : "This schedule needs enough compatible exercises to keep all sessions distinct within the week."}
                    {" "}Select more equipment, add compatible exercises to your library, or choose fewer sessions. No plan has been created.
                  </p>
                  {exerciseVariety === "high" && (
                    <Button
                      type="button"
                      data-testid="button-use-standard-variety"
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={() => { setExerciseVariety("standard"); setPlanResult(null); }}
                    >
                      Use Standard instead
                    </Button>
                  )}
                </div>
              )}
              {planResult?.reason === "frequency" && (
                <p role="alert" className="text-sm text-destructive">Choose between 1 and 6 sessions per week.</p>
              )}
              {planResult?.reason === "duration" && (
                <p role="alert" data-testid="status-invalid-session-minutes" className="text-sm text-destructive">
                  Choose a whole number from {PLANNER_SESSION_MINUTES.min} to {PLANNER_SESSION_MINUTES.max} minutes per session.
                </p>
              )}
              <div className="flex flex-col-reverse gap-2 border-t border-border/60 pt-4 sm:flex-row sm:justify-end">
                <Button type="button" variant="ghost" onClick={() => closeDialog(false)}>Cancel</Button>
                <Button type="button" data-testid="button-generate-plan" onClick={buildPreview} disabled={exercisesLoading || exercisesError || (setupType === "saved_profile" && (!selectedProfile || profilesLoading || profilesError))}>
                  Preview plan <ArrowRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </>
          ) : planResult?.plan ? (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-secondary/55 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Goal</p><p className="mt-1 font-bold">{goalLabel(planResult.plan.goal)}</p></div>
                <div className="rounded-xl bg-secondary/55 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Weekly rhythm</p><p className="mt-1 font-bold">{planResult.plan.daysPerWeek} sessions / week</p></div>
                <div className="rounded-xl bg-secondary/55 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Training block</p><p className="mt-1 font-bold">{planResult.plan.mesocycleWeeks} weeks</p></div>
                <div className="rounded-xl bg-secondary/55 p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Exercise variety</p><p className="mt-1 font-bold">{planResult.plan.exerciseVariety === "high" ? "High" : "Standard"}</p></div>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">{planResult.plan.mesocycleRationale}</p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {sessionMinutes} min per session · {formatProgramEquipment(plannerEquipmentContext)}
              </p>
              <section className="space-y-2 rounded-xl border border-primary/20 bg-primary/5 p-4">
                <h3 className="text-sm font-bold">Weekly structure</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{planResult.plan.weeklyStructure}</p>
              </section>
              <section className="space-y-3">
                <div>
                  <h3 className="text-sm font-bold">Your sessions</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Prescriptions are starting points. Estimates include warm-up, work, rest, and transitions.</p>
                </div>
                <div className="space-y-3">
                  {planResult.plan.routines.map((routine, index) => (
                    <article key={`${routine.name}-${routine.dayOfWeek}`} data-testid={`card-planned-routine-${index}`} className="overflow-hidden rounded-xl border border-border/70">
                      <div className="flex items-center justify-between gap-3 bg-secondary/45 px-4 py-3">
                        <div><p className="font-bold">{routine.name}</p><p className="text-xs text-muted-foreground">{routine.dayOfWeek}</p></div>
                        <div className="text-right">
                          <p className="text-sm font-bold">~{routine.timeEstimate.totalMinutes} min</p>
                          <p className="text-[10px] text-muted-foreground">target {routine.timeEstimate.targetMinutes} min</p>
                        </div>
                        <span className="rounded-full bg-background px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{routine.exercises.length} movements</span>
                      </div>
                      <ol className="divide-y divide-border/60">
                        {routine.exercises.map((exercise, exerciseIndex) => (
                          <li key={`${exercise.exerciseId}-${exercise.order}`} data-testid={`row-planned-exercise-${index}-${exerciseIndex}`} className="flex items-start gap-3 px-4 py-3">
                            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">{exerciseIndex + 1}</span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold">{exercise.exerciseName}</p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {exercise.durationSeconds
                                  ? `${exercise.sets} × ${exercise.durationSeconds < 60 ? `${exercise.durationSeconds}s` : `${Math.round(exercise.durationSeconds / 60)} min`}${exercise.restSeconds ? ` · ${exercise.restSeconds}s rest` : ""}`
                                  : `${exercise.sets} sets${exercise.reps ? ` × ${exercise.reps} reps` : ""}${exercise.restSeconds ? ` · ${exercise.restSeconds}s rest` : ""}`}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                      <div className="space-y-2 border-t border-border/60 bg-muted/30 px-4 py-3">
                        <p className="text-xs text-muted-foreground">
                          Warm-up {routine.timeEstimate.warmupMinutes}m · work {routine.timeEstimate.exerciseMinutes}m · rest {routine.timeEstimate.restMinutes}m · transitions {routine.timeEstimate.transitionMinutes}m
                        </p>
                        {routine.timeEstimate.overTargetMinutes > 0 && (
                          <p role="status" data-testid={`warning-session-over-target-${index}`} className="text-xs font-semibold text-accent-foreground">
                            The minimum goal-aligned prescription is about {routine.timeEstimate.overTargetMinutes} minutes over your target. Increase session time rather than cutting below the recommended starting structure.
                          </p>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{planResult.plan.timeEstimateAssumptions}</p>
              </section>
              <section className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border/70 p-4">
                  <h3 className="text-sm font-bold">Progression</h3>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{planResult.plan.progression}</p>
                </div>
                <div className="rounded-xl border border-border/70 p-4">
                  <h3 className="text-sm font-bold">Recovery</h3>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{planResult.plan.recovery}</p>
                </div>
              </section>
              <section className="space-y-3 rounded-xl border border-border/70 p-4">
                <div>
                  <h3 className="text-sm font-bold">Save to Programs</h3>
                  <p className="mt-1 text-xs text-muted-foreground">Give this plan a name. You can edit routines later from Programs.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="planned-program-name" className="text-xs font-semibold">Program name</label>
                    <Input id="planned-program-name" data-testid="input-planned-program-name" maxLength={100} value={programName} onChange={(event) => setProgramName(event.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="planned-program-description" className="text-xs font-semibold">Description <span className="font-normal text-muted-foreground">· optional</span></label>
                    <Textarea id="planned-program-description" data-testid="input-planned-program-description" maxLength={2000} rows={2} placeholder="Add a note for your future self" value={description} onChange={(event) => setDescription(event.target.value)} />
                  </div>
                </div>
              </section>

              <section className="space-y-3 rounded-xl bg-muted/45 p-4">
                <h3 className="text-sm font-bold">Sources and limitations</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">This plan uses only exercises currently in your library that match the selected equipment. The library may not represent every suitable movement. It does not adapt to your training history, performance, technique, or individual needs; no starting loads are assumed. Weight-loss outcomes are not guaranteed.</p>
                <ul className="space-y-2">
                  {PLANNER_SOURCES.map((source) => (
                    <li key={source.url} className="text-xs leading-relaxed">
                      <a data-testid="link-planner-source" href={source.url} target="_blank" rel="noreferrer" className="font-semibold text-primary underline underline-offset-2">{source.label}</a>
                      <p className="mt-0.5 text-muted-foreground">{source.note}</p>
                    </li>
                  ))}
                </ul>
              </section>
              <div className="space-y-3">
                <div className="flex items-start gap-2 rounded-xl border border-border/70 bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><p>{PLANNER_ADVISORY}</p>
                </div>
                {hasHealthFlag && <div role="status" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs font-medium leading-relaxed text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><p>{PLANNER_CLEARANCE_WARNING}</p></div>}
              </div>
              {saveError && <p role="alert" data-testid="error-save-planned-program" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm font-semibold text-destructive">{saveError}</p>}
              <div className="flex flex-col-reverse gap-2 border-t border-border/60 pt-4 sm:flex-row sm:justify-between">
                <Button type="button" variant="ghost" onClick={() => closeDialog(false)} disabled={createPlannedProgram.isPending}>Cancel</Button>
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                  <Button type="button" variant="outline" onClick={() => { setStep("inputs"); setSaveError(""); }} disabled={createPlannedProgram.isPending}><ArrowLeft className="mr-1 h-4 w-4" /> Edit inputs</Button>
                  <Button type="button" data-testid="button-save-planned-program" onClick={savePlan} disabled={!programName.trim() || createPlannedProgram.isPending}>
                    {createPlannedProgram.isPending ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> Saving plan</> : <><Check className="mr-2 h-4 w-4" /> Save plan</>}
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
