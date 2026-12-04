import { describe, expect, it } from 'vitest';
import { generate } from './generate';
import { pointsBoard } from './points';
import { baseConfig, makePeople, normalizePlan, PRESETS } from './presets';
import { applySwap, canSwap, normalizeSwap, suggestBalance, swapOptions } from './swap';
import type { Config, Plan } from './types';
import { validate } from './validate';

const MONDAY = '2027-01-04';
const plan = (cfg: Partial<Config>, n = 4): Plan => ({ cfg: { ...baseConfig(), period: 'weeks', start: MONDAY, ...cfg }, people: makePeople(n) });

describe('placar de pontos', () => {
  it('fim de semana e feriado valem mais', () => {
    const p = plan({ model: '5x2', rotate: false, weeks: 1 }, 2);
    p.people[0].phase = 5; // folga sáb e dom: só dias úteis
    p.people[1].phase = 0; // folga seg e ter: trabalha sáb e dom
    const pts = pointsBoard(generate(p));
    expect(pts[0].total).toBe(5);
    expect(pts[1].total).toBe(3 + 2 + 3);
    expect(pts[1].saturdays).toBe(1);
    expect(pts[1].sundays).toBe(1);
  });
});

describe('troca de folga', () => {
  it('troca mantém os dias de trabalho de cada um e passa a valer na escala', () => {
    const p = plan({ model: '5x2', rotate: false, weeks: 1 }, 2);
    p.people[0].phase = 5;
    p.people[1].phase = 0;
    const sc = generate(p);
    const [a, b] = p.people.map((x) => x.id);
    // A trabalha segunda (B folga); A folga sábado (B trabalha)
    const opts = swapOptions(sc, a, '2027-01-04');
    expect(opts.map((o) => o.b)).toContain(b);
    const s = normalizeSwap(sc, a, '2027-01-04', b, '2027-01-09');
    expect(canSwap(sc, s)).toBe(true);
    const after = generate(applySwap(p, sc, s));
    const row = (i: number) => after.days.map((d) => d.cells[i].s).join('');
    expect(row(0)).toBe('FTTTTTF');
    expect(row(1)).toBe('TFTTTFT');
    expect(after.days.filter((d) => d.cells[0].s === 'T')).toHaveLength(5);
  });
  it('sugestão de equilíbrio aproxima os pontos sem criar alerta novo', () => {
    const p = plan({ model: '5x2', rotate: false, weeks: 4, sundayEveryWeeks: 0 }, 2);
    p.people[0].phase = 5;
    p.people[1].phase = 0;
    const sc = generate(p);
    const before = pointsBoard(sc).map((x) => x.total);
    const sug = suggestBalance(p, sc)!;
    expect(sug).not.toBeNull();
    const np = applySwap(p, sc, sug.swap);
    const after = pointsBoard(generate(np)).map((x) => x.total);
    expect(Math.abs(after[0] - after[1])).toBeLessThan(Math.abs(before[0] - before[1]));
    expect(validate(generate(np)).filter((x) => x.type !== 'coverage').length).toBeLessThanOrEqual(validate(sc).filter((x) => x.type !== 'coverage').length);
  });
});

describe('modelos por tipo de negócio', () => {
  it('todos os modelos prontos geram escala sem erro de descanso', () => {
    for (const pr of PRESETS) {
      const sc = generate(pr.build());
      const errs = validate(sc).filter((x) => x.severity === 'erro');
      expect(errs, pr.label).toHaveLength(0);
    }
  });
  it('planos antigos ganham marca, pontos e checklist padrão', () => {
    const n = normalizePlan({ cfg: { model: '5x2' }, people: [] })!;
    expect(n.cfg.brand.color).toBe('#10223a');
    expect(n.cfg.points.sunday).toBe(3);
    expect(n.cfg.checklist).toEqual({});
  });
});
