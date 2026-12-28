import { useState } from "react";
import {
  matchesExerciseSearch,
  formatExercisePickerName,
  useListPrograms,
  useCreateProgram,
  useDeleteProgram,
  useUpdateProgram,
  useListRoutines,
  useCreateRoutine,
  useUpdateRoutine,
  useDeleteRoutine,
  useListExercises,
  useGetProfile,
  getListProgramsQueryKey,
  getListRoutinesQueryKey,
  getListExercisesQueryKey,
  goalLabel,
  orderProgramRoutines,
  getLegacyProgramOverviewSummary,
  formatIncompleteRotationWarning,
  getProgramOverviewSummary,
  getIncompleteRotationBlocks,
  getProgramRotationSchedule,
} from "@workspace/api-client-react";
import type { Exercise } from "@workspace/api-client-react";
import { fromMetricDistance, fromMetricWeight, getDistanceUnit, getWeightUnit, toMetricDistance, toMetricWeight } from "@workspace/body-composition";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2, CalendarDays, Dumbbell, Play, Pencil, Search, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { useLocation } from "wouter";
import { ExerciseCreator } from "@/components/exercise-creator";
import ProgramPlannerDialog from "@/components/ProgramPlannerDialog";

type RoutineExerciseDraft = {
  exerciseId: number;
  exerciseName: string;
  sets: number;
  reps: string;
  weight: number | null;
  modality: Exercise["modality"];
  durationSeconds: number | null;
  distanceKm: number | null;
};

const isWeightedModality = (modality: Exercise["modality"]) =>
  modality === "strength" || modality === "power" || modality === "hypertrophy";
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

type RoutineDraft = {
  id: number | null;
  programId: number;
  name: string;
  dayOfWeek: string;
  exercises: RoutineExerciseDraft[];
};

