import { Link } from "wouter";
import { useClerk, useAuth } from "@clerk/react";
import { useQueryClient } from "@tanstack/react-query";
import { Activity, ArrowRight, Clock3, LockKeyhole, LogOut } from "lucide-react";
import { useGetCurrentAccount, getGetCurrentAccountQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";

export function PublicHome() {
  const { isLoaded, isSignedIn } = useAuth();
  const query = useGetCurrentAccount({
    query: { enabled: isLoaded && !!isSignedIn, queryKey: getGetCurrentAccountQueryKey() },
  });
  if (isLoaded && isSignedIn && query.data?.allowed) return <LandingContinue />;
  if (isLoaded && isSignedIn && !query.isLoading && query.data) return <PendingAccess />;

  return (
    <main className="min-h-[100dvh] overflow-hidden bg-background">
      <div className="mx-auto grid min-h-[100dvh] max-w-7xl items-center gap-12 px-6 py-12 lg:grid-cols-[1fr_.9fr] lg:px-12">
        <section className="relative z-10 max-w-2xl">
          <div className="mb-12 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary text-primary-foreground"><Activity size={22}/></span>
            <span className="font-serif text-xl font-bold tracking-tight">SilverBullet</span>
          </div>
          <p className="mb-5 flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-primary"><span className="h-px w-8 bg-primary"/>Your training, in perspective</p>
          <h1 className="font-serif text-5xl font-bold leading-[1.02] tracking-[-.055em] sm:text-7xl">Small steps.<br/><span className="text-primary">A stronger</span><br/>through-line.</h1>
          <p className="mt-7 max-w-lg text-lg leading-relaxed text-muted-foreground">Keep workouts, meals, and body progress in one private record. Build consistency without losing sight of the bigger picture.</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-12 rounded-full px-6 font-bold"><Link href="/sign-up">Create account <ArrowRight className="ml-2 h-4 w-4"/></Link></Button>
            <Button asChild variant="outline" size="lg" className="h-12 rounded-full px-6 font-bold"><Link href="/sign-in">Sign in</Link></Button>
          </div>
          <div className="mt-14 flex items-center gap-3 text-xs font-semibold text-muted-foreground"><LockKeyhole size={14} className="text-primary"/>Personal records stay private to your account.</div>
        </section>
        <section className="relative hidden min-h-[620px] items-center justify-center lg:flex" aria-label="Progress overview">
          <div className="absolute right-0 top-10 h-[480px] w-[480px] rounded-full border border-primary/15"/>
          <div className="absolute right-12 top-22 h-[385px] w-[385px] rounded-full border border-primary/15"/>
          <div className="absolute right-[112px] top-[152px] h-[295px] w-[295px] rounded-full bg-[radial-gradient(circle_at_35%_35%,hsl(151_34%_44%),hsl(151_34%_23%))] shadow-[0_35px_100px_-35px_hsl(151_34%_25%/.5)]"/>
          <div className="absolute right-[148px] top-[188px] grid h-[223px] w-[223px] place-items-center rounded-full border border-white/20 text-center text-background">
            <div><span className="block text-[10px] font-bold uppercase tracking-[.24em] text-background/65">One day at a time</span><span className="mt-2 block font-serif text-6xl font-bold">01</span><span className="text-sm text-background/70">show up again</span></div>
          </div>
          <div className="absolute left-2 top-28 w-56 rotate-[-4deg] rounded-2xl border bg-card p-5 shadow-xl">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-muted-foreground">Training log</p><p className="mt-2 font-serif text-2xl font-bold">Make it count.</p><div className="mt-5 flex items-end gap-1.5">{[34,52,45,74,60,88,68,98,78].map((height,index)=><span key={index} className={`w-full rounded-t-sm ${index===7?"bg-primary":"bg-primary/25"}`} style={{height}}/>)}</div><p className="mt-3 text-xs text-muted-foreground">A record that adds up.</p>
          </div>
          <div className="absolute bottom-20 left-10 w-52 rotate-[3deg] rounded-2xl border bg-card p-5 shadow-xl">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-muted-foreground">Daily rhythm</p><div className="mt-4 flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-full bg-accent font-serif text-lg font-bold text-accent-foreground">78</div><div><p className="font-bold">Keep your pace</p><p className="text-xs text-muted-foreground">Fuel, move, recover.</p></div></div>
          </div>
        </section>
      </div>
    </main>
  );
}

function LandingContinue() {
  return <div className="grid min-h-[100dvh] place-items-center"><div className="text-center"><div className="mx-auto mb-4 h-8 w-32 animate-pulse rounded-full bg-muted"/><p className="text-sm text-muted-foreground">Opening your training record…</p></div></div>;
}

export function PendingAccess() {
  const { signOut } = useClerk();
  const { userId } = useAuth();
  const client = useQueryClient();
  return (
    <main className="grid min-h-[100dvh] place-items-center bg-background px-5">
      <section className="w-full max-w-lg rounded-[2rem] border bg-card p-7 text-center shadow-[0_24px_80px_-55px_hsl(216_25%_17%/.45)] sm:p-10" data-testid="status-pending-access">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent text-accent-foreground"><Clock3 size={25}/></span>
        <p className="mt-6 text-xs font-bold uppercase tracking-[.2em] text-primary">SilverBullet access</p>
        <h1 className="mt-2 font-serif text-3xl font-bold tracking-tight">Your account is in the queue.</h1>
        <p className="mx-auto mt-4 max-w-sm leading-relaxed text-muted-foreground">You’re signed in, but access hasn’t been enabled yet. An administrator will need to add your account before your personal tracker opens.</p>
        {userId && <div className="mx-auto mt-5 max-w-sm rounded-xl bg-secondary/60 p-3 text-left"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Share this account ID with your administrator</p><code className="mt-2 block break-all text-xs">{userId}</code><Button variant="outline" size="sm" className="mt-3 rounded-full" onClick={() => void navigator.clipboard?.writeText(userId)}>Copy account ID</Button></div>}
        <Button variant="outline" className="mt-7 rounded-full" onClick={async () => { await signOut({ redirectUrl: import.meta.env.BASE_URL }); client.clear(); }} data-testid="button-pending-signout"><LogOut className="mr-2 h-4 w-4"/>Sign out</Button>
      </section>
    </main>
  );
}
