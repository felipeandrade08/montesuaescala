import { useState } from 'react';
import type { Plan } from '../engine/types';
import type { Update } from '../store';
import { copyText, Icon } from './ui';

interface Section {
  id: string;
  title: string;
  intro: string;
  items: string[];
}

const TRANSICAO: Section[] = [
  {
    id: 's1',
    title: 'Semana 1 · Planejar',
    intro: 'Antes de mexer na escala, entenda o movimento e as regras da sua categoria.',
    items: [
      'Anotar os dias e horários de maior movimento',
      'Definir o mínimo de pessoas por dia ou por turno',
      'Ler a convenção coletiva da categoria (domingos, feriados, banco de horas)',
      'Listar férias, afastamentos e restrições de cada pessoa',
      'Conversar com o contador sobre como fica o registro de ponto',
    ],
  },
  {
    id: 's2',
    title: 'Semana 2 · Montar',
    intro: 'Monte a escala aqui e deixe o app conferir as regras.',
    items: [
      'Escolher o modelo (5x2, 6x1, 4x2, 12x36) e os turnos',
      'Cadastrar a equipe, as férias e os feriados da cidade',
      'Usar o botão Otimizar e resolver os alertas que sobrarem',
      'Conferir o placar de pontos: fins de semana e feriados bem divididos',
      'Ver quantas pessoas você precisa e decidir se vai contratar',
    ],
  },
  {
    id: 's3',
    title: 'Semana 3 · Comunicar',
    intro: 'Mudança de escala dá certo quando a equipe entende o porquê.',
    items: [
      'Fazer a conversa com a equipe (roteiro abaixo)',
      'Imprimir o aviso de nova escala e colar no mural',
      'Mandar a escala no grupo do WhatsApp',
      'Entregar o cartão individual ou a agenda do celular (.ics) de cada um',
      'Explicar como pedir troca de folga',
    ],
  },
  {
    id: 's4',
    title: 'Semana 4 · Ajustar',
    intro: 'As primeiras semanas mostram o que precisa de ajuste.',
    items: [
      'Acompanhar os dias de pico: faltou ou sobrou gente?',
      'Registrar as trocas de folga com o comprovante assinado',
      'Revisar o placar de pontos no fim do mês',
      'Ouvir a equipe e ajustar o que for preciso',
    ],
  },
];

const FIM_DE_ANO: Section = {
  id: 'natal',
  title: 'Fim de ano e datas de pico',
  intro: 'Dezembro mexe com movimento, horário e feriados ao mesmo tempo.',
  items: [
    'Marcar o horário estendido de dezembro nos turnos',
    'Reforçar a equipe nos sábados antes do Natal e nos dias 23 e 30',
    'Decidir quem trabalha em 24/12 e 31/12 e até que horas',
    'Revezar 25/12 e 1º/1: quem trabalhou no ano passado folga neste',
    'Conferir na convenção coletiva as regras de trabalho em feriado no comércio',
    'Bloquear férias em dezembro ou planejar a cobertura',
    'Avisar a escala de fim de ano com pelo menos 30 dias de antecedência',
  ],
};

const ROTEIRO = [
  ['Abertura', 'Pessoal, chamei todo mundo porque a nossa escala vai mudar a partir do dia ___. Quero explicar como vai funcionar e ouvir vocês.'],
  ['Por que mudar', 'A ideia é dividir melhor as folgas. Hoje alguns de vocês quase nunca folgam no fim de semana, e isso não é justo.'],
  ['Como funciona', 'Cada um trabalha ___ dias e folga ___. As folgas vão girando, então todo mundo pega domingo e feriado livre de tempos em tempos.'],
  ['Como saber seus dias', 'A escala vai ficar no mural e no grupo. Quem quiser recebe no celular, direto na agenda.'],
  ['Trocas', 'Precisa trocar uma folga? Combine com um colega que esteja de folga no dia e fale comigo antes. A gente assina um comprovante simples.'],
  ['Justiça', 'Todo mês eu confiro um placar: fim de semana e feriado valem mais pontos. Se alguém ficar muito acima, eu ajusto.'],
  ['Fechamento', 'O primeiro mês é de teste. Se algo não funcionar para vocês, me falem que a gente ajusta. Alguma dúvida?'],
];

export function Guide({ plan, update, toast }: { plan: Plan; update: Update; toast: (t: string) => void }) {
  const checks = plan.cfg.checklist;
  const [open, setOpen] = useState<'transicao' | 'roteiro' | 'natal'>('transicao');
  const toggle = (k: string) => update((p) => ({ ...p, cfg: { ...p.cfg, checklist: { ...p.cfg.checklist, [k]: !p.cfg.checklist[k] } } }));
  const doneT = TRANSICAO.flatMap((s) => s.items.map((_, i) => `${s.id}-${i}`)).filter((k) => checks[k]).length;
  const totalT = TRANSICAO.reduce((a, s) => a + s.items.length, 0);

  const renderSection = (s: Section) => (
    <section key={s.id} className="g-sec">
      <h3>{s.title}</h3>
      <p className="mute">{s.intro}</p>
      <ul className="g-list">
        {s.items.map((it, i) => {
          const k = `${s.id}-${i}`;
          return (
            <li key={k}>
              <label className={'g-item' + (checks[k] ? ' done' : '')}>
                <input type="checkbox" checked={!!checks[k]} onChange={() => toggle(k)} />
                <span>{it}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );

  return (
    <div className="guide">
      <div className="tabs g-tabs" role="tablist">
        <button type="button" aria-pressed={open === 'transicao'} onClick={() => setOpen('transicao')}>Implantar em 4 semanas</button>
        <button type="button" aria-pressed={open === 'roteiro'} onClick={() => setOpen('roteiro')}>Conversa com a equipe</button>
        <button type="button" aria-pressed={open === 'natal'} onClick={() => setOpen('natal')}>Fim de ano</button>
      </div>

      {open === 'transicao' && (
        <>
          <div className="g-progress">
            <div className="bar thick"><i style={{ width: `${(doneT / totalT) * 100}%`, background: 'var(--ok)' }} /></div>
            <span className="num">{doneT} de {totalT}</span>
          </div>
          <div className="g-grid">{TRANSICAO.map(renderSection)}</div>
        </>
      )}

      {open === 'roteiro' && (
        <div className="g-script">
          <p className="mute">Um roteiro de 10 minutos para apresentar a escala nova. Complete os espaços e fale do seu jeito.</p>
          <ol>
            {ROTEIRO.map(([t, txt]) => (
              <li key={t}>
                <b>{t}</b>
                <p>{txt}</p>
              </li>
            ))}
          </ol>
          <button type="button" className="btn dark" onClick={async () => toast((await copyText(ROTEIRO.map(([t, x]) => `${t}: ${x}`).join('\n\n'))) ? 'Roteiro copiado.' : 'Não consegui copiar.')}>
            <Icon n="copy" size={16} /> Copiar roteiro
          </button>
        </div>
      )}

      {open === 'natal' && <div className="g-grid one">{renderSection(FIM_DE_ANO)}</div>}
      <p className="mute small">Os itens marcados ficam salvos junto com a escala.</p>
    </div>
  );
}