export default function Programs() {
  const { data: programs, isLoading } = useListPrograms();
  const createProgram = useCreateProgram();
  const deleteProgram = useDeleteProgram();
  const updateProgram = useUpdateProgram();
  const createRoutine = useCreateRoutine();
  const updateRoutine = useUpdateRoutine();
  const deleteRoutine = useDeleteRoutine();
  const { data: routines, isLoading: routinesLoading, isError: routinesError } = useListRoutines({});
  const { data: exercises } = useListExercises({});
  const { data: profile } = useGetProfile();
  const weightUnit = getWeightUnit(profile);
  const distanceUnit = getDistanceUnit(profile);
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newProgram, setNewProgram] = useState({ name: "", description: "", daysPerWeek: "3" });
  const [editingProgram, setEditingProgram] = useState<{ id: number; name: string; description: string; daysPerWeek: string } | null>(null);
  const [routineForm, setRoutineForm] = useState<RoutineDraft | null>(null);
  const [exerciseSearch, setExerciseSearch] = useState("");
  const [routineError, setRoutineError] = useState("");
  const [startError, setStartError] = useState("");
  const [baselineProgram, setBaselineProgram] = useState<{ id: number; name: string } | null>(null);
  const [createExerciseOpen, setCreateExerciseOpen] = useState(false);

  const handleCreate = () => {
    if (!newProgram.name) return;
    createProgram.mutate({
      data: {
        name: newProgram.name,
        description: newProgram.description,
        daysPerWeek: parseInt(newProgram.daysPerWeek) || 3,
        isActive: false
      }
    }, {
      onSuccess: (program) => {
        queryClient.invalidateQueries({ queryKey: getListProgramsQueryKey() });
        setIsDialogOpen(false);
        setNewProgram({ name: "", description: "", daysPerWeek: "3" });
        setBaselineProgram({ id: program.id, name: program.name });
      }
    });
  };

  const handleDelete = (id: number) => {
    if (confirm("Delete this program?")) {
      deleteProgram.mutate({ id }, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: getListProgramsQueryKey() })
      });
    }
  };

  const handleUpdate = () => {
    if (!editingProgram?.name.trim()) return;
    updateProgram.mutate({
      id: editingProgram.id,
      data: {
        name: editingProgram.name.trim(),
        description: editingProgram.description,
        daysPerWeek: Math.max(1, Math.min(7, parseInt(editingProgram.daysPerWeek) || 3)),
      },
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListProgramsQueryKey() });
        setEditingProgram(null);
      },
    });
  };

  const handleStart = (programId: number) => {
    setStartError("");
    updateProgram.mutate({ id: programId, data: { isActive: true } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListProgramsQueryKey() });
        const program = programs?.find(item => item.id === programId);
        const programRoutines = orderProgramRoutines(
          (routines ?? []).filter(routine => routine.programId === programId),
          program ?? { daysPerWeek: 0, routineCount: 0 },
        );
        const firstRoutine = programRoutines[0];
        setLocation(firstRoutine
          ? `/workouts/new?routineId=${firstRoutine.id}`
          : `/workouts/new?programName=${encodeURIComponent(program?.name ?? "Training Program")}`);
      },
      onError: () => setStartError("Could not start this program. Please try again."),
    });
  };

  const openRoutineEditor = (programId: number, routine?: NonNullable<typeof routines>[number]) => {
    setRoutineError("");
    setExerciseSearch("");
    setRoutineForm({
      id: routine?.id ?? null,
      programId,
      name: routine?.name ?? "",
      dayOfWeek: routine?.dayOfWeek ?? "",
      exercises: (routine?.exercises ?? []).map((exercise) => ({
        exerciseId: exercise.exerciseId,
        exerciseName: exercise.exerciseName,
        sets: exercise.sets ?? profile?.defaultSets ?? 3,
        reps: exercise.reps ?? String(profile?.defaultReps ?? 10),
        weight: exercise.weight == null ? null : fromMetricWeight(exercise.weight, weightUnit),
        modality: exercises?.find((item) => item.id === exercise.exerciseId)?.modality ?? "strength",
        durationSeconds: exercise.durationSeconds ?? null,
        distanceKm: exercise.distanceKm == null ? null : fromMetricDistance(exercise.distanceKm, distanceUnit),
      })),
    });
  };

  const addRoutineExercise = (exercise: NonNullable<typeof exercises>[number]) => {
    setRoutineForm((current) => {
      if (!current || current.exercises.some((item) => item.exerciseId === exercise.id)) return current;
      return {
        ...current,
        exercises: [...current.exercises, {
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          sets: profile?.defaultSets ?? 3,
          reps: String(profile?.defaultReps ?? 10),
          weight: null,
          modality: exercise.modality ?? "strength",
          durationSeconds: null,
          distanceKm: null,
        }],
      };
    });
    setExerciseSearch("");
  };

  const updateRoutineExercise = (index: number, patch: Partial<RoutineExerciseDraft>) => {
    setRoutineForm((current) => current ? ({
      ...current,
      exercises: current.exercises.map((exercise, i) => i === index ? { ...exercise, ...patch } : exercise),
    }) : current);
  };

  const handleSaveRoutine = () => {
    if (!routineForm?.name.trim()) return;
    const data = {
      name: routineForm.name.trim(),
      ...(routineForm.dayOfWeek.trim() ? { dayOfWeek: routineForm.dayOfWeek.trim() } : {}),
      exercises: routineForm.exercises.map((exercise, order) => ({
        exerciseId: exercise.exerciseId,
        sets: isWeightedModality(exercise.modality) ? Math.max(1, Math.min(20, exercise.sets || 3)) : 1,
        ...(isWeightedModality(exercise.modality) ? {
          reps: exercise.reps || String(profile?.defaultReps ?? 10),
          ...(exercise.weight === null ? {} : { weight: toMetricWeight(exercise.weight, weightUnit) }),
        } : {
          ...(exercise.durationSeconds === null ? {} : { durationSeconds: exercise.durationSeconds }),
          ...(exercise.modality === "cardio" && exercise.distanceKm !== null ? { distanceKm: toMetricDistance(exercise.distanceKm, distanceUnit) } : {}),
        }),
        order,
      })),
    };

    const onSuccess = () => {
      queryClient.invalidateQueries({ queryKey: getListRoutinesQueryKey() });
      queryClient.invalidateQueries({ queryKey: getListProgramsQueryKey() });
      setRoutineForm(null);
    };

    if (routineForm.id !== null) {
      updateRoutine.mutate({ id: routineForm.id, data }, {
        onSuccess,
        onError: () => setRoutineError("Could not save this routine. Please try again."),
      });
    } else {
      createRoutine.mutate({ data: { ...data, programId: routineForm.programId } }, {
        onSuccess,
        onError: () => setRoutineError("Could not save this routine. Please try again."),
      });
    }
  };

  const handleDeleteRoutine = (routineId: number) => {
    if (!confirm("Delete this routine?")) return;
    deleteRoutine.mutate({ id: routineId }, {
      onSuccess: () => {
         queryClient.invalidateQueries({ queryKey: getListRoutinesQueryKey() });
         queryClient.invalidateQueries({ queryKey: getListProgramsQueryKey() });
      },
    });
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight uppercase">Programs</h2>
          <p className="text-muted-foreground mt-1">Manage your training blocks.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <ProgramPlannerDialog />
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="rounded-full px-6 font-bold uppercase tracking-wider">
              <Plus className="mr-2 h-4 w-4" /> New Program
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="uppercase font-black tracking-tight">Create Program</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Name</label>
                <Input value={newProgram.name} onChange={e => setNewProgram({...newProgram, name: e.target.value})} placeholder="e.g. Hypertrophy Block 1" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Description</label>
                <Textarea value={newProgram.description} onChange={e => setNewProgram({...newProgram, description: e.target.value})} placeholder="Focus on progressive overload..." />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Days per week</label>
                <Input type="number" min="1" max="7" value={newProgram.daysPerWeek} onChange={e => setNewProgram({...newProgram, daysPerWeek: e.target.value})} />
              </div>
              <Button onClick={handleCreate} className="w-full font-bold uppercase tracking-widest" disabled={createProgram.isPending || !newProgram.name}>
                {createProgram.isPending ? "Saving..." : "Create"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      {startError && <p role="alert" className="text-sm font-semibold text-destructive">{startError}</p>}
      {routinesError && <p role="alert" className="text-sm text-destructive">Program routines could not be loaded. Check your connection and try again.</p>}

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          [1, 2, 3].map(i => <div key={i} className="h-64 bg-card rounded-xl animate-pulse"></div>)
        ) : programs?.length === 0 ? (
          <div className="col-span-full text-center py-20 bg-card rounded-2xl border border-dashed border-border">
            <CalendarDays className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-lg font-bold">No programs created</h3>
            <p className="text-muted-foreground mt-1 mb-6">Build a structured training plan.</p>
            <Button onClick={() => setIsDialogOpen(true)} variant="outline" className="font-bold uppercase tracking-wider">
              Create your first program
            </Button>
          </div>
        ) : (
          programs?.map((program) => (
            <Card key={program.id} className={`overflow-hidden border-border/50 hover:border-primary/50 transition-colors flex flex-col ${program.isActive ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : ''}`}>
              <CardHeader className="bg-secondary/30 pb-4">
                <div className="flex justify-between items-start gap-4">
                  <div>
                    {program.isActive && <span className="inline-block px-2 py-1 bg-primary text-primary-foreground text-[10px] font-black uppercase tracking-widest rounded mb-2">Active</span>}
                    <CardTitle className="text-xl font-black uppercase tracking-tight line-clamp-1">{program.name}</CardTitle>
                    <CardDescription className="line-clamp-2 mt-1 min-h-[40px]">{program.description || "No description provided."}</CardDescription>
                  </div>
                  <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-destructive/70 hover:text-destructive hover:bg-destructive/10" onClick={() => handleDelete(program.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-6 flex-1 flex flex-col justify-between">
                <div className="flex items-center gap-6 mb-6">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Days</p>
                    <p className="font-black flex items-center gap-2"><CalendarDays className="h-4 w-4 text-primary" /> {program.daysPerWeek}/wk</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Routines</p>
                    <p className="font-black flex items-center gap-2"><Dumbbell className="h-4 w-4 text-primary" /> {program.routineCount}</p>
                  </div>
                </div>
                {(program.exerciseVariety || program.goal || program.mesocycleWeeks || program.equipmentContext) && (
                  <div data-testid={`program-plan-summary-${program.id}`} className="mb-5 rounded-lg border border-primary/15 bg-primary/5 px-3 py-2 text-xs">
                    <p className="font-bold uppercase tracking-wider text-primary">Plan details</p>
                    <p className="mt-1 text-muted-foreground">
                      {(program.exerciseVariety
                        ? getProgramOverviewSummary(program)
                        : getLegacyProgramOverviewSummary(program)).join(" · ")}
                    </p>
                    {program.exerciseVariety === "high" && (
                      <ul className="mt-2 space-y-1 font-semibold text-foreground" aria-label="Exercise rotation schedule">
                        {getProgramRotationSchedule((routines ?? []).filter((routine) => routine.programId === program.id)).map((phase) => (
                          <li key={phase}>{phase}</li>
                        ))}
                      </ul>
                    )}
                    {program.exerciseVariety === "high" && !routinesLoading && !routinesError && getIncompleteRotationBlocks(
                      (routines ?? []).filter((routine) => routine.programId === program.id),
                      program,
                    ).map((block) => (
                      <p
                        key={block.startWeek}
                        data-testid={`program-rotation-warning-${program.id}-${block.startWeek}`}
                        role="status"
                        className="mt-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 font-medium text-foreground"
                      >
                        {formatIncompleteRotationWarning(block)}
                      </p>
                    ))}
                  </div>
                )}
                <div className="mb-5 space-y-2">
                  {orderProgramRoutines(
                    (routines ?? []).filter(routine => routine.programId === program.id),
                    program,
                  ).map(routine => (
                    <div key={routine.id} className="flex items-center gap-2 rounded-lg border border-border/50 bg-secondary/20 p-2">
                      <Dumbbell className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{routine.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {[routine.dayOfWeek, `${routine.exercises.length} exercises`].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                       <Button data-testid={`button-start-routine-${routine.id}`} variant="ghost" size="icon" aria-label={`Start ${routine.name}`} title={`Start ${routine.name}`} onClick={() => setLocation(`/workouts/new?routineId=${routine.id}`)}>
                        <Play className="h-4 w-4 text-primary" />
                      </Button>
                       <Button data-testid={`button-edit-routine-${routine.id}`} variant="ghost" size="icon" aria-label={`Edit ${routine.name}`} title={`Edit ${routine.name}`} onClick={() => openRoutineEditor(program.id, routine)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                       <Button data-testid={`button-delete-routine-${routine.id}`} variant="ghost" size="icon" aria-label={`Delete ${routine.name}`} title={`Delete ${routine.name}`} onClick={() => handleDeleteRoutine(routine.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                  {!(routines ?? []).some(routine => routine.programId === program.id) && (
                    <p className="text-xs text-muted-foreground">No routines yet. Start opens a custom workout until you add structured workout days.</p>
                  )}
                   <Button data-testid={`button-add-routine-${program.id}`} variant="ghost" size="sm" className="w-full justify-start text-xs font-bold uppercase tracking-wider text-primary" onClick={() => openRoutineEditor(program.id)}>
                    <Plus className="mr-2 h-3.5 w-3.5" /> Add Routine
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Button className="flex-1 font-bold uppercase tracking-wider" variant="default" disabled={updateProgram.isPending || routinesLoading || routinesError} onClick={() => handleStart(program.id)}>
                    <Play className="mr-2 h-4 w-4" /> {updateProgram.isPending ? "Starting..." : "Start"}
                  </Button>
                  <Button variant="outline" className="font-bold uppercase tracking-wider" onClick={() => setEditingProgram({
                    id: program.id,
                    name: program.name,
                    description: program.description ?? "",
                    daysPerWeek: String(program.daysPerWeek),
                  })}>
                    Edit
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      <Dialog open={routineForm !== null} onOpenChange={(open) => { if (!open) setRoutineForm(null); }}>
        <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="uppercase font-black tracking-tight">
              {routineForm?.id === null ? "Add Routine" : "Edit Routine"}
            </DialogTitle>
            <DialogDescription>
              Set up a reusable workout day. New exercises use your profile defaults.
            </DialogDescription>
          </DialogHeader>
          {routineForm && (
            <div className="space-y-5 pt-2">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Routine name</label>
                   <Input data-testid="input-routine-name" value={routineForm.name} onChange={e => setRoutineForm({ ...routineForm, name: e.target.value })} placeholder="Push, Pull, or Legs" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Training day</label>
                   <Input data-testid="input-routine-day" value={routineForm.dayOfWeek} onChange={e => setRoutineForm({ ...routineForm, dayOfWeek: e.target.value })} placeholder="Monday" />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Add exercises</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input data-testid="input-routine-exercise-search" value={exerciseSearch} onChange={e => setExerciseSearch(e.target.value)} placeholder="Search the exercise library..." className="pl-9" />
                </div>
                {exerciseSearch.trim() && (
                  <div className="max-h-44 overflow-y-auto rounded-lg border border-border/50">
                    {(exercises ?? []).filter(exercise =>
                      matchesExerciseSearch(exercise, exerciseSearch)
                      && !routineForm.exercises.some(item => item.exerciseId === exercise.id)
                    ).slice(0, 8).map(exercise => (
                      <button data-testid={`button-add-routine-exercise-${exercise.id}`} key={exercise.id} type="button" aria-label={`Add ${exercise.name}`} className="flex w-full flex-col items-start gap-1 border-b border-border/40 px-3 py-2 text-left text-sm last:border-0 hover:bg-secondary/60 sm:flex-row sm:items-center sm:justify-between" onClick={() => addRoutineExercise(exercise)}>
                        <span className="min-w-0 break-words font-semibold sm:truncate" title={exercise.name}>{formatExercisePickerName(exercise.name)}</span>
                        <span className="max-w-full text-xs uppercase text-muted-foreground">{modalityLabel(exercise.modality)} · {exercise.muscleGroup}</span>
                      </button>
                    ))}
                    {!((exercises ?? []).some(exercise => matchesExerciseSearch(exercise, exerciseSearch) && !routineForm.exercises.some(item => item.exerciseId === exercise.id))) && (
                      <div className="p-3 text-sm text-muted-foreground">
                        Nothing in the library matches. <button data-testid="button-create-from-routine-search" className="font-bold text-primary underline underline-offset-2" type="button" onClick={() => setCreateExerciseOpen(true)}>Create “{exerciseSearch.trim()}”</button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {routineForm.exercises.map((exercise, index) => (
                   <div data-testid={`row-routine-exercise-${exercise.exerciseId}`} key={exercise.exerciseId} className="flex flex-wrap items-center gap-2 rounded-lg bg-secondary/40 p-2">
                    <span className="min-w-[140px] flex-1 truncate text-sm font-semibold">{exercise.exerciseName}<span className="ml-1.5 text-[9px] uppercase text-muted-foreground">{modalityLabel(exercise.modality)}</span></span>
                    {isWeightedModality(exercise.modality) ? <>
                      <Input data-testid={`input-routine-sets-${exercise.exerciseId}`} type="number" min="1" max="20" aria-label={`${exercise.exerciseName} sets`} value={exercise.sets} onChange={e => updateRoutineExercise(index, { sets: parseInt(e.target.value, 10) || 1 })} placeholder="sets" className="h-9 w-[60px] px-1 text-center" />
                      <Input data-testid={`input-routine-reps-${exercise.exerciseId}`} type="number" min="1" max="100" aria-label={`${exercise.exerciseName} reps`} value={exercise.reps} onChange={e => updateRoutineExercise(index, { reps: e.target.value })} placeholder="reps" className="h-9 w-[66px] px-1 text-center" />
                      <Input data-testid={`input-routine-weight-${exercise.exerciseId}`} type="number" min="0" step="0.5" aria-label={`${exercise.exerciseName} weight ${weightUnit}`} value={exercise.weight ?? ""} onChange={e => updateRoutineExercise(index, { weight: e.target.value ? Number(e.target.value) : null })} placeholder={weightUnit} className="h-9 w-[66px] px-1 text-center" />
                    </> : <>
                      <Input data-testid={`input-routine-duration-${exercise.exerciseId}`} type="number" min="1" aria-label={`${exercise.exerciseName} duration minutes`} value={exercise.durationSeconds === null ? "" : Math.round(exercise.durationSeconds / 60)} placeholder="minutes" onChange={e => updateRoutineExercise(index, { durationSeconds: e.target.value ? Number(e.target.value) * 60 : null })} className="h-9 w-[84px] px-1 text-center" />
                      {exercise.modality === "cardio" && <Input data-testid={`input-routine-distance-${exercise.exerciseId}`} type="number" min="0" step="0.1" aria-label={`${exercise.exerciseName} distance ${distanceUnit}`} value={exercise.distanceKm ?? ""} placeholder={distanceUnit} onChange={e => updateRoutineExercise(index, { distanceKm: e.target.value ? Number(e.target.value) : null })} className="h-9 w-[70px] px-1 text-center" />}
                    </>}
                    <Button data-testid={`button-remove-routine-exercise-${exercise.exerciseId}`} variant="ghost" size="icon" aria-label={`Remove ${exercise.exerciseName}`} onClick={() => setRoutineForm({ ...routineForm, exercises: routineForm.exercises.filter((_, i) => i !== index) })}>
                      <X className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                ))}
                {routineForm.exercises.length === 0 && (
                  <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">Search above to add exercises to this workout day.</p>
                )}
              </div>

              {routineError && <p role="alert" className="text-sm text-destructive">{routineError}</p>}
              <Button data-testid="button-save-routine" onClick={handleSaveRoutine} className="w-full font-bold uppercase tracking-widest" disabled={!routineForm.name.trim() || createRoutine.isPending || updateRoutine.isPending}>
                {createRoutine.isPending || updateRoutine.isPending ? "Saving..." : "Save Routine"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <ExerciseCreator
        open={createExerciseOpen}
        onOpenChange={setCreateExerciseOpen}
        initialName={exerciseSearch.trim()}
        onCreated={(exercise: Exercise) => {
          addRoutineExercise(exercise);
          queryClient.invalidateQueries({ queryKey: getListExercisesQueryKey() });
        }}
      />

      <Dialog open={baselineProgram !== null} onOpenChange={(open) => { if (!open) setBaselineProgram(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-black uppercase tracking-tight">Record a baseline?</DialogTitle>
            <DialogDescription>
              Log your measurements now to compare your progress during {baselineProgram?.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setBaselineProgram(null)}>
              Not now
            </Button>
            <Button
              onClick={() => {
                if (!baselineProgram) return;
                const programId = baselineProgram.id;
                setBaselineProgram(null);
                setLocation(`/body?programId=${programId}&baseline=1`);
              }}
            >
              Record measurements
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={editingProgram !== null} onOpenChange={(open) => { if (!open) setEditingProgram(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="uppercase font-black tracking-tight">Edit Program</DialogTitle>
          </DialogHeader>
          {editingProgram && (
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Name</label>
                <Input value={editingProgram.name} onChange={e => setEditingProgram({ ...editingProgram, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Description</label>
                <Textarea value={editingProgram.description} onChange={e => setEditingProgram({ ...editingProgram, description: e.target.value })} />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Days per week</label>
                <Input type="number" min="1" max="7" value={editingProgram.daysPerWeek} onChange={e => setEditingProgram({ ...editingProgram, daysPerWeek: e.target.value })} />
              </div>
              <Button onClick={handleUpdate} className="w-full font-bold uppercase tracking-widest" disabled={updateProgram.isPending || !editingProgram.name.trim()}>
                {updateProgram.isPending ? "Saving..." : "Save Program"}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
