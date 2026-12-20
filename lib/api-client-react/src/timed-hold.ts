export type TimedHoldCue = "countdown-3" | "countdown-2" | "countdown-1" | "start-bell" | "stop-bell";

export function getTimedHoldCountdownCue(remainingSeconds: number): TimedHoldCue | null {
  if (remainingSeconds === 3) return "countdown-3";
  if (remainingSeconds === 2) return "countdown-2";
  if (remainingSeconds === 1) return "countdown-1";
  if (remainingSeconds === 0) return "start-bell";
  return null;
}

export function getTimedHoldStopCue(): TimedHoldCue {
  return "stop-bell";
}

export function getTimedHoldElapsedSeconds(startedAtMs: number, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
}

export function correctTimedHoldDuration(value: string): number {
  const duration = Number(value);
  return Number.isFinite(duration) ? Math.max(0, Math.floor(duration)) : 0;
}

export function formatTimedHoldDuration(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safeSeconds / 60)).padStart(2, "0")}:${String(safeSeconds % 60).padStart(2, "0")}`;
}
