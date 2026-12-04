import { describe, expect, it } from 'vitest';
import { generate } from './generate';
import { easter, holidayOn } from './holidays';
import { optimize } from './optimize';
import { baseConfig, makePeople, normalizePlan, withMin } from './presets';
import { shiftWork } from './shifts';
import { staffing } from './staffing';
import { toCSV, toICS } from './export';
import type { Config, Plan } from './types';
import { personStats, validate } from './validate';

const MONDAY = '2027-01-04'; // uma segunda-feira sem feriados por perto
const plan = (cfg: Partial<Config>, n = 6): Plan => ({ cfg: { ...baseConfig(), start: MONDAY, ...cfg }, people: makePeople(n) });
const workRuns = (row: string) => row.split(/[^T]+/).filter(Boolean).map((r) => r.length);
const rowOf = (p: Plan, i: number) => generate(p).days.map((d) => d.cells[i].s).join('');

describe('5x2', () => {
  it('dá exatamente 2 folgas por semana de calendário a cada pessoa', () => {
    for (const rotate of [true, false]) {
      const sc = generate(plan({ model: '5x2', rotate, weeks: 12 }));
      sc.plan.people.forEach((_, i) => {
        for (let w = 0; w < 12; w++) {
          const off = sc.days.filter((d) => d.w === w && d.cells[i].s !== 'T').length;
          expect(off).toBe(2);
        }
      });
    }
  });
  it('folgas são consecutivas e a rotação nunca passa de 6 dias seguidos', () => {
    const p = plan({ model: '5x2', rotate: true, weeks: 24 });
    p.people.forEach((_, i) => {
      const row = rowOf(p, i);
      expect(Math.max(...workRuns(row))).toBeLessThanOrEqual(6);
    });
    expect(validate(generate(p)).filter((x) => x.type === 'consecutive')).toHaveLength(0);
  });
  it('rotativa respeita domingo livre a cada 3 semanas (comércio)', () => {
    const p = plan({ model: '5x2', rotate: true, sundayEveryWeeks: 3, weeks: 24 }, 7);
    const issues = validate(generate(p));
    expect(issues.filter((x) => x.type === 'sunday' || x.type === 'consecutive')).toHaveLength(0);
  });
  it('com domingo a cada 3 semanas, as folgas se espalham pela semana', () => {
    const sc = generate(plan({ model: '5x2', rotate: true, sundayEveryWeeks: 3, weeks: 9 }, 10));
    sc.plan.people.forEach((_, i) => {
      for (let w = 0; w < 9; w++) expect(sc.days.filter((d) => d.w === w && d.cells[i].s !== 'T')).toHaveLength(2);
    });
    // nenhum dia da semana fica com todo mundo de folga e o sábado não esvazia
    const offByWd = [0, 1, 2, 3, 4, 5, 6].map((wd) => sc.days.filter((d) => d.wd === wd).reduce((a, d) => a + d.cells.filter((c) => c.s !== 'T').length, 0) / 9);
    expect(Math.max(...offByWd)).toBeLessThan(5);
  });
  it('a primeira pessoa automática folga no fim de semana', () => {
    const row = rowOf(plan({ model: '5x2', rotate: false, weeks: 1 }), 0);
    expect(row).toBe('TTTTTFF');
  });
});

describe('6x1', () => {
  it('fixa: uma folga por semana no dia escolhido', () => {
    const p = plan({ model: '6x1', rotate: false, weeks: 4 }, 1);
    p.people[0].phase = 2; // quarta
    expect(rowOf(p, 0)).toBe('TTFTTTT'.repeat(4));
  });
  it('rotativa com domingo a cada 3 semanas não quebra regras', () => {
    const p = plan({ model: '6x1', rotate: true, sundayEveryWeeks: 3, weeks: 21 }, 6);
    const issues = validate(generate(p));
    expect(issues.filter((x) => x.type === 'sunday' || x.type === 'consecutive')).toHaveLength(0);
  });
  it('rotativa: nunca passa de 6 dias seguidos e todo dia da semana vira folga', () => {
    const p = plan({ model: '6x1', rotate: true, sundayEveryWeeks: 7, weeks: 21 }, 7);
    const sc = generate(p);
    p.people.forEach((_, i) => {
      expect(Math.max(...workRuns(rowOf(p, i)))).toBeLessThanOrEqual(6);
      const wds = new Set(sc.days.filter((d) => d.cells[i].s === 'F').map((d) => d.wd));
      expect(wds.size).toBe(7);
    });
  });
});

