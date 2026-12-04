import { legalWeeklyLimit } from './law';
import { staffing } from './staffing';
import type { Schedule } from './types';

export interface CostReport {
  hourly: number;
  monthlyHours: number;
  gapDays: number;
  gapList: { iso: string; missing: number }[];
  freelaTotal: number;
  hireCount: number;
  hireMonthly: number;
  hireTotal: number;
  months: number;
  holidayDays: number;
  holidayExtra: number;
  sundayDays: number;
  payroll: number;
}

/**
 * Conta de custos (estimativa): valor da hora pelo divisor mensal da jornada,
 * quanto custa cobrir os buracos com diaristas e quanto custaria contratar.
 */
export function costReport(sc: Schedule, todayIso: string): CostReport {
  const cfg = sc.plan.cfg;
  const { salary, freela, charges } = cfg.costs;
  const weekly = cfg.weeklyHoursLimit < 0 ? legalWeeklyLimit(todayIso) : cfg.weeklyHoursLimit || 44;
  const monthlyHours = weekly * 5; // 44h -> 220, 42h -> 210, 40h -> 200
  const hourly = monthlyHours ? salary / monthlyHours : 0;
  const gapList: { iso: string; missing: number }[] = [];
  let gapDays = 0;
  let holidayDays = 0;
  let sundayDays = 0;
  for (const d of sc.days) {
    const miss = d.need.reduce((a, n, k) => a + Math.max(0, n - d.cov[k]), 0);
    if (miss) gapList.push({ iso: d.iso, missing: miss });
    gapDays += miss;
    const working = d.cells.filter((c) => c.s === 'T').length;
    if (d.hol) holidayDays += working;
    else if (d.wd === 6) sundayDays += working;
  }
  const months = sc.days.length / 30;
  const st = staffing(sc.plan, sc.baseShift, false, sc);
  const hireCount = Math.max(0, st.needed - st.have);
  const hireMonthly = salary * (1 + charges / 100);
  return {
    hourly,
    monthlyHours,
    gapDays,
    gapList,
    freelaTotal: gapDays * freela,
    hireCount,
    hireMonthly,
    hireTotal: hireCount * hireMonthly * months,
    months,
    holidayDays,
    // feriado trabalhado sem folga compensatória é pago em dobro (Lei 605/49, art. 9º)
    holidayExtra: holidayDays * (salary / 30),
    sundayDays,
    payroll: sc.plan.people.length * hireMonthly,
  };
}
