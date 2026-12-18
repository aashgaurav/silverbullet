import { useEffect, useMemo, useState } from "react";
import {
  useCreateBodyMetric, useDeleteBodyMetric, useGetBodyProgress, useGetProfile,
  useListBodyMetrics, useListPrograms, useUpdateBodyMetric, useUpdateProfile,
} from "@workspace/api-client-react";
import { calculateBodyComposition, calculateAge, fromMetricLength, fromMetricWeight, toMetricLength, toMetricWeight } from "@workspace/body-composition";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowDownRight, ArrowUpRight, Plus, Ruler, Scale, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLocation, useSearch } from "wouter";

const fields = [
  ["weight", "Weight", "weight"], ["bodyFat", "Body fat", "percent"], ["neck", "Neck", "length"],
  ["chest", "Chest", "length"], ["waist", "Waist", "length"], ["hips", "Hips", "length"],
  ["shoulders", "Shoulders", "length"], ["leftBiceps", "Left bicep", "length"], ["rightBiceps", "Right bicep", "length"],
  ["leftTriceps", "Left tricep", "length"], ["rightTriceps", "Right tricep", "length"],
  ["leftForearm", "Left forearm", "length"], ["rightForearm", "Right forearm", "length"], ["leftArm", "Legacy left arm", "length"], ["rightArm", "Legacy right arm", "length"],
  ["leftThigh", "Left thigh", "length"], ["rightThigh", "Right thigh", "length"],
  ["leftCalf", "Left calf", "length"], ["rightCalf", "Right calf", "length"],
] as const;
type FieldKey = typeof fields[number][0];
type Draft = Record<FieldKey, string> & { date: string };
const emptyDraft = (): Draft => Object.fromEntries([["date", new Date().toISOString().slice(0, 10)], ...fields.map(([key]) => [key, ""])]) as Draft;
const unitLabel = (system: string) => system === "imperial" ? "in" : "cm";
const weightLabel = (system: string) => system === "imperial" ? "lb" : "kg";
const chartOptions = [{ value: "weight", label: "Weight", kind: "weight" }, { value: "bodyFat", label: "Body fat", kind: "percent" }, ...fields.filter((f) => f[2] === "length").map(([value, label]) => ({ value, label, kind: "length" }))];

function FieldInput({ field, value, onChange, unitSystem }: { field: typeof fields[number]; value: string; onChange: (value: string) => void; unitSystem: string }) {
  const [key, label, kind] = field;
  return <label className="block space-y-1.5">
    <span className="text-[11px] font-semibold uppercase tracking-[.12em] text-muted-foreground">{label}{kind !== "percent" && <span className="ml-1 normal-case tracking-normal">({kind === "weight" ? weightLabel(unitSystem) : unitLabel(unitSystem)})</span>}</span>
    <Input data-testid={`measurement-${key}`} aria-label={label} inputMode="decimal" type="number" min="0" step={kind === "percent" ? "0.1" : "0.1"} value={value} onChange={(e) => onChange(e.target.value)} className="h-11 bg-background" />
  </label>;
}

