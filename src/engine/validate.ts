import { DL, fmtDM, fmtHours, hm, parseISO } from './dates';
import { legalWeeklyLimit, twoRestDaysInForce } from './law';
import { shiftSpan, shiftWork } from './shifts';
import type { Issue, Schedule } from './types';

/** Confere a escala contra as regras configuradas (CLT e cobertura mínima). */
export function validate(sc: Schedule): Issue[] {
  const { cfg, people } = sc.plan;
  const { days, shifts } = sc;
  const issues: Issue[] = [];

  people.forEach((p, i) => {
    // dias seguidos de trabalho (descanso semanal até o 7º dia)
    if (cfg.maxConsecutive > 0) {
      let run = 0;
      for (let d = 0; d <= days.length; d++) {
        const working = d < days.length && days[d].cells[i].s === 'T';
        if (working) run++;
        else {
          if (run > cfg.maxConsecutive) {
            const end = days[d - 1];
            issues.push({ type: 'consecutive', severity: 'erro', personId: p.id, date: end.iso, msg: `${p.name} trabalha ${run} dias seguidos até ${fmtDM(end.date)} (máximo ${cfg.maxConsecutive}).` });
          }
          run = 0;
        }
      }
    }

    // descanso entre jornadas
    if (cfg.minRestHours > 0) {
      for (let d = 0; d + 1 < days.length; d++) {
        const a = days[d].cells[i];
        const b = days[d + 1].cells[i];
        if (a.s !== 'T' || b.s !== 'T') continue;
        const sa = shifts[a.shift];
        const sb = shifts[b.shift];
        const endA = hm(sa.start) + shiftSpan(sa);
        const startB = 1440 + hm(sb.start);
        const rest = startB - endA;
        if (rest < cfg.minRestHours * 60) {
          issues.push({ type: 'rest', severity: 'erro', personId: p.id, date: days[d + 1].iso, msg: `${p.name} descansa só ${fmtHours(Math.max(0, rest))} entre ${sa.name} (${fmtDM(days[d].date)}) e ${sb.name} (${fmtDM(days[d + 1].date)}).` });
        }
      }
    }

    // domingo de folga a cada N semanas
    const N = cfg.sundayEveryWeeks;
    if (N > 0) {
      let run = 0;
      for (const day of days) {
        if (day.wd !== 6) continue;
        if (day.cells[i].s === 'T') {
          run++;
          if (run === N + 1) {
            issues.push({ type: 'sunday', severity: 'aviso', personId: p.id, date: day.iso, msg: `${p.name} chega a ${N + 1} domingos seguidos trabalhados em ${fmtDM(day.date)} (regra: 1 domingo livre a cada ${N} semanas).` });
          }
        } else run = 0;
      }
    }

    // semanas completas: horas, folgas e jornada diária (12x36 tem regime próprio)
    const byWeek = new Map<number, { min: number; n: number; off: number; first: string; last: string }>();
    for (const day of days) {
      const e = byWeek.get(day.w) ?? { min: 0, n: 0, off: 0, first: day.iso, last: day.iso };
      e.n++;
      e.last = day.iso;
      const c = day.cells[i];
      if (c.s === 'T') e.min += shiftWork(shifts[c.shift]);
      else e.off++;
      byWeek.set(day.w, e);
    }
    if (cfg.model !== '12x36') {
      for (const e of byWeek.values()) {
        if (e.n !== 7) continue;
        const limit = cfg.weeklyHoursLimit < 0 ? legalWeeklyLimit(e.last) : cfg.weeklyHoursLimit;
        if (limit > 0 && e.min > limit * 60) {
          issues.push({ type: 'hours', severity: 'aviso', personId: p.id, date: e.first, msg: `${p.name} soma ${fmtHours(e.min)} na semana de ${fmtDM(parseISO(e.first))} (limite ${limit}h).` });
        }
        if (cfg.minOffPerWeek > 0 && e.off < cfg.minOffPerWeek && twoRestDaysInForce(e.last)) {
          issues.push({ type: 'weekoff', severity: 'erro', personId: p.id, date: e.first, msg: `${p.name} tem só ${e.off} ${e.off === 1 ? 'folga' : 'folgas'} na semana de ${fmtDM(parseISO(e.first))} (mínimo ${cfg.minOffPerWeek}).` });
        }
      }
    }
  });

  // jornada diária acima do limite (por turno, uma vez só)
  if (cfg.maxDailyHours > 0 && cfg.model !== '12x36') {
    shifts.forEach((s) => {
      const w = shiftWork(s);
      if (w > cfg.maxDailyHours * 60 && days.some((d) => d.cells.some((c) => c.s === 'T' && shifts[c.shift] === s))) {
        issues.push({ type: 'daily', severity: 'aviso', date: days[0].iso, msg: `${shifts.length > 1 ? `O turno ${s.name}` : 'O expediente'} tem ${fmtHours(w)} de trabalho por dia, acima de ${cfg.maxDailyHours}h. Só vale com acordo ou convenção coletiva.` });
      }
    });
  }

  // funções sem ninguém
  if (cfg.roles.length) {
    for (const day of days) {
      shifts.forEach((s, k) => {
        if (!day.cov[k]) return;
        cfg.roles.forEach((r, j) => {
          if (r.min > 0 && day.roleCov[k][j] < r.min) {
            issues.push({ type: 'role', severity: 'aviso', date: day.iso, msg: `${DL[day.wd]} ${fmtDM(day.date)}: ${r.name} com ${day.roleCov[k][j]} de ${r.min}${shifts.length > 1 ? ` no turno ${s.name}` : ''}.` });
          }
        });
      });
    }
  }

  // cobertura mínima por turno
  for (const day of days) {
    shifts.forEach((s, k) => {
      if (day.need[k] > 0 && day.cov[k] < day.need[k]) {
        const label = shifts.length > 1 ? ` no turno ${s.name}` : '';
        issues.push({ type: 'coverage', severity: 'aviso', date: day.iso, msg: `${DL[day.wd]} ${fmtDM(day.date)}: ${day.cov[k]} de ${day.need[k]} pessoas${label}.` });
      }
    });
  }
  return issues;
}

