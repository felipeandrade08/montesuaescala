import { useMemo } from 'react';
import { DN, fmtDM, fmtHours, MONTHS, toISO, today, weekday } from '../engine/dates';
import { download, toICS } from '../engine/export';
import type { Day, Schedule } from '../engine/types';
import { personStats } from '../engine/validate';
import { cellLabel, cellName, cellStyle, type MenuTarget } from './cells';
import { Icon } from './ui';

/** Escala de uma pessoa: calendário por mês, números e agenda para o celular. */
export function PersonView({ sc, pi, setPi, onCell }: { sc: Schedule; pi: number; setPi: (n: number) => void; onCell: (t: MenuTarget) => void }) {
  const people = sc.plan.people;
  const i = Math.min(Math.max(0, pi), people.length - 1);
  const p = people[i];
  const todayIso = toISO(today());
  const st = useMemo(() => personStats(sc, i, todayIso), [sc, i, todayIso]);

  const months = useMemo(() => {
    const m = new Map<string, Day[]>();
    for (const d of sc.days) {
      const k = `${d.date.getFullYear()}-${d.date.getMonth()}`;
      const arr = m.get(k) ?? [];
      arr.push(d);
      m.set(k, arr);
    }
    return [...m.values()];
  }, [sc]);

  if (!p) return <p className="mute">Adicione alguém na equipe.</p>;
  const shiftCount = sc.shifts.map((_, j) => sc.days.filter((d) => d.cells[i].s === 'T' && d.cells[i].shift === j).length);

  return (
    <div className="pview">
      <div className="pview-head">
        <select value={i} onChange={(e) => setPi(Number(e.target.value))} aria-label="Escolher pessoa">
          {people.map((x, k) => <option key={x.id} value={k}>{x.name}</option>)}
        </select>
        <button className="btn dark" type="button" onClick={() => download(`escala-${p.name.toLowerCase().replace(/\s+/g, '-')}.ics`, toICS(sc, [i]), 'text/calendar')}>
          <Icon n="cal" size={16} /> Agenda do celular (.ics)
        </button>
      </div>
      <div className="pstats">
        <div><b className="num">{st.work}</b><span>dias de trabalho</span></div>
        <div><b className="num">{fmtHours(st.minutes)}</b><span>no período</span></div>
        <div><b className="num">{st.off}</b><span>folgas</span></div>
        <div><b className="num">{st.sundays}</b><span>domingos livres</span></div>
        <div><b className="num">{st.holidaysWorked}</b><span>feriados trabalhados</span></div>
        {st.nextOff && <div><b className="num">{fmtDM(new Date(Number(st.nextOff.slice(0, 4)), Number(st.nextOff.slice(5, 7)) - 1, Number(st.nextOff.slice(8))))}</b><span>próxima folga</span></div>}
      </div>
      {sc.shifts.length > 1 && (
        <div className="shiftmix" aria-label="Dias por turno">
          {sc.shifts.map((s, j) => shiftCount[j] > 0 && (
            <span key={s.id} style={{ flexGrow: shiftCount[j], background: s.color, color: cellStyle({ s: 'T', shift: j, ov: false }, sc.shifts)?.color }}>{s.name} · {shiftCount[j]}</span>
          ))}
        </div>
      )}
      <div className="months">
        {months.map((ds) => {
          const first = ds[0].date;
          const lead = weekday(new Date(first.getFullYear(), first.getMonth(), 1));
          const byDate = new Map(ds.map((d) => [d.date.getDate(), d]));
          const total = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
          return (
            <section key={first.toISOString()} className="month">
              <h3>{MONTHS[first.getMonth()]} <span className="mute">{first.getFullYear()}</span></h3>
              <div className="mgrid">
                {DN.map((n) => <span key={n} className="mh">{n.charAt(0)}</span>)}
                {Array.from({ length: lead }, (_, k) => <span key={'l' + k} />)}
                {Array.from({ length: total }, (_, k) => {
                  const d = byDate.get(k + 1);
                  if (!d) return <span key={k} className="md out">{k + 1}</span>;
                  const c = d.cells[i];
                  return (
                    <button
                      key={k}
                      type="button"
                      className={`md c ${c.s}${d.iso === todayIso ? ' today' : ''}${c.ov ? ' ov' : ''}${d.hol ? ' hd' : ''}`}
                      style={cellStyle(c, sc.shifts)}
                      aria-label={`${fmtDM(d.date)}: ${cellName(c, sc.shifts)}`}
                      title={`${fmtDM(d.date)} · ${cellName(c, sc.shifts)}${d.hol ? ' · ' + d.hol.name : ''}`}
                      onClick={(e) => onCell({ person: p, pi: i, day: d, rect: e.currentTarget.getBoundingClientRect() })}
                    >
                      <span>{k + 1}</span>
                      <small>{cellLabel(c, sc.shifts)}</small>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
