import { addDays, parseISO, toISO } from './dates';
import { generate } from './generate';
import { dayWeight, pointsBoard } from './points';
import type { Day, OverrideValue, Plan, Schedule } from './types';
import { validate } from './validate';

export interface Swap {
  a: string; // id da pessoa A
  b: string; // id da pessoa B
  /** Dia em que A trabalhava e passa a folgar (B cobre). */
  d1: string;
  /** Dia em que A folgava e passa a trabalhar (B folga). */
  d2: string;
}

const idx = (sc: Schedule, id: string) => sc.plan.people.findIndex((p) => p.id === id);
const dayOf = (sc: Schedule, iso: string) => sc.days.find((d) => d.iso === iso);

/** A troca é possível se, nos dois dias, A e B estão em situações opostas (um trabalha, o outro folga). */
export function canSwap(sc: Schedule, s: Swap): boolean {
  const ia = idx(sc, s.a);
  const ib = idx(sc, s.b);
  const x = dayOf(sc, s.d1);
  const y = dayOf(sc, s.d2);
  if (ia < 0 || ib < 0 || ia === ib || !x || !y || s.d1 === s.d2) return false;
  return x.cells[ia].s === 'T' && x.cells[ib].s === 'F' && y.cells[ia].s === 'F' && y.cells[ib].s === 'T';
}

/** Aplica a troca como ajustes manuais: cada um mantém o mesmo número de dias de trabalho. */
export function applySwap(plan: Plan, sc: Schedule, s: Swap): Plan {
  const ia = idx(sc, s.a);
  const ib = idx(sc, s.b);
  const x = dayOf(sc, s.d1)!;
  const y = dayOf(sc, s.d2)!;
  const shiftA = sc.shifts[x.cells[ia].shift].id;
  const shiftB = sc.shifts[y.cells[ib].shift].id;
  const ov: Record<string, OverrideValue> = { ...plan.cfg.overrides };
  ov[`${s.a}|${s.d1}`] = 'F';
  ov[`${s.b}|${s.d1}`] = `T:${shiftA}`;
  ov[`${s.a}|${s.d2}`] = `T:${shiftB}`;
  ov[`${s.b}|${s.d2}`] = 'F';
  return { ...plan, cfg: { ...plan.cfg, overrides: ov } };
}

/**
 * Lista com quem e em que dia dá para trocar, partindo de um dia de A.
 * Se A trabalha nesse dia, procura quem está de folga; se A folga, procura quem trabalha.
 */
export function swapOptions(sc: Schedule, aId: string, iso: string, rangeDays = 21): { b: string; other: string[] }[] {
  const ia = idx(sc, aId);
  const day = dayOf(sc, iso);
  if (ia < 0 || !day) return [];
  const aWorks = day.cells[ia].s === 'T';
  if (!aWorks && day.cells[ia].s !== 'F') return [];
  const start = parseISO(iso);
  const window: Day[] = [];
  for (let k = -rangeDays; k <= rangeDays; k++) {
    const d = dayOf(sc, toISO(addDays(start, k)));
    if (d && d.iso !== iso) window.push(d);
  }
  return sc.plan.people
    .map((p, ib) => {
      if (ib === ia) return null;
      const bStatus = day.cells[ib].s;
      if (aWorks ? bStatus !== 'F' : bStatus !== 'T') return null;
      const other = window
        .filter((d) => (aWorks ? d.cells[ia].s === 'F' && d.cells[ib].s === 'T' : d.cells[ia].s === 'T' && d.cells[ib].s === 'F'))
        .map((d) => d.iso);
      return other.length ? { b: p.id, other } : null;
    })
    .filter((x): x is { b: string; other: string[] } => !!x);
}

/** Converte a escolha feita a partir de um dia qualquer de A numa troca no formato padrão. */
export function normalizeSwap(sc: Schedule, aId: string, iso: string, bId: string, otherIso: string): Swap {
  const ia = idx(sc, aId);
  const aWorks = dayOf(sc, iso)!.cells[ia].s === 'T';
  return aWorks ? { a: aId, b: bId, d1: iso, d2: otherIso } : { a: aId, b: bId, d1: otherIso, d2: iso };
}

const errorsOf = (plan: Plan) => validate(generate(plan)).filter((x) => x.type !== 'coverage').length;

/**
 * Sugere uma troca que aproxima os pontos de quem está mais carregado e de quem está mais leve,
 * sem criar alerta novo de descanso, domingo ou horas. Devolve null se não achar.
 */
