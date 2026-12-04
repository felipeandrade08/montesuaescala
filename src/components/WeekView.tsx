import { useMemo, type ReactNode } from 'react';
import { DL, DN, fmtDM, toISO, today } from '../engine/dates';
import type { Day, Schedule } from '../engine/types';
import { cellLabel, cellName, cellStyle, type MenuTarget } from './cells';
import { Icon } from './ui';

const PER_PAGE = 4;

export function groupWeeks(sc: Schedule): { w: number; days: (Day | null)[] }[] {
  const map = new Map<number, (Day | null)[]>();
  for (const d of sc.days) {
    const row = map.get(d.w) ?? new Array(7).fill(null);
    row[d.wd] = d;
    map.set(d.w, row);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([w, days]) => ({ w, days }));
}

export function WeekView({ sc, page, setPage, onCell, animKey }: { sc: Schedule; page: number; setPage: (p: number) => void; onCell: (t: MenuTarget) => void; animKey: string }) {
  const weeks = useMemo(() => groupWeeks(sc), [sc]);
  const pages = Math.max(1, Math.ceil(weeks.length / PER_PAGE));
  const pg = Math.min(page, pages - 1);
  const shown = weeks.slice(pg * PER_PAGE, pg * PER_PAGE + PER_PAGE);
  const todayIso = toISO(today());
  const todayWeek = weeks.findIndex((w) => w.days.some((d) => d?.iso === todayIso));
  const multi = sc.shifts.length > 1;

  return (
    <div>
      <div className="pager">
        <button className="btn icon" type="button" disabled={pg === 0} onClick={() => setPage(pg - 1)} aria-label="Semanas anteriores"><Icon n="left" /></button>
        <span className="num">Semanas {pg * PER_PAGE + 1}–{Math.min(weeks.length, pg * PER_PAGE + PER_PAGE)} de {weeks.length}</span>
        <button className="btn icon" type="button" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)} aria-label="Próximas semanas"><Icon n="right" /></button>
        {todayWeek >= 0 && Math.floor(todayWeek / PER_PAGE) !== pg && (
          <button className="btn ghost" type="button" onClick={() => setPage(Math.floor(todayWeek / PER_PAGE))}>Hoje</button>
        )}
      </div>
      <div className="weeks" key={`${pg}-${animKey}`}>
        {shown.map(({ w, days }, wi) => {
          const real = days.filter(Boolean) as Day[];
          return (
            <article className="wk" key={w} style={{ ['--w' as string]: wi }}>
              <header>
                <h3>Semana {weeks.findIndex((x) => x.w === w) + 1}</h3>
                <span className="mute">{fmtDM(real[0].date)} a {fmtDM(real[real.length - 1].date)}</span>
              </header>
              <div className="g" role="grid" aria-label={`Semana de ${fmtDM(real[0].date)}`}>
                <span />
                {days.map((d, k) => (
                  <div key={k} className={'dh' + (k > 4 ? ' we' : '') + (d?.iso === todayIso ? ' now' : '')}>
                    {DN[k]}
                    <b>{d ? d.date.getDate() : ''}</b>
                    {d?.hol && <span className="hol" title={d.hol.name}>{d.hol.name}</span>}
                  </div>
                ))}
                {sc.plan.people.map((p, i) => (
                  <Row key={p.id} name={p.name} color={p.color}>
                    {days.map((d, k) => {
                      if (!d) return <span key={k} className="c N" />;
                      const c = d.cells[i];
                      return (
                        <button
                          key={k}
                          type="button"
                          className={`c ${c.s}${d.hol && c.s === 'T' ? ' hd' : ''}${c.ov ? ' ov' : ''}`}
                          style={{ ...cellStyle(c, sc.shifts), ['--i' as string]: i * 7 + k }}
                          aria-label={`${p.name}, ${DL[d.wd]} ${fmtDM(d.date)}: ${cellName(c, sc.shifts)}${c.ov ? ' (ajuste manual)' : ''}`}
                          onClick={(e) => onCell({ person: p, pi: i, day: d, rect: e.currentTarget.getBoundingClientRect() })}
                        >
                          {cellLabel(c, sc.shifts)}
                        </button>
                      );
                    })}
                  </Row>
                ))}
                <div className="nm mute">Na escala</div>
                {days.map((d, k) => {
                  if (!d) return <span key={k} />;
                  if (!multi) {
                    const s = sc.shifts[0];
                    const low = s.min > 0 && d.cov[0] < s.min;
                    return (
                      <div key={k} className={'cov' + (low ? ' low' : '')}>
                        <span className="num">{d.cov[0]}</span>
                        <b><i style={{ width: `${Math.min(100, (d.cov[0] / Math.max(1, sc.plan.people.length)) * 100)}%` }} /></b>
                      </div>
                    );
                  }
                  return (
                    <div key={k} className="covm">
                      {sc.shifts.map((s, j) => (
                        <span key={s.id} className={s.min > 0 && d.cov[j] < s.min ? 'low' : ''} title={`${s.name}: ${d.cov[j]} de ${s.min}`}>
                          <i style={{ background: s.color }} />
                          {d.cov[j]}
                        </span>
                      ))}
                    </div>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function Row({ name, color, children }: { name: string; color: string; children: ReactNode }) {
  return (
    <>
      <div className="nm" title={name}>
        <i className="dot" style={{ background: color }} />
        <span>{name}</span>
      </div>
      {children}
    </>
  );
}
