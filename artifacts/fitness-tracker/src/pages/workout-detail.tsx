import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetDashboardSummaryQueryKey,
  getGetRecentActivityQueryKey,
  getGetWeeklyWorkoutStatsQueryKey,
  getGetWorkoutQueryKey,
  getListWorkoutsQueryKey,
  useGetProfile,
  useGetWorkout,
  useUpdateWorkout,
} from "@workspace/api-client-react";
import type { WorkoutSet, WorkoutSetInput } from "@workspace/api-client-react";
import { fromMetricDistance, fromMetricWeight, getDistanceUnit, getWeightUnit } from "@workspace/body-composition";
import { ArrowLeft, CalendarDays, Clock3, Dumbbell, LockKeyhole, MapPin, Minus, Plus, Save, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const EDIT_WINDOW_MS = 48 * 60 * 60 * 1000;

type EditableSet = WorkoutSet & { reps?: number | null };

function canEdit(createdAt: string, now: number): boolean {
  const created = new Date(createdAt).getTime();
  const age = now - created;
  return Number.isFinite(created) && age >= 0 && age < EDIT_WINDOW_MS;
}

function readableError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "Your changes could not be saved. Please try again.";
}

function formatDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

function formatDuration(seconds?: number | null): string | null {
  if (seconds == null) return null;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return minutes > 0 ? `${minutes} min${remainder ? ` ${remainder} sec` : ""}` : `${seconds} sec`;
}

