import { useMemo, useState } from 'react';
import { addDays, fmtDM, fmtDMY, fmtHours, hm, parseISO, toISO } from '../engine/dates';
import { MODELS, patternPreview, phaseCount, phaseLabel } from '../engine/models';
import { DN } from '../engine/dates';
import { periodRange } from '../engine/period';
import { PERSON_COLORS, PRESETS, ROLE_COLORS, uid, withMin } from '../engine/presets';
import { crossesMidnight, SHIFT_COLORS, SHIFT_PRESETS, shiftSpan, shiftWork } from '../engine/shifts';
import type { AbsenceKind, Config, ModelId, Person, Plan, Schedule, Shift, ShiftRotation } from '../engine/types';
import type { Update } from '../store';
import { Icon, NumberField, Seg } from './ui';

interface Props {
  plan: Plan;
  sc: Schedule;
  update: Update;
  toast: (t: string) => void;
}

export function Sidebar({ plan, sc, update, toast }: Props) {
  const { cfg } = plan;
  const setCfg = (patch: Partial<Config>, coalesce?: string) => update((p) => ({ ...p, cfg: { ...p.cfg, ...patch } }), coalesce);
  const resetPhases = (p: Plan): Plan => ({ ...p, people: p.people.map((x) => ({ ...x, phase: -1 })) });

  return (
    <aside className="side">
      <BrandBox plan={plan} setCfg={setCfg} toast={toast} />

      <details className="box">
        <summary><h2>Modelos por tipo de negócio</h2></summary>
        <div className="presets">
          {PRESETS.map((pr) => (
            <button
              key={pr.id}
              className="preset"
              type="button"
              onClick={() => {
                update((cur) => {
                  const n = pr.build();
                  return { ...n, cfg: { ...n.cfg, brand: cur.cfg.brand, checklist: cur.cfg.checklist, points: cur.cfg.points } };
                });
                toast(`Modelo "${pr.label}" carregado. Dá pra desfazer.`);
              }}
            >
              <b>{pr.label}</b>
              <span>{pr.desc}</span>
            </button>
          ))}
        </div>
        <p className="desc">Carrega uma escala de exemplo para o seu tipo de negócio. Sua marca é mantida e dá para desfazer.</p>
      </details>

      <details className="box" open>
        <summary><h2>Modelo de escala</h2></summary>
        <div className="models">
          {MODELS.map((m) => {
            const pv = patternPreview({ model: m.id, customWork: cfg.customWork, customOff: cfg.customOff }, 12);
            return (
              <button key={m.id} type="button" className="model" aria-pressed={cfg.model === m.id} onClick={() => update((p) => resetPhases({ ...p, cfg: { ...p.cfg, model: m.id as ModelId, ...(m.id === '12x36' && !p.cfg.useShifts ? { single: { ...p.cfg.single, start: '07:00', end: '19:00' } } : {}) } }))}>
                <b>{m.id === 'custom' ? <>Livre <small>{cfg.customWork}x{cfg.customOff}</small></> : m.label}</b>
                <span className="strip">{pv.map((w, i) => <i key={i} className={w ? 'w' : 'o'} style={{ animationDelay: `${i * 30}ms` }} />)}</span>
              </button>
            );
          })}
        </div>
        <p className="desc">{MODELS.find((m) => m.id === cfg.model)?.desc}</p>
        {cfg.model === 'custom' && (
          <div className="two">
            <NumberField id="cw" label="Dias de trabalho" value={cfg.customWork} min={1} max={14} onChange={(v) => update((p) => resetPhases({ ...p, cfg: { ...p.cfg, customWork: v } }), 'cw')} />
            <NumberField id="co" label="Dias de folga" value={cfg.customOff} min={1} max={7} onChange={(v) => update((p) => resetPhases({ ...p, cfg: { ...p.cfg, customOff: v } }), 'co')} />
          </div>
        )}
        {(cfg.model === '5x2' || cfg.model === '6x1') && (
          <div className="f">
            <span className="lab">Folgas</span>
            <Seg label="Tipo de folga" accent value={cfg.rotate ? 'r' : 'f'} options={[{ v: 'f', label: 'Fixas' }, { v: 'r', label: 'Rotativas' }]} onChange={(v) => update((p) => resetPhases({ ...p, cfg: { ...p.cfg, rotate: v === 'r' } }))} />
            {cfg.model === '5x2' && (
              <Seg label="Dias de folga" value={cfg.splitOff ? 's' : 'j'} options={[{ v: 'j', label: 'Seguidas' }, { v: 's', label: 'Separadas' }]} onChange={(v) => update((p) => resetPhases({ ...p, cfg: { ...p.cfg, splitOff: v === 's' } }))} />
            )}
            {cfg.model === '5x2' && cfg.splitOff && <small>2 folgas por semana em dias diferentes, com pelo menos 1 dia de trabalho entre elas (ex.: Ter e Qui).</small>}
            <small>{cfg.rotate ? `As folgas mudam de dia a cada semana e caem no domingo ${cfg.sundayEveryWeeks ? `a cada ${Math.min(cfg.model === '5x2' ? 6 : 7, Math.max(2, cfg.sundayEveryWeeks))} semanas` : 'periodicamente'}.` : 'Cada pessoa folga sempre nos mesmos dias. Escolha os dias de cada um em Equipe.'}</small>
          </div>
        )}
      </details>

      <ShiftsBox plan={plan} update={update} setCfg={setCfg} />
      <RolesBox plan={plan} update={update} setCfg={setCfg} />

      <details className="box" open>
        <summary><h2>Período e regras</h2></summary>
        <div className="f">
          <span className="lab">Calcular</span>
          <Seg label="Tipo de período" value={cfg.period} options={[{ v: 'months', label: 'Mês inteiro' }, { v: 'weeks', label: 'Por semanas' }]} onChange={(v) => setCfg({ period: v as Config['period'] })} />
        </div>
        {cfg.period === 'months' ? (
          <>
            <div className="f">
              <label htmlFor="month">Mês de início</label>
              <input id="month" type="month" value={cfg.start.slice(0, 7)} onChange={(e) => e.target.value && setCfg({ start: `${e.target.value}-01` })} />
            </div>
            <NumberField id="months" label="Quantos meses" value={cfg.months} min={1} max={12} onChange={(v) => setCfg({ months: v }, 'months')} hint={`Do dia ${fmtDMY(periodRange(cfg).start)} ao dia ${fmtDMY(periodRange(cfg).end)}.`} />
          </>
        ) : (
          <>
            <div className="f">
              <label htmlFor="start">Data de início</label>
              <input id="start" type="date" value={cfg.start} onChange={(e) => e.target.value && setCfg({ start: e.target.value })} />
            </div>
            <div className="f">
              <label htmlFor="weeks">
                Duração: <b className="num">{cfg.weeks} {cfg.weeks === 1 ? 'semana' : 'semanas'}</b> <span className="mute">até {fmtDMY(addDays(parseISO(cfg.start), cfg.weeks * 7 - 1))}</span>
              </label>
              <input id="weeks" type="range" min={1} max={52} value={cfg.weeks} onChange={(e) => setCfg({ weeks: Number(e.target.value) }, 'weeks')} />
            </div>
          </>
        )}
        <label className="chk"><input type="checkbox" checked={cfg.holidayOff} onChange={(e) => setCfg({ holidayOff: e.target.checked })} /> Feriado é folga para todos</label>
        <label className="chk"><input type="checkbox" checked={cfg.includeOptional} onChange={(e) => setCfg({ includeOptional: e.target.checked })} /> Contar Carnaval e Corpus Christi como feriado</label>
        <div className="f">
          <span className="lab">Domingo de folga</span>
          <Seg label="Regra do domingo" value={String(cfg.sundayEveryWeeks === 3 ? 3 : cfg.sundayEveryWeeks === 7 ? 7 : cfg.sundayEveryWeeks === 0 ? 0 : 'x')} options={[{ v: '3', label: 'A cada 3 sem.' }, { v: '7', label: 'A cada 7 sem.' }, { v: '0', label: 'Sem regra' }]} onChange={(v) => update((p) => resetPhases({ ...p, cfg: { ...p.cfg, sundayEveryWeeks: Number(v) } }))} />
          <small>3 semanas é a regra do comércio (Lei 10.101/2000, art. 6º); 7 semanas é a regra geral das escalas de revezamento.</small>
        </div>
        <div className="two">
          <NumberField id="maxc" label="Máx. dias seguidos" value={cfg.maxConsecutive} min={0} max={14} onChange={(v) => setCfg({ maxConsecutive: v }, 'maxc')} />
          <NumberField id="rest" label="Descanso entre jornadas" value={cfg.minRestHours} min={0} max={24} suffix="h" onChange={(v) => setCfg({ minRestHours: v }, 'rest')} />
        </div>
        <div className="f">
          <span className="lab">Limite de horas por semana</span>
          <Seg label="Limite de horas" value={cfg.weeklyHoursLimit < 0 ? 'lei' : 'custom'} options={[{ v: 'lei', label: 'Pela lei (EC 141)' }, { v: 'custom', label: 'Personalizado' }]} onChange={(v) => setCfg({ weeklyHoursLimit: v === 'lei' ? -1 : 42 })} />
          {cfg.weeklyHoursLimit >= 0 ? (
            <NumberField id="wh" label="Horas por semana" value={cfg.weeklyHoursLimit} min={0} max={80} suffix="h" onChange={(v) => setCfg({ weeklyHoursLimit: v }, 'wh')} />
          ) : (
            <small>44h até 15/12/2026, 42h a partir de 16/12/2026 e 40h a partir de 16/12/2027 (dois meses após a publicação; algumas fontes contam a partir de 17/12).</small>
          )}
        </div>
        <div className="two">
          <NumberField id="mow" label="Folgas por semana" value={cfg.minOffPerWeek} min={0} max={3} onChange={(v) => setCfg({ minOffPerWeek: v }, 'mow')} />
          <NumberField id="mdh" label="Horas por dia" value={cfg.maxDailyHours} min={0} max={12} suffix="h" onChange={(v) => setCfg({ maxDailyHours: v }, 'mdh')} />
        </div>
        <small className="desc">Use 0 para desligar uma regra. A 12x36 tem regime próprio e não entra nos limites de semana e de dia.</small>
      </details>

      <TeamBox plan={plan} sc={sc} update={update} toast={toast} />
      <HolidaysBox plan={plan} sc={sc} setCfg={setCfg} />
    </aside>
  );
}

