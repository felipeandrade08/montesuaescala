import { generate } from './generate';
import { phaseCount } from './models';
import { periodRange } from './period';
import { effectiveShifts } from './shifts';
import type { Person, Plan } from './types';
import { score, type Score } from './validate';

export interface OptimizeResult {
  people: Person[];
  before: Score;
  after: Score;
  changed: number;
}

/**
 * Busca local: para cada pessoa, testa todas as fases (e turnos, se o turno dela for automático)
 * e fica com a combinação que mais melhora cobertura, regras e equilíbrio. Repete até estabilizar.
 */
export function optimize(plan: Plan, maxPasses = 4): OptimizeResult {
  const horizon = Math.min(Math.ceil(periodRange(plan.cfg).days / 7), 14);
  const shifts = effectiveShifts(plan.cfg);
  const P = phaseCount(plan.cfg);
  const freeShift = plan.people.map((p) => shifts.length > 1 && !shifts.some((s) => s.id === p.shift));

  // fixa o estado atual (o que era automático vira explícito) antes de mexer
  const start = generate(plan, horizon);
  let people: Person[] = plan.people.map((p, i) => ({
    ...p,
    phase: start.phase[i],
    shift: shifts.length > 1 ? shifts[start.baseShift[i]].id : p.shift,
  }));
  const evalPeople = (ps: Person[]) => score(generate({ cfg: plan.cfg, people: ps }, horizon));
  const before = score(start);
  let best = evalPeople(people);

  for (let pass = 0; pass < maxPasses; pass++) {
    let improved = false;
    for (let i = 0; i < people.length; i++) {
      const shiftOpts = freeShift[i] ? shifts.map((s) => s.id) : [people[i].shift];
      for (const sh of shiftOpts) {
        for (let ph = 0; ph < P; ph++) {
          if (sh === people[i].shift && ph === people[i].phase) continue;
          const trial = people.slice();
          trial[i] = { ...people[i], phase: ph, shift: sh };
          const sc = evalPeople(trial);
          if (sc.value > best.value + 1e-9) {
            best = sc;
            people = trial;
            improved = true;
          }
        }
      }
    }
    if (!improved) break;
  }
  const changed = people.filter((p, i) => p.phase !== start.phase[i] || (freeShift[i] && p.shift !== shifts[start.baseShift[i]].id)).length;
  return { people, before, after: best, changed };
}
