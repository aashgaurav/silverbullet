import { useEffect, useMemo, useState } from "react";
import { useListExercises, useListGymProfiles, useCreateExercise, useDeleteExercise, useUpdateExercise, getListExercisesQueryKey, matchesGymEquipment } from "@workspace/api-client-react";
import type { Exercise as ApiExercise, ExerciseInput } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Plus, Trash2, Activity, Play, ExternalLink, Video, X, Check } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";

const MUSCLE_GROUPS = [
  { label: "All Muscles", value: "all" },
  { label: "Chest", value: "chest" },
  { label: "Back", value: "back" },
  { label: "Shoulders", value: "shoulders" },
  { label: "Biceps", value: "biceps" },
  { label: "Triceps", value: "triceps" },
  { label: "Legs", value: "legs" },
  { label: "Core", value: "core" },
  { label: "Full Body", value: "full body" },
  { label: "Forearms", value: "forearms" },
  { label: "Neck", value: "neck" },
  { label: "Cardio", value: "cardio" },
];

const EQUIPMENT_OPTIONS = [
  { label: "All Equipment", value: "all" },
  { label: "Barbell", value: "barbell" },
  { label: "Dumbbell", value: "dumbbell" },
  { label: "Kettlebell", value: "kettlebell" },
  { label: "Macebell", value: "macebell" },
  { label: "Rings", value: "rings" },
  { label: "Bodyweight", value: "bodyweight" },
  { label: "Bodyweight + Weight", value: "bodyweight+weight" },
  { label: "Cable", value: "cable" },
  { label: "Machine", value: "machine" },
  { label: "Bands", value: "bands" },
  { label: "TRX", value: "trx" },
  { label: "Sandbag", value: "sandbag" },
  { label: "Weight Plate", value: "plate" },
  { label: "Landmine", value: "landmine" },
  { label: "Foam Roller", value: "foam roller" },
  { label: "Mini band/Glute loop", value: "mini band/glute loop" },
  { label: "Heavy Bag", value: "heavy bag" },
  { label: "Double-ended Bag", value: "double-ended bag" },
  { label: "Cardio", value: "cardio" },
  { label: "Other", value: "other" },
];

const EQUIPMENT_COLORS: Record<string, string> = {
  barbell: "bg-blue-500/15 text-blue-600 dark:text-blue-400",
  dumbbell: "bg-purple-500/15 text-purple-600 dark:text-purple-400",
  kettlebell: "bg-orange-500/15 text-orange-600 dark:text-orange-400",
  macebell: "bg-red-500/15 text-red-600 dark:text-red-400",
  rings: "bg-green-500/15 text-green-600 dark:text-green-400",
  bodyweight: "bg-teal-500/15 text-teal-600 dark:text-teal-400",
  "bodyweight+weight": "bg-cyan-500/15 text-cyan-600 dark:text-cyan-400",
  cable: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
  machine: "bg-gray-500/15 text-gray-600 dark:text-gray-400",
  bands: "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400",
  trx: "bg-lime-500/15 text-lime-600 dark:text-lime-400",
  sandbag: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  plate: "bg-slate-500/15 text-slate-600 dark:text-slate-400",
};

const MODALITY_OPTIONS = [
  { label: "Strength", value: "strength" },
  { label: "Power", value: "power" },
  { label: "Cardio", value: "cardio" },
  { label: "Hypertrophy", value: "hypertrophy" },
  { label: "Yoga", value: "yoga" },
  { label: "Stretching", value: "stretching" },
  { label: "HIIT", value: "hiit" },
  { label: "Timed Hold", value: "timed" },
];
const CATEGORY_OPTIONS = ["compound", "isolation", "cardio", "mobility", "timed/effort"];
const modalityLabel = (value: string) =>
  MODALITY_OPTIONS.find((item) => item.value === value)?.label
  ?? value;
const categoryLabel = (value: string) =>
  value === "timed" || value === "timed/effort" ? "Timed/Effort" : value;
const equipmentDisplayLabel = (value: string) =>
  ["plate", "weight plate"].includes(value.toLowerCase()) ? "Weight Plate" : value;
