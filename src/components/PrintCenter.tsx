import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DL, DN, fmtDM, fmtDMY, MONTHS, parseISO, today } from '../engine/dates';
import type { Swap } from '../engine/swap';
import type { Day, Schedule } from '../engine/types';
import { cellLabel, inkOn } from './cells';
import { groupWeeks } from './WeekView';
import { Icon } from './ui';

export type DocKind = 'mural' | 'cartoes' | 'aviso' | 'troca';

export interface PrintOpts {
  kind: DocKind;
  from: number; // índice do primeiro dia
  to: number; // índice do último dia (inclusive)
  note: string;
  swap?: Swap;
}

const KINDS: { v: DocKind; label: string; desc: string }[] = [
  { v: 'mural', label: 'Escala para o mural', desc: 'Uma folha com todo mundo e todos os dias do período.' },
  { v: 'cartoes', label: 'Cartões individuais', desc: 'Um cartão por pessoa, para entregar ou colar no armário.' },
  { v: 'aviso', label: 'Aviso de nova escala', desc: 'Comunicado pronto para o mural, com o começo da escala.' },
  { v: 'troca', label: 'Comprovante de troca', desc: 'Para as duas pessoas assinarem.' },
];

/* ---------- documentos ---------- */

function DocHeader({ sc, title, sub }: { sc: Schedule; title: string; sub: string }) {
  const b = sc.plan.cfg.brand;
  return (
    <header className="doc-h" style={{ borderColor: b.color }}>
      {b.logo ? <img src={b.logo} alt="" /> : <span className="doc-mark" style={{ background: b.color }} />}
      <div>
        {b.name && <p className="doc-co">{b.name}</p>}
        <h1>{title}</h1>
        <p className="doc-sub">{sub}</p>
      </div>
    </header>
  );
}

function cellBg(sc: Schedule, d: Day, i: number): CSSProperties {
  const c = d.cells[i];
  if (c.s === 'T') {
    const col = sc.shifts.length > 1 ? sc.shifts[c.shift].color : '#d7ebf7';
    return { background: col, color: sc.shifts.length > 1 ? inkOn(col) : '#10223a' };
  }
  if (c.s === 'A') return { background: '#eceff3', color: '#56677c' };
  return { background: '#ffffff', color: '#c2560a', fontWeight: 700 };
}

