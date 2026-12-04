import { useEffect, useMemo, useRef, useState } from 'react';
import { DL, DN, fmtDM, parseISO } from '../engine/dates';
import { generate } from '../engine/generate';
import { applyMove, applySwap, checkMove, moveOptions, normalizeMove, normalizeSwap, swapOptions, type Swap } from '../engine/swap';
import type { Plan, Schedule } from '../engine/types';
import { validate } from '../engine/validate';
import { Icon } from './ui';

const fmt = (iso: string) => {
  const d = parseISO(iso);
  return `${DN[(d.getDay() + 6) % 7]} ${fmtDM(d)}`;
};

export function swapText(plan: Plan, s: Swap): string {
  const a = plan.people.find((p) => p.id === s.a)?.name ?? '';
  const b = plan.people.find((p) => p.id === s.b)?.name ?? '';
  const empresa = plan.cfg.brand.name ? ` · ${plan.cfg.brand.name}` : '';
  return [
    `*Troca de folga${empresa}*`,
    '',
    `${a} folga ${DL[(parseISO(s.d1).getDay() + 6) % 7]} ${fmtDM(parseISO(s.d1))} e trabalha ${DL[(parseISO(s.d2).getDay() + 6) % 7]} ${fmtDM(parseISO(s.d2))}.`,
    `${b} trabalha ${DL[(parseISO(s.d1).getDay() + 6) % 7]} ${fmtDM(parseISO(s.d1))} e folga ${DL[(parseISO(s.d2).getDay() + 6) % 7]} ${fmtDM(parseISO(s.d2))}.`,
    '',
    'Cada um continua com o mesmo número de dias de trabalho.',
  ].join('\n');
}

