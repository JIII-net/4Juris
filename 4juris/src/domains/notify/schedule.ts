// Reminder scheduling math — the tested unit (eng review Section 3).
// Defaults: 7d / 3d / 1d before, plus morning-of at 6:00 AM Manila.
import { manilaMidnightUTC } from "@/lib/dates";

export const DEFAULT_OFFSETS_DAYS = [7, 3, 1] as const;
export const MORNING_OF_HOUR_MANILA = 6;

export function reminderTimes(dueAt: Date, now: Date = new Date()): Date[] {
  const out: Date[] = [];
  for (const days of DEFAULT_OFFSETS_DAYS) {
    const t = new Date(dueAt.getTime() - days * 86_400_000);
    if (t > now) out.push(t);
  }
  const morningOf = new Date(
    manilaMidnightUTC(dueAt).getTime() + MORNING_OF_HOUR_MANILA * 3600_000,
  );
  if (morningOf > now && morningOf < dueAt) out.push(morningOf);
  return out.sort((a, b) => a.getTime() - b.getTime());
}

export function reminderMessage(p: {
  kind: string; title: string; matter: string; whenText: string; location?: string | null;
}): string {
  const where = p.location ? ` at ${p.location}` : "";
  return `4JURIS reminder: ${p.kind} — ${p.title} (${p.matter}) on ${p.whenText}${where}.`;
}

// Client SMS (design spec, user-decided): plain English, generic + firm name
// only — never the case name; schedule details only, no legal substance.
export function clientSmsMessage(p: { firmName: string; whenText: string; location?: string | null }): string {
  const where = p.location ? ` at ${p.location}` : "";
  return `Reminder from ${p.firmName}: your hearing is on ${p.whenText}${where}.`;
}
