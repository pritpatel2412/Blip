/**
 * Returns YYYY-MM-DD in the host OS local timezone (safe for users west/east of UTC).
 */
export function getLocalDateString(dateOrMs: Date | number = Date.now()): string {
  const d = dateOrMs instanceof Date ? dateOrMs : new Date(dateOrMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPreviousLocalDateString(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  d.setDate(d.getDate() - 1);
  return getLocalDateString(d);
}

export function getNextLocalDateString(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  d.setDate(d.getDate() + 1);
  return getLocalDateString(d);
}
