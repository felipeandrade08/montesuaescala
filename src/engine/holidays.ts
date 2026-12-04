import { addDays, toISO } from './dates';
import type { Config, Holiday } from './types';

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function easter(y: number): Date {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}

const FIXED: [string, string][] = [
  ['01-01', 'Confraternização Universal'],
  ['04-21', 'Tiradentes'],
  ['05-01', 'Dia do Trabalho'],
  ['09-07', 'Independência'],
  ['10-12', 'Nossa Senhora Aparecida'],
  ['11-02', 'Finados'],
  ['11-15', 'Proclamação da República'],
  ['11-20', 'Consciência Negra'],
  ['12-25', 'Natal'],
];

const cache = new Map<number, Map<string, Holiday>>();

/** Feriados nacionais do Brasil, com pontos facultativos (Carnaval e Corpus Christi) marcados. */
export function nationalHolidays(y: number): Map<string, Holiday> {
  const hit = cache.get(y);
  if (hit) return hit;
  const map = new Map<string, Holiday>();
  for (const [md, name] of FIXED) map.set(`${y}-${md}`, { name, optional: false });
  const e = easter(y);
  map.set(toISO(addDays(e, -48)), { name: 'Carnaval', optional: true });
  map.set(toISO(addDays(e, -47)), { name: 'Carnaval', optional: true });
  map.set(toISO(addDays(e, -2)), { name: 'Sexta-feira Santa', optional: false });
  map.set(toISO(addDays(e, 60)), { name: 'Corpus Christi', optional: true });
  cache.set(y, map);
  return map;
}

export function holidayOn(iso: string, cfg: Config): Holiday | undefined {
  const custom = cfg.customHolidays.find((h) => h.date === iso);
  if (custom) return { name: custom.name, optional: false };
  const h = nationalHolidays(Number(iso.slice(0, 4))).get(iso);
  if (!h) return undefined;
  if (h.optional && !cfg.includeOptional) return undefined;
  return h;
}