/* ---------- Turnos ---------- */

function ShiftsBox({ plan, update, setCfg }: { plan: Plan; update: Update; setCfg: (p: Partial<Config>, c?: string) => void }) {
  const { cfg } = plan;
  const setShift = (k: number, patch: Partial<Shift>, coalesce?: string) => update((p) => ({ ...p, cfg: { ...p.cfg, shifts: p.cfg.shifts.map((s, j) => (j === k ? { ...s, ...patch } : s)) } }), coalesce);
  const hoursPerDay = cfg.useShifts ? cfg.shifts : [{ start: cfg.single.start, end: cfg.single.end }];
  return (
    <details className="box" open>
      <summary><h2>Turnos</h2></summary>
      <Seg label="Turnos" value={cfg.useShifts ? 'on' : 'off'} options={[{ v: 'off', label: 'Expediente único' }, { v: 'on', label: 'Vários turnos' }]} onChange={(v) => update((p) => ({ ...p, cfg: { ...p.cfg, useShifts: v === 'on' }, people: p.people.map((x) => ({ ...x, phase: -1 })) }))} />
      <Clock24 shifts={cfg.useShifts ? cfg.shifts : [{ id: 'exp', name: 'Expediente', start: cfg.single.start, end: cfg.single.end, color: '#1f7fb8', min: 0 }]} />
      {!cfg.useShifts ? (
        <>
          <div className="two">
            <div className="f"><label htmlFor="ss">Entrada</label><input id="ss" type="time" value={cfg.single.start} onChange={(e) => setCfg({ single: { ...cfg.single, start: e.target.value || '08:00' } }, 'ss')} /></div>
            <div className="f"><label htmlFor="se">Saída</label><input id="se" type="time" value={cfg.single.end} onChange={(e) => setCfg({ single: { ...cfg.single, end: e.target.value || '17:00' } }, 'se')} /></div>
          </div>
          <p className="desc">{fmtHours(shiftWork(hoursPerDay[0]))} de trabalho por dia, descontado o intervalo.</p>
          <NumberField id="smin" label="Mínimo de pessoas por dia" value={cfg.single.min} min={0} max={200} onChange={(v) => setCfg({ single: { ...cfg.single, min: v } }, 'smin')} />
        </>
      ) : (
        <>
          <div className="row wrap">
            {Object.entries(SHIFT_PRESETS).map(([k, v]) => (
              <button key={k} type="button" className="chip" onClick={() => update((p) => ({ ...p, cfg: { ...p.cfg, shifts: withMin(k as keyof typeof SHIFT_PRESETS, Math.max(1, p.cfg.shifts[0]?.min ?? 2)) }, people: p.people.map((x) => ({ ...x, shift: 'auto', phase: -1 })) }))}>
                {v.label}
              </button>
            ))}
          </div>
          <ul className="shifts">
            {cfg.shifts.map((s, k) => (
              <li key={s.id}>
                <input className="sc" type="color" value={s.color} aria-label={`Cor do turno ${s.name}`} onChange={(e) => setShift(k, { color: e.target.value }, 'sc' + k)} />
                <input className="sn" type="text" value={s.name} aria-label="Nome do turno" maxLength={16} onChange={(e) => setShift(k, { name: e.target.value }, 'sn' + k)} />
                <button type="button" className="x sx" aria-label={`Remover turno ${s.name}`} disabled={cfg.shifts.length <= 1} onClick={() => update((p) => ({ ...p, cfg: { ...p.cfg, shifts: p.cfg.shifts.filter((_, j) => j !== k) }, people: p.people.map((x) => (x.shift === s.id ? { ...x, shift: 'auto' } : x)) }))}><Icon n="trash" size={16} /></button>
                <label className="sa">Início<input type="time" value={s.start} onChange={(e) => e.target.value && setShift(k, { start: e.target.value }, 'st' + k)} /></label>
                <label className="sb">Fim<input type="time" value={s.end} onChange={(e) => e.target.value && setShift(k, { end: e.target.value }, 'se' + k)} /></label>
                <label className="sm">Mínimo<input type="number" min={0} max={200} value={s.min} onChange={(e) => setShift(k, { min: Math.max(0, Number(e.target.value) || 0) }, 'sm' + k)} /></label>
                <small className="ss">{fmtHours(shiftSpan(s))} de turno, {fmtHours(shiftWork(s))} trabalhadas{crossesMidnight(s) ? ', vira a noite' : ''}</small>
              </li>
            ))}
          </ul>
          {cfg.shifts.length < 6 && (
            <button type="button" className="btn ghost" onClick={() => update((p) => ({ ...p, cfg: { ...p.cfg, shifts: [...p.cfg.shifts, { id: uid(), name: `Turno ${p.cfg.shifts.length + 1}`, start: '08:00', end: '16:00', color: SHIFT_COLORS[p.cfg.shifts.length % SHIFT_COLORS.length], min: 1 }] } }))}>
              <Icon n="plus" size={16} /> Adicionar turno
            </button>
          )}
          <div className="f" style={{ marginTop: 14 }}>
            <span className="lab">Rodízio de turnos</span>
            <Seg<ShiftRotation> label="Rodízio de turnos" value={cfg.shiftRotation} options={[{ v: 'fixed', label: 'Fixo' }, { v: 'weekly', label: 'Semanal' }, { v: 'biweekly', label: 'Quinzenal' }, { v: 'monthly', label: 'Mensal' }]} onChange={(v) => setCfg({ shiftRotation: v })} />
            <small>{cfg.shiftRotation === 'fixed' ? 'Cada pessoa fica sempre no mesmo turno.' : 'A equipe gira manhã → tarde → noite. A troca só acontece depois de uma folga, para garantir o descanso entre jornadas.'}</small>
          </div>
        </>
      )}
    </details>
  );
}

