import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { CellMenu, inkOn, type MenuTarget } from './components/cells';
import { CostsView } from './components/CostsView';
import { AUTHOR, Credits, useCreditsOnOpen } from './components/Credits';
import { DaySheet } from './components/DaySheet';
import { DayView } from './components/DayView';
import { Guide } from './components/Guide';
import { Alerts, CoverMatrix, Fairness, PointsBoard, WeekdayCoverage } from './components/Insights';
import { PersonView } from './components/PersonView';
import { PrintCenter, PrintDoc, type DocKind, type PrintOpts } from './components/PrintCenter';
import { Sidebar } from './components/Sidebar';
import { SwapDialog, swapText } from './components/SwapDialog';
import { Timeline } from './components/Timeline';
import { copyText, Icon, useToast } from './components/ui';
import { groupWeeks, WeekView } from './components/WeekView';
import { Wizard } from './components/Wizard';
import { MonthView } from './components/MonthView';
import { periodRange } from './engine/period';
import { fmtDM, fmtDMY, parseISO, toISO, today } from './engine/dates';
import { download, toCSV, toICS, toJSON, toWhatsApp } from './engine/export';
import { generate } from './engine/generate';
import { nextStep } from './engine/law';
import type { OptimizeResult } from './engine/optimize';
import { normalizePlan } from './engine/presets';
import { encodePlan } from './engine/share';
import { staffing } from './engine/staffing';
import type { Swap } from './engine/swap';
import type { Day, Shift } from './engine/types';
import { validate } from './engine/validate';
import { usePlan } from './store';

type View = 'semana' | 'geral' | 'dia' | 'pessoa' | 'equipe' | 'justica' | 'custos' | 'guia';

/** Abas do computador. No celular, a barra de baixo mostra Escala, Equipe, Justiça, Custos e Mais. */
const DESK: { v: View; label: string; icon: string }[] = [
  { v: 'semana', label: 'Escala', icon: 'cal' },
  { v: 'geral', label: 'Visão geral', icon: 'rows' },
  { v: 'dia', label: '24 horas', icon: 'clock' },
  { v: 'pessoa', label: 'Por pessoa', icon: 'user' },
  { v: 'justica', label: 'Justiça', icon: 'scale' },
  { v: 'custos', label: 'Custos', icon: 'chart' },
  { v: 'guia', label: 'Guia', icon: 'check' },
];
const MOBILE: { v: View | 'mais'; label: string; icon: string }[] = [
  { v: 'semana', label: 'Escala', icon: 'cal' },
  { v: 'equipe', label: 'Equipe', icon: 'users' },
  { v: 'justica', label: 'Justiça', icon: 'scale' },
  { v: 'custos', label: 'Custos', icon: 'chart' },
  { v: 'mais', label: 'Mais', icon: 'dots' },
];
const EDITS_KEY = 'montesuaescala:edicoes';
const FEEDBACK = 'https://github.com/felipeandrade08/montesuaescala/issues/new?title=Sugest%C3%A3o%3A%20&body=O%20que%20voc%C3%AA%20gostaria%20que%20o%20app%20fizesse%3F%0A%0ATipo%20de%20neg%C3%B3cio%3A%20%0ATamanho%20da%20equipe%3A%20';
const ALL: View[] = ['semana', 'geral', 'dia', 'pessoa', 'equipe', 'justica', 'custos', 'guia'];

function useMobile() {
  const q = '(max-width: 979px)';
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}

