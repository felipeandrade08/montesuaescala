import { hm } from './dates';
import type { Day, Schedule } from './types';

export interface PersonPoints {
  total: number;
  weekdays: number;
  saturdays: number;
  sundays: number;
  holidays: number;
  nights: number;
}

/** Peso de um dia de trabalho: fim de semana e feriado valem mais, noite soma um extra. */
export function dayWeight(sc: Schedule, day: Day, shiftIdx: number): number {
  const w = sc.plan.cfg.points;
  let base = day.wd === 6 ? w.sunday : day.wd === 5 ? w.saturday : w.weekday;
  if (day.hol) base = Math.max(base, w.holiday);
  const s = sc.shifts[shiftIdx];
  const startH = s ? hm(s.start) / 60 : 12;
  const night = sc.shifts.length > 1 && (startH >= 18 || startH < 4);
  return base + (night ? w.night : 0);
}

/** Placar de justiça: quanto "pesa" a escala de cada pessoa. */
export function pointsBoard(sc: Schedule): PersonPoints[] {
  return sc.plan.people.map((_, i) => {
    const r: PersonPoints = { total: 0, weekdays: 0, saturdays: 0, sundays: 0, holidays: 0, nights: 0 };
    for (const d of sc.days) {
      const c = d.cells[i];
      if (c.s !== 'T') continue;
      r.total += dayWeight(sc, d, c.shift);
      if (d.hol) r.holidays++;
      else if (d.wd === 6) r.sundays++;
      else if (d.wd === 5) r.saturdays++;
      else r.weekdays++;
      const s = sc.shifts[c.shift];
      const h = hm(s.start) / 60;
      if (sc.shifts.length > 1 && (h >= 18 || h < 4)) r.nights++;
    }
    return r;
  });
}

/**
 * Pontos por dia trabalhado no período. Compara pessoas com quantidades de dias diferentes
 * (ex.: quem tirou férias) de forma justa.
 */
export function pointsRate(p: PersonPoints): number {
  const days = p.weekdays + p.saturdays + p.sundays + p.holidays;
  return days ? p.total / days : 0;
}