/** Régua de 24 horas mostrando onde cada turno cai e se sobra buraco sem ninguém. */
function Clock24({ shifts }: { shifts: Shift[] }) {
  const covered = new Array(96).fill(0);
  const segs: { left: number; width: number; s: Shift; row: number }[] = [];
  shifts.forEach((s, row) => {
    const a = hm(s.start);
    const span = shiftSpan(s);
    for (let m = 0; m < span; m += 15) covered[Math.floor(((a + m) % 1440) / 15)]++;
    if (a + span <= 1440) segs.push({ left: a / 14.4, width: span / 14.4, s, row });
    else {
      segs.push({ left: a / 14.4, width: (1440 - a) / 14.4, s, row });
      segs.push({ left: 0, width: (a + span - 1440) / 14.4, s, row });
    }
  });
  const gaps: string[] = [];
  let g = -1;
  for (let q = 0; q <= 96; q++) {
    const empty = q < 96 && covered[q] === 0;
    if (empty && g < 0) g = q;
    if (!empty && g >= 0) {
      gaps.push(`${String(Math.floor(g / 4)).padStart(2, '0')}h${g % 4 ? String((g % 4) * 15) : ''}–${String(Math.floor(q / 4)).padStart(2, '0')}h${q % 4 ? String((q % 4) * 15) : ''}`);
      g = -1;
    }
  }
  const rows = shifts.length;
  return (
    <div className="clock">
      <div className="clock-track" style={{ height: rows * 16 + 8 }}>
        {[0, 6, 12, 18, 24].map((h) => <span key={h} className="tick" style={{ left: `${(h / 24) * 100}%` }} />)}
        {segs.map((x, i) => (
          <i key={i} title={`${x.s.name} ${x.s.start}–${x.s.end}`} style={{ left: `${x.left}%`, width: `${x.width}%`, top: 4 + x.row * 16, background: x.s.color, animationDelay: `${i * 60}ms` }} />
        ))}
      </div>
      <div className="clock-labels"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>24h</span></div>
      <p className={'desc' + (gaps.length && shifts.length > 1 ? ' warn' : '')}>{shifts.length > 1 ? (gaps.length ? `Sem ninguém das ${gaps.join(', ')}.` : 'As 24 horas estão cobertas.') : `Funciona das ${shifts[0].start} às ${shifts[0].end}.`}</p>
    </div>
  );
}

