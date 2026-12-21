import { useMemo, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowLeft, Check, Dumbbell, Plus, Star, Trash2, X } from "lucide-react";
import {
  calculatePlateLoad,
  fromMetricWeight,
  getWeightUnit,
  toMetricWeight,
  type PlateLoadResult,
} from "@workspace/body-composition";
import {
  GymEquipmentType,
  getListGymProfilesQueryKey,
  useCreateGymProfile,
  useDeleteGymProfile,
  useGetProfile,
  useListGymProfiles,
  useUpdateGymProfile,
  type GymEquipmentType as EquipmentType,
  type GymProfile,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const equipmentOptions = Object.values(GymEquipmentType) as EquipmentType[];
const equipmentNames: Record<EquipmentType, string> = {
  barbell: "Barbell", dumbbell: "Dumbbell", kettlebell: "Kettlebell", macebell: "Macebell",
  rings: "Rings", bodyweight: "Bodyweight", "bodyweight+weight": "Bodyweight + weight",
  cable: "Cable", machine: "Machine", bands: "Bands", trx: "TRX", sandbag: "Sandbag",
  plate: "Weight Plate", landmine: "Landmine", "foam roller": "Foam Roller",
  "mini band/glute loop": "Mini band/Glute loop", "heavy bag": "Heavy Bag",
  "double-ended bag": "Double-ended Bag", cardio: "Cardio equipment", other: "Other",
};
type ItemDraft = { equipmentType: EquipmentType; label: string; quantity: string; weight: string; details: string };
type ProfileDraft = { name: string; equipmentItems: ItemDraft[] };
const blankItem = (): ItemDraft => ({ equipmentType: "barbell", label: "", quantity: "1", weight: "", details: "" });

function isProfileNameConflict(error: unknown) {
  return typeof error === "object" && error !== null && "status" in error && Number(error.status) === 409;
}

function PlateStackGraphic({ plates, units, weightUnit }: {
  plates: Extract<PlateLoadResult, { status: "reachable" }>["plates"];
  units: "metric" | "imperial";
  weightUnit: string;
}) {
  const renderedWeights: number[] = [];
  for (const plate of plates) {
    for (let index = 0; index < plate.countPerSide && renderedWeights.length < 8; index += 1) {
      renderedWeights.push(plate.weightKg);
    }
  }
  const totalCountPerSide = plates.reduce((sum, plate) => sum + plate.countPerSide, 0);
  const label = plates.length
    ? plates.map((plate) => `${plate.countPerSide} ${fromMetricWeight(plate.weightKg, units).toLocaleString(undefined, { maximumFractionDigits: units === "imperial" ? 1 : 2 })} ${weightUnit} plates per side`).join(", ")
    : "the bar only, with no plates";

  return <svg role="img" aria-label={`Barbell plate stack: ${label}`} viewBox="0 0 360 100" className="mt-4 h-24 w-full" data-testid="plate-stack-graphic">
    <line x1="24" y1="51" x2="336" y2="51" stroke="hsl(var(--foreground))" strokeWidth="5" strokeLinecap="round"/>
    <rect x="146" y="45" width="68" height="12" rx="6" fill="hsl(var(--muted-foreground))"/>
    {renderedWeights.map((weight, index) => {
      const height = 28 + Math.min(34, Math.log2(weight + 1) * 7);
      const y = (100 - height) / 2;
      const opacity = index % 2 === 0 ? 1 : 0.72;
      return <g key={`${weight}-${index}`}>
        <rect x={137 - index * 11} y={y} width="9" height={height} rx="3" fill="hsl(var(--primary))" opacity={opacity}/>
        <rect x={214 + index * 11} y={y} width="9" height={height} rx="3" fill="hsl(var(--primary))" opacity={opacity}/>
      </g>;
    })}
    {totalCountPerSide > renderedWeights.length && <>
      <text x="38" y="87" textAnchor="middle" fontSize="10" fontWeight="700" fill="hsl(var(--primary))">+{totalCountPerSide - renderedWeights.length}</text>
      <text x="322" y="87" textAnchor="middle" fontSize="10" fontWeight="700" fill="hsl(var(--primary))">+{totalCountPerSide - renderedWeights.length}</text>
    </>}
    <text x="180" y="88" textAnchor="middle" fontSize="9" fontWeight="700" letterSpacing="1" fill="hsl(var(--muted-foreground))">PLATES PER SIDE</text>
  </svg>;
}

export default function GymProfiles() {
  const queryClient = useQueryClient();
  const profilesQuery = useListGymProfiles();
  const profileQuery = useGetProfile();
  const createProfile = useCreateGymProfile();
  const updateProfile = useUpdateGymProfile();
  const deleteProfile = useDeleteGymProfile();
  const units = getWeightUnit(profileQuery.data) === "lb" ? "imperial" : "metric";
  const weightUnit = units === "imperial" ? "lb" : "kg";
  const profiles = profilesQuery.data ?? [];
  const [editing, setEditing] = useState<GymProfile | null>(null);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [savedId, setSavedId] = useState<number | null>(null);
  const [calculatorGymId, setCalculatorGymId] = useState<number | null>(null);
  const [barWeightInput, setBarWeightInput] = useState("");
  const [targetLoadInput, setTargetLoadInput] = useState("");
  const [plateCalculation, setPlateCalculation] = useState<PlateLoadResult | null>(null);
  const form = useForm<ProfileDraft>({ defaultValues: { name: "", equipmentItems: [] } });
  const equipmentFields = useFieldArray({ control: form.control, name: "equipmentItems" });
  const busy = createProfile.isPending || updateProfile.isPending;

  const startCreate = () => {
    setEditing(null); setCreating(true); setFormError(""); setSavedId(null);
    form.reset({ name: "", equipmentItems: [] });
  };
  const startEdit = (gym: GymProfile) => {
    setCreating(false); setEditing(gym); setFormError(""); setSavedId(null);
    form.reset({ name: gym.name, equipmentItems: gym.equipmentItems.map((item) => ({
      equipmentType: item.equipmentType, label: item.label, quantity: String(item.quantity),
      weight: item.weightKg == null ? "" : String(fromMetricWeight(item.weightKg, units)), details: item.details ?? "",
    })) });
  };
  const closeEditor = () => { setCreating(false); setEditing(null); setFormError(""); };
  const saveProfile = form.handleSubmit(({ name, equipmentItems: draftItems }) => {
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 50) { setFormError("Enter a profile name between 1 and 50 characters."); return; }
    const invalidIndex = draftItems.findIndex((item) => !item.label.trim() || item.label.trim().length > 100 || item.details.length > 500 || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || Number(item.quantity) > 1000 || (item.weight && (!Number.isFinite(Number(item.weight)) || Number(item.weight) <= 0 || toMetricWeight(Number(item.weight), units) > 1000)));
    if (invalidIndex >= 0) { setFormError(`Check equipment item ${invalidIndex + 1}: add a label, quantity of at least 1, and a positive weight when entered.`); return; }
    setFormError("");
    const equipmentItems = draftItems.map((item) => ({
      equipmentType: item.equipmentType,
      label: item.label.trim(),
      quantity: Number(item.quantity),
      weightKg: item.weight ? toMetricWeight(Number(item.weight), units) : null,
      details: item.details.trim() || null,
    }));
    const onSuccess = (saved: GymProfile) => {
      void queryClient.invalidateQueries({ queryKey: getListGymProfilesQueryKey() });
      setSavedId(saved.id); setCreating(false); setEditing(null);
    };
    if (editing) updateProfile.mutate({ id: editing.id, data: { name: trimmed, equipmentItems } }, { onSuccess, onError: (error) => setFormError(isProfileNameConflict(error) ? "You already have a gym profile with this name. Choose another name." : "We couldn’t save this profile. Your current record is unchanged; please try again.") });
    else createProfile.mutate({ data: { name: trimmed, isDefault: profiles.length === 0, equipmentItems } }, { onSuccess, onError: (error) => setFormError(isProfileNameConflict(error) ? "You already have a gym profile with this name. Choose another name." : "We couldn’t create this profile. Please check your connection and try again.") });
  });
  const chooseDefault = (gym: GymProfile) => {
    if (gym.isDefault) return;
    updateProfile.mutate({ id: gym.id, data: { isDefault: true } }, {
      onSuccess: () => void queryClient.invalidateQueries({ queryKey: getListGymProfilesQueryKey() }),
    });
  };
  const removeProfile = (gym: GymProfile) => {
    if (!window.confirm(`Delete “${gym.name}” and its equipment list? This can’t be undone.`)) return;
    deleteProfile.mutate({ id: gym.id }, {
      onSuccess: () => void queryClient.invalidateQueries({ queryKey: getListGymProfilesQueryKey() }),
    });
  };
  const counts = useMemo(() => profiles.reduce((sum, p) => sum + p.equipmentItems.length, 0), [profiles]);

  if (profilesQuery.isLoading || profileQuery.isLoading) return <main className="mx-auto max-w-5xl space-y-5"><div className="h-4 w-32 animate-pulse rounded bg-muted"/><div className="h-32 animate-pulse rounded-3xl bg-muted"/><div className="h-48 animate-pulse rounded-3xl bg-muted"/></main>;
  if (profilesQuery.isError || profileQuery.isError) return <main className="mx-auto max-w-3xl rounded-3xl border bg-card p-8"><p className="text-xs font-bold uppercase tracking-[.2em] text-primary">Your training setup</p><h1 className="mt-2 font-serif text-3xl font-bold">Gym profiles unavailable</h1><p role="alert" data-testid="gym-profiles-load-error" className="mt-2 text-muted-foreground">We couldn’t load your saved equipment. Your existing record is safe.</p><Button className="mt-5 rounded-full" onClick={() => { void profilesQuery.refetch(); void profileQuery.refetch(); }} data-testid="button-retry-gym-profiles">Try again</Button></main>;

  return <main className="mx-auto max-w-5xl space-y-7 pb-10" data-testid="gym-profiles-page">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><Link href="/profile" className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary" data-testid="link-back-profile"><ArrowLeft size={16}/>Profile</Link>
        <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-primary"><Dumbbell size={15}/>The gear you train with</p>
        <h1 className="font-serif text-4xl font-bold tracking-tight sm:text-5xl">Gym profiles</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">Keep a simple inventory for the places you train. Your equipment stays part of your personal record.</p>
      </div>
      <Button onClick={startCreate} className="h-11 rounded-full px-5 font-bold" data-testid="button-add-gym-profile"><Plus className="mr-2 h-4 w-4"/>Add a gym</Button>
    </header>
    {savedId != null && <p role="status" data-testid="status-gym-profile-saved" className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm font-semibold text-primary">Your changes are saved.</p>}
    {(deleteProfile.isError || updateProfile.isError && !editing) && <p role="alert" data-testid="status-gym-profiles-write-error" className="rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">That change didn’t go through. Please try again.</p>}
    {profiles.length > 0 && <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground" data-testid="summary-gym-profiles"><span className="font-semibold text-foreground">{profiles.length} {profiles.length === 1 ? "place" : "places"}</span><span aria-hidden="true">·</span><span>{counts} equipment {counts === 1 ? "entry" : "entries"}</span></div>}

    <section className="rounded-3xl border border-primary/20 bg-card p-5 shadow-sm sm:p-7" aria-labelledby="plate-calculator-title" data-testid="plate-calculator">
      <div><p className="text-xs font-bold uppercase tracking-[.18em] text-primary">Load planning</p><h2 id="plate-calculator-title" className="mt-1 font-serif text-2xl font-bold">Barbell plate calculator</h2><p className="mt-1 text-sm text-muted-foreground">Choose a saved gym to use only the plates in that inventory.</p></div>
      {!profiles.length ? <p className="mt-4 rounded-2xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground" data-testid="plate-calculator-no-gyms">Create a gym profile and add weight plates to calculate a load.</p> : <>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <label className="space-y-1.5 text-sm font-semibold">Gym profile<select value={profiles.some((gym) => gym.id === calculatorGymId) ? String(calculatorGymId) : String(profiles.find((gym) => gym.isDefault)?.id ?? profiles[0].id)} onChange={(event) => { setCalculatorGymId(Number(event.target.value)); setPlateCalculation(null); }} className="h-11 w-full rounded-lg border border-input bg-background px-3 font-normal" data-testid="select-plate-calculator-gym">{profiles.map((gym) => <option key={gym.id} value={gym.id}>{gym.name}</option>)}</select></label>
          <label className="space-y-1.5 text-sm font-semibold">Bar weight · {weightUnit}<Input type="number" min="0.01" max={fromMetricWeight(1000, units)} step="any" value={barWeightInput} onChange={(event) => { setBarWeightInput(event.target.value); setPlateCalculation(null); }} placeholder={units === "imperial" ? "45" : "20"} className="h-11 font-normal" data-testid="input-plate-calculator-bar-weight"/></label>
          <label className="space-y-1.5 text-sm font-semibold">Target total · {weightUnit}<Input type="number" min="0.01" max={fromMetricWeight(1000, units)} step="any" value={targetLoadInput} onChange={(event) => { setTargetLoadInput(event.target.value); setPlateCalculation(null); }} placeholder={units === "imperial" ? "135" : "60"} className="h-11 font-normal" data-testid="input-plate-calculator-target"/></label>
        </div>
        <Button type="button" className="mt-4 rounded-full" disabled={!barWeightInput || !targetLoadInput} onClick={() => {
          const gym = profiles.find((item) => item.id === (profiles.some((profile) => profile.id === calculatorGymId) ? calculatorGymId : profiles.find((item) => item.isDefault)?.id ?? profiles[0].id));
          setPlateCalculation(gym ? calculatePlateLoad(toMetricWeight(Number(barWeightInput), units), toMetricWeight(Number(targetLoadInput), units), gym.equipmentItems.filter((item) => item.equipmentType === "plate").map((item) => ({ quantity: item.quantity, weightKg: item.weightKg }))) : null);
        }} data-testid="button-calculate-plates">Calculate plates</Button>
        {plateCalculation?.status === "invalid" && <p role="alert" className="mt-4 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" data-testid="plate-calculator-error">{plateCalculation.reason === "target-below-bar" ? "The target load must be at least as heavy as the bar." : "Enter valid bar and target loads."}</p>}
        {plateCalculation?.status === "unreachable" && <p role="status" className="mt-4 rounded-xl border border-border bg-muted/50 p-3 text-sm text-muted-foreground" data-testid="plate-calculator-unreachable">This target can’t be reached with the saved plates available at this gym.</p>}
        {plateCalculation?.status === "reachable" && <div role="status" className="mt-4 rounded-2xl border border-primary/20 bg-primary/5 p-4" data-testid="plate-calculator-result"><p className="font-bold">Plates per side</p><PlateStackGraphic plates={plateCalculation.plates} units={units} weightUnit={weightUnit}/>{plateCalculation.plates.length ? <ul className="mt-2 space-y-1 text-sm">{plateCalculation.plates.map((plate) => <li key={plate.weightKg}>{plate.countPerSide} × {fromMetricWeight(plate.weightKg, units).toLocaleString(undefined, { maximumFractionDigits: units === "imperial" ? 1 : 2 })} {weightUnit}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">The bar alone matches this target.</p>}</div>}
      </>}
    </section>

    {!profiles.length ? <Card className="overflow-hidden border-border/70 bg-card shadow-sm" data-testid="empty-gym-profiles"><CardContent className="grid gap-6 p-7 sm:grid-cols-[1fr_auto] sm:items-center sm:p-10"><div><span className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary"><Dumbbell size={24}/></span><p className="text-xs font-bold uppercase tracking-[.18em] text-primary">Start with where you train</p><h2 className="mt-2 font-serif text-2xl font-bold">No gym profiles yet</h2><p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">Add your home setup, office corner, or favorite gym. A short equipment list makes this record feel like yours.</p></div><Button onClick={startCreate} variant="outline" className="rounded-full font-bold" data-testid="button-create-first-gym">Create your first gym</Button></CardContent></Card> :
      <section className="grid gap-4 lg:grid-cols-2" aria-label="Saved gym profiles" data-testid="list-gym-profiles">
        {profiles.map((gym) => <Card key={gym.id} className="overflow-hidden border-border/70 shadow-sm" data-testid={`card-gym-profile-${gym.id}`}><CardContent className="p-0">
          <div className="flex items-start justify-between gap-3 border-b border-border/70 bg-secondary/30 p-5">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="truncate font-serif text-xl font-bold" data-testid={`text-gym-profile-name-${gym.id}`}>{gym.name}</h2>{gym.isDefault && <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary" data-testid={`badge-gym-default-${gym.id}`}><Star size={11} fill="currentColor"/>Default</span>}</div><p className="mt-1 text-xs text-muted-foreground" data-testid={`text-gym-equipment-count-${gym.id}`}>{gym.equipmentItems.length} equipment {gym.equipmentItems.length === 1 ? "item" : "items"}</p></div>
            <div className="flex shrink-0 gap-1"><Button aria-label={`Edit ${gym.name}`} title="Edit profile" variant="ghost" size="sm" onClick={() => startEdit(gym)} data-testid={`button-edit-gym-${gym.id}`}>Edit</Button><Button aria-label={`Delete ${gym.name}`} title="Delete profile" variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={() => removeProfile(gym)} data-testid={`button-delete-gym-${gym.id}`}><Trash2 size={16}/></Button></div>
          </div>
          <div className="p-5">
            {gym.equipmentItems.length ? <ul className="divide-y divide-border/70" data-testid={`list-equipment-${gym.id}`}>{gym.equipmentItems.map((item) => <li key={item.id} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0" data-testid={`item-equipment-${item.id}`}><div className="min-w-0"><p className="font-semibold" data-testid={`text-equipment-label-${item.id}`}>{item.label}</p><p className="mt-0.5 text-xs text-muted-foreground">{equipmentNames[item.equipmentType]}{item.details ? ` · ${item.details}` : ""}</p></div><p className="shrink-0 text-right text-sm text-muted-foreground">{item.quantity} {item.weightKg != null ? `· ${fromMetricWeight(item.weightKg, units).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${weightUnit}` : ""}</p></li>)}</ul> : <p className="rounded-xl bg-muted/60 px-3 py-4 text-sm text-muted-foreground" data-testid={`empty-equipment-${gym.id}`}>No equipment added yet. Edit this profile to add what’s available.</p>}
            {!gym.isDefault && <Button variant="outline" size="sm" onClick={() => chooseDefault(gym)} disabled={updateProfile.isPending} className="mt-4 rounded-full" data-testid={`button-set-default-${gym.id}`}><Star size={14} className="mr-1.5"/>Make default</Button>}
          </div>
        </CardContent></Card>)}
      </section>}

    {(creating || editing) && <section className="rounded-3xl border border-primary/20 bg-card p-5 shadow-sm sm:p-7" aria-labelledby="gym-editor-title" data-testid="form-gym-profile">
      <div className="mb-5 flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-primary">{editing ? "Update your setup" : "A new place to train"}</p><h2 id="gym-editor-title" className="mt-1 font-serif text-2xl font-bold">{editing ? "Edit gym profile" : "Create gym profile"}</h2></div><Button variant="ghost" size="icon" aria-label="Close editor" onClick={closeEditor} data-testid="button-close-gym-editor"><X size={18}/></Button></div>
      <Form {...form}><form onSubmit={saveProfile} className="space-y-5" noValidate>
        <FormField control={form.control} name="name" render={({field})=><FormItem className="max-w-xl"><FormLabel>Profile name</FormLabel><FormControl><Input {...field} maxLength={50} placeholder="Home gym, Office, Downtown club…" className="h-11 text-sm font-normal normal-case tracking-normal" data-testid="input-gym-profile-name"/></FormControl><FormMessage/></FormItem>}/>
        <div className="flex items-center justify-between gap-3"><div><h3 className="font-bold">Equipment</h3><p className="text-xs text-muted-foreground">Weight is stored in kilograms and shown in {weightUnit}.</p></div><Button type="button" variant="outline" size="sm" onClick={() => equipmentFields.append(blankItem())} className="rounded-full" data-testid="button-add-equipment"><Plus size={14} className="mr-1"/>Add item</Button></div>
        {!equipmentFields.fields.length && <div className="rounded-2xl border border-dashed border-border bg-secondary/20 px-4 py-6 text-center text-sm text-muted-foreground" data-testid="empty-equipment-editor">No equipment listed. Add it now, or save this profile and come back later.</div>}
        <div className="space-y-3">{equipmentFields.fields.map((field, index) => <div key={field.id} className="relative grid gap-3 rounded-2xl border border-border/80 bg-background p-4 sm:grid-cols-2 lg:grid-cols-6" data-testid={`form-equipment-row-${index}`}>
          <FormField control={form.control} name={`equipmentItems.${index}.equipmentType`} render={({field: control})=><FormItem className="sm:col-span-2 lg:col-span-2"><FormLabel>Equipment type</FormLabel><FormControl><select {...control} aria-label={`Equipment type ${index + 1}`} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground" data-testid={`select-equipment-type-${index}`}>{equipmentOptions.map((type) => <option key={type} value={type}>{equipmentNames[type]}</option>)}</select></FormControl><FormMessage/></FormItem>}/>
          <FormField control={form.control} name={`equipmentItems.${index}.label`} render={({field: control})=><FormItem className="sm:col-span-2 lg:col-span-2"><FormLabel>Label</FormLabel><FormControl><Input {...control} maxLength={100} placeholder="e.g. Adjustable dumbbells" className="h-10 text-sm font-normal" data-testid={`input-equipment-label-${index}`}/></FormControl><FormMessage/></FormItem>}/>
          <FormField control={form.control} name={`equipmentItems.${index}.quantity`} render={({field: control})=><FormItem><FormLabel>Quantity</FormLabel><FormControl><Input {...control} type="number" min="1" max="1000" step="1" className="h-10 text-sm font-normal" data-testid={`input-equipment-quantity-${index}`}/></FormControl><FormMessage/></FormItem>}/>
          <FormField control={form.control} name={`equipmentItems.${index}.weight`} render={({field: control})=><FormItem><FormLabel>Weight · {weightUnit}</FormLabel><FormControl><Input {...control} type="number" min="0.01" max={units === "imperial" ? "2204.6" : "1000"} step="any" placeholder="Optional" className="h-10 text-sm font-normal" data-testid={`input-equipment-weight-${index}`}/></FormControl><FormMessage/></FormItem>}/>
          <FormField control={form.control} name={`equipmentItems.${index}.details`} render={({field: control})=><FormItem className="sm:col-span-2 lg:col-span-5"><FormLabel>Details</FormLabel><FormControl><Input {...control} maxLength={500} placeholder="Optional notes" className="h-10 text-sm font-normal" data-testid={`input-equipment-details-${index}`}/></FormControl><FormMessage/></FormItem>}/>
          <Button type="button" variant="ghost" size="icon" aria-label={`Remove equipment item ${index + 1}`} onClick={() => equipmentFields.remove(index)} className="absolute right-2 top-2 text-muted-foreground hover:text-destructive lg:static lg:mt-5" data-testid={`button-remove-equipment-${index}`}><Trash2 size={16}/></Button>
        </div>)}</div>
        {formError && <p role="alert" data-testid="gym-profile-validation-error" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">{formError}</p>}
        {(createProfile.isError || updateProfile.isError) && !formError && <p role="alert" data-testid="gym-profile-save-error" className="text-sm text-destructive">We couldn’t save your changes. Please try again.</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-border/70 pt-4"><Button type="button" variant="ghost" onClick={closeEditor} data-testid="button-cancel-gym-edit">Cancel</Button><Button type="submit" disabled={busy} className="min-w-32 rounded-full font-bold" data-testid="button-save-gym-profile">{busy ? "Saving…" : <><Check className="mr-2 h-4 w-4"/>{editing ? "Save changes" : "Create profile"}</>}</Button></div>
      </form></Form>
    </section>}
    {deleteProfile.isError && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" data-testid="gym-profile-delete-error">This profile couldn’t be deleted. Please try again.</p>}
    <p className="text-xs text-muted-foreground">One profile is marked as your default. Equipment quantities are counts; weights are per item.</p>
  </main>;
}
