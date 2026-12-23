import { useEffect, useMemo, useRef, useState } from "react";
import type { BodyChart as BodyChartInstance, BodyState } from "@emmorts/body-muscles";
import {
  getBodyHeatmapChange,
  selectHeatmapModel,
  type BodyHeatmapChange,
  type HeatmapModel,
} from "./body-heatmap";

type MeasurementKey =
  | "chest"
  | "shoulders"
  | "leftBiceps"
  | "rightBiceps"
  | "leftTriceps"
  | "rightTriceps"
  | "leftForearm"
  | "rightForearm"
  | "leftThigh"
  | "rightThigh"
  | "leftCalf"
  | "rightCalf";

export type BodyHeatmapChanges = Record<MeasurementKey, BodyHeatmapChange>;
type ViewSideName = "anterior" | "posterior";
type BodyMusclesModule = typeof import("@emmorts/body-muscles");

const svgNamespace = "http://www.w3.org/2000/svg";

const measurementLabels: Record<MeasurementKey, string> = {
  chest: "Chest circumference",
  shoulders: "Shoulder circumference",
  leftBiceps: "Left bicep circumference",
  rightBiceps: "Right bicep circumference",
  leftTriceps: "Left tricep circumference",
  rightTriceps: "Right tricep circumference",
  leftForearm: "Left forearm circumference",
  rightForearm: "Right forearm circumference",
  leftThigh: "Left thigh circumference",
  rightThigh: "Right thigh circumference",
  leftCalf: "Left calf circumference",
  rightCalf: "Right calf circumference",
};

function measurementForRegion(id: string): MeasurementKey | null {
  const side = id.endsWith("-left") ? "left" : id.endsWith("-right") ? "right" : null;
  if (id.startsWith("chest-")) return "chest";
  if (id.startsWith("shoulder-") || id.startsWith("deltoid-rear-")) return "shoulders";
  if (id.startsWith("biceps-") && side) return `${side}Biceps` as MeasurementKey;
  if (id.startsWith("triceps-") && side) return `${side}Triceps` as MeasurementKey;
  if (id.startsWith("forearm-") && side) return `${side}Forearm` as MeasurementKey;
  if (
    (id.startsWith("quads-") || id.startsWith("hamstrings-") || id.startsWith("adductors-"))
    && side
  ) return `${side}Thigh` as MeasurementKey;
  if ((id.startsWith("calves-") || id.startsWith("tibialis-anterior-")) && side) {
    return `${side}Calf` as MeasurementKey;
  }
  return null;
}

function labelFor(changes: BodyHeatmapChanges, id: string, fallback: string): string {
  const key = measurementForRegion(id);
  if (!key) return `${fallback}. This region is shown for anatomical context and is not mapped to a tape measurement.`;
  const side = key.startsWith("left") ? "Left " : key.startsWith("right") ? "Right " : "";
  return `${side}${measurementLabels[key].toLowerCase()}: ${changes[key].label}. Circumference is a proxy, not a direct measure of muscle mass.`;
}

function modelScaleForRegion(model: HeatmapModel, id: string): number {
  if (model === "female") {
    if (id.startsWith("shoulder-") || id.startsWith("deltoid-rear-")) return 0.98;
    if (id.startsWith("traps-")) return 0.97;
    if (id.startsWith("chest-")) return 0.98;
    if (
      id.startsWith("abs-")
      || id.startsWith("obliques-")
      || id.startsWith("serratus-anterior-")
      || id.startsWith("lats-")
      || id.startsWith("lower-back-")
      || id === "spine"
    ) return 0.94;
    if (id.startsWith("gluteus-")) return 1.03;
    if (id.startsWith("adductors-")) return 1.05;
    if (id.startsWith("quads-")) return 1.02;
    if (id.startsWith("hand-back-")) return 1.1;
    if (id.startsWith("forearm-")) return 1.025;
    return 1;
  }

  if (
    id.startsWith("shoulder-")
    || id.startsWith("deltoid-rear-")
    || id.startsWith("traps-")
  ) return 1.12;
  if (id.startsWith("chest-")) return 1.08;
  if (
    id.startsWith("abs-")
    || id.startsWith("obliques-")
    || id.startsWith("serratus-anterior-")
    || id.startsWith("lats-")
    || id.startsWith("lower-back-")
    || id === "spine"
  ) return 1.02;
  if (id.startsWith("gluteus-") || id.startsWith("adductors-") || id.startsWith("quads-")) {
    return 0.97;
  }
  return 1;
}

