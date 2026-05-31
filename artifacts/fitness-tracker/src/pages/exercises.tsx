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
  "Chest", "Back", "Legs", "Shoulders", "Arms", "Core", "Full Body", "Cardio"
];

const CATEGORIES = [
  "Barbell", "Dumbbell", "Machine", "Cable", "Bodyweight", "Cardio", "Other"
];

export default function Exercises() {
  const [search, setSearch] = useState("");
  const [muscleGroup, setMuscleGroup] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  
  const { data: exercises, isLoading } = useListExercises({ 
    search: search.length > 1 ? search : undefined,
    muscleGroup: muscleGroup !== "all" ? muscleGroup : undefined
  });
  
  const createExercise = useCreateExercise();
  const deleteExercise = useDeleteExercise();
  const queryClient = useQueryClient();

  const [newEx, setNewEx] = useState({ name: "", muscleGroup: MUSCLE_GROUPS[0], category: CATEGORIES[0] });

  const handleCreate = () => {
    if (!newEx.name) return;
    createExercise.mutate({
      data: newEx
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/exercises"] });
        setIsDialogOpen(false);
        setNewEx({ name: "", muscleGroup: MUSCLE_GROUPS[0], category: CATEGORIES[0] });
      }
    });
  };

  const handleDelete = (id: number) => {
    if (confirm("Delete this custom exercise?")) {
      deleteExercise.mutate({ id }, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/exercises"] })
      });
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight uppercase">Exercise Library</h2>
          <p className="text-muted-foreground mt-1">Discover and manage movements.</p>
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
                <Input value={newEx.name} onChange={e => setNewEx({...newEx, name: e.target.value})} placeholder="e.g. Zercher Squat" />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Muscle Group</label>
                <Select value={newEx.muscleGroup} onValueChange={v => setNewEx({...newEx, muscleGroup: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MUSCLE_GROUPS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Category</label>
                <Select value={newEx.category} onValueChange={v => setNewEx({...newEx, category: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <Button onClick={handleCreate} className="w-full font-bold uppercase tracking-widest" disabled={createExercise.isPending || !newEx.name}>
                {createExercise.isPending ? "Creating..." : "Create"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 bg-card p-4 rounded-2xl border border-border/50 shadow-sm">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search exercises..." 
            className="pl-9 bg-secondary/50 border-0 focus-visible:ring-1"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={muscleGroup} onValueChange={setMuscleGroup}>
          <SelectTrigger className="w-full sm:w-[200px] bg-secondary/50 border-0">
            <SelectValue placeholder="All Muscles" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Muscles</SelectItem>
            {MUSCLE_GROUPS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {isLoading ? (
          [1, 2, 3, 4, 5, 6].map(i => <div key={i} className="h-32 bg-card rounded-xl animate-pulse border border-border/50"></div>)
        ) : exercises?.length === 0 ? (
          <div className="col-span-full text-center py-20 bg-card rounded-2xl border border-dashed border-border">
            <Activity className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-lg font-bold">No exercises found</h3>
            <p className="text-muted-foreground mt-1">Try a different search term or add a custom one.</p>
          </div>
        ) : (
          exercises?.map((exercise) => (
            <Card key={exercise.id} className="border-border/50 hover:border-primary/50 transition-colors bg-card">
              <CardContent className="p-5">
                <div className="flex justify-between items-start gap-2">
                  <div className="space-y-1.5">
                    <h3 className="font-bold text-lg leading-tight">{exercise.name}</h3>
                    <div className="flex flex-wrap gap-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-secondary text-secondary-foreground">
                        {exercise.muscleGroup}
                      </span>
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary">
                        {exercise.category}
                      </span>
                      {exercise.isCustom && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-accent text-accent-foreground border border-border/50">
                          Custom
                        </span>
                      )}
                    </div>
                  </div>
                  {exercise.isCustom && (
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive/70 hover:text-destructive hover:bg-destructive/10 shrink-0" onClick={() => handleDelete(exercise.id)}>
                      <Trash2 className="h-4 w-4" />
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
