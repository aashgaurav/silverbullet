import { useEffect, useMemo, useState } from "react";
import {
  useCreateBodyMetric, useDeleteBodyMetric, useGetBodyProgress, useGetProfile,
  useListBodyMetrics, useListPrograms, useUpdateBodyMetric, useUpdateProfile,
} from "@workspace/api-client-react";
import { calculateBodyComposition, calculateAge, fromMetricLength, fromMetricWeight, toMetricLength, toMetricWeight, getBodyMeasurementUnit, getWeightUnit, type BodyMeasurementUnit, type WeightUnit } from "@workspace/body-composition";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Plus, Ruler, Scale, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useLocation, useSearch } from "wouter";
import BodyPhotos from "@/pages/body-photos";
import {
  clampMeasurementHistoryPage,
  getMeasuredMeasurementFields,
  getMeasurementHistoryPageCount,
  getNextMeasurementHistoryPage,
  getPreviousMeasurementHistoryPage,
  hasMoreMeasurementHistory,
  MEASUREMENT_HISTORY_DEFAULT_PAGE_SIZE,
  MEASUREMENT_HISTORY_PAGE_SIZES,
  openMeasurementHistory,
} from "@/pages/body-history";

const fields = [
  ["weight", "Weight", "weight"], ["bodyFat", "Body fat", "percent"], ["neck", "Neck", "length"],
  ["chest", "Chest", "length"], ["waist", "Waist", "length"], ["hips", "Hips", "length"],
  ["shoulders", "Shoulders", "length"], ["leftBiceps", "Left bicep", "length"], ["rightBiceps", "Right bicep", "length"],
  ["leftTriceps", "Left tricep", "length"], ["rightTriceps", "Right tricep", "length"],
  ["leftForearm", "Left forearm", "length"], ["rightForearm", "Right forearm", "length"],
  ["leftThigh", "Left thigh", "length"], ["rightThigh", "Right thigh", "length"],
  ["leftCalf", "Left calf", "length"], ["rightCalf", "Right calf", "length"],
] as const;
type FieldKey = typeof fields[number][0];
type Draft = Record<FieldKey, string> & { date: string };
const emptyDraft = (): Draft => Object.fromEntries([["date", new Date().toISOString().slice(0, 10)], ...fields.map(([key]) => [key, ""])]) as Draft;
const unitLabel = (unit: string) => unit;
const weightLabel = (unit: string) => unit;
const chartOptions = [{ value: "weight", label: "Weight", kind: "weight" }, { value: "bodyFat", label: "Body fat", kind: "percent" }, ...fields.filter((f) => f[2] === "length").map(([value, label]) => ({ value, label, kind: "length" }))];
type ChangeStatus = "improvement" | "regression" | "mixed" | "unchanged";
type RegionStatus = ChangeStatus | "unmeasured";
type MuscleStatuses = Record<string, RegionStatus>;
const statusColor: Record<ChangeStatus, string> = {
  improvement: "#21866f", regression: "#c7544c", mixed: "#c99435", unchanged: "#a8afb6",
};
const statusName: Record<ChangeStatus, string> = {
  improvement: "Improving", regression: "Regressing", mixed: "Mixed change", unchanged: "No change",
};
const muscleMapPreviewMetrics = {
  earlier: {
    id: -1, date: "2025-12-18", chest: 91.44, shoulders: 116.84, waist: 91.44, hips: 99.06,
    leftBiceps: 33.02, rightBiceps: 33.02, leftTriceps: 30.48, rightTriceps: 30.48,
    bodyFat: 22,
  },
  latest: {
    id: -2, date: "2026-12-18", chest: 99.06, shoulders: 119.38, waist: 86.36, hips: 96.52,
    leftBiceps: 35.56, rightBiceps: 35.56, leftTriceps: 31.75, rightTriceps: 31.75,
    bodyFat: 17,
  },
};

function compareStatus(keys: string[], earlier: any, later: any): ChangeStatus {
  const outcomes = keys.flatMap((key) => {
    const start = earlier?.[key];
    const end = later?.[key];
    if (start == null || end == null) return [];
    const delta = Number(end) - Number(start);
    if (Math.abs(delta) < 0.001) return [];
    const decreaseIsGood = key === "waist" || key === "hips" || key === "bodyFat";
    return [(delta < 0) === decreaseIsGood ? "improvement" : "regression"];
  });
  if (!outcomes.length) return "unchanged";
  if (outcomes.includes("improvement") && outcomes.includes("regression")) return "mixed";
  return outcomes[0] as "improvement" | "regression";
}
function metricStatus(key: string, earlier: any, later: any): RegionStatus {
  const start = earlier?.[key];
  const end = later?.[key];
  if (start == null || end == null) return "unmeasured";
  const delta = Number(end) - Number(start);
  if (Math.abs(delta) < 0.001) return "unchanged";
  const decreaseIsGood = key === "waist" || key === "hips" || key === "bodyFat";
  return (delta < 0) === decreaseIsGood ? "improvement" : "regression";
}

