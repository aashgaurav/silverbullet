import { useState, useEffect, useRef } from "react";
import { calculatePlateLoad, fromMetricDistance, fromMetricWeight, getDistanceUnit, getWeightUnit, toMetricDistance, toMetricWeight, type DistanceUnit, type WeightUnit } from "@workspace/body-composition";
import { correctTimedHoldDuration, formatExercisePickerName, formatTimedHoldDuration, getTimedHoldCountdownCue, getTimedHoldElapsedSeconds, getTimedHoldStopCue, matchesExerciseSearch, matchesGymEquipment, parseQuickWorkoutDraft, useCreateWorkout, useListExercises, useGetProfile, useGetRoutine, useListGymProfiles, getGetRoutineQueryKey, getListExercisesQueryKey, getListWorkoutsQueryKey, getGetDashboardSummaryQueryKey, getGetRecentActivityQueryKey } from "@workspace/api-client-react";
import type { Exercise, GymProfile, Workout } from "@workspace/api-client-react";
import type { WorkoutSetup, WorkoutSetupSegment, WorkoutSetInput } from "@workspace/api-client-react";
import { assembleWorkoutSetupSegments } from "@workspace/api-zod";
import { useLocation, useSearch } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calculator, Dumbbell, Plus, Save, Trash2, X, Check, ChevronLeft, Clock, Search, Timer, GripVertical, Bell, Minus, MapPin, Star, Trophy } from "lucide-react";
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

function getIntervalPosition(groups: ExerciseGroup[], position: number) {
  let remaining = position - 1;
  for (let groupIndex = 0; groupIndex < groups.length; groupIndex += 1) {
    if (remaining < groups[groupIndex].sets.length) return { groupIndex, setIndex: remaining };
    remaining -= groups[groupIndex].sets.length;
  }
  return null;
}

const modalityLabel = (value: Exercise["modality"]) => ({
  timed: "Timed Hold",
  hiit: "HIIT",
  yoga: "Yoga",
  stretching: "Stretching",
  hypertrophy: "Hypertrophy",
  strength: "Strength",
  power: "Power",
  cardio: "Cardio",
}[value] ?? value);
const isWeightedModality = (modality: Exercise["modality"]) =>
  modality === "strength" || modality === "power" || modality === "hypertrophy";
const isDurationOnlyModality = (modality: Exercise["modality"]) =>
  !isWeightedModality(modality) && modality !== "cardio";
const isBarbellEquipment = (...values: Array<string | null | undefined>) =>
  values.some((value) => value?.trim().toLowerCase() === "barbell");

type LadderDirection = "ascending" | "descending" | "both";
const workoutSetupLabel = (type: WorkoutSetup["type"]) =>
  ({ strength: "Strength", emom: "EMOM", amrap: "AMRAP", ladders: "Ladders", "for-time": "For Time" })[type];
function buildLadderRungs(direction: LadderDirection, startRaw: string | number, stepRaw: string | number, stopRaw: string | number): number[] {
  const start = Math.max(1, Math.min(100, Math.floor(Number(startRaw) || 1)));
  const step = Math.max(1, Math.min(100, Math.floor(Number(stepRaw) || 1)));
  const stop = Math.max(1, Math.min(100, Math.floor(Number(stopRaw) || start)));
  if (direction === "descending") {
    const top = Math.max(start, stop);
    const bottom = Math.min(start, stop);
    const rungs: number[] = [];
    for (let reps = top; reps > bottom && rungs.length < 99; reps -= step) {
      rungs.push(reps);
    }
    rungs.push(bottom);
    return rungs;
  }
  const low = Math.min(start, stop);
  const high = Math.max(start, stop);
  const ascending: number[] = [];
  for (let reps = low; reps < high && ascending.length < 99; reps += step) {
    ascending.push(reps);
  }
  ascending.push(high);
  if (direction === "ascending") return ascending;
  return [...ascending, ...ascending.slice(0, -1).reverse()].slice(0, 100);
}