function addFemaleHair(svg: SVGSVGElement, anterior: boolean): void {
  const firstMuscle = svg.querySelector<SVGPathElement>(".body-chart-muscle");
  if (!firstMuscle) return;
  const headStyle = svg.ownerDocument.defaultView?.getComputedStyle(firstMuscle);
  const headFill = headStyle?.fill || firstMuscle.getAttribute("fill") || "#e8edef";
  const headFillOpacity = headStyle?.fillOpacity || firstMuscle.style.fillOpacity || "1";

  const hair = svg.ownerDocument.createElementNS(svgNamespace, "g");
  hair.setAttribute("aria-hidden", "true");
  hair.setAttribute("pointer-events", "none");
  hair.setAttribute("stroke", "#73817d");
  hair.setAttribute("stroke-opacity", "1");
  hair.setAttribute("stroke-width", "0.12");
  hair.setAttribute("stroke-linejoin", "round");

  const projection = svg.ownerDocument.createElementNS(svgNamespace, "g");
  if (!anterior) projection.setAttribute("transform", "translate(109 0) scale(-1 1)");
  const ponytail = svg.ownerDocument.createElementNS(svgNamespace, "path");
  ponytail.setAttribute(
    "d",
    anterior
      ? "M19.5 6.8 C21 6.5 22.5 7.2 23.4 8.8 C24.2 10.1 24.4 11.5 25.3 12.7 C26.1 13.7 27 14.5 27.3 15.5 C27.5 16.2 27 16.6 26.3 16.5 C24.7 16.2 23.6 15.4 23 14.3 C22.3 13.2 22 11.9 21.3 10.8 C20.5 9.6 19.9 8.3 19.5 6.8 Z"
      : "M55.6 7.4 C57.1 6.9 58.4 7.6 59.4 8.8 C60.3 9.8 60.7 10.9 61.7 11.9 C62.7 12.8 64.1 13.2 64.7 14 C64.9 14.5 64.5 14.6 63.9 14.5 C62.8 14.3 62.1 13.6 61.6 12.8 C60.9 11.8 60.2 10.7 59.1 9.7 C58.1 8.8 56.9 8.2 55.6 7.4 Z",
  );
  ponytail.style.fill = headFill;
  ponytail.style.fillOpacity = headFillOpacity;
  projection.appendChild(ponytail);

  const tie = svg.ownerDocument.createElementNS(svgNamespace, "ellipse");
  tie.setAttribute("cx", anterior ? "20.8" : "56.8");
  tie.setAttribute("cy", anterior ? "7.4" : "7.7");
  tie.setAttribute("rx", "0.95");
  tie.setAttribute("ry", "0.68");
  tie.style.fill = headFill;
  tie.style.fillOpacity = headFillOpacity;
  projection.appendChild(tie);
  hair.appendChild(projection);

  svg.insertBefore(hair, firstMuscle);
}

