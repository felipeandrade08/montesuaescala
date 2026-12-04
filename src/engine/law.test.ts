import { describe, expect, it } from 'vitest';
import { costReport } from './costs';
import { generate } from './generate';
import { legalWeeklyLimit, nextStep } from './law';
import { baseConfig, makePeople, normalizePlan, PRESETS } from './presets';
import type { Config, Plan } from './types';
import { validate } from './validate';

const plan = (cfg: Partial<Config>, n = 4): Plan => ({ cfg: { ...baseConfig(), period: 'weeks', ...cfg }, people: makePeople(n) });

describe('EC 141/2026', () => {
  it('limite de horas cai de 44 para 42 e depois para 40', () => {
    expect(legalWeeklyLimit('2026-12-15')).toBe(44);
    expect(legalWeeklyLimit('2026-12-16')).toBe(42);
    expect(legalWeeklyLimit('2027-12-16')).toBe(40);
    expect(nextStep('2026-12-03')).toEqual({ iso: '2026-12-16', hours: 42, days: 13 });
    expect(nextStep('2028-01-01')).toBeNull();
  });
  it('6x1 passa a dar alerta de folga semanal a partir de 16/12/2026', () => {
    const before = validate(generate(plan({ model: '6x1', rotate: false, start: '2026-11-02', weeks: 4 }, 1)));
    expect(before.filter((x) => x.type === 'weekoff')).toHaveLength(0);
    const after = validate(generate(plan({ model: '6x1', rotate: false, start: '2027-01-04', weeks: 4 }, 1)));
    expect(after.filter((x) => x.type === 'weekoff')).toHaveLength(4);
  });
  it('5x2 de 8h fica dentro das 42h', () => {
    const r = validate(generate(plan({ model: '5x2', start: '2027-01-04', weeks: 4 }, 3)));
    expect(r.filter((x) => x.type === 'hours' || x.type === 'weekoff')).toHaveLength(0);
  });
  it('jornada de 8h24 pede acordo coletivo', () => {
    const r = validate(generate(plan({ start: '2027-01-04', weeks: 1, single: { start: '08:00', end: '17:24', min: 1 } }, 2)));
    expect(r.some((x) => x.type === 'daily')).toBe(true);
  });
  it('plano antigo com 44h fixas passa a seguir a lei', () => {
    const n = normalizePlan({ cfg: { weeklyHoursLimit: 44 }, people: [] })!;
    expect(n.cfg.weeklyHoursLimit).toBe(-1);
    expect(n.cfg.minOffPerWeek).toBe(2);
  });
});

describe('funções e dias de pico', () => {
  it('cada dia distribui as funções e cobre o mínimo de cada uma', () => {
    const sc = generate(PRESETS.find((p) => p.id === 'padaria')!.build());
    for (const d of sc.days) {
      const working = d.cells.filter((c) => c.s === 'T');
      expect(working.every((c) => c.role !== undefined)).toBe(true);
    }
    expect(validate(sc).filter((x) => x.type === 'role')).toHaveLength(0);
  });
  it('funções giram entre quem sabe fazer', () => {
    const p = plan({ start: '2027-01-04', weeks: 2, roles: [{ id: 'a', name: 'Caixa', min: 1, color: '#000' }, { id: 'b', name: 'Balcão', min: 1, color: '#000' }], single: { start: '08:00', end: '16:00', min: 2 } }, 3);
    const sc = generate(p);
    const ana = new Set(sc.days.map((d) => d.cells[0].role).filter((r) => r !== undefined));
    expect(ana.size).toBe(2);
  });
  it('acusa função sem ninguém', () => {
    const p = plan({ start: '2027-01-04', weeks: 1, roles: [{ id: 'a', name: 'Confeitaria', min: 1, color: '#000' }], single: { start: '08:00', end: '16:00', min: 1 } }, 2);
    p.people.forEach((x) => (x.roles = ['outra']));
    expect(validate(generate(p)).some((x) => x.type === 'role')).toBe(true);
  });
  it('dia de pico pede mais gente', () => {
    const sc = generate(plan({ start: '2027-01-04', weeks: 1, peakDays: [5, 6], peakExtra: 2, single: { start: '08:00', end: '16:00', min: 3 } }));
    expect(sc.days.map((d) => d.need[0])).toEqual([3, 3, 3, 3, 3, 5, 5]);
  });
});

describe('custos', () => {
  it('valor da hora segue a jornada e os buracos viram diárias', () => {
    const p = plan({ start: '2027-01-04', weeks: 1, single: { start: '08:00', end: '16:00', min: 4 }, costs: { salary: 2100, freela: 130, charges: 70 } }, 4);
    const r = costReport(generate(p), '2027-01-04');
    expect(r.monthlyHours).toBe(210);
    expect(r.hourly).toBe(10);
    expect(r.gapDays).toBe(8); // 4 pessoas, 2 folgas cada: 8 vagas abertas na semana
    expect(r.freelaTotal).toBe(8 * 130);
    expect(r.hireCount).toBe(2); // 4 por dia em 5x2 pede 6 pessoas
  });
});

describe('período por mês', () => {
  it('calcula do dia 1 ao último dia do mês', () => {
    const dez = generate({ cfg: { ...baseConfig(), period: 'months', months: 1, start: '2026-12-17' }, people: makePeople(3) });
    expect(dez.days).toHaveLength(31);
    expect(dez.days[0].iso).toBe('2026-12-01');
    expect(dez.days[30].iso).toBe('2026-12-31');
    const fev = generate({ cfg: { ...baseConfig(), period: 'months', months: 1, start: '2027-02-10' }, people: makePeople(3) });
    expect(fev.days).toHaveLength(28);
    const dois = generate({ cfg: { ...baseConfig(), period: 'months', months: 2, start: '2027-01-01' }, people: makePeople(3) });
    expect(dois.days).toHaveLength(59);
  });
  it('escala antiga por semanas passa a calcular meses inteiros', () => {
    const n = normalizePlan({ cfg: { weeks: 12, start: '2026-11-30' }, people: [] })!;
    expect(n.cfg.period).toBe('months');
    expect(n.cfg.months).toBe(3);
  });
});