function MuscleMap({ biologicalSex, statuses }: { biologicalSex?: string | null; statuses: MuscleStatuses }) {
  const sex = biologicalSex === "male" || biologicalSex === "female" ? biologicalSex : "neutral";
  const outline = sex === "male"
    ? "M59 37 C48 35 36 39 26 47 L7 65 L20 78 L40 59 L46 88 C47 105 50 120 54 131 L49 143 L57 152 L49 173 L43 229 L67 232 L75 170 L83 232 L107 229 L101 173 L93 152 L101 143 L96 131 C100 120 103 105 104 88 L110 59 L130 78 L143 65 L124 47 C114 39 102 35 91 37 C84 32 66 32 59 37 Z"
    : sex === "female"
      ? "M63 40 C55 39 47 42 39 48 L24 66 L35 78 L49 60 L53 88 C54 104 57 116 57 127 C51 134 43 139 36 145 Q32 150 40 155 L54 164 L49 174 L43 229 L67 232 L75 170 L83 232 L107 229 L101 174 L96 164 L110 155 Q118 150 114 145 C107 139 99 134 93 127 C93 116 96 104 97 88 L101 60 L115 78 L126 66 L111 48 C103 42 95 39 87 40 C82 36 68 36 63 40 Z"
      : "M60 39 C51 38 42 42 33 49 L18 66 L30 78 L45 61 L51 89 C52 104 55 117 56 129 L51 143 L57 152 L49 174 L43 229 L67 232 L75 170 L83 232 L107 229 L101 174 L93 152 L99 143 L94 129 C95 117 98 104 99 89 L105 61 L120 78 L132 66 L117 49 C108 42 99 38 90 39 C83 35 67 35 60 39 Z";
  const title = sex === "neutral" ? "Neutral athletic" : `${sex[0].toUpperCase()}${sex.slice(1)} athletic`;
  const fill = (key: string) => {
    const status = statuses[key] ?? "unmeasured";
    return status === "unmeasured" ? "#e8ebec" : statusColor[status];
  };
  const stroke = "#78828a";
  const shoulderLeft = sex === "male" ? "M32 49 Q50 39 72 46 L72 67 Q54 72 40 62 Z" : sex === "female" ? "M40 50 Q53 43 72 48 L72 66 Q58 69 46 62 Z" : "M37 50 Q52 42 72 47 L72 66 Q57 70 44 62 Z";
  const shoulderRight = sex === "male" ? "M118 49 Q100 39 78 46 L78 67 Q96 72 110 62 Z" : sex === "female" ? "M110 50 Q97 43 78 48 L78 66 Q92 69 104 62 Z" : "M113 50 Q98 42 78 47 L78 66 Q93 70 106 62 Z";
  const chestLeft = sex === "male" ? "M45 67 Q59 70 72 67 L72 90 Q60 95 50 85 Z" : sex === "female" ? "M51 67 Q61 70 72 68 L72 89 Q61 93 54 85 Z" : "M49 67 Q60 70 72 68 L72 89 Q60 94 52 85 Z";
  const chestRight = sex === "male" ? "M105 67 Q91 70 78 67 L78 90 Q90 95 100 85 Z" : sex === "female" ? "M99 67 Q89 70 78 68 L78 89 Q89 93 96 85 Z" : "M101 67 Q90 70 78 68 L78 89 Q90 94 98 85 Z";
  const waistLeft = sex === "male" ? "M50 91 Q61 94 72 91 L72 112 Q61 116 54 110 Z" : sex === "female" ? "M57 91 Q64 94 72 91 L72 111 Q64 114 59 109 Z" : "M53 91 Q62 94 72 91 L72 112 Q62 116 55 110 Z";
  const waistRight = sex === "male" ? "M102 91 Q91 94 78 91 L78 112 Q89 116 96 110 Z" : sex === "female" ? "M93 91 Q86 94 78 91 L78 111 Q86 114 91 109 Z" : "M97 91 Q88 94 78 91 L78 112 Q88 116 95 110 Z";
  const backWaistLeft = sex === "male" ? "M46 67 Q60 72 72 67 L72 101 Q61 108 51 100 Z" : sex === "female" ? "M56 67 Q64 71 72 67 L72 99 Q64 104 58 98 Z" : "M51 67 Q61 71 72 67 L72 100 Q61 106 54 99 Z";
  const backWaistRight = sex === "male" ? "M104 67 Q90 72 78 67 L78 101 Q89 108 99 100 Z" : sex === "female" ? "M94 67 Q86 71 78 67 L78 99 Q86 104 92 98 Z" : "M99 67 Q89 71 78 67 L78 100 Q89 106 96 99 Z";
  const hipLeft = sex === "female" ? "M37 111 Q55 117 72 113 L75 139 Q54 142 43 132 Z" : "M47 111 Q60 116 72 113 L75 139 Q61 141 51 132 Z";
  const hipRight = sex === "female" ? "M113 111 Q95 117 78 113 L75 139 Q96 142 107 132 Z" : "M103 111 Q90 116 78 113 L75 139 Q89 141 99 132 Z";
  const region = (d: string, key: string, label: string) => {
    const status = statuses[key] ?? "unmeasured";
    return <path key={label} d={d} fill={fill(key)} stroke={stroke} strokeWidth="1.3" strokeLinejoin="round" aria-label={`${label}: ${status === "unmeasured" ? "Not measured in both entries" : statusName[status]}`}/>;
  };
  const face = (back: boolean, x: number) => <g key={back ? "back" : "front"} transform={`translate(${x} 12) scale(1.1)`}>
    <path d={outline} fill="#e8ebec" stroke={stroke} strokeWidth="2" strokeLinejoin="round" aria-hidden="true"/>
    <circle cx="75" cy="22" r="13" fill="#e8ebec" stroke={stroke} strokeWidth="2" aria-hidden="true"/>
    <path d="M63 35 L87 35 L87 44 L63 44 Z" fill="#e8ebec" stroke={stroke} strokeWidth="1.5" aria-hidden="true"/>
    {back ? <>
      {region(shoulderLeft,"shoulders","Left posterior shoulder")}
      {region(shoulderRight,"shoulders","Right posterior shoulder")}
      {region(backWaistLeft,"waist","Left back waist")}
      {region(backWaistRight,"waist","Right back waist")}
      {region("M31 59 L42 65 L50 82 L42 89 L34 76 Z","leftTriceps","Left triceps")}
      {region("M119 59 L108 65 L100 82 L108 89 L116 76 Z","rightTriceps","Right triceps")}
    </> : <>
      {region(shoulderLeft,"shoulders","Left shoulder")}
      {region(shoulderRight,"shoulders","Right shoulder")}
      {region(chestLeft,"chest","Left chest")}
      {region(chestRight,"chest","Right chest")}
      {region(waistLeft,"waist","Left waist")}
      {region(waistRight,"waist","Right waist")}
      {region("M31 59 L42 65 L50 82 L42 89 L34 76 Z","leftBiceps","Left biceps")}
      {region("M119 59 L108 65 L100 82 L108 89 L116 76 Z","rightBiceps","Right biceps")}
    </>}
    {region("M42 88 L50 82 L57 99 L49 108 L42 101 L35 99 Z", "leftForearm", "Left forearm")}
    {region("M108 88 L100 82 L93 99 L101 108 L108 101 L115 99 Z", "rightForearm", "Right forearm")}
    {region("M51 132 Q62 137 73 136 L69 170 L48 171 Z","leftThigh","Left thigh")}
    {region("M99 132 Q88 137 77 136 L81 170 L102 171 Z","rightThigh","Right thigh")}
    {region("M48 174 L69 174 L64 203 L46 203 Z M46 205 L65 205 L65 228 L43 228 Z","leftCalf","Left calf")}
    {region("M102 174 L81 174 L86 203 L104 203 Z M104 205 L85 205 L85 228 L107 228 Z","rightCalf","Right calf")}
    {region(hipLeft,"hips","Left hip")}
    {region(hipRight,"hips","Right hip")}
    <path d={outline} fill="none" stroke={statuses.bodyFat === "unmeasured" ? stroke : statusColor[statuses.bodyFat]} strokeWidth={statuses.bodyFat === "unmeasured" || statuses.bodyFat === "unchanged" ? 1.4 : 3} strokeLinejoin="round" aria-label={`Body-fat estimate: ${statuses.bodyFat === "unmeasured" ? "Not measured in both entries" : statusName[statuses.bodyFat]}`}/>
    <text x="75" y="253" textAnchor="middle" fontSize="11" fontWeight="700" letterSpacing="1.8" fill="#56616a">{back ? "BACK" : "FRONT"}</text>
  </g>;
  return <figure className="w-full" aria-labelledby="muscle-map-label">
    <svg className="mx-auto block h-auto w-full max-w-[620px]" viewBox="0 0 440 300" role="img" aria-labelledby="muscle-map-label muscle-map-desc">
      <title id="muscle-map-label">{title} body measurement map</title>
      <desc id="muscle-map-desc">Front and back athletic silhouettes. Only changed measured regions use heat colors; unchanged regions are gray and unmeasured regions remain light neutral.</desc>
      {face(false, 4)}{face(true, 232)}
    </svg>
    <figcaption className="mt-1 text-center text-xs text-muted-foreground">{title} proportions · muscle circumferences are training context, not a direct measure of muscle mass</figcaption>
  </figure>;
}