export interface PersonStats {
  work: number;
  minutes: number;
  off: number;
  absent: number;
  weekends: number;
  sundays: number;
  holidaysWorked: number;
  nights: number;
  nextOff?: string;
}

export function personStats(sc: Schedule, i: number, fromIso?: string): PersonStats {
  const st: PersonStats = { work: 0, minutes: 0, off: 0, absent: 0, weekends: 0, sundays: 0, holidaysWorked: 0, nights: 0 };
  sc.days.forEach((day, d) => {
    const c = day.cells[i];
    if (c.s === 'T') {
      st.work++;
      const s = sc.shifts[c.shift];
      st.minutes += shiftWork(s);
      if (day.hol) st.holidaysWorked++;
      const startH = hm(s.start) / 60;
      if (startH >= 18 || startH < 4) st.nights++;
    } else if (c.s === 'A') st.absent++;
    else {
      st.off++;
      if (!st.nextOff && fromIso && day.iso >= fromIso) st.nextOff = day.iso;
    }
    if (day.wd === 6 && c.s !== 'T') {
      st.sundays++;
      if (d > 0 && sc.days[d - 1].cells[i].s !== 'T') st.weekends++;
    }
  });
  return st;
}

export interface Score {
  deficit: number;
  violations: number;
  minCoverage: number;
  spread: number;
  value: number;
}

/** Nota da escala usada pelo otimizador: quanto maior, melhor. */
export function score(sc: Schedule): Score {
  const issues = validate(sc);
  let deficit = 0;
  let minCoverage = Infinity;
  let sum = 0;
  let sq = 0;
  let n = 0;
  for (const day of sc.days) {
    sc.shifts.forEach((_, k) => {
      const c = day.cov[k];
      const need = day.need[k];
      deficit += Math.max(0, need - c);
      day.roleCov[k]?.forEach((v, j) => (deficit += c ? Math.max(0, sc.plan.cfg.roles[j].min - v) * 0.5 : 0));
      const r = need > 0 ? c / need : c;
      minCoverage = Math.min(minCoverage, c);
      sum += r;
      sq += r * r;
      n++;
    });
  }
  const mean = n ? sum / n : 0;
  const spread = n ? Math.sqrt(Math.max(0, sq / n - mean * mean)) : 0;
  const violations = issues.filter((x) => x.type !== 'coverage' && x.type !== 'role' && x.type !== 'daily').length;
  const sundays = sc.plan.people.map((_, i) => personStats(sc, i).sundays);
  const sm = sundays.reduce((a, b) => a + b, 0) / Math.max(1, sundays.length);
  const sundaySpread = Math.sqrt(sundays.reduce((a, b) => a + (b - sm) ** 2, 0) / Math.max(1, sundays.length));
  return {
    deficit,
    violations,
    minCoverage: minCoverage === Infinity ? 0 : minCoverage,
    spread,
    value: -deficit * 1000 - violations * 150 - spread * 40 - sundaySpread * 15,
  };
}
