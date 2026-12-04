import { useMemo } from 'react';
import { DL, fmtDM, hm, toISO, today } from '../engine/dates';
import { shiftSpan } from '../engine/shifts';
import type { Schedule } from '../engine/types';
import { inkOn } from './cells';
import { Icon } from './ui';

/** Um dia nas 24 horas: quem está em cada turno e quantas pessoas há em cada hora. */
export function DayView({ sc, dayIdx, setDayIdx }: { sc: Schedule; dayIdx: number; setDayIdx: (n: number) => void }) {
  const { days, shifts, plan } = sc;
  const k = Math.min(Math.max(0, dayIdx), days.length - 1);
  const day = days[k];
  const prev = k > 0 ? days[k - 1] : null;
  const isToday = day.iso === toISO(today());
  const nowH = new Date().getHours() + new Date().getMinutes() / 60;

  const hours = useMemo(() => {
    const out = Array.from({ length: 24 }, () => new Array(shifts.length).fill(0));
    const add = (dd: typeof day, offset: number) => {
      dd.cells.forEach((c) => {
        if (c.s !== 'T') return;
        const s = shifts[c.shift];
        const a = hm(s.start) + offset;
        const b = a + shiftSpan(s);
        for (let h = 0; h < 24; h++) {
          const mid = h * 60 + 30;
          if (mid >= a && mid < b) out[h][c.shift]++;
        }
      });
    };
    if (prev) add(prev, -1440);
    add(day, 0);
    return out;
  }, [day, prev, shifts]);

  const peak = Math.max(1, ...hours.map((h) => h.reduce((a, b) => a + b, 0)));
  const off = plan.people.filter((_, i) => day.cells[i].s !== 'T');

  return (
    <div className="dayv">
      <div className="pager">
        <button className="btn icon" type="button" disabled={k === 0} onClick={() => setDayIdx(k - 1)} aria-label="Dia anterior"><Icon n="left" /></button>
        <select value={k} onChange={(e) => setDayIdx(Number(e.target.value))} aria-label="Escolher dia">
          {days.map((d, i) => <option key={d.iso} value={i}>{DL[d.wd]}, {fmtDM(d.date)}{d.hol ? ` · ${d.hol.name}` : ''}</option>)}
        </select>
        <button className="btn icon" type="button" disabled={k >= days.length - 1} onClick={() => setDayIdx(k + 1)} aria-label="Próximo dia"><Icon n="right" /></button>
      </div>

      <div className="hours" key={day.iso} role="img" aria-label={`Pessoas por hora em ${fmtDM(day.date)}`}>
        <div className="hours-bars">
          {hours.map((h, i) => {
            const tot = h.reduce((a, b) => a + b, 0);
            return (
              <div key={i} className="hb" style={{ ['--d' as string]: `${i * 18}ms` }} title={`${String(i).padStart(2, '0')}h: ${tot} ${tot === 1 ? 'pessoa' : 'pessoas'}`}>
                <span className="hb-n num">{tot || ''}</span>
                <div className="hb-col" style={{ height: `${(tot / peak) * 100}%` }}>
                  {h.map((n, j) => n > 0 && <i key={j} style={{ flexGrow: n, background: shifts[j].color }} />)}
                </div>
              </div>
            );
          })}
          {isToday && <span className="nowline" style={{ left: `${(nowH / 24) * 100}%` }}><em>agora</em></span>}
        </div>
        <div className="hours-axis">{[0, 3, 6, 9, 12, 15, 18, 21, 24].map((h) => <span key={h} style={{ left: `${(h / 24) * 100}%` }}>{h}h</span>)}</div>
      </div>

      <div className="bands">
        {shifts.map((s, j) => {
          const a = hm(s.start);
          const span = shiftSpan(s);
          const names = plan.people.map((p, i) => ({ p, c: day.cells[i] })).filter((x) => x.c.s === 'T' && x.c.shift === j);
          const low = s.min > 0 && names.length < s.min;
          const segs = a + span <= 1440 ? [[a, span]] : [[a, 1440 - a], [0, a + span - 1440]];
          return (
            <section key={s.id} className={'band-row' + (low ? ' low' : '')}>
              <header>
                <b><i className="dot" style={{ background: s.color }} />{s.name}</b>
                <span className="num mute">{s.start}–{s.end}</span>
                <span className={'num pill' + (low ? ' bad' : '')}>{names.length}{s.min ? ` de ${s.min}` : ''}</span>
              </header>
              <div className="band-track">
                {segs.map(([x, w], i) => <i key={i} style={{ left: `${(x / 1440) * 100}%`, width: `${(w / 1440) * 100}%`, background: s.color }} />)}
              </div>
              <div className="who">
                {names.length ? names.map(({ p, c }) => (
                  <span key={p.id} className={'who-chip' + (c.ov ? ' ov' : '')} style={{ background: s.color, color: inkOn(s.color) }}>{p.name}</span>
                )) : <span className="mute">Ninguém escalado.</span>}
              </div>
            </section>
          );
        })}
      </div>
      <p className="mute offline">
        <b>De folga ou fora:</b> {off.length ? off.map((p) => p.name).join(', ') : 'ninguém'}.
      </p>
    </div>
  );
}
