import { FAIR } from './config.ts';

/** Calendar date (YYYY-MM-DD) in Chicago, where the fair happens. */
export function chicagoDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function daysUntilFair(now = new Date()): number {
  const today = Date.parse(chicagoDate(now) + 'T00:00:00Z');
  const fair = Date.parse(FAIR.dateISO + 'T00:00:00Z');
  return Math.round((fair - today) / 86_400_000);
}

export function countdownText(now = new Date()): { headline: string; sub: string; phase: 'before' | 'today' | 'after' } {
  const d = daysUntilFair(now);
  if (d > 1) return { phase: 'before', headline: `Fair day is Jan 22. ${d} days to go.`, sub: 'Star the startups you want to meet.' };
  if (d === 1) return { phase: 'before', headline: 'Fair day is tomorrow!', sub: 'Check My List and plan your route.' };
  if (d === 0) return { phase: 'today', headline: 'It’s fair day!', sub: `${FAIR.venue}, ${FAIR.building}. Open the map to find each booth.` };
  return { phase: 'after', headline: 'Thanks for coming to the fair!', sub: 'Use My List to follow up and book coffee chats.' };
}
