import { useMemo, useState } from 'react';
import { DN, fmtHours } from '../engine/dates';
import { makePeople } from '../engine/presets';
import { staffing } from '../engine/staffing';
import type { Issue, IssueType, Schedule } from '../engine/types';
import { personStats } from '../engine/validate';
import { generate } from '../engine/generate';
import { pointsBoard } from '../engine/points';
import { applySwap, suggestBalance } from '../engine/swap';
import type { Update } from '../store';
import { Avatar } from './Avatar';
import { Icon } from './ui';

const TYPE_LABEL: Record<IssueType, { title: string; why: string }> = {
  consecutive: { title: 'Muitos dias seguidos', why: 'O descanso semanal precisa vir até o 7º dia (CLT art. 67 e OJ 410 do TST).' },
  rest: { title: 'Pouco descanso entre jornadas', why: 'São 11 horas no mínimo entre o fim de uma jornada e o início da outra (CLT art. 66).' },
  sunday: { title: 'Domingos seguidos sem folga', why: 'A folga precisa cair no domingo de tempos em tempos, conforme a regra escolhida.' },
  hours: { title: 'Semana acima do limite de horas', why: 'Pela EC 141/2026, o limite é de 42 horas por semana a partir de 16/12/2026 e de 40 horas a partir de 16/12/2027 (antes, 44 horas).' },
  weekoff: { title: 'Semana com menos de 2 folgas', why: 'A EC 141/2026 garante dois dias de repouso por semana, um deles de preferência no domingo, a partir de 16/12/2026.' },
  daily: { title: 'Jornada diária acima de 8 horas', why: 'O limite diário segue em 8 horas. Na transição para 42h, só um acordo ou convenção coletiva pode ampliar a jornada do dia.' },
  role: { title: 'Função sem gente suficiente', why: 'Ninguém (ou menos gente que o mínimo) que saiba fazer essa função está trabalhando no dia.' },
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
  const st = staffing(sc.plan, sc.baseShift, reserve, sc);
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

/** Placar de justiça: fim de semana, feriado e noite valem mais pontos. */
export function PointsBoard({ sc, update, toast }: { sc: Schedule; update: Update; toast: (t: string) => void }) {
  const pts = useMemo(() => pointsBoard(sc), [sc]);
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState(false);
  const w = sc.plan.cfg.points;
  const max = Math.max(1, ...pts.map((p) => p.total));
  const avg = pts.reduce((a, p) => a + p.total, 0) / Math.max(1, pts.length);
  const spread = pts.length ? Math.max(...pts.map((p) => p.total)) - Math.min(...pts.map((p) => p.total)) : 0;
  const fair = spread <= Math.max(3, avg * 0.06);
  const order = sc.plan.people.map((p, i) => ({ p, i, v: pts[i] })).sort((a, b) => b.v.total - a.v.total);
  const multi = sc.shifts.length > 1;

  const balance = () => {
    setBusy(true);
    setTimeout(() => {
      let plan = sc.plan;
      let cur = sc;
      let n = 0;
      for (; n < 6; n++) {
        const sug = suggestBalance(plan, cur);
        if (!sug) break;
        plan = applySwap(plan, cur, sug.swap);
        cur = generate(plan);
      }
      setBusy(false);
      if (!n) {
        toast('Não achei troca que melhore o placar sem quebrar alguma regra.');
        return;
      }
      update(() => plan);
      toast(`${n} ${n === 1 ? 'troca feita' : 'trocas feitas'} para equilibrar o placar. Dá para desfazer.`);
    }, 30);
  };

  const setW = (k: keyof typeof w, v: number) => update((p) => ({ ...p, cfg: { ...p.cfg, points: { ...p.cfg.points, [k]: Math.max(0, Math.min(10, v)) } } }), 'pts' + k);

  return (
    <div className="points">
      <p className={'fair ' + (fair ? 'ok' : 'warn')}>
        <Icon n={fair ? 'check' : 'alert'} size={18} />
        {fair ? 'Rodízio equilibrado' : `Diferença de ${spread} pontos entre quem está mais e menos carregado`}
      </p>
      <div className="pts-rows">
        {order.map(({ p, v }) => (
          <div key={p.id} className="pts-row">
            <span className="nm"><Avatar id={p.id} color={p.color} size={26} />{p.name}</span>
            <div className="pts-bar">
              <i style={{ width: `${(v.total / max) * 100}%` }} />
              <em style={{ left: `${(avg / max) * 100}%` }} />
            </div>
            <span className="num pts-n">{v.total}</span>
            <span className="pts-d mute small">{v.saturdays} sáb · {v.sundays} dom · {v.holidays} fer{multi ? ` · ${v.nights} noites` : ''}</span>
          </div>
        ))}
      </div>
      {multi && sc.plan.cfg.shiftRotation === 'fixed' && Math.max(...pts.map((x) => x.nights)) - Math.min(...pts.map((x) => x.nights)) > 4 && (
        <div className="hint">
          <p>Quem está fixo na noite acumula mais pontos. Com o rodízio de turnos, todo mundo passa pela noite de tempos em tempos.</p>
          <button type="button" className="btn dark" onClick={() => { update((p) => ({ ...p, cfg: { ...p.cfg, shiftRotation: 'monthly' } })); toast('Rodízio mensal de turnos ligado.'); }}>Ligar rodízio mensal de turnos</button>
        </div>
      )}
      <p className="mute small">Dia útil vale {w.weekday}, sábado {w.saturday}, domingo {w.sunday}, feriado {w.holiday}{multi ? `, noite +${w.night}` : ''}. A linha marca a média.</p>
      <div className="row wrap">
        <button type="button" className="btn org" onClick={balance} disabled={busy || fair}>
          <Icon n="spark" size={16} /> {busy ? 'Equilibrando…' : 'Equilibrar com trocas'}
        </button>
        <button type="button" className="btn ghost" onClick={() => setEdit(!edit)} aria-expanded={edit}>Ajustar pesos</button>
      </div>
      {edit && (
        <div className="weights">
          {([['weekday', 'Dia útil'], ['saturday', 'Sábado'], ['sunday', 'Domingo'], ['holiday', 'Feriado'], ['night', 'Extra noite']] as const).map(([k, l]) => (
            <label key={k}>
              <span>{l}</span>
              <input type="number" min={0} max={10} value={w[k]} onChange={(e) => setW(k, Number(e.target.value) || 0)} />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** Quem cobre quem: marca as funções que cada pessoa sabe fazer. */
export function CoverMatrix({ sc, update }: { sc: Schedule; update: Update }) {
  const roles = sc.plan.cfg.roles;
  if (!roles.length) return <p className="mute">Cadastre as funções em Equipe (ex.: Balcão, Caixa, Chapa) para montar o quadro.</p>;
  const toggle = (pid: string, rid: string) =>
    update((p) => ({
      ...p,
      people: p.people.map((x) => {
        if (x.id !== pid) return x;
        const base = x.roles.length ? x.roles : roles.map((r) => r.id);
        const has = base.includes(rid);
        const next = has ? base.filter((id) => id !== rid) : [...base, rid];
        return { ...x, roles: next.length === roles.length ? [] : next };
      }),
    }));
  const holders = roles.map((r) => sc.plan.people.filter((x) => !x.roles.length || x.roles.includes(r.id)).length);
  return (
    <div className="scroll">
      <table className="tbl matrix">
        <thead>
          <tr>
            <th>Nome</th>
            {roles.map((r, j) => <th key={r.id} className={holders[j] <= r.min ? 'thin' : ''}>{r.name}<small>{holders[j]} {holders[j] === 1 ? 'pessoa' : 'pessoas'}</small></th>)}
          </tr>
        </thead>
        <tbody>
          {sc.plan.people.map((p) => (
            <tr key={p.id}>
              <td><span className="nm"><Avatar id={p.id} color={p.color} size={24} />{p.name}</span></td>
              {roles.map((r) => {
                const on = !p.roles.length || p.roles.includes(r.id);
                return (
                  <td key={r.id} className="mc">
                    <button type="button" aria-pressed={on} aria-label={`${p.name} ${on ? 'faz' : 'não faz'} ${r.name}`} onClick={() => toggle(p.id, r.id)}>
                      {on && <Icon n="check" size={16} />}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mute small">Toque para marcar ou desmarcar. Função com pouca gente fica em destaque: se essa pessoa folgar, ninguém cobre.</p>
    </div>
  );
}
