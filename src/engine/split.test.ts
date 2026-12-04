import { describe, expect, it } from 'vitest';
import { baseConfig } from './presets';
import { patternOff, phaseCount, autoPhase } from './models';
import type { Config } from './types';

function cfg(over: Partial<Config>): Config {
  return { ...baseConfig(), model: '5x2', splitOff: true, ...over } as Config;
}

function weeksOff(c: Config, phase: number, weeks: number) {
  const out: number[][] = [];
  for (let w = 0; w < weeks; w++) {
    const o: number[] = [];
    for (let wd = 0; wd < 7; wd++) if (patternOff(c, phase, w * 7 + wd, w, wd)) o.push(wd);
    out.push(o);
  }
  return out;
}

describe('5x2 com folgas separadas', () => {
  for (const rotate of [false, true]) {
    for (const sun of [0, 3, 7]) {
      it(`2 folgas não seguidas por semana (rotate=${rotate}, domingo=${sun})`, () => {
        const c = cfg({ rotate, sundayEveryWeeks: sun });
        for (let p = 0; p < phaseCount(c); p++) {
          const ws = weeksOff(c, p, 40);
          let run = 0;
          let lastSun = -1;
          for (let w = 0; w < ws.length; w++) {
            const o = ws[w];
            expect(o.length).toBe(2);
            expect(o[1] - o[0]).toBeGreaterThan(1);
            if (o.includes(6)) {
              if (rotate && lastSun >= 0) expect(w - lastSun).toBeLessThanOrEqual(Math.min(6, Math.max(2, sun || 6)));
              lastSun = w;
            }
            for (let wd = 0; wd < 7; wd++) {
              run = o.includes(wd) ? 0 : run + 1;
              expect(run).toBeLessThanOrEqual(6);
            }
          }
        }
      });
    }
  }

  it('espalha a equipe pelos dias da semana', () => {
    const c = cfg({ rotate: true, sundayEveryWeeks: 3 });
    const count = Array(7).fill(0);
    for (let j = 0; j < 18; j++) {
      const ws = weeksOff(c, autoPhase(c, j, 18), 1)[0];
      ws.forEach((d) => count[d]++);
    }
    expect(Math.max(...count.slice(0, 6)) - Math.min(...count.slice(0, 6))).toBeLessThanOrEqual(3);
  });
});
