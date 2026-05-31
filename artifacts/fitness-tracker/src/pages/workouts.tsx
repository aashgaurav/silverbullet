import { useListWorkouts, useDeleteWorkout } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dumbbell, Plus, Trash2, Calendar, Clock } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

export default function Workouts() {
  const { data: workouts, isLoading } = useListWorkouts();
  const deleteWorkout = useDeleteWorkout();
  const queryClient = useQueryClient();

  const handleDelete = (id: number) => {
    if (confirm("Delete this workout?")) {
      deleteWorkout.mutate({ id }, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/workouts"] })
      });
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight uppercase">Workout Log</h2>
          <p className="text-muted-foreground mt-1">Review your past training sessions.</p>
        </div>
        <Link href="/workouts/new" className="inline-flex items-center justify-center whitespace-nowrap text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-11 px-8 rounded-full uppercase tracking-widest shadow-lg shadow-primary/20">
          <Plus className="mr-2 h-4 w-4" /> Start Workout
        </Link>
      </div>

      <div className="grid gap-4">
        {isLoading ? (
          <div>Loading...</div>
        ) : workouts?.length === 0 ? (
          <div className="text-center py-20 bg-card rounded-2xl border border-dashed border-border">
            <Dumbbell className="h-12 w-12 mx-auto text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-lg font-bold">No workouts yet</h3>
            <p className="text-muted-foreground mt-1 mb-6">Time to hit the gym.</p>
            <Link href="/workouts/new" className="text-primary font-bold uppercase tracking-wider hover:underline">
              Log your first session
            </Link>
          </div>
        ) : (
          workouts?.map((workout) => (
            <Card key={workout.id} className="overflow-hidden border-border/50 hover:border-primary/30 transition-all">
              <CardContent className="p-0">
                <div className="p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-card">
                  <div>
                    <h3 className="text-xl font-black uppercase tracking-tight">
                      {workout.routineName || "Custom Workout"}
                    </h3>
                    <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground font-medium">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-4 w-4" />
                        {new Date(workout.date).toLocaleDateString()}
                      </span>
                      {workout.durationMinutes && (
                        <span className="flex items-center gap-1">
                          <Clock className="h-4 w-4" />
                          {workout.durationMinutes} min
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Dumbbell className="h-4 w-4" />
                        {workout.totalVolume} kg vol
                      </span>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" className="text-destructive/70 hover:text-destructive hover:bg-destructive/10" onClick={() => handleDelete(workout.id)}>
                    <Trash2 className="h-5 w-5" />
                  </Button>
                </div>
                <div className="px-6 py-4 bg-secondary/30 border-t border-border/50 text-sm">
                  <p className="text-muted-foreground font-medium">
                    {workout.sets.length} total sets across {new Set(workout.sets.map(s => s.exerciseId)).size} exercises.
                  </p>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