/** Troca de folga entre duas pessoas, com conferência das regras antes de confirmar. */
export function SwapDialog({ sc, start, onApply, onMove, onClose }: { sc: Schedule; start: { aId: string; iso: string }; onApply: (plan: Plan, swap: Swap) => void; onMove: (plan: Plan, text: string) => void; onClose: () => void }) {
  const plan = sc.plan;
  const [mode, setMode] = useState<'move' | 'swap'>('move');
  const opts = useMemo(() => swapOptions(sc, start.aId, start.iso), [sc, start]);
  const [bId, setB] = useState(opts[0]?.b ?? '');
  const other = opts.find((o) => o.b === bId)?.other ?? [];
  const [otherIso, setOther] = useState(other[0] ?? '');
  const ref = useRef<HTMLDivElement>(null);
  const a = plan.people.find((p) => p.id === start.aId)!;
  const ia = plan.people.indexOf(a);
  const aWorks = sc.days.find((d) => d.iso === start.iso)?.cells[ia].s === 'T';

  useEffect(() => {
    const o = opts.find((x) => x.b === bId)?.other ?? [];
    if (!o.includes(otherIso)) setOther(o.sort((x, y) => Math.abs(parseISO(x).getTime() - parseISO(start.iso).getTime()) - Math.abs(parseISO(y).getTime() - parseISO(start.iso).getTime()))[0] ?? '');
  }, [bId, opts, otherIso, start.iso]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector<HTMLElement>('select,button')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const swap = bId && otherIso ? normalizeSwap(sc, start.aId, start.iso, bId, otherIso) : null;
  const check = useMemo(() => {
    if (!swap) return null;
    const before = validate(sc).filter((x) => x.type !== 'coverage').length;
    const next = applySwap(plan, sc, swap);
    const after = validate(generate(next)).filter((x) => x.type !== 'coverage').length;
    return { next, worse: after > before };
  }, [swap?.a, swap?.b, swap?.d1, swap?.d2, plan, sc]); // eslint-disable-line react-hooks/exhaustive-deps

  const b = plan.people.find((p) => p.id === bId);
  return (
    <div className="modal-scrim" onClick={onClose}>
      <div className="modal" ref={ref} role="dialog" aria-modal="true" aria-labelledby="swap-t" onClick={(e) => e.stopPropagation()}>
        <header className="modal-h">
          <h2 id="swap-t">Trocar folga</h2>
          <button type="button" className="x" aria-label="Fechar" onClick={onClose}><Icon n="close" /></button>
        </header>
        <p className="mute">
          <b style={{ color: 'var(--ink)' }}>{a.name}</b> {aWorks ? 'trabalha' : 'folga'} em <b style={{ color: 'var(--ink)' }}>{fmt(start.iso)}</b>.
        </p>
        <div className="seg-tabs">
          <button type="button" aria-pressed={mode === 'move'} onClick={() => setMode('move')}>Mudar o dia da folga</button>
          <button type="button" aria-pressed={mode === 'swap'} onClick={() => setMode('swap')}>Trocar com um colega</button>
        </div>
        {mode === 'move' ? (
          <MovePane sc={sc} aId={start.aId} iso={start.iso} aWorks={aWorks} onDone={onMove} onClose={onClose} />
        ) : !opts.length ? (
          <p className="empty-note">Ninguém está em situação oposta perto dessa data para fazer a troca.</p>
        ) : (
          <>
            <div className="f">
              <label htmlFor="sw-b">Trocar com</label>
              <select id="sw-b" value={bId} onChange={(e) => setB(e.target.value)}>
                {opts.map((o) => <option key={o.b} value={o.b}>{plan.people.find((p) => p.id === o.b)?.name}</option>)}
              </select>
            </div>
            <div className="f">
              <label htmlFor="sw-d">{aWorks ? `${a.name} trabalha em troca no dia` : `${a.name} folga em troca no dia`}</label>
              <select id="sw-d" value={otherIso} onChange={(e) => setOther(e.target.value)}>
                {other.map((iso) => <option key={iso} value={iso}>{fmt(iso)}</option>)}
              </select>
            </div>
            {swap && b && (
              <div className="swap-card">
                <div><span className="dot" style={{ background: a.color }} /><b>{a.name}</b> folga {fmt(swap.d1)} e trabalha {fmt(swap.d2)}</div>
                <div><span className="dot" style={{ background: b.color }} /><b>{b.name}</b> trabalha {fmt(swap.d1)} e folga {fmt(swap.d2)}</div>
              </div>
            )}
            {check?.worse && <p className="warn-note"><Icon n="alert" size={16} /> Essa troca cria um alerta de regra (dias seguidos, descanso ou domingo). Dá para confirmar mesmo assim.</p>}
            <div className="modal-actions">
              <button type="button" className="btn" onClick={onClose}>Cancelar</button>
              <button type="button" className="btn org" disabled={!swap || !check} onClick={() => swap && check && onApply(check.next, swap)}>Confirmar troca</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function MovePane({ sc, aId, iso, aWorks, onDone, onClose }: { sc: Schedule; aId: string; iso: string; aWorks: boolean; onDone: (plan: Plan, text: string) => void; onClose: () => void }) {
  const opts = useMemo(() => moveOptions(sc, aId, iso), [sc, aId, iso]);
  const [other, setOther] = useState(opts[0] ?? '');
  const [useFix, setUseFix] = useState(true);
  const a = sc.plan.people.find((p) => p.id === aId)!;
  if (!opts.length) return <p className="empty-note">Não há outro dia nesta semana para mudar a folga.</p>;
  const m = normalizeMove(sc, aId, iso, other || opts[0]);
  const chk = checkMove(sc, m);
  const fixP = chk.fixWith ? sc.plan.people.find((p) => p.id === chk.fixWith) : undefined;
  const short = (x: string) => fmt(x).toLowerCase();
  return (
    <>
      <p className="lab-caps">{aWorks ? `${a.name} folga em ${short(iso)} e trabalha em` : `Trocar a folga de ${short(iso)} por`}</p>
      <div className="daypick">
        {opts.map((x) => (
          <button key={x} type="button" aria-pressed={(other || opts[0]) === x} onClick={() => setOther(x)}>{fmt(x).toUpperCase()}</button>
        ))}
      </div>
      <div className={'check-box ' + (chk.hole && !(fixP && useFix) ? 'bad' : 'ok')}>
        <Icon n={chk.hole && !(fixP && useFix) ? 'alert' : 'check'} size={18} />
        {chk.hole ? (fixP && useFix ? 'Não cria buraco, com o ajuste abaixo.' : `Cria buraco em ${short(m.to)}: fica abaixo do mínimo.`) : 'Não cria buraco.'}
      </div>
      <p className="desc">{a.name} folga {short(m.to)} em vez de {short(m.from)}.</p>
      {chk.hole && fixP && (
        <label className="chk"><input type="checkbox" checked={useFix} onChange={(e) => setUseFix(e.target.checked)} /> Para fechar, mudar também a folga de {fixP.name} ({short(m.to)} para {short(m.from)})</label>
      )}
      <div className="modal-actions">
        <button type="button" className="btn" onClick={onClose}>Cancelar</button>
        <button
          type="button"
          className="btn dark big"
          onClick={() => {
            const fix = chk.hole && fixP && useFix ? fixP.id : undefined;
            const next = applyMove(sc.plan, sc, m, fix);
            const empresa = sc.plan.cfg.brand.name ? ` · ${sc.plan.cfg.brand.name}` : '';
            const lines = [`*Mudança de folga${empresa}*`, '', `${a.name} folga ${short(m.to)} em vez de ${short(m.from)}.`];
            if (fix && fixP) lines.push(`${fixP.name} folga ${short(m.from)} em vez de ${short(m.to)}.`);
            onDone(next, lines.join('\n'));
          }}
        >
          Fazer a troca
        </button>
      </div>
    </>
  );
}
