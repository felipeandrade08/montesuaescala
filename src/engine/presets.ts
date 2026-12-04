import { today, toISO } from './dates';
import { SHIFT_PRESETS } from './shifts';
import type { Config, Person, Plan, Role, Shift } from './types';

export const PERSON_COLORS = ['#e2574c', '#0f8f7e', '#7c5ce0', '#1f9d55', '#d9822b', '#2f6fe0', '#c2417a', '#0e7490', '#8a6d1f', '#4b5563', '#b45309', '#4338ca'];
export const ROLE_COLORS = ['#2f6fe0', '#e2574c', '#d9822b', '#1f9d55', '#7c5ce0', '#c2417a'];

const NAMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio', 'Gabriela', 'Heitor', 'Isabela', 'João', 'Karina', 'Lucas', 'Mariana', 'Nicolas', 'Olívia', 'Paulo', 'Rafaela', 'Samuel', 'Tatiane', 'Vinícius'];

export const uid = () => Math.random().toString(36).slice(2, 9);

export function makePeople(n: number, from = 0): Person[] {
  return Array.from({ length: n }, (_, k) => {
    const j = from + k;
    return { id: uid(), name: NAMES[j % NAMES.length] + (j >= NAMES.length ? ` ${Math.floor(j / NAMES.length) + 1}` : ''), color: PERSON_COLORS[j % PERSON_COLORS.length], shift: 'auto', phase: -1, absences: [], roles: [] };
  });
}

export const DEFAULT_POINTS = { weekday: 1, saturday: 2, sunday: 3, holiday: 4, night: 1 };

export function baseConfig(): Config {
  return {
    model: '5x2',
    customWork: 5,
    customOff: 2,
    rotate: true,
    start: toISO(new Date(today().getFullYear(), today().getMonth(), 1)),
    weeks: 12,
    period: 'months',
    months: 1,
    useShifts: false,
    shifts: withMin('tres', 3),
    shiftRotation: 'fixed',
    single: { start: '08:00', end: '17:00', min: 4 },
    holidayOff: false,
    includeOptional: false,
    customHolidays: [],
    maxConsecutive: 6,
    minRestHours: 11,
    sundayEveryWeeks: 7,
    weeklyHoursLimit: -1,
    minOffPerWeek: 2,
    maxDailyHours: 8,
    roles: [],
    peakDays: [],
    peakExtra: 1,
    costs: { salary: 2100, freela: 130, charges: 70 },
    overrides: {},
    brand: { name: '', logo: '', color: '#10223a', manager: '' },
    points: { ...DEFAULT_POINTS },
    checklist: {},
  };
}

export function withMin(key: keyof typeof SHIFT_PRESETS, min: number): Shift[] {
  return SHIFT_PRESETS[key].shifts.map((s) => ({ ...s, min }));
}

const tpl = (shifts: Omit<Shift, 'min' | 'id' | 'color'>[], mins: number[]): Shift[] =>
  shifts.map((x, i) => ({ ...x, id: 's' + i, color: ['#f28c38', '#4fb3e8', '#3b4bc8'][i % 3], min: mins[i] ?? 1 }));

const roles = (list: [string, number][]): Role[] => list.map(([name, min], i) => ({ id: 'r' + i, name, min, color: ROLE_COLORS[i % ROLE_COLORS.length] }));

/**
 * Pessoas com as funções que sabem fazer: cada função tem gente suficiente para cobrir o mínimo
 * mesmo com folgas, e algumas pessoas fazem duas coisas.
 */
function staff(n: number, rs: Role[]): Person[] {
  const ps = makePeople(n);
  if (!rs.length) return ps;
  return ps.map((p, j) => {
    const a = rs[j % rs.length].id;
    const b = rs[(j + 1) % rs.length].id;
    const c = rs[(j + 2) % rs.length].id;
    return { ...p, roles: rs.length === 1 ? [a] : j % 3 === 0 && rs.length > 2 ? [a, b, c] : [a, b] };
  });
}

export interface Preset {
  id: string;
  label: string;
  desc: string;
  build: () => Plan;
}

