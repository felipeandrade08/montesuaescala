import { useEffect } from 'react';
import { DL, fmtDM } from '../engine/dates';
import type { Day, Schedule } from '../engine/types';
import { Avatar } from './Avatar';
import { Icon } from './ui';

/** Detalhe de um dia: quantos trabalham, o mínimo, quem faz o quê e quem está de folga. */
export function DaySheet({ sc, day, onClose, onHours }: { sc: Schedule; day: Day; onClose: () => void; onHours: () => void }) {
  const { shifts, plan } = sc;
  const roles = plan.cfg.roles;
  const multi = shifts.length > 1;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const off = plan.people.filter((_, i) => day.cells[i].s !== 'T');
  const need = day.need.reduce((a, b) => a + b, 0);
  return (
    <div className="sheet-scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="ds-t" onClick={(e) => e.stopPropagation()}>
        <span className="grab" aria-hidden="true" />
        <header className="modal-h">
          <h2 id="ds-t">{DL[day.wd].replace(/^./, (c) => c.toUpperCase())} {fmtDM(day.date)}</h2>
          <button type="button" className="x round" aria-label="Fechar" onClick={onClose}><Icon n="close" /></button>
        </header>
        {day.hol && <p className="hol-tag big">{day.hol.name}</p>}
        <p className={'ds-count' + (need && day.total < need ? ' bad' : '')}>
          <b>{day.total} trabalhando</b>{need ? ` · mínimo ${need}` : ''}
        </p>
        {shifts.map((s, k) => {
          const working = plan.people.map((p, i) => ({ p, c: day.cells[i] })).filter((x) => x.c.s === 'T' && x.c.shift === k);
          return (
            <section key={s.id} className="ds-sec">
              {multi && (
                <h3>
                  <i className="dot" style={{ background: s.color }} />
                  {s.name} <span className="mute">{s.start}–{s.end} · {working.length}{day.need[k] ? ` de ${day.need[k]}` : ''}</span>
                </h3>
              )}
              <p className="lab-caps">Quem faz o quê</p>
              <div className="ds-table">
                {roles.length ? (
                  roles.map((r, j) => {
                    const names = working.filter((x) => x.c.role === j).map((x) => x.p.name);
                    const low = r.min > 0 && working.length > 0 && names.length < r.min;
                    return (
                      <div key={r.id} className={'ds-row' + (low ? ' bad' : '')}>
                        <span>{r.name}</span>
                        <span>{names.length ? names.join(', ') : low ? 'Ninguém' : '—'}</span>
                      </div>
                    );
                  })
                ) : (
                  <div className="ds-row">
                    <span>{multi ? s.name : 'Trabalhando'}</span>
                    <span>{working.map((x) => x.p.name).join(', ') || 'Ninguém'}</span>
                  </div>
                )}
              </div>
            </section>
          );
        })}
        <p className="lab-caps">De folga</p>
        <div className="ds-off">
          {off.length ? off.map((p) => (
            <span key={p.id} className="chip-p"><Avatar id={p.id} color={p.color} size={24} />{p.name}</span>
          )) : <span className="mute">Ninguém</span>}
        </div>
        {!roles.length && <p className="mute small" style={{ marginTop: 12 }}>Cadastre as funções da equipe (balcão, caixa, chapa…) em Equipe para ver quem faz o quê.</p>}
        <button type="button" className="btn full" onClick={onHours}><Icon n="clock" size={16} /> Ver este dia nas 24 horas</button>
      </div>
    </div>
  );
}
