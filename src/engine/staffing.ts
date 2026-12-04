import { cycleShape } from './models';
import { effectiveShifts } from './shifts';
import type { Plan } from './types';

export interface StaffLine {
  shiftId: string;
  name: string;
  color: string;
  min: number;
  needed: number;
  have: number;
}

export interface Staffing {
  lines: StaffLine[];
  needed: number;
  have: number;
  ratio: number;
}

/**
 * Dimensionamento: quantas pessoas cada turno precisa para manter o mínimo todos os dias.
 * Cada pessoa trabalha work/(work+off) dos dias, então precisa de min × (work+off)/work pessoas.
 * Com reserva de férias, soma 1/11 (cada pessoa fica 1 mês fora a cada 12).
 */
export function staffing(plan: Plan, baseShift: number[], vacationReserve: boolean): Staffing {
  const shifts = effectiveShifts(plan.cfg);
  const { work, off } = cycleShape(plan.cfg);
  const ratio = (work + off) / work;
  const lines = shifts.map((s, k) => {
    const raw = s.min * ratio * (vacationReserve ? 12 / 11 : 1);
    return {
      shiftId: s.id,
      name: s.name,
      color: s.color,
      min: s.min,
      needed: Math.ceil(raw - 1e-9),
      have: baseShift.filter((b) => b === k).length,
    };
  });
  return { lines, needed: lines.reduce((a, l) => a + l.needed, 0), have: plan.people.length, ratio };
}