export const PRESETS: Preset[] = [
  {
    id: 'padaria',
    label: 'Padaria',
    desc: '5x2, das 7h às 16h, com balcão, caixa, chapa e produção. Mais gente no fim de semana.',
    build: () => {
      const rs = roles([['Balcão', 1], ['Caixa', 1], ['Chapa e lanches', 1], ['Produção', 1]]);
      return { cfg: { ...baseConfig(), single: { start: '07:00', end: '16:00', min: 4 }, roles: rs, peakDays: [5, 6], peakExtra: 1, sundayEveryWeeks: 3 }, people: staff(8, rs) };
    },
  },
  {
    id: 'mercado',
    label: 'Mercadinho',
    desc: '5x2 em 2 turnos, caixa e reposição, domingo a cada 3 semanas.',
    build: () => {
      const rs = roles([['Caixa', 1], ['Reposição', 1]]);
      return { cfg: { ...baseConfig(), useShifts: true, shifts: tpl([{ name: 'Manhã', start: '07:00', end: '15:00' }, { name: 'Tarde', start: '14:00', end: '22:00' }], [2, 2]), roles: rs, peakDays: [5], peakExtra: 1, sundayEveryWeeks: 3 }, people: staff(10, rs) };
    },
  },
  {
    id: 'restaurante',
    label: 'Restaurante',
    desc: '5x2 em 2 turnos, salão, cozinha e caixa, reforço no fim de semana.',
    build: () => {
      const rs = roles([['Salão', 1], ['Cozinha', 1], ['Caixa', 0]]);
      return { cfg: { ...baseConfig(), useShifts: true, shifts: tpl([{ name: 'Almoço', start: '10:00', end: '18:00' }, { name: 'Jantar', start: '15:00', end: '23:00' }], [3, 2]), roles: rs, peakDays: [4, 5, 6], peakExtra: 1, sundayEveryWeeks: 3 }, people: staff(14, rs) };
    },
  },
  {
    id: 'loja',
    label: 'Loja',
    desc: '5x2 rotativa, vendas e caixa, domingo livre a cada 3 semanas.',
    build: () => {
      const rs = roles([['Vendas', 2], ['Caixa', 1]]);
      return { cfg: { ...baseConfig(), single: { start: '09:00', end: '18:00', min: 4 }, roles: rs, sundayEveryWeeks: 3 }, people: staff(7, rs) };
    },
  },
  {
    id: 'salao',
    label: 'Salão de beleza',
    desc: '5x2, das 9h às 18h, cabelo, unhas e recepção.',
    build: () => {
      const rs = roles([['Cabelo', 1], ['Unhas', 1], ['Recepção', 1]]);
      return { cfg: { ...baseConfig(), single: { start: '09:00', end: '18:00', min: 3 }, roles: rs, peakDays: [4, 5], peakExtra: 1, sundayEveryWeeks: 3 }, people: staff(7, rs) };
    },
  },
  {
    id: 'lanchonete',
    label: 'Lanchonete',
    desc: '5x2 em turnos de tarde e noite, chapa e atendimento.',
    build: () => {
      const rs = roles([['Chapa', 1], ['Atendimento', 1]]);
      return { cfg: { ...baseConfig(), useShifts: true, shifts: tpl([{ name: 'Tarde', start: '11:00', end: '19:00' }, { name: 'Noite', start: '16:00', end: '00:00' }], [2, 3]), roles: rs, peakDays: [4, 5], peakExtra: 1, sundayEveryWeeks: 3 }, people: staff(14, rs) };
    },
  },
  {
    id: 'industria',
    label: 'Fábrica 24 horas',
    desc: '4x2 em 3 turnos (manhã, tarde e noite), 3 pessoas por turno.',
    build: () => ({ cfg: { ...baseConfig(), model: '4x2', useShifts: true, shifts: withMin('tres', 3), shiftRotation: 'fixed' }, people: makePeople(15) }),
  },
  {
    id: 'hospital',
    label: 'Hospital ou portaria',
    desc: '12x36 com plantão de dia e de noite, 2 pessoas por plantão.',
    build: () => ({ cfg: { ...baseConfig(), model: '12x36', useShifts: true, shifts: withMin('diaNoite', 2), shiftRotation: 'fixed' }, people: makePeople(8) }),
  },
  {
    id: 'farmacia',
    label: 'Farmácia 24 horas',
    desc: '12x36 dia e noite, 1 farmacêutico por plantão.',
    build: () => ({ cfg: { ...baseConfig(), model: '12x36', useShifts: true, shifts: withMin('diaNoite', 1), shiftRotation: 'fixed' }, people: makePeople(4) }),
  },
];

export function samplePlan(): Plan {
  return PRESETS[0].build();
}

/** Completa um plano vindo do armazenamento, de um link ou de um arquivo com os campos que faltarem. */
export function normalizePlan(input: unknown): Plan | null {
  if (!input || typeof input !== 'object') return null;
  const p = input as Partial<Plan>;
  if (!p.cfg || !Array.isArray(p.people)) return null;
  const base = baseConfig();
  const cfg: Config = {
    ...base,
    ...p.cfg,
    single: { ...base.single, ...(p.cfg.single ?? {}) },
    overrides: { ...(p.cfg.overrides ?? {}) },
    brand: { ...base.brand, ...(p.cfg.brand ?? {}) },
    points: { ...base.points, ...(p.cfg.points ?? {}) },
    checklist: { ...(p.cfg.checklist ?? {}) },
    costs: { ...base.costs, ...(p.cfg.costs ?? {}) },
    roles: Array.isArray(p.cfg.roles) ? p.cfg.roles : [],
    peakDays: Array.isArray(p.cfg.peakDays) ? p.cfg.peakDays : [],
  };
  // o amarelo antigo da manhã se confundia com a folga
  cfg.shifts = (cfg.shifts ?? []).map((s) => (s.color === '#f2b631' ? { ...s, color: '#f28c38' } : s));
  // planos de antes da EC 141/2026 guardavam 44h fixas: passam a seguir a lei pela data
  if (p.cfg.weeklyHoursLimit === 44 && (p.cfg as Partial<Config>).minOffPerWeek === undefined) cfg.weeklyHoursLimit = -1;
  cfg.weeks = Math.min(52, Math.max(1, Number(cfg.weeks) || 12));
  // escalas de antes do período por mês passam a calcular meses inteiros
  if (p.cfg.period !== 'months' && p.cfg.period !== 'weeks') {
    cfg.period = 'months';
    cfg.months = Math.min(12, Math.max(1, Math.round(cfg.weeks / 4.35)));
  }
  cfg.months = Math.min(12, Math.max(1, Number(cfg.months) || 1));
  const people: Person[] = p.people.map((x, j) => ({
    id: String(x.id ?? uid()),
    name: String(x.name ?? `Pessoa ${j + 1}`).slice(0, 40),
    color: typeof x.color === 'string' ? x.color : PERSON_COLORS[j % PERSON_COLORS.length],
    shift: String(x.shift ?? 'auto'),
    phase: Number.isFinite(x.phase) ? Number(x.phase) : -1,
    absences: Array.isArray(x.absences) ? x.absences : [],
    roles: Array.isArray(x.roles) ? x.roles.map(String) : [],
  }));
  return { cfg, people };
}