const defaultCategoryForModality = (value: string) => {
  if (value === "cardio") return "cardio";
  if (value === "yoga" || value === "stretching") return "mobility";
  if (["hiit", "timed"].includes(value)) return "timed/effort";
  return "compound";
};

function getYouTubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.includes("youtu.be")) return u.pathname.slice(1).split("?")[0];
    if (u.hostname.includes("youtube.com")) {
      if (u.pathname.startsWith("/shorts/")) return u.pathname.split("/shorts/")[1].split("?")[0];
      return u.searchParams.get("v");
    }
  } catch {
    // not a valid URL
  }
  return null;
}

function getEmbedUrl(videoUrl: string): { type: "youtube" | "video" | "unknown"; embedUrl: string } {
  const ytId = getYouTubeId(videoUrl);
  if (ytId) {
    return { type: "youtube", embedUrl: `https://www.youtube.com/embed/${ytId}` };
  }
  if (videoUrl.match(/\.(mp4|webm|ogg)(\?|$)/i)) {
    return { type: "video", embedUrl: videoUrl };
  }
  return { type: "unknown", embedUrl: videoUrl };
}

type Exercise = {
  id: number;
  name: string;
  muscleGroup: string;
  category: string;
  targetMuscleGroup?: string | null;
  primaryExerciseClassification?: string | null;
  difficultyLevel?: string | null;
  modality: ApiExercise["modality"];
  secondaryMuscles: string[];
  equipment?: string | null;
  primaryEquipment?: string | null;
  notes?: string | null;
  videoUrl?: string | null;
  isCustom: boolean;
};

