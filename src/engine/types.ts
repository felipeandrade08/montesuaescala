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

/** Uma função que alguém precisa cobrir no dia (balcão, caixa, chapa...). */
export interface Role {
  id: string;
  name: string;
  color: string;
  /** Mínimo de pessoas nessa função, por dia e por turno. */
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
  /** Funções que a pessoa sabe fazer (vazio = faz de tudo). */
  roles: string[];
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
  /** 5x2 com as 2 folgas da semana em dias separados (não seguidos). */
  splitOff?: boolean;
  start: string;
  weeks: number;
  /** Período por meses inteiros (do dia 1 ao último dia) ou por semanas a partir da data de início. */
  period: 'months' | 'weeks';
  /** Quantos meses, quando o período é por mês (1 a 12). */
  months: number;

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
  /** Limite de horas por semana; -1 segue a EC 141/2026 pela data (44h, 42h, 40h). */
  weeklyHoursLimit: number;
  /** Folgas mínimas por semana (2 pela EC 141/2026). */
  minOffPerWeek: number;
  /** Horas normais por dia; acima disso precisa de acordo coletivo. */
  maxDailyHours: number;

  /** Funções da equipe. */
  roles: Role[];
  /** Dias de mais movimento (0 = segunda) e quantas pessoas a mais em cada turno. */
  peakDays: number[];
  peakExtra: number;
  /** Valores para a conta de custos. */
  costs: { salary: number; freela: number; charges: number };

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
  /** Índice da função do dia (quando há funções). */
  role?: number;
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
  /** Mínimo de cada turno neste dia (já com o reforço dos dias de pico). */
  need: number[];
  /** Pessoas por turno em cada função: roleCov[turno][função]. */
  roleCov: number[][];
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

export type IssueType = 'consecutive' | 'rest' | 'sunday' | 'hours' | 'coverage' | 'weekoff' | 'daily' | 'role';

export interface Issue {
  type: IssueType;
  severity: 'erro' | 'aviso';
  personId?: string;
  date: string;
  msg: string;
}