export default function Body() {
  const search = useSearch();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const metricsQuery = useListBodyMetrics({ limit: 1000 });
  const progressQuery = useGetBodyProgress();
  const profileQuery = useGetProfile();
  const programsQuery = useListPrograms();
  const createMetric = useCreateBodyMetric();
  const updateMetric = useUpdateBodyMetric();
  const deleteMetric = useDeleteBodyMetric();
  const updateProfile = useUpdateProfile();
  const metrics = useMemo(() => [...(metricsQuery.data ?? [])].sort((a, b) => a.date.localeCompare(b.date)), [metricsQuery.data]);
  const programs = programsQuery.data ?? [];
  const activeProgram = programs.find((program) => program.isActive);
  const profile = profileQuery.data;
  const [unitSystem, setUnitSystem] = useState<"metric" | "imperial">(profile?.unitSystem ?? "metric");
  const [view, setView] = useState<"trend" | "compare" | "calculator">("trend");
  const [selectedMetric, setSelectedMetric] = useState("weight");
  const [dialog, setDialog] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [baselineProgramId, setBaselineProgramId] = useState<number | null>(null);
  const [entryProgramId, setEntryProgramId] = useState("unset");
  const [comparisonProgramId, setComparisonProgramId] = useState("all");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [calc, setCalc] = useState({ height: "", weight: "", neck: "", waist: "", hips: "", sex: profile?.biologicalSex ?? "" });
  const [saveError, setSaveError] = useState("");
  useEffect(() => {
    if (profile) {
      setUnitSystem(profile.unitSystem);
      setCalc((previous) => ({
        ...previous,
        sex: previous.sex || profile.biologicalSex || "",
        height: previous.height || (profile.heightCm == null ? "" : String(fromMetricLength(profile.heightCm, profile.unitSystem))),
      }));
    }
  }, [profile]);
  useEffect(() => {
    if (entryProgramId === "unset" && programsQuery.data) setEntryProgramId(activeProgram ? String(activeProgram.id) : "none");
  }, [activeProgram, entryProgramId, programsQuery.data]);
  useEffect(() => {
    const params = new URLSearchParams(search);
    const id = Number(params.get("programId"));
    if (params.get("baseline") === "1" && Number.isInteger(id) && id > 0) {
      setBaselineProgramId(id);
      setEntryProgramId(String(id));
      setDraft(emptyDraft());
      setDialog(true);
    }
  }, [search]);

  const selected = chartOptions.find((item) => item.value === selectedMetric) ?? chartOptions[0];
  const chartData = useMemo(() => metrics.flatMap((m) => {
    const value = (m as any)[selectedMetric];
    return value == null ? [] : [{ date: m.date, value: selected.kind === "length" ? fromMetricLength(Number(value), unitSystem) : selected.kind === "weight" ? fromMetricWeight(Number(value), unitSystem) : Number(value) }];
  }), [metrics, selectedMetric, selected.kind, unitSystem]);
  const latest = metrics.at(-1);
  const first = metrics[0];
  const comparisonMetrics = comparisonProgramId === "all" ? metrics : metrics.filter((m) => m.programId != null && String(m.programId) === comparisonProgramId);
  const comparisonFirst = comparisonMetrics[0];
  const comparisonLatest = comparisonMetrics.at(-1);
  const comp = calculateBodyComposition({
    biologicalSex: calc.sex === "" ? null : calc.sex as "male" | "female",
    unitSystem,
    height: calc.height === "" ? null : Number(calc.height),
    weight: calc.weight === "" ? null : Number(calc.weight),
    neck: calc.neck === "" ? null : Number(calc.neck),
    waist: calc.waist === "" ? null : Number(calc.waist),
    hips: calc.hips === "" ? null : Number(calc.hips),
  });
  useEffect(() => {
    if (metricsQuery.isLoading || profileQuery.isLoading) return;
    const displayUnits = profile?.unitSystem ?? unitSystem;
    setCalc((previous) => ({
      ...previous,
      weight: previous.weight || (latest?.weight == null ? "" : String(fromMetricWeight(latest.weight, displayUnits))),
      neck: previous.neck || (latest?.neck == null ? "" : String(fromMetricLength(latest.neck, displayUnits))),
      waist: previous.waist || (latest?.waist == null ? "" : String(fromMetricLength(latest.waist, displayUnits))),
      hips: previous.hips || (latest?.hips == null ? "" : String(fromMetricLength(latest.hips, displayUnits))),
      height: previous.height || (profile?.heightCm == null ? "" : String(fromMetricLength(profile.heightCm, displayUnits))),
      sex: previous.sex || profile?.biologicalSex || "",
    }));
  }, [latest, profile, unitSystem, metricsQuery.isLoading, profileQuery.isLoading]);

  const invalidateMetrics = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/body-metrics"] });
    queryClient.invalidateQueries({ queryKey: ["/api/body-metrics/progress"] });
  };
  const clearBaselineQuery = () => {
    setLocation("/body");
  };
  const closeDialog = () => {
    setDialog(false);
    if (baselineProgramId !== null) {
      setBaselineProgramId(null);
      clearBaselineQuery();
    }
  };
  const openNew = () => { setEditingId(null); setBaselineProgramId(null); setEntryProgramId(activeProgram ? String(activeProgram.id) : "none"); setDraft(emptyDraft()); setSaveError(""); setDialog(true); };
  const openEdit = (metric: any) => {
    const next = emptyDraft();
    next.date = metric.date.slice(0, 10);
    setEntryProgramId(metric.programId == null ? "none" : String(metric.programId));
    fields.forEach(([key, , kind]) => {
      const v = metric[key];
      if (v != null) next[key] = String(kind === "weight" ? fromMetricWeight(Number(v), unitSystem) : kind === "length" ? fromMetricLength(Number(v), unitSystem) : v);
    });
    setDraft(next); setEditingId(metric.id); setSaveError(""); setDialog(true);
  };
  const saveMetric = () => {
    const payload: any = { date: draft.date };
    payload.programId = entryProgramId === "none" ? null : Number(entryProgramId);
    fields.forEach(([key, , kind]) => {
      const value = draft[key].trim();
      if (value !== "") payload[key] = kind === "weight" ? toMetricWeight(Number(value), unitSystem) : kind === "length" ? toMetricLength(Number(value), unitSystem) : Number(value);
    });
    if (Object.keys(payload).length === 1) { setSaveError("Add at least one measurement before saving."); return; }
    const done = () => { invalidateMetrics(); setDialog(false); if (baselineProgramId !== null) clearBaselineQuery(); setBaselineProgramId(null); };
    if (editingId != null) updateMetric.mutate({ id: editingId, data: payload }, { onSuccess: done, onError: () => setSaveError("Could not save this log. Try again.") });
    else createMetric.mutate({ data: payload }, { onSuccess: done, onError: () => setSaveError("Could not save this log. Try again.") });
  };
  const saveCalculator = () => {
    if (!profile) return;
    updateProfile.mutate({ data: {
      unitSystem,
      ...(calc.height ? { heightCm: toMetricLength(Number(calc.height), unitSystem) } : {}),
      ...(calc.sex ? { biologicalSex: calc.sex as "male" | "female" } : {}),
    } }, { onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/profile"] }) });
  };
  const display = (value: number | null | undefined, kind: string) => value == null ? "—" : `${(kind === "weight" ? fromMetricWeight(value, unitSystem) : kind === "length" ? fromMetricLength(value, unitSystem) : value).toFixed(1)} ${kind === "weight" ? weightLabel(unitSystem) : kind === "length" ? unitLabel(unitSystem) : "%"}`;
  const switchUnits = (next: "metric" | "imperial") => {
    if (next === unitSystem) return;
    setCalc((current) => ({
      ...current,
      height: current.height ? String(fromMetricLength(toMetricLength(Number(current.height), unitSystem), next)) : "",
      neck: current.neck ? String(fromMetricLength(toMetricLength(Number(current.neck), unitSystem), next)) : "",
      waist: current.waist ? String(fromMetricLength(toMetricLength(Number(current.waist), unitSystem), next)) : "",
      hips: current.hips ? String(fromMetricLength(toMetricLength(Number(current.hips), unitSystem), next)) : "",
      weight: current.weight ? String(fromMetricWeight(toMetricWeight(Number(current.weight), unitSystem), next)) : "",
    }));
    setUnitSystem(next);
  };
  const groups = [
    { title: "Torso", keys: ["chest", "shoulders", "waist", "hips"] },
    { title: "Arms", keys: ["leftBiceps", "rightBiceps", "leftTriceps", "rightTriceps", "leftForearm", "rightForearm", "leftArm", "rightArm"] },
    { title: "Legs", keys: ["leftThigh", "rightThigh", "leftCalf", "rightCalf"] },
  ];
  const changedGroup = (keys: string[]) => !!comparisonFirst && !!comparisonLatest && keys.some((key) =>
    (comparisonFirst as any)[key] != null && (comparisonLatest as any)[key] != null && Number((comparisonFirst as any)[key]) !== Number((comparisonLatest as any)[key])
  );
  const bmiMarker = comp.bmi == null ? null : Math.max(0, Math.min(100, ((comp.bmi - 15) / 20) * 100));
  const totalMass = (comp.leanMass ?? 0) + (comp.fatMass ?? 0);
  const leanPercent = totalMass > 0 ? ((comp.leanMass ?? 0) / totalMass) * 100 : null;

  if (metricsQuery.isLoading || profileQuery.isLoading || programsQuery.isLoading) return <div className="mx-auto max-w-6xl space-y-5 p-6"><div className="h-12 w-48 animate-pulse rounded-xl bg-muted" /><div className="h-64 animate-pulse rounded-2xl bg-muted" /><div className="h-40 animate-pulse rounded-2xl bg-muted" /></div>;
  if (metricsQuery.isError || profileQuery.isError || progressQuery.isError || programsQuery.isError) return <div className="mx-auto max-w-4xl rounded-2xl border bg-card p-8"><h2 className="text-xl font-bold">Body data could not load</h2><p className="mt-2 text-muted-foreground">Your logs are safe. Retry the connection to continue.</p><Button className="mt-5" onClick={() => { metricsQuery.refetch(); profileQuery.refetch(); progressQuery.refetch(); programsQuery.refetch(); }} data-testid="body-retry">Retry</Button></div>;

  return <main className="mx-auto max-w-6xl space-y-7 pb-10">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-primary"><Activity size={15} />Training record</div>
        <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Body, measured.</h1><p className="mt-2 max-w-xl text-muted-foreground">A steady record of scale weight and tape measurements—so change has context.</p></div>
      <Button onClick={openNew} className="h-11 rounded-full px-5 font-bold" data-testid="add-measurement"><Plus className="mr-2 h-4 w-4" />Log measurements</Button>
    </header>
    <section className="grid gap-4 sm:grid-cols-3">
      <div className="rounded-2xl border bg-card p-5"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Latest weight</p><p className="mt-2 text-3xl font-black">{display(latest?.weight, "weight")}</p><p className="mt-1 text-xs text-muted-foreground">{latest ? new Date(`${latest.date}T12:00:00`).toLocaleDateString() : "Log a first measurement"}</p></div>
      <div className="rounded-2xl border bg-card p-5"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Since first log</p><p className="mt-2 flex items-center gap-2 text-3xl font-black">{latest?.weight != null && first?.weight != null ? <>{latest.weight-first.weight > 0 ? <ArrowUpRight className="h-6 w-6 text-primary"/> : <ArrowDownRight className="h-6 w-6 text-emerald-600"/>}{display(Math.abs(latest.weight-first.weight), "weight")}</> : "—"}</p><p className="mt-1 text-xs text-muted-foreground">Scale change, earliest to latest</p></div>
      <div className="rounded-2xl border bg-secondary/50 p-5"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Training note</p><p className="mt-2 text-sm leading-relaxed">Measure under similar conditions each time. Trends matter more than a single reading.</p></div>
    </section>
    <div className="flex flex-wrap gap-2 border-b pb-3" role="tablist" aria-label="Body progress views">
      {(["trend", "compare", "calculator"] as const).map((tab) => <button key={tab} role="tab" aria-selected={view===tab} onClick={() => setView(tab)} data-testid={`body-tab-${tab}`} className={`rounded-full px-4 py-2 text-sm font-bold transition-colors ${view===tab ? "bg-foreground text-background" : "text-muted-foreground hover:bg-secondary"}`}>{tab === "trend" ? "Trend" : tab === "compare" ? "Entire body" : "Navy calculator"}</button>)}
    </div>
    {view === "trend" && <section className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(260px,.8fr)]">
      <div className="rounded-2xl border bg-card p-5 sm:p-7">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Progress line</p><h2 className="mt-1 text-2xl font-black">{selected.label} over time</h2></div>
          <Select value={selectedMetric} onValueChange={setSelectedMetric}><SelectTrigger className="w-48" data-testid="body-metric-select"><SelectValue /></SelectTrigger><SelectContent>{chartOptions.map((item) => <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}</SelectContent></Select>
        </div>
        {chartData.length < 2 ? <div className="flex h-64 flex-col items-center justify-center rounded-xl bg-secondary/50 text-center"><Ruler className="mb-3 h-8 w-8 text-primary"/><p className="font-semibold">{chartData.length ? "One reading logged" : "No readings for this metric yet"}</p><p className="mt-1 text-sm text-muted-foreground">Add another dated log to see its trend.</p></div> :
          <div className="h-72 w-full"><ResponsiveContainer><LineChart data={chartData} margin={{ top: 10, right: 8, left: -18, bottom: 4 }}><CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 5"/><XAxis dataKey="date" tickFormatter={(v) => new Date(`${v}T12:00:00`).toLocaleDateString(undefined,{month:"short",day:"numeric"})} tickLine={false} axisLine={false} fontSize={11}/><YAxis domain={["auto","auto"]} tickLine={false} axisLine={false} fontSize={11}/><Tooltip labelFormatter={(v) => new Date(`${v}T12:00:00`).toLocaleDateString()} formatter={(v: number) => [`${v.toFixed(1)} ${selected.kind==="weight"?weightLabel(unitSystem):selected.kind==="length"?unitLabel(unitSystem):"%"}`, selected.label]} contentStyle={{ borderRadius: 12, borderColor: "hsl(var(--border))", background: "hsl(var(--card))" }}/><Line dataKey="value" type="monotone" stroke="hsl(var(--primary))" strokeWidth={3} dot={{ r: 4, fill: "hsl(var(--card))", strokeWidth: 2 }} activeDot={{ r: 6 }}/></LineChart></ResponsiveContainer></div>}
      </div>
      <div className="rounded-2xl border bg-card p-5"><div className="mb-4 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Recent entries</p><h2 className="mt-1 text-xl font-black">Logbook</h2></div><Scale className="text-primary"/></div>
        {!metrics.length ? <div className="rounded-xl bg-secondary/50 p-6 text-center"><p className="font-semibold">A clean page.</p><p className="mt-1 text-sm text-muted-foreground">Your first entry will start the trend.</p></div> : <div className="max-h-[390px] space-y-2 overflow-y-auto pr-1">{[...metrics].reverse().slice(0,20).map((m) => <div key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-transparent bg-secondary/45 p-3 transition-colors hover:border-border">
          <button onClick={() => openEdit(m)} className="min-w-0 flex-1 text-left" data-testid={`edit-measurement-${m.id}`}><p className="font-bold">{display(m.weight,"weight")} <span className="font-normal text-muted-foreground">· {display(m.waist,"length")} waist</span></p><p className="text-xs text-muted-foreground">{new Date(`${m.date}T12:00:00`).toLocaleDateString()}</p></button>
          <Button variant="ghost" size="icon" aria-label="Delete measurement" data-testid={`delete-measurement-${m.id}`} onClick={() => { if (window.confirm("Delete this measurement log?")) deleteMetric.mutate({ id: m.id }, { onSuccess: invalidateMetrics }); }}><Trash2 className="h-4 w-4"/></Button>
        </div>)}</div>}</div>
    </section>}
    {view === "compare" && <section className="rounded-2xl border bg-card p-5 sm:p-7">
      <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Tape measure comparison</p><h2 className="mt-1 text-2xl font-black">Entire body</h2><p className="mt-1 text-sm text-muted-foreground">Circumference changes between your earliest and latest logs. This is not a direct measure of muscle mass.</p></div>
      <div className="mb-5 max-w-sm space-y-1.5"><span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Compare records from</span><Select value={comparisonProgramId} onValueChange={setComparisonProgramId}><SelectTrigger data-testid="comparison-program-select" className="h-11"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All logs</SelectItem>{programs.map((program)=><SelectItem key={program.id} value={String(program.id)}>{program.name}</SelectItem>)}</SelectContent></Select></div>
      {!comparisonFirst || !comparisonLatest || comparisonFirst.id === comparisonLatest.id ? <div className="rounded-xl bg-secondary/50 p-8 text-center text-sm text-muted-foreground">{comparisonProgramId === "all" ? "Log at least two entries to compare your measurements." : "This program needs at least two measurement logs for a comparison."}</div> : <div className="grid items-center gap-6 md:grid-cols-[.7fr_1.3fr]">
        <div className="mx-auto flex items-start justify-center gap-5 py-5 text-center">
          {[["Front",false],["Back",true]].map(([label,back])=><div key={String(label)} className="flex w-24 flex-col items-center">
            <span className="mb-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{String(label)}</span>
            <div className="h-8 w-8 rounded-full border-2 border-muted-foreground/50"/>
            <div className={`mt-1 h-24 w-20 rounded-[45%_45%_24%_24%] border-2 ${changedGroup(back ? ["shoulders","leftBiceps","rightBiceps","leftTriceps","rightTriceps"] : ["chest","shoulders","waist","hips"]) ? "border-primary bg-primary/10" : "border-muted-foreground/40"}`}/>
            <div className="flex gap-5"><div className={`h-16 w-4 rounded-full border-2 ${changedGroup(["leftBiceps","rightBiceps","leftTriceps","rightTriceps","leftForearm","rightForearm"]) ? "border-primary bg-primary/15" : "border-muted-foreground/40"}`}/><div className={`h-16 w-4 rounded-full border-2 ${changedGroup(["leftBiceps","rightBiceps","leftTriceps","rightTriceps","leftForearm","rightForearm"]) ? "border-primary bg-primary/15" : "border-muted-foreground/40"}`}/></div>
            <div className="mt-1 flex gap-4"><div className={`h-16 w-6 rounded-full border-2 ${changedGroup(["leftThigh","rightThigh","leftCalf","rightCalf"]) ? "border-primary bg-primary/15" : "border-muted-foreground/40"}`}/><div className={`h-16 w-6 rounded-full border-2 ${changedGroup(["leftThigh","rightThigh","leftCalf","rightCalf"]) ? "border-primary bg-primary/15" : "border-muted-foreground/40"}`}/></div>
          </div>)}
        </div>
        <div><div className="mb-3 flex justify-between text-xs text-muted-foreground"><span>Earlier · {new Date(`${comparisonFirst.date}T12:00:00`).toLocaleDateString()}</span><span>Latest · {new Date(`${comparisonLatest.date}T12:00:00`).toLocaleDateString()}</span></div><div className="space-y-2">{groups.map((group) => {
          const keys = group.keys.filter((key) => (comparisonFirst as any)[key] != null && (comparisonLatest as any)[key] != null);
          const deltas = keys.map((key) => ({ key, delta: Number((comparisonLatest as any)[key]) - Number((comparisonFirst as any)[key]) }));
          const changed = deltas.some((d) => Math.abs(d.delta) > .001);
          return <div key={group.title} className={`rounded-xl border p-4 ${changed ? "border-primary/40 bg-primary/5" : "bg-secondary/30"}`}><div className="flex items-center justify-between"><p className="font-bold">{group.title}</p><span className="text-xs font-semibold text-muted-foreground">{changed ? "Changed" : "No change recorded"}</span></div><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">{deltas.map(({key,delta})=><span key={key} className="text-muted-foreground">{key.replace(/([A-Z])/g," $1").replace(/^./,(s)=>s.toUpperCase())}: <b className={delta<0?"text-emerald-700":"text-foreground"}>{delta>0?"+":""}{fromMetricLength(delta,unitSystem).toFixed(1)} {unitLabel(unitSystem)}</b></span>)}</div></div>;
        })}</div></div>
      </div>}
    </section>}
    {view === "calculator" && <section className="grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
      <div className="rounded-2xl border bg-card p-5 sm:p-7"><div className="mb-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">US Navy method</p><h2 className="mt-1 text-2xl font-black">Body composition estimate</h2><p className="mt-1 text-sm text-muted-foreground">Tape measures are an estimate, not a diagnosis. Add your height and measurements for a useful snapshot.</p></div>
        <div className="mb-5 flex w-fit rounded-full bg-secondary p-1">{(["metric","imperial"] as const).map((u)=><button key={u} onClick={()=>switchUnits(u)} data-testid={`unit-${u}`} className={`rounded-full px-4 py-2 text-sm font-bold ${unitSystem===u?"bg-card shadow-sm":"text-muted-foreground"}`}>{u==="metric"?"Metric":"US"}</button>)}</div>
        <div className="mb-4 grid grid-cols-2 gap-3"><label className="space-y-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Sex for equation<Select value={calc.sex} onValueChange={(sex)=>setCalc({...calc,sex})}><SelectTrigger data-testid="calculator-sex" className="mt-1 h-11 text-sm normal-case tracking-normal"><SelectValue placeholder="Choose" /></SelectTrigger><SelectContent><SelectItem value="male">Male</SelectItem><SelectItem value="female">Female</SelectItem></SelectContent></Select></label>
          {[["height","Height",unitLabel(unitSystem)],["weight","Weight",weightLabel(unitSystem)],["neck","Neck",unitLabel(unitSystem)],["waist","Waist",unitLabel(unitSystem)],...(calc.sex==="female"?[["hips","Hips",unitLabel(unitSystem)]]:[])].map(([key,label,unit])=><label key={key} className="space-y-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{label} <span className="normal-case tracking-normal">({unit})</span><Input data-testid={`calculator-${key}`} type="number" inputMode="decimal" value={(calc as any)[key]} onChange={(e)=>setCalc({...calc,[key]:e.target.value})} placeholder={key==="height"&&profile?.heightCm?fromMetricLength(profile.heightCm,unitSystem).toFixed(1):""} className="mt-1 h-11 bg-background"/></label>)}
        </div>
        <Button onClick={saveCalculator} disabled={updateProfile.isPending} variant="outline" className="w-full" data-testid="save-calculator-profile">{updateProfile.isPending?"Saving…":"Save units and calculator profile"}</Button>
        {updateProfile.isError && <p role="alert" className="mt-2 text-sm text-destructive">Could not save calculator profile.</p>}
      </div>
      <div className="rounded-2xl bg-foreground p-5 text-background sm:p-7"><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Your snapshot</p><div className="mt-4 border-b border-background/15 pb-5"><p className="text-sm text-background/65">Body-fat estimate</p><p className="mt-1 text-5xl font-black">{comp.bodyFatPercent == null ? "—" : `${comp.bodyFatPercent.toFixed(1)}%`}</p><p className="mt-1 text-sm text-background/65">{comp.bodyFatCategory ?? "Enter sex and required measurements"}</p></div>
        <div className="mt-4 grid grid-cols-2 gap-3">{[
          ["BMI",comp.bmi?.toFixed(1),comp.bmiCategory],["Lean mass",comp.leanMass == null?null:`${unitSystem==="imperial"?fromMetricWeight(comp.leanMass,unitSystem).toFixed(1):comp.leanMass.toFixed(1)} ${weightLabel(unitSystem)}`,null],
          ["Fat mass",comp.fatMass == null?null:`${unitSystem==="imperial"?fromMetricWeight(comp.fatMass,unitSystem).toFixed(1):comp.fatMass.toFixed(1)} ${weightLabel(unitSystem)}`,null],
          ["Waist / height",comp.waistToHeightRatio?.toFixed(2),null],
        ].filter(([,value])=>value!=null).map(([label,value,detail])=><div key={label as string} className="rounded-xl bg-background/10 p-4"><p className="text-xs text-background/60">{label}</p><p className="mt-1 text-xl font-bold">{value}</p>{detail&&<p className="text-xs text-background/60">{detail}</p>}</div>)}</div>
        {bmiMarker !== null && <div className="mt-5 rounded-xl bg-background/10 p-4"><div className="flex items-center justify-between"><p className="text-sm font-bold">BMI range</p><p className="text-xs text-background/60">Current: {comp.bmiCategory}</p></div><div className="relative mt-4 flex h-3 overflow-visible rounded-full"><div className="w-[17.5%] rounded-l-full bg-amber-400"/><div className="w-[32.5%] bg-emerald-500"/><div className="w-1/4 bg-amber-500"/><div className="w-1/4 rounded-r-full bg-rose-500"/><div className="absolute -top-1.5 h-6 w-1 rounded-full border border-foreground bg-background" style={{left:`${bmiMarker}%`}}/></div><div className="mt-2 flex justify-between text-[9px] text-background/60"><span>Under 18.5</span><span>Normal · 18.5–24.9</span><span>Overweight · 25–29.9</span><span>30+</span></div></div>}
        {leanPercent !== null && comp.leanMass != null && comp.fatMass != null && <div className="mt-3 rounded-xl bg-background/10 p-4"><div className="flex items-center justify-between"><p className="text-sm font-bold">Mass estimate</p><p className="text-[10px] text-background/60">Derived from estimated body fat</p></div><div className="mt-3 flex h-3 overflow-hidden rounded-full bg-background/15"><div className="bg-primary" style={{width:`${leanPercent}%`}}/><div className="bg-amber-300" style={{width:`${100-leanPercent}%`}}/></div><div className="mt-2 flex justify-between text-xs"><span>Lean {display(comp.leanMass,"weight")}</span><span>Fat {display(comp.fatMass,"weight")}</span></div></div>}
        {profile?.dateOfBirth && <p className="mt-4 text-xs text-background/60">Derived age: {calculateAge(profile.dateOfBirth) ?? "—"}</p>}
      </div>
    </section>}
    {dialog && <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-3 sm:p-6" role="presentation" onMouseDown={(e)=>{if(e.target===e.currentTarget)closeDialog();}}>
      <div role="dialog" aria-modal="true" aria-labelledby="measurement-dialog-title" className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border bg-card p-5 shadow-2xl sm:p-7">
        <div className="mb-5 flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">{baselineProgramId !== null ? "Program baseline" : editingId?"Update log":"Training record"}</p><h2 id="measurement-dialog-title" className="mt-1 text-2xl font-black">{editingId?"Edit measurements":baselineProgramId !== null?"Record your baseline":"Log body measurements"}</h2><p className="mt-1 text-sm text-muted-foreground">{baselineProgramId !== null ? "This entry will be linked to your selected program." : "Leave fields blank when you did not measure them."}</p></div><Button variant="ghost" size="icon" onClick={closeDialog} data-testid="close-measurement-dialog"><X/></Button></div>
        <label className="mb-5 block max-w-xs space-y-1.5"><span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Training program</span><Select value={entryProgramId} onValueChange={setEntryProgramId}><SelectTrigger data-testid="entry-program-select" className="h-11"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">No program</SelectItem>{entryProgramId !== "none" && !programs.some((program) => String(program.id) === entryProgramId) && <SelectItem value={entryProgramId}>Program {entryProgramId}</SelectItem>}{programs.map((program)=><SelectItem key={program.id} value={String(program.id)}>{program.name}{program.isActive ? " · Active" : ""}</SelectItem>)}</SelectContent></Select></label>
        <label className="mb-5 block max-w-xs space-y-1.5"><span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Date recorded</span><Input type="date" data-testid="measurement-date" disabled={editingId !== null} value={draft.date} onChange={(e)=>setDraft({...draft,date:e.target.value})} className="h-11"/>{editingId !== null && <span className="block text-xs text-muted-foreground">Dates are fixed after an entry is created.</span>}</label>
        {["Scale & estimate","Torso","Arms","Legs"].map((group,index)=><div key={group} className="mb-5"><h3 className="mb-3 border-b pb-2 text-sm font-black uppercase tracking-wider">{group}</h3><div className="grid gap-3 sm:grid-cols-3">{fields.filter((f)=>index===0?["weight","bodyFat"].includes(f[0]):index===1?["neck","chest","waist","hips","shoulders"].includes(f[0]):index===2?f[0].toLowerCase().includes("bicep")||f[0].toLowerCase().includes("tricep")||f[0].toLowerCase().includes("forearm")||["leftArm","rightArm"].includes(f[0]):f[0].toLowerCase().includes("thigh")||f[0].toLowerCase().includes("calf")).map((field)=><FieldInput key={field[0]} field={field} value={draft[field[0]]} unitSystem={unitSystem} onChange={(v)=>setDraft({...draft,[field[0]]:v})}/>)}</div></div>)}
        {saveError && <p role="alert" className="mb-3 text-sm text-destructive">{saveError}</p>}
        <div className="flex justify-end gap-2 border-t pt-4"><Button variant="outline" onClick={closeDialog} data-testid="cancel-measurement">Cancel</Button><Button onClick={saveMetric} disabled={createMetric.isPending||updateMetric.isPending} data-testid="save-measurement">{createMetric.isPending||updateMetric.isPending?"Saving…":editingId?"Save changes":"Save log"}</Button></div>
      </div>
    </div>}
  </main>;
}
