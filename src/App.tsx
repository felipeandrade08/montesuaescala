import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CellMenu, type MenuTarget } from './components/cells';
import { AUTHOR, Credits, useCreditsOnOpen } from './components/Credits';
import { DayView } from './components/DayView';
import { Guide } from './components/Guide';
import { PrintCenter, PrintDoc, type DocKind, type PrintOpts } from './components/PrintCenter';
import { SwapDialog, swapText } from './components/SwapDialog';
import { inkOn } from './components/cells';
import { Alerts, Fairness, PointsBoard, Staffing, WeekdayCoverage } from './components/Insights';
import { PersonView } from './components/PersonView';
import { Sidebar } from './components/Sidebar';
import { Timeline } from './components/Timeline';
import { copyText, Icon, useToast } from './components/ui';
import { groupWeeks, WeekView } from './components/WeekView';
import { addDays, fmtDMY, parseISO, today } from './engine/dates';
import { download, toCSV, toICS, toJSON, toWhatsApp } from './engine/export';
import { generate } from './engine/generate';
import type { OptimizeResult } from './engine/optimize';
import type { Swap } from './engine/swap';
import { normalizePlan } from './engine/presets';
import { encodePlan } from './engine/share';
import { staffing } from './engine/staffing';
import { personStats, validate } from './engine/validate';
import type { Schedule } from './engine/types';
import { usePlan } from './store';

type View = 'semana' | 'geral' | 'dia' | 'pessoa' | 'guia';
const VIEWS: { v: View; label: string; short: string; icon: string }[] = [
  { v: 'semana', label: 'Semanas', short: 'Semanas', icon: 'grid' },
  { v: 'geral', label: 'Visão geral', short: 'Geral', icon: 'rows' },
  { v: 'dia', label: '24 horas', short: '24h', icon: 'clock' },
  { v: 'pessoa', label: 'Por pessoa', short: 'Pessoa', icon: 'user' },
  { v: 'guia', label: 'Guia', short: 'Guia', icon: 'check' },
];

