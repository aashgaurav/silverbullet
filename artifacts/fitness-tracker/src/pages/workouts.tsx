import { useState } from "react";
import { useListWorkouts, useDeleteWorkout, useListPrograms, useListRoutines, useGetProfile, useUpdateProfile } from "@workspace/api-client-react";
import type { WorkoutSetup } from "@workspace/api-client-react";
import { fromMetricDistance, fromMetricWeight, getDistanceUnit, getWeightUnit } from "@workspace/body-composition";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dumbbell, Plus, Trash2, Calendar, Clock, Settings2, Play, ChevronRight, Zap, MapPin } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import QuickWorkoutPlannerDialog from "@/components/QuickWorkoutPlannerDialog";

type Routine = {
  id: number;
  name: string;
  dayOfWeek?: string | null;
  exercises: { exerciseId: number; exerciseName: string; sets: number; reps?: string | null }[];
};

function workoutSetupSummary(setup?: WorkoutSetup | null): string | null {
  if (!setup || setup.type === "strength") return setup?.type === "strength" ? "Strength setup" : null;
  const results = setup.results ?? [];
  if (setup.type === "emom") {
    const intervalCount = setup.exercises?.length
      ? setup.exercises.reduce((sum, exercise) => sum + (exercise.intervalCount ?? 5), 0)
      : 5;
    return `EMOM · ${results.filter((result) => result.kind === "interval" && result.completed).length}/${intervalCount} intervals completed`;
  }
  if (setup.type === "amrap" && setup.amrapMode === "reps") {
    const rounds = results.filter((result) => result.kind === "round" && result.completed);
    const intervalCount = setup.exercises?.[0]?.intervalCount ?? 5;
    return `AMRAP Reps · ${rounds.length}/${intervalCount} intervals · ${rounds.reduce((sum, result) => sum + (result.reps ?? 0), 0)} total reps`;
  }
  if (setup.type === "amrap") {
    const rounds = new Set(results.filter((result) => result.kind === "round" && result.completed).map((result) => result.index));
    return `AMRAP Rounds · ${rounds.size} rounds · ${Math.round((setup.timeCapSeconds ?? 0) / 60)} min cap`;
  }
  if (setup.type === "ladders") {
    const rungs = results.filter((result) => result.kind === "rung" && result.completed);
    const dir = setup.ladderDirection ?? "ascending";
    if (dir === "descending") return `Ladders (Descending) · ${rungs.length} rungs · ${setup.ladderStartReps ?? "?"} -${setup.ladderIncrement ?? "?"} to ${setup.ladderStopAt ?? "?"}`;
    if (dir === "both") return `Ladders (Up & Down) · ${rungs.length} rungs · ${setup.ladderStartReps ?? "?"} ±${setup.ladderIncrement ?? "?"} peak ${setup.ladderStopAt ?? "?"}`;
    return `Ladders · ${rungs.length} rungs · ${setup.ladderStartReps ?? "?"} +${setup.ladderIncrement ?? "?"} to ${setup.ladderStopAt ?? "?"}`;
  }
  const attempts = results.filter((result) => result.kind === "attempt" && result.exerciseId == null && result.elapsedSeconds != null);
  const best = attempts.length ? Math.min(...attempts.map((result) => result.elapsedSeconds!)) : null;
  return `For Time · ${attempts.length} attempt${attempts.length === 1 ? "" : "s"}${best === null ? "" : ` · best ${Math.floor(best / 60)}:${String(best % 60).padStart(2, "0")}`}`;
}

function WorkoutSettingsModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { data: profile } = useGetProfile();
  const updateProfile = useUpdateProfile();
  const queryClient = useQueryClient();

  const [sets, setSets] = useState<string>("");
  const [reps, setReps] = useState<string>("");
  const [saved, setSaved] = useState(false);

  const currentSets = profile?.defaultSets ?? 3;
  const currentReps = profile?.defaultReps ?? 10;

  const handleSave = () => {
    const s = parseInt(sets) || currentSets;
    const r = parseInt(reps) || currentReps;
    updateProfile.mutate(
      { data: { defaultSets: s, defaultReps: r } as any },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/profile"] });
          setSaved(true);
          setTimeout(() => { setSaved(false); onOpenChange(false); }, 900);
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-black uppercase tracking-tight">Workout Defaults</DialogTitle>
          <DialogDescription>Applied when you add a new exercise to a workout.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 pt-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Default Sets</label>
              <Input
                type="number"
                min="1"
                max="20"
                placeholder={String(currentSets)}
                value={sets}
                onChange={e => setSets(e.target.value)}
                className="text-center font-bold text-lg bg-secondary/50 border-0 focus-visible:ring-1"
              />
              <p className="text-xs text-muted-foreground text-center">currently {currentSets}</p>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Default Reps</label>
              <Input
                type="number"
                min="1"
                max="100"
                placeholder={String(currentReps)}
                value={reps}
                onChange={e => setReps(e.target.value)}
                className="text-center font-bold text-lg bg-secondary/50 border-0 focus-visible:ring-1"
              />
              <p className="text-xs text-muted-foreground text-center">currently {currentReps}</p>
            </div>
          </div>
          <Button
            onClick={handleSave}
            className="w-full font-bold uppercase tracking-widest"
            disabled={updateProfile.isPending || saved}
          >
            {saved ? "Saved!" : updateProfile.isPending ? "Saving…" : "Save Defaults"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RoutineCard({ routine }: { routine: Routine }) {
  const exerciseCount = routine.exercises?.length ?? 0;
  const totalSets = routine.exercises?.reduce((acc, e) => acc + (e.sets ?? 0), 0) ?? 0;

  return (
    <Link href={`/workouts/new?routineId=${routine.id}`}>
      <Card className="border-border/50 hover:border-primary/60 hover:shadow-md transition-all cursor-pointer group bg-card">
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <Dumbbell className="h-4 w-4 text-primary" />
                </div>
                <h3 className="font-black uppercase tracking-tight text-base leading-tight truncate">
                  {routine.name}
                </h3>
              </div>
              <div className="flex flex-wrap gap-3 text-xs font-medium text-muted-foreground pl-10">
                {routine.dayOfWeek && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3" /> {routine.dayOfWeek}
                  </span>
                )}
                <span>{exerciseCount} exercise{exerciseCount !== 1 ? "s" : ""}</span>
                {totalSets > 0 && <span>{totalSets} total sets</span>}
              </div>
              {routine.exercises?.length > 0 && (
                <div className="pl-10 flex flex-wrap gap-1.5">
                  {routine.exercises.slice(0, 4).map((ex, i) => (
                    <span key={i} className="text-[10px] px-2 py-0.5 rounded bg-secondary text-secondary-foreground font-medium">
                      {ex.exerciseName}
                    </span>
                  ))}
                  {routine.exercises.length > 4 && (
                    <span className="text-[10px] px-2 py-0.5 rounded bg-secondary/50 text-muted-foreground font-medium">
                      +{routine.exercises.length - 4} more
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="shrink-0 flex items-center gap-2 self-center">
              <span className="text-xs font-bold uppercase tracking-wider text-primary opacity-0 group-hover:opacity-100 transition-opacity">Start</span>
              <ChevronRight className="h-5 w-5 text-primary" />
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function Workouts() {
  const { data: workouts, isLoading } = useListWorkouts();
  const { data: programs } = useListPrograms();
  const { data: profile } = useGetProfile();
  const weightUnit = getWeightUnit(profile);
  const distanceUnit = getDistanceUnit(profile);
  const deleteWorkout = useDeleteWorkout();
  const queryClient = useQueryClient();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const activeProgram = programs?.find(p => p.isActive);
  const { data: routines } = useListRoutines(
    activeProgram ? { programId: activeProgram.id } as any : ({} as any),
    { query: { enabled: !!activeProgram } } as any
  );

  const handleDelete = (id: number) => {
    if (confirm("Delete this workout log?")) {
      deleteWorkout.mutate({ id }, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/workouts"] })
      });
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight uppercase">Workout Log</h2>
          <p className="text-muted-foreground mt-1">Track your training sessions.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setSettingsOpen(true)} className="h-11 w-11 rounded-full">
            <Settings2 className="h-4 w-4" />
          </Button>
          <div className="flex flex-col items-start gap-2">
            <Link data-testid="link-start-workout" href="/workouts/new" className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-full bg-primary text-primary-foreground font-bold uppercase tracking-wider shadow-lg shadow-primary/20 hover:bg-primary/90 transition-colors text-sm">
              <Plus className="h-4 w-4" /> Start Workout
            </Link>
            <QuickWorkoutPlannerDialog />
          </div>
        </div>
      </div>

      {/* Active program routines */}
      {activeProgram && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-primary" />
              <h3 className="text-xs font-black uppercase tracking-widest text-muted-foreground">
                {activeProgram.name}
              </h3>
              <span className="px-1.5 py-0.5 bg-primary text-primary-foreground text-[9px] font-black uppercase tracking-widest rounded">Active</span>
            </div>
          </div>
          {routines && routines.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {(routines as Routine[]).map(r => (
                <RoutineCard key={r.id} routine={r} />
              ))}
            </div>
          ) : (
            <Card className="border-dashed border-border bg-card">
              <CardContent className="p-6 text-center">
                <p className="text-sm text-muted-foreground">No routines in this program yet.</p>
                <Link href="/programs" className="text-xs font-bold text-primary uppercase tracking-wider hover:underline mt-2 block">
                  Add routines in Programs →
                </Link>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {!activeProgram && programs !== undefined && (
        <Card className="border-dashed border-border bg-card">
          <CardContent className="p-6 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-secondary flex items-center justify-center shrink-0">
              <Zap className="h-5 w-5 text-muted-foreground" />
            </div>
            <div>
              <p className="font-bold text-sm">No active program</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Mark a program as active to see its routines here.{" "}
                <Link href="/programs" className="text-primary font-bold hover:underline">Go to Programs →</Link>
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Custom workout card */}
      <Link href="/workouts/new">
        <Card className="border-2 border-dashed border-primary/30 hover:border-primary/60 hover:shadow-md transition-all cursor-pointer group bg-primary/5">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0 group-hover:bg-primary/25 transition-colors">
              <Play className="h-5 w-5 text-primary fill-primary/30" />
            </div>
            <div className="flex-1">
              <p className="font-black uppercase tracking-tight">Custom Workout</p>
              <p className="text-xs text-muted-foreground mt-0.5">Build your own session from scratch</p>
            </div>
            <ChevronRight className="h-5 w-5 text-primary" />
          </CardContent>
        </Card>
      </Link>

      {/* Past workouts */}
      <div className="space-y-3">
        <h3 className="text-xs font-black uppercase tracking-widest text-muted-foreground">Session History</h3>

        {isLoading ? (
          [1, 2, 3].map(i => (
            <div key={i} className="h-24 bg-card rounded-xl animate-pulse border border-border/50" />
          ))
        ) : workouts?.length === 0 ? (
          <div className="text-center py-16 bg-card rounded-2xl border border-dashed border-border">
            <Dumbbell className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-30" />
            <h3 className="text-lg font-bold">No sessions logged yet</h3>
            <p className="text-muted-foreground mt-1">Start your first workout above.</p>
          </div>
        ) : (
          workouts?.map((workout) => (
            <Card key={workout.id} className="overflow-hidden border-border/50 hover:border-primary/30 transition-all">
              <CardContent className="p-0">
                <div className="p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-card">
                  <div>
                    <Link href={`/workouts/${workout.id}`} className="inline-flex items-center gap-2 text-base font-black uppercase tracking-tight hover:text-primary transition-colors" data-testid={`link-workout-detail-${workout.id}`}>
                      {workout.routineName || (workout.notes?.startsWith("Program: ") ? workout.notes.slice(9) : "Custom Workout")}
                      <ChevronRight className="h-4 w-4 shrink-0"/>
                    </Link>
                    <div className="flex items-center flex-wrap gap-3 mt-1.5 text-xs text-muted-foreground font-medium">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(workout.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
                      </span>
                      {workout.gymProfileName && (
                        <span className="flex items-center gap-1" data-testid={`text-workout-gym-${workout.id}`}>
                          <MapPin className="h-3.5 w-3.5" />
                          {workout.gymProfileName}
                        </span>
                      )}
                      {workout.durationMinutes && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {workout.durationMinutes} min
                        </span>
                      )}
                      {(workout.setupSegments?.length ?? 0) > 1
                        ? workout.setupSegments?.map((segment) => <span key={segment.id} data-testid={`text-workout-setup-${workout.id}-${segment.id}`}>{workoutSetupSummary(segment.setup)}</span>)
                        : workoutSetupSummary(workout.setup) && <span data-testid={`text-workout-setup-${workout.id}`}>{workoutSetupSummary(workout.setup)}</span>}
                      <span className="flex items-center gap-1">
                        <Dumbbell className="h-3.5 w-3.5" />
                        {Math.round(fromMetricWeight(workout.totalVolume, weightUnit))} {weightUnit} vol
                      </span>
                      <span>{workout.sets.length} sets across {new Set(workout.sets.map((s: any) => s.exerciseId)).size} exercises</span>
                      {workout.sets.some((set: any) => set.modality === "cardio") && (
                        <span>
                          Cardio{" "}
                          {Math.round(workout.sets
                            .filter((set: any) => set.modality === "cardio")
                            .reduce((total: number, set: any) => total + (set.durationSeconds ?? 0), 0) / 60)}m
                          {workout.sets
                            .filter((set: any) => set.modality === "cardio")
                            .reduce((total: number, set: any) => total + (set.distanceKm ?? 0), 0) > 0
                            ? ` · ${fromMetricDistance(workout.sets.filter((set: any) => set.modality === "cardio").reduce((total: number, set: any) => total + (set.distanceKm ?? 0), 0), distanceUnit).toFixed(1)} ${distanceUnit}`
                            : ""}
                        </span>
                      )}
                      {workout.sets.some((set: any) => set.modality !== "cardio" && !["strength", "power", "hypertrophy"].includes(set.modality ?? "")) && (
                        <span>
                          Timed/Effort{" "}
                          {Math.round(workout.sets
                            .filter((set: any) => set.modality !== "cardio" && !["strength", "power", "hypertrophy"].includes(set.modality ?? ""))
                            .reduce((total: number, set: any) => total + (set.durationSeconds ?? 0), 0) / 60)}m
                        </span>
                      )}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive/50 hover:text-destructive hover:bg-destructive/10 shrink-0"
                    onClick={() => handleDelete(workout.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <WorkoutSettingsModal open={settingsOpen} onOpenChange={setSettingsOpen} />
    </div>
  );
}
