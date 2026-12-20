// Wall-clock helpers kept outside component bodies (render purity lint).

export function nowMs(): number {
  return Date.now();
}

export function isPast(iso: string): boolean {
  return new Date(iso).getTime() < Date.now();
}

export function hoursFromNowIso(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString();
}
