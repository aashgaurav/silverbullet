import { useState, useEffect, useRef } from "react";
import { useCreateWorkout, useListExercises, useGetProfile, useGetRoutine } from "@workspace/api-client-react";
import { useLocation, useSearch } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dumbbell, Plus, Save, Trash2, X, Check, ChevronLeft, Clock, Search, Timer } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

type SetRow = {
  weight: number | "";
  reps: number | "";
  completed: boolean;
};

type ExerciseGroup = {
  exerciseId: number;
  exerciseName: string;
  sets: SetRow[];
};

function SetTable({
  group,
  groupIndex,
  onUpdate,
  onRemoveGroup,
}: {
  group: ExerciseGroup;
  groupIndex: number;
  onUpdate: (gi: number, sets: SetRow[]) => void;
  onRemoveGroup: (gi: number) => void;
}) {
  const updateSet = (si: number, field: keyof SetRow, value: SetRow[typeof field]) => {
    const next = group.sets.map((s, i) => i === si ? { ...s, [field]: value } : s);
    onUpdate(groupIndex, next);
  };

  const addSet = () => {
    const last = group.sets[group.sets.length - 1];
    onUpdate(groupIndex, [
      ...group.sets,
      { weight: last?.weight ?? "", reps: last?.reps ?? "", completed: false },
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
        <div className="grid grid-cols-[32px_1fr_1fr_48px_32px] gap-2 px-4 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground border-b border-border/30">
          <span className="text-center">#</span>
          <span className="text-center">kg</span>
          <span className="text-center">reps</span>
          <span className="text-center">done</span>
          <span />
        </div>

        <div className="divide-y divide-border/30">
          {group.sets.map((set, si) => (
            <div
              key={si}
              className={`grid grid-cols-[32px_1fr_1fr_48px_32px] gap-2 items-center px-4 py-2.5 transition-colors ${set.completed ? "bg-primary/5" : ""}`}
            >
              <span className={`text-center text-xs font-black ${set.completed ? "text-primary" : "text-muted-foreground"}`}>
                {si + 1}
              </span>
              <Input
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
                type="number"
                min="0"
                value={set.reps === "" ? "" : set.reps}
                onChange={e => updateSet(si, "reps", e.target.value === "" ? "" : parseInt(e.target.value))}
                placeholder="0"
                disabled={set.completed}
                className="h-8 text-center font-bold text-sm bg-secondary/50 border-0 focus-visible:ring-1 disabled:opacity-50"
              />
              <Button
                variant={set.completed ? "default" : "outline"}
                size="sm"
                className={`h-8 w-full p-0 font-bold ${set.completed ? "bg-primary text-primary-foreground" : ""}`}
                onClick={() => updateSet(si, "completed", !set.completed)}
              >
                {set.completed ? <Check className="h-3.5 w-3.5" /> : <span className="text-[10px] font-black">GO</span>}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-destructive/40 hover:text-destructive hover:bg-destructive/10"
                onClick={() => removeSet(si)}
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
          ))}
        </div>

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
}: {
  exercises: { id: number; name: string; muscleGroup: string; equipment?: string | null }[];
  onAdd: (ex: { id: number; name: string }) => void;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = exercises.filter(e =>
    e.name.toLowerCase().includes(search.toLowerCase())
  ).slice(0, 12);

  const handleAdd = (ex: { id: number; name: string }) => {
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
              ref={inputRef}
              value={search}
              onChange={e => { setSearch(e.target.value); setOpen(true); }}
              onFocus={() => setOpen(true)}
              placeholder="Search 511 exercises…"
              className="pl-8 bg-secondary/50 border-0 focus-visible:ring-1 text-sm"
            />
          </div>
          {open && search.length > 0 && filtered.length > 0 && (
            <div className="mt-2 border border-border/50 rounded-xl overflow-hidden shadow-lg bg-popover">
              {filtered.map(ex => (
                <button
                  key={ex.id}
                  className="w-full text-left px-4 py-2.5 flex items-center justify-between hover:bg-primary/5 transition-colors text-sm group border-b border-border/30 last:border-0"
                  onMouseDown={e => { e.preventDefault(); handleAdd(ex); }}
                >
                  <span className="font-bold truncate">{ex.name}</span>
                  <span className="text-[10px] text-muted-foreground font-medium ml-2 shrink-0 group-hover:text-primary">
                    {ex.muscleGroup} {ex.equipment ? `· ${ex.equipment}` : ""}
                  </span>
                </button>
              ))}
            </div>
          )}
          {open && search.length > 0 && filtered.length === 0 && (
            <div className="mt-2 text-center py-4 text-sm text-muted-foreground">No exercises found.</div>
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

  const queryClient = useQueryClient();
  const createWorkout = useCreateWorkout();

  const { data: exercises } = useListExercises();
  const { data: profile } = useGetProfile();
  const { data: routine } = useGetRoutine(
    { id: routineId! },
    { query: { enabled: !!routineId } } as any
  );

  const defaultSets = profile?.defaultSets ?? 3;
  const defaultReps = profile?.defaultReps ?? 10;

  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [duration, setDuration] = useState("");
  const [groups, setGroups] = useState<ExerciseGroup[]>([]);
  const [initialized, setInitialized] = useState(false);
  const [startTime] = useState(Date.now());
  const [elapsedSec, setElapsedSec] = useState(0);

  // Timer tick
  useEffect(() => {
    const interval = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [startTime]);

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
      const numSets = re.sets ?? defaultSets;
      const numReps = re.reps ? parseInt(re.reps) || defaultReps : defaultReps;
      const weight = re.weight ?? "";
      return {
        exerciseId: re.exerciseId,
        exerciseName: re.exerciseName || exercises.find(e => e.id === re.exerciseId)?.name || "Unknown",
        sets: Array.from({ length: numSets }, () => ({
          weight,
          reps: numReps,
          completed: false,
        })),
      };
    });
    setGroups(loadedGroups);
    setInitialized(true);
  }, [routine, exercises, routineId, initialized, defaultSets, defaultReps]);

  const addExercise = (ex: { id: number; name: string }) => {
    if (groups.some(g => g.exerciseId === ex.id)) {
      // Exercise already added — scroll to it or just add another set block anyway
    }
    setGroups(prev => [
      ...prev,
      {
        exerciseId: ex.id,
        exerciseName: ex.name,
        sets: Array.from({ length: defaultSets }, () => ({
          weight: "",
          reps: defaultReps,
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
    const flatSets: any[] = [];
    for (const g of groups) {
      const exerciseSets = g.sets.filter(s => s.completed);
      exerciseSets.forEach((s, i) => {
        flatSets.push({
          exerciseId: g.exerciseId,
          exerciseName: g.exerciseName,
          setNumber: i + 1,
          reps: Number(s.reps) || 0,
          weight: s.weight === "" ? null : Number(s.weight),
          completed: true,
        });
      });
    }

    createWorkout.mutate(
      {
        data: {
          routineId: routineId ?? undefined,
          date,
          durationMinutes: parseInt(duration) || Math.round(elapsedSec / 60) || undefined,
          sets: flatSets,
        } as any,
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/workouts"] });
          queryClient.invalidateQueries({ queryKey: ["/api/dashboard/summary"] });
          queryClient.invalidateQueries({ queryKey: ["/api/dashboard/recent-activity"] });
          setLocation("/workouts");
        },
      }
    );
  };

  const workoutName = routine ? routine.name : "Custom Workout";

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
            <h2 className="text-2xl font-black tracking-tight uppercase">{workoutName}</h2>
            <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground font-medium">
              <Timer className="h-3.5 w-3.5" />
              <span>{formatElapsed(elapsedSec)}</span>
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
          <div className="grid grid-cols-2 gap-4">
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
        <div className="text-center py-14 bg-card rounded-2xl border border-dashed border-border">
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
              onUpdate={updateGroupSets}
              onRemoveGroup={removeGroup}
            />
          ))}
        </div>
      )}

      {/* Exercise picker */}
      <ExercisePicker
        exercises={exercises ?? []}
        onAdd={addExercise}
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
    </div>
  );
}