describe('ciclos contínuos', () => {
  it('4x2 contínua repete 4 dias de trabalho e 2 de folga', () => {
    const p = plan({ model: '4x2', weekly2: false, weeks: 3 }, 1);
    expect(rowOf(p, 0)).toBe('TTTTFF'.repeat(4).slice(0, 21));
  });
  it('12x36 alterna dia sim, dia não, e as equipes A e B se completam', () => {
    const p = plan({ model: '12x36', weeks: 2 }, 2);
    expect(rowOf(p, 0)).toBe('TF'.repeat(7));
    expect(rowOf(p, 1)).toBe('FT'.repeat(7));
  });
  it('ciclo livre 5x1', () => {
    const p = plan({ model: 'custom', customWork: 5, customOff: 1, weeks: 2 }, 1);
    expect(rowOf(p, 0)).toBe('TTTTTFTTTTTF'.concat('TT'));
  });
  it('4x2 contínua com 6 pessoas deixa 4 trabalhando todos os dias', () => {
    const sc = generate(plan({ model: '4x2', weekly2: false, weeks: 6 }, 6));
    expect(new Set(sc.days.map((d) => d.total))).toEqual(new Set([4]));
  });
});

describe('4x2 com 2 folgas por semana', () => {
  it('toda pessoa tem exatamente 2 folgas em cada semana do calendário', () => {
    const sc = generate(plan({ model: '4x2', weeks: 21 }, 7));
    sc.plan.people.forEach((_, i) => {
      for (let w = 0; w < 21; w++) expect(sc.days.filter((d) => d.w === w && d.cells[i].s !== 'T')).toHaveLength(2);
    });
  });
  it('trabalha em blocos curtos: nunca mais de 5 dias seguidos, quase sempre 4', () => {
    const p = plan({ model: '4x2', weeks: 21 }, 7);
    p.people.forEach((_, i) => {
      const runs = workRuns(rowOf(p, i));
      expect(Math.max(...runs)).toBeLessThanOrEqual(5);
      expect(runs.filter((r) => r === 4).length).toBeGreaterThan(runs.length / 2);
    });
  });
  it('com 7 pessoas, todo dia tem 5 trabalhando', () => {
    const sc = generate(plan({ model: '4x2', weeks: 14 }, 7));
    expect(new Set(sc.days.map((d) => d.total))).toEqual(new Set([5]));
  });
  it('nenhuma regra quebrada, nem a das 2 folgas da EC 141', () => {
    const r = validate(generate(plan({ model: '4x2', useShifts: true, shifts: withMin('tres', 3), weeks: 14 }, 15)));
    expect(r.filter((x) => x.severity === 'erro')).toHaveLength(0);
  });
});

describe('turnos', () => {
  it('distribui as pessoas automáticas entre os 3 turnos', () => {
    const sc = generate(plan({ model: '4x2', useShifts: true, shifts: withMin('tres', 2) }, 9));
    expect(sc.baseShift.filter((s) => s === 0)).toHaveLength(3);
    expect(sc.baseShift.filter((s) => s === 1)).toHaveLength(3);
    expect(sc.baseShift.filter((s) => s === 2)).toHaveLength(3);
  });
  it('com 4x2 contínua e 3 turnos de 3 pessoas, cada turno tem 2 pessoas todo dia', () => {
    const sc = generate(plan({ model: '4x2', weekly2: false, useShifts: true, shifts: withMin('tres', 2) }, 9));
    for (const d of sc.days) expect(d.cov).toEqual([2, 2, 2]);
  });
  it('rodízio de turno só troca depois de uma folga e respeita as 11h entre jornadas', () => {
    for (const model of ['5x2', '6x1', '4x2'] as const) {
      const p = plan({ model, rotate: true, useShifts: true, shifts: withMin('tres', 1), shiftRotation: 'weekly', weeks: 16 }, 9);
      const sc = generate(p);
      expect(validate(sc).filter((x) => x.type === 'rest')).toHaveLength(0);
      p.people.forEach((_, i) => {
        for (let d = 1; d < sc.days.length; d++) {
          const a = sc.days[d - 1].cells[i];
          const b = sc.days[d].cells[i];
          if (a.s === 'T' && b.s === 'T') expect(b.shift).toBe(a.shift);
        }
      });
      // e o turno realmente muda ao longo do tempo
      const seen = new Set(sc.days.map((d) => d.cells[0].shift).filter((s) => s >= 0));
      expect(seen.size).toBe(3);
    }
  });
  it('acusa descanso curto quando alguém vai da noite direto para a manhã', () => {
    const p = plan({ model: '4x2', useShifts: true, shifts: withMin('tres', 0), weeks: 1 }, 1);
    p.people[0].phase = 0;
    p.cfg.overrides[`${p.people[0].id}|2027-01-04`] = 'T:n';
    p.cfg.overrides[`${p.people[0].id}|2027-01-05`] = 'T:m';
    const rest = validate(generate(p)).filter((x) => x.type === 'rest');
    expect(rest).toHaveLength(1);
    expect(rest[0].msg).toContain('0h');
  });
  it('calcula horas com intervalo da CLT', () => {
    expect(shiftWork({ start: '08:00', end: '17:00' })).toBe(8 * 60);
    expect(shiftWork({ start: '22:00', end: '06:00' })).toBe(7 * 60);
    expect(shiftWork({ start: '08:00', end: '13:00' })).toBe(5 * 60 - 15);
  });
});