export default function App() {
  const { plan, update, undo, redo, canUndo, canRedo, fromLink, clearFromLink } = usePlan();
  const { show: toast, node: toastNode } = useToast();
  const mobile = useMobile();
  const [view, setView] = useState<View>(() => (ALL.some((x) => '#' + x === location.hash) ? (location.hash.slice(1) as View) : 'semana'));
  const todayIso = toISO(today());
  const pStart = periodRange(plan.cfg).start;
  const startIdx = Math.max(0, Math.round((today().getTime() - pStart.getTime()) / 864e5));
  const [week, setWeek] = useState(() => Math.floor((startIdx + ((pStart.getDay() + 6) % 7)) / 7));
  const [scope, setScopeState] = useState<'semana' | 'mes'>(() => {
    try {
      return localStorage.getItem('montesuaescala:visao') === 'mes' ? 'mes' : 'semana';
    } catch {
      return 'semana';
    }
  });
  const setScope = (v: 'semana' | 'mes') => {
    setScopeState(v);
    try {
      localStorage.setItem('montesuaescala:visao', v);
    } catch {
      /* sem armazenamento */
    }
  };
  const [dayIdx, setDayIdx] = useState(startIdx);
  const [pi, setPi] = useState(0);
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [sheetDay, setSheetDay] = useState<Day | null>(null);
  const [busy, setBusy] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [more, setMore] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const credits = useCreditsOnOpen();
  const [swapStart, setSwapStart] = useState<{ aId: string; iso: string } | null>(null);
  const [lastSwap, setLastSwap] = useState<Swap | undefined>(undefined);
  const [printOpen, setPrintOpen] = useState<DocKind | null>(null);
  const [printing, setPrinting] = useState<PrintOpts | null>(null);
  const [wizard, setWizard] = useState(false);
  const [ecHidden, setEcHidden] = useState(false);
  const [edits, setEdits] = useState(() => {
    try {
      return Number(localStorage.getItem(EDITS_KEY) || 0);
    } catch {
      return 0;
    }
  });
  const firstPlan = useRef(true);
  // conta mudanças desde a última cópia de segurança (arquivo ou link)
  useEffect(() => {
    if (firstPlan.current) {
      firstPlan.current = false;
      return;
    }
    setEdits((n) => {
      const v = n + 1;
      try {
        localStorage.setItem(EDITS_KEY, String(v));
      } catch {
        /* sem armazenamento */
      }
      return v;
    });
  }, [plan]);
  const markBackup = () => {
    setEdits(0);
    try {
      localStorage.setItem(EDITS_KEY, '0');
    } catch {
      /* sem armazenamento */
    }
  };
  const ovCount = Object.keys(plan.cfg.overrides).length;
  const clearOverrides = () => {
    if (!ovCount) return;
    update((p) => ({ ...p, cfg: { ...p.cfg, overrides: {} } }));
    toast(`${ovCount} ${ovCount === 1 ? 'ajuste manual desfeito' : 'ajustes manuais desfeitos'}. Dá para voltar no Desfazer.`);
  };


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
  const animKey = [plan.cfg.model, plan.cfg.rotate, plan.cfg.useShifts, plan.cfg.shifts.length, plan.cfg.start, plan.people.length].join('|');

  // no computador a aba Equipe não existe (o painel fica sempre à esquerda)
  const shown: View = !mobile && view === 'equipe' ? 'semana' : view;

  useEffect(() => {
    if (location.hash.startsWith('#e=')) return;
    history.replaceState(null, '', '#' + shown);
  }, [shown]);

  const go = (v: View) => {
    setView(v);
    setMore(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
      if (r.before.deficit !== r.after.deficit) parts.push(`faltas ${Math.round(r.before.deficit)} → ${Math.round(r.after.deficit)}`);
      if (r.before.violations !== r.after.violations) parts.push(`alertas ${r.before.violations} → ${r.after.violations}`);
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
    const ok = await copyText(url);
    if (ok) markBackup();
    toast(ok ? 'Link copiado. Quem abrir vê esta escala.' : 'Não consegui copiar o link.');
  };

  const weeks = useMemo(() => groupWeeks(sc), [sc]);
  const curWeek = weeks[Math.min(Math.max(0, week), weeks.length - 1)]?.w ?? 0;
  const sendWhats = async (w: number) => toast((await copyText(toWhatsApp(sc, w))) ? 'Semana copiada. É só colar no grupo do WhatsApp.' : 'Não consegui copiar.');

  const exportItems: { label: string; icon: string; run: () => void | Promise<void> }[] = [
    { label: 'Planilha (CSV para Excel)', icon: 'down', run: () => download(`escala-${plan.cfg.start}.csv`, toCSV(sc), 'text/csv;charset=utf-8') },
    { label: 'Agenda da equipe (.ics)', icon: 'cal', run: () => download(`escala-equipe-${plan.cfg.start}.ics`, toICS(sc, plan.people.map((_, i) => i)), 'text/calendar') },
    { label: 'Copiar semana para o WhatsApp', icon: 'copy', run: () => sendWhats(curWeek) },
    {
      label: 'Mandar a semana por e-mail',
      icon: 'share',
      run: () => {
        const body = toWhatsApp(sc, curWeek).replace(/\*/g, '');
        location.href = `mailto:?subject=${encodeURIComponent(`Escala da semana${plan.cfg.brand.name ? ' · ' + plan.cfg.brand.name : ''}`)}&body=${encodeURIComponent(body)}`;
      },
    },
    { label: 'Imprimir ou salvar em PDF', icon: 'print', run: () => setPrintOpen('mural') },
    { label: 'Salvar arquivo da escala (.json)', icon: 'down', run: () => { download(`montesuaescala-${plan.cfg.start}.json`, toJSON(plan), 'application/json'); markBackup(); } },
    ...(ovCount ? [{ label: `Desfazer ${ovCount} ${ovCount === 1 ? 'ajuste manual' : 'ajustes manuais'}`, icon: 'undo', run: clearOverrides }] : []),
    { label: 'Abrir arquivo da escala', icon: 'up', run: () => fileRef.current?.click() },
  ];

  // números do topo
  const multi = sc.shifts.length > 1;
  const errors = issues.filter((x) => x.severity === 'erro').length;
  const lowDays = new Set(issues.filter((x) => x.type === 'coverage').map((x) => x.date)).size;
  const st = staffing(plan, sc.baseShift, false, sc);
  const minTeam = sc.days.length ? Math.min(...sc.days.map((d) => d.total)) : 0;
  const { start: periodStart, end } = periodRange(plan.cfg);
  const modelName = plan.cfg.model === 'custom' ? `${plan.cfg.customWork}x${plan.cfg.customOff}` : plan.cfg.model;
  const sundaysOff = plan.people.length ? sc.days.filter((d) => d.wd === 6).reduce((a, d) => a + d.cells.filter((c) => c.s !== 'T').length, 0) / plan.people.length : 0;
  const headline =
    issues.length === 0
      ? 'Escala pronta e dentro das regras'
      : errors
        ? `${errors} ${errors === 1 ? 'problema' : 'problemas'} de regra para resolver`
        : lowDays
          ? `${lowDays} ${lowDays === 1 ? 'dia fica' : 'dias ficam'} abaixo do mínimo`
          : `${issues.length} ${issues.length === 1 ? 'ponto' : 'pontos'} de atenção na escala`;
  const bc = plan.cfg.brand.color;
  const brandStyle = bc ? ({ ['--band' as string]: bc, ['--bandink' as string]: inkOn(bc) } as CSSProperties) : undefined;
  const ec = nextStep(todayIso);

  const stage = (
    <>
      {shown === 'semana' && (
        <div className="seg-tabs scope" role="group" aria-label="Ver por semana ou pelo mês inteiro">
          <button type="button" aria-pressed={scope === 'semana'} onClick={() => setScope('semana')}>Semana</button>
          <button type="button" aria-pressed={scope === 'mes'} onClick={() => setScope('mes')}>Mês inteiro</button>
        </div>
      )}
      {shown === 'semana' && scope === 'mes' && <MonthView sc={sc} onCell={setMenu} onDay={setSheetDay} />}
      {shown === 'semana' && scope === 'semana' && (
        <WeekView sc={sc} week={week} setWeek={setWeek} onCell={setMenu} onDay={setSheetDay} onWhats={sendWhats} onPdf={() => setPrintOpen('mural')} animKey={animKey} ovCount={ovCount} onClearOv={clearOverrides} />
      )}
      {shown === 'geral' && <Timeline sc={sc} onCell={setMenu} animKey={animKey} />}
      {shown === 'dia' && <DayView sc={sc} dayIdx={dayIdx} setDayIdx={setDayIdx} />}
      {shown === 'pessoa' && <PersonView sc={sc} pi={pi} setPi={setPi} onCell={setMenu} />}
      {shown === 'guia' && <Guide plan={plan} update={update} toast={toast} />}
      {shown === 'justica' && (
        <div className="panes">
          <section className="ins">
            <h2>Placar de Justiça</h2>
            <p className="mute">Fim de semana, feriado e noite valem mais. Quanto mais perto da média, mais justo o rodízio.</p>
            <PointsBoard sc={sc} update={update} toast={toast} />
          </section>
          <section className="ins">
            <h2>Quem cobre quem</h2>
            <p className="mute">O que cada pessoa sabe fazer. O app usa isso para dividir as funções de cada dia.</p>
            <CoverMatrix sc={sc} update={update} />
          </section>
          <section className="ins wide">
            <h2>Equilíbrio entre a equipe</h2>
            <p className="mute">Folgas em domingo e fim de semana, noites e feriados, no período inteiro.</p>
            <Fairness sc={sc} />
          </section>
        </div>
      )}
      {shown === 'custos' && (
        <section className="ins">
          <h2>Custos</h2>
          <p className="mute">Os buracos da escala, quanto custa cobrir e se compensa contratar.</p>
          <CostsView sc={sc} update={update} />
        </section>
      )}
      {['semana', 'geral', 'pessoa'].includes(shown) && <Legend multi={multi} shifts={sc.shifts} />}
    </>
  );

  return (
    <div className={'app' + (mobile ? ' is-mobile' : '')}>
      <header className={'top' + (mobile && shown !== 'semana' ? ' compact' : '')} style={brandStyle}>
        <div className="wrap top-in">
          <div className="brand">
            <div className="logo co">
              {plan.cfg.brand.logo ? (
                <img src={plan.cfg.brand.logo} alt="" />
              ) : (
                <svg viewBox="0 0 40 40" width="46" height="46" aria-hidden="true" className="co-svg">
                  <rect x="2" y="6" width="36" height="32" rx="9" fill="#ffc02e" />
                  <rect x="2" y="6" width="36" height="10" rx="5" fill="#10223a" opacity=".9" />
                  {[0, 1, 2, 3].map((c) => [0, 1].map((r) => <rect key={`${c}${r}`} x={7 + c * 7.5} y={20 + r * 8} width="5.5" height="5.5" rx="1.8" fill={(c + r) % 3 === 2 ? '#fff' : '#10223a'} />))}
                </svg>
              )}
              <div>
                <b>{plan.cfg.brand.name || 'Monte sua Escala'}</b>
                <span>
                  Equipe de {plan.people.length} {plan.people.length === 1 ? 'pessoa' : 'pessoas'} · <Icon n="lock" size={12} /> salvo neste aparelho
                </span>
              </div>
            </div>
            <h1>{headline}</h1>
            <p className="sum">
              {modelName}
              {plan.cfg.model === '5x2' || plan.cfg.model === '6x1' ? (plan.cfg.rotate ? ' rotativa' : ' fixa') : ''}
              {plan.cfg.model === '5x2' && plan.cfg.splitOff ? ', folgas separadas' : ''}
              {multi ? ` · ${sc.shifts.length} turnos` : ''} · {fmtDMY(periodStart)} a {fmtDMY(end)}
            </p>
            <button type="button" className="btn yellow wiz-btn" onClick={() => setWizard(true)}>
              <Icon n="spark" size={17} /> Montar em 2 minutos
            </button>
          </div>
          <div className="kpis">
            <div className="kpi"><b className="num">{minTeam}</b><span>menor equipe num dia</span></div>
            <div className={'kpi' + (issues.length ? ' warn' : ' good')}><b className="num">{issues.length}</b><span>{issues.length === 1 ? 'alerta' : 'alertas'}</span></div>
            <div className="kpi"><b className="num">{sundaysOff.toFixed(1).replace('.', ',')}</b><span>domingos livres por pessoa</span></div>
            <div className={'kpi' + (st.needed > st.have ? ' warn' : '')}><b className="num">{st.have}/{st.needed}</b><span>pessoas que tem / precisa</span></div>
          </div>
        </div>
      </header>

      {!ecHidden && (
        <div className="ec">
          <div className="wrap ec-in">
            {ec ? (
              <p>
                <b className="ec-n num">{ec.days}</b>
                <span>
                  {ec.days === 1 ? 'dia' : 'dias'} para a jornada de <b>{ec.hours}h</b>
                  {ec.hours === 42 ? ' e 2 folgas por semana' : ''} (EC 141/2026, a partir de {fmtDM(parseISO(ec.iso))}).
                  {plan.cfg.model === '6x1' && ec.hours === 42 ? ' A 6x1 deixa de valer como regra geral.' : ''}
                </span>
              </p>
            ) : (
              <p><span>Jornada de 40h e 2 folgas por semana em vigor (EC 141/2026).</span></p>
            )}
            <button type="button" className="x" aria-label="Fechar aviso" onClick={() => setEcHidden(true)}><Icon n="close" size={16} /></button>
          </div>
        </div>
      )}

      {fromLink && (
        <div className="banner wrap">
          Você abriu uma escala compartilhada. Ela já ficou salva neste aparelho.
          <button type="button" className="btn ghost" onClick={() => { undo(); clearFromLink(); }}>Voltar para a minha</button>
          <button type="button" className="x" aria-label="Fechar aviso" onClick={clearFromLink}><Icon n="close" size={16} /></button>
        </div>
      )}

      {edits >= 20 && plan.people.length > 0 && (
        <div className="backup wrap">
          <Icon n="lock" size={18} />
          <span>Sua escala fica só neste aparelho. Guarde uma cópia para não perder.</span>
          <button type="button" className="btn dark" onClick={() => { download(`montesuaescala-${plan.cfg.start}.json`, toJSON(plan), 'application/json'); markBackup(); toast('Cópia salva. Para abrir depois: Exportar → Abrir arquivo da escala.'); }}>Salvar arquivo</button>
          <button type="button" className="btn" onClick={share}>Copiar link</button>
          <button type="button" className="x" aria-label="Lembrar depois" onClick={markBackup}><Icon n="close" size={16} /></button>
        </div>
      )}

      <div className="bar-tools">
        <div className="wrap tools-in">
          {!mobile && (
            <nav className="tabs" aria-label="Visões">
              {DESK.map((x) => (
                <button key={x.v} type="button" aria-pressed={shown === x.v} onClick={() => go(x.v)}>
                  <Icon n={x.icon} size={17} />
                  <span>{x.label}</span>
                </button>
              ))}
            </nav>
          )}
          <div className="actions">
            <button type="button" className="btn icon" onClick={undo} disabled={!canUndo} aria-label="Desfazer" title="Desfazer (Ctrl+Z)"><Icon n="undo" /></button>
            <button type="button" className="btn icon" onClick={redo} disabled={!canRedo} aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)"><Icon n="redo" /></button>
            <button type="button" className={'btn yellow' + (busy ? ' busy' : '')} onClick={runOptimize} disabled={busy || !plan.people.length} title="Testa todas as combinações de folga e turno e fica com a melhor">
              <Icon n="spark" /> {busy ? 'Otimizando…' : 'Otimizar'}
            </button>
            <button type="button" className="btn" onClick={() => setPrintOpen('mural')} aria-label="Imprimir"><Icon n="print" /> <span className="hide-s">Imprimir</span></button>
            <button type="button" className="btn" onClick={share} aria-label="Compartilhar"><Icon n="share" /> <span className="hide-s">Compartilhar</span></button>
            <div className="dd">
              <button type="button" className="btn dark" aria-expanded={exportOpen} onClick={() => setExportOpen(!exportOpen)} aria-label="Exportar"><Icon n="down" /> <span className="hide-s">Exportar</span></button>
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

      <main className={'wrap layout' + (mobile ? ' m-' + shown : '')}>
        {(!mobile || shown === 'equipe') && <Sidebar plan={plan} sc={sc} update={update} toast={toast} />}
        {(!mobile || shown !== 'equipe') && (
          <section className="stage" aria-live="polite">
            {plan.people.length === 0 ? (
              <div className="empty">
                <b>Sua equipe está vazia</b>
                <p>Use "Montar em 2 minutos" ou adicione as pessoas em Equipe.</p>
                <button type="button" className="btn yellow big" onClick={() => setWizard(true)}>Montar em 2 minutos</button>
              </div>
            ) : (
              stage
            )}
          </section>
        )}
      </main>

      {plan.people.length > 0 && ['semana', 'geral', 'dia', 'pessoa'].includes(shown) && (
        <section className="insights">
          <div className="wrap ins-grid">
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
        </section>
      )}

      <footer className="foot">
        <div className="wrap">
          <p>
            Monte sua Escala, criado por{' '}
            <button type="button" className="credit-link" onClick={credits.show}>{AUTHOR.name}</button> · código aberto no{' '}
            <a href={AUTHOR.repo} target="_blank" rel="noreferrer">GitHub</a>. Seus dados ficam só neste aparelho.
          </p>
          <p>
            <a className="fb-link" href={FEEDBACK} target="_blank" rel="noreferrer">Dar uma sugestão ou contar um problema</a>
          </p>
        </div>
      </footer>

      {mobile && (
        <nav className="bottom-nav" aria-label="Navegação">
          {MOBILE.map((x) => {
            const active = x.v === 'mais' ? more || ['geral', 'dia', 'pessoa', 'guia'].includes(shown) : shown === x.v && !more;
            return (
              <button key={x.v} type="button" aria-pressed={active} onClick={() => (x.v === 'mais' ? setMore(true) : go(x.v))}>
                <span className="bn-ic"><Icon n={x.icon} size={21} /></span>
                <span>{x.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {more && (
        <div className="sheet-scrim" onClick={() => setMore(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Mais opções" onClick={(e) => e.stopPropagation()}>
            <span className="grab" aria-hidden="true" />
            <div className="more-grid">
              {[
                { v: 'geral' as View, label: 'Visão geral', icon: 'rows' },
                { v: 'dia' as View, label: '24 horas', icon: 'clock' },
                { v: 'pessoa' as View, label: 'Por pessoa', icon: 'user' },
                { v: 'guia' as View, label: 'Guia', icon: 'check' },
              ].map((x) => (
                <button key={x.v} type="button" className="more-tile" onClick={() => go(x.v)}>
                  <Icon n={x.icon} size={22} />
                  {x.label}
                </button>
              ))}
            </div>
            <div className="more-list">
              <button type="button" onClick={() => { setMore(false); setWizard(true); }}><Icon n="spark" size={18} /> Montar em 2 minutos</button>
              {exportItems.map((it) => (
                <button key={it.label} type="button" onClick={() => { setMore(false); it.run(); }}><Icon n={it.icon} size={18} /> {it.label}</button>
              ))}
              <button type="button" onClick={() => { setMore(false); share(); }}><Icon n="share" size={18} /> Compartilhar link da escala</button>
              <a href={FEEDBACK} target="_blank" rel="noreferrer" onClick={() => setMore(false)}><Icon n="spark" size={18} /> Dar uma sugestão</a>
              <button type="button" onClick={() => { setMore(false); credits.show(); }}><Icon n="user" size={18} /> Créditos</button>
            </div>
            <p className="mute small">Para usar como app: no navegador, toque em compartilhar e escolha "Adicionar à Tela de Início".</p>
          </div>
        </div>
      )}

      {menu && <CellMenu target={menu} sc={sc} update={update} onClose={() => setMenu(null)} onSwap={(aId, iso) => setSwapStart({ aId, iso })} />}
      {sheetDay && (
        <DaySheet
          sc={sc}
          day={sc.days.find((d) => d.iso === sheetDay.iso) ?? sheetDay}
          onClose={() => setSheetDay(null)}
          onHours={() => {
            setDayIdx(sheetDay.i);
            setSheetDay(null);
            go('dia');
          }}
        />
      )}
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
          onMove={async (next, text) => {
            update(() => next);
            setSwapStart(null);
            const ok = await copyText(text);
            toast(ok ? 'Folga mudada e mensagem copiada para o WhatsApp.' : 'Folga mudada.');
          }}
        />
      )}
      {printOpen && <PrintCenter sc={sc} lastSwap={lastSwap} initial={printOpen} onPrint={doPrint} onClose={() => setPrintOpen(null)} />}
      {wizard && (
        <Wizard
          current={plan}
          onClose={() => setWizard(false)}
          onDone={(p) => {
            update(() => p);
            setWizard(false);
            setWeek(0);
            go('semana');
            toast('Escala montada. Toque num dia para ver quem faz o quê.');
          }}
        />
      )}
      <div id="print-root">{printing && <PrintDoc sc={sc} o={printing} />}</div>
      {toastNode}
      <Credits open={credits.open} onClose={credits.close} onStart={() => setWizard(true)} />
    </div>
  );
}

function Legend({ multi, shifts }: { multi: boolean; shifts: Shift[] }) {
  return (
    <div className="legend">
      {multi ? shifts.map((s) => <span key={s.id}><i style={{ background: s.color }} />{s.name} {s.start}–{s.end}</span>) : <span><i className="lg-T" />Trabalho</span>}
      <span><i className="lg-F" />Folga</span>
      <span><i className="lg-H" />Feriado de folga</span>
      <span><i className="lg-A" />Férias ou ausência</span>
      <span><i className="lg-ov" />Ajuste manual</span>
    </div>
  );
}
