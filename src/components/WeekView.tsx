import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DL, DN, fmtDM, toISO, today } from '../engine/dates';
import { legalWeeklyLimit } from '../engine/law';
import { shiftLetter } from '../engine/shifts';
import type { Day, Schedule } from '../engine/types';
import { Avatar } from './Avatar';
import { cellName, cellStyle, inkOn, type MenuTarget } from './cells';
import { Icon } from './ui';

export function groupWeeks(sc: Schedule): { w: number; days: (Day | null)[] }[] {
  const map = new Map<number, (Day | null)[]>();
  for (const d of sc.days) {
    const row = map.get(d.w) ?? new Array(7).fill(null);
    row[d.wd] = d;
    map.set(d.w, row);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([w, days]) => ({ w, days }));
}

/** Texto curto que aparece dentro da célula. */
function CellBody({ sc, d, i }: { sc: Schedule; d: Day; i: number }) {
  const c = d.cells[i];
  if (c.s === 'T') {
    if (sc.shifts.length > 1) return <>{shiftLetter(sc.shifts[c.shift], sc.shifts)}</>;
    return <Icon n="check" size={18} />;
  }
  if (c.s === 'H') return <span className="tiny">FERIADO</span>;
  if (c.s === 'A') return <span className="tiny">{c.abs === 'ferias' ? 'FÉRIAS' : c.abs === 'atestado' ? 'ATEST.' : 'FORA'}</span>;
  return <span className="tiny">FOLGA</span>;
}