function BarbellPlateSetup({ group, gymProfile, weightUnit }: { group: ExerciseGroup; gymProfile?: GymProfile; weightUnit: WeightUnit }) {
  const [open, setOpen] = useState(false);
  const savedBarWeight = gymProfile?.equipmentItems.find((item) => item.equipmentType === "barbell" && item.weightKg != null)?.weightKg;
  const [barWeight, setBarWeight] = useState(String(fromMetricWeight(savedBarWeight ?? 20, weightUnit)));
  useEffect(() => {
    setBarWeight(String(fromMetricWeight(savedBarWeight ?? 20, weightUnit)));
  }, [gymProfile?.id, savedBarWeight, weightUnit]);

  const inventory = gymProfile?.equipmentItems
    .filter((item) => item.equipmentType === "plate")
    .map((item) => ({ quantity: item.quantity, weightKg: item.weightKg })) ?? [];
  const targets = group.sets.flatMap((set, index) => set.weight === "" ? [] : [{
    setNumber: index + 1,
    targetWeight: Number(set.weight),
    result: calculatePlateLoad(toMetricWeight(Number(barWeight), weightUnit), toMetricWeight(Number(set.weight), weightUnit), inventory),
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
          Bar · {weightUnit}
          <Input
            type="number"
            min="0.01"
            max="1000"
            step="any"
            value={barWeight}
            onChange={(event) => setBarWeight(event.target.value)}
            aria-label={`${group.exerciseName} bar weight in ${weightUnit}`}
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
                <span className="font-bold">Set {setNumber} · {targetWeight.toLocaleString(undefined, { maximumFractionDigits: 2 })} {weightUnit}:</span>{" "}
                {result.status === "invalid" ? result.reason === "target-below-bar" ? "target is lighter than the bar." : "enter valid bar and set weights."
                  : result.status === "unreachable" ? "no exact balanced setup with this gym’s saved plates."
                    : result.plates.length ? `${result.plates.map((plate) => `${plate.countPerSide} × ${fromMetricWeight(plate.weightKg, weightUnit).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${weightUnit}`).join(" + ")} per side.`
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
  onStartTimedSet,
  onMoveSet,
  onRemoveGroup,
  onDoneButtonRef,
  setupType,
  onChangeIntervalCount,
  weightUnit,
  distanceUnit,
  locked = false,
  repsOnly = false,
}: {
  group: ExerciseGroup;
  groupIndex: number;
  gymProfile?: GymProfile;
  onUpdate: (gi: number, sets: SetRow[]) => void;
  onToggleSet: (gi: number, si: number) => void;
  onStartTimedSet: (gi: number, si: number) => void;
  onMoveSet: (gi: number, from: number, to: number) => void;
  onRemoveGroup: (gi: number) => void;
  onDoneButtonRef: (gi: number, si: number, node: HTMLButtonElement | null) => void;
  setupType: WorkoutSetup["type"];
  onChangeIntervalCount: (gi: number, count: number) => void;
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  locked?: boolean;
  repsOnly?: boolean;
}) {
  const [draggingSetIndex, setDraggingSetIndex] = useState<number | null>(null);
  const activeDragIndex = useRef<number | null>(null);
  const dragStartIndex = useRef<number | null>(null);
  const setHandleRefs = useRef(new Map<number, HTMLButtonElement>());
  const [reorderAnnouncement, setReorderAnnouncement] = useState("");

  const finishDrag = () => {
    const start = dragStartIndex.current;
    const current = activeDragIndex.current;
    if (start !== null && current !== null && start !== current) {
      setReorderAnnouncement(`Set ${start + 1} moved to position ${current + 1}.`);
      requestAnimationFrame(() => setHandleRefs.current.get(current)?.focus());
    }
    activeDragIndex.current = null;
    dragStartIndex.current = null;
    setDraggingSetIndex(null);
  };

  const moveSetWithKeyboard = (setIndex: number, direction: -1 | 1) => {
    const target = setIndex + direction;
    if (target < 0 || target >= group.sets.length) return;
    onMoveSet(groupIndex, setIndex, target);
    setReorderAnnouncement(`Set ${setIndex + 1} moved to position ${target + 1}.`);
    requestAnimationFrame(() => setHandleRefs.current.get(target)?.focus());
  };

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
  const timedHold = group.modality === "timed" && !repsOnly;
  const compactColumns = repsOnly || (!timedHold && isDurationOnlyModality(group.modality));
  const gridColumns = compactColumns
    ? "grid-cols-[32px_minmax(0,1fr)_48px_56px]"
    : "grid-cols-[32px_minmax(0,1fr)_minmax(0,1fr)_48px_56px]";

  return (
    <Card className="overflow-hidden border-border/50 shadow-sm">
      <div className="px-4 py-3 bg-secondary/40 border-b border-border/50 flex flex-wrap items-center justify-between gap-2">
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
        <div className="flex items-center gap-3">
          {setupType === "emom" && <div className="flex items-center gap-1 rounded-lg border border-border/60 bg-background/60 px-1.5 py-1" aria-label={`${group.exerciseName} interval count`}>
            <span className="px-1 text-[9px] font-black uppercase tracking-wider text-muted-foreground">Intervals</span>
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label={`Reduce ${group.exerciseName} intervals`} disabled={group.sets.length <= 1} onClick={() => onChangeIntervalCount(groupIndex, group.sets.length - 1)}>
              <Minus className="h-3 w-3" />
            </Button>
            <span className="min-w-5 text-center text-sm font-black tabular-nums" data-testid={`emom-interval-count-${group.exerciseId}-${groupIndex}`}>{group.sets.length}</span>
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label={`Add ${group.exerciseName} interval`} disabled={group.sets.length >= 100} onClick={() => onChangeIntervalCount(groupIndex, group.sets.length + 1)}>
              <Plus className="h-3 w-3" />
            </Button>
          </div>}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive/50 hover:text-destructive hover:bg-destructive/10 shrink-0"
            onClick={() => onRemoveGroup(groupIndex)}
            disabled={locked}
            aria-label={`Remove ${group.exerciseName}`}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <CardContent className="p-0">
        {/* Column header */}
        <div className={`grid ${gridColumns} gap-2 px-4 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground border-b border-border/30`}>
          <span className="text-center">#</span>
          <span className="text-center">{repsOnly ? "reps" : timedHold || isWeightedModality(group.modality) ? weightUnit : "min"}</span>
          {!compactColumns && <span className="text-center">{timedHold ? "sec" : isWeightedModality(group.modality) ? "reps" : distanceUnit}</span>}
          <span className="text-center">done</span>
          <span />
        </div>

        <div className="divide-y divide-border/30">
          {group.sets.map((set, si) => (
            <div
              key={si}
              data-set-row={groupIndex}
              data-set-index={si}
              className={`grid ${gridColumns} gap-2 items-center px-4 py-2.5 transition-colors ${set.completed ? "bg-primary/5" : ""} ${draggingSetIndex === si ? "bg-primary/10" : ""}`}
            >
              <span className={`text-center text-xs font-black ${set.completed ? "text-primary" : "text-muted-foreground"}`}>
                {si + 1}
              </span>
              {repsOnly ? <Input
                data-testid={`input-workout-reps-${group.exerciseId}-${si}`}
                type="number"
                min="0"
                value={set.reps === "" ? "" : set.reps}
                onChange={e => updateSet(si, "reps", e.target.value === "" ? "" : parseInt(e.target.value))}
                placeholder="reps"
                disabled={locked || set.completed}
                className="h-8 min-w-0 px-1 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50"
              /> : timedHold ? <>
                <Input
                  data-testid={`input-workout-weight-${group.exerciseId}-${si}`}
                  aria-label={`${group.exerciseName} added weight in ${weightUnit}`}
                  type="number"
                  min="0"
                  step="0.5"
                  value={set.weight === "" ? "" : set.weight}
                  onChange={e => updateSet(si, "weight", e.target.value === "" ? "" : parseFloat(e.target.value))}
                  placeholder={weightUnit}
                  disabled={set.completed}
                  className="h-8 min-w-0 px-1 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50"
                />
                <Input
                  data-testid={`input-workout-duration-${group.exerciseId}-${si}`}
                  aria-label={`${group.exerciseName} duration in seconds`}
                  type="number"
                  min="0"
                  step="1"
                  value={set.durationSeconds === "" ? "" : set.durationSeconds}
                  onChange={e => updateSet(si, "durationSeconds", e.target.value === "" ? "" : Number(e.target.value))}
                  placeholder="sec"
                  disabled={set.completed}
                  className="h-8 min-w-0 px-1 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50"
                />
              </> : isWeightedModality(group.modality) ? <>
              <Input
                data-testid={`input-workout-weight-${group.exerciseId}-${si}`}
                type="number"
                min="0"
                step="0.5"
                value={set.weight === "" ? "" : set.weight}
                onChange={e => updateSet(si, "weight", e.target.value === "" ? "" : parseFloat(e.target.value))}
                placeholder={weightUnit}
                disabled={set.completed}
                className="h-8 min-w-0 px-1 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50"
              />
              <Input
                data-testid={`input-workout-reps-${group.exerciseId}-${si}`}
                type="number"
                min="0"
                value={set.reps === "" ? "" : set.reps}
                onChange={e => updateSet(si, "reps", e.target.value === "" ? "" : parseInt(e.target.value))}
                placeholder="0"
                disabled={set.completed}
                className="h-8 min-w-0 px-1 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50"
              />
              </> : <>
                <Input data-testid={`input-workout-duration-${group.exerciseId}-${si}`} aria-label={`${group.exerciseName} duration minutes`} type="number" min="1" value={set.durationSeconds === "" ? "" : Math.round(set.durationSeconds / 60)} onChange={e => updateSet(si, "durationSeconds", e.target.value === "" ? "" : Number(e.target.value) * 60)} placeholder="min" disabled={set.completed} className="h-8 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50" />
                {group.modality === "cardio" && <Input data-testid={`input-workout-distance-${group.exerciseId}-${si}`} aria-label={`${group.exerciseName} distance ${distanceUnit}`} type="number" min="0" step="0.1" value={set.distanceKm === "" ? "" : set.distanceKm} onChange={e => updateSet(si, "distanceKm", e.target.value === "" ? "" : Number(e.target.value))} placeholder={distanceUnit} disabled={set.completed} className="h-8 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50" />}
              </>}
              <Button
                ref={node => onDoneButtonRef(groupIndex, si, node)}
                variant={set.completed ? "default" : "outline"}
                size="sm"
                className={`h-8 w-full p-0 font-bold ${set.completed ? "bg-primary text-primary-foreground" : ""}`}
                onClick={() => timedHold && !set.completed ? onStartTimedSet(groupIndex, si) : onToggleSet(groupIndex, si)}
                aria-label={timedHold && !set.completed ? `Start ${group.exerciseName} set ${si + 1} timer` : undefined}
              >
                {set.completed ? <Check className="h-3.5 w-3.5" /> : timedHold ? <Timer className="h-3.5 w-3.5" /> : <span className="text-[10px] font-black">GO</span>}
              </Button>
              <div className="flex items-center justify-end gap-1">
                <Button
                  ref={(node) => {
                    if (node) setHandleRefs.current.set(si, node);
                    else setHandleRefs.current.delete(si);
                  }}
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Reorder set ${si + 1}. Use the up and down arrow keys to move it.`}
                  aria-describedby={`set-reorder-instructions-${groupIndex}`}
                  aria-keyshortcuts="ArrowUp ArrowDown"
                  data-testid={`drag-handle-${groupIndex}-${si + 1}`}
                  className="h-7 w-6 shrink-0 cursor-grab touch-none text-muted-foreground active:cursor-grabbing"
                  onKeyDown={(event) => {
                    if (event.key === "ArrowUp") {
                      event.preventDefault();
                      moveSetWithKeyboard(si, -1);
                    } else if (event.key === "ArrowDown") {
                      event.preventDefault();
                      moveSetWithKeyboard(si, 1);
                    }
                  }}
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    activeDragIndex.current = si;
                    dragStartIndex.current = si;
                    setDraggingSetIndex(si);
                  }}
                  onPointerMove={(event) => {
                    const from = activeDragIndex.current;
                    if (from === null) return;
                    const target = document
                      .elementFromPoint(event.clientX, event.clientY)
                      ?.closest<HTMLElement>("[data-set-row]");
                    if (!target || Number(target.dataset.setRow) !== groupIndex) return;
                    const to = Number(target.dataset.setIndex);
                    if (!Number.isInteger(to) || to < 0 || to >= group.sets.length || to === from) return;
                    onMoveSet(groupIndex, from, to);
                    activeDragIndex.current = to;
                    setDraggingSetIndex(to);
                  }}
                  onPointerUp={finishDrag}
                  onPointerCancel={finishDrag}
                  onLostPointerCapture={finishDrag}
                >
                  <GripVertical className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove set ${si + 1}`}
                  disabled={locked}
                  className="h-7 w-7 text-destructive/40 hover:text-destructive hover:bg-destructive/10"
                  onClick={() => removeSet(si)}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <p id={`set-reorder-instructions-${groupIndex}`} className="sr-only">
          Drag the handle to reorder this set. Focus the handle and use the up or down arrow key to move it.
        </p>
        <div className="sr-only" role="status" aria-live="polite">{reorderAnnouncement}</div>

        {isBarbellEquipment(group.equipment, group.primaryEquipment) && <BarbellPlateSetup group={group} gymProfile={gymProfile} weightUnit={weightUnit} />}

        {!repsOnly && <div className="p-3 border-t border-border/30">
          <Button
            variant="ghost"
            size="sm"
            className="w-full text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-primary hover:bg-primary/5"
            onClick={addSet}
          >
            <Plus className="h-3 w-3 mr-1" /> Add Set
          </Button>
        </div>}
      </CardContent>
    </Card>
  );
}

function ExercisePicker({
  exercises,
  gymProfile,
  onClearGym,
  onAdd,
  onCreate,
  searchInputRef,
}: {
  exercises: Exercise[];
  gymProfile?: GymProfile;
  onClearGym: () => void;
  onAdd: (ex: Exercise) => void;
  onCreate: (name: string) => void;
  searchInputRef: { current: HTMLInputElement | null };
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);

  const filtered = exercises
    .filter((exercise) => matchesGymEquipment(exercise, gymProfile))
    .filter(e => matchesExerciseSearch(e, search))
    .slice(0, 12);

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
                  aria-label={`Add ${ex.name}`}
                  className="w-full text-left px-4 py-2.5 flex flex-col items-start gap-1 hover:bg-primary/5 transition-colors text-sm group border-b border-border/30 last:border-0 sm:flex-row sm:items-center sm:justify-between"
                  onMouseDown={e => { e.preventDefault(); handleAdd(ex); }}
                >
                  <span className="min-w-0 break-words font-bold sm:truncate" title={ex.name}>{formatExercisePickerName(ex.name)}</span>
                  <span className="max-w-full text-[10px] text-muted-foreground font-medium sm:ml-2 sm:shrink-0 group-hover:text-primary">
                    {modalityLabel(ex.modality ?? "strength")} · {ex.muscleGroup}
                  </span>
                </button>
              ))}
            </div>
          )}
          {open && search.length > 0 && filtered.length === 0 && (
            <div className="mt-2 rounded-lg border border-dashed border-border p-4 text-center">
              <p className="text-sm text-muted-foreground">
                {gymProfile
                  ? `No exercise matches “${search}” with equipment at ${gymProfile.name}. Try another gym or clear the gym selection.`
                  : `No exercise matches “${search}”.`}
              </p>
              {gymProfile && (
                <Button data-testid="button-clear-workout-gym-filter" type="button" size="sm" variant="outline" className="mt-2" onMouseDown={(event) => event.preventDefault()} onClick={onClearGym}>
                  Clear gym selection
                </Button>
              )}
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
  const quickPlanValue = params.get("quickPlan");
  const quickPlan = parseQuickWorkoutDraft(quickPlanValue);

  const queryClient = useQueryClient();
  const createWorkout = useCreateWorkout();
  const [completedWorkout, setCompletedWorkout] = useState<Workout | null>(null);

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
  const weightUnit = getWeightUnit(profile);
  const distanceUnit = getDistanceUnit(profile);

  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [gymProfileId, setGymProfileId] = useState<number | null>(null);
  const selectedGymProfile = gymProfiles?.find((gym) => gym.id === gymProfileId);
  const gymDefaultInitialized = useRef(false);
  const [duration, setDuration] = useState("");
  const [groups, setGroups] = useState<ExerciseGroup[]>([]);
  const [archivedSegments, setArchivedSegments] = useState<Array<WorkoutSetupSegment & { sets: WorkoutSetInput[]; groups: ExerciseGroup[] }>>([]);
  const [activeSegmentId, setActiveSegmentId] = useState("segment-1");
  const nextSegmentId = useRef(2);
  const [setupType, setSetupType] = useState<WorkoutSetup["type"]>("strength");
  const [amrapMode, setAmrapMode] = useState<"reps" | "rounds">("reps");
  const [intervalMinutes, setIntervalMinutes] = useState("1");
  const [amrapExercisesConfirmed, setAmrapExercisesConfirmed] = useState(false);
  const [amrapRoundActive, setAmrapRoundActive] = useState(false);
  const [amrapRoundRemaining, setAmrapRoundRemaining] = useState(0);
  const [amrapRoundExpired, setAmrapRoundExpired] = useState(false);
  const [ladderDirection, setLadderDirection] = useState<LadderDirection>("ascending");
  const [ladderStartReps, setLadderStartReps] = useState("2");
  const [ladderIncrement, setLadderIncrement] = useState("2");
  const [ladderStopAt, setLadderStopAt] = useState("10");
  const [timeCapMinutes, setTimeCapMinutes] = useState("");
  const [restBetweenRounds, setRestBetweenRounds] = useState(false);
  const [setupResults, setSetupResults] = useState<NonNullable<WorkoutSetup["results"]>>([]);
  const [activeInterval, setActiveInterval] = useState<number | null>(null);
  const [intervalRemaining, setIntervalRemaining] = useState(0);
  const intervalDeadline = useRef<number | null>(null);
  const amrapRoundDeadline = useRef<number | null>(null);
  const [forTimeCountdown, setForTimeCountdown] = useState<number | null>(null);
  const [forTimeRunning, setForTimeRunning] = useState(false);
  const [forTimeElapsed, setForTimeElapsed] = useState(0);
  const forTimeCountdownDeadline = useRef<number | null>(null);
  const forTimeStart = useRef<number | null>(null);
  const [createExerciseOpen, setCreateExerciseOpen] = useState(false);
  const [customExerciseName, setCustomExerciseName] = useState("");
  const [quickPlanWarning, setQuickPlanWarning] = useState("");
  const [initialized, setInitialized] = useState(false);
  const [startTime] = useState(Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restOpen, setRestOpen] = useState(false);
  const [restRemaining, setRestRemaining] = useState(0);
  const restDeadline = useRef<number | null>(null);
  const [holdTimerOpen, setHoldTimerOpen] = useState(false);
  const [holdTimerPhase, setHoldTimerPhase] = useState<"countdown" | "running" | "stopped">("countdown");
  const [holdCountdown, setHoldCountdown] = useState(3);
  const [holdElapsed, setHoldElapsed] = useState(0);
  const [holdDurationInput, setHoldDurationInput] = useState("");
  const [activeHoldSet, setActiveHoldSet] = useState<{ groupIndex: number; setIndex: number } | null>(null);
  const holdCountdownDeadline = useRef<number | null>(null);
  const holdStartedAt = useRef<number | null>(null);
  const holdCountdownDingsPlayed = useRef(new Set<number>());
  const countdownDingsPlayed = useRef(new Set<number>());
  const intervalDingsPlayed = useRef(new Set<number>());
  const amrapRoundDingsPlayed = useRef(new Set<number>());
  const forTimeCountdownDingsPlayed = useRef(new Set<number>());
  const forTimeCapDingsPlayed = useRef(new Set<number>());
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
  const playWorkoutHorn = () => {
    const bell = bellAudio.current;
    if (bell) {
      bell.pause();
      bell.currentTime = 0;
      void bell.play().catch(() => playRestBell(restAudioContext.current));
    } else playRestBell(restAudioContext.current);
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

  const startTimedHold = (groupIndex: number, setIndex: number) => {
    prepareRestAudio();
    setActiveHoldSet({ groupIndex, setIndex });
    setHoldTimerPhase("countdown");
    setHoldCountdown(3);
    setHoldElapsed(0);
    setHoldDurationInput("");
    holdCountdownDingsPlayed.current = new Set();
    holdStartedAt.current = null;
    holdCountdownDeadline.current = Date.now() + 3000;
    setHoldTimerOpen(true);
  };

  useEffect(() => {
    if (!holdTimerOpen || holdTimerPhase !== "countdown" || holdCountdownDeadline.current === null) return;
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((holdCountdownDeadline.current! - Date.now()) / 1000));
      setHoldCountdown(remaining);
      const cue = getTimedHoldCountdownCue(remaining);
      if (cue?.startsWith("countdown-") && !holdCountdownDingsPlayed.current.has(remaining)) {
        holdCountdownDingsPlayed.current.add(remaining);
        playRestCountdownDing(Number(cue.slice(-1)) === 3 ? 0 : Number(cue.slice(-1)) === 2 ? 1 : 2, restAudioContext.current);
      }
      if (remaining !== 0) return;
      holdCountdownDeadline.current = null;
      holdStartedAt.current = Date.now();
      setHoldElapsed(0);
      setHoldTimerPhase("running");
      if (cue === "start-bell") playWorkoutHorn();
    }, 80);
    return () => window.clearInterval(interval);
  }, [holdTimerOpen, holdTimerPhase]);

  useEffect(() => {
    if (!holdTimerOpen || holdTimerPhase !== "running" || holdStartedAt.current === null) return;
    const interval = window.setInterval(() => {
      setHoldElapsed(getTimedHoldElapsedSeconds(holdStartedAt.current!, Date.now()));
    }, 80);
    return () => window.clearInterval(interval);
  }, [holdTimerOpen, holdTimerPhase]);

  const stopTimedHold = () => {
    if (holdTimerPhase !== "running" || holdStartedAt.current === null) return;
    const seconds = getTimedHoldElapsedSeconds(holdStartedAt.current, Date.now());
    holdStartedAt.current = null;
    setHoldElapsed(seconds);
    setHoldDurationInput(String(seconds));
    setHoldTimerPhase("stopped");
    if (getTimedHoldStopCue() === "stop-bell") playWorkoutHorn();
  };

  const confirmTimedHold = () => {
    if (!activeHoldSet) return;
    const durationSeconds = correctTimedHoldDuration(holdDurationInput);
    const { groupIndex, setIndex } = activeHoldSet;
    updateGroupSets(groupIndex, groups[groupIndex].sets.map((set, index) => index === setIndex
      ? { ...set, durationSeconds, completed: true }
      : set));
    setHoldTimerOpen(false);
    setActiveHoldSet(null);
    startRestTimer();
  };

  const closeTimedHold = () => {
    holdCountdownDeadline.current = null;
    holdStartedAt.current = null;
    setHoldTimerOpen(false);
    setActiveHoldSet(null);
  };

  useEffect(() => {
    if (activeInterval === null || intervalDeadline.current === null) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((intervalDeadline.current! - Date.now()) / 1000));
      setIntervalRemaining(remaining);
      if ([5, 3, 1].includes(remaining) && !intervalDingsPlayed.current.has(remaining)) {
        intervalDingsPlayed.current.add(remaining);
        playRestCountdownDing(remaining === 5 ? 0 : remaining === 3 ? 1 : 2, restAudioContext.current);
      }
      if (remaining !== 0) return;
      const target = getIntervalPosition(groups, activeInterval);
      if (!target) {
        intervalDeadline.current = null;
        setActiveInterval(null);
        return;
      }
      const group = groups[target.groupIndex];
      const localIndex = target.setIndex + 1;
      const completedType = setupType === "emom" ? "interval" : "round";
      setGroups((current) => current.map((item, groupIndex) => groupIndex === target.groupIndex
        ? { ...item, sets: item.sets.map((set, setIndex) => setIndex === target.setIndex ? { ...set, completed: true } : set) }
        : item));
      setSetupResults((current) => [
        ...current.filter((result) => !(result.kind === completedType && result.exerciseId === group.exerciseId && result.index === localIndex)),
        { kind: completedType, index: localIndex, exerciseId: group.exerciseId, reps: Number(group.sets[target.setIndex]?.reps) || 0, completed: true },
      ]);
      playWorkoutHorn();
      const totalIntervals = groups.reduce((sum, item) => sum + item.sets.length, 0);
      if (activeInterval >= totalIntervals) {
        intervalDeadline.current = null;
        setActiveInterval(null);
        return;
      }
      intervalDingsPlayed.current = new Set();
      setActiveInterval(activeInterval + 1);
      intervalDeadline.current = Date.now() + (setupType === "emom" ? 60 : Math.max(1, Number(intervalMinutes) * 60)) * 1000;
      setIntervalRemaining(setupType === "emom" ? 60 : Math.max(1, Number(intervalMinutes) * 60));
    }, 200);
    return () => clearInterval(timer);
  }, [activeInterval, setupType, intervalMinutes, groups]);

  useEffect(() => {
    if (activeInterval === null || (setupType !== "emom" && !(setupType === "amrap" && amrapMode === "reps"))) return;
    const intervalCount = setupType === "emom"
      ? groups.reduce((sum, group) => sum + group.sets.length, 0)
      : groups[0]?.sets.length ?? 0;
    if (intervalCount === 0 || activeInterval > intervalCount) {
      intervalDeadline.current = null;
      setActiveInterval(null);
      setIntervalRemaining(0);
    }
  }, [activeInterval, setupType, amrapMode, groups]);

  useEffect(() => {
    if (!amrapRoundActive || amrapRoundDeadline.current === null) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((amrapRoundDeadline.current! - Date.now()) / 1000));
      setAmrapRoundRemaining(remaining);
      if ([5, 3, 1].includes(remaining) && !amrapRoundDingsPlayed.current.has(remaining)) {
        amrapRoundDingsPlayed.current.add(remaining);
        playRestCountdownDing(remaining === 5 ? 0 : remaining === 3 ? 1 : 2, restAudioContext.current);
      }
      if (remaining > 0) return;
      amrapRoundDeadline.current = null;
      setAmrapRoundActive(false);
      setAmrapRoundExpired(true);
      playWorkoutHorn();
      setSetupResults((current) => {
        const index = new Set(current.filter((item) => item.kind === "round").map((item) => item.index)).size + 1;
        return [...current, ...groups.map((group) => ({ kind: "round" as const, index, exerciseId: group.exerciseId, completed: false }))];
      });
      setGroups((current) => current.map((group) => ({ ...group, sets: group.sets.map((set) => ({ ...set, completed: false })) })));
      if (restBetweenRounds) startRestTimer();
    }, 200);
    return () => clearInterval(timer);
  }, [amrapRoundActive, groups, restBetweenRounds]);

  useEffect(() => {
    if (forTimeCountdown === null || forTimeCountdownDeadline.current === null) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((forTimeCountdownDeadline.current! - Date.now()) / 1000));
      setForTimeCountdown(remaining);
      if ([3, 2, 1].includes(remaining) && !forTimeCountdownDingsPlayed.current.has(remaining)) {
        forTimeCountdownDingsPlayed.current.add(remaining);
        playRestCountdownDing(remaining === 3 ? 0 : remaining === 2 ? 1 : 2, restAudioContext.current);
      }
      if (remaining > 0) return;
      forTimeCountdownDeadline.current = null;
      setForTimeCountdown(null);
      forTimeCapDingsPlayed.current = new Set();
      forTimeStart.current = Date.now();
      setForTimeRunning(true);
      const bell = bellAudio.current;
      if (bell) {
        bell.currentTime = 0;
        void bell.play().catch(() => playRestBell(restAudioContext.current));
      } else playRestBell(restAudioContext.current);
    }, 100);
    return () => clearInterval(timer);
  }, [forTimeCountdown]);

  useEffect(() => {
    if (!forTimeRunning || forTimeStart.current === null) return;
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - forTimeStart.current!) / 1000);
      setForTimeElapsed(elapsed);
      const cap = timeCapMinutes ? Number(timeCapMinutes) * 60 : null;
      if (cap) {
        const remainingToCap = Math.max(0, cap - elapsed);
        if ([5, 3, 1].includes(remainingToCap) && !forTimeCapDingsPlayed.current.has(remainingToCap)) {
          forTimeCapDingsPlayed.current.add(remainingToCap);
          playRestCountdownDing(remainingToCap === 5 ? 0 : remainingToCap === 3 ? 1 : 2, restAudioContext.current);
        }
      }
      if (cap && elapsed >= cap) {
        setForTimeRunning(false);
        playWorkoutHorn();
        setSetupResults((current) => {
          const index = current.filter((result) => result.kind === "attempt" && result.exerciseId == null).length + 1;
          return [
            ...current,
            { kind: "attempt", index, elapsedSeconds: cap, completed: true },
            ...groups.map((group) => ({ kind: "attempt" as const, index, exerciseId: group.exerciseId, reps: Number(group.sets[0]?.reps) || 0, completed: true })),
          ];
        });
        forTimeStart.current = null;
        if (groups.length > 0) startRestTimer();
      }
    }, 200);
    return () => clearInterval(timer);
  }, [forTimeRunning, timeCapMinutes, groups]);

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
    if (!isCompleted && setupType === "strength") startRestTimer();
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

  const moveSet = (gi: number, from: number, to: number) => {
    setGroups((current) => {
      const group = current[gi];
      if (!group || from < 0 || from >= group.sets.length || to < 0 || to >= group.sets.length || from === to) return current;
      const sets = [...group.sets];
      const [movedSet] = sets.splice(from, 1);
      sets.splice(to, 0, movedSet);
      return current.map((item, index) => index === gi ? { ...item, sets } : item);
    });
  };

  const formatElapsed = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  // Pre-load from routine once we have both routine and exercises
  useEffect(() => {
    if (quickPlanValue !== null) {
      if (initialized || !exercises || !profile) return;
      if (!quickPlan) {
        setQuickPlanWarning("This quick-workout draft could not be read. You can continue building a manual workout.");
        setInitialized(true);
        return;
      }
      const loadedGroups: ExerciseGroup[] = quickPlan.exercises.flatMap((item) => {
        const exercise = exercises.find((candidate) => candidate.id === item.exerciseId);
        if (!exercise) return [];
        const modality = exercise.modality ?? "strength";
        const numReps = item.reps ? parseInt(item.reps, 10) || defaultReps : defaultReps;
        return [{
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          modality,
          equipment: exercise.equipment,
          primaryEquipment: exercise.primaryEquipment,
          sets: Array.from({ length: item.sets }, () => ({
            weight: "",
            reps: numReps,
            durationSeconds: item.durationSeconds ?? "",
            distanceKm: "",
            completed: false,
          })),
        }];
      });
      setGroups(loadedGroups);
      if (quickPlan.gymProfileId) {
        setGymProfileId(quickPlan.gymProfileId);
        gymDefaultInitialized.current = true;
      }
      if (loadedGroups.length !== quickPlan.exercises.length) {
        setQuickPlanWarning("Some suggested exercises are no longer available. Add replacements before saving.");
      }
      setInitialized(true);
      return;
    }
    if (!routineId || initialized || !routine || !exercises || !profile) return;
    const routineExercises = (routine.exercises as any[]) || [];
    if (routineExercises.length === 0) { setInitialized(true); return; }

    const loadedGroups: ExerciseGroup[] = routineExercises.map((re: any) => {
      const exercise = exercises.find((item) => item.id === re.exerciseId);
      const modality = exercise?.modality ?? "strength";
      const numSets = isWeightedModality(modality) || modality === "timed" ? re.sets ?? defaultSets : 1;
      const numReps = re.reps ? parseInt(re.reps) || defaultReps : defaultReps;
      const weight = re.weight == null ? "" : fromMetricWeight(re.weight, weightUnit);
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
          distanceKm: re.distanceKm == null ? "" : fromMetricDistance(re.distanceKm, distanceUnit),
          completed: false,
        })),
      };
    });
    setGroups(loadedGroups);
    setInitialized(true);
  }, [routine, exercises, profile, routineId, initialized, defaultSets, defaultReps, weightUnit, distanceUnit, quickPlan, quickPlanValue]);

  const addExercise = (ex: Exercise) => {
    const modality = ex.modality ?? "strength";
    if (setupType === "amrap" && amrapMode === "reps" && groups.length > 0) return;
    if ((setupType === "emom" || (setupType === "amrap" && amrapMode === "rounds")) && groups.some((group) => group.exerciseId === ex.id)) {
      window.alert("This exercise is already in the workout.");
      return;
    }
    const ladderRungs = buildLadderRungs(ladderDirection, ladderStartReps, ladderIncrement, ladderStopAt);
    const repsOnly = setupType !== "strength";
    const initialSets = setupType === "emom" || (setupType === "amrap" && amrapMode === "reps")
      ? 5
      : setupType === "ladders" ? ladderRungs.length : repsOnly ? 1 : isWeightedModality(modality) || modality === "timed" ? defaultSets : 1;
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
        sets: Array.from({ length: initialSets }, (_, index) => ({
          weight: "",
          reps: setupType === "ladders" ? ladderRungs[index] : repsOnly ? defaultReps : isWeightedModality(modality) ? defaultReps : "",
          durationSeconds: "",
          distanceKm: "",
          completed: false,
        })),
      },
    ]);
    if (setupType === "amrap" && amrapMode === "rounds") setAmrapExercisesConfirmed(false);
  };

  const updateEmomIntervalCount = (groupIndex: number, count: number) => {
    const clampedCount = Math.max(1, Math.min(100, count));
    const currentGroup = groups[groupIndex];
    if (currentGroup && setupType === "emom" && activeInterval !== null) {
      const pos = getIntervalPosition(groups, activeInterval);
      if (pos && groupIndex < pos.groupIndex) {
        const delta = clampedCount - currentGroup.sets.length;
        setActiveInterval((current) => (current === null ? null : Math.max(1, current + delta)));
      }
    }
    setGroups((current) => current.map((group, index) => index === groupIndex
      ? {
          ...group,
          sets: Array.from({ length: clampedCount }, (_, setIndex) => group.sets[setIndex] ?? ({
            weight: "",
            reps: defaultReps,
            durationSeconds: "",
            distanceKm: "",
            completed: false,
          })),
        }
      : group));
  };

  const rebuildLadderGroups = (direction: LadderDirection, startVal: string, stepVal: string, stopVal: string) => {
    if (setupType !== "ladders") return;
    const rungs = buildLadderRungs(direction, startVal, stepVal, stopVal);
    setGroups((current) => current.map((group) => ({
      ...group,
      sets: rungs.map((reps) => ({
        weight: "",
        reps,
        durationSeconds: "",
        distanceKm: "",
        completed: false,
      })),
    })));
  };

  const updateLadderDirection = (nextDirection: LadderDirection) => {
    const startNum = Number(ladderStartReps) || 1;
    const stopNum = Number(ladderStopAt) || startNum;
    let nextStart = ladderStartReps;
    let nextStop = ladderStopAt;
    if (nextDirection === "descending" && startNum <= stopNum) {
      nextStart = ladderStopAt || "10";
      nextStop = ladderStartReps === "2" && ladderStopAt === "10" ? "1" : (ladderStartReps || "1");
    } else if (nextDirection !== "descending" && startNum > stopNum) {
      nextStart = ladderStopAt || "2";
      nextStop = ladderStartReps || "10";
    }
    setLadderDirection(nextDirection);
    setLadderStartReps(nextStart);
    setLadderStopAt(nextStop);
    rebuildLadderGroups(nextDirection, nextStart, ladderIncrement, nextStop);
  };

  const updateLadderConfig = (field: "start" | "increment" | "stop", value: string) => {
    const nextStart = field === "start" ? value : ladderStartReps;
    const nextIncrement = field === "increment" ? value : ladderIncrement;
    const nextStop = field === "stop" ? value : ladderStopAt;
    if (field === "start") setLadderStartReps(value);
    if (field === "increment") setLadderIncrement(value);
    if (field === "stop") setLadderStopAt(value);
    rebuildLadderGroups(ladderDirection, nextStart, nextIncrement, nextStop);
  };

  const updateGroupSets = (gi: number, sets: SetRow[]) => {
    const oldSets = groups[gi]?.sets ?? [];
    const changedTargets = oldSets.length !== sets.length || oldSets.some((set, index) => set.reps !== sets[index]?.reps);
    if (setupType === "emom" && activeInterval !== null && oldSets.length !== sets.length) {
      const pos = getIntervalPosition(groups, activeInterval);
      if (pos && gi < pos.groupIndex) {
        const delta = sets.length - oldSets.length;
        setActiveInterval((current) => (current === null ? null : Math.max(1, current + delta)));
      }
    }
    if (setupType === "amrap" && amrapMode === "rounds" && changedTargets) setAmrapExercisesConfirmed(false);
    setGroups(prev => prev.map((g, i) => i === gi ? { ...g, sets } : g));
  };

  const removeGroup = (gi: number) => {
    const removedCount = groups[gi]?.sets.length ?? 0;
    if (setupType === "emom" && activeInterval !== null) {
      const pos = getIntervalPosition(groups, activeInterval);
      if (pos && gi < pos.groupIndex) {
        setActiveInterval((current) => (current === null ? null : Math.max(1, current - removedCount)));
      }
    }
    setGroups(prev => prev.filter((_, i) => i !== gi));
    if (setupType === "amrap" && amrapMode === "rounds") setAmrapExercisesConfirmed(false);
  };

  const totalSets = groups.reduce((acc, g) => acc + g.sets.length, 0);
  const completedSets = groups.reduce((acc, g) => acc + g.sets.filter(s => s.completed).length, 0);
  const totalWorkoutIntervals = setupType === "emom"
    ? groups.reduce((sum, group) => sum + group.sets.length, 0)
    : groups[0]?.sets.length ?? 0;
  const activeIntervalPosition = activeInterval === null ? null : getIntervalPosition(groups, activeInterval);
  const amrapRoundAttemptCount = new Set(setupResults.filter((item) => item.kind === "round").map((item) => item.index)).size;
  const nextAmrapRound = amrapRoundAttemptCount + 1;
  const isAmrapRounds = setupType === "amrap" && amrapMode === "rounds";

  const serializeSegmentSet = (
    group: ExerciseGroup,
    set: SetRow,
    setNumber: number,
    repsOverride?: number,
  ): WorkoutSetInput => ({
    exerciseId: group.exerciseId,
    exerciseName: group.exerciseName,
    setNumber,
    completed: true,
    modality: group.modality,
    setupSegmentId: activeSegmentId,
    ...(repsOverride != null ? { reps: repsOverride } : set.reps === "" ? {} : { reps: Number(set.reps) || 0 }),
    ...(set.weight === "" ? {} : { weight: toMetricWeight(Number(set.weight), weightUnit) }),
    ...(set.durationSeconds === "" ? {} : { durationSeconds: Number(set.durationSeconds) }),
    ...(set.distanceKm === "" ? {} : { distanceKm: toMetricDistance(Number(set.distanceKm), distanceUnit) }),
  });

  const buildCurrentSegment = (): WorkoutSetupSegment & { sets: WorkoutSetInput[]; groups: ExerciseGroup[] } => {
    const workoutSetup: WorkoutSetup = { type: setupType };
    let sets: WorkoutSetInput[] = groups.flatMap((group) => group.sets.flatMap((set, index) => set.completed
      ? [serializeSegmentSet(group, set, index + 1)]
      : []));
    const completedIntervals = groups.flatMap((group) => group.sets.flatMap((set, index) => set.completed
      ? [{ kind: setupType === "emom" ? "interval" as const : "round" as const, index: index + 1, exerciseId: group.exerciseId, reps: Number(set.reps) || 0, completed: true }]
      : []));

    if (setupType === "emom") {
      workoutSetup.intervalSeconds = 60;
      workoutSetup.exercises = groups.map(({ exerciseId, exerciseName, sets: rows }) => ({ exerciseId, exerciseName, intervalCount: rows.length }));
      workoutSetup.results = completedIntervals;
    } else if (setupType === "amrap" && amrapMode === "reps") {
      workoutSetup.amrapMode = amrapMode;
      workoutSetup.intervalSeconds = Math.max(1, Number(intervalMinutes) || 1) * 60;
      workoutSetup.exercises = groups.slice(0, 1).map(({ exerciseId, exerciseName, sets: rows }) => ({ exerciseId, exerciseName, intervalCount: rows.length }));
      workoutSetup.results = completedIntervals;
    } else if (setupType === "amrap" && amrapMode === "rounds") {
      workoutSetup.amrapMode = amrapMode;
      workoutSetup.timeCapSeconds = Math.max(1, Number(timeCapMinutes) || 1) * 60;
      workoutSetup.restBetweenRounds = restBetweenRounds;
      workoutSetup.restSeconds = defaultRestSeconds;
      workoutSetup.exercises = groups.map(({ exerciseId, exerciseName, sets: rows }) => ({ exerciseId, exerciseName, repsTarget: Number(rows[0]?.reps) || defaultReps }));
      workoutSetup.results = setupResults;
      sets = setupResults.filter((result) => result.kind === "round" && result.completed && result.exerciseId != null).flatMap((result) => {
        const group = groups.find((item) => item.exerciseId === result.exerciseId);
        return group ? [serializeSegmentSet(group, group.sets[0], result.index, result.reps ?? 0)] : [];
      });
    } else if (setupType === "ladders") {
      workoutSetup.ladderDirection = ladderDirection;
      workoutSetup.ladderStartReps = Number(ladderStartReps);
      workoutSetup.ladderIncrement = Number(ladderIncrement);
      workoutSetup.ladderStopAt = Number(ladderStopAt);
      workoutSetup.exercises = groups.map(({ exerciseId, exerciseName }) => ({ exerciseId, exerciseName }));
      workoutSetup.results = groups.flatMap((group) => group.sets.flatMap((set, index) => set.completed
        ? [{ kind: "rung" as const, index: index + 1, exerciseId: group.exerciseId, reps: Number(set.reps) || 0, completed: true }]
        : []));
    } else if (setupType === "for-time") {
      workoutSetup.timeCapSeconds = timeCapMinutes ? Math.max(1, Number(timeCapMinutes)) * 60 : undefined;
      workoutSetup.restSeconds = defaultRestSeconds;
      workoutSetup.exercises = groups.map(({ exerciseId, exerciseName, sets: rows }) => ({ exerciseId, exerciseName, repsTarget: Number(rows[0]?.reps) || defaultReps }));
      workoutSetup.results = setupResults;
      sets = setupResults.filter((result) => result.kind === "attempt" && result.exerciseId != null).flatMap((result) => {
        const group = groups.find((item) => item.exerciseId === result.exerciseId);
        return group ? [serializeSegmentSet(group, group.sets[0], result.index, result.reps ?? (Number(group.sets[0]?.reps) || 0))] : [];
      });
    }
    return { id: activeSegmentId, setup: workoutSetup, sets, groups };
  };

  const switchSetup = (nextType: WorkoutSetup["type"], nextAmrapMode = amrapMode) => {
    if (nextType === setupType && nextAmrapMode === amrapMode) return;
    const previous = buildCurrentSegment();
    if (previous.groups.length > 0 || previous.sets.length > 0 || (previous.setup.results?.length ?? 0) > 0) {
      setArchivedSegments((current) => [...current, previous]);
    }
    setSetupType(nextType);
    setAmrapMode(nextAmrapMode);
    setGroups([]);
    setSetupResults([]);
    setActiveInterval(null);
    intervalDeadline.current = null;
    intervalDingsPlayed.current = new Set();
    setAmrapExercisesConfirmed(false);
    setAmrapRoundActive(false);
    setAmrapRoundRemaining(0);
    setAmrapRoundExpired(false);
    amrapRoundDeadline.current = null;
    setForTimeCountdown(null);
    setForTimeRunning(false);
    forTimeCountdownDeadline.current = null;
    forTimeStart.current = null;
    setActiveSegmentId(`segment-${nextSegmentId.current++}`);
  };

  const handleSave = () => {
    if (setupType !== "strength" && groups.length === 0 && archivedSegments.length === 0) {
      window.alert("Add an exercise before finishing this workout.");
      return;
    }
    if (groups.length > 0 && setupType === "amrap" && amrapMode === "rounds" && (!Number(timeCapMinutes) || Number(timeCapMinutes) <= 0)) {
      window.alert("Enter a per-round time cap for AMRAP Rounds.");
      return;
    }
    if (groups.length > 0 && setupType === "amrap" && amrapMode === "rounds" && !amrapExercisesConfirmed) {
      window.alert("Confirm the exercise list before saving this AMRAP workout.");
      return;
    }
    if (groups.length > 0 && setupType === "ladders") {
      const start = Number(ladderStartReps);
      const step = Number(ladderIncrement);
      const stop = Number(ladderStopAt);
      if (start < 1 || step < 1 || stop < 1) {
        window.alert("Set positive values for the ladder start, step, and stopping rung.");
        return;
      }
      if (ladderDirection === "descending" && start < stop) {
        window.alert("For a descending ladder, start reps must be greater than or equal to the stopping rung.");
        return;
      }
      if (ladderDirection !== "descending" && stop < start) {
        window.alert("For this ladder, the stopping/peak rung must be greater than or equal to the starting reps.");
        return;
      }
    }
    const currentSegment = buildCurrentSegment();
    const compiledWorkout = assembleWorkoutSetupSegments([...archivedSegments, currentSegment], currentSegment.setup);
    const setupSegments = compiledWorkout.setupSegments;
    const flatSets = compiledWorkout.sets;
    const workoutSetup = compiledWorkout.setup ?? currentSegment.setup;

    createWorkout.mutate(
      {
        data: {
          routineId: routineId ?? undefined,
          gymProfileId: gymProfileId ?? undefined,
          notes: !routineId && programName ? `Program: ${programName}` : undefined,
          date,
          durationMinutes: parseInt(duration) || Math.round(elapsedSec / 60) || undefined,
          setup: workoutSetup,
          setupSegments,
          sets: flatSets,
        },
      },
      {
        onSuccess: (workout) => {
          restDeadline.current = null;
          setRestOpen(false);
          queryClient.invalidateQueries({ queryKey: getListWorkoutsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetRecentActivityQueryKey() });
          setCompletedWorkout(workout);
        },
      }
    );
  };

  const startIntervals = () => {
    if (!groups.length) return;
    const seconds = setupType === "emom" ? 60 : Math.max(1, Number(intervalMinutes) || 1) * 60;
    setSetupResults([]);
    setGroups((current) => current.map((group) => ({ ...group, sets: group.sets.map((set) => ({ ...set, completed: false })) })));
    intervalDingsPlayed.current = new Set();
    prepareRestAudio();
    playWorkoutHorn();
    setActiveInterval(1);
    setIntervalRemaining(seconds);
    intervalDeadline.current = Date.now() + seconds * 1000;
  };

  const confirmAmrapExercises = () => {
    const cap = Number(timeCapMinutes);
    if (!groups.length || groups.some((group) => !Number(group.sets[0]?.reps) || Number(group.sets[0]?.reps) < 1)) {
      window.alert("Add at least one exercise and a positive reps target for each exercise.");
      return;
    }
    if (!cap || cap < 1) {
      window.alert("Enter a per-round time cap before confirming the exercises.");
      return;
    }
    setAmrapExercisesConfirmed(true);
    setAmrapRoundExpired(false);
  };

  const startAmrapRound = () => {
    const seconds = Math.max(1, Number(timeCapMinutes) || 1) * 60;
    if (!amrapExercisesConfirmed || groups.length === 0 || amrapRoundActive || restOpen) return;
    setAmrapRoundExpired(false);
    amrapRoundDingsPlayed.current = new Set();
    prepareRestAudio();
    playWorkoutHorn();
    setAmrapRoundRemaining(seconds);
    amrapRoundDeadline.current = Date.now() + seconds * 1000;
    setAmrapRoundActive(true);
  };

  const completeAmrapRound = () => {
    if (!amrapRoundActive || !groups.length || !groups.every((group) => group.sets[0]?.completed)) return;
    amrapRoundDeadline.current = null;
    setAmrapRoundActive(false);
    setAmrapRoundRemaining(0);
    playWorkoutHorn();
    const completedRounds = new Set(setupResults.filter((item) => item.kind === "round").map((item) => item.index));
    const index = completedRounds.size + 1;
    setSetupResults((current) => [
      ...current,
      ...groups.map((group) => ({ kind: "round" as const, index, exerciseId: group.exerciseId, reps: Number(group.sets[0]?.reps) || 0, completed: true })),
    ]);
    setGroups((current) => current.map((group) => ({
      ...group,
      sets: group.sets.map((set) => ({ ...set, completed: false })),
    })));
    if (restBetweenRounds) startRestTimer();
  };

  const startForTimeAttempt = () => {
    if (!groups.length || forTimeCountdown !== null || forTimeRunning) return;
    prepareRestAudio();
    forTimeCountdownDingsPlayed.current = new Set();
    forTimeCapDingsPlayed.current = new Set();
    setForTimeElapsed(0);
    forTimeCountdownDeadline.current = Date.now() + 3000;
    setForTimeCountdown(3);
  };

  const stopForTimeAttempt = () => {
    if (!forTimeRunning || forTimeStart.current === null) return;
    const elapsedSeconds = Math.min(
      Math.floor((Date.now() - forTimeStart.current) / 1000),
      timeCapMinutes ? Number(timeCapMinutes) * 60 : Number.MAX_SAFE_INTEGER,
    );
    setForTimeRunning(false);
    forTimeStart.current = null;
    setSetupResults((current) => {
      const index = current.filter((result) => result.kind === "attempt" && result.exerciseId == null).length + 1;
      return [
        ...current,
        { kind: "attempt", index, elapsedSeconds, completed: true },
        ...groups.map((group) => ({ kind: "attempt" as const, index, exerciseId: group.exerciseId, reps: Number(group.sets[0]?.reps) || 0, completed: true })),
      ];
    });
    playWorkoutHorn();
    startRestTimer();
  };

  const workoutName = routine ? routine.name : quickPlan ? "Quick Workout Draft" : programName || "Custom Workout";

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
            {quickPlan && <p data-testid="text-quick-workout-draft" className="mt-1 text-xs font-medium text-muted-foreground">Suggested {quickPlan.durationMinutes}-minute planning target · editable before you save</p>}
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

      {quickPlanWarning && <p role="status" data-testid="status-quick-workout-draft" className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-700 dark:text-amber-300">{quickPlanWarning}</p>}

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

      <Card className="border-border/50 shadow-sm bg-card">
        <CardContent className="space-y-4 p-4">
          <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Workout Setup</label>
            <Select value={setupType} onValueChange={(value) => switchSetup(value as WorkoutSetup["type"])}>
              <SelectTrigger data-testid="select-workout-setup"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="strength">Strength</SelectItem>
                <SelectItem value="emom">EMOM</SelectItem>
                <SelectItem value="amrap">AMRAP</SelectItem>
                <SelectItem value="ladders">Ladders</SelectItem>
                <SelectItem value="for-time">For Time</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {setupType === "amrap" && <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">AMRAP Style</label>
            <Select value={amrapMode} onValueChange={(value) => switchSetup("amrap", value as "reps" | "rounds")}>
              <SelectTrigger data-testid="select-amrap-mode"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="reps">Reps</SelectItem><SelectItem value="rounds">Rounds</SelectItem></SelectContent>
            </Select>
          </div>}
          {(setupType === "emom" || (setupType === "amrap" && amrapMode === "reps")) && <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{setupType === "emom" ? "Interval" : "Interval Duration (minutes)"}</label>
            {setupType === "emom" ? <p className="rounded-lg bg-secondary/50 px-3 py-2 text-sm font-semibold">One-minute intervals · adjust each exercise below (5 by default)</p> : <Input data-testid="input-amrap-interval-minutes" type="number" min="1" max="1440" value={intervalMinutes} onChange={(event) => setIntervalMinutes(event.target.value)} />}
          </div>}
          {setupType === "ladders" && <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Ladder Direction</label>
              <Select value={ladderDirection} onValueChange={(value) => updateLadderDirection(value as LadderDirection)}>
                <SelectTrigger data-testid="select-ladder-direction"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ascending">Ascending</SelectItem>
                  <SelectItem value="descending">Descending</SelectItem>
                  <SelectItem value="both">Both (Ascend then Descend)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">Start<Input data-testid="input-ladder-start" type="number" min="1" max="100" value={ladderStartReps} onChange={(event) => updateLadderConfig("start", event.target.value)} /></label>
              <label className="space-y-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">{ladderDirection === "descending" ? "Decrement" : "Increment"}<Input data-testid="input-ladder-increment" type="number" min="1" max="100" value={ladderIncrement} onChange={(event) => updateLadderConfig("increment", event.target.value)} /></label>
              <label className="space-y-1 text-[10px] font-black uppercase tracking-widest text-muted-foreground">{ladderDirection === "both" ? "Peak" : "Stop At"}<Input data-testid="input-ladder-stop" type="number" min="1" max="100" value={ladderStopAt} onChange={(event) => updateLadderConfig("stop", event.target.value)} /></label>
              {groups.length > 0 && <p className="col-span-3 text-[10px] font-medium normal-case tracking-normal text-muted-foreground">Changing the ladder updates the exercise rung rows below.</p>}
            </div>
          </div>}
          {(setupType === "for-time" || (setupType === "amrap" && amrapMode === "rounds")) && <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">{setupType === "for-time" ? "Time Cap (minutes · optional)" : "Per-round Time Cap (minutes)"}</label>
            <Input data-testid="input-workout-time-cap" type="number" min="1" max="1440" value={timeCapMinutes} disabled={isAmrapRounds && amrapRoundActive} onChange={(event) => {
              setTimeCapMinutes(event.target.value);
              if (isAmrapRounds) setAmrapExercisesConfirmed(false);
            }} placeholder="No cap" />
          </div>}
          {setupType === "amrap" && amrapMode === "rounds" && <Button type="button" variant="outline" className="w-full" onClick={() => setRestBetweenRounds((value) => !value)} aria-pressed={restBetweenRounds} data-testid="toggle-amrap-rest">
            {restBetweenRounds ? "Rest timer between rounds: On" : "Rest timer between rounds: Off"}
          </Button>}
          {setupType === "emom" || (setupType === "amrap" && amrapMode === "reps") ? <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
            {activeInterval === null
              ? <Button type="button" onClick={startIntervals} disabled={groups.length === 0} data-testid="button-start-intervals">Start {totalWorkoutIntervals} timed intervals</Button>
              : <p className="font-bold text-primary" role="timer" data-testid="text-interval-timer">
                {setupType === "emom" && activeIntervalPosition
                  ? `Interval ${activeInterval} of ${totalWorkoutIntervals} · ${groups[activeIntervalPosition.groupIndex].exerciseName} (${activeIntervalPosition.setIndex + 1}/${groups[activeIntervalPosition.groupIndex].sets.length})`
                  : `Interval ${activeInterval} of ${totalWorkoutIntervals}`} · {formatElapsed(intervalRemaining)}
              </p>}
          </div> : null}
          {isAmrapRounds && <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-2">
            {amrapRoundActive
              ? <p className="font-bold text-primary" role="timer" data-testid="text-amrap-round-timer">Round {nextAmrapRound} · {formatElapsed(amrapRoundRemaining)}</p>
              : amrapExercisesConfirmed
                ? <Button type="button" onClick={startAmrapRound} disabled={restOpen} data-testid="button-start-amrap-round">Start Round {nextAmrapRound}</Button>
                : <p className="text-sm text-muted-foreground">Confirm the exercise list below to start a timed round.</p>}
            {amrapRoundExpired && <p className="text-xs font-semibold text-destructive" role="status">Time cap reached. This round was not completed.</p>}
            <Button type="button" variant="outline" onClick={completeAmrapRound} disabled={!amrapRoundActive || !groups.length || !groups.every((group) => group.sets[0]?.completed)} data-testid="button-complete-amrap-round">
              Complete Round
            </Button>
          </div>}
          {setupType === "for-time" && <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
            <p className="mb-2 text-sm font-bold" aria-live="polite">
              {forTimeCountdown !== null ? `Get ready · ${forTimeCountdown}` : forTimeRunning ? `Attempt · ${formatElapsed(forTimeElapsed)}` : `${setupResults.filter((result) => result.kind === "attempt" && result.exerciseId == null).length} attempts recorded`}
            </p>
            {forTimeRunning
              ? <Button type="button" variant="destructive" onClick={stopForTimeAttempt} data-testid="button-stop-for-time">Stop attempt</Button>
              : <Button type="button" onClick={startForTimeAttempt} disabled={groups.length === 0 || forTimeCountdown !== null} data-testid="button-start-for-time">Start attempt · 3 second countdown</Button>}
          </div>}
          {setupType !== "strength" && <p className="text-xs text-muted-foreground">
            Add movement exercises below. {setupType === "for-time" ? "Edit each round’s rep targets before starting." : "Each movement keeps its own logged results."}
          </p>}
        </CardContent>
      </Card>

      {/* Exercise blocks */}
      {groups.length === 0 && archivedSegments.length === 0 ? (
        <div data-testid="empty-workout-exercises" className="text-center py-14 bg-card rounded-2xl border border-dashed border-border">
          <Dumbbell className="h-10 w-10 mx-auto text-muted-foreground mb-3 opacity-20" />
          <p className="font-bold text-muted-foreground">No exercises added yet.</p>
          <p className="text-xs text-muted-foreground mt-1">Search below to add your first exercise.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {archivedSegments.map((segment) => (
            <Card key={segment.id} className="border-border/50 bg-muted/30" data-testid={`workout-segment-${segment.id}`}>
              <CardContent className="space-y-2 p-4">
                <p className="text-xs font-black uppercase tracking-widest text-primary">{segment.setup.type === "amrap" ? `AMRAP ${segment.setup.amrapMode === "rounds" ? "Rounds" : "Reps"}` : workoutSetupLabel(segment.setup.type)} · Previous segment</p>
                {segment.groups.map((group, groupIndex) => (
                  <p key={`${group.exerciseId}-${groupIndex}`} className="text-sm font-semibold">
                    {group.exerciseName} · {group.sets.filter((set) => set.completed).length} completed
                    {group.sets.filter((set) => set.completed).map((set, setIndex) => (
                      <span key={setIndex} className="ml-2 text-xs font-normal text-muted-foreground">
                        {[
                          ...(set.weight === "" ? [] : [`${set.weight} ${weightUnit}`]),
                          ...(set.reps === "" ? [] : [`${set.reps} reps`]),
                          ...(set.durationSeconds === "" ? [] : [`${set.durationSeconds} sec`]),
                          ...(set.distanceKm === "" ? [] : [`${set.distanceKm} ${distanceUnit}`]),
                        ].join(" · ") || "Completed"}
                      </span>
                    ))}
                  </p>
                ))}
              </CardContent>
            </Card>
          ))}
          {groups.length === 0 && <div data-testid="empty-workout-exercises" className="text-center py-8 bg-card rounded-2xl border border-dashed border-border">
            <Dumbbell className="h-8 w-8 mx-auto text-muted-foreground mb-2 opacity-20" />
            <p className="font-bold text-muted-foreground">No exercises in this setup yet.</p>
            <p className="text-xs text-muted-foreground mt-1">Earlier completed work remains in the previous segments above.</p>
          </div>}
          {groups.map((group, gi) => (
            <SetTable
              key={`${group.exerciseId}-${gi}`}
              group={group}
              groupIndex={gi}
              gymProfile={selectedGymProfile}
              onUpdate={updateGroupSets}
              onToggleSet={toggleSetDone}
              onStartTimedSet={startTimedHold}
              onMoveSet={moveSet}
              onRemoveGroup={removeGroup}
              onDoneButtonRef={(groupIndex, setIndex, node) => {
                const key = `${groupIndex}:${setIndex}`;
                if (node) doneButtonRefs.current.set(key, node);
                else doneButtonRefs.current.delete(key);
              }}
              setupType={setupType}
              onChangeIntervalCount={updateEmomIntervalCount}
              weightUnit={weightUnit}
              distanceUnit={distanceUnit}
              locked={isAmrapRounds && amrapExercisesConfirmed}
              repsOnly={setupType !== "strength"}
            />
          ))}
        </div>
      )}

      {isAmrapRounds && <div className="flex justify-center">
        {amrapExercisesConfirmed
          ? <Button type="button" variant="outline" disabled={amrapRoundActive || restOpen} onClick={() => setAmrapExercisesConfirmed(false)} data-testid="button-edit-amrap-exercises">Edit exercise list</Button>
          : <Button type="button" disabled={!groups.length || !Number(timeCapMinutes) || groups.some((group) => !Number(group.sets[0]?.reps) || Number(group.sets[0]?.reps) < 1)} onClick={confirmAmrapExercises} data-testid="button-confirm-amrap-exercises">Confirm exercise list</Button>}
      </div>}

      {/* Exercise picker */}
      {!(isAmrapRounds && amrapExercisesConfirmed) && <ExercisePicker
          exercises={exercises ?? []}
          gymProfile={selectedGymProfile}
          onClearGym={() => setGymProfileId(null)}
          onAdd={addExercise}
          onCreate={(name) => { setCustomExerciseName(name); setCreateExerciseOpen(true); }}
          searchInputRef={exerciseSearchRef}
        />}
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
      {(groups.length > 0 || archivedSegments.length > 0) && (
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

      <Dialog open={holdTimerOpen} onOpenChange={(open) => {
        if (!open) closeTimedHold();
      }}>
        <DialogContent className="max-w-sm" data-testid="dialog-timed-hold">
          <DialogHeader className="items-center text-center">
            <div className="mb-2 rounded-full bg-primary/10 p-3 text-primary"><Timer className="h-6 w-6" /></div>
            <DialogTitle className="font-black uppercase tracking-tight">
              {holdTimerPhase === "countdown" ? "Get Ready" : holdTimerPhase === "running" ? "Hold Timer" : "Record Hold"}
            </DialogTitle>
            <DialogDescription>
              {holdTimerPhase === "stopped"
                ? "Adjust the duration if needed, then record this set."
                : activeHoldSet ? `${groups[activeHoldSet.groupIndex]?.exerciseName ?? "Timed hold"} · Set ${activeHoldSet.setIndex + 1}` : "Timed hold"}
            </DialogDescription>
          </DialogHeader>
          {holdTimerPhase === "countdown" ? (
            <div className="py-3 text-center text-6xl font-black tabular-nums" role="timer" data-testid="text-hold-countdown">{holdCountdown}</div>
            ) : holdTimerPhase === "running" ? (
            <div className="py-3 text-center text-5xl font-black tabular-nums" role="timer" data-testid="text-hold-elapsed">{formatTimedHoldDuration(holdElapsed)}</div>
          ) : (
            <div className="space-y-2">
              <label htmlFor="input-hold-duration" className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Duration · seconds</label>
              <Input
                id="input-hold-duration"
                data-testid="input-hold-duration-correction"
                aria-label="Recorded hold duration in seconds"
                type="number"
                min="0"
                step="1"
                value={holdDurationInput}
                onChange={(event) => setHoldDurationInput(event.target.value)}
                autoFocus
              />
            </div>
          )}
          {holdTimerPhase === "running" ? (
            <Button type="button" onClick={stopTimedHold} data-testid="button-stop-hold-timer" className="w-full font-bold uppercase tracking-wider">Stop hold</Button>
          ) : holdTimerPhase === "stopped" ? (
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={closeTimedHold}>Cancel</Button>
              <Button type="button" onClick={confirmTimedHold} data-testid="button-confirm-hold-duration" className="font-bold">Record set</Button>
            </div>
          ) : (
            <Button type="button" variant="outline" onClick={closeTimedHold}>Cancel</Button>
          )}
        </DialogContent>
      </Dialog>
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
      <Dialog open={completedWorkout !== null} onOpenChange={(open) => {
        if (!open && completedWorkout) {
          setCompletedWorkout(null);
          setLocation("/workouts");
        }
      }}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto" data-testid="dialog-workout-complete">
          <DialogHeader className="items-center text-center">
            <div className="mb-2 rounded-full bg-primary/10 p-3 text-primary"><Trophy className="h-6 w-6" /></div>
            <DialogTitle className="font-black uppercase tracking-tight">Workout complete</DialogTitle>
            <DialogDescription data-testid="text-workout-celebration">
              {completedWorkout?.celebration?.message ?? "Workout complete. Great work showing up!"}
            </DialogDescription>
          </DialogHeader>
          {!!completedWorkout?.personalRecords?.length && <section className="rounded-xl border border-primary/20 bg-primary/5 p-4" aria-label="New personal records">
            <h3 className="flex items-center gap-2 text-sm font-black"><Star className="h-4 w-4 fill-current text-primary" /> New personal records</h3>
            <ul className="mt-3 space-y-3">
              {completedWorkout.personalRecords.map((record) => <li key={record.exerciseId} className="text-sm" data-testid={`workout-pr-${record.exerciseId}`}>
                <p className="font-bold">{record.exerciseName}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {record.records.map((type) => type === "top_set_weight"
                    ? `Top set · ${fromMetricWeight(record.maxSetWeight, weightUnit).toLocaleString()} ${weightUnit}`
                    : `Exercise volume · ${fromMetricWeight(record.workoutVolume, weightUnit).toLocaleString()} ${weightUnit}`).join(" · ")}
                </p>
              </li>)}
            </ul>
          </section>}
          {!!completedWorkout?.sets.some((set) => set.prTypes?.length) && <section className="rounded-xl border border-border bg-secondary/30 p-4" aria-label="Personal record sets">
            <h3 className="text-sm font-black">Starred sets in this workout</h3>
            <ul className="mt-2 space-y-2">
              {completedWorkout.sets.filter((set) => set.prTypes?.length).map((set, index) => <li key={`${set.exerciseId}-${set.setNumber}-${index}`} className="flex items-start gap-2 text-xs" data-testid={`completion-pr-set-${set.exerciseId}-${set.setNumber}`}>
                <Star className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-current text-primary" aria-hidden="true" />
                <span><strong>{set.exerciseName || `Exercise ${set.exerciseId}`} · Set {set.setNumber}</strong>{" — "}
                  {set.prTypes?.map((type) => type === "top_set_weight" ? "Top set record" : "Exercise volume record").join(" · ")}
                </span>
              </li>)}
            </ul>
          </section>}
          <Button className="w-full" onClick={() => setLocation("/workouts")} data-testid="button-continue-workout-history">
            Continue to workout history
          </Button>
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