export function suggestBalance(plan: Plan, sc: Schedule): { swap: Swap; gain: number } | null {
  const pts = pointsBoard(sc).map((p) => p.total);
  if (pts.length < 2) return null;
  const order = pts.map((v, i) => [v, i] as const).sort((x, y) => y[0] - x[0]);
  const baseErrors = errorsOf(plan);
  for (let hi = 0; hi < Math.min(3, order.length); hi++) {
    for (let lo = order.length - 1; lo > hi && lo >= order.length - 3; lo--) {
      const [vh, ih] = order[hi];
      const [vl, il] = order[lo];
      const gap = vh - vl;
      if (gap < 2) continue;
      let best: { swap: Swap; gain: number } | null = null;
      for (const x of sc.days) {
        if (x.cells[ih].s !== 'T' || x.cells[il].s !== 'F') continue;
        const wx = dayWeight(sc, x, x.cells[ih].shift);
        for (let k = -6; k <= 6; k++) {
          const y = sc.days[x.i + k];
          if (!y || k === 0 || y.cells[ih].s !== 'F' || y.cells[il].s !== 'T') continue;
          const wy = dayWeight(sc, y, y.cells[il].shift);
          const delta = wx - wy; // quanto sai de quem está carregado
          if (delta <= 0 || delta >= gap) continue;
          const gain = Math.min(delta, gap - delta);
          if (best && gain <= best.gain) continue;
          const swap = { a: sc.plan.people[ih].id, b: sc.plan.people[il].id, d1: x.iso, d2: y.iso };
          if (errorsOf(applySwap(plan, sc, swap)) > baseErrors) continue;
          best = { swap, gain };
        }
      }
      if (best) return best;
    }
  }
  return null;
}

export interface Move {
  a: string;
  /** Dia em que A folgava e passa a trabalhar. */
  from: string;
  /** Dia em que A trabalhava e passa a folgar. */
  to: string;
}

/** Dias da mesma semana para onde A pode mudar a folga (ou de onde pode trazê-la). */
export function moveOptions(sc: Schedule, aId: string, iso: string): string[] {
  const ia = idx(sc, aId);
  const day = dayOf(sc, iso);
  if (ia < 0 || !day) return [];
  const st = day.cells[ia].s;
  if (st !== 'T' && st !== 'F') return [];
  return sc.days.filter((d) => d.w === day.w && d.iso !== iso && d.cells[ia].s === (st === 'F' ? 'T' : 'F')).map((d) => d.iso);
}

export function normalizeMove(sc: Schedule, aId: string, iso: string, other: string): Move {
  const ia = idx(sc, aId);
  return dayOf(sc, iso)!.cells[ia].s === 'F' ? { a: aId, from: iso, to: other } : { a: aId, from: other, to: iso };
}

/**
 * Confere a mudança: se o novo dia de folga fica abaixo do mínimo, procura alguém que folga nesse dia
 * e trabalha no dia antigo para trocar também, fechando o buraco.
 */
export function checkMove(sc: Schedule, m: Move): { hole: boolean; fixWith?: string } {
  const ia = idx(sc, m.a);
  const to = dayOf(sc, m.to)!;
  const from = dayOf(sc, m.from)!;
  const k = to.cells[ia].shift;
  if (k < 0) return { hole: false };
  const hole = to.need[k] > 0 && to.cov[k] - 1 < to.need[k];
  if (!hole) return { hole: false };
  const fix = sc.plan.people.find((_, i) => i !== ia && to.cells[i].s === 'F' && from.cells[i].s === 'T' && from.cells[i].shift === k);
  return { hole: true, fixWith: fix?.id };
}

export function applyMove(plan: Plan, sc: Schedule, m: Move, fixWith?: string): Plan {
  const ia = idx(sc, m.a);
  const to = dayOf(sc, m.to)!;
  const shiftA = sc.shifts[to.cells[ia].shift]?.id ?? sc.shifts[sc.baseShift[ia]].id;
  const ov: Record<string, OverrideValue> = { ...plan.cfg.overrides };
  ov[`${m.a}|${m.from}`] = `T:${shiftA}`;
  ov[`${m.a}|${m.to}`] = 'F';
  if (fixWith) {
    ov[`${fixWith}|${m.to}`] = `T:${shiftA}`;
    ov[`${fixWith}|${m.from}`] = 'F';
  }
  return { ...plan, cfg: { ...plan.cfg, overrides: ov } };
}
