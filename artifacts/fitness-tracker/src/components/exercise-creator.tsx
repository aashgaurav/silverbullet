import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateExercise, getListExercisesQueryKey } from "@workspace/api-client-react";
import type { Exercise, ExerciseInput } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const muscles = ["chest", "back", "shoulders", "biceps", "triceps", "legs", "core", "full body", "forearms", "neck", "cardio"];
const equipment = ["bodyweight", "barbell", "dumbbell", "kettlebell", "cable", "machine", "bands", "rings", "trx", "sandbag", "plate", "landmine", "foam roller", "mini band/glute loop", "heavy bag", "double-ended bag", "cardio", "other"];
const categories = ["compound", "isolation", "cardio", "mobility", "timed/effort"];
const defaultCategoryForModality = (value: string) => {
  if (value === "cardio") return "cardio";
  if (value === "yoga" || value === "stretching") return "mobility";
  if (["hiit", "amrap", "emom", "for-time", "timed"].includes(value)) return "timed/effort";
  return "compound";
};
const modalityOptions = [
  ["strength", "Strength"], ["power", "Power"], ["cardio", "Cardio"],
  ["hypertrophy", "Hypertrophy"], ["yoga", "Yoga"], ["stretching", "Stretching"],
  ["hiit", "HIIT"], ["amrap", "AMRAP"], ["emom", "EMOM"], ["ladders", "Ladders"],
  ["for-time", "For Time"],
] as const;
const equipmentLabel = (item: string) => {
  if (item === "plate") return "Weight Plate";
  if (item === "mini band/glute loop") return "Mini band/Glute loop";
  return item.replace(/\b\w/g, (letter) => letter.toUpperCase());
};

export function ExerciseCreator({
  open,
  onOpenChange,
  onCreated,
  initialName = "",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (exercise: Exercise) => void;
  initialName?: string;
}) {
  const [name, setName] = useState("");
  const [muscleGroup, setMuscleGroup] = useState("chest");
  const [secondaryMuscles, setSecondaryMuscles] = useState("");
  const [category, setCategory] = useState("compound");
  const [modality, setModality] = useState<ExerciseInput["modality"]>("strength");
  const [selectedEquipment, setSelectedEquipment] = useState("barbell");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const createExercise = useCreateExercise();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (open) {
      setName(initialName);
      setError("");
    }
  }, [open, initialName]);

  const save = () => {
    if (!name.trim()) {
      setError("Add an exercise name to continue.");
      return;
    }
    const data: ExerciseInput = {
      name: name.trim(),
      muscleGroup,
      category,
      modality,
      secondaryMuscles: secondaryMuscles.split(",").map((part) => part.trim()).filter(Boolean),
      equipment: selectedEquipment,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };
    createExercise.mutate({ data }, {
      onSuccess: (exercise) => {
        queryClient.invalidateQueries({ queryKey: getListExercisesQueryKey() });
        onCreated(exercise);
        onOpenChange(false);
        setName("");
        setMuscleGroup("chest");
        setSecondaryMuscles("");
        setCategory("compound");
        setModality("strength");
        setSelectedEquipment("barbell");
        setNotes("");
        setError("");
      },
      onError: () => setError("Could not save this exercise. Check your connection and try again."),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-extrabold tracking-tight">Create an exercise</DialogTitle>
          <DialogDescription>Save it once. It will be ready in your library and this session.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Exercise name</span>
            <Input data-testid="input-custom-exercise-name" autoFocus value={name} onChange={(event) => { setName(event.target.value); setError(""); }} placeholder="e.g. Incline treadmill walk" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Primary muscle</span>
              <Select value={muscleGroup} onValueChange={setMuscleGroup}>
                <SelectTrigger data-testid="select-custom-exercise-muscle"><SelectValue /></SelectTrigger>
                <SelectContent>{muscles.map((item) => <SelectItem value={item} key={item}>{item.replace(/\b\w/g, (letter) => letter.toUpperCase())}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Modality</span>
              <Select value={modality} onValueChange={(value) => { setModality(value as ExerciseInput["modality"]); setCategory(defaultCategoryForModality(value)); setSelectedEquipment(value === "cardio" ? "cardio" : "bodyweight"); }}>
                <SelectTrigger data-testid="select-custom-exercise-modality"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {modalityOptions.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Equipment</span>
              <Select value={selectedEquipment} onValueChange={setSelectedEquipment}>
                <SelectTrigger data-testid="select-custom-exercise-equipment"><SelectValue /></SelectTrigger>
                <SelectContent>{equipment.map((item) => <SelectItem value={item} key={item}>{equipmentLabel(item)}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Category</span>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger data-testid="select-custom-exercise-category"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {categories.map((item) => <SelectItem value={item} key={item}>{item.replace(/\b\w/g, (letter) => letter.toUpperCase())}</SelectItem>)}
                </SelectContent>
              </Select>
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Secondary muscles</span>
            <Input data-testid="input-custom-exercise-secondary-muscles" value={secondaryMuscles} onChange={(event) => setSecondaryMuscles(event.target.value)} placeholder="Comma separated, e.g. triceps, shoulders" />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Notes <span className="font-normal normal-case tracking-normal">(optional)</span></span>
            <Textarea data-testid="input-custom-exercise-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Setup cues or a short reminder" rows={2} />
          </label>
          {error && <p data-testid="status-custom-exercise-error" role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Button data-testid="button-cancel-custom-exercise" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button data-testid="button-save-custom-exercise" onClick={save} disabled={createExercise.isPending}>{createExercise.isPending ? "Saving…" : "Save exercise"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
