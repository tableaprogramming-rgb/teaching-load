import type { AvailabilityBlock, Day, Period, Settings } from './types';
import { formatTime } from './time';

export function sortedPeriods(settings: Settings): Period[] {
  return [...(settings.periods ?? [])].filter((p) => p.end > p.start).sort((a, b) => a.start - b.start);
}

/** Earliest start and latest end of the school day. */
export function schoolWindow(settings: Settings): { start: number; end: number } {
  const ps = sortedPeriods(settings);
  if (!ps.length) return { start: settings.dayStart, end: settings.dayEnd };
  return { start: ps[0].start, end: Math.max(...ps.map((p) => p.end)) };
}

export interface PeriodSpan {
  /** e.g. "Period 1" or "Period 1–2" */
  label: string;
  /** short form for CSV and text, e.g. "P1" or "P1-P2" */
  code: string;
  start: number;
  end: number;
}

const short = (ps: Period[], p: Period) => `P${ps.indexOf(p) + 1}`;

/** Every single period, and every run of back-to-back periods. */
export function periodSpans(settings: Settings): PeriodSpan[] {
  const ps = sortedPeriods(settings);
  const out: PeriodSpan[] = [];
  for (let i = 0; i < ps.length; i++) {
    out.push({ label: ps[i].name, code: short(ps, ps[i]), start: ps[i].start, end: ps[i].end });
    for (let j = i + 1; j < ps.length && ps[j].start === ps[j - 1].end; j++)
      out.push({
        label: `${ps[i].name} – ${ps[j].name}`,
        code: `${short(ps, ps[i])}-${short(ps, ps[j])}`,
        start: ps[i].start,
        end: ps[j].end,
      });
  }
  return out;
}

export function spanFor(settings: Settings, start: number | null, end: number | null): PeriodSpan | null {
  if (start == null || end == null) return null;
  return periodSpans(settings).find((s) => s.start === start && s.end === end) ?? null;
}

/** Find a period by "P2", "Period 2", its name, or a range "P1-P3" / "Period 1 - Period 3". */
export function parsePeriodRef(raw: string, settings: Settings): { start: number; end: number } | null {
  const ps = sortedPeriods(settings);
  const one = (tok: string): Period | null => {
    const t = tok.trim().toLowerCase();
    if (!t) return null;
    const byName = ps.find((p) => p.name.trim().toLowerCase() === t);
    if (byName) return byName;
    const m = t.match(/^(?:p|per|period)\s*\.?\s*(\d+)$/);
    if (m) return ps[Number(m[1]) - 1] ?? null;
    return null;
  };
  const whole = one(raw);
  if (whole) return { start: whole.start, end: whole.end };
  const parts = raw.split(/\s*(?:-|–|to)\s*/i);
  if (parts.length === 2) {
    const a = one(parts[0]);
    const b = one(parts[1]);
    if (a && b && b.end > a.start) return { start: a.start, end: b.end };
  }
  return null;
}

export function periodLabel(p: Period): string {
  return `${p.name} (${formatTime(p.start)} – ${formatTime(p.end)})`;
}

/** Which periods of a day fall fully inside the blocks. */
export function periodsCovered(blocks: AvailabilityBlock[], day: Day, settings: Settings): Set<string> {
  const mine = blocks.filter((b) => b.day === day);
  return new Set(sortedPeriods(settings).filter((p) => mine.some((b) => b.start <= p.start && p.end <= b.end)).map((p) => p.id));
}

/** Turn a day × period selection into merged time blocks. */
export function blocksFromGrid(selected: Map<Day, Set<string>>, settings: Settings): AvailabilityBlock[] {
  const ps = sortedPeriods(settings);
  const out: AvailabilityBlock[] = [];
  for (const [day, ids] of selected) {
    let cur: AvailabilityBlock | null = null;
    for (const p of ps) {
      if (!ids.has(p.id)) continue;
      if (cur && cur.end === p.start) cur.end = p.end;
      else {
        cur = { day, start: p.start, end: p.end };
        out.push(cur);
      }
    }
  }
  return out;
}