/* ---------- Equipe ---------- */

function TeamBox({ plan, sc, update, toast }: Props) {
  const { cfg, people } = plan;
  const [name, setName] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [bulk, setBulk] = useState(false);
  const P = phaseCount(cfg);
  const multi = cfg.useShifts && cfg.shifts.length > 1;
  const setPerson = (id: string, patch: Partial<Person>, coalesce?: string) => update((p) => ({ ...p, people: p.people.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), coalesce);
  const addPeople = (names: string[]) => {
    const clean = names.map((n) => n.trim()).filter(Boolean).slice(0, 200);
    if (!clean.length) return;
    update((p) => ({ ...p, people: [...p.people, ...clean.map((n, k) => ({ id: uid(), name: n.slice(0, 40), color: PERSON_COLORS[(p.people.length + k) % PERSON_COLORS.length], shift: 'auto', phase: -1, absences: [], roles: [] }))] }));
    toast(clean.length === 1 ? `${clean[0]} entrou na equipe.` : `${clean.length} pessoas entraram na equipe.`);
  };
  return (
    <details className="box" open>
      <summary><h2>Equipe <span className="count">{people.length}</span></h2></summary>
      <ul className="team">
        {people.map((p, i) => (
          <li key={p.id}>
            <div className="trow">
              <input type="color" className="dotpick" value={p.color} aria-label={`Cor de ${p.name}`} onChange={(e) => setPerson(p.id, { color: e.target.value }, 'pc' + p.id)} />
              <input type="text" value={p.name} maxLength={40} aria-label="Nome" onChange={(e) => setPerson(p.id, { name: e.target.value }, 'pn' + p.id)} />
              <button type="button" className={'x' + (p.absences.length ? ' has' : '')} aria-expanded={open === p.id} aria-label={`Ausências de ${p.name}`} onClick={() => setOpen(open === p.id ? null : p.id)}>
                <Icon n="cal" size={16} />{p.absences.length > 0 && <em>{p.absences.length}</em>}
              </button>
              <button type="button" className="x" aria-label={`Remover ${p.name}`} onClick={() => update((pl) => ({ ...pl, people: pl.people.filter((x) => x.id !== p.id) }))}><Icon n="trash" size={16} /></button>
            </div>
            <div className="trow2">
              {multi && (
                <select value={cfg.shifts.some((s) => s.id === p.shift) ? p.shift : 'auto'} aria-label={`Turno de ${p.name}`} onChange={(e) => setPerson(p.id, { shift: e.target.value, phase: -1 })}>
                  <option value="auto">Turno: auto ({cfg.shifts[sc.baseShift[i]]?.name})</option>
                  {cfg.shifts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              )}
              <select value={p.phase >= 0 && p.phase < P ? p.phase : -1} aria-label={`Folga de ${p.name}`} onChange={(e) => setPerson(p.id, { phase: Number(e.target.value) })}>
                <option value={-1}>Folga: auto ({phaseLabel(cfg, sc.phase[i]).replace(/^Folga /, '')})</option>
                {Array.from({ length: P }, (_, k) => <option key={k} value={k}>{phaseLabel(cfg, k)}</option>)}
              </select>
            </div>
            {cfg.roles.length > 0 && (
              <div className="rchips" aria-label={`Funções de ${p.name}`}>
                {cfg.roles.map((r) => {
                  const on = !p.roles.length || p.roles.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      aria-pressed={on}
                      style={on ? { background: r.color, borderColor: r.color, color: '#fff' } : undefined}
                      onClick={() => {
                        const base = p.roles.length ? p.roles : cfg.roles.map((x) => x.id);
                        const next = on ? base.filter((id) => id !== r.id) : [...base, r.id];
                        setPerson(p.id, { roles: next.length === cfg.roles.length ? [] : next });
                      }}
                    >
                      {r.name}
                    </button>
                  );
                })}
              </div>
            )}
            {open === p.id && <Absences person={p} onChange={(abs) => setPerson(p.id, { absences: abs })} start={cfg.start} />}
          </li>
        ))}
      </ul>
      {!bulk ? (
        <form className="row" onSubmit={(e) => { e.preventDefault(); addPeople([name]); setName(''); }}>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do colaborador" maxLength={40} aria-label="Nome do novo colaborador" />
          <button className="btn dark" type="submit"><Icon n="plus" size={16} /> Adicionar</button>
        </form>
      ) : (
        <BulkAdd onAdd={(ns) => { addPeople(ns); setBulk(false); }} />
      )}
      <button type="button" className="link" onClick={() => setBulk(!bulk)}>{bulk ? 'Adicionar um por vez' : 'Colar uma lista de nomes'}</button>
    </details>
  );
}

function BulkAdd({ onAdd }: { onAdd: (names: string[]) => void }) {
  const [txt, setTxt] = useState('');
  return (
    <div className="f">
      <label htmlFor="bulk">Um nome por linha (ou separados por vírgula)</label>
      <textarea id="bulk" rows={5} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder={'Maria\nJosé\nAntônio'} />
      <button type="button" className="btn dark" onClick={() => onAdd(txt.split(/[\n,;]/))}>Adicionar todos</button>
    </div>
  );
}

const KINDS: { v: AbsenceKind; label: string }[] = [{ v: 'ferias', label: 'Férias' }, { v: 'atestado', label: 'Atestado' }, { v: 'outro', label: 'Outro' }];

function Absences({ person, onChange, start }: { person: Person; onChange: (a: Person['absences']) => void; start: string }) {
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(toISO(addDays(parseISO(start), 29)));
  const [kind, setKind] = useState<AbsenceKind>('ferias');
  return (
    <div className="abs">
      {person.absences.length === 0 && <p className="desc">Sem férias ou ausências marcadas.</p>}
      {person.absences.map((a) => (
        <div key={a.id} className="abs-row">
          <span className={'tag ' + a.kind}>{KINDS.find((k) => k.v === a.kind)?.label}</span>
          <span className="num">{fmtDM(parseISO(a.from))} a {fmtDM(parseISO(a.to))}</span>
          <button type="button" className="x" aria-label="Remover ausência" onClick={() => onChange(person.absences.filter((x) => x.id !== a.id))}><Icon n="close" size={14} /></button>
        </div>
      ))}
      <div className="abs-form">
        <select value={kind} onChange={(e) => setKind(e.target.value as AbsenceKind)} aria-label="Tipo de ausência">{KINDS.map((k) => <option key={k.v} value={k.v}>{k.label}</option>)}</select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="De" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Até" />
        <button type="button" className="btn dark" disabled={!from || !to || to < from} onClick={() => onChange([...person.absences, { id: uid(), from, to, kind }])}>Marcar</button>
      </div>
    </div>
  );
}

/* ---------- Feriados ---------- */

function HolidaysBox({ plan, sc, setCfg }: { plan: Plan; sc: Schedule; setCfg: (p: Partial<Config>) => void }) {
  const { cfg } = plan;
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const list = useMemo(() => sc.days.filter((d) => d.hol), [sc]);
  return (
    <details className="box">
      <summary><h2>Feriados <span className="count">{list.length}</span></h2></summary>
      <p className="desc">Os feriados nacionais entram sozinhos. Adicione os estaduais e municipais da sua cidade.</p>
      <ul className="hols">
        {list.map((d) => {
          const custom = cfg.customHolidays.some((h) => h.date === d.iso);
          return (
            <li key={d.iso}>
              <span className="num">{fmtDM(d.date)}</span>
              <span>{d.hol!.name}{d.hol!.optional ? ' (facultativo)' : ''}</span>
              {custom && <button type="button" className="x" aria-label={`Remover ${d.hol!.name}`} onClick={() => setCfg({ customHolidays: cfg.customHolidays.filter((h) => h.date !== d.iso) })}><Icon n="close" size={14} /></button>}
            </li>
          );
        })}
        {!list.length && <li className="mute">Nenhum feriado no período.</li>}
      </ul>
      <form className="hol-form" onSubmit={(e) => { e.preventDefault(); if (!date || !name.trim()) return; setCfg({ customHolidays: [...cfg.customHolidays.filter((h) => h.date !== date), { date, name: name.trim().slice(0, 40) }] }); setName(''); }}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Data do feriado" />
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Aniversário da cidade" aria-label="Nome do feriado" maxLength={40} />
        <button type="submit" className="btn dark">Adicionar</button>
      </form>
    </details>
  );
}

/* ---------- Sua empresa ---------- */

const BRAND_COLORS = ['#4fb3e8', '#1f7fb8', '#22a06b', '#e0457b', '#8b5cf6', '#ff7a1a', '#c99a06', '#10223a'];

/** Reduz a imagem para no máximo 256 px e devolve um data URL leve. */
function shrink(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 256 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('imagem'));
    };
    img.src = url;
  });
}

