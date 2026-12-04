import { useMemo, useState } from 'react';
import { DN, fmtHours } from '../engine/dates';
import { makePeople } from '../engine/presets';
import { staffing } from '../engine/staffing';
import type { Issue, IssueType, Schedule } from '../engine/types';
import { personStats } from '../engine/validate';
import type { Update } from '../store';
import { Icon } from './ui';

const TYPE_LABEL: Record<IssueType, { title: string; why: string }> = {
  consecutive: { title: 'Muitos dias seguidos', why: 'O descanso semanal precisa vir até o 7º dia (CLT art. 67 e OJ 410 do TST).' },
  rest: { title: 'Pouco descanso entre jornadas', why: 'São 11 horas no mínimo entre o fim de uma jornada e o início da outra (CLT art. 66).' },
  sunday: { title: 'Domingos seguidos sem folga', why: 'A folga precisa cair no domingo de tempos em tempos, conforme a regra escolhida.' },
  hours: { title: 'Semana acima do limite de horas', why: 'A Constituição limita a jornada a 44 horas semanais (art. 7º, XIII).' },
  coverage: { title: 'Dias abaixo do mínimo', why: 'Menos gente do que o mínimo que você definiu para o dia ou turno.' },
};

export function Alerts({ issues }: { issues: Issue[] }) {
  const groups = useMemo(() => {
    const m = new Map<IssueType, Issue[]>();
    for (const x of issues) m.set(x.type, [...(m.get(x.type) ?? []), x]);
    return [...m.entries()];
  }, [issues]);
  if (!issues.length) {
    return (
      <div className="ok-state">
        <span className="ok-ic"><Icon n="check" size={26} /></span>
        <div>
          <b>Escala dentro das regras</b>
          <p className="mute">Ninguém passa do limite de dias seguidos, o descanso entre jornadas está garantido e todos os dias têm o mínimo de pessoas.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="alerts">
      {groups.map(([t, list]) => (
        <details key={t} className={'alert ' + list[0].severity}>
          <summary>
            <Icon n="alert" size={18} />
            <b>{TYPE_LABEL[t].title}</b>
            <span className="num pill">{list.length}</span>
          </summary>
          <p className="mute">{TYPE_LABEL[t].why}</p>
          <ul>
            {list.slice(0, 30).map((x, i) => <li key={i}>{x.msg}</li>)}
            {list.length > 30 && <li className="mute">e mais {list.length - 30}.</li>}
          </ul>
        </details>
      ))}
      <p className="mute small">Os alertas ajudam a montar a escala, mas não substituem a convenção coletiva da sua categoria nem a orientação de um contador ou advogado trabalhista.</p>
    </div>
  );
}

export function Fairness({ sc }: { sc: Schedule }) {
  const stats = useMemo(() => sc.plan.people.map((_, i) => personStats(sc, i)), [sc]);
  const maxW = Math.max(1, ...stats.map((s) => s.weekends));
  const multi = sc.shifts.length > 1;
  return (
    <div className="scroll">
      <table className="tbl">
        <thead>
          <tr>
            <th>Pessoa</th>
            <th className="r">Dias</th>
            <th className="r">Horas</th>
            <th className="r">Folgas</th>
            <th className="r">Domingos livres</th>
            <th className="r">Fins de semana livres</th>
            <th className="hide-s" />
            {multi && <th className="r">Noites</th>}
            <th className="r">Feriados trab.</th>
          </tr>
        </thead>
        <tbody>
          {sc.plan.people.map((p, i) => {
            const s = stats[i];
            return (
              <tr key={p.id}>
                <td><span className="nm"><i className="dot" style={{ background: p.color }} />{p.name}</span></td>
                <td className="r num">{s.work}</td>
                <td className="r num">{fmtHours(s.minutes)}</td>
                <td className="r num">{s.off}{s.absent ? ` +${s.absent}` : ''}</td>
                <td className="r num">{s.sundays}</td>
                <td className="r num">{s.weekends}</td>
                <td className="hide-s" style={{ width: '18%' }}><div className="bar"><i style={{ width: `${(s.weekends / maxW) * 100}%` }} /></div></td>
                {multi && <td className="r num">{s.nights}</td>}
                <td className="r num">{s.holidaysWorked}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Staffing({ sc, update }: { sc: Schedule; update: Update }) {
  const [reserve, setReserve] = useState(false);
  const st = staffing(sc.plan, sc.baseShift, reserve);
  const missing = Math.max(0, st.needed - st.have);
  return (
    <div className="staff">
      <p className="big num">
        {st.needed} <span>{st.needed === 1 ? 'pessoa necessária' : 'pessoas necessárias'}</span>
      </p>
      <p className="mute">
        Na {sc.plan.cfg.model === 'custom' ? `${sc.plan.cfg.customWork}x${sc.plan.cfg.customOff}` : sc.plan.cfg.model}, cada pessoa está na escala {Math.round(100 / st.ratio)}% dos dias, então cada vaga do mínimo pede {st.ratio.toFixed(2).replace('.', ',')} pessoas. Você tem <b>{st.have}</b>.
      </p>
      <div className="staff-rows">
        {st.lines.map((l) => (
          <div key={l.shiftId} className="staff-row">
            <span><i className="dot" style={{ background: l.color }} />{l.name}</span>
            <div className="bar thick">
              <i style={{ width: `${Math.min(100, (l.have / Math.max(1, l.needed, l.have)) * 100)}%`, background: l.have >= l.needed ? 'var(--ok)' : 'var(--org)' }} />
            </div>
            <span className="num">{l.have} de {l.needed}</span>
          </div>
        ))}
      </div>
      <label className="chk"><input type="checkbox" checked={reserve} onChange={(e) => setReserve(e.target.checked)} /> Reservar gente para cobrir férias</label>
      {missing > 0 && (
        <button type="button" className="btn org" onClick={() => update((p) => ({ ...p, people: [...p.people, ...makePeople(missing, p.people.length).map((x, k) => ({ ...x, name: `Vaga ${p.people.length + k + 1}` }))] }))}>
          <Icon n="plus" size={16} /> Criar {missing} {missing === 1 ? 'vaga' : 'vagas'} em aberto
        </button>
      )}
    </div>
  );
}

export function WeekdayCoverage({ sc }: { sc: Schedule }) {
  const { shifts, days } = sc;
  const avg = DN.map((_, wd) => {
    const ds = days.filter((d) => d.wd === wd);
    return shifts.map((_, j) => (ds.length ? ds.reduce((a, d) => a + d.cov[j], 0) / ds.length : 0));
  });
  const max = Math.max(1, ...avg.map((a) => a.reduce((x, y) => x + y, 0)), ...[shifts.reduce((a, s) => a + s.min, 0)]);
  const minTot = shifts.reduce((a, s) => a + s.min, 0);
  return (
    <div className="wdc">
      {avg.map((a, wd) => {
        const tot = a.reduce((x, y) => x + y, 0);
        const low = shifts.some((s, j) => s.min > 0 && a[j] < s.min);
        return (
          <div key={wd} className={'wdc-row' + (low ? ' low' : '')}>
            <span>{DN[wd]}</span>
            <div className="wdc-bar">
              {a.map((v, j) => <i key={j} style={{ width: `${(v / max) * 100}%`, background: shifts.length > 1 ? shifts[j].color : undefined }} />)}
              {minTot > 0 && <em style={{ left: `${(minTot / max) * 100}%` }} title={`Mínimo: ${minTot}`} />}
            </div>
            <span className="num">{tot.toFixed(1).replace('.', ',')}</span>
          </div>
        );
      })}
      {minTot > 0 && <p className="mute small">A linha marca o mínimo somado ({minTot} {minTot === 1 ? 'pessoa' : 'pessoas'}).</p>}
    </div>
  );
}
