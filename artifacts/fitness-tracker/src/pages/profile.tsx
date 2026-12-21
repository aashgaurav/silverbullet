import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { useReverification, useUser } from "@clerk/react";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getGetCurrentAccountQueryKey, useGetExerciseProgress, useGetProfile, useUpdateProfile } from "@workspace/api-client-react";
import { getBodyMeasurementUnit, getDistanceUnit, getWeightUnit, getProfileAgeDisplay, fromMetricLength, fromMetricWeight, toMetricLength, toMetricWeight, type BodyMeasurementUnit, type WeightUnit } from "@workspace/body-composition";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowLeftRight, Camera, Globe, ImagePlus, Ruler, SunMoon, Target, UserRound, Dumbbell, Trash2, Trophy } from "lucide-react";
import { useForm } from "react-hook-form";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  getGetProfileQueryKey,
  useCompleteProfilePhotoUpload,
  useDeleteProfilePhoto,
  useRequestProfilePhotoUpload,
} from "@workspace/api-client-react";

const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PROFILE_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

type ClerkUser = NonNullable<ReturnType<typeof useUser>["user"]>;
type UpdatePasswordParams = Parameters<ClerkUser["updatePassword"]>[0];
type PasswordFormValues = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};
type ProfileForm = {
  name: string;
  dob: string;
  height: string;
  sex: string;
  weightUnit: WeightUnit;
  distanceUnit: "km" | "mi";
  bodyMeasurementUnit: BodyMeasurementUnit;
  timezone: string;
  weightGoal: string;
  dailyCalorieGoal: string;
  proteinGoal: string;
  carbsGoal: string;
  fatGoal: string;
  defaultSets: string;
  defaultReps: string;
  defaultRestSeconds: string;
};

function getPasswordErrorField(error: unknown): "currentPassword" | "newPassword" | undefined {
  if (typeof error !== "object" || error === null || !("errors" in error) || !Array.isArray(error.errors)) return undefined;
  const errorDetails = error.errors as Array<{ code?: string; meta?: { paramName?: string } }>;
  const details = errorDetails.map((item) => `${item.code ?? ""} ${item.meta?.paramName ?? ""}`.toLowerCase()).join(" ");
  if (/current.?password|incorrect.?password|form_password_incorrect/.test(details)) return "currentPassword";
  if (/password/.test(details)) return "newPassword";
  return undefined;
}

