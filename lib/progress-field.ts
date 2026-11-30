/** Read ClickUp's imported progress payload without rewriting the stored value. */
function finiteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const n = Number(value);return Number.isFinite(n) ? n : null;
}
function decode(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {return JSON.parse(value);} catch {return value;}
}
export function progressPercent(value: unknown, config?: unknown): number | null {
  const raw = decode(value);
  let n: number | null;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const record = raw as Record<string, unknown>;
    n = finiteNumber(record.percent_complete);
    if (n === null) {
      const current = finiteNumber(record.current);
      const settings = decode(config) as {start?:unknown;end?:unknown}|null;
      const start = finiteNumber(settings?.start) ?? 0, end = finiteNumber(settings?.end) ?? 100;
      n = current !== null && end > start ? (current - start) * 100 / (end - start) : null;
    }
  } else n = finiteNumber(raw);
  return n !== null && n >= 0 && n <= 100 ? Math.round(n * 100) / 100 : null;
}