function BrandBox({ plan, setCfg, toast }: { plan: Plan; setCfg: (p: Partial<Config>, c?: string) => void; toast: (t: string) => void }) {
  const b = plan.cfg.brand;
  const set = (patch: Partial<Config['brand']>, c?: string) => setCfg({ brand: { ...b, ...patch } }, c);
  const [startOpen] = useState(!b.name);
  return (
    <details className="box" open={startOpen}>
      <summary><h2>Sua empresa</h2></summary>
      <div className="brand-row">
        <label className="logo-pick" style={{ background: b.logo ? 'var(--bg)' : b.color }} title="Trocar logo">
          {b.logo ? <img src={b.logo} alt="Logo da empresa" /> : <span>{(b.name || 'Logo').slice(0, 2).toUpperCase()}</span>}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                set({ logo: await shrink(f) });
              } catch {
                toast('Não consegui abrir essa imagem.');
              }
            }}
          />
        </label>
        <div className="f" style={{ marginTop: 0, flex: 1 }}>
          <label htmlFor="bname">Nome da empresa</label>
          <input id="bname" type="text" value={b.name} maxLength={48} placeholder="Ex.: Padaria Pão Quente" onChange={(e) => set({ name: e.target.value }, 'bname')} />
        </div>
      </div>
      {b.logo && <button type="button" className="link" onClick={() => set({ logo: '' })}>Remover logo</button>}
      <div className="f">
        <span className="lab">Cor da marca</span>
        <div className="swatches">
          {BRAND_COLORS.map((c) => (
            <button key={c} type="button" aria-label={`Cor ${c}`} aria-pressed={b.color === c} style={{ background: c }} onClick={() => set({ color: c })} />
          ))}
          <input type="color" value={b.color} aria-label="Outra cor" onChange={(e) => set({ color: e.target.value }, 'bcolor')} />
        </div>
      </div>
      <div className="f">
        <label htmlFor="bman">Responsável pela escala</label>
        <input id="bman" type="text" value={b.manager} maxLength={48} placeholder="Ex.: Carla, gerente" onChange={(e) => set({ manager: e.target.value }, 'bman')} />
      </div>
      <p className="desc">Aparecem no topo, na impressão, no aviso do mural e nas mensagens.</p>
    </details>
  );
}

