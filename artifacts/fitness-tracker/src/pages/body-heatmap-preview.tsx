import { useSearch } from "wouter";
import BodyHeatmapFigure, { makeBodyHeatmapChanges } from "@/pages/body-heatmap-figure";

const earlier = {
  chest: 91.44, shoulders: 116.84, leftBiceps: 33.02, rightBiceps: 33.02,
  leftTriceps: 30.48, rightTriceps: 30.48, leftForearm: 27.94, rightForearm: 27.94,
  leftThigh: 55.88, rightThigh: 55.88, leftCalf: 35.56, rightCalf: 35.56,
};
const latest = {
  chest: 99.06, shoulders: 119.38, leftBiceps: 35.56, rightBiceps: 35.56,
  leftTriceps: 31.75, rightTriceps: 31.75, leftForearm: 27.94, rightForearm: 27.94,
  leftThigh: 57.15, rightThigh: 54.61, leftCalf: 35.56, rightCalf: 35.56,
};
const exampleChanges = makeBodyHeatmapChanges(earlier, latest);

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
          <BodyHeatmapFigure biologicalSex={sex} changes={exampleChanges}/>
          <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 border-t pt-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-[#d3f2e0]"/>Smaller increase</span>
            <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-[#04704e]"/>Larger increase</span>
            <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-[#b13632]"/>Decrease</span>
            <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-[#d9e0e2]"/>No meaningful change</span>
            <span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-[#edf0f1]"/>Not measured</span>
          </div>
        </section>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Circumference changes provide training context; they do not directly measure muscle mass.
        </p>
      </div>
    </main>
  );
}
