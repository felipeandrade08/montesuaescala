import { hm } from './dates';
import type { Config, Shift, ShiftRotation } from './types';

/** Duração bruta do turno, em minutos (turnos que viram a noite são tratados). */
export function shiftSpan(s: Pick<Shift, 'start' | 'end'>): number {
  const d = (hm(s.end) - hm(s.start) + 1440) % 1440;
  return d === 0 ? 1440 : d;
}

/** Intervalo de descanso dentro da jornada pela regra da CLT (art. 71). */
export function shiftBreak(s: Pick<Shift, 'start' | 'end'>): number {
  const span = shiftSpan(s);
  if (span > 360) return 60;
  if (span > 240) return 15;
  return 0;
}

/** Horas efetivamente trabalhadas no turno, em minutos. */
export function shiftWork(s: Pick<Shift, 'start' | 'end'>): number {
  return shiftSpan(s) - shiftBreak(s);
}

export function crossesMidnight(s: Pick<Shift, 'start' | 'end'>): boolean {
  return hm(s.end) <= hm(s.start);
}

/** Turnos efetivos do plano: os turnos configurados ou o expediente único. */
export function effectiveShifts(cfg: Config): Shift[] {
  if (cfg.useShifts && cfg.shifts.length) return cfg.shifts;
  return [{ id: 'exp', name: 'Expediente', start: cfg.single.start, end: cfg.single.end, color: '#1f7fb8', min: cfg.single.min }];
}

export const ROTATION_WEEKS: Record<ShiftRotation, number> = { fixed: 0, weekly: 1, biweekly: 2, monthly: 4 };

export const SHIFT_PRESETS: Record<string, { label: string; shifts: Omit<Shift, 'min'>[] }> = {
  tres: {
    label: '3 turnos (24h)',
    shifts: [
      { id: 'm', name: 'Manhã', start: '06:00', end: '14:00', color: '#f28c38' },
      { id: 't', name: 'Tarde', start: '14:00', end: '22:00', color: '#4fb3e8' },
      { id: 'n', name: 'Noite', start: '22:00', end: '06:00', color: '#3b4bc8' },
    ],
  },
  dois: {
    label: '2 turnos',
    shifts: [
      { id: 'm', name: 'Manhã', start: '07:00', end: '15:20', color: '#f28c38' },
      { id: 't', name: 'Tarde', start: '14:40', end: '23:00', color: '#4fb3e8' },
    ],
  },
  diaNoite: {
    label: 'Dia e noite (12h)',
    shifts: [
      { id: 'd', name: 'Dia', start: '07:00', end: '19:00', color: '#f28c38' },
      { id: 'n', name: 'Noite', start: '19:00', end: '07:00', color: '#3b4bc8' },
    ],
  },
};

export const SHIFT_COLORS = ['#f28c38', '#4fb3e8', '#3b4bc8', '#22a06b', '#e0457b', '#8b5cf6'];

/** Letra curta para mostrar o turno numa célula. */
export function shiftLetter(s: Shift, all: Shift[]): string {
  const first = s.name.trim().charAt(0).toUpperCase() || '?';
  const clash = all.filter((x) => (x.name.trim().charAt(0).toUpperCase() || '?') === first).length > 1;
  if (!clash) return first;
  return s.name.trim().slice(0, 2).replace(/^./, (c) => c.toUpperCase());
}
