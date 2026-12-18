import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, ChevronLeft, ChevronRight, ImagePlus, MapPin, X } from "lucide-react";
import { getGetCurrentAccountQueryKey, getListBodyPhotosQueryKey, useCompleteBodyPhotoUpload, useGetCurrentAccount, useListBodyPhotos, useRequestBodyPhotoUpload } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const maxSize = 10 * 1024 * 1024;
const supportedTypes = ["image/jpeg", "image/png", "image/webp"] as const;

const localDateTime = (date = new Date()) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

export default function BodyPhotos() {
  const client = useQueryClient();
  const account = useGetCurrentAccount({ query: { queryKey: getGetCurrentAccountQueryKey() } });
  const isPhotoOwner = account.data?.allowed === true && account.data.role === "user";
  const photos = useListBodyPhotos({ query: { enabled: isPhotoOwner, queryKey: getListBodyPhotosQueryKey() } });
  const requestUpload = useRequestBodyPhotoUpload();
  const completeUpload = useCompleteBodyPhotoUpload();
  const [file, setFile] = useState<File | null>(null);
  const [takenAt, setTakenAt] = useState(localDateTime);
  const [place, setPlace] = useState("");
  const [comments, setComments] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const orderedPhotos = useMemo(() => [...(photos.data ?? [])].sort((a,b) => new Date(b.takenAt).getTime() - new Date(a.takenAt).getTime()), [photos.data]);
  const activePhoto = activeIndex == null ? null : orderedPhotos[activeIndex] ?? null;
  const closeGallery = () => setActiveIndex(null);
  const moveGallery = (step: number) => setActiveIndex((index) => index == null || !orderedPhotos.length ? index : (index + step + orderedPhotos.length) % orderedPhotos.length);

  useEffect(() => {
    if (activeIndex == null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") { event.preventDefault(); moveGallery(-1); }
      if (event.key === "ArrowRight") { event.preventDefault(); moveGallery(1); }
      if (event.key === "Escape") closeGallery();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, orderedPhotos.length]);

  const handleFile = (next: File | null) => {
    setUploadError("");
    setUploadSuccess(false);
    if (!next) { setFile(null); return; }
    if (!(supportedTypes as readonly string[]).includes(next.type)) { setFile(null); setUploadError("Choose a JPEG, PNG, or WebP image."); return; }
    if (next.size > maxSize) { setFile(null); setUploadError("Images must be 10 MB or smaller."); return; }
    setFile(next);
  };

  const upload = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) { setUploadError("Choose a photo before saving."); return; }
    setUploadError("");
    setUploadSuccess(false);
    try {
      const uploadUrl = await requestUpload.mutateAsync({
        data: { contentType: file.type as typeof supportedTypes[number], sizeBytes: file.size },
      });
      const response = await fetch(uploadUrl.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!response.ok) throw new Error("The photo could not be uploaded.");
      await completeUpload.mutateAsync({
        uploadId: uploadUrl.uploadId,
        data: {
          takenAt: new Date(takenAt).toISOString(),
          place: place.trim() || null,
          comments: comments.trim() || null,
        },
      });
      await client.invalidateQueries({ queryKey: getListBodyPhotosQueryKey() });
      setFile(null);
      setPlace("");
      setComments("");
      setTakenAt(localDateTime());
      setUploadSuccess(true);
    } catch {
      setUploadError("Photo upload didn’t finish. Your existing gallery is unchanged; try again.");
    }
  };

  if (account.isLoading) return <section className="rounded-3xl border bg-card p-6"><div className="h-8 w-48 animate-pulse rounded bg-muted"/><div className="mt-4 h-40 animate-pulse rounded-2xl bg-muted"/></section>;
  if (account.isError) return <section className="rounded-3xl border bg-card p-6"><h2 className="font-serif text-2xl font-bold">Private photo record</h2><p className="mt-2 text-sm text-muted-foreground">Account access could not be confirmed. Retry before opening private photo records.</p><Button variant="outline" className="mt-4" onClick={() => account.refetch()}>Retry</Button></section>;
  if (!isPhotoOwner) return null;

  return (
    <>
      <section className="space-y-6 rounded-[1.75rem] border bg-card p-5 sm:p-7" data-testid="section-body-photos">
        <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.17em] text-primary"><Camera size={14}/>Private archive</p><h2 className="mt-1 font-serif text-3xl font-bold tracking-tight">Progress photos</h2><p className="mt-1 max-w-xl text-sm text-muted-foreground">A visual record for you alone. Browse the thumbnails or open a full-screen timeline.</p></div><span className="rounded-full bg-secondary px-3 py-1.5 text-xs font-bold text-secondary-foreground">{orderedPhotos.length} {orderedPhotos.length === 1 ? "photo" : "photos"}</span></header>
        <form onSubmit={upload} className="grid gap-4 rounded-2xl bg-secondary/55 p-4 sm:grid-cols-2 sm:p-5" data-testid="form-upload-body-photo">
          <label className="group flex min-h-28 cursor-pointer items-center gap-4 rounded-xl border border-dashed border-primary/40 bg-card px-4 py-4 transition-colors hover:border-primary">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><ImagePlus size={19}/></span>
            <span className="min-w-0"><span className="block text-sm font-bold">{file ? file.name : "Choose a progress photo"}</span><span className="mt-1 block text-xs text-muted-foreground">JPEG, PNG or WebP · max 10 MB</span></span>
            <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => handleFile(event.target.files?.[0] ?? null)} data-testid="input-body-photo-file"/>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Date &amp; time<Input type="datetime-local" value={takenAt} onChange={(event) => setTakenAt(event.target.value)} required className="h-11 bg-card text-sm normal-case tracking-normal" data-testid="input-photo-taken-at"/></label>
            <label className="space-y-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Place <span className="font-normal normal-case tracking-normal">(optional)</span><span className="relative block"><MapPin className="absolute left-3 top-3 h-4 w-4"/><Input maxLength={160} value={place} onChange={(event) => setPlace(event.target.value)} placeholder="Training room" className="h-11 bg-card pl-9 text-sm normal-case tracking-normal" data-testid="input-photo-place"/></span></label>
            <label className="space-y-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground sm:col-span-2">Comments <span className="font-normal normal-case tracking-normal">(optional)</span><Input maxLength={2000} value={comments} onChange={(event) => setComments(event.target.value)} placeholder="A note to remember this moment" className="h-11 bg-card text-sm normal-case tracking-normal" data-testid="input-photo-comments"/></label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
            <p className="min-h-5 text-sm text-destructive" role="alert" data-testid="status-photo-upload-error">{uploadError}</p>
            <div className="ml-auto flex items-center gap-3">{uploadSuccess && <span role="status" className="text-sm font-semibold text-primary">Photo saved to your archive.</span>}<Button type="submit" disabled={!file || requestUpload.isPending || completeUpload.isPending} className="rounded-full px-5" data-testid="button-save-photo">{requestUpload.isPending || completeUpload.isPending ? "Saving photo…" : "Save photo"}</Button></div>
          </div>
        </form>
        {photos.isLoading ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Loading progress photos">{[1,2,3,4].map((item)=><div key={item} className="aspect-[4/5] animate-pulse rounded-2xl bg-muted"/>)}</div>
        : photos.isError ? <div className="rounded-2xl bg-secondary/50 p-8 text-center"><p className="font-bold">Photos could not load.</p><p className="mt-1 text-sm text-muted-foreground">Your archive is unchanged. Retry the request.</p><Button variant="outline" className="mt-4" onClick={() => photos.refetch()} data-testid="button-retry-photos">Retry</Button></div>
        : !orderedPhotos.length ? <div className="rounded-2xl border border-dashed p-9 text-center"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-accent text-accent-foreground"><Camera size={22}/></span><h3 className="mt-4 font-serif text-xl font-bold">Your first frame is waiting.</h3><p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">Add a photo whenever you want a visual checkpoint. Date, place, and notes stay with your private record.</p></div>
        : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{orderedPhotos.map((photo,index)=><button key={photo.id} type="button" onClick={() => setActiveIndex(index)} className="group overflow-hidden rounded-2xl border bg-background text-left transition-transform hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid={`button-open-photo-${photo.id}`} aria-label={`Open photo from ${new Date(photo.takenAt).toLocaleString()}`}>
          <div className="relative aspect-[4/5] overflow-hidden bg-muted"><img src={photo.imageUrl} alt={`Progress photo, ${new Date(photo.takenAt).toLocaleDateString()}`} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"/><span className="absolute bottom-2 left-2 rounded-full bg-foreground/75 px-2.5 py-1 text-[10px] font-bold text-background backdrop-blur">{new Date(photo.takenAt).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}</span></div>
          <div className="space-y-1 p-3"><p className="truncate text-sm font-bold">{new Date(photo.takenAt).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"})}{photo.place ? <span className="font-normal text-muted-foreground"> · {photo.place}</span> : null}</p><p className="line-clamp-2 min-h-4 text-xs text-muted-foreground">{photo.comments || "No comments"}</p></div>
        </button>)}</div>}
      </section>
      {activePhoto && activeIndex != null && <div className="fixed inset-0 z-[80] flex flex-col bg-foreground/95 text-background" role="dialog" aria-modal="true" aria-label="Progress photo gallery" data-testid="dialog-photo-gallery">
        <header className="flex items-center justify-between gap-4 px-4 py-4 sm:px-7"><div className="min-w-0"><p className="truncate font-bold">{new Date(activePhoto.takenAt).toLocaleString(undefined,{dateStyle:"long",timeStyle:"short"})}</p><p className="truncate text-sm text-background/60">{activePhoto.place || "Place not specified"} · {activeIndex + 1} of {orderedPhotos.length}</p></div><Button variant="ghost" size="icon" onClick={closeGallery} aria-label="Close gallery and return to Body" className="shrink-0 text-background hover:bg-background/10 hover:text-background" data-testid="button-close-photo-gallery"><X/></Button></header>
        <div className="relative flex min-h-0 flex-1 items-center justify-center px-12 pb-6 sm:px-20">
          <Button variant="ghost" size="icon" onClick={() => moveGallery(-1)} aria-label="Previous photo" className="absolute left-2 z-10 h-11 w-11 rounded-full bg-background/10 text-background hover:bg-background/20 hover:text-background sm:left-6" data-testid="button-previous-photo"><ChevronLeft/></Button>
          <img src={activePhoto.imageUrl} alt={`Progress photo, ${new Date(activePhoto.takenAt).toLocaleDateString()}`} className="max-h-full max-w-full rounded-lg object-contain"/>
          <Button variant="ghost" size="icon" onClick={() => moveGallery(1)} aria-label="Next photo" className="absolute right-2 z-10 h-11 w-11 rounded-full bg-background/10 text-background hover:bg-background/20 hover:text-background sm:right-6" data-testid="button-next-photo"><ChevronRight/></Button>
        </div>
        {activePhoto.comments && <p className="mx-auto max-w-2xl px-6 pb-5 text-center text-sm leading-relaxed text-background/75">{activePhoto.comments}</p>}
        <div className="flex justify-center gap-2 overflow-x-auto px-5 pb-5">{orderedPhotos.map((photo,index)=><button key={photo.id} type="button" onClick={() => setActiveIndex(index)} aria-label={`Show photo ${index+1}`} aria-current={index === activeIndex} className={`h-14 w-11 shrink-0 overflow-hidden rounded-md border-2 ${index===activeIndex?"border-primary":"border-transparent opacity-55 hover:opacity-100"}`}><img src={photo.imageUrl} alt="" className="h-full w-full object-cover"/></button>)}</div>
      </div>}
    </>
  );
}
