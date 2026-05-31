import { useState } from "react";
import { useListExercises, useCreateExercise, useDeleteExercise } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Plus, Trash2, Activity } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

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
  { label: "Plate", value: "plate" },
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

export default function Exercises() {
  const [search, setSearch] = useState("");
  const [muscleGroup, setMuscleGroup] = useState("all");
  const [equipment, setEquipment] = useState("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const [newEx, setNewEx] = useState({
    name: "",
    muscleGroup: "chest",
    category: "compound",
    equipment: "barbell",
  });

  const queryClient = useQueryClient();

  const params: Record<string, string> = {};
  if (search.length > 1) params.search = search;
  if (muscleGroup !== "all") params.muscleGroup = muscleGroup;
  if (equipment !== "all") params.equipment = equipment;

  const { data: exercises, isLoading } = useListExercises(params as any);

  const createExercise = useCreateExercise();
  const deleteExercise = useDeleteExercise();

  const handleCreate = () => {
    if (!newEx.name.trim()) return;
    createExercise.mutate(
      { data: { ...newEx, isCustom: true } as any },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/exercises"] });
          setIsDialogOpen(false);
          setNewEx({ name: "", muscleGroup: "chest", category: "compound", equipment: "barbell" });
        },
      }
    );
  };

  const handleDelete = (id: number) => {
    if (confirm("Delete this custom exercise?")) {
      deleteExercise.mutate(
        { id },
        { onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/exercises"] }) }
      );
    }
  };

  const equipmentColor = (eq: string | null) =>
    eq ? (EQUIPMENT_COLORS[eq.toLowerCase()] ?? "bg-primary/10 text-primary") : "bg-secondary text-secondary-foreground";

  const equipmentLabel = (eq: string | null) => {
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
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="rounded-full px-6 font-bold uppercase tracking-wider">
              <Plus className="mr-2 h-4 w-4" /> Custom Exercise
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="uppercase font-black tracking-tight">Create Custom Exercise</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Name</label>
                <Input
                  value={newEx.name}
                  onChange={e => setNewEx({ ...newEx, name: e.target.value })}
                  placeholder="e.g. Macebell Grave Digger"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Muscle Group</label>
                  <Select value={newEx.muscleGroup} onValueChange={v => setNewEx({ ...newEx, muscleGroup: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MUSCLE_GROUPS.filter(g => g.value !== "all").map(g => (
                        <SelectItem key={g.value} value={g.value}>{g.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Type</label>
                  <Select value={newEx.category} onValueChange={v => setNewEx({ ...newEx, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="compound">Compound</SelectItem>
                      <SelectItem value="isolation">Isolation</SelectItem>
                      <SelectItem value="cardio">Cardio</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Equipment</label>
                <Select value={newEx.equipment} onValueChange={v => setNewEx({ ...newEx, equipment: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EQUIPMENT_OPTIONS.filter(e => e.value !== "all").map(e => (
                      <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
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

      {/* Filters */}
      <div className="flex flex-col gap-3 bg-card p-4 rounded-2xl border border-border/50 shadow-sm">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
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
              {EQUIPMENT_OPTIONS.map(e => (
                <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Grid */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          [1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="h-28 bg-card rounded-xl animate-pulse border border-border/50" />
          ))
        ) : exercises?.length === 0 ? (
          <div className="col-span-full text-center py-20 bg-card rounded-2xl border border-dashed border-border">
            <Activity className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-lg font-bold">No exercises found</h3>
            <p className="text-muted-foreground mt-1">Try a different filter or add a custom one.</p>
          </div>
        ) : (
          exercises?.map(exercise => (
            <Card key={exercise.id} className="border-border/50 hover:border-primary/40 transition-colors bg-card group">
              <CardContent className="p-4">
                <div className="flex justify-between items-start gap-2">
                  <div className="space-y-2 min-w-0">
                    <h3 className="font-bold leading-tight truncate" title={exercise.name}>
                      {exercise.name}
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-secondary text-secondary-foreground">
                        {exercise.muscleGroup}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary">
                        {exercise.category}
                      </span>
                      {exercise.equipment && (
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${equipmentColor(exercise.equipment)}`}>
                          {equipmentLabel(exercise.equipment)}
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
                      onClick={() => handleDelete(exercise.id)}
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
    </div>
  );
}
