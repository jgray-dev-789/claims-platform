// Display helpers. No DOM access, so they're unit-tested from test/unit.

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Integer cents → "$1,234.56". Null (not yet adjudicated) → "—". */
export function money(cents: number | null | undefined): string {
  return cents == null ? '—' : usd.format(cents / 100);
}

/** Dollar amount typed by a user → integer cents, or null if it isn't a valid amount. */
export function parseDollars(input: string): number | null {
  const s = input.trim().replace(/^\$/, '').replaceAll(',', '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [whole = '0', frac = ''] = s.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

/** Basis points → "20%". */
export function percent(bps: number): string {
  return `${bps / 100}%`;
}

/** A calendar date stored as UTC midnight → "Jun 1, 2026" (never shifted by the local time zone). */
export function date(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/** A moment in time, in the viewer's time zone. */
export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

/** "IN_REVIEW" / "COVERAGE_INACTIVE" → "In review" / "Coverage inactive". */
export function label(code: string): string {
  const s = code.toLowerCase().replaceAll('_', ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Comma- or space-separated ICD-10 codes → ["J06.9", "R05.9"]. */
export function parseCodes(input: string): string[] {
  return input
    .split(/[\s,]+/)
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean);
}
