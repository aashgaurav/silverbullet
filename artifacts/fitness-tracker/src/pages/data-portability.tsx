import { useMemo, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  getListExercisesQueryKey,
  getListWorkoutsQueryKey,
  matchesExerciseSearch,
  useCommitWorkoutImport,
  useGetProfile,
  useListExercises,
  usePreviewWorkoutImport,
  type ExerciseInput,
  type ImportExerciseMatch,
  type ImportExerciseResolution,
  type WorkoutImportCommitResult,
  type WorkoutImportPreview,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Info,
  Plus,
  Search,
  Upload,
} from "lucide-react";

type ImportSource = "hevy" | "strong" | "fitbod";
type ExportCategory = "workouts" | "nutrition" | "body_metrics" | "exercises" | "programs" | "routines" | "all";
type ExportFormat = "json" | "csv";

type ExerciseResolutionDraft =
  | { action: "map"; targetExerciseId: number; targetExerciseName: string }
  | { action: "create"; newExercise: ExerciseInput }
  | { action: "unresolved" };

const MUSCLE_OPTIONS = [
  "chest", "back", "shoulders", "biceps", "triceps", "legs", "core", "full body", "forearms", "neck", "cardio",
];
const EQUIPMENT_OPTIONS = [
  "bodyweight", "barbell", "dumbbell", "kettlebell", "cable", "machine", "bands", "rings", "trx", "sandbag", "plate",
  "landmine", "foam roller", "mini band/glute loop", "heavy bag", "double-ended bag", "cardio", "other",
];
const CATEGORY_OPTIONS = ["compound", "isolation", "cardio", "mobility", "timed/effort"];
const EQUIPMENT_LABELS: Record<string, string> = { plate: "Weight Plate" };
const equipmentLabel = (value: string) =>
  EQUIPMENT_LABELS[value] ?? (value === "mini band/glute loop" ? "Mini band/Glute loop" : value.replace(/\b\w/g, (letter) => letter.toUpperCase()));
const MODALITY_OPTIONS = [
  ["strength", "Strength"], ["power", "Power"], ["cardio", "Cardio"],
  ["hypertrophy", "Hypertrophy"], ["yoga", "Yoga"], ["stretching", "Stretching"],
  ["hiit", "HIIT"],
] as const;
const newExerciseModality = (value: string): ExerciseInput["modality"] =>
  (MODALITY_OPTIONS.some(([modality]) => modality === value) ? value : "strength") as ExerciseInput["modality"];

const TIME_SERIES_CATEGORIES: ExportCategory[] = ["workouts", "nutrition", "body_metrics", "all"];

const EXPORT_CATEGORIES: Array<{ value: ExportCategory; label: string; description: string; timeSeries: boolean }> = [
  { value: "workouts", label: "Workouts", description: "Sessions, dates, durations, notes, and every set", timeSeries: true },
  { value: "nutrition", label: "Nutrition", description: "Daily food logs with servings and food macros", timeSeries: true },
  { value: "body_metrics", label: "Body Metrics", description: "Scale weight, body fat, and tape measurements", timeSeries: true },
  { value: "exercises", label: "Exercises", description: "Full accessible library including custom exercises", timeSeries: false },
  { value: "programs", label: "Programs", description: "All training programs and weekly settings", timeSeries: false },
  { value: "routines", label: "Routines", description: "All routines with exercise order and prescriptions", timeSeries: false },
  { value: "all", label: "Full Backup (All)", description: "Single JSON bundle across every category", timeSeries: true },
];

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function diffDays(start: string, end: string): number {
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  if (!sy || !ey) return NaN;
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000);
}

function extractApiError(err: unknown, fallback: string): string {
  if (typeof err === "object" && err !== null) {
    const maybeData = (err as { data?: { error?: string } }).data;
    if (maybeData && typeof maybeData.error === "string" && maybeData.error.trim()) {
      return maybeData.error;
    }
    if ("message" in err && typeof (err as { message?: unknown }).message === "string") {
      return (err as { message: string }).message;
    }
  }
  return fallback;
}

