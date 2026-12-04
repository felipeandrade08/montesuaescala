import { Fragment, type CSSProperties } from 'react';
import { DN, fmtDM, MONTHS, toISO, today } from '../engine/dates';
import type { Schedule } from '../engine/types';
import { cellLabel, type MenuTarget } from './cells';

/** Visão geral: o período inteiro numa só faixa, uma linha por pessoa. */
export function Timeline({ sc, onCell, animKey }: { sc: Schedule; onCell: (t: MenuTarget) => void; animKey: string }) {
  const { days, shifts } = sc;
  const multi = shifts.length > 1;
  const todayIso = toISO(today());
  const months: { label: string; span: number }[] = [];
  for (const d of days) {
    const label = `${MONTHS[d.date.getMonth()]} ${d.date.getFullYear()}`;
    const last = months[months.length - 1];
    if (last && last.label === label) last.span++;
    else months.push({ label, span: 1 });
  }
  const style = { ['--cols' as string]: days.length } as CSSProperties;
  const lowDay = (k: number) => shifts.some((s, j) => s.min > 0 && days[k].cov[j] < s.min);

  return (
    <div className="tl-wrap">
      <div
        className="tl"
        key={animKey}
        style={style}
        onClick={(e) => {
          const t = (e.target as HTMLElement).closest<HTMLElement>('[data-p]');
          if (!t) return;
          const pi = Number(t.dataset.p);
          const d = days[Number(t.dataset.d)];
          onCell({ person: sc.plan.people[pi], pi, day: d, rect: t.getBoundingClientRect() });
        }}
      >
        <div className="tl-name tl-corner" />
        {months.map((m, i) => (
          <div key={i} className="tl-month" style={{ gridColumn: `span ${m.span}` }}>
            <span>{m.span >= 5 ? m.label : ''}</span>
          </div>
        ))}
        <div className="tl-name tl-corner" />
        {days.map((d) => (
          <div key={d.iso} className={'tl-day' + (d.wd > 4 ? ' we' : '') + (d.hol ? ' hol' : '') + (d.iso === todayIso ? ' now' : '')} title={`${DN[d.wd]} ${fmtDM(d.date)}${d.hol ? ' · ' + d.hol.name : ''}`}>
            {d.date.getDate()}
          </div>
        ))}
        {sc.plan.people.map((p, i) => (
          <Fragment key={p.id}>
            <div className="tl-name" title={p.name}>
              <i className="dot" style={{ background: p.color }} />
              {p.name}
            </div>
            {days.map((d, k) => {
              const c = d.cells[i];
              const bg = c.s === 'T' && multi ? shifts[c.shift].color : undefined;
              return (
                <i
                  key={k}
                  data-p={i}
                  data-d={k}
                  className={`tc ${c.s}${c.ov ? ' ov' : ''}`}
                  style={{ background: bg, animationDelay: `${Math.min(k, 120) * 6}ms` }}
                  title={`${p.name} · ${DN[d.wd]} ${fmtDM(d.date)} · ${cellLabel(c, shifts)}`}
                />
              );
            })}
          </Fragment>
        ))}
        <div className="tl-name mute">Na escala</div>
        {days.map((d, k) => (
          <div key={k} className={'tl-cov' + (lowDay(k) ? ' low' : '')} title={`${fmtDM(d.date)}: ${d.total} pessoas`}>
            {d.total}
          </div>
        ))}
      </div>
    </div>
  );
}

