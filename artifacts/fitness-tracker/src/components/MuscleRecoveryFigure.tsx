import { useEffect, useMemo, useRef, useState } from "react";
import type { BodyChart as BodyChartInstance, BodyState } from "@emmorts/body-muscles";
import type { MuscleRecovery, MuscleRecoveryState } from "@workspace/api-client-react";
import { LoaderCircle } from "lucide-react";
import { isManualFatigueOverlap, mergeFatigueStates, recoveryGroupForAnatomyRegion } from "./muscle-recovery-map";
import type { ManualFatigueState } from "./muscle-recovery-map";

type MapView = "anterior" | "posterior";
type RecoveryGroup = MuscleRecovery;

const intensityByState: Record<MuscleRecoveryState, number> = {
  no_history: 0,
  unknown: 1,
  rested: 3,
  partial: 6,
  recent: 9,
};

const stateByIntensity: Record<number, MuscleRecoveryState> = {
  0: "no_history",
  1: "unknown",
  3: "rested",
  6: "partial",
  9: "recent",
  10: "recent",
};

function getRegionDisplay(
  id: string,
  recoveries: RecoveryGroup[],
  manualFatigue: Record<string, ManualFatigueState>,
): { state: MuscleRecoveryState; overlap: boolean } {
  const manualState = manualFatigue[id];
  const group = recoveryGroupForAnatomyRegion(id);
  const workoutState = group ? recoveries.find((item) => item.group === group)?.state ?? "unknown" : "unknown";
  return {
    state: mergeFatigueStates(workoutState, manualState),
    overlap: isManualFatigueOverlap(workoutState, manualState),
  };
}

export default function MuscleRecoveryFigure({
  view,
  recoveries,
  manualFatigue,
  selectedMuscleId,
  stateColors,
  stateLabels,
  overlapColor,
  onSelectMuscle,
}: {
  view: MapView;
  recoveries: RecoveryGroup[];
  manualFatigue: Record<string, ManualFatigueState>;
  selectedMuscleId: string | null;
  stateColors: Record<MuscleRecoveryState, string>;
  stateLabels: Record<MuscleRecoveryState, string>;
  overlapColor: string;
  onSelectMuscle: (id: string, name: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<BodyChartInstance | null>(null);
  const latestBodyStateRef = useRef<BodyState>({});
  const [mapModule, setMapModule] = useState<typeof import("@emmorts/body-muscles") | null>(null);
  const [mapFailed, setMapFailed] = useState(false);

  const bodyState = useMemo(() => {
    if (!mapModule) return {};
    return Object.fromEntries(mapModule.MUSCLE_MAP.map((muscle) => {
      const display = getRegionDisplay(muscle.id, recoveries, manualFatigue);
      return [muscle.id, {
        intensity: display.overlap ? 10 : intensityByState[display.state],
        selected: muscle.id === selectedMuscleId,
      }];
    })) as BodyState;
  }, [mapModule, manualFatigue, recoveries, selectedMuscleId]);
  latestBodyStateRef.current = bodyState;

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
    if (!mapModule || !containerRef.current) return;
    try {
      const viewSide = view === "anterior" ? mapModule.ViewSide.FRONT : mapModule.ViewSide.BACK;
      const chart = new mapModule.BodyChart(containerRef.current, {
        view: viewSide,
        bodyState: latestBodyStateRef.current,
        interactive: true,
        onMuscleClick: onSelectMuscle,
        ariaLabel: `${view === "anterior" ? "Front" : "Back"} muscle recovery map. Select a muscle to set an off-app fatigue estimate.`,
        showViewLabel: false,
        enableTransitions: true,
        intensityColor: (intensity) => Math.round(intensity) === 10
          ? overlapColor
          : stateColors[stateByIntensity[Math.round(intensity)] ?? "unknown"],
        labels: {
          region: (muscle) => {
            const display = getRegionDisplay(muscle.id, recoveries, manualFatigue);
            return `${muscle.name}: ${display.overlap ? "Logged and manual fatigue overlap" : stateLabels[display.state]}`;
          },
          tooltip: (muscle) => {
            const display = getRegionDisplay(muscle.id, recoveries, manualFatigue);
            return `${muscle.name} · ${display.overlap ? "Logged and manual fatigue overlap" : stateLabels[display.state]}`;
          },
          viewLabel: (side) => side === mapModule.ViewSide.FRONT ? "Front" : "Back",
        },
      });
      chartRef.current = chart;
    } catch {
      setMapFailed(true);
      return;
    }
    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [mapModule, onSelectMuscle, overlapColor, recoveries, manualFatigue, stateColors, stateLabels, view]);

  useEffect(() => {
    if (!chartRef.current) return;
    try {
      chartRef.current.update({ bodyState });
    } catch {
      setMapFailed(true);
      chartRef.current.destroy();
      chartRef.current = null;
    }
  }, [bodyState]);

  return (
    <div
      className="mx-auto min-h-56 w-full max-w-[150px] [--bm-padding:0] [--bm-max-height:16rem] [--bm-max-width:9.5rem] [--bm-region-stroke:#101720] [--bm-region-stroke-width:0.18] [--bm-region-inactive-opacity:0.86] [--bm-svg-shadow:none] sm:min-h-64 sm:max-w-[175px] sm:[--bm-max-height:18rem] sm:[--bm-max-width:11rem]"
      data-testid={`muscle-map-${view}`}
    >
      {mapFailed ? (
        <div data-testid={`status-muscle-map-fallback-${view}`} role="status" className="flex min-h-56 items-center justify-center rounded-xl border border-dashed border-white/10 px-3 text-center text-xs leading-relaxed text-slate-400 sm:min-h-64">
          Muscle map unavailable. Recovery statuses remain listed beside the map.
        </div>
      ) : (
        <div ref={containerRef} className="min-h-56 w-full sm:min-h-64">
          {!mapModule && (
            <div role="status" className="flex min-h-56 items-center justify-center gap-2 text-xs text-slate-400 sm:min-h-64">
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading muscle map
            </div>
          )}
        </div>
      )}
    </div>
  );
}

