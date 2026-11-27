// Best scores live only on this device. Storage can be unavailable (private mode), so every call is guarded.

const PREFIX = 'comboio-da-colheita:';

function read(key: string): number {
  try {
    const v = Number(localStorage.getItem(PREFIX + key));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

function write(key: string, value: number): void {
  try {
    localStorage.setItem(PREFIX + key, String(value));
  } catch {
    // ignore: the game still works without persistence
  }
}

export function bestKey(daily: number | null): string {
  return daily === null ? 'best' : `daily-${daily}`;
}

export function getBest(daily: number | null): number {
  return read(bestKey(daily));
}

/** Saves the score if it beats the record; returns true when it is a new record. */
export function submitScore(daily: number | null, score: number): boolean {
  const best = getBest(daily);
  if (score <= best) return false;
  write(bestKey(daily), score);
  return true;
}

export function getMuted(): boolean {
  return read('muted') === 1;
}

export function setMuted(muted: boolean): void {
  write('muted', muted ? 1 : 0);
}