export default function App() {
  const { plan, update, undo, redo, canUndo, canRedo, fromLink, clearFromLink } = usePlan();
  const { show: toast, node: toastNode } = useToast();
  const [view, setView] = useState<View>(() => (VIEWS.some((x) => '#' + x.v === location.hash) ? (location.hash.slice(1) as View) : 'semana'));
  const [page, setPage] = useState(0);
  const [dayIdx, setDayIdx] = useState(() => Math.max(0, Math.round((today().getTime() - parseISO(plan.cfg.start).getTime()) / 864e5)));
  const [pi, setPi] = useState(0);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const credits = useCreditsOnOpen();
  const [swapStart, setSwapStart] = useState<{ aId: string; iso: string } | null>(null);
  const [lastSwap, setLastSwap] = useState<Swap | undefined>(undefined);
  const [printOpen, setPrintOpen] = useState<DocKind | null>(null);
  const [printing, setPrinting] = useState<PrintOpts | null>(null);

  useEffect(() => {
    const done = () => setPrinting(null);
    window.addEventListener('afterprint', done);
    return () => window.removeEventListener('afterprint', done);
  }, []);
  const doPrint = (o: PrintOpts) => {
    setPrintOpen(null);
    setPrinting(o);
    setTimeout(() => window.print(), 150);
  };

  const sc = useMemo(() => generate(plan), [plan]);
  const issues = useMemo(() => validate(sc), [sc]);
  // muda quando a estrutura da escala muda, para reanimar a grade só nessas horas
  const animKey = [plan.cfg.model, plan.cfg.rotate, plan.cfg.useShifts, plan.cfg.shifts.length, plan.cfg.start, plan.people.length].join('|');

  useEffect(() => {
    if (location.hash.startsWith('#e=')) return;
    history.replaceState(null, '', '#' + view);
  }, [view]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches('input[type=text],textarea')) return;
      if (e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const runOptimize = useCallback(() => {
    if (busy || !plan.people.length) return;
    setBusy(true);
    const worker = new Worker(new URL('./optimizer.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<OptimizeResult>) => {
      const r = e.data;
      worker.terminate();
      setBusy(false);
      if (!r.changed) {
        toast('A escala já está no melhor arranjo que encontrei.');
        return;
      }
      update((p) => ({ ...p, people: p.people.map((x) => r.people.find((y) => y.id === x.id) ?? x) }));
      const parts = [];
      if (r.before.deficit !== r.after.deficit) parts.push(`faltas de cobertura ${r.before.deficit} → ${r.after.deficit}`);
      if (r.before.violations !== r.after.violations) parts.push(`alertas de regra ${r.before.violations} → ${r.after.violations}`);
      toast(`Otimizado: ${r.changed} ${r.changed === 1 ? 'pessoa ajustada' : 'pessoas ajustadas'}${parts.length ? '; ' + parts.join(', ') : ', folgas mais equilibradas'}.`);
    };
    worker.onerror = () => {
      worker.terminate();
      setBusy(false);
      toast('Não consegui otimizar agora. Tente de novo.');
    };
    worker.postMessage(plan);
  }, [busy, plan, update, toast]);

  const share = async () => {
    const code = await encodePlan(plan);
    const url = `${location.origin}${location.pathname}#e=${code}`;
    if (navigator.share && /Mobi|Android|iPhone/i.test(navigator.userAgent)) {
      try {
        await navigator.share({ title: 'Escala de trabalho', url });
        return;
      } catch {
        /* cancelado: copia */
      }
    }
    toast((await copyText(url)) ? 'Link copiado. Quem abrir vê esta escala.' : 'Não consegui copiar o link.');
  };

  const currentWeek = useMemo(() => {
    const ws = groupWeeks(sc);
    return ws[Math.min(page * 4, ws.length - 1)]?.w ?? 0;
  }, [sc, page]);

  const exportItems: { label: string; icon: string; run: () => void | Promise<void> }[] = [
    { label: 'Planilha (CSV para Excel)', icon: 'down', run: () => download(`escala-${plan.cfg.start}.csv`, toCSV(sc), 'text/csv;charset=utf-8') },
    { label: 'Agenda da equipe (.ics)', icon: 'cal', run: () => download(`escala-equipe-${plan.cfg.start}.ics`, toICS(sc, plan.people.map((_, i) => i)), 'text/calendar') },
    { label: 'Copiar semana para o WhatsApp', icon: 'copy', run: async () => toast((await copyText(toWhatsApp(sc, currentWeek))) ? 'Semana copiada. É só colar no WhatsApp.' : 'Não consegui copiar.') },
    { label: 'Mandar a semana por e-mail', icon: 'share', run: () => {
      const body = toWhatsApp(sc, currentWeek).replace(/\*/g, '');
      location.href = `mailto:?subject=${encodeURIComponent(`Escala da semana${plan.cfg.brand.name ? ' · ' + plan.cfg.brand.name : ''}`)}&body=${encodeURIComponent(body)}`;
    } },
    { label: 'Imprimir ou salvar em PDF', icon: 'print', run: () => setPrintOpen('mural') },
    { label: 'Salvar arquivo da escala (.json)', icon: 'down', run: () => download(`montesuaescala-${plan.cfg.start}.json`, toJSON(plan), 'application/json') },
    { label: 'Abrir arquivo da escala', icon: 'up', run: () => fileRef.current?.click() },
  ];

  // números do topo
  const real = sc.days;
  const multi = sc.shifts.length > 1;
  const errors = issues.filter((x) => x.severity === 'erro').length;
  const lowDays = new Set(issues.filter((x) => x.type === 'coverage').map((x) => x.date)).size;
  const sundays = plan.people.length ? plan.people.reduce((a, _, i) => a + personStats(sc, i).sundays, 0) / plan.people.length : 0;
  const st = staffing(plan, sc.baseShift, false);
  const minTeam = real.length ? Math.min(...real.map((d) => d.total)) : 0;
  const end = addDays(parseISO(plan.cfg.start), plan.cfg.weeks * 7 - 1);
  const modelName = plan.cfg.model === 'custom' ? `${plan.cfg.customWork}x${plan.cfg.customOff}` : plan.cfg.model;
  const bc = plan.cfg.brand.color;
  const brandStyle = bc && bc.toLowerCase() !== '#4fb3e8' ? ({ ['--band' as string]: bc, ['--bandink' as string]: inkOn(bc) } as React.CSSProperties) : undefined;
  const headline = issues.length === 0 ? 'Escala pronta e dentro das regras' : errors ? `${errors} ${errors === 1 ? 'problema' : 'problemas'} de descanso para resolver` : lowDays ? `${lowDays} ${lowDays === 1 ? 'dia fica' : 'dias ficam'} abaixo do mínimo` : `${issues.length} ${issues.length === 1 ? 'ponto' : 'pontos'} de atenção na escala`;

  return (
    <>
      <header className={'top' + (brandStyle ? ' branded' : '')} style={brandStyle}>
        <div className="wrap top-in">
          <div className="brand">
            {plan.cfg.brand.name || plan.cfg.brand.logo ? (
              <div className="logo co">
                {plan.cfg.brand.logo ? <img src={plan.cfg.brand.logo} alt="" /> : <span className="co-mark">{plan.cfg.brand.name.slice(0, 2).toUpperCase()}</span>}
                <span>{plan.cfg.brand.name || 'Minha empresa'}</span>
              </div>
            ) : (
            <a className="logo" href="./" aria-label="Monte sua Escala">
              <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">
                <rect x="2" y="6" width="36" height="32" rx="8" fill="#10223a" />
                <rect x="2" y="6" width="36" height="9" rx="4" fill="#ff7a1a" />
                {[0, 1, 2, 3].map((c) => [0, 1].map((r) => <rect key={`${c}${r}`} x={7 + c * 7.5} y={19 + r * 8} width="5.5" height="5.5" rx="1.6" fill={(c + r) % 3 === 2 ? '#ff7a1a' : '#4fb3e8'} />))}
              </svg>
              <span>Monte sua Escala</span>
            </a>
            )}
            <h1>{headline}</h1>
            <p className="sum">
              {modelName}{(plan.cfg.model === '5x2' || plan.cfg.model === '6x1') ? (plan.cfg.rotate ? ' rotativa' : ' fixa') : ''}
              {multi ? ` · ${sc.shifts.length} turnos` : ''} · {plan.people.length} {plan.people.length === 1 ? 'pessoa' : 'pessoas'} · {fmtDMY(parseISO(plan.cfg.start))} a {fmtDMY(end)}
            </p>
          </div>
          <div className="kpis">
            <div className="kpi"><b className="num">{minTeam}</b><span>menor equipe num dia</span></div>
            <div className={'kpi' + (issues.length ? ' warn' : ' good')}><b className="num">{issues.length}</b><span>{issues.length === 1 ? 'alerta' : 'alertas'}</span></div>
            <div className="kpi"><b className="num">{sundays.toFixed(1).replace('.', ',')}</b><span>domingos livres por pessoa</span></div>
            <div className={'kpi' + (st.needed > st.have ? ' warn' : '')}><b className="num">{st.have}/{st.needed}</b><span>pessoas que tem / precisa</span></div>
          </div>
        </div>
      </header>

      {fromLink && (
        <div className="banner wrap">
          Você abriu uma escala compartilhada. Ela já ficou salva neste aparelho.
          <button type="button" className="btn ghost" onClick={() => { undo(); clearFromLink(); }}>Voltar para a minha</button>
          <button type="button" className="x" aria-label="Fechar aviso" onClick={clearFromLink}><Icon n="close" size={16} /></button>
        </div>
      )}

      <div className="bar-tools">
        <div className="wrap tools-in">
          <nav className="tabs" aria-label="Visões">
            {VIEWS.map((x) => (
              <button key={x.v} type="button" aria-pressed={view === x.v} onClick={() => setView(x.v)}>
                <Icon n={x.icon} size={17} />
                <span className="tl-long">{x.label}</span>
                <span className="tl-short">{x.short}</span>
              </button>
            ))}
          </nav>
          <div className="actions">
            <button type="button" className="btn icon" onClick={undo} disabled={!canUndo} aria-label="Desfazer" title="Desfazer (Ctrl+Z)"><Icon n="undo" /></button>
            <button type="button" className="btn icon" onClick={redo} disabled={!canRedo} aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)"><Icon n="redo" /></button>
            <button type="button" className={'btn org' + (busy ? ' busy' : '')} onClick={runOptimize} disabled={busy || !plan.people.length} title="Testa todas as combinações de folga e turno e fica com a melhor">
              <Icon n="spark" /> {busy ? 'Otimizando…' : 'Otimizar'}
            </button>
            <button type="button" className="btn" onClick={() => setPrintOpen('mural')} aria-label="Imprimir"><Icon n="print" /> <span className="hide-s">Imprimir</span></button>
            <button type="button" className="btn" onClick={share} aria-label="Compartilhar"><Icon n="share" /> <span className="hide-s">Compartilhar</span></button>
            <div className="dd">
              <button type="button" className="btn dark" aria-expanded={exportOpen} onClick={() => setExportOpen(!exportOpen)}><Icon n="down" /> <span className="hide-s">Exportar</span></button>
              {exportOpen && (
                <>
                  <div className="dd-scrim" onClick={() => setExportOpen(false)} />
                  <div className="dd-menu" role="menu">
                    {exportItems.map((it) => (
                      <button key={it.label} type="button" role="menuitem" onClick={() => { setExportOpen(false); it.run(); }}>
                        <Icon n={it.icon} size={17} /> {it.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const n = normalizePlan(JSON.parse(await f.text()));
                  if (!n) throw new Error();
                  update(() => n);
                  toast(`Escala "${f.name}" aberta.`);
                } catch {
                  toast('Esse arquivo não é uma escala válida.');
                }
              }}
            />
          </div>
        </div>
      </div>

      <main className="wrap layout">
        <Sidebar plan={plan} sc={sc} update={update} toast={toast} />
        <section className="stage" aria-live="polite">
          {plan.people.length === 0 ? (
            <div className="empty">
              <b>Sua equipe está vazia</b>
              <p>Adicione as pessoas em Equipe ou escolha um modelo pronto para começar.</p>
            </div>
          ) : (
            <>
              {view === 'semana' && <WeekView sc={sc} page={page} setPage={setPage} onCell={setMenu} animKey={animKey} />}
              {view === 'geral' && <Timeline sc={sc} onCell={setMenu} animKey={animKey} />}
              {view === 'dia' && <DayView sc={sc} dayIdx={dayIdx} setDayIdx={setDayIdx} />}
              {view === 'pessoa' && <PersonView sc={sc} pi={pi} setPi={setPi} onCell={setMenu} />}
              {view === 'guia' && <Guide plan={plan} update={update} toast={toast} />}
              {view !== 'guia' && <Legend sc={sc} />}
            </>
          )}
        </section>
      </main>

      {plan.people.length > 0 && (
        <section className="insights">
          <div className="wrap ins-grid">
            <div className="ins-col">
              <div className="ins">
                <h2>Revisão da escala</h2>
                <Alerts issues={issues} />
              </div>
              <div className="ins">
                <h2>Gente por dia da semana</h2>
                <p className="mute">Média de pessoas trabalhando{multi ? ', por turno' : ''}.</p>
                <WeekdayCoverage sc={sc} />
              </div>
            </div>
            <div className="ins-col">
              <div className="ins">
                <h2>Placar de justiça</h2>
                <p className="mute">Fim de semana, feriado e noite valem mais. Quanto mais perto da média, mais justo o rodízio.</p>
                <PointsBoard sc={sc} update={update} toast={toast} />
              </div>
              <div className="ins">
                <h2>Quantas pessoas você precisa</h2>
                <Staffing sc={sc} update={update} />
              </div>
            </div>
            <div className="ins ins-wide">
              <h2>Equilíbrio entre a equipe</h2>
              <p className="mute">Folgas em domingo e fim de semana, noites e feriados, no período inteiro.</p>
              <Fairness sc={sc} />
            </div>
          </div>
        </section>
      )}

      <footer className="foot">
        <div className="wrap">
          <p>
            Monte sua Escala, criado por{' '}
            <button type="button" className="credit-link" onClick={credits.show}>{AUTHOR.name}</button> · código aberto no{' '}
            <a href={AUTHOR.repo} target="_blank" rel="noreferrer">GitHub</a>. Seus dados ficam só neste navegador.
          </p>
        </div>
      </footer>

      {menu && <CellMenu target={menu} sc={sc} update={update} onClose={() => setMenu(null)} onSwap={(aId, iso) => setSwapStart({ aId, iso })} />}
      {swapStart && (
        <SwapDialog
          sc={sc}
          start={swapStart}
          onClose={() => setSwapStart(null)}
          onApply={async (next, sw) => {
            update(() => next);
            setLastSwap(sw);
            setSwapStart(null);
            const ok = await copyText(swapText(next, sw));
            toast(ok ? 'Troca feita e mensagem copiada para o WhatsApp. O comprovante está em Imprimir.' : 'Troca feita. O comprovante está em Imprimir.');
          }}
        />
      )}
      {printOpen && <PrintCenter sc={sc} lastSwap={lastSwap} initial={printOpen} onPrint={doPrint} onClose={() => setPrintOpen(null)} />}
      <div id="print-root">{printing && <PrintDoc sc={sc} o={printing} />}</div>
      {toastNode}
      <Credits open={credits.open} onClose={credits.close} />
    </>
  );
}

function Legend({ sc }: { sc: Schedule }) {
  const multi = sc.shifts.length > 1;
  return (
    <div className="legend">
      {multi ? sc.shifts.map((s) => <span key={s.id}><i style={{ background: s.color }} />{s.name} {s.start}–{s.end}</span>) : <span><i className="lg-T" />Trabalho</span>}
      <span><i className="lg-F" />Folga</span>
      <span><i className="lg-H" />Feriado de folga</span>
      <span><i className="lg-A" />Férias ou ausência</span>
      <span><i className="lg-ov" />Ajuste manual</span>
      <span className="mute">Toque num dia para trocar turno ou folga.</span>
    </div>
  );
}