function BodyView({
  model,
  view,
  changes,
}: {
  model: HeatmapModel;
  view: ViewSideName;
  changes: BodyHeatmapChanges;
}) {
  const anterior = view === "anterior";
  const titleId = `body-map-${model}-${view}-title`;
  const descriptionId = `body-map-${model}-${view}-description`;
  const mountRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<BodyChartInstance | null>(null);
  const changesRef = useRef(changes);
  changesRef.current = changes;
  const [mapModule, setMapModule] = useState<BodyMusclesModule | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const libraryView = mapModule
    ? (anterior ? mapModule.ViewSide.FRONT : mapModule.ViewSide.BACK)
    : null;

  const state = useMemo<BodyState>(() => {
    if (!mapModule || libraryView === null) return {};
    return Object.fromEntries(
      mapModule.MUSCLE_MAP.filter((muscle) => muscle.view === libraryView)
        .map((muscle) => [muscle.id, { intensity: 0, selected: false }]),
    ) as BodyState;
  }, [libraryView, mapModule]);

  useEffect(() => {
    let mounted = true;
    void import("@emmorts/body-muscles")
      .then((module) => {
        if (mounted) setMapModule(module);
      })
      .catch(() => {
        if (mounted) setMapFailed(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!mapModule || libraryView === null || mapFailed || !mountRef.current) return;
    let chart: BodyChartInstance | null = null;
    try {
      chart = new mapModule.BodyChart(mountRef.current, {
        view: libraryView,
        bodyState: state,
        interactive: false,
        showTooltip: false,
        showViewLabel: false,
        enableTransitions: false,
        ariaLabel: `${model === "male" ? "Male" : "Female"} ${anterior ? "front" : "back"} circumference comparison map`,
        intensityColor: () => "#e8edef",
        labels: {
          region: (muscle) => labelFor(changesRef.current, muscle.id, muscle.name),
        },
      });
      chartRef.current = chart;
      const svg = mountRef.current.querySelector("svg");
      if (svg) {
        svg.setAttribute("aria-labelledby", titleId);
        svg.setAttribute("aria-describedby", descriptionId);
        if (model === "female") addFemaleHair(svg, anterior);
      }
    } catch {
      setMapFailed(true);
      return;
    }
    return () => {
      chart?.destroy();
      chartRef.current = null;
    };
  }, [anterior, descriptionId, libraryView, mapFailed, mapModule, model, state, titleId]);

  useEffect(() => {
    if (!mapModule || libraryView === null) return;
    const svg = mountRef.current?.querySelector("svg");
    if (!svg) return;
    const paths = Array.from(svg.querySelectorAll<SVGPathElement>(".body-chart-muscle"));
    mapModule.filterMuscles(libraryView).forEach((muscle, index) => {
      const path = paths[index];
      if (!path) return;
      const key = measurementForRegion(muscle.id);
      path.style.fill = key ? changes[key].color : "#e8edef";
      const scale = modelScaleForRegion(model, muscle.id);
      if (scale === 1) {
        path.removeAttribute("transform");
      } else {
        const center = libraryView === mapModule.ViewSide.FRONT ? 17.5 : 54.5;
        path.setAttribute(
          "transform",
          `translate(${center} 0) scale(${scale} 1) translate(${-center} 0)`,
        );
      }
    });
  }, [changes, libraryView, mapModule, model]);

  return (
    <figure className="min-w-0" data-testid={`body-heatmap-${view}`}>
      <div className="relative mx-auto w-full max-w-[142px] overflow-hidden rounded-[1.35rem] border border-border/75 bg-card/75 px-1 pb-1 pt-2 shadow-[0_8px_20px_-18px_rgba(34,48,42,.5)]">
        <div className="relative mx-auto aspect-[35/93] w-full max-w-[134px]">
          {mapFailed ? (
            <div
              data-testid={`status-body-heatmap-error-${view}`}
              role="status"
              className="flex h-full items-center justify-center px-2 text-center text-[11px] leading-relaxed text-muted-foreground"
            >
              Anatomy map unavailable. Measurement changes remain listed beside the map.
            </div>
          ) : (
            <div
              ref={mountRef}
              className="body-heatmap-library-map relative h-full w-full [--bm-padding:0] [--bm-max-height:100%] [--bm-max-width:100%] [--bm-svg-shadow:none] [--bm-region-stroke:#73817d] [--bm-region-stroke-width:0.12] [--bm-background-opacity:0]"
              data-testid={`body-heatmap-anatomy-${view}`}
            >
              {!mapModule && (
                <div
                  role="status"
                  className="flex h-full animate-pulse items-center justify-center text-[11px] font-medium text-muted-foreground"
                >
                  Loading anatomy
                </div>
              )}
            </div>
          )}
        </div>
        <div className="mt-1 flex items-center justify-center gap-1.5" aria-hidden="true">
          {anterior ? (
            <svg viewBox="0 0 28 16" className="h-3.5 w-6 text-muted-foreground" fill="none">
              <path d="M9 2 4 5 2 10m17-8 5 3 2 5M9 3l1 4h8l1-4m-9 4-1 7m10-7 1 7M12 7v6m4-6v6" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 28 16" className="h-3.5 w-6 text-muted-foreground" fill="none">
              <path d="M9 2 4 5 2 10m17-8 5 3 2 5M9 3l1 4h8l1-4m-9 4 1 7m8-7-1 7M14 6v7m-3-5 3 2 3-2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          <span className="text-[10px] font-bold uppercase tracking-[.16em] text-muted-foreground">
            {anterior ? "Front view" : "Back view"}
          </span>
        </div>
      </div>
      <figcaption id={titleId} className="mt-2 text-center text-xs font-bold uppercase tracking-[.16em] text-muted-foreground">
        {anterior ? "Anterior · front" : "Posterior · back"}
      </figcaption>
      <p id={descriptionId} className="sr-only">
        {anterior ? "Front" : "Back"} anatomical view. Colored muscle-associated regions represent relative circumference changes from the selected baseline. Waist, hips, and body fat are not mapped as muscle growth. The anatomy illustration uses the {model} model proportions.
      </p>
    </figure>
  );
}

export default function BodyHeatmapFigure({
  biologicalSex,
  changes,
}: {
  biologicalSex?: string | null;
  changes: BodyHeatmapChanges;
}) {
  const model = selectHeatmapModel(biologicalSex);
  return (
    <div className="w-full" role="group" aria-label={`${model} body circumference comparison map`}>
      <div className="grid grid-cols-2 items-start gap-1 sm:gap-4">
        <BodyView model={model} view="anterior" changes={changes} />
        <BodyView model={model} view="posterior" changes={changes} />
      </div>
      <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
        {model === "male" ? "Male" : "Female"} anatomical model. Circumference changes are proxies and do not directly measure muscle mass.
      </p>
      <ul className="sr-only" aria-label="Mapped circumference changes">
        {(Object.keys(measurementLabels) as MeasurementKey[]).map((key) => (
          <li key={key}>{measurementLabels[key]}: {changes[key].label}</li>
        ))}
      </ul>
    </div>
  );
}

export function makeBodyHeatmapChanges(
  earlier: object | undefined,
  latest: object | undefined,
): BodyHeatmapChanges {
  const keys: MeasurementKey[] = [
    "chest",
    "shoulders",
    "leftBiceps",
    "rightBiceps",
    "leftTriceps",
    "rightTriceps",
    "leftForearm",
    "rightForearm",
    "leftThigh",
    "rightThigh",
    "leftCalf",
    "rightCalf",
  ];
  return Object.fromEntries(keys.map((key) => [
    key,
    getBodyHeatmapChange(
      earlier ? Reflect.get(earlier, key) : undefined,
      latest ? Reflect.get(latest, key) : undefined,
    ),
  ])) as BodyHeatmapChanges;
}
