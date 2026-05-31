import { useState } from "react";
import { useListPrograms, useCreateProgram, useDeleteProgram } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Plus, Trash2, CalendarDays, Dumbbell, Play } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export default function Programs() {
  const { data: programs, isLoading } = useListPrograms();
  const createProgram = useCreateProgram();
  const deleteProgram = useDeleteProgram();
  const queryClient = useQueryClient();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newProgram, setNewProgram] = useState({ name: "", description: "", daysPerWeek: "3" });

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
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/programs"] });
        setIsDialogOpen(false);
        setNewProgram({ name: "", description: "", daysPerWeek: "3" });
      }
    });
  };

  const handleDelete = (id: number) => {
    if (confirm("Delete this program?")) {
      deleteProgram.mutate({ id }, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/programs"] })
      });
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-3xl font-black tracking-tight uppercase">Programs</h2>
          <p className="text-muted-foreground mt-1">Manage your training blocks.</p>
        </div>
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
                <div className="flex gap-2">
                  <Button className="flex-1 font-bold uppercase tracking-wider" variant="default">
                    <Play className="mr-2 h-4 w-4" /> Start
                  </Button>
                  <Button variant="outline" className="font-bold uppercase tracking-wider">
                    Edit
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