describe('feriados, ausências e ajustes', () => {
  it('calcula a Páscoa e os feriados móveis', () => {
    expect(easter(2027).getMonth()).toBe(2);
    expect(easter(2027).getDate()).toBe(28);
    expect(holidayOn('2027-03-26', baseConfig())?.name).toBe('Sexta-feira Santa');
    expect(holidayOn('2027-02-08', baseConfig())).toBeUndefined(); // carnaval é facultativo
    expect(holidayOn('2027-02-08', { ...baseConfig(), includeOptional: true })?.name).toBe('Carnaval');
    expect(holidayOn('2027-11-20', baseConfig())?.name).toBe('Consciência Negra');
  });
  it('feriado como folga geral', () => {
    const p = plan({ model: '4x2', holidayOff: true, start: '2027-04-19', weeks: 1 }, 3);
    const sc = generate(p);
    const tir = sc.days.find((d) => d.iso === '2027-04-21')!;
    expect(tir.total).toBe(0);
    expect(tir.cells.every((c) => c.s === 'H' || c.s === 'F')).toBe(true);
  });
  it('férias tiram a pessoa da escala', () => {
    const p = plan({ model: '5x2', weeks: 2 }, 2);
    p.people[0].absences = [{ id: 'a', from: '2027-01-05', to: '2027-01-07', kind: 'ferias' }];
    const sc = generate(p);
    expect(sc.days.slice(1, 4).every((d) => d.cells[0].s === 'A')).toBe(true);
    expect(personStats(sc, 0).absent).toBe(3);
  });
  it('ajuste manual troca trabalho por folga', () => {
    const p = plan({ model: '5x2', rotate: false, weeks: 1 }, 1);
    p.cfg.overrides[`${p.people[0].id}|2027-01-06`] = 'F';
    expect(rowOf(p, 0)).toBe('TTFTTFF');
  });
});

describe('regras', () => {
  it('domingo livre a cada N semanas', () => {
    const p = plan({ model: '6x1', rotate: false, sundayEveryWeeks: 3, weeks: 6 }, 1);
    p.people[0].phase = 0; // folga sempre na segunda
    const sun = validate(generate(p)).filter((x) => x.type === 'sunday');
    expect(sun.length).toBe(1);
  });
  it('limite de horas semanais', () => {
    const p = plan({ model: '6x1', rotate: false, single: { start: '07:00', end: '17:00', min: 1 }, weeks: 1 }, 1);
    expect(validate(generate(p)).some((x) => x.type === 'hours')).toBe(true);
  });
});

describe('inteligência', () => {
  it('otimizador melhora a cobertura de um plano mal distribuído', () => {
    const p = plan({ model: '4x2', useShifts: true, shifts: withMin('tres', 2), weeks: 6 }, 9);
    p.people.forEach((x) => { x.phase = 0; x.shift = 'auto'; });
    const r = optimize(p);
    expect(r.after.deficit).toBeLessThan(r.before.deficit);
    expect(r.after.deficit).toBe(0);
  });
  it('dimensionamento: 3 por turno em 4x2 e 3 turnos pede 15 pessoas', () => {
    const p = plan({ model: '4x2', useShifts: true, shifts: withMin('tres', 3) }, 12);
    const sc = generate(p);
    const st = staffing(p, sc.baseShift, false);
    expect(st.needed).toBe(15);
    expect(st.lines.map((l) => l.needed)).toEqual([5, 5, 5]);
  });
});

describe('exportação e dados', () => {
  it('CSV tem cabeçalho, uma linha por dia e separador ;', () => {
    const sc = generate(plan({ weeks: 2 }, 3));
    const lines = toCSV(sc).split('\r\n');
    expect(lines).toHaveLength(15);
    expect(lines[0]).toContain('Data;Dia;Feriado');
  });
  it('ICS tem um evento por dia', () => {
    const sc = generate(plan({ model: '4x2', useShifts: true, shifts: withMin('tres', 1), weeks: 1 }, 3));
    const ics = toICS(sc, [0]);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(7);
    expect(ics).toContain('BEGIN:VCALENDAR');
  });
  it('normaliza planos incompletos', () => {
    const n = normalizePlan({ cfg: { model: '4x2', weeks: 99 }, people: [{ name: 'Zé' }] })!;
    expect(n.cfg.weeks).toBe(52);
    expect(n.cfg.maxConsecutive).toBe(6);
    expect(n.people[0].phase).toBe(-1);
    expect(normalizePlan('lixo')).toBeNull();
  });
});
