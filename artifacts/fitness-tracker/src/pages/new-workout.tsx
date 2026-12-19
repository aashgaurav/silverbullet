import { useState, useEffect, useRef } from "react";
import { calculatePlateLoad } from "@workspace/body-composition";
import { matchesExerciseSearch, useCreateWorkout, useListExercises, useGetProfile, useGetRoutine, useListGymProfiles, getGetRoutineQueryKey, getListExercisesQueryKey, getListWorkoutsQueryKey, getGetDashboardSummaryQueryKey, getGetRecentActivityQueryKey } from "@workspace/api-client-react";
import type { Exercise, GymProfile } from "@workspace/api-client-react";
import { useLocation, useSearch } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calculator, Dumbbell, Plus, Save, Trash2, X, Check, ChevronLeft, Clock, Search, Timer, ArrowDown, ArrowUp, Bell, Minus, MapPin } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ExerciseCreator } from "@/components/exercise-creator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type SetRow = {
  weight: number | "";
  reps: number | "";
  durationSeconds: number | "";
  distanceKm: number | "";
  completed: boolean;
};

type ExerciseGroup = {
  exerciseId: number;
  exerciseName: string;
  modality: Exercise["modality"];
  equipment?: string | null;
  primaryEquipment?: string | null;
  sets: SetRow[];
};

const modalityLabel = (value: Exercise["modality"]) => ({
  "for-time": "For Time",
  timed: "For Time",
  hiit: "HIIT",
  amrap: "AMRAP",
  emom: "EMOM",
  yoga: "Yoga",
  stretching: "Stretching",
  hypertrophy: "Hypertrophy",
  ladders: "Ladders",
  strength: "Strength",
  power: "Power",
  cardio: "Cardio",
}[value] ?? value);
const isWeightedModality = (modality: Exercise["modality"]) =>
  modality === "strength" || modality === "power" || modality === "hypertrophy" || modality === "ladders";
const isDurationOnlyModality = (modality: Exercise["modality"]) =>
  !isWeightedModality(modality) && modality !== "cardio";
const isBarbellEquipment = (...values: Array<string | null | undefined>) =>
  values.some((value) => value?.trim().toLowerCase() === "barbell");