export default function DataPortability() {
  const queryClient = useQueryClient();
  const { data: profile } = useGetProfile();
  const { data: exercises = [] } = useListExercises({});
  const previewMutation = usePreviewWorkoutImport();
  const commitMutation = useCommitWorkoutImport();

  const [activeTab, setActiveTab] = useState<"import" | "export">("import");

  // Import state
  const [source, setSource] = useState<ImportSource>("hevy");
  const [fileName, setFileName] = useState<string>("");
  const [csvContent, setCsvContent] = useState<string>("");
  const [preview, setPreview] = useState<WorkoutImportPreview | null>(null);
  const [importError, setImportError] = useState<string>("");
  const [commitResult, setCommitResult] = useState<WorkoutImportCommitResult | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, ExerciseResolutionDraft>>({});
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true);
  const [showFieldMappings, setShowFieldMappings] = useState<boolean>(false);
  const [expandedSessionKey, setExpandedSessionKey] = useState<string | null>(null);

  // Picker / Custom exercise dialog state
  const [mappingTarget, setMappingTarget] = useState<ImportExerciseMatch | null>(null);
  const [pickerSearch, setPickerSearch] = useState<string>("");
  const [customTarget, setCustomTarget] = useState<ImportExerciseMatch | null>(null);
  const [customForm, setCustomForm] = useState({
    name: "",
    muscleGroup: "",
    category: "",
    modality: "strength" as ExerciseInput["modality"],
    equipment: "",
    secondaryMuscles: "",
    notes: "",
  });
  const [customFormError, setCustomFormError] = useState<string>("");

  // Export state
  const [exportCategory, setExportCategory] = useState<ExportCategory>("workouts");
  const [exportFormat, setExportFormat] = useState<ExportFormat>("json");
  const [startDate, setStartDate] = useState<string>(() => isoDateDaysAgo(365));
  const [endDate, setEndDate] = useState<string>(() => isoDateDaysAgo(0));
  const [exportPending, setExportPending] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string>("");
  const [exportSuccess, setExportSuccess] = useState<string>("");

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setImportError("");
    setCommitResult(null);
    setPreview(null);
    setResolutions({});
    if (!file) {
      setFileName("");
      setCsvContent("");
      return;
    }
    setFileName(file.name);
    const text = await file.text();
    setCsvContent(text);
  };

  const handlePreview = () => {
    if (!csvContent.trim()) {
      setImportError("Select a CSV file before generating a preview.");
      return;
    }
    setImportError("");
    setCommitResult(null);
    previewMutation.mutate(
      { data: { source, csvContent, timezone: profile?.timezone || "UTC" } },
      {
        onSuccess: (data) => {
          setPreview(data);
          const initial: Record<string, ExerciseResolutionDraft> = {};
          for (const match of data.exerciseMatches) {
            if (match.status === "matched" && match.suggestedExerciseId && match.suggestedExerciseName) {
              initial[match.sourceName] = {
                action: "map",
                targetExerciseId: match.suggestedExerciseId,
                targetExerciseName: match.suggestedExerciseName,
              };
            } else {
              initial[match.sourceName] = { action: "unresolved" };
            }
          }
          setResolutions(initial);
          setExpandedSessionKey(data.sessions[0]?.sessionKey ?? null);
        },
        onError: (err) => {
          setPreview(null);
          setImportError(extractApiError(err, "Could not preview this file. Verify the CSV format and try again."));
        },
      },
    );
  };

  const unresolvedCount = useMemo(() => {
    if (!preview) return 0;
    return preview.exerciseMatches.filter((m) => {
      const r = resolutions[m.sourceName];
      return !r || r.action === "unresolved";
    }).length;
  }, [preview, resolutions]);

  const openCustomExerciseDialog = (match: ImportExerciseMatch) => {
    const existing = resolutions[match.sourceName];
    if (existing && existing.action === "create") {
      setCustomForm({
        name: existing.newExercise.name,
        muscleGroup: existing.newExercise.muscleGroup,
        category: existing.newExercise.category,
        modality: newExerciseModality(existing.newExercise.modality ?? match.inferredModality),
        equipment: existing.newExercise.equipment ?? "",
        secondaryMuscles: (existing.newExercise.secondaryMuscles ?? []).join(", "),
        notes: existing.newExercise.notes ?? "",
      });
    } else {
      // Leave muscleGroup, category, equipment blank so the user explicitly chooses them rather than guessing
      setCustomForm({
        name: match.sourceName,
        muscleGroup: "",
        category: "",
        modality: newExerciseModality(match.inferredModality),
        equipment: "",
        secondaryMuscles: "",
        notes: "",
      });
    }
    setCustomFormError("");
    setCustomTarget(match);
  };

  const saveCustomExerciseDraft = () => {
    if (!customTarget) return;
    if (!customForm.name.trim()) {
      setCustomFormError("Enter an exercise name.");
      return;
    }
    if (!customForm.muscleGroup) {
      setCustomFormError("Select a primary muscle group.");
      return;
    }
    if (!customForm.category) {
      setCustomFormError("Select a category.");
      return;
    }
    if (!customForm.equipment) {
      setCustomFormError("Select equipment.");
      return;
    }

    const newExercise: ExerciseInput = {
      name: customForm.name.trim(),
      muscleGroup: customForm.muscleGroup,
      category: customForm.category,
      modality: customForm.modality,
      equipment: customForm.equipment,
      secondaryMuscles: customForm.secondaryMuscles.split(",").map((s) => s.trim()).filter(Boolean),
      ...(customForm.notes.trim() ? { notes: customForm.notes.trim() } : {}),
    };

    setResolutions((prev) => ({
      ...prev,
      [customTarget.sourceName]: { action: "create", newExercise },
    }));
    setCustomTarget(null);
    setCustomFormError("");
  };

  const handleCommitImport = () => {
    if (!preview || unresolvedCount > 0) return;
    setImportError("");

    const exerciseMappings: ImportExerciseResolution[] = preview.exerciseMatches.map((match) => {
      const r = resolutions[match.sourceName];
      if (r && r.action === "map") {
        return {
          sourceName: match.sourceName,
          action: "map",
          targetExerciseId: r.targetExerciseId,
        };
      }
      if (r && r.action === "create") {
        return {
          sourceName: match.sourceName,
          action: "create",
          newExercise: r.newExercise,
        };
      }
      return { sourceName: match.sourceName, action: "map", targetExerciseId: null };
    });

    commitMutation.mutate(
      {
        data: {
          source,
          csvContent,
          timezone: preview.effectiveTimezone,
          skipDuplicates,
          exerciseMappings,
        },
      },
      {
        onSuccess: (result) => {
          setCommitResult(result);
          queryClient.invalidateQueries({ queryKey: getListWorkoutsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getListExercisesQueryKey() });
          queryClient.invalidateQueries({ queryKey: ["/api/dashboard/summary"] });
          queryClient.invalidateQueries({ queryKey: ["/api/dashboard/recent-activity"] });
        },
        onError: (err) => {
          setImportError(extractApiError(err, "Could not complete the import. No records were saved."));
        },
      },
    );
  };

  const filteredLibraryExercises = useMemo(() => {
    if (!mappingTarget) return [];
    const candidateIds = new Set(mappingTarget.candidates.map((c) => c.id));
    const q = pickerSearch.trim();
    const matched = q
      ? exercises.filter((ex) => matchesExerciseSearch(ex, q))
      : [
          ...exercises.filter((ex) => candidateIds.has(ex.id)),
          ...exercises.filter((ex) => !candidateIds.has(ex.id)),
        ];
    return matched.slice(0, 40);
  }, [exercises, mappingTarget, pickerSearch]);

  const isTimeSeries = TIME_SERIES_CATEGORIES.includes(exportCategory);
  const dateRangeValidationError = useMemo(() => {
    if (!isTimeSeries) return "";
    if (!startDate || !endDate) return "Select both a start date and an end date.";
    const days = diffDays(startDate, endDate);
    if (Number.isNaN(days)) return "Enter valid dates.";
    if (days < 0) return "Start date must be on or before end date.";
    if (days > 731) return "Time-series exports support a maximum range of two years (731 days).";
    return "";
  }, [isTimeSeries, startDate, endDate]);

  const handleDownloadExport = async () => {
    if (dateRangeValidationError) {
      setExportError(dateRangeValidationError);
      return;
    }
    setExportPending(true);
    setExportError("");
    setExportSuccess("");

    try {
      const effectiveFormat: ExportFormat = exportCategory === "all" ? "json" : exportFormat;
      const params = new URLSearchParams({
        category: exportCategory,
        format: effectiveFormat,
      });
      if (isTimeSeries) {
        params.set("startDate", startDate);
        params.set("endDate", endDate);
      }

      const base = import.meta.env.BASE_URL.endsWith("/") ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
      const response = await fetch(`${base}api/data/export?${params.toString()}`, {
        method: "GET",
        credentials: "include",
      });

      if (!response.ok) {
        let message = "Export failed. Please check your selection and try again.";
        try {
          const body = await response.json();
          if (body?.error) message = body.error;
        } catch {
          // ignore JSON parse failure on non-JSON error
        }
        setExportError(message);
        return;
      }

      const disposition = response.headers.get("Content-Disposition") ?? "";
      const filenameMatch = disposition.match(/filename="([^"]+)"/);
      const downloadName = filenameMatch?.[1] ?? `silverbullet-${exportCategory}.${effectiveFormat}`;

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = downloadName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setExportSuccess(`Downloaded ${downloadName}`);
    } catch {
      setExportError("Network error while exporting data. Please try again.");
    } finally {
      setExportPending(false);
    }
  };

  return (
    <main className="mx-auto max-w-5xl space-y-7 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-primary">
            <ArrowLeftRight size={15} /> Data portability
          </p>
          <h1 className="text-4xl font-black tracking-tight sm:text-5xl">Import &amp; Export</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Bring workout history from Hevy, Strong, or Fitbod into SilverBullet with full mapping review, or download your own records at any time.
          </p>
        </div>
        <div className="flex gap-2 rounded-full border bg-card p-1" role="tablist" aria-label="Data portability tools">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "import"}
            data-testid="tab-import"
            onClick={() => setActiveTab("import")}
            className={`rounded-full px-5 py-2 text-sm font-bold transition-colors ${activeTab === "import" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            Import Workouts
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "export"}
            data-testid="tab-export"
            onClick={() => setActiveTab("export")}
            className={`rounded-full px-5 py-2 text-sm font-bold transition-colors ${activeTab === "export" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            Export Data
          </button>
        </div>
      </header>

      {activeTab === "import" && (
        <div className="space-y-6">
          <Card className="border-border/70 shadow-sm">
            <CardHeader className="border-b bg-secondary/35">
              <CardTitle className="flex items-center gap-2 text-xl font-black">
                <Upload className="h-5 w-5 text-primary" /> 1. Choose source &amp; upload file
              </CardTitle>
              <CardDescription>
                Active profile timezone: <span className="font-semibold text-foreground" data-testid="text-import-profile-timezone">{profile?.timezone || "UTC"}</span>.{" "}
                <Link href="/profile" className="font-semibold text-primary underline-offset-4 hover:underline">Change in Profile</Link>.
                SilverBullet stores calendar dates rather than time-of-day timestamps.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 p-5 sm:p-7">
              <div className="grid gap-3 sm:grid-cols-3">
                {([
                  { id: "hevy", title: "Hevy CSV", subtitle: "Standard Hevy workout export" },
                  { id: "strong", title: "Strong CSV", subtitle: "Strong export with Timezone & meters" },
                  { id: "fitbod", title: "Fitbod", subtitle: "Browser session check / CSV fallback" },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`source-${item.id}`}
                    aria-pressed={source === item.id}
                    onClick={() => {
                      setSource(item.id);
                      setPreview(null);
                      setCommitResult(null);
                      setImportError("");
                    }}
                    className={`rounded-xl border p-4 text-left transition-colors ${source === item.id ? "border-primary bg-primary/10" : "bg-background hover:bg-secondary/60"}`}
                  >
                    <span className="block font-bold">{item.title}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">{item.subtitle}</span>
                  </button>
                ))}
              </div>

              {source === "fitbod" && (
                <div
                  data-testid="status-fitbod-fallback"
                  className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm"
                >
                  <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
                  <div className="space-y-1">
                    <p className="font-bold text-foreground">Authorized Fitbod browser session unavailable</p>
                    <p className="text-muted-foreground">
                      Direct read-only Fitbod page import requires an already signed-in Fitbod browser context, which is not available here. SilverBullet will never ask for your Fitbod password or session cookies.
                    </p>
                    <p className="text-muted-foreground">
                      <strong>Fallback:</strong> Export your workout history CSV from the Fitbod app and upload it below, or switch to Hevy or Strong CSV import.
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <label className="flex flex-1 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-secondary/25 px-4 py-3.5 transition-colors hover:border-primary/60">
                  <FileSpreadsheet className="h-5 w-5 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold" data-testid="text-selected-file">
                      {fileName || `Select a ${source === "hevy" ? "Hevy" : source === "strong" ? "Strong" : "Fitbod"} .csv file`}
                    </p>
                    <p className="text-xs text-muted-foreground">Nothing is saved until you review the preview and confirm.</p>
                  </div>
                  <input
                    data-testid="input-import-file"
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>
                <Button
                  data-testid="button-preview-import"
                  onClick={handlePreview}
                  disabled={!csvContent.trim() || previewMutation.isPending}
                  className="h-12 rounded-full px-6 font-bold"
                >
                  {previewMutation.isPending ? "Parsing…" : "Preview Import"}
                </Button>
              </div>

              {importError && (
                <div role="alert" data-testid="status-import-error" className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}

              {commitResult && (
                <div role="status" data-testid="status-import-success" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <div>
                      <p className="font-bold text-foreground">
                        Imported {commitResult.importedWorkoutsCount} workout{commitResult.importedWorkoutsCount === 1 ? "" : "s"} ({commitResult.importedSetsCount} sets)
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {commitResult.createdExercisesCount > 0 ? `Created ${commitResult.createdExercisesCount} custom exercise(s). ` : ""}
                        {commitResult.skippedDuplicatesCount > 0 ? `Skipped ${commitResult.skippedDuplicatesCount} duplicate session(s).` : ""}
                      </p>
                    </div>
                  </div>
                  <Link href="/workouts">
                    <Button size="sm" className="rounded-full font-bold" data-testid="link-view-imported-workouts">
                      View Workouts
                    </Button>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>

          {preview && (
            <>
              <section className="grid gap-3 sm:grid-cols-4" data-testid="section-import-summary">
                <div className="rounded-2xl border bg-card p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Sessions</p>
                  <p className="mt-1 text-3xl font-black" data-testid="text-preview-sessions">{preview.summary.sessionCount}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {preview.summary.dateRange.start && preview.summary.dateRange.end
                      ? `${preview.summary.dateRange.start} → ${preview.summary.dateRange.end}`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-2xl border bg-card p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Sets parsed</p>
                  <p className="mt-1 text-3xl font-black" data-testid="text-preview-sets">{preview.summary.setCount}</p>
                  <p className="mt-1 text-xs text-muted-foreground">From {preview.summary.totalRows} CSV rows</p>
                </div>
                <div className="rounded-2xl border bg-card p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Exercise matches</p>
                  <p className="mt-1 text-3xl font-black" data-testid="text-preview-unresolved">
                    {preview.exerciseMatches.length - unresolvedCount}/{preview.exerciseMatches.length}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {unresolvedCount === 0 ? "All exercises resolved" : `${unresolvedCount} need your choice`}
                  </p>
                </div>
                <div className="rounded-2xl border bg-card p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Duplicate warnings</p>
                  <p className="mt-1 text-3xl font-black" data-testid="text-preview-duplicates">{preview.summary.duplicateWarningCount}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Zone: {preview.effectiveTimezone}</p>
                </div>
              </section>

              {preview.warnings.length > 0 && (
                <Card className="border-amber-500/30 bg-amber-500/5">
                  <CardContent className="p-4 text-sm">
                    <p className="font-bold text-amber-800 dark:text-amber-300">Parser notices ({preview.warnings.length})</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                      {preview.warnings.slice(0, 8).map((w, i) => <li key={i}>{w}</li>)}
                    </ul>
                  </CardContent>
                </Card>
              )}

              <Card className="border-border/70 shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between border-b bg-secondary/35 py-4">
                  <div>
                    <CardTitle className="text-lg font-black">Field mappings</CardTitle>
                    <CardDescription>How {preview.source.toUpperCase()} columns normalize into SilverBullet records.</CardDescription>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    data-testid="button-toggle-field-mappings"
                    onClick={() => setShowFieldMappings((v) => !v)}
                  >
                    {showFieldMappings ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </Button>
                </CardHeader>
                {showFieldMappings && (
                  <CardContent className="p-0">
                    <div className="divide-y">
                      {preview.fieldMappings.map((fm, idx) => (
                        <div key={idx} className="grid gap-1 px-5 py-3 text-sm sm:grid-cols-3">
                          <span className="font-semibold">{fm.sourceColumn}</span>
                          <span className="font-medium text-primary">→ {fm.targetField}</span>
                          <span className="text-xs text-muted-foreground">{fm.note}</span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                )}
              </Card>

              <Card className="border-border/70 shadow-sm">
                <CardHeader className="border-b bg-secondary/35">
                  <CardTitle className="text-xl font-black">2. Review exercise mappings</CardTitle>
                  <CardDescription>
                    Exact and curated alias matches are pre-selected. Map ambiguous or unmatched names to an existing exercise, or create a custom exercise with its required details.
                  </CardDescription>
                </CardHeader>
                <CardContent className="divide-y p-0">
                  {preview.exerciseMatches.map((match) => {
                    const current = resolutions[match.sourceName] ?? { action: "unresolved" };
                    const isResolved = current.action !== "unresolved";
                    return (
                      <div
                        key={match.sourceName}
                        data-testid={`exercise-match-row-${match.normalizedName}`}
                        className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:px-6"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold">{match.sourceName}</span>
                            <span className="text-xs text-muted-foreground">({match.occurrenceCount} sets)</span>
                            {match.status === "matched" && (
                              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">
                                {match.confidence === "exact" ? "Exact match" : "Alias match"}
                              </span>
                            )}
                            {match.status === "ambiguous" && !isResolved && (
                              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                                Ambiguous — choose
                              </span>
                            )}
                            {match.status === "unmatched" && !isResolved && (
                              <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-bold text-destructive">
                                Unmatched — action required
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {current.action === "map" && (
                              <>Mapped to <span className="font-semibold text-foreground">{current.targetExerciseName}</span></>
                            )}
                            {current.action === "create" && (
                              <>Will create custom exercise <span className="font-semibold text-foreground">{current.newExercise.name}</span> ({current.newExercise.muscleGroup} · {current.newExercise.modality} · {current.newExercise.equipment})</>
                            )}
                            {current.action === "unresolved" && "Select an existing exercise or create a custom exercise."}
                          </p>
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant={current.action === "map" ? "outline" : "default"}
                            data-testid={`button-map-exercise-${match.normalizedName}`}
                            onClick={() => {
                              setPickerSearch("");
                              setMappingTarget(match);
                            }}
                          >
                            {current.action === "map" ? "Change mapping" : "Map existing"}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant={current.action === "create" ? "secondary" : "outline"}
                            data-testid={`button-create-custom-${match.normalizedName}`}
                            onClick={() => openCustomExerciseDialog(match)}
                          >
                            <Plus className="mr-1 h-3.5 w-3.5" />
                            {current.action === "create" ? "Edit custom" : "Create custom"}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              <Card className="border-border/70 shadow-sm">
                <CardHeader className="border-b bg-secondary/35">
                  <CardTitle className="text-xl font-black">3. Preview parsed sessions ({preview.sessions.length})</CardTitle>
                  <CardDescription>Verify dates, timezone resolution, duration, and set details before saving.</CardDescription>
                </CardHeader>
                <CardContent className="divide-y p-0">
                  {preview.sessions.slice(0, 25).map((session) => {
                    const isOpen = expandedSessionKey === session.sessionKey;
                    return (
                      <div key={session.sessionKey} className="p-4 sm:px-6">
                        <button
                          type="button"
                          onClick={() => setExpandedSessionKey(isOpen ? null : session.sessionKey)}
                          className="flex w-full items-center justify-between gap-3 text-left"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold">{session.title}</span>
                              <span className="rounded bg-secondary px-2 py-0.5 text-xs font-semibold">{session.date}</span>
                              {session.durationMinutes !== null && (
                                <span className="text-xs text-muted-foreground">{session.durationMinutes} min</span>
                              )}
                              <span className="text-xs text-muted-foreground">· {session.sets.length} sets · {session.resolvedTimezone}</span>
                            </div>
                            {session.duplicateWarning && (
                              <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                                <AlertTriangle className="h-3.5 w-3.5" /> {session.duplicateWarning}
                              </p>
                            )}
                          </div>
                          {isOpen ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                        </button>
                        {isOpen && (
                          <div className="mt-3 overflow-x-auto rounded-xl border bg-secondary/20">
                            <table className="w-full text-left text-xs">
                              <thead className="border-b bg-secondary/40 text-muted-foreground">
                                <tr>
                                  <th className="px-3 py-2">Exercise</th>
                                  <th className="px-3 py-2">Set</th>
                                  <th className="px-3 py-2">Weight (kg)</th>
                                  <th className="px-3 py-2">Reps</th>
                                  <th className="px-3 py-2">RPE</th>
                                  <th className="px-3 py-2">Duration (s)</th>
                                  <th className="px-3 py-2">Distance (km)</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y">
                                {session.sets.map((s, i) => (
                                  <tr key={i}>
                                    <td className="px-3 py-2 font-medium">{s.sourceExerciseName}</td>
                                    <td className="px-3 py-2">{s.setNumber}{s.setType && s.setType !== "normal" ? ` (${s.setType})` : ""}</td>
                                    <td className="px-3 py-2">{s.weight ?? "—"}</td>
                                    <td className="px-3 py-2">{s.reps ?? "—"}</td>
                                    <td className="px-3 py-2">{s.rpe ?? "—"}</td>
                                    <td className="px-3 py-2">{s.durationSeconds ?? "—"}</td>
                                    <td className="px-3 py-2">{s.distanceKm ?? "—"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {preview.sessions.length > 25 && (
                    <p className="p-4 text-center text-xs text-muted-foreground">
                      Showing first 25 of {preview.sessions.length} sessions. All {preview.sessions.length} sessions will be imported on confirmation.
                    </p>
                  )}
                </CardContent>
              </Card>

              <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border bg-card p-5 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  {preview.summary.duplicateWarningCount > 0 ? (
                    <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                      <input
                        type="checkbox"
                        data-testid="checkbox-skip-duplicates"
                        checked={skipDuplicates}
                        onChange={(e) => setSkipDuplicates(e.target.checked)}
                        className="h-4 w-4 rounded border-border"
                      />
                      Skip {preview.summary.duplicateWarningCount} session(s) flagged as possible duplicates
                    </label>
                  ) : (
                    <p className="text-sm text-muted-foreground">Ready to save {preview.summary.sessionCount} workout session(s) to your account.</p>
                  )}
                  {unresolvedCount > 0 && (
                    <p className="text-xs font-semibold text-destructive">
                      Resolve the remaining {unresolvedCount} exercise(s) above before importing.
                    </p>
                  )}
                </div>
                <Button
                  data-testid="button-confirm-import"
                  onClick={handleCommitImport}
                  disabled={unresolvedCount > 0 || commitMutation.isPending}
                  className="h-11 rounded-full px-7 font-bold"
                >
                  {commitMutation.isPending ? "Importing…" : "Confirm & Import"}
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === "export" && (
        <Card className="border-border/70 shadow-sm">
          <CardHeader className="border-b bg-secondary/35">
            <CardTitle className="flex items-center gap-2 text-xl font-black">
              <Download className="h-5 w-5 text-primary" /> Export your SilverBullet data
            </CardTitle>
            <CardDescription>
              Download records scoped strictly to your account. Time-series exports support a selectable period up to two years; catalog and plan data export in full.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 p-5 sm:p-7">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">1. Select data category</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {EXPORT_CATEGORIES.map((cat) => (
                  <button
                    key={cat.value}
                    type="button"
                    data-testid={`export-category-${cat.value}`}
                    aria-pressed={exportCategory === cat.value}
                    onClick={() => {
                      setExportCategory(cat.value);
                      if (cat.value === "all") setExportFormat("json");
                      setExportError("");
                      setExportSuccess("");
                    }}
                    className={`rounded-xl border p-4 text-left transition-colors ${exportCategory === cat.value ? "border-primary bg-primary/10" : "bg-background hover:bg-secondary/60"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{cat.label}</span>
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                        {cat.timeSeries ? "Up to 2 yrs" : "Full export"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{cat.description}</p>
                  </button>
                ))}
              </div>
            </div>

            {isTimeSeries ? (
              <div className="space-y-3 rounded-xl border bg-secondary/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">2. Date period (max 2 years)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {([
                      ["30d", 30],
                      ["90d", 90],
                      ["6m", 180],
                      ["1y", 365],
                      ["2y", 730],
                    ] as const).map(([label, days]) => (
                      <Button
                        key={label}
                        type="button"
                        size="sm"
                        variant="outline"
                        data-testid={`button-range-${label}`}
                        className="h-7 rounded-full px-3 text-xs font-bold"
                        onClick={() => {
                          setEndDate(isoDateDaysAgo(0));
                          setStartDate(isoDateDaysAgo(days));
                          setExportError("");
                        }}
                      >
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Start date
                    <Input
                      data-testid="input-export-start-date"
                      type="date"
                      value={startDate}
                      onChange={(e) => { setStartDate(e.target.value); setExportError(""); }}
                      className="mt-1.5 h-11 bg-background"
                    />
                  </label>
                  <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    End date
                    <Input
                      data-testid="input-export-end-date"
                      type="date"
                      value={endDate}
                      onChange={(e) => { setEndDate(e.target.value); setExportError(""); }}
                      className="mt-1.5 h-11 bg-background"
                    />
                  </label>
                </div>
                {dateRangeValidationError && (
                  <p role="alert" data-testid="status-export-range-error" className="text-xs font-semibold text-destructive">
                    {dateRangeValidationError}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border bg-secondary/20 p-4 text-sm text-muted-foreground">
                This category contains catalog or plan definitions and always exports in full without date truncation.
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">3. File format</p>
              <div className="grid max-w-md grid-cols-2 gap-3">
                <button
                  type="button"
                  data-testid="export-format-json"
                  aria-pressed={exportFormat === "json"}
                  onClick={() => setExportFormat("json")}
                  className={`rounded-xl border px-4 py-3 text-left transition-colors ${exportFormat === "json" ? "border-primary bg-primary/10" : "bg-background hover:bg-secondary/60"}`}
                >
                  <span className="block font-bold">JSON</span>
                  <span className="text-xs text-muted-foreground">Full structure &amp; relationships</span>
                </button>
                <button
                  type="button"
                  data-testid="export-format-csv"
                  disabled={exportCategory === "all"}
                  aria-pressed={exportFormat === "csv"}
                  onClick={() => setExportFormat("csv")}
                  className={`rounded-xl border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${exportFormat === "csv" ? "border-primary bg-primary/10" : "bg-background hover:bg-secondary/60"}`}
                >
                  <span className="block font-bold">CSV</span>
                  <span className="text-xs text-muted-foreground">
                    {exportCategory === "all" ? "Available per category" : "Spreadsheet-ready flat rows"}
                  </span>
                </button>
              </div>
            </div>

            {exportError && (
              <div role="alert" data-testid="status-export-error" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{exportError}</span>
              </div>
            )}

            {exportSuccess && (
              <div role="status" data-testid="status-export-success" className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm font-medium text-foreground">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span>{exportSuccess}</span>
              </div>
            )}

            <div className="flex justify-end">
              <Button
                data-testid="button-download-export"
                onClick={handleDownloadExport}
                disabled={exportPending || !!dateRangeValidationError}
                className="h-11 rounded-full px-7 font-bold"
              >
                <Download className="mr-2 h-4 w-4" />
                {exportPending ? "Preparing download…" : "Download Export"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Existing Exercise Mapping Dialog */}
      <Dialog open={mappingTarget !== null} onOpenChange={(open) => { if (!open) setMappingTarget(null); }}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-black">Map “{mappingTarget?.sourceName}”</DialogTitle>
            <DialogDescription>Choose an existing SilverBullet exercise for all sets with this name.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                data-testid="input-map-exercise-search"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search SilverBullet exercise library..."
                className="pl-9"
              />
            </div>
            <div className="max-h-72 divide-y overflow-y-auto rounded-xl border">
              {filteredLibraryExercises.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  data-testid={`pick-exercise-${ex.id}`}
                  onClick={() => {
                    if (!mappingTarget) return;
                    setResolutions((prev) => ({
                      ...prev,
                      [mappingTarget.sourceName]: {
                        action: "map",
                        targetExerciseId: ex.id,
                        targetExerciseName: ex.name,
                      },
                    }));
                    setMappingTarget(null);
                  }}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-secondary/60"
                >
                  <span className="font-semibold">{ex.name}</span>
                  <span className="text-xs uppercase text-muted-foreground">{ex.muscleGroup} · {ex.modality}</span>
                </button>
              ))}
              {filteredLibraryExercises.length === 0 && (
                <p className="p-4 text-center text-sm text-muted-foreground">No matching exercises found.</p>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Custom Exercise Creation Dialog for Import */}
      <Dialog open={customTarget !== null} onOpenChange={(open) => { if (!open) setCustomTarget(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-black">Create custom exercise for import</DialogTitle>
            <DialogDescription>
              Provide the required exercise details for “{customTarget?.sourceName}”. SilverBullet will create it when you confirm the import.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Exercise name *</span>
              <Input
                data-testid="input-import-custom-name"
                value={customForm.name}
                onChange={(e) => setCustomForm((prev) => ({ ...prev, name: e.target.value }))}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Primary muscle *</span>
                <Select value={customForm.muscleGroup} onValueChange={(v) => setCustomForm((prev) => ({ ...prev, muscleGroup: v }))}>
                  <SelectTrigger data-testid="select-import-custom-muscle"><SelectValue placeholder="Choose muscle group" /></SelectTrigger>
                  <SelectContent>
                    {MUSCLE_OPTIONS.map((m) => (
                      <SelectItem key={m} value={m}>{m.replace(/\b\w/g, (c) => c.toUpperCase())}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Modality *</span>
                <Select value={customForm.modality} onValueChange={(v) => setCustomForm((prev) => ({ ...prev, modality: v as ExerciseInput["modality"] }))}>
                  <SelectTrigger data-testid="select-import-custom-modality"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {MODALITY_OPTIONS.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Category *</span>
                <Select value={customForm.category} onValueChange={(v) => setCustomForm((prev) => ({ ...prev, category: v }))}>
                  <SelectTrigger data-testid="select-import-custom-category"><SelectValue placeholder="Choose category" /></SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((c) => (
                      <SelectItem key={c} value={c}>{c.replace(/\b\w/g, (l) => l.toUpperCase())}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Equipment *</span>
                <Select value={customForm.equipment} onValueChange={(v) => setCustomForm((prev) => ({ ...prev, equipment: v }))}>
                  <SelectTrigger data-testid="select-import-custom-equipment"><SelectValue placeholder="Choose equipment" /></SelectTrigger>
                  <SelectContent>
                    {EQUIPMENT_OPTIONS.map((eq) => (
                      <SelectItem key={eq} value={eq}>{equipmentLabel(eq)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            </div>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Secondary muscles (optional)</span>
              <Input
                data-testid="input-import-custom-secondary"
                value={customForm.secondaryMuscles}
                onChange={(e) => setCustomForm((prev) => ({ ...prev, secondaryMuscles: e.target.value }))}
                placeholder="Comma separated, e.g. shoulders, triceps"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Notes (optional)</span>
              <Textarea
                data-testid="input-import-custom-notes"
                value={customForm.notes}
                onChange={(e) => setCustomForm((prev) => ({ ...prev, notes: e.target.value }))}
                rows={2}
              />
            </label>
            {customFormError && (
              <p role="alert" data-testid="status-import-custom-error" className="text-sm font-semibold text-destructive">
                {customFormError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setCustomTarget(null)}>Cancel</Button>
              <Button data-testid="button-save-import-custom" onClick={saveCustomExerciseDraft}>Save for import</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
