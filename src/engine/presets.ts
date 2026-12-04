import { mondayOf, today, toISO } from './dates';
import { SHIFT_PRESETS } from './shifts';
import type { Config, Person, Plan, Shift } from './types';

export const PERSON_COLORS = ['#1f7fb8', '#ff7a1a', '#22a06b', '#8b5cf6', '#e0457b', '#c99a06', '#0ea5a4', '#64748b', '#d9480f', '#2563eb', '#7c3aed', '#059669'];

const NAMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio', 'Gabriela', 'Heitor', 'Isabela', 'João', 'Karina', 'Lucas', 'Mariana', 'Nicolas', 'Olívia', 'Paulo', 'Rafaela', 'Samuel', 'Tatiane', 'Vinícius'];

export const uid = () => Math.random().toString(36).slice(2, 9);

export function makePeople(n: number, from = 0): Person[] {
  return Array.from({ length: n }, (_, k) => {
    const j = from + k;
    return { id: uid(), name: NAMES[j % NAMES.length] + (j >= NAMES.length ? ` ${Math.floor(j / NAMES.length) + 1}` : ''), color: PERSON_COLORS[j % PERSON_COLORS.length], shift: 'auto', phase: -1, absences: [] };
  });
}

export function baseConfig(): Config {
  return {
    model: '5x2',
    customWork: 5,
    customOff: 1,
    rotate: true,
    start: toISO(mondayOf(today())),
    weeks: 12,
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
    weeklyHoursLimit: 44,
    overrides: {},
    brand: { name: '', logo: '', color: '#4fb3e8', manager: '' },
    points: { ...DEFAULT_POINTS },
    checklist: {},
  };
}

export const DEFAULT_POINTS = { weekday: 1, saturday: 2, sunday: 3, holiday: 4, night: 1 };

export function withMin(key: keyof typeof SHIFT_PRESETS, min: number): Shift[] {
  return SHIFT_PRESETS[key].shifts.map((s) => ({ ...s, min }));
}

export interface Preset {
  id: string;
  label: string;
  desc: string;
  build: () => Plan;
}

const tpl = (shifts: Omit<Shift, 'min' | 'id' | 'color'>[], mins: number[]): Shift[] =>
  shifts.map((x, i) => ({ ...x, id: 's' + i, color: ['#f2b631', '#4fb3e8', '#3b4bc8'][i % 3], min: mins[i] ?? 1 }));

export const PRESETS: Preset[] = [
  {
    id: 'comercio',
    label: 'Loja',
    desc: '5x2 rotativa, expediente único, domingo livre a cada 3 semanas.',
    build: () => ({ cfg: { ...baseConfig(), single: { start: '09:00', end: '18:00', min: 4 }, sundayEveryWeeks: 3 }, people: makePeople(7) }),
  },
  {
    id: 'padaria',
    label: 'Padaria',
    desc: '6x1 rotativa em 2 turnos, abrindo às 6h.',
    build: () => ({ cfg: { ...baseConfig(), model: '6x1', useShifts: true, shifts: tpl([{ name: 'Manhã', start: '05:40', end: '14:00' }, { name: 'Tarde', start: '13:40', end: '22:00' }], [3, 2]), sundayEveryWeeks: 3 }, people: makePeople(7) }),
  },
  {
    id: 'mercado',
    label: 'Mercadinho',
    desc: '6x1 rotativa em 2 turnos, domingo a cada 3 semanas.',
    build: () => ({ cfg: { ...baseConfig(), model: '6x1', useShifts: true, shifts: withMin('dois', 3), sundayEveryWeeks: 3 }, people: makePeople(8) }),
  },
  {
    id: 'salao',
    label: 'Salão de beleza',
    desc: '5x2 rotativa, das 9h às 19h, 3 profissionais por dia.',
    build: () => ({ cfg: { ...baseConfig(), single: { start: '09:00', end: '19:00', min: 3 }, sundayEveryWeeks: 3 }, people: makePeople(5) }),
  },
  {
    id: 'lanchonete',
    label: 'Lanchonete',
    desc: '6x1 em turnos de tarde e noite, até a meia-noite.',
    build: () => ({ cfg: { ...baseConfig(), model: '6x1', useShifts: true, shifts: tpl([{ name: 'Tarde', start: '11:00', end: '19:20' }, { name: 'Noite', start: '15:40', end: '00:00' }], [2, 3]), sundayEveryWeeks: 7 }, people: makePeople(7) }),
  },
  {
    id: 'industria',
    label: 'Fábrica 24 horas',
    desc: '4x2 em 3 turnos (manhã, tarde e noite), 5 pessoas por turno.',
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
  {
    id: 'atendimento',
    label: 'Restaurante',
    desc: '6x1 em 2 turnos, folga rotativa, 3 pessoas por turno.',
    build: () => ({ cfg: { ...baseConfig(), model: '6x1', useShifts: true, shifts: withMin('dois', 3), shiftRotation: 'fixed', sundayEveryWeeks: 7 }, people: makePeople(8) }),
  },
];

export function samplePlan(): Plan {
  return PRESETS.find((p) => p.id === 'industria')!.build();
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
  };
  cfg.weeks = Math.min(52, Math.max(1, Number(cfg.weeks) || 12));
  const people: Person[] = p.people.map((x, j) => ({
    id: String(x.id ?? uid()),
    name: String(x.name ?? `Pessoa ${j + 1}`).slice(0, 40),
    color: typeof x.color === 'string' ? x.color : PERSON_COLORS[j % PERSON_COLORS.length],
    shift: String(x.shift ?? 'auto'),
    phase: Number.isFinite(x.phase) ? Number(x.phase) : -1,
    absences: Array.isArray(x.absences) ? x.absences : [],
  }));
  return { cfg, people };
}
