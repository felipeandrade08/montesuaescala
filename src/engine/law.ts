import { addDays, diffDays, parseISO, toISO } from './dates';

/**
 * Emenda Constitucional 141/2026 (promulgada em 16/10/2026):
 * 2 meses depois, 42h por semana e 2 dias de repouso; 12 meses depois disso, 40h.
 */
export const EC141 = {
  published: '2026-10-16',
  step42: '2026-12-16',
  step40: '2027-12-16',
};

/** Limite de horas da semana pela data (usa o último dia da semana, o mais rigoroso). */
export function legalWeeklyLimit(iso: string): number {
  if (iso >= EC141.step40) return 40;
  if (iso >= EC141.step42) return 42;
  return 44;
}

export function twoRestDaysInForce(iso: string): boolean {
  return iso >= EC141.step42;
}

/** Quantos dias faltam para a próxima etapa, ou null se as duas já passaram. */
export function nextStep(todayIso: string): { iso: string; hours: number; days: number } | null {
  for (const [iso, hours] of [[EC141.step42, 42], [EC141.step40, 40]] as const) {
    if (todayIso < iso) return { iso, hours, days: diffDays(parseISO(todayIso), parseISO(iso)) };
  }
  return null;
}

export const lastDayOfWeek = (mondayIso: string) => toISO(addDays(parseISO(mondayIso), 6));