function PasswordManagement() {
  const { isLoaded, user } = useUser();
  const form = useForm<PasswordFormValues>({
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    mode: "onBlur",
    reValidateMode: "onChange",
  });
  const [message, setMessage] = useState("");
  const updatePasswordWithReverification = useReverification(
    (reverification, currentUser: ClerkUser, params: UpdatePasswordParams) =>
      reverification?.passwordReset ? currentUser.reload() : currentUser.updatePassword(params),
    {
      passReverificationResult: true,
      prefill: (_currentUser, params) => ({
        passwordReset: {
          newPassword: params.newPassword,
          signOutOfOtherSessions: !!params.signOutOfOtherSessions,
        },
      }),
    },
  );

  const submitPassword = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    if (!user) {
      setMessage("Your signed-in account is unavailable. Refresh the page and try again.");
      return;
    }
    setMessage("");
    form.clearErrors(["currentPassword", "newPassword", "confirmPassword"]);
    try {
      await updatePasswordWithReverification(user, {
        ...(user.passwordEnabled ? { currentPassword } : {}),
        newPassword,
      });
      form.reset();
      setMessage("Your password was updated.");
    } catch (error) {
      const field = getPasswordErrorField(error);
      if (field === "currentPassword") {
        form.setError(field, { type: "server", message: "That current password could not be verified. Check it and try again." });
      } else if (field === "newPassword") {
        form.setError(field, { type: "server", message: "Clerk did not accept this password. Review its password requirements and try again." });
      } else {
        setMessage("Clerk could not update your password. Check your connection and account password settings, then try again. This account or its sign-in settings may not allow password management. Your profile details are unchanged.");
      }
    }
  });

  return <Card className="border-border/70 shadow-sm" data-testid="section-profile-password">
    <CardHeader className="border-b bg-secondary/35 p-5">
      <CardTitle className="text-lg font-black">Password</CardTitle>
      <CardDescription>
        {isLoaded && user?.passwordEnabled
          ? "Change the password for your SilverBullet sign-in. Clerk checks its configured password requirements."
          : "Add a password to your account for signing in. Clerk checks its configured password requirements."}
      </CardDescription>
    </CardHeader>
    <CardContent className="p-5">
      {!isLoaded ? <p role="status" className="text-sm text-muted-foreground">Loading account password settings…</p>
        : !user ? <p role="alert" className="text-sm text-destructive">Password settings are unavailable. Refresh the page and try again.</p>
          : <Form {...form}>
            <form onSubmit={submitPassword} className="space-y-3" noValidate>
              {user.passwordEnabled && <FormField control={form.control} name="currentPassword" rules={{ required: "Enter your current password." }} render={({ field }) => <FormItem>
                <FormLabel>Current password</FormLabel>
                <FormControl><Input {...field} type="password" autoComplete="current-password" className="h-10" data-testid="input-current-password"/></FormControl>
                <FormMessage/>
              </FormItem>}/>}
              <FormField control={form.control} name="newPassword" rules={{ required: "Enter a new password." }} render={({ field }) => <FormItem>
                <FormLabel>New password</FormLabel>
                <FormControl><Input {...field} type="password" autoComplete="new-password" className="h-10" data-testid="input-new-password" onChange={(event) => {
                  field.onChange(event);
                  if (form.getValues("confirmPassword")) void form.trigger("confirmPassword");
                }}/></FormControl>
                <FormMessage/>
              </FormItem>}/>
              <FormField control={form.control} name="confirmPassword" rules={{
                required: "Confirm your new password.",
                validate: (value) => value === form.getValues("newPassword") || "Passwords do not match.",
              }} render={({ field }) => <FormItem>
                <FormLabel>Confirm new password</FormLabel>
                <FormControl><Input {...field} type="password" autoComplete="new-password" className="h-10" data-testid="input-confirm-password"/></FormControl>
                <FormMessage/>
              </FormItem>}/>
              <Button type="submit" className="w-full rounded-full font-bold" disabled={form.formState.isSubmitting} data-testid="button-update-password">
                {form.formState.isSubmitting ? "Updating…" : user.passwordEnabled ? "Change password" : "Set password"}
              </Button>
              {message && <p role={message === "Your password was updated." ? "status" : "alert"} className={`text-sm ${message === "Your password was updated." ? "font-semibold text-primary" : "text-destructive"}`} data-testid="status-profile-password">{message}</p>}
            </form>
          </Form>}
    </CardContent>
  </Card>;
}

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
  const exerciseProgressQuery = useGetExerciseProgress();
  const updateProfile = useUpdateProfile();
  const queryClient = useQueryClient();
  const requestPhotoUpload = useRequestProfilePhotoUpload();
  const completePhotoUpload = useCompleteProfilePhotoUpload();
  const removePhoto = useDeleteProfilePhoto();
  const [form, setForm] = useState<ProfileForm>({ name: "", dob: "", height: "", sex: "none", weightUnit: "kg", distanceUnit: "km", bodyMeasurementUnit: "cm", timezone: "UTC", weightGoal: "", dailyCalorieGoal: "", proteinGoal: "", carbsGoal: "", fatGoal: "", defaultSets: "3", defaultReps: "10", defaultRestSeconds: "90" });
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState("");
  const [selectedProgressExerciseId, setSelectedProgressExerciseId] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [photoMessage, setPhotoMessage] = useState("");
  const [uploadingBytes, setUploadingBytes] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [selectedPhotoPreview, setSelectedPhotoPreview] = useState("");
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
      height: profile.heightCm == null ? "" : String(fromMetricLength(profile.heightCm, getBodyMeasurementUnit(profile))),
      sex: profile.biologicalSex ?? "none", weightUnit: getWeightUnit(profile), distanceUnit: getDistanceUnit(profile),
      bodyMeasurementUnit: getBodyMeasurementUnit(profile),
      timezone: profile.timezone || "UTC",
      weightGoal: profile.weightGoal == null ? "" : String(fromMetricWeight(profile.weightGoal, getWeightUnit(profile))), dailyCalorieGoal: profile.dailyCalorieGoal?.toString() || "",
      proteinGoal: profile.proteinGoal?.toString() || "", carbsGoal: profile.carbsGoal?.toString() || "",
      fatGoal: profile.fatGoal?.toString() || "", defaultSets: String(profile.defaultSets ?? 3),
      defaultReps: String(profile.defaultReps ?? 10), defaultRestSeconds: String(profile.defaultRestSeconds ?? 90),
    });
  }, [profile]);
  useEffect(() => {
    const exercises = exerciseProgressQuery.data ?? [];
    if (!exercises.length) {
      setSelectedProgressExerciseId("");
      return;
    }
    if (!exercises.some((exercise) => String(exercise.exerciseId) === selectedProgressExerciseId)) {
      setSelectedProgressExerciseId(String(exercises[0].exerciseId));
    }
  }, [exerciseProgressQuery.data, selectedProgressExerciseId]);
  useEffect(() => {
    if (!photoFile) {
      setSelectedPhotoPreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(photoFile);
    setSelectedPhotoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [photoFile]);
  const { age, label: ageLabel } = getProfileAgeDisplay(profile, form.dob, new Date(), "Add your date of birth to calculate age.");
  const save = () => {
    if (form.dob && age == null) { setFormError("Enter a valid date of birth that is not in the future."); return; }
    setFormError("");
    setSaved(false);
    updateProfile.mutate({ data: {
      name: form.name,
      ...(form.dob ? { dateOfBirth: form.dob, age: age ?? undefined } : profile?.dateOfBirth ? { dateOfBirth: null } : {}),
      ...(form.height ? { heightCm: toMetricLength(Number(form.height), form.bodyMeasurementUnit) } : {}),
      biologicalSex: form.sex === "none" ? null : form.sex as "male" | "female",
      weightUnit: form.weightUnit,
      distanceUnit: form.distanceUnit,
      bodyMeasurementUnit: form.bodyMeasurementUnit,
      timezone: form.timezone || "UTC",
      ...(form.weightGoal ? { weightGoal: toMetricWeight(Number(form.weightGoal), form.weightUnit) } : {}),
      dailyCalorieGoal: Number(form.dailyCalorieGoal) || profile?.dailyCalorieGoal || 2000,
      proteinGoal: Number(form.proteinGoal) || profile?.proteinGoal || 150,
      carbsGoal: Number(form.carbsGoal) || profile?.carbsGoal || 200,
      fatGoal: Number(form.fatGoal) || profile?.fatGoal || 65,
      defaultSets: Math.max(1, Math.min(20, Number(form.defaultSets) || 3)),
      defaultReps: Math.max(1, Math.min(100, Number(form.defaultReps) || 10)),
      defaultRestSeconds: Math.max(15, Math.min(900, Number(form.defaultRestSeconds) || 90)),
    } }, { onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/profile"] }); setSaved(true); }, onError: () => setSaved(false) });
  };
  const handlePhotoSelection = (file: File | null) => {
    setPhotoError("");
    setPhotoMessage("");
    if (!file) {
      setPhotoFile(null);
      return;
    }
    if (!(PROFILE_PHOTO_TYPES as readonly string[]).includes(file.type)) {
      setPhotoFile(null);
      setPhotoError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size <= 0 || file.size > PROFILE_PHOTO_MAX_BYTES) {
      setPhotoFile(null);
      setPhotoError("Choose an image larger than 0 bytes and no larger than 5 MB.");
      return;
    }
    setPhotoFile(file);
  };
  const uploadPhoto = async () => {
    if (!photoFile) {
      setPhotoError("Choose an image before uploading.");
      return;
    }
    setPhotoError("");
    setPhotoMessage("");
    try {
      const upload = await requestPhotoUpload.mutateAsync({
        data: {
          contentType: photoFile.type as typeof PROFILE_PHOTO_TYPES[number],
          sizeBytes: photoFile.size,
        },
      });
      setUploadingBytes(true);
      const response = await fetch(upload.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": photoFile.type },
        body: photoFile,
      });
      if (!response.ok) throw new Error("The image upload failed.");
      await completePhotoUpload.mutateAsync({
        uploadId: upload.uploadId,
        data: {},
      });
      await queryClient.invalidateQueries({ queryKey: getGetProfileQueryKey() });
      setPhotoFile(null);
      setPhotoMessage("Profile picture saved.");
    } catch {
      setPhotoError("The picture could not be saved. Your current profile picture is unchanged; please try again.");
    } finally {
      setUploadingBytes(false);
    }
  };
  const deletePhoto = async () => {
    setPhotoError("");
    setPhotoMessage("");
    try {
      await removePhoto.mutateAsync();
      await queryClient.invalidateQueries({ queryKey: getGetProfileQueryKey() });
      setPhotoFile(null);
      setPhotoMessage("Profile picture removed.");
    } catch {
      setPhotoError("The profile picture could not be removed. Your saved picture is unchanged; please try again.");
    }
  };
  const photoBusy = requestPhotoUpload.isPending || uploadingBytes || completePhotoUpload.isPending || removePhoto.isPending;
  const fieldClass = "bg-secondary/45";
  const progressExercises = exerciseProgressQuery.data ?? [];
  const selectedProgressExercise = progressExercises.find((exercise) => String(exercise.exerciseId) === selectedProgressExerciseId);
  const progressChartData = (selectedProgressExercise?.workouts ?? []).map((workout) => ({
    ...workout,
    weight: fromMetricWeight(workout.bestWeightKg, form.weightUnit),
  }));
  const personalBest = progressChartData.reduce<(typeof progressChartData)[number] | null>(
    (best, point) => !best || point.bestWeightKg > best.bestWeightKg ? point : best,
    null,
  );
  const progressWeightLabel = form.weightUnit;
  const formatProgressDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    year: "numeric", month: "short", day: "numeric",
  });
  const formatProgressTick = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    month: "short", day: "numeric",
  });
  const renderProgressDot = (props: { cx?: number; cy?: number; payload?: (typeof progressChartData)[number] }) => {
    const { cx = 0, cy = 0, payload } = props;
    const isPersonalBest = payload?.workoutId === personalBest?.workoutId;
    if (!isPersonalBest) return <circle cx={cx} cy={cy} r={4} fill="hsl(var(--card))" stroke="hsl(var(--primary))" strokeWidth={2}/>;
    return <g transform={`translate(${cx} ${cy})`} aria-label="All-time best">
      <circle cx={0} cy={0} r={13} fill="#d4a017" fillOpacity={0.18}/>
      <path d="M-6 -8H6L5 0C4.5 3-4.5 3-5 0z M-6 -6H-9V-4C-9-1-7-1-5-1 M6 -6H9V-4C9-1 7-1 5-1 M-1 3H1V6H-1z M-4 6H4V8H-4z"
        fill="#b8860b" stroke="#8a6508" strokeWidth={0.8} strokeLinejoin="round"/>
    </g>;
  };

  if (isLoading) return <div className="mx-auto max-w-4xl space-y-5 p-6"><div className="h-12 w-48 animate-pulse rounded-xl bg-muted"/><div className="h-52 animate-pulse rounded-2xl bg-muted"/><div className="h-64 animate-pulse rounded-2xl bg-muted"/></div>;
  if (isError) return <div className="mx-auto max-w-3xl rounded-2xl border bg-card p-8"><h1 className="text-2xl font-black">Profile unavailable</h1><p role="alert" className="mt-2 text-muted-foreground">{profileErrorMessage}</p><Button className="mt-5" onClick={retryProfile} disabled={isFetching} data-testid="profile-retry">{isFetching ? "Retrying…" : recheckAccess ? "Recheck access and retry" : "Retry"}</Button></div>;

  return <main className="mx-auto max-w-4xl space-y-7 pb-10">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-primary"><Activity size={15}/>Your training setup</p><h1 className="text-4xl font-black tracking-tight sm:text-5xl">Profile</h1><p className="mt-2 text-muted-foreground">Keep the details behind your progress accurate.</p></div>
      <Button onClick={save} disabled={updateProfile.isPending} className="h-11 rounded-full px-6 font-bold" data-testid="save-profile">{updateProfile.isPending?"Saving…":saved?"Saved":"Save changes"}</Button>
    </header>
      <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 26rem), 1fr))" }}>
      <Card className="border-border/70 shadow-sm" data-testid="section-profile-picture">
       <CardHeader className="border-b bg-secondary/35">
         <CardTitle className="flex items-center gap-2 text-xl font-black"><Camera className="h-5 w-5 text-primary"/>Profile picture</CardTitle>
         <CardDescription>Choose a private JPEG, PNG, or WebP image up to 5 MB. Only your signed-in account can view it.</CardDescription>
       </CardHeader>
       <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
         <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-full border bg-secondary" data-testid="profile-picture-preview">
           {selectedPhotoPreview
             ? <img src={selectedPhotoPreview} alt="Selected profile picture preview" className="h-full w-full object-cover"/>
             : profile?.profileImageUrl
               ? <img src={profile.profileImageUrl} alt="Current profile picture" className="h-full w-full object-cover"/>
               : <UserRound className="h-10 w-10 text-muted-foreground" aria-hidden="true"/>}
         </div>
         <div className="min-w-0 flex-1 space-y-3">
           <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-bold transition-colors hover:bg-secondary focus-within:ring-2 focus-within:ring-ring">
             <ImagePlus className="h-4 w-4" aria-hidden="true"/>
             {profile?.profileImageUrl ? "Choose replacement" : "Choose picture"}
             <input
               ref={photoInputRef}
               type="file"
               accept="image/jpeg,image/png,image/webp"
               className="sr-only"
               aria-label="Choose a profile picture"
               data-testid="input-profile-picture"
               onChange={(event) => {
                 handlePhotoSelection(event.target.files?.[0] ?? null);
                 event.currentTarget.value = "";
               }}
             />
           </label>
           <p className="truncate text-sm text-muted-foreground" data-testid="text-profile-picture-selection">
             {photoFile ? `${photoFile.name} · ${(photoFile.size / (1024 * 1024)).toFixed(2)} MB selected` : profile?.profileImageUrl ? "Your current picture is saved privately." : "No picture selected. Your account menu will show a person icon."}
           </p>
           <div className="flex flex-wrap gap-2">
             <Button type="button" onClick={uploadPhoto} disabled={!photoFile || photoBusy} className="rounded-full" data-testid="button-save-profile-picture">
               {photoBusy && !removePhoto.isPending ? "Uploading…" : profile?.profileImageUrl ? "Save replacement" : "Save picture"}
             </Button>
             {profile?.profileImageUrl && <Button type="button" variant="outline" onClick={deletePhoto} disabled={photoBusy} className="rounded-full" data-testid="button-remove-profile-picture"><Trash2 className="mr-2 h-4 w-4"/>Remove picture</Button>}
           </div>
           {photoError && <p role="alert" className="text-sm text-destructive" data-testid="status-profile-picture-error">{photoError}</p>}
           {photoMessage && <p role="status" className="text-sm font-semibold text-primary" data-testid="status-profile-picture-success">{photoMessage}</p>}
         </div>
       </CardContent>
     </Card>
      <PasswordManagement/>
      </div>
    <Card className="overflow-hidden border-border/70 shadow-sm"><CardHeader className="border-b bg-secondary/35"><CardTitle className="flex items-center gap-2 text-xl font-black"><UserRound className="h-5 w-5 text-primary"/>Personal details</CardTitle><CardDescription>Used for body-composition estimates and your personal record. Log current weight and body measurements on the <a href="/body" className="font-semibold text-primary underline-offset-4 hover:underline">Body page</a>.</CardDescription></CardHeader>
      <CardContent className="grid gap-5 p-5 sm:grid-cols-2 sm:p-7">
        <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Name<Input data-testid="profile-name" value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} className={`mt-1.5 h-11 text-sm font-normal normal-case tracking-normal ${fieldClass}`}/></label>
        <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Date of birth<Input data-testid="profile-dob" type="date" value={form.dob} max={new Date().toISOString().slice(0,10)} onChange={(e)=>setForm({...form,dob:e.target.value})} className={`mt-1.5 h-11 text-sm font-normal normal-case tracking-normal ${fieldClass}`}/><span className="block pt-1 text-xs font-normal normal-case tracking-normal text-muted-foreground">{age != null ? `Derived age: ${age}` : ageLabel}</span></label>
        <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Height ({form.bodyMeasurementUnit})<Input data-testid="profile-height" type="number" inputMode="decimal" value={form.height} onChange={(e)=>setForm({...form,height:e.target.value})} className={`mt-1.5 h-11 text-sm font-normal normal-case tracking-normal ${fieldClass}`}/></label>
        <label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Biological sex for estimates<Select value={form.sex} onValueChange={(sex)=>setForm({...form,sex})}><SelectTrigger data-testid="profile-sex" className={`mt-1.5 h-11 text-sm font-normal normal-case tracking-normal ${fieldClass}`}><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">Not set</SelectItem><SelectItem value="male">Male</SelectItem><SelectItem value="female">Female</SelectItem></SelectContent></Select></label>
        <div className="space-y-3 sm:col-span-2">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Unit preferences</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {([
              { key: "weightUnit", label: "Weight", options: ["kg", "lb"] },
              { key: "distanceUnit", label: "Distance", options: ["km", "mi"] },
              { key: "bodyMeasurementUnit", label: "Body measurements", options: ["cm", "in"] },
            ] as const).map(({ key, label, options }) => (
              <fieldset key={key} className="space-y-2">
                <legend className="text-sm font-semibold">{label}</legend>
                <div className="grid grid-cols-2 gap-2">
                  {options.map((unit) => <button
                    key={unit}
                    type="button"
                    data-testid={`profile-${key}-${unit}`}
                    aria-pressed={form[key] === unit}
                    onClick={() => setForm((current) => {
                      if (key === "weightUnit") return {
                        ...current,
                        weightUnit: unit as WeightUnit,
                        weightGoal: current.weightGoal ? String(fromMetricWeight(toMetricWeight(Number(current.weightGoal), current.weightUnit), unit as WeightUnit)) : "",
                      };
                      if (key === "bodyMeasurementUnit") return {
                        ...current,
                        bodyMeasurementUnit: unit as BodyMeasurementUnit,
                        height: current.height ? String(fromMetricLength(toMetricLength(Number(current.height), current.bodyMeasurementUnit), unit as BodyMeasurementUnit)) : "",
                      };
                      return { ...current, distanceUnit: unit as "km" | "mi" };
                    })}
                    className={`rounded-lg border px-3 py-2 text-sm font-bold transition-colors ${form[key] === unit ? "border-primary bg-primary/10 text-primary" : "bg-background hover:bg-secondary"}`}
                  >{unit}</button>)}
                </div>
              </fieldset>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Each category is independent. Saved measurements stay normalized.</p>
        </div>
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
    <Card className="overflow-hidden border-border/70 shadow-sm" data-testid="section-exercise-progress">
      <CardHeader className="border-b bg-secondary/35">
        <CardTitle className="flex items-center gap-2 text-xl font-black"><Dumbbell className="h-5 w-5 text-primary"/>Exercise progress</CardTitle>
        <CardDescription>Track your best completed strength set in each workout. Loads are stored in kilograms and shown in your selected units.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5 p-5 sm:p-7">
        {exerciseProgressQuery.isLoading ? <div className="space-y-4" role="status" aria-label="Loading exercise progress">
          <div className="h-11 animate-pulse rounded-xl bg-muted"/>
          <div className="h-72 animate-pulse rounded-xl bg-muted"/>
        </div> : exerciseProgressQuery.isError ? <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-5">
          <p role="alert" className="text-sm text-destructive">Exercise progress could not load. Your workout history is safe; retry the request.</p>
          <Button type="button" variant="outline" className="mt-4" onClick={() => exerciseProgressQuery.refetch()} disabled={exerciseProgressQuery.isFetching} data-testid="exercise-progress-retry">
            {exerciseProgressQuery.isFetching ? "Retrying…" : "Retry"}
          </Button>
        </div> : !progressExercises.length ? <div className="rounded-xl bg-secondary/50 p-6 text-center">
          <Dumbbell className="mx-auto mb-3 h-8 w-8 text-primary"/>
          <p className="font-semibold">No strength progress yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Complete a weighted strength set in a workout to start your history.</p>
        </div> : selectedProgressExercise ? <>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <label className="w-full space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground sm:max-w-sm">
              Exercise
              <Select value={selectedProgressExerciseId} onValueChange={setSelectedProgressExerciseId}>
                <SelectTrigger data-testid="exercise-progress-select" className={`mt-1.5 h-11 text-sm font-normal normal-case tracking-normal ${fieldClass}`} aria-label="Select exercise progress">
                  <SelectValue placeholder="Select an exercise"/>
                </SelectTrigger>
                <SelectContent>{progressExercises.map((exercise) => <SelectItem key={exercise.exerciseId} value={String(exercise.exerciseId)}>{exercise.exerciseName}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            {personalBest && <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3" data-testid="exercise-progress-pr">
              <Trophy className="h-6 w-6 shrink-0 text-amber-600" aria-hidden="true"/>
              <div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">All-time best</p>
                <p className="text-xl font-black">{personalBest.weight.toFixed(1)} {progressWeightLabel}</p>
                <p className="text-xs text-muted-foreground">{formatProgressDate(personalBest.date)}</p>
              </div>
            </div>}
          </div>
          {progressChartData.length ? <div className="h-72 w-full" data-testid="exercise-progress-chart">
            <ResponsiveContainer>
              <LineChart data={progressChartData} margin={{ top: 14, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 5"/>
                <XAxis dataKey="date" tickFormatter={formatProgressTick} tickLine={false} axisLine={false} fontSize={11}/>
                <YAxis domain={["auto", "auto"]} tickLine={false} axisLine={false} fontSize={11} tickFormatter={(value: number) => `${value} ${progressWeightLabel}`}/>
                <Tooltip labelFormatter={(value) => formatProgressDate(String(value))} formatter={(value: number) => [`${value.toFixed(1)} ${progressWeightLabel}`, "Best set"]} contentStyle={{ borderRadius: 12, borderColor: "hsl(var(--border))", background: "hsl(var(--card))" }}/>
                <Line dataKey="weight" type="monotone" stroke="hsl(var(--primary))" strokeWidth={3} dot={renderProgressDot} activeDot={{ r: 6 }}/>
              </LineChart>
            </ResponsiveContainer>
          </div> : <div className="rounded-xl bg-secondary/50 p-6 text-center">
            <p className="font-semibold">No eligible set history for this exercise</p>
            <p className="mt-1 text-sm text-muted-foreground">Complete a weighted strength set to add a point.</p>
          </div>}
          {personalBest && <p className="text-xs text-muted-foreground">The gold trophy marks this exercise’s highest completed set weight across all recorded workouts.</p>}
        </> : null}
      </CardContent>
    </Card>
    <Card className="border-border/70 shadow-sm"><CardHeader className="border-b bg-secondary/35"><CardTitle className="flex items-center gap-2 text-xl font-black"><Target className="h-5 w-5 text-primary"/>Goals & defaults</CardTitle><CardDescription>Keep your existing targets; tune them when your training week changes.</CardDescription></CardHeader><CardContent className="space-y-6 p-5 sm:p-7">
      <div className="grid gap-4 sm:grid-cols-2"><label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Target weight ({form.weightUnit})<Input data-testid="profile-weight-goal" type="number" value={form.weightGoal} onChange={(e)=>setForm({...form,weightGoal:e.target.value})} className={`mt-1.5 h-11 ${fieldClass}`}/></label><label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Daily calories<Input data-testid="profile-calorie-goal" type="number" value={form.dailyCalorieGoal} onChange={(e)=>setForm({...form,dailyCalorieGoal:e.target.value})} className={`mt-1.5 h-11 ${fieldClass}`}/></label></div>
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