export function WeekView({ sc, week, setWeek, onCell, onDay, onWhats, onPdf, animKey, ovCount = 0, onClearOv }: { sc: Schedule; week: number; setWeek: (n: number) => void; onCell: (t: MenuTarget) => void; onDay: (d: Day) => void; onWhats: (w: number) => void; onPdf: () => void; animKey: string; ovCount?: number; onClearOv?: () => void }) {
  const weeks = useMemo(() => groupWeeks(sc), [sc]);
  const k = Math.min(Math.max(0, week), weeks.length - 1);
  const cur = weeks[k];
  const todayIso = toISO(today());
  const chips = useRef<HTMLDivElement>(null);
  const [mode, setModeState] = useState<'turno' | 'pessoa'>(() => {
    try {
      return localStorage.getItem('montesuaescala:semana') === 'pessoa' ? 'pessoa' : 'turno';
    } catch {
      return 'turno';
    }
  });
  const [only, setOnly] = useState(-1);
  const setMode = (m: 'turno' | 'pessoa') => {
    setModeState(m);
    try {
      localStorage.setItem('montesuaescala:semana', m);
    } catch {
      /* sem armazenamento */
    }
  };
  const multi = sc.shifts.length > 1;
  const roles = sc.plan.cfg.roles;

  useEffect(() => {
    const el = chips.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    const box = chips.current;
    if (el && box) {
      const delta = el.getBoundingClientRect().left - box.getBoundingClientRect().left - (box.clientWidth - el.clientWidth) / 2;
      box.scrollTo({ left: box.scrollLeft + delta, behavior: 'smooth' });
    }
  }, [k]);

  if (!cur) return null;
  const real = cur.days.filter(Boolean) as Day[];
  const missing = real.filter((d) => d.need.some((n, j) => n > 0 && d.cov[j] < n));
  const roleGaps = real.filter((d) => roles.some((r, j) => r.min > 0 && d.cov.some((c, s) => c > 0 && d.roleCov[s][j] < r.min)));
  const offs = sc.plan.people.map((_, i) => real.filter((d) => d.cells[i].s !== 'T').length);
  const sameOffs = real.length === 7 && offs.every((o) => o === offs[0]);
  const limit = sc.plan.cfg.weeklyHoursLimit < 0 ? legalWeeklyLimit(real[real.length - 1].iso) : sc.plan.cfg.weeklyHoursLimit;
  const bad = missing.length > 0 || roleGaps.length > 0;
  const byShift = multi && mode === 'turno';

  // turno principal de cada pessoa nesta semana (o que ela mais faz); sem trabalho, o turno base
  const mainShift = sc.plan.people.map((_, i) => {
    const cnt = new Array(sc.shifts.length).fill(0);
    real.forEach((d) => d.cells[i].s === 'T' && cnt[d.cells[i].shift]++);
    const best = cnt.indexOf(Math.max(...cnt));
    return Math.max(...cnt) > 0 ? best : sc.baseShift[i];
  });
  const groups = byShift
    ? sc.shifts.map((_, k) => ({ k, people: sc.plan.people.map((_, i) => i).filter((i) => mainShift[i] === k) })).filter((g) => g.people.length)
    : [{ k: -1, people: sc.plan.people.map((_, i) => i) }];

  const personRow = (i: number, k: number) => {
    const p = sc.plan.people[i];
    const sub = multi
      ? byShift
        ? roles.length && p.roles.length ? roles.filter((r) => p.roles.includes(r.id)).map((r) => r.name).join(', ') : ''
        : sc.shifts[sc.baseShift[i]]?.name
      : roles.length
        ? p.roles.length
          ? roles.filter((r) => p.roles.includes(r.id)).map((r) => r.name).join(', ')
          : 'Faz de tudo'
        : '';
    return (
      <Row key={p.id}>
        <div className="pill" style={{ background: p.color, color: inkOn(p.color) }} title={p.name}>
          <Avatar id={p.id} color={p.color} size={30} />
          <span>
            <b>{p.name}</b>
            {sub && <small>{sub}</small>}
          </span>
        </div>
        {cur.days.map((d, j) => {
          if (!d) return <span key={j} className="c N" />;
          const c = d.cells[i];
          const role = c.role !== undefined ? roles[c.role]?.name : '';
          // no modo por turno, quem está no próprio turno ganha o ✓; outro turno mostra a letra e a cor dele
          const same = byShift && c.s === 'T' && c.shift === k;
          return (
            <button
              key={j}
              type="button"
              className={`c ${c.s}${multi && !same ? ' m' : ''}${same ? ' own' : ''}${d.hol && c.s === 'T' ? ' hd' : ''}${c.ov ? ' ov' : ''}${j === 6 ? ' sun' : ''}`}
              style={{ ...(same ? { ['--sc' as string]: sc.shifts[k].color } : cellStyle(c, sc.shifts)), ['--i' as string]: i * 7 + j }}
              title={`${p.name} · ${DL[d.wd]} ${fmtDM(d.date)} · ${cellName(c, sc.shifts)}${role ? ' · ' + role : ''}`}
              aria-label={`${p.name}, ${DL[d.wd]} ${fmtDM(d.date)}: ${cellName(c, sc.shifts)}${role ? `, ${role}` : ''}${c.ov ? ' (ajuste manual)' : ''}`}
              onClick={(e) => onCell({ person: p, pi: i, day: d, rect: e.currentTarget.getBoundingClientRect() })}
            >
              {same ? <Icon n="check" size={18} /> : <CellBody sc={sc} d={d} i={i} />}
            </button>
          );
        })}
      </Row>
    );
  };

  const covRow = (k: number) => (
    <Fragment key={'cov' + k}>
      <div className="nm-foot">{k >= 0 ? `no turno / mínimo` : 'na escala / mínimo'}</div>
      {cur.days.map((d, j) => {
        if (!d) return <span key={j} />;
        const have = k >= 0 ? d.cov[k] : d.total;
        const need = k >= 0 ? d.need[k] : d.need.reduce((a, b) => a + b, 0);
        const low = k >= 0 ? need > 0 && have < need : d.need.some((n, s) => n > 0 && d.cov[s] < n);
        return (
          <button key={j} type="button" className={'covx' + (low ? ' low' : '') + (k >= 0 ? ' sh' : '')} onClick={() => onDay(d)} aria-label={`${have} de ${need} em ${fmtDM(d.date)}`}>
            <b>{have}</b>
            {need ? <span>/{need}</span> : null}
          </button>
        );
      })}
    </Fragment>
  );

  return (
    <div className="weekv">
      <div className="wchips" ref={chips} aria-label="Semanas">
        {weeks.map((w, i) => {
          const first = w.days.find(Boolean) as Day;
          const gap = (w.days.filter(Boolean) as Day[]).some((d) => d.need.some((n, j) => n > 0 && d.cov[j] < n));
          return (
            <button key={w.w} type="button" aria-pressed={i === k} onClick={() => setWeek(i)} className={gap ? 'has-gap' : ''}>
              <b>Sem. {i + 1}</b>
              <span>{fmtDM(first.date)}</span>
            </button>
          );
        })}
      </div>

      {multi && (
        <div className="seg-tabs vmode" role="group" aria-label="Organizar a semana">
          <button type="button" aria-pressed={mode === 'turno'} onClick={() => setMode('turno')}>Separar por turno</button>
          <button type="button" aria-pressed={mode === 'pessoa'} onClick={() => setMode('pessoa')}>Todos juntos</button>
        </div>
      )}

      {ovCount > 0 && onClearOv && (
        <p className="ovbar">
          <i className="ovdot" aria-hidden="true" />
          {ovCount} {ovCount === 1 ? 'ajuste manual' : 'ajustes manuais'} na escala
          <button type="button" className="link" onClick={onClearOv}>Desfazer todos</button>
        </p>
      )}

      <p className={'wstatus ' + (bad ? 'bad' : 'ok')}>
        <Icon n={bad ? 'alert' : 'check'} size={18} />
        <span>
          {missing.length
            ? `Falta gente: ${missing.map((d) => `${DN[d.wd].toLowerCase()} ${d.date.getDate()} (−${d.need.reduce((a, n, j) => a + Math.max(0, n - d.cov[j]), 0)})`).join(', ')}.`
            : roleGaps.length
              ? `Tudo coberto, mas falta função em ${roleGaps.map((d) => `${DN[d.wd].toLowerCase()} ${d.date.getDate()}`).join(', ')}.`
              : sameOffs
                ? `Tudo coberto, ${offs[0]} ${offs[0] === 1 ? 'folga' : 'folgas'} para cada um.`
                : 'Tudo coberto.'}
        </span>
      </p>

      {byShift && (
        <div className="shtabs" role="tablist" aria-label="Turnos">
          <button type="button" role="tab" aria-selected={only < 0} onClick={() => setOnly(-1)}>Todos os turnos</button>
          {groups.map((g) => (
            <button key={g.k} type="button" role="tab" aria-selected={only === g.k} onClick={() => setOnly(g.k)} style={{ ['--sc' as string]: sc.shifts[g.k].color }}>
              <i className="dot" style={{ background: sc.shifts[g.k].color }} />
              {sc.shifts[g.k].name}
            </button>
          ))}
        </div>
      )}

      {groups
        .filter((g) => !byShift || only < 0 || g.k === only)
        .map((g, gi) => (
          <article
            className={'wk' + (byShift ? ' wk-shift' : '')}
            key={`${cur.w}-${animKey}-${g.k}`}
            style={byShift ? { ['--sc' as string]: sc.shifts[g.k].color, animationDelay: `${gi * 80}ms` } : undefined}
          >
            {byShift && (
              <header className="shift-title">
                <i className="dot" style={{ background: sc.shifts[g.k].color }} />
                <h3>{sc.shifts[g.k].name}</h3>
                <span>{sc.shifts[g.k].start}–{sc.shifts[g.k].end}</span>
                <span className="sh-n">{g.people.length} {g.people.length === 1 ? 'pessoa' : 'pessoas'}</span>
              </header>
            )}
            <div className="g" role="grid" aria-label={`${byShift ? sc.shifts[g.k].name + ', s' : 'S'}emana de ${fmtDM(real[0].date)}`}>
              <span />
              {cur.days.map((d, j) => (
                <button
                  key={j}
                  type="button"
                  className={'dh' + (j === 6 ? ' sun' : j === 5 ? ' sat' : '') + (d?.iso === todayIso ? ' now' : '') + (d?.hol ? ' hol' : '')}
                  disabled={!d}
                  onClick={() => d && onDay(d)}
                  aria-label={d ? `Ver ${DL[d.wd]} ${fmtDM(d.date)}` : undefined}
                >
                  {j === 6 ? (
                    <svg className="sunic" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                      <circle cx="12" cy="12" r="4.5" fill="#f5b400" />
                      <g stroke="#f5b400" strokeWidth="2" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((x) => <line key={x} x1="12" y1="2.5" x2="12" y2="5" transform={`rotate(${x} 12 12)`} />)}</g>
                    </svg>
                  ) : (
                    <span>{DN[j]}</span>
                  )}
                  <b>{d ? d.date.getDate() : ''}</b>
                  {d?.hol && <em title={d.hol.name}>{d.hol.name}</em>}
                </button>
              ))}
              {g.people.map((i) => personRow(i, byShift ? g.k : -1))}
              {covRow(byShift ? g.k : -1)}
            </div>
          </article>
        ))}

      <p className="winfo">
        {fmtDM(real[0].date)} a {fmtDM(real[real.length - 1].date)}
        {limit > 0 && sc.plan.cfg.model !== '12x36' ? ` · até ${limit}h por semana` : ''} · toque no dia para ver quem faz o quê.
      </p>
      <div className="wactions">
        <button type="button" className="btn dark big" onClick={() => onWhats(cur.w)}><Icon n="copy" /> Mandar no WhatsApp</button>
        <button type="button" className="btn big" onClick={onPdf}><Icon n="down" /> PDF</button>
      </div>
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