export default function WorkoutDetail() {
  const { data: profile } = useGetProfile();
  const weightUnit = getWeightUnit(profile);
  const distanceUnit = getDistanceUnit(profile);
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const validId = Number.isInteger(id) && id > 0;
  const workoutQuery = useGetWorkout(id, {
    query: { enabled: validId, queryKey: getGetWorkoutQueryKey(id) },
  });
  const workout = workoutQuery.data;
  const updateWorkout = useUpdateWorkout();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<EditableSet[] | null>(null);
  const [saveError, setSaveError] = useState("");
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const originalSets = workout?.sets ?? [];
  const currentSets = draft ?? originalSets;
  const groups = useMemo(() => {
    const grouped = new Map<string, { label: string; sets: { set: EditableSet; index: number }[] }>();
    currentSets.forEach((set, index) => {
      const key = `${set.exerciseId}:${set.exerciseName ?? ""}`;
      const group = grouped.get(key) ?? { label: set.exerciseName || `Exercise ${set.exerciseId}`, sets: [] };
      group.sets.push({ set, index });
      grouped.set(key, group);
    });
    return [...grouped.entries()];
  }, [currentSets]);

  if (!validId) {
    return <div className="mx-auto max-w-3xl py-16 text-center"><h1 className="font-serif text-3xl font-bold">Workout not found</h1><Link href="/workouts" className="mt-4 inline-flex text-sm font-bold text-primary hover:underline">Back to workout history</Link></div>;
  }

  if (workoutQuery.isLoading) {
    return <div className="mx-auto max-w-4xl animate-pulse space-y-5" aria-label="Loading workout">
      <div className="h-5 w-36 rounded bg-muted" /><div className="h-40 rounded-3xl bg-muted" />
      <div className="h-28 rounded-2xl bg-muted" /><div className="h-28 rounded-2xl bg-muted" />
    </div>;
  }

  if (workoutQuery.isError || !workout) {
    return <section className="mx-auto max-w-xl rounded-3xl border border-border bg-card px-7 py-10 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-accent text-accent-foreground"><Dumbbell className="h-5 w-5"/></div>
      <h1 className="mt-4 font-serif text-2xl font-bold">Workout unavailable</h1>
      <p className="mt-2 text-sm text-muted-foreground">We couldn’t load this training record.</p>
      <div className="mt-6 flex justify-center gap-3">
        <Button variant="outline" className="rounded-full" onClick={() => workoutQuery.refetch()} data-testid="button-retry-workout">Try again</Button>
        <Link href="/workouts" className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground">Workout history</Link>
      </div>
    </section>;
  }

  const editable = canEdit(workout.createdAt, now);
  const changed = draft !== null && JSON.stringify(draft) !== JSON.stringify(originalSets);
  const title = workout.routineName || (workout.notes?.startsWith("Program: ") ? workout.notes.slice(9) : "Training session");

  const updateSet = (index: number, repsText: string) => {
    setDraft((previous) => {
      const next = [...(previous ?? originalSets)];
      next[index] = { ...next[index], reps: repsText === "" ? null : Number(repsText) };
      return next;
    });
    setSaveError("");
  };

  const changeCount = (key: string, direction: -1 | 1) => {
    const group = groups.find(([groupKey]) => groupKey === key)?.[1];
    if (!group) return;
    setDraft((previous) => {
      const next = [...(previous ?? originalSets)];
      const indexes = next.map((set, index) => ({ set, index })).filter(({ set }) => `${set.exerciseId}:${set.exerciseName ?? ""}` === key);
      if (direction < 0) {
        if (indexes.length <= 1) return next;
        const removeAt = indexes[indexes.length - 1].index;
        next.splice(removeAt, 1);
        return next.map((set, index) => {
          const originalNumber = set.setNumber;
          const beforeRemoved = originalSets[removeAt];
          if (set.exerciseId === beforeRemoved?.exerciseId && set.exerciseName === beforeRemoved?.exerciseName && originalNumber > beforeRemoved.setNumber) {
            return { ...set, setNumber: originalNumber - 1 };
          }
          return set;
        });
      }
      const last = indexes[indexes.length - 1].set;
      const lastExerciseSetNumber = Math.max(...indexes.map(({ set }) => set.setNumber));
      const insertAfter = indexes[indexes.length - 1].index + 1;
      next.splice(insertAfter, 0, { ...last, setNumber: lastExerciseSetNumber + 1 });
      return next;
    });
    setSaveError("");
  };

  const cancelChanges = () => {
    setDraft(null);
    setSaveError("");
    updateWorkout.reset();
  };

  const saveChanges = () => {
    if (!changed || !editable) return;
    setSaveError("");
    const sets = currentSets.map((set) => ({
      exerciseId: set.exerciseId,
      setNumber: set.setNumber,
      reps: set.reps ?? undefined,
      completed: set.completed,
    })) as WorkoutSetInput[];
    updateWorkout.mutate({ id, data: { sets } }, {
      onSuccess: async (updated) => {
        setDraft(null);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: getGetWorkoutQueryKey(id) }),
          queryClient.invalidateQueries({ queryKey: getListWorkoutsQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getGetWeeklyWorkoutStatsQueryKey() }),
          queryClient.invalidateQueries({ queryKey: getGetRecentActivityQueryKey() }),
        ]);
        if (updated) queryClient.setQueryData(getGetWorkoutQueryKey(id), updated);
      },
      onError: (error) => setSaveError(readableError(error)),
    });
  };

  const setCount = currentSets.length;

  return (
    <main className="mx-auto max-w-4xl space-y-6 pb-10">
      <Link href="/workouts" className="inline-flex items-center gap-2 text-sm font-bold text-muted-foreground transition-colors hover:text-primary" data-testid="link-back-workouts">
        <ArrowLeft className="h-4 w-4"/> Workout history
      </Link>

      <section className="relative overflow-hidden rounded-[1.75rem] border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="absolute right-0 top-0 h-36 w-36 rounded-bl-full bg-primary/[0.07]" aria-hidden="true"/>
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary/10 px-3 py-1 text-[10px] font-black uppercase tracking-[.16em] text-primary">Completed workout</span>
            {editable
              ? <span className="rounded-full bg-accent px-3 py-1 text-[10px] font-bold uppercase tracking-[.13em] text-accent-foreground">Editable for 48 hours</span>
              : <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-[10px] font-bold uppercase tracking-[.13em] text-muted-foreground"><LockKeyhole className="h-3 w-3"/> Read only</span>}
          </div>
          <h1 className="mt-4 font-serif text-3xl font-bold tracking-tight sm:text-4xl" data-testid={`text-workout-title-${id}`}>{title}</h1>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2"><CalendarDays className="h-4 w-4 text-primary"/>{formatDate(workout.date)}</span>
            {workout.durationMinutes != null && <span className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4 text-primary"/>{workout.durationMinutes} min</span>}
            {workout.gymProfileName && <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-primary"/>{workout.gymProfileName}</span>}
          </div>
          <div className="mt-7 grid grid-cols-2 gap-3 sm:max-w-lg">
            <div className="rounded-2xl bg-secondary/70 px-4 py-3"><p className="text-[10px] font-bold uppercase tracking-[.15em] text-muted-foreground">Logged sets</p><p className="mt-1 font-serif text-2xl font-bold" data-testid={`text-set-total-${id}`}>{setCount}</p></div>
            <div className="rounded-2xl bg-secondary/70 px-4 py-3"><p className="text-[10px] font-bold uppercase tracking-[.15em] text-muted-foreground">Volume</p><p className="mt-1 font-serif text-2xl font-bold">{Math.round(fromMetricWeight(workout.totalVolume, weightUnit)).toLocaleString()} <span className="font-sans text-sm font-medium text-muted-foreground">{weightUnit}</span></p></div>
          </div>
        </div>
      </section>

      {(workout.setupSegments?.length ?? 0) > 0 && <section className="space-y-3 rounded-2xl border border-border bg-card px-5 py-4" data-testid="workout-setup-segments">
        <p className="text-[10px] font-black uppercase tracking-[.15em] text-muted-foreground">Workout setup segments</p>
        {workout.setupSegments?.map((segment) => (
          <div key={segment.id} className="border-t border-border/60 pt-3 first:border-0 first:pt-0">
            <p className="text-sm font-bold capitalize">{segment.setup.type === "amrap" ? `AMRAP ${segment.setup.amrapMode === "rounds" ? "Rounds" : "Reps"}` : segment.setup.type.replace("-", " ")}</p>
            {segment.setup.exercises?.length ? <p className="mt-1 text-xs text-muted-foreground">{segment.setup.exercises.map((exercise) => exercise.exerciseName).join(", ")}</p> : null}
            {segment.setup.results?.length ? <p className="mt-1 text-xs text-muted-foreground">
              {segment.setup.results.map((result) => `${result.kind} ${result.index}${result.reps == null ? "" : ` · ${result.reps} reps`}${result.elapsedSeconds == null ? "" : ` · ${formatDuration(result.elapsedSeconds)}`}${result.completed === false ? " · incomplete" : ""}`).join(" / ")}
            </p> : <p className="mt-1 text-xs text-muted-foreground">No scored results</p>}
          </div>
        ))}
      </section>}

      {workout.notes && !workout.notes.startsWith("Program: ") && (
        <section className="rounded-2xl border border-border bg-card px-5 py-4">
          <p className="text-[10px] font-black uppercase tracking-[.15em] text-muted-foreground">Session note</p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{workout.notes}</p>
        </section>
      )}

      <div className="flex items-end justify-between gap-4">
        <div><p className="text-[10px] font-black uppercase tracking-[.18em] text-primary">Training record</p><h2 className="mt-1 font-serif text-2xl font-bold">Exercises & sets</h2></div>
        {editable && <p className="hidden text-xs text-muted-foreground sm:block">Only reps and set count can be changed.</p>}
      </div>

      {groups.length ? <div className="space-y-4">
        {groups.map(([key, group], groupIndex) => (
          <Card key={key} className="overflow-hidden border-border/80 shadow-sm" data-testid={`card-workout-exercise-${groupIndex}`}>
            <div className="flex items-start justify-between gap-4 border-b border-border/70 bg-secondary/40 px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted-foreground">Exercise {String(groupIndex + 1).padStart(2, "0")}</p>
                <h3 className="mt-1 truncate text-lg font-black tracking-tight">{group.label}</h3>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {editable && <Button variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={() => changeCount(key, -1)} disabled={group.sets.length <= 1 || updateWorkout.isPending} aria-label={`Remove a ${group.label} set`} data-testid={`button-remove-set-${groupIndex}`}><Minus className="h-4 w-4"/></Button>}
                <span className="min-w-16 text-center text-xs font-bold text-muted-foreground" data-testid={`text-exercise-set-count-${groupIndex}`}>{group.sets.length} {group.sets.length === 1 ? "set" : "sets"}</span>
                {editable && <Button variant="outline" size="icon" className="h-8 w-8 rounded-full" onClick={() => changeCount(key, 1)} disabled={updateWorkout.isPending} aria-label={`Add a ${group.label} set`} data-testid={`button-add-set-${groupIndex}`}><Plus className="h-4 w-4"/></Button>}
              </div>
            </div>
            <CardContent className="p-0">
              <div className="grid grid-cols-[minmax(3.5rem,0.7fr)_minmax(5rem,1fr)_minmax(5rem,1fr)_minmax(4rem,.8fr)] items-center gap-2 px-5 py-2.5 text-[9px] font-black uppercase tracking-[.15em] text-muted-foreground sm:grid-cols-[1fr_1fr_1fr_1fr] sm:px-6">
                <span>Set</span><span>{group.sets.some(({ set }) => set.modality === "timed") ? "Duration" : "Reps"}</span><span>Load</span><span className="text-right">Effort</span>
              </div>
              {group.sets.map(({ set, index }, setIndex) => (
                <div key={`${set.exerciseId}-${set.setNumber}-${index}`} className={`grid grid-cols-[minmax(3.5rem,0.7fr)_minmax(5rem,1fr)_minmax(5rem,1fr)_minmax(4rem,.8fr)] items-center gap-2 border-t border-border/50 px-5 py-3 sm:grid-cols-[1fr_1fr_1fr_1fr] sm:px-6 ${set.completed ? "" : "opacity-65"}`} data-testid={`row-workout-set-${groupIndex}-${setIndex}`}>
                  <span className="font-mono text-xs font-bold text-muted-foreground">
                    {set.setupSegmentId && <span className="block font-sans text-[8px] uppercase tracking-wide text-primary">{workout.setupSegments?.find((segment) => segment.id === set.setupSegmentId)?.setup.type === "amrap"
                      ? `AMRAP ${workout.setupSegments?.find((segment) => segment.id === set.setupSegmentId)?.setup.amrapMode === "rounds" ? "Rounds" : "Reps"}`
                      : workout.setupSegments?.find((segment) => segment.id === set.setupSegmentId)?.setup.type.replace("-", " ")}</span>}
                    {String(set.setNumber).padStart(2, "0")}{!set.completed && <span className="ml-1 text-[9px] font-sans font-semibold">SKIP</span>}
                    {!!set.prTypes?.length && <span className="ml-2 inline-flex items-center gap-1 font-sans text-[9px] font-black uppercase text-primary" data-testid={`workout-set-pr-${groupIndex}-${setIndex}`} title={set.prTypes.map((type) => type === "top_set_weight" ? "Top set record" : "Exercise volume record").join(" and ")}>
                      <Star className="h-3 w-3 fill-current" aria-hidden="true" /> PR
                    </span>}
                  </span>
                  {set.modality === "timed"
                    ? <span className="text-sm font-bold tabular-nums" data-testid={`text-timed-duration-${groupIndex}-${setIndex}`}>{formatDuration(set.durationSeconds) || "—"}</span>
                    : editable ? <Input type="number" min="0" step="1" inputMode="numeric" disabled={updateWorkout.isPending} aria-label={`${group.label} set ${set.setNumber} reps`} value={set.reps ?? ""} onChange={(event) => updateSet(index, event.target.value)} className="h-9 w-full bg-background px-2 text-sm font-bold tabular-nums" data-testid={`input-reps-${groupIndex}-${setIndex}`}/> : <span className="text-sm font-bold tabular-nums">{set.reps ?? "—"}</span>}
                  <span className="text-sm font-semibold tabular-nums">{set.weight == null ? "—" : `${fromMetricWeight(set.weight, weightUnit)} ${weightUnit}`}</span>
                  <span className="text-right text-sm font-semibold tabular-nums">{set.rpe == null ? "—" : set.rpe}</span>
                </div>
              ))}
              {group.sets.some(({ set }) => set.modality === "cardio" || (set.modality !== "timed" && set.durationSeconds != null) || set.distanceKm != null) && (
                <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border/50 bg-background/60 px-5 py-3 text-xs text-muted-foreground sm:px-6">
                  {group.sets.some(({ set }) => set.modality !== "timed" && set.durationSeconds != null) && <span>Duration · {group.sets.map(({ set }) => set.modality === "timed" ? null : formatDuration(set.durationSeconds)).filter(Boolean).join(" / ")}</span>}
                  {group.sets.some(({ set }) => set.distanceKm != null) && <span>Distance · {group.sets.map(({ set }) => set.distanceKm == null ? null : `${fromMetricDistance(set.distanceKm, distanceUnit)} ${distanceUnit}`).filter(Boolean).join(" / ")}</span>}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div> : <div className="rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">No exercise sets were recorded for this session.</div>}

      {editable && <div className="sticky bottom-4 z-10 rounded-2xl border border-border bg-background/95 p-3 shadow-lg backdrop-blur sm:flex sm:items-center sm:justify-between sm:px-5">
        <div className="mb-3 min-w-0 sm:mb-0">
          {saveError ? <p className="text-sm font-semibold text-destructive" role="alert" data-testid="status-save-error">{saveError}</p> :
            updateWorkout.isSuccess && !changed ? <p className="text-sm font-semibold text-primary" role="status" data-testid="status-save-success">Changes saved.</p> :
              <p className="text-xs text-muted-foreground">{changed ? "Your set changes are ready to save." : "Update reps or set count while this workout is editable."}</p>}
        </div>
        <div className="flex gap-2">
          {changed && <Button variant="ghost" onClick={cancelChanges} disabled={updateWorkout.isPending} className="rounded-full" data-testid="button-cancel-workout-edit">Discard</Button>}
          <Button onClick={saveChanges} disabled={!changed || updateWorkout.isPending} className="min-w-36 rounded-full font-bold" data-testid="button-save-workout">
            <Save className="mr-2 h-4 w-4"/>{updateWorkout.isPending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>}
      {!editable && <div className="flex items-center gap-3 rounded-2xl border border-border bg-secondary/60 px-5 py-4 text-sm text-muted-foreground"><LockKeyhole className="h-4 w-4 shrink-0"/><span>This workout is read-only because it was created more than 48 hours ago.</span></div>}
    </main>
  );
}
