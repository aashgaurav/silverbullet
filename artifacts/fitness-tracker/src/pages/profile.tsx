import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getGetCurrentAccountQueryKey, useGetProfile, useUpdateProfile } from "@workspace/api-client-react";
import { calculateAge, fromMetricLength, fromMetricWeight, toMetricLength, toMetricWeight } from "@workspace/body-composition";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowLeftRight, Globe, Ruler, SunMoon, Target, UserRound, Dumbbell } from "lucide-react";

const COMMON_TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

function getAvailableTimezones(currentTz: string): string[] {
  const supported = typeof Intl !== "undefined" && typeof (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf === "function"
    ? (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone")
    : COMMON_TIMEZONES;
  const set = new Set<string>([...COMMON_TIMEZONES, ...supported]);
  if (currentTz) set.add(currentTz);
  return Array.from(set);
}

export default function Profile() {
  const { theme, setTheme } = useTheme();
  const { data: profile, isLoading, isError, isFetching, error, refetch } = useGetProfile();
  const updateProfile = useUpdateProfile();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ name: "", dob: "", height: "", sex: "none", units: "metric", timezone: "UTC", weightGoal: "", dailyCalorieGoal: "", proteinGoal: "", carbsGoal: "", fatGoal: "", defaultSets: "3", defaultReps: "10", defaultRestSeconds: "90" });
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState("");
  const timezoneOptions = useMemo(() => getAvailableTimezones(form.timezone), [form.timezone]);
  const accessRecheckAttempted = useRef(false);
  const profileErrorStatus =
    typeof error === "object" && error !== null && "status" in error
      ? Number(error.status)
      : undefined;
  const recheckAccess = profileErrorStatus === 401 || profileErrorStatus === 403;
  const retryProfile = useCallback(async () => {
    if (recheckAccess) {
      await queryClient.invalidateQueries({ queryKey: getGetCurrentAccountQueryKey() });
    }
    await refetch();
  }, [queryClient, recheckAccess, refetch]);
  const profileErrorMessage = profileErrorStatus === 401
    ? "Your sign-in session could not be verified. Recheck your sign-in and retry."
    : profileErrorStatus === 403
      ? "Your account is signed in, but access to its saved profile was denied. Recheck account access or contact the administrator."
      : "We could not load your saved training preferences. Check your connection and retry.";
  useEffect(() => {
    if (!isError || !recheckAccess || accessRecheckAttempted.current) return;
    accessRecheckAttempted.current = true;
    void retryProfile();
  }, [isError, recheckAccess, retryProfile]);
  useEffect(() => {
    if (!profile) return;
    setForm({
      name: profile.name || "", dob: profile.dateOfBirth?.slice(0, 10) || "",
      height: profile.heightCm == null ? "" : String(fromMetricLength(profile.heightCm, profile.unitSystem)),
      sex: profile.biologicalSex ?? "none", units: profile.unitSystem,
      timezone: profile.timezone || "UTC",
      weightGoal: profile.weightGoal?.toString() || "", dailyCalorieGoal: profile.dailyCalorieGoal?.toString() || "",
      proteinGoal: profile.proteinGoal?.toString() || "", carbsGoal: profile.carbsGoal?.toString() || "",
      fatGoal: profile.fatGoal?.toString() || "", defaultSets: String(profile.defaultSets ?? 3),
      defaultReps: String(profile.defaultReps ?? 10), defaultRestSeconds: String(profile.defaultRestSeconds ?? 90),
    });
  }, [profile]);
  const age = form.dob ? calculateAge(form.dob) : null;
  const legacyAge = profile?.age ?? null;
  const switchUnits = (next: "metric" | "imperial") => {
    if (next === form.units) return;
    setForm((current) => ({
      ...current,
      units: next,
      height: current.height ? String(fromMetricLength(toMetricLength(Number(current.height), current.units as "metric" | "imperial"), next)) : "",
      weightGoal: current.weightGoal ? String(fromMetricWeight(toMetricWeight(Number(current.weightGoal), current.units as "metric" | "imperial"), next)) : "",
    }));
  };
  const save = () => {
    if (form.dob && age == null) { setFormError("Enter a valid date of birth that is not in the future."); return; }
    setFormError("");
    setSaved(false);
    updateProfile.mutate({ data: {
      name: form.name,
      ...(form.dob ? { dateOfBirth: form.dob, age: age ?? undefined } : profile?.dateOfBirth ? { dateOfBirth: null } : {}),
      ...(form.height ? { heightCm: toMetricLength(Number(form.height), form.units as "metric" | "imperial") } : {}),
      biologicalSex: form.sex === "none" ? null : form.sex as "male" | "female",
      unitSystem: form.units as "metric" | "imperial",
      timezone: form.timezone || "UTC",
      ...(form.weightGoal ? { weightGoal: Number(form.weightGoal) } : {}),
      dailyCalorieGoal: Number(form.dailyCalorieGoal) || profile?.dailyCalorieGoal || 2000,
      proteinGoal: Number(form.proteinGoal) || profile?.proteinGoal || 150,
      carbsGoal: Number(form.carbsGoal) || profile?.carbsGoal || 200,
      fatGoal: Number(form.fatGoal) || profile?.fatGoal || 65,
      defaultSets: Math.max(1, Math.min(20, Number(form.defaultSets) || 3)),
      defaultReps: Math.max(1, Math.min(100, Number(form.defaultReps) || 10)),
      defaultRestSeconds: Math.max(15, Math.min(900, Number(form.defaultRestSeconds) || 90)),
    } }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/profile"] }); setSaved(true); }, onError: () => setSaved(false) });
  };
  const fieldClass = "bg-secondary/45";

  if (isLoading) return <div className="mx-auto max-w-4xl space-y-5 p-6"><div className="h-12 w-48 animate-pulse rounded-xl bg-muted"/><div className="h-52 animate-pulse rounded-2xl bg-muted"/><div className="h-64 animate-pulse rounded-2xl bg-muted"/></div>;
  if (isError) return <div className="mx-auto max-w-3xl rounded-2xl border bg-card p-8"><h1 className="text-2xl font-black">Profile unavailable</h1><p role="alert" className="mt-2 text-muted-foreground">{profileErrorMessage}</p><Button className="mt-5" onClick={retryProfile} disabled={isFetching} data-testid="profile-retry">{isFetching ? "Retrying…" : recheckAccess ? "Recheck access and retry" : "Retry"}</Button></div>;

  return <main className="mx-auto max-w-4xl space-y-7 pb-10">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-primary"><Activity size={15}/>Your training setup</p><h1 className="text-4xl font-black tracking-tight sm:text-5xl">Profile</h1><p className="mt-2 text-muted-foreground">Keep the details behind your progress accurate.</p></div>
      <Button onClick={save} disabled={updateProfile.isPending} className="h-11 rounded-full px-6 font-bold" data-testid="save-profile">{updateProfile.isPending?"Saving…":saved?"Saved":"Save changes"}</Button>
    </header>
    <Card className="overflow-hidden border-border/70 shadow-sm"><CardHeader className="border-b bg-secondary/35"><CardTitle className="flex items-center gap-2 text-xl font-black"><UserRound className="h-5 w-5 text-primary"/>Personal details</CardTitle><CardDescription>Used for body-composition estimates and your personal record. Log current weight and body measurements on the <a href="/body" className="font-semibold text-primary underline-offset-4 hover:underline">Body page</a>.</CardDescription></CardHeader>
      <CardContent className="grid gap-5 p-5 sm:grid-cols-2 sm:p-7">
        <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Name<Input data-testid="profile-name" value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} className={`mt-1.5 h-11 text-sm font-normal normal-case tracking-normal ${fieldClass}`}/></label>
        <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Date of birth<Input data-testid="profile-dob" type="date" value={form.dob} max={new Date().toISOString().slice(0,10)} onChange={(e)=>setForm({...form,dob:e.target.value})} className={`mt-1.5 h-11 text-sm font-normal normal-case tracking-normal ${fieldClass}`}/><span className="block pt-1 text-xs font-normal normal-case tracking-normal text-muted-foreground">{age != null ? `Derived age: ${age}` : legacyAge != null && !profile?.dateOfBirth ? `Legacy age on file: ${legacyAge}. Add date of birth to calculate age accurately.` : "Age is calculated from your date of birth."}</span></label>
        <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Height ({form.units==="imperial"?"in":"cm"})<Input data-testid="profile-height" type="number" inputMode="decimal" value={form.height} onChange={(e)=>setForm({...form,height:e.target.value})} className={`mt-1.5 h-11 text-sm font-normal normal-case tracking-normal ${fieldClass}`}/></label>
        <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Biological sex for estimates<Select value={form.sex} onValueChange={(sex)=>setForm({...form,sex})}><SelectTrigger data-testid="profile-sex" className={`mt-1.5 h-11 text-sm font-normal normal-case tracking-normal ${fieldClass}`}><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">Not set</SelectItem><SelectItem value="male">Male</SelectItem><SelectItem value="female">Female</SelectItem></SelectContent></Select></label>
        <div className="space-y-2 sm:col-span-2"><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Measurement units</p><div className="grid grid-cols-2 gap-2">{(["metric","imperial"] as const).map((u)=><button key={u} data-testid={`profile-units-${u}`} aria-pressed={form.units===u} onClick={()=>switchUnits(u)} className={`rounded-xl border px-4 py-3 text-left transition-colors ${form.units===u?"border-primary bg-primary/10":"bg-background hover:bg-secondary"}`}><span className="block font-bold">{u==="metric"?"Metric":"US customary"}</span><span className="mt-0.5 block text-xs text-muted-foreground">{u==="metric"?"kg · cm":"lb · in"}</span></button>)}</div></div>
        <div className="space-y-2 sm:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="profile-timezone" className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground"><Globe size={13}/>IANA Timezone</label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-primary"
              data-testid="button-detect-timezone"
              onClick={() => {
                const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
                if (detected) setForm((current) => ({ ...current, timezone: detected }));
              }}
            >
              Use browser timezone
            </Button>
          </div>
          <Select value={form.timezone} onValueChange={(timezone) => setForm((current) => ({ ...current, timezone }))}>
            <SelectTrigger id="profile-timezone" data-testid="profile-timezone" className={`h-11 text-sm ${fieldClass}`}>
              <SelectValue placeholder="Select timezone" />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {timezoneOptions.map((tz) => (
                <SelectItem key={tz} value={tz}>{tz}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">Used to interpret imported timestamps that have no explicit timezone offset. SilverBullet stores workout calendar dates rather than time-of-day timestamps.</p>
        </div>
      </CardContent></Card>
    <Card className="border-border/70 shadow-sm"><CardHeader className="border-b bg-secondary/35"><CardTitle className="flex items-center gap-2 text-xl font-black"><Target className="h-5 w-5 text-primary"/>Goals & defaults</CardTitle><CardDescription>Keep your existing targets; tune them when your training week changes.</CardDescription></CardHeader><CardContent className="space-y-6 p-5 sm:p-7">
      <div className="grid gap-4 sm:grid-cols-2"><label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Target weight ({form.units==="imperial"?"lb":"kg"})<Input data-testid="profile-weight-goal" type="number" value={form.weightGoal} onChange={(e)=>setForm({...form,weightGoal:e.target.value})} className={`mt-1.5 h-11 ${fieldClass}`}/></label><label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Daily calories<Input data-testid="profile-calorie-goal" type="number" value={form.dailyCalorieGoal} onChange={(e)=>setForm({...form,dailyCalorieGoal:e.target.value})} className={`mt-1.5 h-11 ${fieldClass}`}/></label></div>
      <div><p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">Daily macro targets · grams</p><div className="grid grid-cols-3 gap-3">{[["Protein","proteinGoal"],["Carbs","carbsGoal"],["Fat","fatGoal"]].map(([label,key])=><label key={key} className="space-y-1.5 text-xs font-semibold text-muted-foreground">{label}<Input data-testid={`profile-${key}`} type="number" value={(form as any)[key]} onChange={(e)=>setForm({...form,[key]:e.target.value})} className={`h-11 ${fieldClass}`}/></label>)}</div></div>
      <div className="border-t pt-5"><div className="mb-3"><h3 className="font-black">Workout defaults</h3><p className="text-sm text-muted-foreground">Starting values for a new exercise.</p></div><div className="grid grid-cols-3 gap-3">{[["Sets","defaultSets"],["Reps","defaultReps"],["Rest · sec","defaultRestSeconds"]].map(([label,key])=><label key={key} className="space-y-1.5 text-xs font-semibold text-muted-foreground">{label}<Input data-testid={`profile-${key}`} type="number" value={(form as any)[key]} onChange={(e)=>setForm({...form,[key]:e.target.value})} className={`h-11 ${fieldClass}`}/></label>)}</div></div>
    </CardContent></Card>
    <Card className="border-border/70 shadow-sm"><CardHeader className="border-b bg-secondary/35"><CardTitle className="flex items-center gap-2 text-xl font-black"><SunMoon className="h-5 w-5 text-primary"/>Appearance</CardTitle><CardDescription>Choose how SilverBullet looks on this device.</CardDescription></CardHeader><CardContent className="grid gap-3 p-5 sm:grid-cols-3 sm:p-7">{(["light","dark","system"] as const).map((option)=><Button key={option} data-testid={`theme-${option}`} variant={theme===option?"default":"outline"} onClick={()=>setTheme(option)} className="h-11 capitalize">{option}</Button>)}</CardContent></Card>
    <Card className="border-border/70 shadow-sm"><CardHeader className="border-b bg-secondary/35"><CardTitle className="flex items-center gap-2 text-xl font-black"><ArrowLeftRight className="h-5 w-5 text-primary"/>Data portability</CardTitle><CardDescription>Import workout history from Hevy, Strong, or Fitbod CSVs, and export your SilverBullet records.</CardDescription></CardHeader><CardContent className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7"><p className="text-sm text-muted-foreground">Preview exercise mappings before importing, or download JSON and CSV exports of your history.</p><Link href="/data"><Button variant="outline" className="rounded-full font-bold" data-testid="link-profile-data">Open Import &amp; Export</Button></Link></CardContent></Card>
     <Card className="border-border/70 shadow-sm"><CardHeader className="border-b bg-secondary/35"><CardTitle className="flex items-center gap-2 text-xl font-black"><Dumbbell className="h-5 w-5 text-primary"/>Gym equipment</CardTitle><CardDescription>Keep a separate equipment list for home, office, and the gyms you visit.</CardDescription></CardHeader><CardContent className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7"><p className="text-sm text-muted-foreground">Record weights and quantities in your preferred units. Your saved inventory stays in kilograms.</p><Link href="/gym-profiles"><Button variant="outline" className="rounded-full font-bold" data-testid="link-profile-gym-profiles">Manage gym profiles</Button></Link></CardContent></Card>
    {(formError || updateProfile.isError) && <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{formError || "Your changes could not be saved. Check your connection and try again."}</p>}
    <p className="flex items-center gap-2 text-xs text-muted-foreground"><Ruler size={14}/>Changes are stored in centimeters and kilograms so your history stays consistent across unit preferences.</p>
  </main>;
}
