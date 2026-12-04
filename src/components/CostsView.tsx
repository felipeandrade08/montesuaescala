import { useMemo } from 'react';
import { DN, fmtDM, parseISO, toISO, today } from '../engine/dates';
import { costReport } from '../engine/costs';
import type { Schedule } from '../engine/types';
import type { Update } from '../store';
import { Staffing } from './Insights';

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

/** Custos: quanto vale a hora, quanto custam os buracos e se compensa contratar. */
export function CostsView({ sc, update }: { sc: Schedule; update: Update }) {
  const r = useMemo(() => costReport(sc, toISO(today())), [sc]);
  const c = sc.plan.cfg.costs;
  const set = (k: keyof typeof c, v: number) => update((p) => ({ ...p, cfg: { ...p.cfg, costs: { ...p.cfg.costs, [k]: Math.max(0, v) } } }), 'cost' + k);
  const cheaper = r.hireCount > 0 ? (r.freelaTotal < r.hireTotal ? 'freela' : 'hire') : null;
  return (
    <div className="costs">
      <div className="cost-hero">
        <div className={'cost-big' + (r.gapDays ? ' bad' : ' ok')}>
          <b className="num">{r.gapDays}</b>
          <span>{r.gapDays === 1 ? 'vaga de um dia' : 'vagas de um dia'} sem ninguém no período</span>
        </div>
        {r.gapList.length > 0 && (
          <ul className="gaps">
            {r.gapList.slice(0, 8).map((g) => {
              const d = parseISO(g.iso);
              return <li key={g.iso}><span>{DN[(d.getDay() + 6) % 7]} {fmtDM(d)}</span><b>falta {g.missing}</b></li>;
            })}
            {r.gapList.length > 8 && <li className="mute">e mais {r.gapList.length - 8} dias</li>}
          </ul>
        )}
      </div>

      <div className="cost-inputs">
        <label><span>Salário médio</span><div className="money"><em>R$</em><input type="number" inputMode="numeric" min={0} value={c.salary} onChange={(e) => set('salary', Number(e.target.value))} /></div><small>A hora vale {r.hourly.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} ({r.monthlyHours}h no mês).</small></label>
        <label><span>Diária de um freelancer</span><div className="money"><em>R$</em><input type="number" inputMode="numeric" min={0} value={c.freela} onChange={(e) => set('freela', Number(e.target.value))} /></div><small>Quanto você paga para alguém cobrir uma falta.</small></label>
        <label><span>Encargos sobre o salário</span><div className="money"><input type="number" inputMode="numeric" min={0} max={200} value={c.charges} onChange={(e) => set('charges', Number(e.target.value))} /><em>%</em></div><small>INSS, FGTS, férias e 13º. Varia com o regime da empresa.</small></label>
      </div>

      <div className="cost-cards">
        <div className={'cost-card' + (cheaper === 'freela' ? ' best' : '')}>
          <span>Cobrir as faltas com diaristas</span>
          <b className="num">{brl(r.freelaTotal)}</b>
          <small>{r.gapDays} {r.gapDays === 1 ? 'diária' : 'diárias'} em {(Math.round(r.months * 10) / 10).toLocaleString('pt-BR')} meses</small>
        </div>
        <div className={'cost-card' + (cheaper === 'hire' ? ' best' : '')}>
          <span>{r.hireCount ? `Contratar ${r.hireCount} ${r.hireCount === 1 ? 'pessoa' : 'pessoas'}` : 'Contratação'}</span>
          <b className="num">{r.hireCount ? `${brl(r.hireMonthly * r.hireCount)}/mês` : 'Não precisa'}</b>
          <small>{r.hireCount ? `${brl(r.hireTotal)} no período, com encargos` : r.gapDays ? 'Em número, a equipe dá conta. As faltas vêm da distribuição das folgas: experimente o Otimizar.' : 'A equipe atual cobre o mínimo.'}</small>
        </div>
        <div className="cost-card">
          <span>Feriados trabalhados</span>
          <b className="num">{brl(r.holidayExtra)}</b>
          <small>{r.holidayDays} {r.holidayDays === 1 ? 'dia' : 'dias'} de trabalho em feriado. Sem folga compensatória, o dia é pago em dobro.</small>
        </div>
        <div className="cost-card">
          <span>Folha estimada</span>
          <b className="num">{brl(r.payroll)}/mês</b>
          <small>{sc.plan.people.length} pessoas, salário médio mais encargos.</small>
        </div>
      </div>
      {cheaper && <p className="cost-tip">{cheaper === 'freela' ? 'Neste período, sai mais barato cobrir as faltas com diaristas do que contratar.' : 'Neste período, contratar sai mais barato do que pagar diaristas para cobrir as faltas.'}</p>}
      <p className="mute small">Estimativa simples para planejar. Não substitui o cálculo da folha feito pelo seu contador.</p>

      <h3 className="sub-h">Quantas pessoas você precisa</h3>
      <Staffing sc={sc} update={update} />
    </div>
  );
}
