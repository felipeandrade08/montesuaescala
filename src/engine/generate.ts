import { addDays, diffDays, parseISO, toISO, weekday } from './dates';
import { periodRange } from './period';
import { holidayOn } from './holidays';
import { autoPhase, patternOff, phaseCount } from './models';
import { effectiveShifts, ROTATION_WEEKS } from './shifts';
import type { AbsenceKind, Cell, Day, Plan, Schedule, Shift } from './types';

/** Distribui as pessoas com turno "auto" para chegar perto da proporção dos mínimos de cada turno. */
export function resolveShifts(plan: Plan, shifts: Shift[]): number[] {
  const n = plan.people.length;
  const S = shifts.length;
  if (S === 1) return plan.people.map(() => 0);
  const weights = shifts.map((s) => Math.max(0, s.min));
  const wsum = weights.reduce((a, b) => a + b, 0);
  const target = weights.map((w) => (wsum ? (w / wsum) * n : n / S));
  const count = new Array(S).fill(0);
  const res = plan.people.map((p) => {
    const idx = shifts.findIndex((s) => s.id === p.shift);
    if (idx >= 0) count[idx]++;
    return idx;
  });
  return res.map((idx) => {
    if (idx >= 0) return idx;
    let best = 0;
    for (let s = 1; s < S; s++) if (target[s] - count[s] > target[best] - count[best]) best = s;
    count[best]++;
    return best;
  });
}

/** Fase de cada pessoa: a escolhida, ou espalhada automaticamente dentro do seu turno. */
export function resolvePhases(plan: Plan, base: number[]): number[] {
  const P = phaseCount(plan.cfg);
  const groups = new Map<number, number[]>();
  plan.people.forEach((p, i) => {
    if (p.phase >= 0) return;
    const g = groups.get(base[i]) ?? [];
    g.push(i);
    groups.set(base[i], g);
  });
  const res = plan.people.map((p) => (p.phase >= 0 ? p.phase % P : 0));
  for (const members of groups.values()) {
    members.forEach((i, j) => (res[i] = autoPhase(plan.cfg, j, members.length)));
  }
  return res;
}

function absenceIndex(plan: Plan): Map<string, AbsenceKind>[] {
  return plan.people.map((p) => {
    const m = new Map<string, AbsenceKind>();
    for (const a of p.absences) {
      if (!a.from || !a.to) continue;
      const a0 = parseISO(a.from);
      const n = diffDays(a0, parseISO(a.to));
      for (let k = 0; k <= n && k < 400; k++) m.set(toISO(addDays(a0, k)), a.kind);
    }
    return m;
  });
}