function ExerciseDetailModal({
  exercise,
  onClose,
}: {
  exercise: Exercise;
  onClose: () => void;
}) {
  const [videoInput, setVideoInput] = useState(exercise.videoUrl ?? "");
  const [editingVideo, setEditingVideo] = useState(!exercise.videoUrl);
  const [saved, setSaved] = useState(false);
  const queryClient = useQueryClient();
  const updateExercise = useUpdateExercise();

  const equipmentColor = (eq: string | null | undefined) =>
    eq ? (EQUIPMENT_COLORS[eq.toLowerCase()] ?? "bg-primary/10 text-primary") : "bg-secondary text-secondary-foreground";

  const equipmentLabel = (eq: string | null | undefined) => {
    if (!eq) return null;
    return EQUIPMENT_OPTIONS.find(o => o.value === eq.toLowerCase())?.label ?? equipmentDisplayLabel(eq);
  };

  const handleSaveVideo = () => {
    const url = videoInput.trim();
    updateExercise.mutate(
      { id: exercise.id, data: { videoUrl: url || null } as any },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListExercisesQueryKey() });
          setEditingVideo(false);
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
          exercise.videoUrl = url || null;
        },
      }
    );
  };

  const handleRemoveVideo = () => {
    setVideoInput("");
    updateExercise.mutate(
      { id: exercise.id, data: { videoUrl: null } as any },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListExercisesQueryKey() });
          setEditingVideo(true);
          exercise.videoUrl = null;
        },
      }
    );
  };

  const currentUrl = exercise.videoUrl ?? "";
  const embed = currentUrl ? getEmbedUrl(currentUrl) : null;
  const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(exercise.name + " how to exercise tutorial")}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5">
        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider bg-secondary text-secondary-foreground">
          {exercise.muscleGroup}
        </span>
        {exercise.category !== "unclassified" && (
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider bg-primary/10 text-primary">
            {categoryLabel(exercise.category)}
          </span>
        )}
        {exercise.targetMuscleGroup && (
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider bg-secondary text-secondary-foreground">
            Target: {exercise.targetMuscleGroup}
          </span>
        )}
        {exercise.primaryExerciseClassification && (
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider bg-primary/10 text-primary">
            {exercise.primaryExerciseClassification}
          </span>
        )}
        {exercise.difficultyLevel && (
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider border border-border/50 text-muted-foreground">
            {exercise.difficultyLevel}
          </span>
        )}
        {(exercise.primaryEquipment || exercise.equipment) && (
          <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider ${equipmentColor(exercise.equipment || exercise.primaryEquipment)}`}>
            {exercise.primaryEquipment ? equipmentDisplayLabel(exercise.primaryEquipment) : equipmentLabel(exercise.equipment)}
          </span>
        )}
        {exercise.isCustom && (
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider border border-border/50 text-muted-foreground">
            Custom
          </span>
        )}
      </div>

      {exercise.modality && (
        <p data-testid={`text-exercise-modality-${exercise.id}`} className="text-xs font-bold uppercase tracking-widest text-primary">{modalityLabel(exercise.modality)} · primary: {exercise.muscleGroup}</p>
      )}
      {exercise.secondaryMuscles?.length > 0 && (
        <p className="text-sm text-muted-foreground">Also works {exercise.secondaryMuscles.join(", ")}</p>
      )}
      {exercise.notes && (
        <p className="text-sm text-muted-foreground leading-relaxed">{exercise.notes}</p>
      )}

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Instruction Video</h4>
          {currentUrl && !editingVideo && (
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs px-2"
                onClick={() => { setVideoInput(currentUrl); setEditingVideo(true); }}
              >
                Change
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs px-2 text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={handleRemoveVideo}
              >
                Remove
              </Button>
            </div>
          )}
        </div>

        {currentUrl && !editingVideo ? (
          <div className="rounded-xl overflow-hidden bg-black aspect-video">
            {embed?.type === "youtube" ? (
              <iframe
                src={embed.embedUrl}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                title={`${exercise.name} instruction video`}
              />
            ) : embed?.type === "video" ? (
              <video src={embed.embedUrl} controls className="w-full h-full" />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-white/60">
                <Video className="h-8 w-8" />
                <a
                  href={currentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-sm underline hover:text-white"
                >
                  Open video link <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {!currentUrl && (
              <div className="rounded-xl bg-secondary/50 aspect-video flex flex-col items-center justify-center gap-3 border border-dashed border-border">
                <Play className="h-10 w-10 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground text-center px-4">
                  No video added yet. Paste a YouTube link below or search for one.
                </p>
                <a
                  href={ytSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary hover:underline"
                >
                  <ExternalLink className="h-3 w-3" />
                  Search on YouTube
                </a>
              </div>
            )}
            <div className="flex gap-2">
              <Input
                value={videoInput}
                onChange={e => setVideoInput(e.target.value)}
                placeholder="Paste a YouTube or video URL…"
                className="flex-1 text-sm"
                onKeyDown={e => { if (e.key === "Enter") handleSaveVideo(); }}
              />
              <Button
                size="sm"
                onClick={handleSaveVideo}
                disabled={updateExercise.isPending}
                className="shrink-0 font-bold"
              >
                {saved ? <Check className="h-4 w-4" /> : "Save"}
              </Button>
              {currentUrl && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditingVideo(false)}
                  className="shrink-0"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Supports YouTube links (youtube.com/watch, youtu.be, Shorts) and direct video files.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Exercises() {
  const [search, setSearch] = useState("");
  const [muscleGroup, setMuscleGroup] = useState("all");
  const [equipment, setEquipment] = useState("all");
  const [gymProfileId, setGymProfileId] = useState("all");
  const [modalityFilter, setModalityFilter] = useState("all");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<Exercise | null>(null);
  const [visibleCount, setVisibleCount] = useState(60);

  const [newEx, setNewEx] = useState({
    name: "",
    muscleGroup: "chest",
    category: "compound",
    equipment: "barbell",
    modality: "strength" as ExerciseInput["modality"],
    secondaryMuscles: "",
    notes: "",
  });

  const queryClient = useQueryClient();

  const params: Record<string, string> = {};
  if (search.length > 1) params.search = search;
  if (muscleGroup !== "all") params.muscleGroup = muscleGroup;
  if (equipment !== "all") params.equipment = equipment;
  if (modalityFilter !== "all") params.modality = modalityFilter;

  const { data: exercises, isLoading, isError, refetch } = useListExercises(params as any);
  const { data: gymProfiles } = useListGymProfiles();
  const selectedGymProfile = gymProfiles?.find((gym) => String(gym.id) === gymProfileId);
  const filteredExercises = useMemo(
    () => (exercises ?? []).filter((exercise) => matchesGymEquipment(exercise, selectedGymProfile)),
    [exercises, selectedGymProfile],
  );
  const equipmentFilterOptions = useMemo(() => {
    const options = new Map(
      EQUIPMENT_OPTIONS
        .filter((option) => option.value !== "all")
        .map((option) => [option.value.toLocaleLowerCase(), option]),
    );
    for (const exercise of exercises ?? []) {
      for (const rawValue of [exercise.equipment, exercise.primaryEquipment]) {
        const value = rawValue?.trim();
        if (!value || options.has(value.toLocaleLowerCase())) continue;
        const label = value
          .split(/\s+/)
          .map((part) => part.charAt(0).toLocaleUpperCase() + part.slice(1).toLocaleLowerCase())
          .join(" ");
        options.set(value.toLocaleLowerCase(), { label, value });
      }
    }
    return [
      EQUIPMENT_OPTIONS[0],
      ...[...options.values()].sort((a, b) => a.label.localeCompare(b.label)),
    ];
  }, [exercises]);

  useEffect(() => {
    setVisibleCount(60);
  }, [search, muscleGroup, equipment, modalityFilter, gymProfileId]);

  const createExercise = useCreateExercise();
  const deleteExercise = useDeleteExercise();

  const handleCreate = () => {
    if (!newEx.name.trim()) return;
    createExercise.mutate(
      { data: {
        name: newEx.name.trim(),
        muscleGroup: newEx.muscleGroup,
        category: newEx.category,
        equipment: newEx.equipment,
        modality: newEx.modality,
        secondaryMuscles: newEx.secondaryMuscles.split(",").map((muscle) => muscle.trim()).filter(Boolean),
        ...(newEx.notes.trim() ? { notes: newEx.notes.trim() } : {}),
      } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListExercisesQueryKey() });
          setIsCreateOpen(false);
          setNewEx({ name: "", muscleGroup: "chest", category: "compound", equipment: "barbell", modality: "strength", secondaryMuscles: "", notes: "" });
        },
      }
    );
  };

  const handleDelete = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Delete this custom exercise?")) {
      deleteExercise.mutate(
        { id },
          { onSuccess: () => queryClient.invalidateQueries({ queryKey: getListExercisesQueryKey() }) }
      );
    }
  };

  const equipmentColor = (eq: string | null | undefined) =>
    eq ? (EQUIPMENT_COLORS[eq.toLowerCase()] ?? "bg-primary/10 text-primary") : "bg-secondary text-secondary-foreground";

  const equipmentLabel = (eq: string | null | undefined) => {
    if (!eq) return null;
    return EQUIPMENT_OPTIONS.find(o => o.value === eq.toLowerCase())?.label ?? eq;
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight uppercase">Exercise Library</h2>
          <p className="text-muted-foreground mt-1">
            {isLoading ? "Loading…" : `${exercises?.length ?? 0} exercises`}
          </p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-create-exercise" className="rounded-full px-6 font-bold uppercase tracking-wider">
              <Plus className="mr-2 h-4 w-4" /> Custom Exercise
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="uppercase font-black tracking-tight">Create Custom Exercise</DialogTitle>
              <DialogDescription>Add an exercise not in the library.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Name</label>
                <Input
                  data-testid="input-exercise-name"
                  value={newEx.name}
                  onChange={e => setNewEx({ ...newEx, name: e.target.value })}
                  placeholder="e.g. Macebell Grave Digger"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Muscle Group</label>
                  <Select value={newEx.muscleGroup} onValueChange={v => setNewEx({ ...newEx, muscleGroup: v })}>
                    <SelectTrigger data-testid="select-exercise-primary-muscle"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MUSCLE_GROUPS.filter(g => g.value !== "all").map(g => (
                        <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Modality</label>
                  <Select value={newEx.modality} onValueChange={v => setNewEx({ ...newEx, modality: v as typeof newEx.modality, category: defaultCategoryForModality(v), equipment: v === "cardio" ? "cardio" : newEx.equipment })}>
                    <SelectTrigger data-testid="select-exercise-modality"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MODALITY_OPTIONS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Category</label>
                  <Select value={newEx.category} onValueChange={v => setNewEx({ ...newEx, category: v })}>
                    <SelectTrigger data-testid="select-exercise-category"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CATEGORY_OPTIONS.map((item) => <SelectItem key={item} value={item}>{categoryLabel(item).replace(/\b\w/g, (letter) => letter.toUpperCase())}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Equipment</label>
                <Select value={newEx.equipment} onValueChange={v => setNewEx({ ...newEx, equipment: v })}>
                  <SelectTrigger data-testid="select-exercise-equipment"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EQUIPMENT_OPTIONS.filter(e => e.value !== "all").map(e => (
                      <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Secondary muscles</label>
                <Input data-testid="input-exercise-secondary-muscles" value={newEx.secondaryMuscles} onChange={e => setNewEx({ ...newEx, secondaryMuscles: e.target.value })} placeholder="Comma separated, e.g. shoulders, triceps" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Notes <span className="font-normal normal-case">(optional)</span></label>
                <Textarea data-testid="input-exercise-notes" value={newEx.notes} onChange={e => setNewEx({ ...newEx, notes: e.target.value })} placeholder="Setup cues or training notes" rows={2} />
              </div>
              {createExercise.isError && <p data-testid="status-exercise-create-error" role="alert" className="text-sm text-destructive">Could not save the exercise. Please try again.</p>}
              <Button
                onClick={handleCreate}
                className="w-full font-bold uppercase tracking-widest"
                disabled={createExercise.isPending || !newEx.name.trim()}
              >
                {createExercise.isPending ? "Creating…" : "Create"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex flex-col gap-3 bg-card p-4 rounded-2xl border border-border/50 shadow-sm">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            data-testid="input-exercise-search"
            placeholder="Search exercises…"
            className="pl-9 bg-secondary/50 border-0 focus-visible:ring-1"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-3 flex-wrap">
          <Select value={muscleGroup} onValueChange={setMuscleGroup}>
            <SelectTrigger className="flex-1 min-w-[160px] bg-secondary/50 border-0">
              <SelectValue placeholder="All Muscles" />
            </SelectTrigger>
            <SelectContent>
              {MUSCLE_GROUPS.map(g => (
                <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={equipment} onValueChange={setEquipment}>
            <SelectTrigger className="flex-1 min-w-[160px] bg-secondary/50 border-0">
              <SelectValue placeholder="All Equipment" />
            </SelectTrigger>
            <SelectContent>
              {equipmentFilterOptions.map(e => (
                <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={modalityFilter} onValueChange={setModalityFilter}>
            <SelectTrigger data-testid="select-exercise-modality-filter" className="flex-1 min-w-[160px] bg-secondary/50 border-0">
              <SelectValue placeholder="All modalities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All modalities</SelectItem>
              {MODALITY_OPTIONS.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Select value={gymProfileId} onValueChange={setGymProfileId}>
          <SelectTrigger data-testid="select-exercise-gym-filter" className="bg-secondary/50 border-0">
            <SelectValue placeholder="All equipment" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All equipment · full library</SelectItem>
            {(gymProfiles ?? []).map((gym) => (
              <SelectItem key={gym.id} value={String(gym.id)}>
                {gym.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          [1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="h-28 bg-card rounded-xl animate-pulse border border-border/50" />
          ))
        ) : isError ? (
          <div className="col-span-full rounded-2xl border border-destructive/30 bg-card p-10 text-center">
            <h3 className="font-bold">Exercise library unavailable</h3>
            <p className="mt-1 text-sm text-muted-foreground">Your saved exercises are still safe. Try loading the library again.</p>
            <Button className="mt-4" variant="outline" onClick={() => refetch()}>Retry</Button>
          </div>
        ) : filteredExercises.length === 0 ? (
          <div className="col-span-full text-center py-20 bg-card rounded-2xl border border-dashed border-border">
            <Activity className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-lg font-bold">No exercises found</h3>
            <p className="text-muted-foreground mt-1">
              {selectedGymProfile
                ? `No exercises match the equipment at ${selectedGymProfile.name}. Try another gym or show the full library.`
                : "Try a different filter or save this movement to your library."}
            </p>
            {selectedGymProfile && (
              <Button className="mt-4" variant="outline" onClick={() => setGymProfileId("all")} data-testid="button-clear-exercise-gym-filter">
                Show full library
              </Button>
            )}
            <Button className="mt-4" variant="outline" onClick={() => { setNewEx({ ...newEx, name: search.trim() }); setIsCreateOpen(true); }}>Create “{search.trim() || "custom exercise"}”</Button>
          </div>
        ) : (
          filteredExercises.slice(0, visibleCount).map(exercise => (
            <Card
              key={exercise.id}
              className="border-border/50 hover:border-primary/40 transition-all bg-card group cursor-pointer hover:shadow-md"
              onClick={() => setSelectedExercise(exercise as Exercise)}
            >
              <CardContent className="p-4">
                <div className="flex justify-between items-start gap-2">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold leading-tight truncate" title={exercise.name}>
                        {exercise.name}
                      </h3>
                      {exercise.videoUrl && (
                        <span className="shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-full bg-primary/15 text-primary">
                          <Play className="h-2.5 w-2.5 fill-current" />
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-secondary text-secondary-foreground">
                        {exercise.muscleGroup}
                      </span>
                      <span data-testid={`text-exercise-modality-${exercise.id}`} className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary">
                        {modalityLabel(exercise.modality)}
                      </span>
                      {exercise.category !== exercise.modality && exercise.category !== "unclassified" && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-secondary text-secondary-foreground">
                          {categoryLabel(exercise.category)}
                        </span>
                      )}
                      {exercise.targetMuscleGroup && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-secondary text-secondary-foreground">
                          Target: {exercise.targetMuscleGroup}
                        </span>
                      )}
                      {exercise.primaryExerciseClassification && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary">
                          {exercise.primaryExerciseClassification}
                        </span>
                      )}
                      {exercise.difficultyLevel && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border border-border/50 text-muted-foreground">
                          {exercise.difficultyLevel}
                        </span>
                      )}
                      {(exercise.primaryEquipment || exercise.equipment) && (
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${equipmentColor(exercise.equipment)}`}>
                        {exercise.primaryEquipment
                          ? equipmentDisplayLabel(exercise.primaryEquipment)
                          : exercise.equipment?.toLowerCase() === "cardio"
                            ? "Cardio equipment"
                            : equipmentLabel(exercise.equipment)}
                        </span>
                      )}
                      {exercise.isCustom && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border border-border/50 text-muted-foreground">
                          Custom
                        </span>
                      )}
                    </div>
                  </div>
                  {exercise.isCustom && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive/50 hover:text-destructive hover:bg-destructive/10 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => handleDelete(exercise.id, e)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {!isLoading && !isError && (exercises?.length ?? 0) > visibleCount && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-xs text-muted-foreground">
            Showing {visibleCount} of {exercises?.length ?? 0} exercises
          </p>
          <Button variant="outline" onClick={() => setVisibleCount((count) => count + 60)}>
            Show 60 more
          </Button>
        </div>
      )}

      <Dialog open={!!selectedExercise} onOpenChange={open => !open && setSelectedExercise(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-black tracking-tight text-xl uppercase leading-tight pr-6">
              {selectedExercise?.name}
            </DialogTitle>
            <DialogDescription className="sr-only">Exercise details and instruction video</DialogDescription>
          </DialogHeader>
          {selectedExercise && (
            <ExerciseDetailModal
              exercise={selectedExercise}
              onClose={() => setSelectedExercise(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