function BarbellPlateSetup({ group, gymProfile }: { group: ExerciseGroup; gymProfile?: GymProfile }) {
  const [open, setOpen] = useState(false);
  const savedBarWeight = gymProfile?.equipmentItems.find((item) => item.equipmentType === "barbell" && item.weightKg != null)?.weightKg;
  const [barWeight, setBarWeight] = useState("20");
  useEffect(() => {
    setBarWeight(String(savedBarWeight ?? 20));
  }, [gymProfile?.id, savedBarWeight]);

  const inventory = gymProfile?.equipmentItems
    .filter((item) => item.equipmentType === "plate")
    .map((item) => ({ quantity: item.quantity, weightKg: item.weightKg })) ?? [];
  const targets = group.sets.flatMap((set, index) => set.weight === "" ? [] : [{
    setNumber: index + 1,
    targetWeight: Number(set.weight),
    result: calculatePlateLoad(Number(barWeight), Number(set.weight), inventory),
  }]);

  return <div className="border-t border-border/30 px-4 py-2">
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-expanded={open}
      aria-controls={`plate-setup-${group.exerciseId}`}
      onClick={() => setOpen((value) => !value)}
      className="h-8 px-2 text-xs font-bold text-primary"
      data-testid={`button-plate-setup-${group.exerciseId}`}
    >
      <Calculator className="mr-1.5 h-3.5 w-3.5" />
      {open ? "Hide plate setup" : "Plate setup"}
    </Button>
    {open && <div id={`plate-setup-${group.exerciseId}`} className="mt-2 rounded-xl border border-border/60 bg-secondary/25 p-3" data-testid={`plate-setup-${group.exerciseId}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-wider">Plates per set</p>
          <p className="mt-1 text-xs text-muted-foreground">Uses the set loads above and the selected gym’s inventory.</p>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold">
          Bar · kg
          <Input
            type="number"
            min="0.01"
            max="1000"
            step="any"
            value={barWeight}
            onChange={(event) => setBarWeight(event.target.value)}
            aria-label={`${group.exerciseName} bar weight in kilograms`}
            className="h-8 w-24 bg-background text-center"
            data-testid={`input-plate-bar-weight-${group.exerciseId}`}
          />
        </label>
      </div>
      {!gymProfile ? <p className="mt-3 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground" role="status">Choose a gym above to use its saved Weight Plate inventory.</p>
        : inventory.length === 0 || inventory.every((item) => item.weightKg == null) ? <p className="mt-3 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground" role="status">Add Weight Plate items with a weight to this gym profile to calculate a setup.</p>
          : targets.length === 0 ? <p className="mt-3 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground" role="status">Enter a set load above to see its plate setup.</p>
            : <ul className="mt-3 space-y-2" aria-live="polite">
              {targets.map(({ setNumber, targetWeight, result }) => <li key={setNumber} className="rounded-lg bg-background/80 px-3 py-2 text-xs" data-testid={`plate-setup-result-${group.exerciseId}-${setNumber}`}>
                <span className="font-bold">Set {setNumber} · {targetWeight.toLocaleString(undefined, { maximumFractionDigits: 2 })} kg:</span>{" "}
                {result.status === "invalid" ? result.reason === "target-below-bar" ? "target is lighter than the bar." : "enter valid bar and set weights."
                  : result.status === "unreachable" ? "no exact balanced setup with this gym’s saved plates."
                    : result.plates.length ? `${result.plates.map((plate) => `${plate.countPerSide} × ${plate.weightKg.toLocaleString(undefined, { maximumFractionDigits: 2 })} kg`).join(" + ")} per side.`
                      : "bar only; no plates needed."}
              </li>)}
            </ul>}
    </div>}
  </div>;
}

function SetTable({
  group,
  groupIndex,
  gymProfile,
  onUpdate,
  onToggleSet,
  onMoveSet,
  onRemoveGroup,
  onDoneButtonRef,
}: {
  group: ExerciseGroup;
  groupIndex: number;
  gymProfile?: GymProfile;
  onUpdate: (gi: number, sets: SetRow[]) => void;
  onToggleSet: (gi: number, si: number) => void;
  onMoveSet: (gi: number, si: number, direction: -1 | 1) => void;
  onRemoveGroup: (gi: number) => void;
  onDoneButtonRef: (gi: number, si: number, node: HTMLButtonElement | null) => void;
}) {
  const updateSet = (si: number, field: keyof SetRow, value: SetRow[typeof field]) => {
    const next = group.sets.map((s, i) => i === si ? { ...s, [field]: value } : s);
    onUpdate(groupIndex, next);
  };

  const addSet = () => {
    const last = group.sets[group.sets.length - 1];
    onUpdate(groupIndex, [
      ...group.sets,
      { weight: last?.weight ?? "", reps: last?.reps ?? "", durationSeconds: last?.durationSeconds ?? "", distanceKm: last?.distanceKm ?? "", completed: false },
    ]);
  };

  const removeSet = (si: number) => {
    if (group.sets.length === 1) {
      onRemoveGroup(groupIndex);
      return;
    }
    onUpdate(groupIndex, group.sets.filter((_, i) => i !== si));
  };

  const completedCount = group.sets.filter(s => s.completed).length;

  return (
    <Card className="overflow-hidden border-border/50 shadow-sm">
      <div className="px-4 py-3 bg-secondary/40 border-b border-border/50 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-primary/15 flex items-center justify-center shrink-0">
            <Dumbbell className="h-3.5 w-3.5 text-primary" />
          </div>
          <div className="min-w-0">
            <h3 className="font-black uppercase tracking-tight text-sm leading-tight truncate">
              {group.exerciseName}
            </h3>
            {completedCount > 0 && (
              <p className="text-[10px] text-primary font-bold">
                {completedCount}/{group.sets.length} sets done
              </p>
            )}
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-destructive/50 hover:text-destructive hover:bg-destructive/10 shrink-0"
          onClick={() => onRemoveGroup(groupIndex)}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      </div>

      <CardContent className="p-0">
        {/* Column header */}
        <div className={`grid ${isDurationOnlyModality(group.modality) ? "grid-cols-[32px_1fr_48px_68px]" : "grid-cols-[32px_1fr_1fr_48px_68px]"} gap-2 px-4 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground border-b border-border/30`}>
          <span className="text-center">#</span>
          <span className="text-center">{isWeightedModality(group.modality) ? "kg" : "min"}</span>
          {!isDurationOnlyModality(group.modality) && <span className="text-center">{isWeightedModality(group.modality) ? "reps" : "km"}</span>}
          <span className="text-center">done</span>
          <span />
        </div>

        <div className="divide-y divide-border/30">
          {group.sets.map((set, si) => (
            <div
              key={si}
              className={`grid ${isDurationOnlyModality(group.modality) ? "grid-cols-[32px_1fr_48px_68px]" : "grid-cols-[32px_1fr_1fr_48px_68px]"} gap-2 items-center px-4 py-2.5 transition-colors ${set.completed ? "bg-primary/5" : ""}`}
            >
              <span className={`text-center text-xs font-black ${set.completed ? "text-primary" : "text-muted-foreground"}`}>
                {si + 1}
              </span>
              {isWeightedModality(group.modality) ? <>
              <Input
                data-testid={`input-workout-weight-${group.exerciseId}-${si}`}
                type="number"
                min="0"
                step="0.5"
                value={set.weight === "" ? "" : set.weight}
                onChange={e => updateSet(si, "weight", e.target.value === "" ? "" : parseFloat(e.target.value))}
                placeholder="0"
                disabled={set.completed}
                className="h-8 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50"
              />
              <Input
                data-testid={`input-workout-reps-${group.exerciseId}-${si}`}
                type="number"
                min="0"
                value={set.reps === "" ? "" : set.reps}
                onChange={e => updateSet(si, "reps", e.target.value === "" ? "" : parseInt(e.target.value))}
                placeholder="0"
                disabled={set.completed}
                className="h-8 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50"
              />
              </> : <>
                <Input data-testid={`input-workout-duration-${group.exerciseId}-${si}`} aria-label={`${group.exerciseName} duration minutes`} type="number" min="1" value={set.durationSeconds === "" ? "" : Math.round(set.durationSeconds / 60)} onChange={e => updateSet(si, "durationSeconds", e.target.value === "" ? "" : Number(e.target.value) * 60)} placeholder="min" disabled={set.completed} className="h-8 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50" />
                {group.modality === "cardio" && <Input data-testid={`input-workout-distance-${group.exerciseId}-${si}`} aria-label={`${group.exerciseName} distance km`} type="number" min="0" step="0.1" value={set.distanceKm === "" ? "" : set.distanceKm} onChange={e => updateSet(si, "distanceKm", e.target.value === "" ? "" : Number(e.target.value))} placeholder="km" disabled={set.completed} className="h-8 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50" />}
              </>}
              <Button
                ref={node => onDoneButtonRef(groupIndex, si, node)}
                variant={set.completed ? "default" : "outline"}
                size="sm"
                className={`h-8 w-full p-0 font-bold ${set.completed ? "bg-primary text-primary-foreground" : ""}`}
                onClick={() => onToggleSet(groupIndex, si)}
              >
                {set.completed ? <Check className="h-3.5 w-3.5" /> : <span className="text-[10px] font-black">GO</span>}
              </Button>
              <div className="flex items-center justify-end gap-0.5">
                <Button variant="ghost" size="icon" aria-label={`Move set ${si + 1} up`} disabled={si === 0} className="h-7 w-7" onClick={() => onMoveSet(groupIndex, si, -1)}>
                  <ArrowUp className="h-3 w-3" />
                </Button>
                <Button variant="ghost" size="icon" aria-label={`Move set ${si + 1} down`} disabled={si === group.sets.length - 1} className="h-7 w-7" onClick={() => onMoveSet(groupIndex, si, 1)}>
                  <ArrowDown className="h-3 w-3" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove set ${si + 1}`}
                  className="h-7 w-7 text-destructive/40 hover:text-destructive hover:bg-destructive/10"
                  onClick={() => removeSet(si)}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        {isBarbellEquipment(group.equipment, group.primaryEquipment) && <BarbellPlateSetup group={group} gymProfile={gymProfile} />}

        <div className="p-3 border-t border-border/30">
          <Button
            variant="ghost"
            size="sm"
            className="w-full text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-primary hover:bg-primary/5"
            onClick={addSet}
          >
            <Plus className="h-3 w-3 mr-1" /> Add Set
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ExercisePicker({
  exercises,
  onAdd,
  onCreate,
  searchInputRef,
}: {
  exercises: Exercise[];
  onAdd: (ex: Exercise) => void;
  onCreate: (name: string) => void;
  searchInputRef: { current: HTMLInputElement | null };
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  const filtered = exercises.filter(e => matchesExerciseSearch(e, search)).slice(0, 12);

  const handleAdd = (ex: Exercise) => {
    onAdd(ex);
    setSearch("");
    setOpen(false);
  };

  return (
    <div className="relative">
      <Card className="border-2 border-dashed border-border hover:border-primary/40 transition-colors bg-card">
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Plus className="h-4 w-4 text-primary" />
            <span className="text-xs font-black uppercase tracking-widest text-muted-foreground">Add Exercise</span>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              data-testid="input-workout-exercise-search"
              ref={searchInputRef}
              value={search}
              onChange={e => { setSearch(e.target.value); setOpen(true); }}
              onFocus={() => setOpen(true)}
              placeholder="Search by name, muscle, or equipment…"
              className="pl-8 bg-secondary/50 border-0 focus-visible:ring-1 text-sm"
            />
          </div>
          {open && search.length > 0 && filtered.length > 0 && (
            <div className="mt-2 border border-border/50 rounded-xl overflow-hidden shadow-lg bg-popover">
              {filtered.map(ex => (
                <button
                  data-testid={`button-select-workout-exercise-${ex.id}`}
                  key={ex.id}
                  className="w-full text-left px-4 py-2.5 flex items-center justify-between hover:bg-primary/5 transition-colors text-sm group border-b border-border/30 last:border-0"
                  onMouseDown={e => { e.preventDefault(); handleAdd(ex); }}
                >
                  <span className="font-bold truncate">{ex.name}</span>
                  <span className="text-[10px] text-muted-foreground font-medium ml-2 shrink-0 group-hover:text-primary">
                    {modalityLabel(ex.modality ?? "strength")} · {ex.muscleGroup}
                  </span>
                </button>
              ))}
            </div>
          )}
          {open && search.length > 0 && filtered.length === 0 && (
            <div className="mt-2 rounded-lg border border-dashed border-border p-4 text-center">
              <p className="text-sm text-muted-foreground">No exercise matches “{search}”.</p>
              <Button data-testid="button-create-from-workout-search" type="button" size="sm" className="mt-2" onMouseDown={e => e.preventDefault()} onClick={() => { onCreate(search.trim()); setOpen(false); }}>Create custom exercise</Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function NewWorkout() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const routineId = params.get("routineId") ? parseInt(params.get("routineId")!) : null;
  const programName = params.get("programName");

  const queryClient = useQueryClient();
  const createWorkout = useCreateWorkout();

  const { data: exercises } = useListExercises();
  const { data: profile } = useGetProfile();
  const { data: gymProfiles } = useListGymProfiles();
  const { data: routine } = useGetRoutine(
    routineId ?? 0,
    { query: { enabled: !!routineId, queryKey: getGetRoutineQueryKey(routineId ?? 0) } }
  );

  const defaultSets = profile?.defaultSets ?? 3;
  const defaultReps = profile?.defaultReps ?? 10;
  const defaultRestSeconds = profile?.defaultRestSeconds ?? 90;

  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [gymProfileId, setGymProfileId] = useState<number | null>(null);
  const selectedGymProfile = gymProfiles?.find((gym) => gym.id === gymProfileId);
  const gymDefaultInitialized = useRef(false);
  const [duration, setDuration] = useState("");
  const [groups, setGroups] = useState<ExerciseGroup[]>([]);
  const [createExerciseOpen, setCreateExerciseOpen] = useState(false);
  const [customExerciseName, setCustomExerciseName] = useState("");
  const [initialized, setInitialized] = useState(false);
  const [startTime] = useState(Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restOpen, setRestOpen] = useState(false);
  const [restRemaining, setRestRemaining] = useState(0);
  const restDeadline = useRef<number | null>(null);
  const countdownDingsPlayed = useRef(new Set<number>());
  const bellAudio = useRef<HTMLAudioElement | null>(null);
  const restAudioContext = useRef<AudioContext | null>(null);
  const doneButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const exerciseSearchRef = useRef<HTMLInputElement>(null);
  const nextFocusTarget = useRef<{ groupIndex: number; setIndex: number } | null>(null);
  const shouldAdvanceFocus = useRef(false);
  useEffect(() => {
    if (!gymProfiles || gymDefaultInitialized.current) return;
    const defaultGym = gymProfiles.find((gym) => gym.isDefault);
    setGymProfileId(defaultGym?.id ?? null);
    gymDefaultInitialized.current = true;
  }, [gymProfiles]);
  const prepareRestAudio = () => {
    if (typeof window === "undefined") return null;
    const AudioContextConstructor = window.AudioContext
      || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return null;
    if (!restAudioContext.current || restAudioContext.current.state === "closed") {
      restAudioContext.current = new AudioContextConstructor();
    }
    if (restAudioContext.current.state === "suspended") {
      void restAudioContext.current.resume().catch(() => undefined);
    }
    return restAudioContext.current;
  };

  // Timer tick
  useEffect(() => {
    const interval = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [startTime]);

  useEffect(() => {
    const audio = new Audio("/boxing-bell.wav");
    audio.preload = "auto";
    bellAudio.current = audio;
    return () => {
      bellAudio.current = null;
      if (restAudioContext.current && restAudioContext.current.state !== "closed") {
        void restAudioContext.current.close();
      }
      restAudioContext.current = null;
    };
  }, []);

  useEffect(() => {
    if (!restOpen || restDeadline.current === null) return;
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((restDeadline.current! - Date.now()) / 1000));
      setRestRemaining(remaining);
      if ([5, 3, 1].includes(remaining) && !countdownDingsPlayed.current.has(remaining)) {
        countdownDingsPlayed.current.add(remaining);
        playRestCountdownDing(remaining === 5 ? 0 : remaining === 3 ? 1 : 2, restAudioContext.current);
      }
      if (remaining === 0 && restDeadline.current !== null) {
        restDeadline.current = null;
        const bell = bellAudio.current;
        if (bell) {
          bell.currentTime = 0;
          void bell.play().catch(() => playRestBell(restAudioContext.current));
        } else {
          playRestBell(restAudioContext.current);
        }
        shouldAdvanceFocus.current = true;
        setRestOpen(false);
      }
    }, 200);
    return () => clearInterval(interval);
  }, [restOpen]);

  const startRestTimer = () => {
    prepareRestAudio();
    countdownDingsPlayed.current = new Set();
    setRestRemaining(defaultRestSeconds);
    restDeadline.current = Date.now() + defaultRestSeconds * 1000;
    setRestOpen(true);
  };

  const adjustRestTimer = (delta: number) => {
    prepareRestAudio();
    const next = Math.max(15, restRemaining + delta);
    countdownDingsPlayed.current = new Set();
    setRestRemaining(next);
    restDeadline.current = Date.now() + next * 1000;
    setRestOpen(true);
  };

  const toggleSetDone = (gi: number, si: number) => {
    const isCompleted = groups[gi]?.sets[si]?.completed ?? false;
    if (!isCompleted) {
      let target: { groupIndex: number; setIndex: number } | null = null;
      for (let groupIndex = gi; groupIndex < groups.length && !target; groupIndex += 1) {
        const firstSet = groupIndex === gi ? si + 1 : 0;
        for (let setIndex = firstSet; setIndex < groups[groupIndex].sets.length; setIndex += 1) {
          if (!groups[groupIndex].sets[setIndex].completed) {
            target = { groupIndex, setIndex };
            break;
          }
        }
      }
      nextFocusTarget.current = target;
      shouldAdvanceFocus.current = true;
    }
    updateGroupSets(gi, groups[gi].sets.map((set, i) =>
      i === si ? { ...set, completed: !set.completed } : set
    ));
    if (!isCompleted) startRestTimer();
  };

  const focusNextWorkoutControl = () => {
    const target = nextFocusTarget.current;
    requestAnimationFrame(() => {
      if (target) doneButtonRefs.current.get(`${target.groupIndex}:${target.setIndex}`)?.focus();
      else exerciseSearchRef.current?.focus();
    });
  };

  const closeRestTimer = () => {
    restDeadline.current = null;
    shouldAdvanceFocus.current = true;
    setRestOpen(false);
  };

  const moveSet = (gi: number, si: number, direction: -1 | 1) => {
    const sets = [...groups[gi].sets];
    const target = si + direction;
    if (target < 0 || target >= sets.length) return;
    [sets[si], sets[target]] = [sets[target], sets[si]];
    updateGroupSets(gi, sets);
  };

  const formatElapsed = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  // Pre-load from routine once we have both routine and exercises
  useEffect(() => {
    if (!routineId || initialized || !routine || !exercises) return;
    const routineExercises = (routine.exercises as any[]) || [];
    if (routineExercises.length === 0) { setInitialized(true); return; }

    const loadedGroups: ExerciseGroup[] = routineExercises.map((re: any) => {
      const exercise = exercises.find((item) => item.id === re.exerciseId);
      const modality = exercise?.modality ?? "strength";
      const numSets = isWeightedModality(modality) ? re.sets ?? defaultSets : 1;
      const numReps = re.reps ? parseInt(re.reps) || defaultReps : defaultReps;
      const weight = re.weight ?? "";
      return {
        exerciseId: re.exerciseId,
        exerciseName: re.exerciseName || exercise?.name || "Unknown",
        modality,
        equipment: exercise?.equipment,
        primaryEquipment: exercise?.primaryEquipment,
        sets: Array.from({ length: numSets }, () => ({
          weight,
          reps: numReps,
          durationSeconds: re.durationSeconds ?? "",
          distanceKm: re.distanceKm ?? "",
          completed: false,
        })),
      };
    });
    setGroups(loadedGroups);
    setInitialized(true);
  }, [routine, exercises, routineId, initialized, defaultSets, defaultReps]);

  const addExercise = (ex: Exercise) => {
    const modality = ex.modality ?? "strength";
    if (groups.some(g => g.exerciseId === ex.id)) {
      // Exercise already added — scroll to it or just add another set block anyway
    }
    setGroups(prev => [
      ...prev,
      {
        exerciseId: ex.id,
        exerciseName: ex.name,
        modality,
        equipment: ex.equipment,
        primaryEquipment: ex.primaryEquipment,
        sets: Array.from({ length: isWeightedModality(modality) ? defaultSets : 1 }, () => ({
          weight: "",
          reps: isWeightedModality(modality) ? defaultReps : "",
          durationSeconds: "",
          distanceKm: "",
          completed: false,
        })),
      },
    ]);
  };

  const updateGroupSets = (gi: number, sets: SetRow[]) => {
    setGroups(prev => prev.map((g, i) => i === gi ? { ...g, sets } : g));
  };

  const removeGroup = (gi: number) => {
    setGroups(prev => prev.filter((_, i) => i !== gi));
  };

  const totalSets = groups.reduce((acc, g) => acc + g.sets.length, 0);
  const completedSets = groups.reduce((acc, g) => acc + g.sets.filter(s => s.completed).length, 0);

  const handleSave = () => {
    const flatSets: {
      exerciseId: number;
      exerciseName: string;
      setNumber: number;
      completed: boolean;
      modality: Exercise["modality"];
      reps?: number;
      weight?: number;
      durationSeconds?: number;
      distanceKm?: number;
    }[] = [];
    for (const g of groups) {
      const exerciseSets = g.sets.filter(s => s.completed);
      exerciseSets.forEach((s, i) => {
        flatSets.push({
          exerciseId: g.exerciseId,
          exerciseName: g.exerciseName,
          setNumber: i + 1,
          completed: true,
          modality: g.modality,
          ...(isWeightedModality(g.modality) ? {
            reps: Number(s.reps) || 0,
            ...(s.weight === "" ? {} : { weight: Number(s.weight) }),
          } : {
            ...(s.durationSeconds === "" ? {} : { durationSeconds: Number(s.durationSeconds) }),
            ...(g.modality === "cardio" && s.distanceKm !== "" ? { distanceKm: Number(s.distanceKm) } : {}),
          }),
        });
      });
    }

    createWorkout.mutate(
      {
        data: {
          routineId: routineId ?? undefined,
          gymProfileId: gymProfileId ?? undefined,
          notes: !routineId && programName ? `Program: ${programName}` : undefined,
          date,
          durationMinutes: parseInt(duration) || Math.round(elapsedSec / 60) || undefined,
          sets: flatSets,
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListWorkoutsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetRecentActivityQueryKey() });
          setLocation("/workouts");
        },
      }
    );
  };

  const workoutName = routine ? routine.name : programName || "Custom Workout";

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-start gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 mt-0.5 shrink-0"
            onClick={() => setLocation("/workouts")}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div>
            <h2 data-testid="text-workout-title" className="text-2xl font-black tracking-tight uppercase">{workoutName}</h2>
            <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground font-medium">
              <Timer className="h-3.5 w-3.5" />
              <span data-testid="text-workout-elapsed">{formatElapsed(elapsedSec)}</span>
              {completedSets > 0 && (
                <>
                  <span>·</span>
                  <span className="text-primary font-bold">{completedSets}/{totalSets} sets done</span>
                </>
              )}
            </div>
          </div>
        </div>
        <Button
          onClick={handleSave}
          className="rounded-full px-6 uppercase font-bold tracking-widest shadow-lg shadow-primary/20"
          disabled={createWorkout.isPending}
        >
          {createWorkout.isPending ? "Saving…" : <><Save className="mr-2 h-4 w-4" /> Finish</>}
        </Button>
      </div>

      {/* Date + duration */}
      <Card className="border-border/50 shadow-sm bg-card">
        <CardContent className="p-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Date</label>
              <Input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="bg-secondary/50 border-0 focus-visible:ring-1 h-9"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                <MapPin className="h-3 w-3" /> Gym (optional)
              </label>
              <Select
                value={gymProfileId == null ? "none" : String(gymProfileId)}
                onValueChange={(value) => setGymProfileId(value === "none" ? null : Number(value))}
              >
                <SelectTrigger data-testid="select-workout-gym" className="h-9 bg-secondary/50 border-0 focus-visible:ring-1">
                  <SelectValue placeholder="No gym selected" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No gym selected</SelectItem>
                  {(gymProfiles ?? []).map((gym) => (
                    <SelectItem key={gym.id} value={String(gym.id)}>
                      {gym.name}{gym.isDefault ? " · Default" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                <Clock className="h-3 w-3" /> Duration (min)
              </label>
              <Input
                type="number"
                placeholder={String(Math.round(elapsedSec / 60) || 0)}
                value={duration}
                onChange={e => setDuration(e.target.value)}
                className="bg-secondary/50 border-0 focus-visible:ring-1 h-9"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Exercise blocks */}
      {groups.length === 0 ? (
        <div data-testid="empty-workout-exercises" className="text-center py-14 bg-card rounded-2xl border border-dashed border-border">
          <Dumbbell className="h-10 w-10 mx-auto text-muted-foreground mb-3 opacity-20" />
          <p className="font-bold text-muted-foreground">No exercises added yet.</p>
          <p className="text-xs text-muted-foreground mt-1">Search below to add your first exercise.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map((group, gi) => (
            <SetTable
              key={`${group.exerciseId}-${gi}`}
              group={group}
              groupIndex={gi}
              gymProfile={selectedGymProfile}
              onUpdate={updateGroupSets}
              onToggleSet={toggleSetDone}
              onMoveSet={moveSet}
              onRemoveGroup={removeGroup}
              onDoneButtonRef={(groupIndex, setIndex, node) => {
                const key = `${groupIndex}:${setIndex}`;
                if (node) doneButtonRefs.current.set(key, node);
                else doneButtonRefs.current.delete(key);
              }}
            />
          ))}
        </div>
      )}

      {/* Exercise picker */}
      <ExercisePicker
        exercises={exercises ?? []}
        onAdd={addExercise}
        onCreate={(name) => { setCustomExerciseName(name); setCreateExerciseOpen(true); }}
        searchInputRef={exerciseSearchRef}
      />
      <ExerciseCreator
        open={createExerciseOpen}
        onOpenChange={setCreateExerciseOpen}
        initialName={customExerciseName}
        onCreated={(exercise) => {
          addExercise(exercise);
          setCustomExerciseName("");
          queryClient.invalidateQueries({ queryKey: getListExercisesQueryKey() });
        }}
      />

      {/* Bottom save */}
      {groups.length > 0 && (
        <div className="flex justify-center pb-4">
          <Button
            onClick={handleSave}
            size="lg"
            className="rounded-full px-10 uppercase font-bold tracking-widest shadow-lg shadow-primary/20"
            disabled={createWorkout.isPending}
          >
            {createWorkout.isPending ? "Saving…" : <><Save className="mr-2 h-4 w-4" /> Finish Workout</>}
          </Button>
        </div>
      )}

      <Dialog open={restOpen} onOpenChange={(open) => {
        setRestOpen(open);
        if (!open) {
          restDeadline.current = null;
          shouldAdvanceFocus.current = true;
        }
      }}>
        <DialogContent className="max-w-sm" onCloseAutoFocus={(event) => {
          if (!shouldAdvanceFocus.current) return;
          event.preventDefault();
          shouldAdvanceFocus.current = false;
          focusNextWorkoutControl();
        }}>
          <DialogHeader className="items-center text-center">
            <div className="mb-2 rounded-full bg-primary/10 p-3 text-primary"><Bell className="h-6 w-6" /></div>
            <DialogTitle className="font-black uppercase tracking-tight">{restRemaining === 0 ? "Rest Complete" : "Rest Timer"}</DialogTitle>
            <DialogDescription>
              {restRemaining === 0 ? "Ready for your next set." : "Your timer started when you completed a set."}
            </DialogDescription>
          </DialogHeader>
          <div className="py-3 text-center text-5xl font-black tabular-nums">
            {formatElapsed(restRemaining)}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Button variant="outline" onClick={() => adjustRestTimer(-15)} aria-label="Reduce rest by 15 seconds">
              <Minus className="mr-1 h-4 w-4" /> 15s
            </Button>
            <Button variant="outline" onClick={closeRestTimer}>Skip</Button>
            <Button variant="outline" onClick={() => adjustRestTimer(15)} aria-label="Add 15 seconds to rest">
              <Plus className="mr-1 h-4 w-4" /> 15s
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function playRestBell(existingContext?: AudioContext | null) {
  if (typeof window === "undefined") return;
  const AudioContextConstructor = window.AudioContext
    || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextConstructor) return;
  const context = existingContext && existingContext.state !== "closed"
    ? existingContext
    : new AudioContextConstructor();
  const shouldCloseContext = context !== existingContext;
  if (context.state === "suspended") void context.resume().catch(() => undefined);
  const now = context.currentTime;
  [392, 523, 659].forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = index === 0 ? "triangle" : "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(index === 0 ? 0.22 : 0.12, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 1.85);
  });
  if (shouldCloseContext) window.setTimeout(() => void context.close(), 2200);
}

function playRestCountdownDing(index: number, existingContext?: AudioContext | null) {
  if (typeof window === "undefined") return;
  const AudioContextConstructor = window.AudioContext
    || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextConstructor) return;
  const context = existingContext && existingContext.state !== "closed"
    ? existingContext
    : new AudioContextConstructor();
  const shouldCloseContext = context !== existingContext;
  if (context.state === "suspended") void context.resume().catch(() => undefined);
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime;
  oscillator.type = "sine";
  oscillator.frequency.value = [660, 790, 940][index] ?? 660;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.13, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.26);
  if (shouldCloseContext) window.setTimeout(() => void context.close(), 350);
}