export function BodyHeatmapSnapshot({ biologicalSex }: { biologicalSex: "male" | "female" }) {
  const statuses: MuscleStatuses = {
    chest: "improvement",
    shoulders: "improvement",
    waist: "improvement",
    hips: "improvement",
    leftBiceps: "improvement",
    rightBiceps: "improvement",
    leftTriceps: "improvement",
    rightTriceps: "improvement",
    leftForearm: "improvement",
    rightForearm: "improvement",
    bodyFat: "improvement",
  };
  return <MuscleMap biologicalSex={biologicalSex} statuses={statuses}/>;
}

function FieldInput({ field, value, onChange, weightUnit, bodyMeasurementUnit }: { field: typeof fields[number]; value: string; onChange: (value: string) => void; weightUnit: WeightUnit; bodyMeasurementUnit: BodyMeasurementUnit }) {
  const [key, label, kind] = field;
  return <label className="block space-y-1.5">
    <span className="text-[11px] font-semibold uppercase tracking-[.12em] text-muted-foreground">{label}{kind !== "percent" && <span className="ml-1 normal-case tracking-normal">({kind === "weight" ? weightLabel(weightUnit) : unitLabel(bodyMeasurementUnit)})</span>}</span>
    <Input data-testid={`measurement-${key}`} aria-label={label} inputMode="decimal" type="number" min="0" step={kind === "percent" ? "0.1" : "0.1"} value={value} onChange={(e) => onChange(e.target.value)} className="h-11 bg-background" />
  </label>;
}

