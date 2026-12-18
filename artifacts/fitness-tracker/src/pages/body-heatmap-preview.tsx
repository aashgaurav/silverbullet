import { useSearch } from "wouter";
import { BodyHeatmapSnapshot } from "@/pages/body";

export default function BodyHeatmapPreview() {
  const search = useSearch();
  const requestedSex = new URLSearchParams(search).get("sex");
  const sex = requestedSex === "female" ? "female" : "male";
  const label = sex === "female" ? "Female" : "Male";

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-8">
      <div className="mx-auto max-w-4xl">
        <header className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-primary">Illustrative progress example</p>
          <h1 className="mt-2 font-serif text-4xl font-bold">{label} muscle heatmap</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Example comparison: chest 36″ → 39″, body fat 22% → 17%, with improved shoulder and arm measurements and a smaller waist.
          </p>
        </header>
        <section className="rounded-3xl border bg-card p-5 shadow-sm sm:p-8">
          <BodyHeatmapSnapshot biologicalSex={sex}/>
          <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 border-t pt-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-full bg-[#21866f]"/>Improving</span>
            <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-full bg-[#c7544c]"/>Regressing</span>
            <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-full bg-[#c99435]"/>Mixed change</span>
            <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-full bg-[#e8ebec]"/>Not measured</span>
          </div>
        </section>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Circumference changes provide training context; they do not directly measure muscle mass.
        </p>
      </div>
    </main>
  );
}
