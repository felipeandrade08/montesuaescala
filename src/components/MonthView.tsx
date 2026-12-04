import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { DN, fmtDM, fmtHours, MONTHS, toISO, today } from '../engine/dates';
import { shiftWork } from '../engine/shifts';
import type { Day, Schedule } from '../engine/types';
import { Avatar } from './Avatar';
import { cellLabel, type MenuTarget } from './cells';

interface Totals {
  work: number;
  off: number;
  absent: number;
  minutes: number;
  sundays: number;
  saturdays: number;
  holidays: number;
}

/** O mês inteiro: grade de todos os dias e o total de cada pessoa no mês. */
export function MonthView({ sc, onCell, onDay }: { sc: Schedule; onCell: (t: MenuTarget) => void; onDay: (d: Day) => void }) {
  const months = useMemo(() => {
    const m: { key: string; label: string; days: Day[] }[] = [];
    for (const d of sc.days) {
      const key = `${d.date.getFullYear()}-${d.date.getMonth()}`;
      const last = m[m.length - 1];
      if (last && last.key === key) last.days.push(d);
      else m.push({ key, label: `${MONTHS[d.date.getMonth()].replace(/^./, (c) => c.toUpperCase())} de ${d.date.getFullYear()}`, days: [d] });
    }
    return m;
  }, [sc]);
  const todayKey = `${today().getFullYear()}-${today().getMonth()}`;
  const [sel, setSel] = useState(() => Math.max(0, months.findIndex((m) => m.key === todayKey)));
  const k = Math.min(sel, months.length - 1);
  const month = months[k];
  const todayIso = toISO(today());
  const multi = sc.shifts.length > 1;

  const totals: Totals[] = useMemo(
    () =>
      sc.plan.people.map((_, i) => {
        const t: Totals = { work: 0, off: 0, absent: 0, minutes: 0, sundays: 0, saturdays: 0, holidays: 0 };
        for (const d of month?.days ?? []) {
          const c = d.cells[i];
          if (c.s === 'T') {
            t.work++;
            t.minutes += shiftWork(sc.shifts[c.shift]);
            if (d.hol) t.holidays++;
          } else if (c.s === 'A') t.absent++;
          else {
            t.off++;
            if (d.wd === 6) t.sundays++;
            if (d.wd === 5) t.saturdays++;
          }
        }
        return t;
      }),
    [sc, month],
  );
  if (!month) return null;
  const team = totals.reduce((a, t) => ({ work: a.work + t.work, off: a.off + t.off, minutes: a.minutes + t.minutes }), { work: 0, off: 0, minutes: 0 });
  const gaps = month.days.filter((d) => d.need.some((n, j) => n > 0 && d.cov[j] < n));
  const full = month.days.length === new Date(month.days[0].date.getFullYear(), month.days[0].date.getMonth() + 1, 0).getDate();

  return (
    <div className="monthv">
      {months.length > 1 && (
        <div className="wchips">
          {months.map((m, i) => (
            <button key={m.key} type="button" aria-pressed={i === k} onClick={() => setSel(i)}>
              <b style={{ textTransform: 'capitalize' }}>{MONTHS[m.days[0].date.getMonth()].slice(0, 3)}</b>
              <span>{m.days[0].date.getFullYear()}</span>
            </button>
          ))}
        </div>
      )}

      <div className="m-sum">
        <h3>{month.label}</h3>
        <p className="mute">
          {fmtDM(month.days[0].date)} a {fmtDM(month.days[month.days.length - 1].date)} · {month.days.length} dias{full ? '' : ' (o período não cobre o mês todo)'}
        </p>
        <div className="m-kpis">
          <div><b className="num">{team.work}</b><span>dias de trabalho na equipe</span></div>
          <div><b className="num">{team.off}</b><span>folgas no mês</span></div>
          <div><b className="num">{fmtHours(team.minutes)}</b><span>horas da equipe</span></div>
          <div className={gaps.length ? 'bad' : 'ok'}><b className="num">{gaps.length}</b><span>{gaps.length === 1 ? 'dia com falta de gente' : 'dias com falta de gente'}</span></div>
        </div>
      </div>

      <section className="ins m-table">
        <h3>Total de cada pessoa no mês</h3>
        <div className="scroll">
          <table className="tbl">
            <thead>
              <tr>
                <th>Pessoa</th>
                <th className="r">Dias</th>
                <th className="r">Horas</th>
                <th className="r">Folgas</th>
                <th className="r">Sáb. livres</th>
                <th className="r">Dom. livres</th>
                <th className="r">Feriados trab.</th>
              </tr>
            </thead>
            <tbody>
              {sc.plan.people.map((p, i) => (
                <tr key={p.id}>
                  <td><span className="nm"><Avatar id={p.id} color={p.color} size={24} />{p.name}</span></td>
                  <td className="r num">{totals[i].work}</td>
                  <td className="r num">{fmtHours(totals[i].minutes)}</td>
                  <td className="r num">{totals[i].off}{totals[i].absent ? <small className="mute"> +{totals[i].absent} fora</small> : null}</td>
                  <td className="r num">{totals[i].saturdays}</td>
                  <td className="r num">{totals[i].sundays}</td>
                  <td className="r num">{totals[i].holidays}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="ins">
        <h3>O mês dia a dia</h3>
        <p className="mute small">Arraste para o lado. Toque num dia para ajustar; toque no número do dia para ver quem faz o quê.</p>
        <div className="tl-wrap">
          <div className="tl mgridx" style={{ ['--cols' as string]: month.days.length } as CSSProperties}>
            <div className="tl-name tl-corner" />
            {month.days.map((d) => (
              <button key={d.iso} type="button" className={'tl-day mday' + (d.wd > 4 ? ' we' : '') + (d.hol ? ' hol' : '') + (d.iso === todayIso ? ' now' : '')} title={d.hol?.name} onClick={() => onDay(d)}>
                <small>{DN[d.wd].charAt(0)}</small>
                {d.date.getDate()}
              </button>
            ))}
            {sc.plan.people.map((p, i) => (
              <Row key={p.id}>
                <div className="tl-name" title={p.name}><i className="dot" style={{ background: p.color }} />{p.name}</div>
                {month.days.map((d) => {
                  const c = d.cells[i];
                  return (
                    <button
                      key={d.iso}
                      type="button"
                      className={`tc mc2 ${c.s}${c.ov ? ' ov' : ''}`}
                      style={{ background: c.s === 'T' && multi ? sc.shifts[c.shift].color : undefined, color: c.s === 'T' && multi ? '#fff' : undefined }}
                      title={`${p.name} · ${fmtDM(d.date)}`}
                      onClick={(e) => onCell({ person: p, pi: i, day: d, rect: e.currentTarget.getBoundingClientRect() })}
                    >
                      {c.s === 'T' ? (multi ? cellLabel(c, sc.shifts) : '') : c.s === 'F' ? 'F' : cellLabel(c, sc.shifts).charAt(0)}
                    </button>
                  );
                })}
              </Row>
            ))}
            <div className="tl-name mute">Na escala</div>
            {month.days.map((d) => {
              const low = d.need.some((n, j) => n > 0 && d.cov[j] < n);
              return <div key={d.iso} className={'tl-cov' + (low ? ' low' : '')}>{d.total}</div>;
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
