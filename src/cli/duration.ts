const SECONDS_PER_UNIT = { s: 1, m: 60, h: 3600 } as const;
const DURATION = /^(\d+)([smh]?)$/;

// Seconds from a count of seconds, minutes or hours, like 30s, 10m or 2h; a bare number is
// seconds. Null when it is not in that form.
export function parseDuration(value: string): number | null {
  const match = DURATION.exec(value);
  if (match === null) return null;
  const unit = (match[2] || 's') as keyof typeof SECONDS_PER_UNIT;
  return Number(match[1]) * SECONDS_PER_UNIT[unit];
}

// The largest whole unit: 600 is "10m", 90 is "90s".
export function formatDuration(seconds: number): string {
  if (seconds % SECONDS_PER_UNIT.h === 0) return `${seconds / SECONDS_PER_UNIT.h}h`;
  if (seconds % SECONDS_PER_UNIT.m === 0) return `${seconds / SECONDS_PER_UNIT.m}m`;
  return `${seconds}s`;
}
