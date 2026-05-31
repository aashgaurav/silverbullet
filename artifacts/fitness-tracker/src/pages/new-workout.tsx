import { useState } from "react";
import { useCreateWorkout, useListExercises } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dumbbell, Plus, Save } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { WorkoutSetInput } from "@workspace/api-client-react/src/generated/api.schemas";

export default function NewWorkout() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const createWorkout = useCreateWorkout();
  const { data: exercises } = useListExercises();

  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [duration, setDuration] = useState("");
  const [sets, setSets] = useState<WorkoutSetInput[]>([]);
  const [selectedExercise, setSelectedExercise] = useState<string>("");

  const addSet = () => {
    if (!selectedExercise) return;
    setSets([
      ...sets,
      {
        exerciseId: parseInt(selectedExercise),
        setNumber: sets.filter(s => s.exerciseId === parseInt(selectedExercise)).length + 1,
        reps: 0,
        weight: 0,
        completed: false,
      }
    ]);
  };

  const updateSet = (index: number, field: keyof WorkoutSetInput, value: any) => {
    const newSets = [...sets];
    newSets[index] = { ...newSets[index], [field]: value };
    setSets(newSets);
  };

  const handleSave = () => {
    createWorkout.mutate({
      data: {
        date: new Date(date).toISOString(),
        durationMinutes: parseInt(duration) || undefined,
        sets: sets.filter(s => s.completed),
      }
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/workouts"] });
        setLocation("/workouts");
      }
    });
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-2xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight uppercase">New Session</h2>
          <p className="text-muted-foreground mt-1">Crush your goals today.</p>
        </div>
        <Button onClick={handleSave} className="rounded-full px-8 uppercase font-bold tracking-widest" disabled={createWorkout.isPending}>
          {createWorkout.isPending ? "Saving..." : <><Save className="mr-2 h-4 w-4" /> Finish Workout</>}
        </Button>
      </div>

      <Card className="border-border/50 shadow-sm bg-card">
        <CardContent className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Date</label>
              <Input type="date" value={date} onChange={e => setDate(e.target.value)} className="bg-secondary/50 border-0 focus-visible:ring-1" />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Duration (min)</label>
              <Input type="number" placeholder="45" value={duration} onChange={e => setDuration(e.target.value)} className="bg-secondary/50 border-0 focus-visible:ring-1" />
            </div>
          </div>

          <div className="pt-4 border-t border-border/50">
            <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block mb-2">Add Exercise</label>
            <div className="flex gap-2">
              <Select value={selectedExercise} onValueChange={setSelectedExercise}>
                <SelectTrigger className="bg-secondary/50 border-0 flex-1">
                  <SelectValue placeholder="Select exercise..." />
                </SelectTrigger>
                <SelectContent>
                  {exercises?.map(ex => (
                    <SelectItem key={ex.id} value={ex.id.toString()}>{ex.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button onClick={addSet} variant="secondary" className="px-6">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {sets.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <Dumbbell className="h-8 w-8 mx-auto mb-3 opacity-20" />
            <p className="font-medium">No exercises added yet.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {sets.map((set, i) => {
              const ex = exercises?.find(e => e.id === set.exerciseId);
              return (
                <Card key={i} className={`overflow-hidden transition-all ${set.completed ? 'opacity-50 grayscale' : 'border-primary/50'}`}>
                  <CardContent className="p-4 flex flex-wrap items-center gap-4">
                    <div className="flex-1 min-w-[120px]">
                      <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Set {set.setNumber}</div>
                      <div className="font-bold">{ex?.name || 'Unknown'}</div>
                    </div>
                    
                    <div className="flex items-center gap-2 flex-1">
                      <Input 
                        type="number" 
                        placeholder="kg" 
                        value={set.weight || ''} 
                        onChange={e => updateSet(i, 'weight', parseFloat(e.target.value))}
                        className="w-20 text-center bg-secondary/50 border-0"
                        disabled={set.completed}
                      />
                      <span className="text-muted-foreground font-bold">×</span>
                      <Input 
                        type="number" 
                        placeholder="reps" 
                        value={set.reps || ''} 
                        onChange={e => updateSet(i, 'reps', parseInt(e.target.value))}
                        className="w-20 text-center bg-secondary/50 border-0"
                        disabled={set.completed}
                      />
                    </div>
                    
                    <Button 
                      variant={set.completed ? "secondary" : "default"}
                      className={`w-full sm:w-auto font-bold uppercase tracking-wider ${set.completed ? '' : 'bg-primary text-primary-foreground'}`}
                      onClick={() => updateSet(i, 'completed', !set.completed)}
                    >
                      {set.completed ? 'Done' : 'Complete'}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
