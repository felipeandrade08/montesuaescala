import { addDays, diffDays, parseISO } from './dates';
import type { Config } from './types';

/** Primeiro dia e quantidade de dias do período da escala. */
export function periodRange(cfg: Pick<Config, 'start' | 'weeks' | 'period' | 'months'>): { start: Date; days: number; end: Date } {
  const s = parseISO(cfg.start);
  if (cfg.period === 'months') {
    const start = new Date(s.getFullYear(), s.getMonth(), 1);
    const n = Math.min(12, Math.max(1, cfg.months || 1));
    const end = new Date(s.getFullYear(), s.getMonth() + n, 0);
    return { start, end, days: diffDays(start, end) + 1 };
  }
  const days = Math.max(1, Math.min(52, cfg.weeks || 1)) * 7;
  return { start: s, end: addDays(s, days - 1), days };
}