export default function Body() {
  const search = useSearch();
  const [, setLocation] = useLocation();
  const previewSexParam = import.meta.env.DEV ? new URLSearchParams(search).get("muscleMapPreview") : null;
  const muscleMapPreviewSex = previewSexParam === "male" || previewSexParam === "female" ? previewSexParam : null;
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
  const weightUnit = getWeightUnit(profile);
  const bodyMeasurementUnit = getBodyMeasurementUnit(profile);
  const [view, setView] = useState<"trend" | "compare" | "calculator">("trend");
  const [selectedMetric, setSelectedMetric] = useState("weight");
  const [dialog, setDialog] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyPage, setHistoryPage] = useState(0);
  const [historyPageSize, setHistoryPageSize] = useState(MEASUREMENT_HISTORY_DEFAULT_PAGE_SIZE);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [baselineProgramId, setBaselineProgramId] = useState<number | null>(null);
  const [entryProgramId, setEntryProgramId] = useState("unset");
  const [comparisonProgramId, setComparisonProgramId] = useState("all");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [calc, setCalc] = useState({ height: "", weight: "", neck: "", waist: "", hips: "", sex: profile?.biologicalSex ?? "" });
  const [saveError, setSaveError] = useState("");
  useEffect(() => {
    if (profile) {
      setCalc((previous) => ({
        ...previous,
        sex: previous.sex || profile.biologicalSex || "",
        height: previous.height || (profile.heightCm == null ? "" : String(fromMetricLength(profile.heightCm, bodyMeasurementUnit))),
      }));
    }
  }, [profile, bodyMeasurementUnit]);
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
  useEffect(() => {
    if (muscleMapPreviewSex) {
      setView("compare");
      setComparisonProgramId("all");
    }
  }, [muscleMapPreviewSex]);

  const selected = chartOptions.find((item) => item.value === selectedMetric) ?? chartOptions[0];
  const historyEntries = [...metrics].reverse();
  const historyPageCount = getMeasurementHistoryPageCount(historyEntries.length, historyPageSize);
  const currentHistoryPage = clampMeasurementHistoryPage(historyPage, historyPageCount);
  const visibleHistoryEntries = historyEntries.slice(currentHistoryPage * historyPageSize, (currentHistoryPage + 1) * historyPageSize);
  const recentMetrics = historyEntries.slice(0, 5);
  useEffect(() => {
    setHistoryPage((page) => clampMeasurementHistoryPage(page, historyPageCount));
  }, [historyPageCount]);
  const chartData = useMemo(() => metrics.flatMap((m) => {
    const value = (m as any)[selectedMetric];
    return value == null ? [] : [{ date: m.date, value: selected.kind === "length" ? fromMetricLength(Number(value), bodyMeasurementUnit) : selected.kind === "weight" ? fromMetricWeight(Number(value), weightUnit) : Number(value) }];
  }), [metrics, selectedMetric, selected.kind, bodyMeasurementUnit, weightUnit]);
  const latest = metrics.at(-1);
  const first = metrics[0];
  const comparisonMetrics = comparisonProgramId === "all" ? metrics : metrics.filter((m) => m.programId != null && String(m.programId) === comparisonProgramId);
  const comparisonFirst = muscleMapPreviewSex ? muscleMapPreviewMetrics.earlier : comparisonMetrics[0];
  const comparisonLatest = muscleMapPreviewSex ? muscleMapPreviewMetrics.latest : comparisonMetrics.at(-1);
  const comp = calculateBodyComposition({
    biologicalSex: calc.sex === "" ? null : calc.sex as "male" | "female",
    weightUnit,
    bodyMeasurementUnit,
    height: calc.height === "" ? null : Number(calc.height),
    weight: calc.weight === "" ? null : Number(calc.weight),
    neck: calc.neck === "" ? null : Number(calc.neck),
    waist: calc.waist === "" ? null : Number(calc.waist),
    hips: calc.hips === "" ? null : Number(calc.hips),
  });
  useEffect(() => {
    if (metricsQuery.isLoading || profileQuery.isLoading) return;
    setCalc((previous) => ({
      ...previous,
      weight: previous.weight || (latest?.weight == null ? "" : String(fromMetricWeight(latest.weight, weightUnit))),
      neck: previous.neck || (latest?.neck == null ? "" : String(fromMetricLength(latest.neck, bodyMeasurementUnit))),
      waist: previous.waist || (latest?.waist == null ? "" : String(fromMetricLength(latest.waist, bodyMeasurementUnit))),
      hips: previous.hips || (latest?.hips == null ? "" : String(fromMetricLength(latest.hips, bodyMeasurementUnit))),
      height: previous.height || (profile?.heightCm == null ? "" : String(fromMetricLength(profile.heightCm, bodyMeasurementUnit))),
      sex: previous.sex || profile?.biologicalSex || "",
    }));
  }, [latest, profile, weightUnit, bodyMeasurementUnit, metricsQuery.isLoading, profileQuery.isLoading]);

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
      if (v != null) next[key] = String(kind === "weight" ? fromMetricWeight(Number(v), weightUnit) : kind === "length" ? fromMetricLength(Number(v), bodyMeasurementUnit) : v);
    });
    setDraft(next); setEditingId(metric.id); setSaveError(""); setDialog(true);
  };
  const saveMetric = () => {
    const payload: any = { date: draft.date };
    payload.programId = entryProgramId === "none" ? null : Number(entryProgramId);
    fields.forEach(([key, , kind]) => {
      const value = draft[key].trim();
      if (value !== "") payload[key] = kind === "weight" ? toMetricWeight(Number(value), weightUnit) : kind === "length" ? toMetricLength(Number(value), bodyMeasurementUnit) : Number(value);
    });
    if (Object.keys(payload).length === 1) { setSaveError("Add at least one measurement before saving."); return; }
    const done = () => { invalidateMetrics(); setDialog(false); if (baselineProgramId !== null) clearBaselineQuery(); setBaselineProgramId(null); };
    if (editingId != null) updateMetric.mutate({ id: editingId, data: payload }, { onSuccess: done, onError: () => setSaveError("Could not save this log. Try again.") });
    else createMetric.mutate({ data: payload }, { onSuccess: done, onError: () => setSaveError("Could not save this log. Try again.") });
  };
  const saveCalculator = () => {
    if (!profile) return;
    updateProfile.mutate({ data: {
      ...(calc.height ? { heightCm: toMetricLength(Number(calc.height), bodyMeasurementUnit) } : {}),
      ...(calc.sex ? { biologicalSex: calc.sex as "male" | "female" } : {}),
    } }, { onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/profile"] }) });
  };
  const display = (value: number | null | undefined, kind: string) => value == null ? "—" : `${(kind === "weight" ? fromMetricWeight(value, weightUnit) : kind === "length" ? fromMetricLength(value, bodyMeasurementUnit) : value).toFixed(1)}${kind === "percent" ? "%" : ` ${kind === "weight" ? weightLabel(weightUnit) : unitLabel(bodyMeasurementUnit)}`}`;
  const renderMeasurementSummary = (measurement: object) => {
    const measuredFields = getMeasuredMeasurementFields(measurement, fields);
    if (!measuredFields.length) return "No measurements recorded";
    return measuredFields.map(([key, label, kind], index) => <span key={key}>
      {index > 0 && <span className="px-1 text-muted-foreground">·</span>}
      {display(Reflect.get(measurement, key) as number | null | undefined, kind)}
      {key !== "weight" && <span className="ml-1 font-normal text-muted-foreground">{label.toLowerCase()}</span>}
    </span>);
  };
  const muscleStatuses: MuscleStatuses = {
    chest: metricStatus("chest", comparisonFirst, comparisonLatest),
    shoulders: metricStatus("shoulders", comparisonFirst, comparisonLatest),
    waist: metricStatus("waist", comparisonFirst, comparisonLatest),
    hips: metricStatus("hips", comparisonFirst, comparisonLatest),
    leftBiceps: metricStatus("leftBiceps", comparisonFirst, comparisonLatest),
    rightBiceps: metricStatus("rightBiceps", comparisonFirst, comparisonLatest),
    leftTriceps: metricStatus("leftTriceps", comparisonFirst, comparisonLatest),
    rightTriceps: metricStatus("rightTriceps", comparisonFirst, comparisonLatest),
    leftForearm: metricStatus("leftForearm", comparisonFirst, comparisonLatest),
    rightForearm: metricStatus("rightForearm", comparisonFirst, comparisonLatest),
    leftThigh: metricStatus("leftThigh", comparisonFirst, comparisonLatest),
    rightThigh: metricStatus("rightThigh", comparisonFirst, comparisonLatest),
    leftCalf: metricStatus("leftCalf", comparisonFirst, comparisonLatest),
    rightCalf: metricStatus("rightCalf", comparisonFirst, comparisonLatest),
    bodyFat: metricStatus("bodyFat", comparisonFirst, comparisonLatest),
  };
  const comparisonGroups = [
    { title: "Chest", keys: ["chest"], kind: "length" },
    { title: "Shoulders", keys: ["shoulders"], kind: "length" },
    { title: "Waist", keys: ["waist"], kind: "length" },
    { title: "Hips", keys: ["hips"], kind: "length" },
    { title: "Arms", keys: ["leftBiceps","rightBiceps","leftTriceps","rightTriceps","leftForearm","rightForearm"], kind: "length" },
    { title: "Legs", keys: ["leftThigh","rightThigh","leftCalf","rightCalf"], kind: "length" },
    { title: "Body fat", keys: ["bodyFat"], kind: "percent" },
  ];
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
          <div className="h-72 w-full"><ResponsiveContainer><LineChart data={chartData} margin={{ top: 10, right: 8, left: -18, bottom: 4 }}><CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 5"/><XAxis dataKey="date" tickFormatter={(v) => new Date(`${v}T12:00:00`).toLocaleDateString(undefined,{month:"short",day:"numeric"})} tickLine={false} axisLine={false} fontSize={11}/><YAxis domain={["auto","auto"]} tickLine={false} axisLine={false} fontSize={11}/><Tooltip labelFormatter={(v) => new Date(`${v}T12:00:00`).toLocaleDateString()} formatter={(v: number) => [`${v.toFixed(1)} ${selected.kind==="weight"?weightLabel(weightUnit):selected.kind==="length"?unitLabel(bodyMeasurementUnit):"%"}`, selected.label]} contentStyle={{ borderRadius: 12, borderColor: "hsl(var(--border))", background: "hsl(var(--card))" }}/><Line dataKey="value" type="monotone" stroke="hsl(var(--primary))" strokeWidth={3} dot={{ r: 4, fill: "hsl(var(--card))", strokeWidth: 2 }} activeDot={{ r: 6 }}/></LineChart></ResponsiveContainer></div>}
      </div>
      <div className="rounded-2xl border bg-card p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Recent entries</p><h2 className="mt-1 text-xl font-black">Logbook</h2></div>
          <div className="flex items-center gap-2">
            {hasMoreMeasurementHistory(historyEntries.length) && <Button variant="link" size="sm" className="h-auto px-2 py-1 text-sm font-bold text-primary underline underline-offset-4" onClick={() => openMeasurementHistory(setHistoryPage, setHistoryOpen)} data-testid="button-view-more-measurements">View More <ChevronRight className="h-4 w-4"/></Button>}
            <Scale className="shrink-0 text-primary"/>
          </div>
        </div>
        {!recentMetrics.length ? <div className="rounded-xl bg-secondary/50 p-6 text-center"><p className="font-semibold">A clean page.</p><p className="mt-1 text-sm text-muted-foreground">Your first entry will start the trend.</p></div> : <div className="space-y-2">
          {recentMetrics.map((m) => <div key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-transparent bg-secondary/45 p-3 transition-colors hover:border-border">
            <button onClick={() => openEdit(m)} className="min-w-0 flex-1 text-left" data-testid={`edit-measurement-${m.id}`}><p className="font-bold">{renderMeasurementSummary(m)}</p><p className="text-xs text-muted-foreground">{new Date(`${m.date}T12:00:00`).toLocaleDateString()}</p></button>
            <Button variant="ghost" size="icon" aria-label="Delete measurement" data-testid={`delete-measurement-${m.id}`} onClick={() => { if (window.confirm("Delete this measurement log?")) deleteMetric.mutate({ id: m.id }, { onSuccess: invalidateMetrics }); }}><Trash2 className="h-4 w-4"/></Button>
          </div>)}
        </div>}
      </div>
    </section>}
    <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
      <DialogContent className="flex max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl flex-col overflow-hidden p-4 sm:p-6">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="font-black uppercase tracking-tight">Measurement history</DialogTitle>
          <DialogDescription>Browse your body measurements, newest first. Select an entry to edit it.</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted-foreground">Entries per page</span>
            <Select value={String(historyPageSize)} onValueChange={(value) => { setHistoryPageSize(Number(value)); setHistoryPage(0); }}>
              <SelectTrigger className="w-24" aria-label="Measurements per page" data-testid="select-measurement-page-size"><SelectValue /></SelectTrigger>
              <SelectContent>{MEASUREMENT_HISTORY_PAGE_SIZES.map((size) => <SelectItem key={size} value={String(size)}>{size}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1" aria-live="polite">
            {!historyEntries.length ? (
              <p className="py-8 text-center text-muted-foreground">No measurement entries yet.</p>
            ) : visibleHistoryEntries.map((m) => <div key={m.id} className="flex items-center justify-between gap-3 rounded-xl border border-transparent bg-secondary/45 p-3 transition-colors hover:border-border">
              <button onClick={() => { setHistoryOpen(false); openEdit(m); }} className="min-w-0 flex-1 text-left" data-testid={`edit-measurement-history-${m.id}`}>
                <p className="font-bold">{renderMeasurementSummary(m)}</p>
                <p className="text-xs text-muted-foreground">{new Date(`${m.date}T12:00:00`).toLocaleDateString()}</p>
              </button>
              <Button variant="ghost" size="icon" aria-label={`Delete measurement from ${new Date(`${m.date}T12:00:00`).toLocaleDateString()}`} data-testid={`delete-measurement-history-${m.id}`} onClick={() => { if (window.confirm("Delete this measurement log?")) deleteMetric.mutate({ id: m.id }, { onSuccess: invalidateMetrics }); }}><Trash2 className="h-4 w-4"/></Button>
            </div>)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <span className="text-sm text-muted-foreground">Page {historyPageCount ? currentHistoryPage + 1 : 0} of {historyPageCount}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={currentHistoryPage === 0} onClick={() => setHistoryPage((page) => getPreviousMeasurementHistoryPage(page))} data-testid="button-newer-measurements"><ChevronLeft className="h-4 w-4"/> Newer</Button>
              <Button variant="outline" size="sm" disabled={currentHistoryPage >= historyPageCount - 1} onClick={() => setHistoryPage((page) => getNextMeasurementHistoryPage(page, historyPageCount))} data-testid="button-older-measurements">Older <ChevronRight className="h-4 w-4"/></Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
    {view === "compare" && <section className="rounded-2xl border bg-card p-5 sm:p-7">
      <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Tape measure comparison</p><h2 className="mt-1 text-2xl font-black">Entire body</h2><p className="mt-1 text-sm text-muted-foreground">Circumference changes between your earliest and latest logs. This is not a direct measure of muscle mass.</p></div>
      <div className="mb-5 max-w-sm space-y-1.5"><span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Compare records from</span><Select value={comparisonProgramId} onValueChange={setComparisonProgramId}><SelectTrigger data-testid="comparison-program-select" className="h-11"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">All logs</SelectItem>{programs.map((program)=><SelectItem key={program.id} value={String(program.id)}>{program.name}</SelectItem>)}</SelectContent></Select></div>
      {!comparisonFirst || !comparisonLatest || comparisonFirst.id === comparisonLatest.id ? <div className="rounded-xl bg-secondary/50 p-8 text-center text-sm text-muted-foreground">{comparisonProgramId === "all" ? "Log at least two entries to compare your measurements." : "This program needs at least two measurement logs for a comparison."}</div> : <div className="grid items-start gap-6 lg:grid-cols-[minmax(300px,.95fr)_minmax(0,1.05fr)]">
        <div className="rounded-2xl bg-secondary/35 p-4 sm:p-5">
          <MuscleMap biologicalSex={muscleMapPreviewSex ?? profile?.biologicalSex} statuses={muscleStatuses}/>
          <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2" role="list" aria-label="Body map change legend">
          {(["improvement","mixed","regression","unchanged"] as ChangeStatus[]).map((status)=><div key={status} className="flex items-center gap-2 text-xs text-muted-foreground" role="listitem"><span className="h-3 w-3 shrink-0 rounded-full" style={{backgroundColor:statusColor[status]}} aria-hidden="true"/><span>{statusName[status]}</span></div>)}
            <div className="flex items-center gap-2 text-xs text-muted-foreground" role="listitem"><span className="h-3 w-3 shrink-0 rounded-full border border-border bg-[#e8ebec]" aria-hidden="true"/><span>Not measured</span></div>
          </div>
          {muscleMapPreviewSex && <p className="mt-3 text-center text-xs text-muted-foreground" data-testid="muscle-map-preview-note">Illustrative example · chest 36″ → 39″ · body fat 22% → 17%</p>}
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">Increases in muscle circumferences and decreases in waist, hip, or body-fat measurements are marked as improving. This visualization does not directly measure muscle mass.</p>
        </div>
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>Earlier · {new Date(`${comparisonFirst.date}T12:00:00`).toLocaleDateString()}</span><span>Latest · {new Date(`${comparisonLatest.date}T12:00:00`).toLocaleDateString()}</span></div>
          <div className="space-y-2" role="list" aria-label="Measurement change details">{comparisonGroups.map((group) => {
            const keys = group.keys.filter((key) => (comparisonFirst as any)[key] != null && (comparisonLatest as any)[key] != null);
            const deltas = keys.map((key) => ({ key, delta: Number((comparisonLatest as any)[key]) - Number((comparisonFirst as any)[key]) }));
            const status = compareStatus(group.keys, comparisonFirst, comparisonLatest);
            return <div key={group.title} role="listitem" aria-label={`${group.title}: ${statusName[status]}`} className="rounded-xl border p-3 sm:p-4" style={{borderColor:`${statusColor[status]}66`,backgroundColor:`${statusColor[status]}0c`}}>
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold">{group.title}</p><span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{color:statusColor[status]}}><span className="h-2 w-2 rounded-full" style={{backgroundColor:statusColor[status]}} aria-hidden="true"/>{statusName[status]}</span></div>
              {deltas.length ? <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">{deltas.map(({key,delta})=><span key={key}>{key.replace(/([A-Z])/g," $1").replace(/^./,(s)=>s.toUpperCase())}: <b style={{color:statusColor[compareStatus([key],comparisonFirst,comparisonLatest)]}}>{delta>0?"+":""}{group.kind==="percent"?`${delta.toFixed(1)} pp`:`${fromMetricLength(delta,bodyMeasurementUnit).toFixed(1)} ${unitLabel(bodyMeasurementUnit)}`}</b></span>)}</div> : <p className="mt-2 text-xs text-muted-foreground">Not measured in both entries.</p>}
            </div>;
          })}</div>
        </div>
      </div>}
    </section>}
    {view === "calculator" && <section className="grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
      <div className="rounded-2xl border bg-card p-5 sm:p-7"><div className="mb-5"><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">US Navy method</p><h2 className="mt-1 text-2xl font-black">Body composition estimate</h2><p className="mt-1 text-sm text-muted-foreground">Tape measures are an estimate, not a diagnosis. Add your height and measurements for a useful snapshot.</p></div>
        <div className="mb-4 grid grid-cols-2 gap-3"><label className="space-y-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Sex for equation<Select value={calc.sex} onValueChange={(sex)=>setCalc({...calc,sex})}><SelectTrigger data-testid="calculator-sex" className="mt-1 h-11 text-sm normal-case tracking-normal"><SelectValue placeholder="Choose" /></SelectTrigger><SelectContent><SelectItem value="male">Male</SelectItem><SelectItem value="female">Female</SelectItem></SelectContent></Select></label>
          {[["height","Height",bodyMeasurementUnit],["weight","Weight",weightUnit],["neck","Neck",bodyMeasurementUnit],["waist","Waist",bodyMeasurementUnit],...(calc.sex==="female"?[["hips","Hips",bodyMeasurementUnit]]:[])].map(([key,label,unit])=><label key={key} className="space-y-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{label} <span className="normal-case tracking-normal">({unit})</span><Input data-testid={`calculator-${key}`} type="number" inputMode="decimal" value={(calc as any)[key]} onChange={(e)=>setCalc({...calc,[key]:e.target.value})} placeholder={key==="height"&&profile?.heightCm?fromMetricLength(profile.heightCm,bodyMeasurementUnit).toFixed(1):""} className="mt-1 h-11 bg-background"/></label>)}
        </div>
        <Button onClick={saveCalculator} disabled={updateProfile.isPending} variant="outline" className="w-full" data-testid="save-calculator-profile">{updateProfile.isPending?"Saving…":"Save calculator profile"}</Button>
        {updateProfile.isError && <p role="alert" className="mt-2 text-sm text-destructive">Could not save calculator profile.</p>}
      </div>
      <div className="rounded-2xl bg-foreground p-5 text-background sm:p-7"><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">Your snapshot</p><div className="mt-4 border-b border-background/15 pb-5"><p className="text-sm text-background/65">Body-fat estimate</p><p className="mt-1 text-5xl font-black">{comp.bodyFatPercent == null ? "—" : `${comp.bodyFatPercent.toFixed(1)}%`}</p><p className="mt-1 text-sm text-background/65">{comp.bodyFatCategory ?? "Enter sex and required measurements"}</p></div>
        <div className="mt-4 grid grid-cols-2 gap-3">{[
          ["BMI",comp.bmi?.toFixed(1),comp.bmiCategory],["Lean mass",comp.leanMass == null?null:`${fromMetricWeight(comp.leanMass,weightUnit).toFixed(1)} ${weightLabel(weightUnit)}`,null],
          ["Fat mass",comp.fatMass == null?null:`${fromMetricWeight(comp.fatMass,weightUnit).toFixed(1)} ${weightLabel(weightUnit)}`,null],
          ["Waist / height",comp.waistToHeightRatio?.toFixed(2),null],
        ].filter(([,value])=>value!=null).map(([label,value,detail])=><div key={label as string} className="rounded-xl bg-background/10 p-4"><p className="text-xs text-background/60">{label}</p><p className="mt-1 text-xl font-bold">{value}</p>{detail&&<p className="text-xs text-background/60">{detail}</p>}</div>)}</div>
        {bmiMarker !== null && <div className="mt-5 rounded-xl bg-background/10 p-4"><div className="flex items-center justify-between"><p className="text-sm font-bold">BMI range</p><p className="text-xs text-background/60">Current: {comp.bmiCategory}</p></div><div className="relative mt-4 flex h-3 overflow-visible rounded-full"><div className="w-[17.5%] rounded-l-full bg-amber-400"/><div className="w-[32.5%] bg-emerald-500"/><div className="w-1/4 bg-amber-500"/><div className="w-1/4 rounded-r-full bg-rose-500"/><div className="absolute -top-1.5 h-6 w-1 rounded-full border border-foreground bg-background" style={{left:`${bmiMarker}%`}}/></div><div className="mt-2 flex justify-between text-[9px] text-background/60"><span>Under 18.5</span><span>Normal · 18.5–24.9</span><span>Overweight · 25–29.9</span><span>30+</span></div></div>}
        {leanPercent !== null && comp.leanMass != null && comp.fatMass != null && <div className="mt-3 rounded-xl bg-background/10 p-4"><div className="flex items-center justify-between"><p className="text-sm font-bold">Mass estimate</p><p className="text-[10px] text-background/60">Derived from estimated body fat</p></div><div className="mt-3 flex h-3 overflow-hidden rounded-full bg-background/15"><div className="bg-primary" style={{width:`${leanPercent}%`}}/><div className="bg-amber-300" style={{width:`${100-leanPercent}%`}}/></div><div className="mt-2 flex justify-between text-xs"><span>Lean {display(comp.leanMass,"weight")}</span><span>Fat {display(comp.fatMass,"weight")}</span></div></div>}
        {profile?.dateOfBirth && <p className="mt-4 text-xs text-background/60">Derived age: {calculateAge(profile.dateOfBirth) ?? "—"}</p>}
      </div>
    </section>}
    <BodyPhotos/>
    {dialog && <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-3 sm:p-6" role="presentation" onMouseDown={(e)=>{if(e.target===e.currentTarget)closeDialog();}}>
      <div role="dialog" aria-modal="true" aria-labelledby="measurement-dialog-title" className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border bg-card p-5 shadow-2xl sm:p-7">
        <div className="mb-5 flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[.16em] text-primary">{baselineProgramId !== null ? "Program baseline" : editingId?"Update log":"Training record"}</p><h2 id="measurement-dialog-title" className="mt-1 text-2xl font-black">{editingId?"Edit measurements":baselineProgramId !== null?"Record your baseline":"Log body measurements"}</h2><p className="mt-1 text-sm text-muted-foreground">{baselineProgramId !== null ? "This entry will be linked to your selected program." : "Leave fields blank when you did not measure them."}</p></div><Button variant="ghost" size="icon" onClick={closeDialog} data-testid="close-measurement-dialog"><X/></Button></div>
        <label className="mb-5 block max-w-xs space-y-1.5"><span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Training program</span><Select value={entryProgramId} onValueChange={setEntryProgramId}><SelectTrigger data-testid="entry-program-select" className="h-11"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">No program</SelectItem>{entryProgramId !== "none" && !programs.some((program) => String(program.id) === entryProgramId) && <SelectItem value={entryProgramId}>Program {entryProgramId}</SelectItem>}{programs.map((program)=><SelectItem key={program.id} value={String(program.id)}>{program.name}{program.isActive ? " · Active" : ""}</SelectItem>)}</SelectContent></Select></label>
        <label className="mb-5 block max-w-xs space-y-1.5"><span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Date recorded</span><Input type="date" data-testid="measurement-date" disabled={editingId !== null} value={draft.date} onChange={(e)=>setDraft({...draft,date:e.target.value})} className="h-11"/>{editingId !== null && <span className="block text-xs text-muted-foreground">Dates are fixed after an entry is created.</span>}</label>
        {["Scale & estimate","Torso","Arms","Legs"].map((group,index)=><div key={group} className="mb-5"><h3 className="mb-3 border-b pb-2 text-sm font-black uppercase tracking-wider">{group}</h3><div className="grid gap-3 sm:grid-cols-3">{fields.filter((f)=>index===0?["weight","bodyFat"].includes(f[0]):index===1?["neck","chest","waist","hips","shoulders"].includes(f[0]):index===2?f[0].toLowerCase().includes("bicep")||f[0].toLowerCase().includes("tricep")||f[0].toLowerCase().includes("forearm"):f[0].toLowerCase().includes("thigh")||f[0].toLowerCase().includes("calf")).map((field)=><FieldInput key={field[0]} field={field} value={draft[field[0]]} weightUnit={weightUnit} bodyMeasurementUnit={bodyMeasurementUnit} onChange={(v)=>setDraft({...draft,[field[0]]:v})}/>)}</div></div>)}
        {saveError && <p role="alert" className="mb-3 text-sm text-destructive">{saveError}</p>}
        <div className="flex justify-end gap-2 border-t pt-4"><Button variant="outline" onClick={closeDialog} data-testid="cancel-measurement">Cancel</Button><Button onClick={saveMetric} disabled={createMetric.isPending||updateMetric.isPending} data-testid="save-measurement">{createMetric.isPending||updateMetric.isPending?"Saving…":editingId?"Save changes":"Save log"}</Button></div>
      </div>
    </div>}
  </main>;
}
