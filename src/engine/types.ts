/** Modelos de escala suportados. */
export type ModelId = '5x2' | '6x1' | '4x2' | '12x36' | 'custom';

/** Um turno de trabalho. Horários em "HH:MM"; se o fim for menor que o início, o turno vira a noite. */
export interface Shift {
  id: string;
  name: string;
  start: string;
  end: string;
  color: string;
  /** Mínimo de pessoas desejado neste turno, por dia. */
  min: number;
}

export type AbsenceKind = 'ferias' | 'atestado' | 'outro';

export interface Absence {
  id: string;
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD (inclusive)
  kind: AbsenceKind;
}

export interface Person {
  id: string;
  name: string;
  color: string;
  /** Id do turno base, ou "auto" para o sistema distribuir. */
  shift: string;
  /** Fase no ciclo do modelo, ou -1 para automática. */
  phase: number;
  absences: Absence[];
}

export interface CustomHoliday {
  date: string; // YYYY-MM-DD
  name: string;
}

export type ShiftRotation = 'fixed' | 'weekly' | 'biweekly' | 'monthly';

/** Ajuste manual de um dia: "F" (folga) ou "T:<shiftId>" (trabalho num turno). */
export type OverrideValue = 'F' | `T:${string}`;

export interface Config {
  model: ModelId;
  customWork: number;
  customOff: number;
  /** Folgas rotativas (5x2 e 6x1). */
  rotate: boolean;
  start: string;
  weeks: number;

  useShifts: boolean;
  shifts: Shift[];
  shiftRotation: ShiftRotation;
  /** Expediente usado quando não há turnos. */
  single: { start: string; end: string; min: number };

  holidayOff: boolean;
  includeOptional: boolean;
  customHolidays: CustomHoliday[];

  /** Regras (0 desliga a regra). */
  maxConsecutive: number;
  minRestHours: number;
  sundayEveryWeeks: number;
  weeklyHoursLimit: number;

  overrides: Record<string, OverrideValue>;

  /** Identidade da empresa, usada no topo, na impressão e nas mensagens. */
  brand: Brand;
  /** Pesos do placar de justiça. */
  points: PointWeights;
  /** Itens marcados no guia de implantação. */
  checklist: Record<string, boolean>;
}

export interface Brand {
  name: string;
  /** Logo como data URL (PNG ou JPEG reduzido). */
  logo: string;
  color: string;
  /** Quem responde pela escala (aparece no aviso do mural). */
  manager: string;
}

export interface PointWeights {
  weekday: number;
  saturday: number;
  sunday: number;
  holiday: number;
  night: number;
}

export interface Plan {
  cfg: Config;
  people: Person[];
}

/** T = trabalho, F = folga, H = feriado de folga, A = ausência (férias, atestado). */
export type Status = 'T' | 'F' | 'H' | 'A';

export interface Cell {
  s: Status;
  /** Índice do turno (quando s = T). */
  shift: number;
  ov: boolean;
  abs?: AbsenceKind;
}

export interface Holiday {
  name: string;
  optional: boolean;
}

export interface Day {
  i: number;
  date: Date;
  iso: string;
  wd: number; // 0 = segunda ... 6 = domingo
  w: number; // semana do calendário (0 = semana da data de início)
  hol?: Holiday;
  cells: Cell[];
  /** Pessoas trabalhando por turno. */
  cov: number[];
  total: number;
}

export interface Schedule {
  plan: Plan;
  shifts: Shift[];
  days: Day[];
  /** Turno base resolvido de cada pessoa. */
  baseShift: number[];
  /** Fase resolvida de cada pessoa. */
  phase: number[];
}

export type IssueType = 'consecutive' | 'rest' | 'sunday' | 'hours' | 'coverage';

export interface Issue {
  type: IssueType;
  severity: 'erro' | 'aviso';
  personId?: string;
  date: string;
  msg: string;
}
