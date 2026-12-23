import { useMemo, useState } from "react";
import {
  buildQuickWorkout,
  deriveMuscleRecovery,
  getListExercisesQueryKey,
  getListGymProfilesQueryKey,
  getListWorkoutsQueryKey,
  PLANNER_ADVISORY,
  PLANNER_EQUIPMENT_OPTIONS,
  PLANNER_EQUIPMENT_PRESETS,
  MUSCLE_GROUPS,
  QUICK_WORKOUT_ALL_MUSCLES,
  QUICK_WORKOUT_SHOW_MUSCLES,
  quickWorkoutDraftPath,
  useListExercises,
  useListGymProfiles,
  useListWorkouts,
} from "@workspace/api-client-react";
import type { MuscleGroup, MuscleRecoveryState, PlannerEquipment, QuickWorkoutGoal, QuickWorkoutMuscleFocus } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { Activity, AlertCircle, ArrowRight, Check, Clock3, Dumbbell, HeartPulse, LoaderCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL_HISTORY_PARAMS = { limit: 2_147_483_647, offset: 0 };

const goalOptions: { value: QuickWorkoutGoal; label: string; description: string }[] = [
  { value: "full_body", label: "Full body", description: "A balanced session that favors groups with more estimated recovery." },
  { value: "strength", label: "Strength", description: "Compound resistance movements, prioritized by estimated recovery." },
  { value: "body_pump", label: "Body pump / hypertrophy", description: "A higher-repetition mix with a majority of isolation work when available." },
  { value: "energy", label: "Energy", description: "A short hybrid session combining HIIT-style work and resistance when available." },
  { value: "cardio", label: "Cardio", description: "A cardio-only session, separate from resistance and hybrid Energy." },
];

const stateCopy: Record<MuscleRecoveryState, { label: string; fill: string; swatch: string }> = {
  recent: { label: "Recently worked", fill: "#b83b4c", swatch: "bg-rose-600" },
  partial: { label: "Partially rested", fill: "#d28b35", swatch: "bg-amber-500" },
  rested: { label: "Estimated rest window passed", fill: "#38a89a", swatch: "bg-teal-400" },
  unknown: { label: "Unclear from history", fill: "#65717f", swatch: "bg-slate-500" },
  no_history: { label: "No mapped exposure", fill: "#303b49", swatch: "bg-slate-700" },
};

const muscleShape: Record<MuscleGroup, { x: number; y: number; rx: number; ry: number }[]> = {
  chest: [{ x: 82, y: 85, rx: 14, ry: 10 }, { x: 118, y: 85, rx: 14, ry: 10 }],
  shoulders: [{ x: 64, y: 64, rx: 9, ry: 10 }, { x: 136, y: 64, rx: 9, ry: 10 }],
  biceps: [{ x: 57, y: 91, rx: 6, ry: 13 }, { x: 143, y: 91, rx: 6, ry: 13 }],
  triceps: [{ x: 58, y: 91, rx: 6, ry: 14 }, { x: 142, y: 91, rx: 6, ry: 14 }],
  forearms: [{ x: 49, y: 130, rx: 5, ry: 19 }, { x: 151, y: 130, rx: 5, ry: 19 }],
  abs: [{ x: 100, y: 120, rx: 13, ry: 25 }],
  obliques: [{ x: 83, y: 121, rx: 5, ry: 19 }, { x: 117, y: 121, rx: 5, ry: 19 }],
  lats: [{ x: 82, y: 116, rx: 8, ry: 22 }, { x: 118, y: 116, rx: 8, ry: 22 }],
  upperBack: [{ x: 100, y: 91, rx: 17, ry: 17 }],
  lowerBack: [{ x: 100, y: 139, rx: 11, ry: 12 }],
  quads: [{ x: 83, y: 191, rx: 11, ry: 28 }, { x: 117, y: 191, rx: 11, ry: 28 }],
  glutes: [{ x: 87, y: 160, rx: 13, ry: 12 }, { x: 113, y: 160, rx: 13, ry: 12 }],
  hamstrings: [{ x: 83, y: 198, rx: 10, ry: 28 }, { x: 117, y: 198, rx: 10, ry: 28 }],
  adductors: [{ x: 96, y: 190, rx: 5, ry: 23 }, { x: 104, y: 190, rx: 5, ry: 23 }],
  calves: [{ x: 85, y: 249, rx: 7, ry: 20 }, { x: 115, y: 249, rx: 7, ry: 20 }],
};

function MuscleFigure({
  view,
  recoveries,
}: {
  view: "anterior" | "posterior";
  recoveries: ReturnType<typeof deriveMuscleRecovery>["groups"];
}) {
  const groups = recoveries.filter((item) => item.view === view);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#334352] bg-[linear-gradient(145deg,#111c27_0%,#0b1119_72%)] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,.035)] sm:p-4">
      <div className="mb-2.5 flex items-center justify-between border-b border-white/[.07] pb-2.5">
        <h4 className="text-[11px] font-black uppercase tracking-[.2em] text-slate-100">{view}</h4>
        <span className="rounded-full border border-white/10 bg-white/[.035] px-2 py-1 text-[9px] font-bold uppercase tracking-[.15em] text-slate-500">muscle groups</span>
      </div>
      <div className="grid grid-cols-[minmax(0,.82fr)_minmax(0,1.18fr)] items-center gap-1 sm:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] sm:gap-2">
        <svg viewBox="0 0 200 300" role="img" aria-label={`${view} muscle recovery diagram`} className="mx-auto h-56 w-full max-w-[150px] sm:h-64 sm:max-w-[175px]">
          <circle cx="100" cy="27" r="15" fill="#202a35" stroke="#516070" strokeWidth="2" />
          <path d="M86 44 Q100 38 114 44 L131 54 L145 91 L153 134 L143 138 L132 102 L126 150 L137 176 L127 181 L120 161 L121 225 L128 272 L114 275 L103 230 L97 230 L86 275 L72 272 L79 225 L79 161 L72 181 L62 176 L74 150 L68 102 L57 138 L47 134 L55 91 L69 54 Z"
            fill="#202a35" stroke="#516070" strokeWidth="2" strokeLinejoin="round" />
          {groups.flatMap((group) => (muscleShape[group.group] ?? []).map((shape, index) => (
            <ellipse
              key={`${group.group}-${index}`}
              cx={shape.x}
              cy={shape.y}
              rx={shape.rx}
              ry={shape.ry}
              fill={stateCopy[group.state].fill}
              fillOpacity={group.state === "no_history" || group.state === "unknown" ? 0.72 : 0.92}
              stroke="#101720"
              strokeWidth="1"
            />
          )))}
          <path d="M100 45 L100 157 M100 178 L100 227" stroke="#0d141d" strokeWidth="2" opacity=".8" />
          <title>{view === "anterior" ? "Front of body" : "Back of body"}</title>
        </svg>
        <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1 [scrollbar-color:#405161_transparent] [scrollbar-width:thin] sm:space-y-2">
          {groups.map((item) => (
            <li key={item.group} data-testid={`muscle-status-${item.group}`} className="flex items-start gap-2 rounded-lg px-1.5 py-1 text-[10px] sm:text-xs">
              <span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-[3px] ring-1 ring-white/15" style={{ backgroundColor: stateCopy[item.state].fill }} />
              <span className="min-w-0">
                <span className="block font-bold leading-tight text-slate-100">{item.label}</span>
                <span className="mt-0.5 block leading-snug text-slate-400">
                  {item.state === "unknown"
                    ? "Status unclear"
                    : item.state === "no_history"
                      ? "No mapped history"
                      : `${stateCopy[item.state].label} · ${formatExposureTime(item.lastExposure!.occurredAt)}`}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function formatWorkoutTime(workout: { createdAt: string; date: string }) {
  const time = Date.parse(workout.createdAt);
  const date = Number.isFinite(time) ? new Date(time) : new Date(`${workout.date}T12:00:00`);
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function formatExposureTime(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
}

export default function QuickWorkoutPlannerDialog() {
  const [, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const [goal, setGoal] = useState<QuickWorkoutGoal>("full_body");
  const [muscleFocus, setMuscleFocus] = useState<QuickWorkoutMuscleFocus>("balanced");
  const [strengthMuscleTargets, setStrengthMuscleTargets] = useState<MuscleGroup[]>([...QUICK_WORKOUT_ALL_MUSCLES]);
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [setupType, setSetupType] = useState<"saved_profile" | "bodyweight" | "home_gym" | "full_commercial_gym">("bodyweight");
  const [gymProfileId, setGymProfileId] = useState("");
  const [equipment, setEquipment] = useState<PlannerEquipment[]>([...PLANNER_EQUIPMENT_PRESETS.bodyweight]);
  const [result, setResult] = useState<ReturnType<typeof buildQuickWorkout> | null>(null);

  const { data: exercises, isLoading: exercisesLoading, isError: exercisesError, refetch: retryExercises } =
    useListExercises({}, { query: { enabled: open, queryKey: getListExercisesQueryKey({}) } });
  const { data: workouts, isLoading: workoutsLoading, isError: workoutsError, refetch: retryWorkouts } =
    useListWorkouts(ALL_HISTORY_PARAMS, { query: { enabled: open, queryKey: getListWorkoutsQueryKey(ALL_HISTORY_PARAMS) } });
  const { data: gymProfiles } = useListGymProfiles({ query: { enabled: open, queryKey: getListGymProfilesQueryKey() } });

  const selectedProfile = gymProfiles?.find((profile) => String(profile.id) === gymProfileId);
  const availableInSetup = useMemo<PlannerEquipment[]>(() => {
    if (setupType === "saved_profile") {
      return selectedProfile?.equipmentItems.map((item) => item.equipmentType as PlannerEquipment) ?? [];
    }
    return PLANNER_EQUIPMENT_PRESETS[setupType];
  }, [selectedProfile, setupType]);
  const recovery = useMemo(
    () => deriveMuscleRecovery(workouts ?? [], exercises ?? []),
    [workouts, exercises],
  );

  const changeSetup = (value: typeof setupType) => {
    setSetupType(value);
    setResult(null);
    if (value === "saved_profile") {
      const profile = gymProfiles?.find((item) => String(item.id) === gymProfileId) ?? gymProfiles?.find((item) => item.isDefault) ?? gymProfiles?.[0];
      setGymProfileId(profile ? String(profile.id) : "");
      setEquipment(profile ? [...new Set(profile.equipmentItems.map((item) => item.equipmentType as PlannerEquipment))] : []);
    } else {
      setGymProfileId("");
      setEquipment([...PLANNER_EQUIPMENT_PRESETS[value]]);
    }
  };

  const selectProfile = (id: string) => {
    setGymProfileId(id);
    const profile = gymProfiles?.find((item) => String(item.id) === id);
    setEquipment(profile ? [...new Set(profile.equipmentItems.map((item) => item.equipmentType as PlannerEquipment))] : []);
    setResult(null);
  };

  const generate = () => {
    if (!exercises) return;
    const generated = buildQuickWorkout({
      goal,
      durationMinutes,
      equipment,
      exercises,
      recovery: recovery.groups,
      muscleFocus: goal === "body_pump"
        ? muscleFocus
        : goal === "strength" && strengthMuscleTargets.length === 1
          ? strengthMuscleTargets[0]
          : "balanced",
      ...(goal === "strength" ? { muscleTargets: strengthMuscleTargets } : {}),
    });
    setResult({
      ...generated,
      plan: generated.plan && setupType === "saved_profile" && selectedProfile
        ? { ...generated.plan, gymProfileId: selectedProfile.id }
        : generated.plan,
    });
  };

  const openDraft = () => {
    if (!result?.plan) return;
    setOpen(false);
    setLocation(quickWorkoutDraftPath(result.plan));
  };

  const latest = recovery.latestWorkout;
  const latestWorkoutExercises = latest && exercises
    ? [...new Set(latest.sets.map((set) => exercises.find((item) => item.id === set.exerciseId)?.name).filter(Boolean))]
    : [];

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { setOpen(nextOpen); if (!nextOpen) setResult(null); }}>
      <div className="flex flex-col items-start gap-1">
        <DialogTrigger asChild>
          <Button data-testid="button-quick-workout-planner" size="sm" className="h-9 rounded-full px-4 font-bold">
            <Activity className="mr-2 h-4 w-4" /> Quick workout
          </Button>
        </DialogTrigger>
        <p data-testid="text-quick-workout-planner-description" className="pl-1 text-xs text-muted-foreground">
          Build one editable session using recent workout history.
        </p>
      </div>
      <DialogContent className="max-h-[94dvh] w-[calc(100vw-1rem)] max-w-7xl overflow-y-auto rounded-[22px] border-[#394958] bg-[#101820] p-0 text-slate-100 shadow-[0_28px_90px_rgba(0,0,0,.52)] sm:w-[calc(100vw-2rem)]">
        <div className="relative overflow-hidden border-b border-white/10 bg-[radial-gradient(ellipse_at_top_left,rgba(46,132,119,.16),transparent_48%),#0b1119] px-5 py-5 sm:px-7 sm:py-6">
          <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-16 h-52 w-52 rounded-full border border-teal-300/[.08] sm:h-64 sm:w-64" />
          <DialogHeader className="text-left">
            <div className="mb-3 flex items-center gap-2 text-[10px] font-black uppercase tracking-[.2em] text-teal-300 sm:text-xs">
              <span className="grid h-8 w-8 place-items-center rounded-xl border border-teal-300/15 bg-teal-400/[.08]"><HeartPulse className="h-4 w-4" /></span>
              SilverBullet · Quick planner
            </div>
            <DialogTitle className="max-w-3xl text-[clamp(1.35rem,3vw,2rem)] font-black leading-[1.1] tracking-tight text-white">Train with your recent history in view</DialogTitle>
            <DialogDescription className="max-w-3xl text-xs leading-relaxed text-slate-400 sm:text-sm">
              A single editable workout based on logged exercises and estimated recovery windows—not a readiness test.
            </DialogDescription>
          </DialogHeader>
        </div>
        <div className="grid gap-4 px-4 py-4 sm:gap-5 sm:px-7 sm:py-6 lg:grid-cols-[minmax(0,1.22fr)_minmax(300px,.78fr)]">
          <section className="space-y-4">
            <div className="rounded-2xl border border-[#2b3946] bg-[#151e27] p-3.5 shadow-[0_10px_30px_rgba(0,0,0,.12)] sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-[11px] font-black uppercase tracking-[.16em] text-slate-100 sm:text-xs">Recent muscle exposure</h3>
                  <p className="mt-1.5 text-[11px] text-slate-400 sm:text-xs">Latest logged workout: {latest ? formatWorkoutTime(latest) : "No workout history yet"}</p>
                  {latestWorkoutExercises.length > 0 && <p data-testid="text-latest-workout-context" className="mt-1 text-xs text-slate-300">{latestWorkoutExercises.slice(0, 4).join(" · ")}{latestWorkoutExercises.length > 4 ? ` · +${latestWorkoutExercises.length - 4}` : ""}</p>}
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[.025] px-2.5 py-1 text-[9px] font-bold uppercase tracking-[.12em] text-slate-400 sm:text-[10px]">
                  <Clock3 className="h-3 w-3" /> Timestamp estimate
                </span>
              </div>
              {workoutsLoading || exercisesLoading ? (
                <div className="mt-5 flex min-h-48 items-center justify-center gap-2 text-sm text-slate-400"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading your workout history</div>
              ) : workoutsError || exercisesError ? (
                <div role="alert" className="mt-4 flex items-center justify-between rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">
                  Could not load the workout history or exercise library.
                  <Button data-testid="button-retry-quick-workout-data" type="button" variant="outline" size="sm" onClick={() => { void retryWorkouts(); void retryExercises(); }}>Retry</Button>
                </div>
              ) : (
                <>
                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                    <MuscleFigure view="anterior" recoveries={recovery.groups} />
                    <MuscleFigure view="posterior" recoveries={recovery.groups} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-3 gap-y-2 rounded-xl border border-white/[.08] bg-[#0b1119] px-3 py-2.5 sm:gap-x-4">
                    {(["rested", "partial", "recent", "unknown", "no_history"] as MuscleRecoveryState[]).map((state) => (
                      <span key={state} className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-300">
                        <span className={`h-2.5 w-2.5 rounded-sm ${stateCopy[state].swatch}`} />
                        {state === "rested" ? "Estimated rest window passed" : state === "partial" ? "Partially rested" : state === "recent" ? "Recently worked" : state === "unknown" ? "Unclear from history" : "No mapped exposure"}
                      </span>
                    ))}
                  </div>
                  {recovery.unmappedExerciseCount > 0 && (
                    <p data-testid="status-unmapped-muscle-history" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-100">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      {recovery.unmappedExerciseCount} logged exercise entr{recovery.unmappedExerciseCount === 1 ? "y has" : "ies have"} incomplete or unclear muscle or exercise-type metadata. Unmapped work is not assigned to a muscle group; affected groups are marked unclear, not rested.
                    </p>
                  )}
                </>
              )}
              <p className="mt-3 border-t border-white/[.06] pt-3 text-[10px] leading-relaxed text-slate-500 sm:text-[11px]">
                Estimates use each group’s latest mapped exposure across your logged workout history and its saved timestamp, displayed in your local time. Compound work uses a 48-hour planning window; isolation work uses 24 hours. These are general planning heuristics, not a measure or guarantee of physiological readiness.
              </p>
            </div>
            <div className="flex items-start gap-2 rounded-xl border border-teal-300/10 bg-[linear-gradient(110deg,rgba(31,101,91,.13),rgba(22,31,41,.8)_42%)] p-3 text-[11px] leading-relaxed text-slate-400 sm:text-xs">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
              <p>{PLANNER_ADVISORY}</p>
            </div>
          </section>

          <section className="space-y-4">
            <div className="rounded-2xl border border-[#2b3946] bg-[#151e27] p-3.5 shadow-[0_10px_30px_rgba(0,0,0,.12)] sm:p-5">
              <h3 className="border-b border-white/[.07] pb-3 text-[11px] font-black uppercase tracking-[.16em] text-slate-100 sm:text-xs">Build one session</h3>
              <div className="mt-4 space-y-5">
                <div className="space-y-2">
                  <label htmlFor="quick-workout-goal" className="text-[10px] font-black uppercase tracking-[.14em] text-slate-400">Workout style</label>
                  <Select value={goal} onValueChange={(value) => { setGoal(value as QuickWorkoutGoal); setResult(null); }}>
                    <SelectTrigger id="quick-workout-goal" data-testid="select-quick-workout-goal" className="h-11 rounded-xl border-white/10 bg-[#0b1119] shadow-inner focus:ring-teal-300/30"><SelectValue /></SelectTrigger>
                    <SelectContent>{goalOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
                  </Select>
                  <p className="text-[11px] leading-relaxed text-slate-400 sm:text-xs">{goalOptions.find((option) => option.value === goal)?.description}</p>
                </div>
                {goal === "body_pump" && (
                  <div className="space-y-2">
                    <label htmlFor="quick-workout-muscle-focus" className="text-[10px] font-black uppercase tracking-[.14em] text-slate-400">Muscle focus</label>
                    <Select value={muscleFocus} onValueChange={(value) => { setMuscleFocus(value as QuickWorkoutMuscleFocus); setResult(null); }}>
                      <SelectTrigger id="quick-workout-muscle-focus" data-testid="select-quick-workout-muscle-focus" className="h-11 rounded-xl border-white/10 bg-[#0b1119] shadow-inner focus:ring-teal-300/30"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="balanced">All show muscles</SelectItem>
                        {QUICK_WORKOUT_SHOW_MUSCLES.map((group) => (
                          <SelectItem key={group} value={group}>
                            {MUSCLE_GROUPS.find((item) => item.id === group)?.label ?? group}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-[11px] leading-relaxed text-slate-400 sm:text-xs">
                      Balanced plans spread work across biceps, triceps, chest, shoulders, quads, and abs. Choose one muscle to focus the session.
                    </p>
                  </div>
                )}
                {goal === "strength" && (
                  <fieldset className="space-y-2">
                    <legend className="text-[10px] font-black uppercase tracking-[.14em] text-slate-400">Muscle groups</legend>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <label className="col-span-full flex cursor-pointer items-center gap-2 rounded-lg border border-teal-300/15 bg-teal-300/[.04] px-3 py-2 text-xs font-bold text-slate-100">
                        <Checkbox
                          data-testid="checkbox-quick-workout-all-muscles"
                          checked={strengthMuscleTargets.length === QUICK_WORKOUT_ALL_MUSCLES.length}
                          onCheckedChange={(checked) => {
                            setStrengthMuscleTargets(checked ? [...QUICK_WORKOUT_ALL_MUSCLES] : []);
                            setResult(null);
                          }}
                        />
                        All muscles
                      </label>
                      {MUSCLE_GROUPS.map((group) => (
                        <label key={group.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/[.055] bg-[#101820] px-2.5 py-2 text-[11px] text-slate-300 transition-colors hover:border-teal-300/20 hover:bg-teal-300/[.04] sm:text-xs">
                          <Checkbox
                            data-testid={`checkbox-quick-workout-muscle-${group.id}`}
                            checked={strengthMuscleTargets.includes(group.id)}
                            onCheckedChange={(checked) => {
                              setStrengthMuscleTargets((current) => checked
                                ? [...new Set([...current, group.id])]
                                : current.filter((muscle) => muscle !== group.id));
                              setResult(null);
                            }}
                          />
                          {group.id === "abs" ? "Abs" : group.label}
                        </label>
                      ))}
                    </div>
                    {strengthMuscleTargets.length === 0 && (
                      <p data-testid="status-no-strength-muscles" className="text-xs text-amber-200">
                        Select at least one muscle group to build a strength session.
                      </p>
                    )}
                  </fieldset>
                )}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label htmlFor="quick-workout-duration" className="text-[10px] font-black uppercase tracking-[.14em] text-slate-400">Duration</label>
                    <span data-testid="text-quick-workout-duration" className="rounded-lg border border-teal-300/15 bg-teal-300/[.07] px-2.5 py-1 text-sm font-black tabular-nums text-teal-200">{durationMinutes} min</span>
                  </div>
                  <Slider id="quick-workout-duration" data-testid="slider-quick-workout-duration" min={15} max={90} step={5} value={[durationMinutes]} onValueChange={(value) => { setDurationMinutes(value[0]); setResult(null); }} aria-label="Workout duration in minutes" />
                  <div className="flex justify-between text-[10px] text-slate-500"><span>15 min</span><span>90 min</span></div>
                </div>
                <div className="space-y-2">
                  <label htmlFor="quick-workout-setup" className="text-[10px] font-black uppercase tracking-[.14em] text-slate-400">Equipment setup</label>
                  <Select value={setupType} onValueChange={(value) => changeSetup(value as typeof setupType)}>
                    <SelectTrigger id="quick-workout-setup" data-testid="select-quick-workout-setup" className="h-11 rounded-xl border-white/10 bg-[#0b1119] shadow-inner focus:ring-teal-300/30"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="saved_profile">Saved gym profile</SelectItem>
                      <SelectItem value="bodyweight">Bodyweight</SelectItem>
                      <SelectItem value="home_gym">Home gym</SelectItem>
                      <SelectItem value="full_commercial_gym">Full commercial gym</SelectItem>
                    </SelectContent>
                  </Select>
                  {setupType === "saved_profile" && (
                    gymProfiles?.length ? (
                      <Select value={gymProfileId} onValueChange={selectProfile}>
                        <SelectTrigger data-testid="select-quick-workout-profile" className="h-11 rounded-xl border-white/10 bg-[#0b1119] shadow-inner focus:ring-teal-300/30"><SelectValue placeholder="Choose a gym" /></SelectTrigger>
                        <SelectContent>{gymProfiles.map((profile) => <SelectItem key={profile.id} value={String(profile.id)}>{profile.name}</SelectItem>)}</SelectContent>
                      </Select>
                    ) : <p className="rounded-lg border border-dashed border-white/15 p-3 text-xs text-slate-400">No saved gym profiles. Choose a preset instead.</p>
                  )}
                  <fieldset className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-1 sm:grid-cols-3">
                    <legend className="sr-only">Available equipment</legend>
                    {PLANNER_EQUIPMENT_OPTIONS.filter((option) => availableInSetup.includes(option.value)).map((option) => (
                      <label key={option.value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-white/[.055] bg-[#101820] px-2.5 py-2 text-[11px] text-slate-300 transition-colors hover:border-teal-300/20 hover:bg-teal-300/[.04] sm:text-xs">
                        <Checkbox data-testid={`checkbox-quick-equipment-${option.value.replaceAll("/", "-").replaceAll(" ", "-")}`} checked={equipment.includes(option.value)} onCheckedChange={(checked) => {
                          setEquipment((current) => checked
                            ? [...new Set([...current, option.value])]
                            : current.filter((item) => item !== option.value));
                          setResult(null);
                        }} />
                        {option.label}
                      </label>
                    ))}
                    {!availableInSetup.length && <p className="col-span-full text-xs text-slate-400">Choose a saved profile with equipment or use a preset.</p>}
                  </fieldset>
                </div>
              </div>
            </div>
            {result?.reason === "duration" && <p role="alert" className="text-sm text-rose-300">Choose a duration from 15 to 90 minutes.</p>}
            {result?.reason === "no_compatible_exercises" && (
              <p data-testid="status-no-quick-exercises" role="alert" className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-100">
                {result.note ?? "No exercises match this workout style and equipment selection."} Try another setup, muscle focus, or enable more equipment. No workout has been created.
              </p>
            )}
            {result?.reason === "insufficient_goal_mix" && (
              <p data-testid="status-insufficient-quick-mix" role="alert" className="rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-relaxed text-amber-100">
                {result.note ?? "The available exercise library does not support this workout mix with your current equipment."} Choose another style or adjust equipment. No workout has been created.
              </p>
            )}
            {result?.plan && (
              <div data-testid="quick-workout-result" className="rounded-2xl border border-teal-300/20 bg-[linear-gradient(145deg,rgba(29,105,91,.16),rgba(15,24,31,.94)_55%)] p-4 shadow-[0_12px_32px_rgba(0,0,0,.16)]">
                <div className="flex items-center gap-2 text-sm font-black text-teal-100"><Check className="h-4 w-4" /> Editable draft ready</div>
                <p className="mt-1 text-xs text-slate-400">{result.plan.exercises.length} exercise{result.plan.exercises.length === 1 ? "" : "s"} · about {result.plan.estimatedMinutes} of {result.plan.durationMinutes} min · nothing has been saved.</p>
                <ul className="mt-3 divide-y divide-white/[.07]">
                  {result.plan.exercises.map((item) => <li key={item.exerciseId} className="flex items-center justify-between gap-2 text-xs">
                    <span className="py-2 font-semibold text-slate-200">{item.exerciseName}</span>
                    <span className="shrink-0 rounded-md bg-black/20 px-2 py-1 text-[10px] font-semibold tabular-nums text-slate-400">{item.durationSeconds ? `${Math.round(item.durationSeconds / 60)} min` : `${item.sets} × ${item.reps}`}</span>
                  </li>)}
                </ul>
                {result.note && <p className="mt-2 text-xs leading-relaxed text-amber-200">{result.note}</p>}
                <Button data-testid="button-open-quick-workout-draft" className="mt-4 h-11 w-full rounded-xl font-bold shadow-sm" onClick={openDraft}>
                  Open in workout logger <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            )}
            <Button data-testid="button-generate-quick-workout" className="h-12 w-full rounded-xl font-black tracking-[.025em] shadow-[0_8px_22px_rgba(16,116,91,.2)]" onClick={generate} disabled={exercisesLoading || exercisesError || workoutsLoading || workoutsError || goal === "strength" && strengthMuscleTargets.length === 0}>
              <Dumbbell className="mr-2 h-4 w-4" /> Recommend my workout
            </Button>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
