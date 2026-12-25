export function elapsedSeconds(startedAt: string, now: number, finishedAt?: string | null): number {
  const end = finishedAt ? Date.parse(finishedAt) : now;
  return Math.floor((end - Date.parse(startedAt)) / 1000);
}

export function remainingSeconds(durationSeconds: number, elapsed: number, addedSeconds = 0): number {
  return durationSeconds + addedSeconds - elapsed;
}

export function hasReachedDuration(elapsed: number, durationSeconds: number): boolean {
  return elapsed >= durationSeconds;
}

export function formatSignedClock(seconds: number): string {
  const sign = seconds < 0 ? "-" : "";
  const absolute = Math.abs(seconds);
  const minutes = Math.floor(absolute / 60);
  return `${sign}${minutes}:${String(absolute % 60).padStart(2, "0")}`;
}