function RosterTable({ sc, days }: { sc: Schedule; days: Day[] }) {
  const n = days.length;
  const fs = n <= 7 ? 15 : n <= 14 ? 12 : n <= 21 ? 10 : 9;
  const rows = sc.plan.people.length;
  const rh = Math.max(16, Math.min(34, Math.floor(430 / Math.max(1, rows))));
  return (
    <table className="roster" style={{ fontSize: fs }}>
      <thead>
        <tr>
          <th className="rn">Nome</th>
          {days.map((d) => (
            <th key={d.iso} className={(d.wd > 4 ? 'we' : '') + (d.hol ? ' hol' : '')}>
              {DN[d.wd].slice(0, n > 14 ? 1 : 3)}
              <b>{d.date.getDate()}</b>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sc.plan.people.map((p, i) => (
          <tr key={p.id} style={{ height: rh }}>
            <td className="rn">{p.name}</td>
            {days.map((d) => <td key={d.iso} style={cellBg(sc, d, i)}>{cellLabel(d.cells[i], sc.shifts)}</td>)}
          </tr>
        ))}
        <tr className="tot">
          <td className="rn">Na escala</td>
          {days.map((d) => <td key={d.iso}>{d.total}</td>)}
        </tr>
      </tbody>
    </table>
  );
}

function Legend({ sc, days }: { sc: Schedule; days: Day[] }) {
  const hols = days.filter((d) => d.hol);
  return (
    <p className="doc-legend">
      {sc.shifts.length > 1 ? sc.shifts.map((s) => <span key={s.id}><i style={{ background: s.color }} />{s.name.charAt(0)} = {s.name} {s.start}–{s.end}</span>) : <span><i style={{ background: '#d7ebf7' }} />T = trabalho {sc.shifts[0].start}–{sc.shifts[0].end}</span>}
      <span><i style={{ background: '#fff', border: '1px solid #c2560a' }} />F = folga</span>
      <span>FR = feriado · FÉ = férias · AT = atestado</span>
      {hols.length > 0 && <span>Feriados: {hols.map((d) => `${fmtDM(d.date)} ${d.hol!.name}`).join(', ')}</span>}
    </p>
  );
}

function DocFoot({ sc }: { sc: Schedule }) {
  return (
    <footer className="doc-f">
      <span>Gerado em {fmtDMY(today())}{sc.plan.cfg.brand.manager ? ` · Responsável: ${sc.plan.cfg.brand.manager}` : ''}</span>
      <span>Monte sua Escala · montesuaescala.vercel.app</span>
    </footer>
  );
}

export function PrintDoc({ sc, o }: { sc: Schedule; o: PrintOpts }) {
  const days = sc.days.slice(o.from, o.to + 1);
  if (!days.length) return null;
  const period = `${fmtDM(days[0].date)} a ${fmtDMY(days[days.length - 1].date)}`;
  const model = sc.plan.cfg.model === 'custom' ? `${sc.plan.cfg.customWork}x${sc.plan.cfg.customOff}` : sc.plan.cfg.model;

  if (o.kind === 'mural') {
    return (
      <div className="page">
        <DocHeader sc={sc} title="Escala de trabalho" sub={`${period} · ${model}${sc.shifts.length > 1 ? ` · ${sc.shifts.length} turnos` : ''}`} />
        {o.note && <p className="doc-note">{o.note}</p>}
        <RosterTable sc={sc} days={days} />
        <Legend sc={sc} days={days} />
        <DocFoot sc={sc} />
      </div>
    );
  }

  if (o.kind === 'cartoes') {
    const weeks = groupWeeks({ ...sc, days });
    const chunks: ReactNode[][] = [[]];
    sc.plan.people.forEach((p, i) => {
      const card = (
        <section className="card-p" key={p.id} style={{ borderTopColor: p.color }}>
          <h3>{p.name}</h3>
          <p className="doc-sub">{sc.plan.cfg.brand.name || 'Escala de trabalho'} · {period}</p>
          <div className="card-grid">
            {DN.map((n) => <span key={n} className="cg-h">{n.charAt(0)}</span>)}
            {weeks.flatMap((w) => w.days.map((d, k) => d ? (
              <span key={d.iso} className="cg-d" style={cellBg(sc, d, i)}><small>{d.date.getDate()}</small>{cellLabel(d.cells[i], sc.shifts)}</span>
            ) : <span key={`${w.w}-${k}`} />))}
          </div>
        </section>
      );
      const last = chunks[chunks.length - 1];
      if (last.length === 6) chunks.push([card]);
      else last.push(card);
    });
    return (
      <>
        {chunks.map((c, k) => (
          <div className="page" key={k}>
            <div className="cards">{c}</div>
            <DocFoot sc={sc} />
          </div>
        ))}
      </>
    );
  }

  if (o.kind === 'aviso') {
    const first = days.slice(0, 14);
    const b = sc.plan.cfg.brand;
    return (
      <div className="page notice">
        <DocHeader sc={sc} title="Nova escala de trabalho" sub={`A partir de ${DL[days[0].wd]}, ${fmtDMY(days[0].date)}`} />
        <div className="notice-body">
          <p>
            A partir de <b>{fmtDMY(days[0].date)}</b> nossa equipe passa a trabalhar na escala <b>{model}</b>
            {sc.shifts.length > 1 ? ` em ${sc.shifts.length} turnos (${sc.shifts.map((s) => `${s.name} ${s.start}–${s.end}`).join(', ')})` : `, das ${sc.shifts[0].start} às ${sc.shifts[0].end}`}.
            {' '}As folgas giram entre todos, para que fins de semana e feriados fiquem bem divididos.
          </p>
          {o.note && <p>{o.note}</p>}
          <p>Confira abaixo as duas primeiras semanas. Pedidos de troca de folga devem ser combinados com antecedência{b.manager ? ` com ${b.manager}` : ' com a gerência'}.</p>
        </div>
        <RosterTable sc={sc} days={first} />
        <Legend sc={sc} days={first} />
        <DocFoot sc={sc} />
      </div>
    );
  }

  // comprovante de troca
  const s = o.swap;
  if (!s) return <div className="page"><p>Faça uma troca de folga primeiro: toque num dia da escala e escolha "Trocar com alguém".</p></div>;
  const a = sc.plan.people.find((p) => p.id === s.a);
  const bb = sc.plan.people.find((p) => p.id === s.b);
  const f = (iso: string) => `${DL[(parseISO(iso).getDay() + 6) % 7]}, ${fmtDMY(parseISO(iso))}`;
  return (
    <div className="page swapdoc">
      <DocHeader sc={sc} title="Comprovante de troca de folga" sub={`Combinado em ${fmtDMY(today())}`} />
      <table className="swap-t">
        <thead><tr><th /> <th>{f(s.d1)}</th><th>{f(s.d2)}</th></tr></thead>
        <tbody>
          <tr><td><b>{a?.name}</b></td><td>Folga</td><td>Trabalha</td></tr>
          <tr><td><b>{bb?.name}</b></td><td>Trabalha</td><td>Folga</td></tr>
        </tbody>
      </table>
      <p className="doc-note">Cada pessoa continua com o mesmo número de dias de trabalho. A troca vale apenas para as datas acima.</p>
      <div className="signs">
        <div><span />{a?.name}</div>
        <div><span />{bb?.name}</div>
        <div><span />{sc.plan.cfg.brand.manager || 'Responsável pela escala'}</div>
      </div>
      <DocFoot sc={sc} />
    </div>
  );
}

/* ---------- janela de impressão ---------- */

export function PrintCenter({ sc, lastSwap, initial, onPrint, onClose }: { sc: Schedule; lastSwap?: Swap; initial?: DocKind; onPrint: (o: PrintOpts) => void; onClose: () => void }) {
  const weeks = useMemo(() => groupWeeks(sc), [sc]);
  const months = useMemo(() => {
    const m: { label: string; from: number; to: number }[] = [];
    sc.days.forEach((d, i) => {
      const label = `${MONTHS[d.date.getMonth()]} ${d.date.getFullYear()}`;
      const last = m[m.length - 1];
      if (last && last.label === label) last.to = i;
      else m.push({ label, from: i, to: i });
    });
    return m;
  }, [sc]);
  const [kind, setKind] = useState<DocKind>(initial ?? 'mural');
  const [span, setSpan] = useState<string>('w4');
  const [startW, setStartW] = useState(() => {
    const t = today().getTime();
    const k = weeks.findIndex((w) => w.days.some((d) => d && d.date.getTime() === t));
    return Math.max(0, k);
  });
  const [note, setNoteText] = useState('');

  const range = useMemo(() => {
    if (span.startsWith('m')) {
      const m = months[Number(span.slice(1))] ?? months[0];
      return { from: m.from, to: m.to };
    }
    const n = Number(span.slice(1));
    const ws = weeks.slice(startW, startW + n);
    const ds = ws.flatMap((w) => w.days.filter(Boolean) as Day[]);
    return { from: ds[0]?.i ?? 0, to: ds[ds.length - 1]?.i ?? 0 };
  }, [span, startW, weeks, months]);

  const opts: PrintOpts = { kind, from: range.from, to: range.to, note, swap: lastSwap };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-scrim" onClick={onClose}>
      <div className="modal wide" role="dialog" aria-modal="true" aria-labelledby="pc-t" onClick={(e) => e.stopPropagation()}>
        <header className="modal-h">
          <h2 id="pc-t">Imprimir</h2>
          <button type="button" className="x" aria-label="Fechar" onClick={onClose}><Icon n="close" /></button>
        </header>
        <div className="pc">
          <div className="pc-side">
            <div className="kinds">
              {KINDS.map((k) => (
                <button key={k.v} type="button" aria-pressed={kind === k.v} onClick={() => setKind(k.v)} disabled={k.v === 'troca' && !lastSwap} title={k.v === 'troca' && !lastSwap ? 'Faça uma troca de folga primeiro' : undefined}>
                  <b>{k.label}</b>
                  <span>{k.v === 'troca' && !lastSwap ? 'Faça uma troca primeiro: toque num dia e escolha "Trocar com alguém".' : k.desc}</span>
                </button>
              ))}
            </div>
            {kind !== 'troca' && (
              <>
                <div className="f">
                  <label htmlFor="pc-span">Período</label>
                  <select id="pc-span" value={span} onChange={(e) => setSpan(e.target.value)}>
                    <option value="w1">1 semana</option>
                    <option value="w2">2 semanas</option>
                    <option value="w4">4 semanas</option>
                    {months.map((m, i) => <option key={m.label} value={'m' + i}>Mês: {m.label}</option>)}
                  </select>
                </div>
                {!span.startsWith('m') && (
                  <div className="f">
                    <label htmlFor="pc-w">A partir da semana</label>
                    <select id="pc-w" value={startW} onChange={(e) => setStartW(Number(e.target.value))}>
                      {weeks.map((w, i) => {
                        const ds = w.days.filter(Boolean) as Day[];
                        return <option key={w.w} value={i}>Semana {i + 1} · {fmtDM(ds[0].date)}</option>;
                      })}
                    </select>
                  </div>
                )}
                {kind !== 'cartoes' && (
                  <div className="f">
                    <label htmlFor="pc-note">Recado (opcional)</label>
                    <textarea id="pc-note" rows={3} maxLength={280} value={note} onChange={(e) => setNoteText(e.target.value)} placeholder="Ex.: Na semana do Natal a loja abre até 22h." />
                  </div>
                )}
              </>
            )}
            <button type="button" className="btn org full" onClick={() => onPrint(opts)} disabled={kind === 'troca' && !lastSwap}>
              <Icon n="print" /> Imprimir ou salvar PDF
            </button>
            <p className="mute small">Na janela de impressão, escolha "Salvar como PDF" para mandar por WhatsApp ou e-mail.</p>
          </div>
          <Preview>
            <PrintDoc sc={sc} o={opts} />
          </Preview>
        </div>
      </div>
    </div>
  );
}

/** Mostra a folha A4 deitada em escala reduzida. */
function Preview({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [h, setH] = useState(794);
  useLayoutEffect(() => {
    const el = box.current;
    const pp = paper.current;
    if (!el || !pp) return;
    const fit = () => {
      setScale(Math.min(1, el.clientWidth / 1123));
      setH(pp.scrollHeight);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    ro.observe(pp);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="pc-prev" ref={box}>
      <div className="paper-wrap" style={{ height: h * scale }}>
        <div className="paper" ref={paper} style={{ transform: `scale(${scale})` }}>{children}</div>
      </div>
    </div>
  );
}