/* ---------- Funções e movimento ---------- */

function RolesBox({ plan, update, setCfg }: { plan: Plan; update: Update; setCfg: (p: Partial<Config>, c?: string) => void }) {
  const { cfg } = plan;
  const [name, setName] = useState('');
  const setRole = (id: string, patch: Partial<Config['roles'][number]>, c?: string) => setCfg({ roles: cfg.roles.map((r) => (r.id === id ? { ...r, ...patch } : r)) }, c);
  const addRole = () => {
    const n = name.trim();
    if (!n) return;
    setCfg({ roles: [...cfg.roles, { id: uid(), name: n.slice(0, 24), min: 1, color: ROLE_COLORS[cfg.roles.length % ROLE_COLORS.length] }] });
    setName('');
  };
  return (
    <details className="box" open>
      <summary><h2>Funções e movimento</h2></summary>
      <p className="desc" style={{ marginTop: 0 }}>O que precisa ter gente todo dia. O app distribui as funções entre quem sabe fazer e avisa quando uma fica sem ninguém.</p>
      <ul className="roles">
        {cfg.roles.map((r) => (
          <li key={r.id}>
            <input type="color" value={r.color} aria-label={`Cor de ${r.name}`} onChange={(e) => setRole(r.id, { color: e.target.value }, 'rc' + r.id)} />
            <input type="text" value={r.name} maxLength={24} aria-label="Nome da função" onChange={(e) => setRole(r.id, { name: e.target.value }, 'rn' + r.id)} />
            <label className="mini"><span>Mín.</span><input type="number" min={0} max={50} value={r.min} aria-label={`Mínimo em ${r.name}`} onChange={(e) => setRole(r.id, { min: Math.max(0, Number(e.target.value) || 0) }, 'rm' + r.id)} /></label>
            <button type="button" className="x" aria-label={`Remover ${r.name}`} onClick={() => update((p) => ({ ...p, cfg: { ...p.cfg, roles: p.cfg.roles.filter((x) => x.id !== r.id) }, people: p.people.map((x) => ({ ...x, roles: x.roles.filter((id) => id !== r.id) })) }))}><Icon n="trash" size={16} /></button>
          </li>
        ))}
      </ul>
      <form className="row" onSubmit={(e) => { e.preventDefault(); addRole(); }}>
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Caixa, Balcão, Chapa" maxLength={24} aria-label="Nova função" />
        <button type="submit" className="btn dark"><Icon n="plus" size={16} /> Função</button>
      </form>
      <div className="f" style={{ marginTop: 16 }}>
        <span className="lab">Dias de mais movimento</span>
        <div className="daychips">
          {DN.map((n, wd) => (
            <button key={n} type="button" aria-pressed={cfg.peakDays.includes(wd)} onClick={() => setCfg({ peakDays: cfg.peakDays.includes(wd) ? cfg.peakDays.filter((x) => x !== wd) : [...cfg.peakDays, wd].sort() })}>{n}</button>
          ))}
        </div>
      </div>
      {cfg.peakDays.length > 0 && <NumberField id="pex" label={`Pessoas a mais nesses dias${cfg.useShifts && cfg.shifts.length > 1 ? ' (por turno)' : ''}`} value={cfg.peakExtra} min={0} max={20} onChange={(v) => setCfg({ peakExtra: v }, 'pex')} />}
    </details>
  );
}