/** Gera a escala completa. `weeksOverride` limita o horizonte (usado pelo otimizador). */
export function generate(plan: Plan, weeksOverride?: number): Schedule {
  const { cfg, people } = plan;
  const shifts = effectiveShifts(cfg);
  const S = shifts.length;
  const baseShift = resolveShifts(plan, shifts);
  const phase = resolvePhases(plan, baseShift);
  const abs = absenceIndex(plan);
  const range = periodRange(cfg);
  const start = range.start;
  const wd0 = weekday(start);
  const nDays = weeksOverride ? Math.min(range.days, weeksOverride * 7) : range.days;
  const R = S > 1 ? ROTATION_WEEKS[cfg.shiftRotation] : 0;
  const shiftIdx = new Map(shifts.map((s, i) => [s.id, i]));

  const NR = cfg.roles.length;
  const roleIds = cfg.roles.map((r) => r.id);
  const skills = people.map((p) => {
    const known = (p.roles ?? []).filter((id) => roleIds.includes(id));
    return (p.roles ?? []).length === 0 ? roleIds.map((_, r) => r) : known.map((id) => roleIds.indexOf(id));
  });
  const roleCount = people.map(() => new Array(NR).fill(0));
  const peak = new Set(cfg.peakDays ?? []);

  // estado da rotação de turno de cada pessoa
  const cur = baseShift.slice();
  const lastEpoch = new Array(people.length).fill(0);
  const prevOff = new Array(people.length).fill(true);

  const days: Day[] = [];
  for (let d = 0; d < nDays; d++) {
    const date = addDays(start, d);
    const iso = toISO(date);
    const wd = weekday(date);
    const w = Math.floor((d + wd0) / 7);
    const hol = holidayOn(iso, cfg);
    const cov = new Array(S).fill(0);
    const cells: Cell[] = people.map((p, i) => {
      const a = abs[i].get(iso);
      let cell: Cell;
      const ov = cfg.overrides[`${p.id}|${iso}`];
      if (a) {
        cell = { s: 'A', shift: -1, ov: false, abs: a };
      } else if (ov) {
        if (ov === 'F') cell = { s: 'F', shift: -1, ov: true };
        else cell = { s: 'T', shift: shiftIdx.get(ov.slice(2)) ?? cur[i], ov: true };
      } else if (patternOff(cfg, phase[i], d, w, wd)) {
        cell = { s: 'F', shift: -1, ov: false };
      } else if (hol && cfg.holidayOff) {
        cell = { s: 'H', shift: -1, ov: false };
      } else {
        // troca de turno só depois de uma folga, para respeitar o descanso entre jornadas
        if (R) {
          const epoch = Math.floor(w / R);
          if (prevOff[i] && epoch !== lastEpoch[i]) {
            cur[i] = (baseShift[i] + epoch) % S;
            lastEpoch[i] = epoch;
          }
        }
        cell = { s: 'T', shift: cur[i], ov: false };
      }
      prevOff[i] = cell.s !== 'T';
      if (cell.s === 'T') cov[cell.shift]++;
      return cell;
    });
    const need = shifts.map((s) => (s.min > 0 ? s.min + (peak.has(wd) ? Math.max(0, cfg.peakExtra || 0) : 0) : 0));
    const roleCov = shifts.map(() => new Array(NR).fill(0));
    if (NR) assignRoles(cfg.roles.map((r) => r.min), shifts.length, cells, skills, roleCount, roleCov);
    days.push({ i: d, date, iso, wd, w, hol, cells, cov, need, roleCov, total: cov.reduce((x, y) => x + y, 0) });
  }
  return { plan, shifts, days, baseShift, phase };
}

/**
 * Distribui as funções do dia entre quem está trabalhando em cada turno.
 * Primeiro garante o mínimo de cada função (começando pela mais difícil de cobrir e por quem sabe menos coisas),
 * depois espalha o resto da equipe. O rodízio usa quantas vezes cada um já fez cada função.
 */
function assignRoles(mins: number[], S: number, cells: Cell[], skills: number[][], count: number[][], roleCov: number[][]) {
  const R = mins.length;
  for (let k = 0; k < S; k++) {
    const workers = cells.map((c, i) => (c.s === 'T' && c.shift === k ? i : -1)).filter((i) => i >= 0);
    if (!workers.length) continue;
    const free = new Set(workers);
    const qualified = (r: number) => workers.filter((i) => skills[i].includes(r)).length;
    const order = Array.from({ length: R }, (_, r) => r).sort((a, b) => qualified(a) - qualified(b));
    const give = (i: number, r: number) => {
      cells[i].role = r;
      count[i][r]++;
      roleCov[k][r]++;
      free.delete(i);
    };
    for (const r of order) {
      const cands = [...free].filter((i) => skills[i].includes(r)).sort((a, b) => skills[a].length - skills[b].length || count[a][r] - count[b][r]);
      cands.slice(0, mins[r]).forEach((i) => give(i, r));
    }
    for (const i of [...free]) {
      if (!skills[i].length) continue;
      const r = skills[i].slice().sort((a, b) => roleCov[k][a] / Math.max(1, mins[a]) - roleCov[k][b] / Math.max(1, mins[b]) || count[i][a] - count[i][b])[0];
      give(i, r);
    }
  }
}
