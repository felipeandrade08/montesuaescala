import { DN } from './dates';
import type { Config, ModelId } from './types';

export interface ModelInfo {
  id: ModelId;
  label: string;
  desc: string;
}

export const MODELS: ModelInfo[] = [
  { id: '5x2', label: '5x2', desc: '5 dias de trabalho e 2 de folga por semana. O mais comum no comércio e em escritórios.' },
  { id: '6x1', label: '6x1', desc: '6 dias de trabalho e 1 folga por semana. Com a EC 141/2026, deixa de valer como regra geral a partir de 16/12/2026: o app avisa nas semanas com menos de 2 folgas.' },
  { id: '4x2', label: '4x2', desc: 'Blocos de 4 dias de trabalho e 2 de folga. Usado em operações 24h e indústria.' },
  { id: '12x36', label: '12x36', desc: '12 horas de trabalho e 36 de descanso, dia sim, dia não. Saúde, portaria e vigilância.' },
  { id: 'custom', label: 'Livre', desc: 'Monte seu próprio ciclo: escolha quantos dias de trabalho e quantos de folga.' },
];

export const PAIRS = ['Seg e Ter', 'Ter e Qua', 'Qua e Qui', 'Qui e Sex', 'Sex e Sáb', 'Sáb e Dom'];

/** Dias de trabalho e de folga de um ciclo, para o desenho do modelo e o dimensionamento. */
export function cycleShape(cfg: Pick<Config, 'model' | 'customWork' | 'customOff'> & { weekly2?: boolean }): { work: number; off: number } {
  switch (cfg.model) {
    case '5x2': return { work: 5, off: 2 };
    case '6x1': return { work: 6, off: 1 };
    case '4x2': return cfg.weekly2 ? { work: 5, off: 2 } : { work: 4, off: 2 };
    case '12x36': return { work: 1, off: 1 };
    default: return { work: Math.max(1, cfg.customWork), off: Math.max(1, cfg.customOff) };
  }
}

/**
 * Sequência de pares de folga da 5x2 rotativa. Começa no fim de semana e sobe um dia por semana
 * até voltar ao sábado e domingo, com tamanho igual à regra de domingo (máx. 6 semanas).
 * Ex.: domingo a cada 3 semanas -> Sáb-Dom, Qui-Sex, Sex-Sáb. Nunca passa de 6 dias seguidos.
 */
export function seq5x2(cfg: Config): number[] {
  const L = Math.min(6, Math.max(2, cfg.sundayEveryWeeks || 6));
  return [5, ...Array.from({ length: L - 1 }, (_, k) => 6 - L + k)];
}

/**
 * Sequência de folgas da 6x1 rotativa: começa no domingo e recua pela semana.
 * Na volta para o domingo a segunda também vira folga, para nunca passar de 6 dias seguidos.
 */
export function seq6x1(cfg: Config): number[] {
  const L = Math.min(7, Math.max(2, cfg.sundayEveryWeeks || 7));
  return Array.from({ length: L }, (_, k) => Math.round(6 - (k * 6) / (L - 1)));
}

/**
 * 5x2 rotativa com domingo a cada menos de 6 semanas: cada pessoa tem um par fixo de folga na semana
 * (ex.: Ter e Qua) e, a cada L semanas, troca por "dia seguinte + domingo" (ex.: Qua e Dom).
 * Assim o domingo gira sem empilhar folgas no fim de semana, e nunca passa de 6 dias seguidos.
 */
export function sundayCycle5x2(cfg: Config): number {
  const L = Math.min(6, Math.max(2, cfg.sundayEveryWeeks || 6));
  return L < 6 ? L : 0;
}

/**
 * 4x2 com 2 folgas por semana: o par de folga recua um dia por semana (blocos de 4 dias de trabalho)
 * e, a cada 7 semanas, uma semana com segunda e domingo fecha o ciclo. Toda semana do calendário tem
 * exatamente 2 folgas, cada dia da semana recebe folga 2 vezes no ciclo e ninguém passa de 5 dias seguidos.
 */
export const SEQ_4X2_WEEKLY: [number, number][] = [[5, 6], [4, 5], [3, 4], [2, 3], [1, 2], [0, 1], [0, 6]];

/** Quantas fases distintas o modelo tem (quantos "pontos de partida" uma pessoa pode ter). */
export function phaseCount(cfg: Config): number {
  switch (cfg.model) {
    case '5x2': return cfg.rotate ? (sundayCycle5x2(cfg) ? 5 * sundayCycle5x2(cfg) : seq5x2(cfg).length) : 6;
    case '6x1': return cfg.rotate ? seq6x1(cfg).length : 7;
    case '4x2': return cfg.weekly2 ? 7 : 6;
    case '12x36': return 2;
    default: {
      const s = cycleShape(cfg);
      return s.work + s.off;
    }
  }
}

export function phaseLabel(cfg: Config, p: number): string {
  switch (cfg.model) {
    case '5x2': {
      const L = sundayCycle5x2(cfg);
      if (cfg.rotate && L) return `Começa com folga ${PAIRS[p % 5]}, domingo na ${Math.floor(p / 5) + 1}ª semana`;
      return cfg.rotate ? `Começa com folga ${PAIRS[seq5x2(cfg)[p]]}` : `Folga ${PAIRS[p]}`;
    }
    case '6x1': return cfg.rotate ? `Começa com folga ${DN[seq6x1(cfg)[p]]}` : `Folga ${DN[p]}`;
    case '12x36': return p === 0 ? 'Equipe A' : 'Equipe B';
    case '4x2':
      if (cfg.weekly2) {
        const [a, b] = SEQ_4X2_WEEKLY[p % 7];
        return `Começa com folga ${DN[a]} e ${DN[b]}`;
      }
      return `Fase ${p + 1}`;
    default: return `Fase ${p + 1}`;
  }
}

/** Fase automática para a j-ésima pessoa de um grupo de g pessoas, espalhando as folgas. */
export function autoPhase(cfg: Config, j: number, g: number): number {
  const P = phaseCount(cfg);
  const k = Math.floor((j * P) / Math.max(g, 1)) % P;
  const L = cfg.model === '5x2' && cfg.rotate ? sundayCycle5x2(cfg) : 0;
  if (L) return (Math.floor((j * 5) / Math.max(g, 1)) % 5) + 5 * (j % L);
  if (cfg.model === '5x2' && !cfg.rotate) return (5 + k) % 6; // primeira pessoa folga no fim de semana
  if (cfg.model === '6x1' && !cfg.rotate) return (6 + k) % 7; // primeira folga no domingo
  return k;
}

/**
 * Diz se o padrão do modelo dá folga.
 * @param d índice do dia a partir da data de início
 * @param w semana do calendário (segunda a domingo) a partir da semana de início
 * @param wd dia da semana (0 = segunda)
 */
export function patternOff(cfg: Config, phase: number, d: number, w: number, wd: number): boolean {
  switch (cfg.model) {
    case '5x2': {
      // par de folga q cobre os dias q e q+1
      let q = phase;
      const L = cfg.rotate ? sundayCycle5x2(cfg) : 0;
      if (L) {
        // a cada ciclo o par de folga da semana anda 2 dias, para todo mundo pegar sábado e sexta de vez em quando;
        // a semana do domingo ainda usa o par do ciclo anterior, para nunca passar de 6 dias seguidos
        const t = Math.floor(phase / 5) + w;
        const c = Math.floor(t / L);
        const k = t % L;
        const pair = (cc: number) => (((phase % 5) + 2 * cc) % 5 + 5) % 5;
        const b = k === 0 ? pair(c - 1) : pair(c);
        return k === 0 ? wd === b + 1 || wd === 6 : wd === b || wd === b + 1;
      }
      if (cfg.rotate) {
        const seq = seq5x2(cfg);
        q = seq[(phase + w) % seq.length];
      }
      return wd === q || wd === q + 1;
    }
    case '6x1': {
      if (!cfg.rotate) return wd === phase;
      const seq = seq6x1(cfg);
      const k = (phase + w) % seq.length;
      return wd === seq[k] || (k === 0 && w > 0 && wd === 0);
    }
    case '4x2': {
      if (cfg.weekly2) {
        const pair = SEQ_4X2_WEEKLY[(phase + w) % 7];
        return wd === pair[0] || wd === pair[1];
      }
      return (d + phase) % 6 >= 4;
    }
    case '12x36':
      return (d + phase) % 2 === 1;
    default: {
      const s = cycleShape(cfg);
      return (d + phase) % (s.work + s.off) >= s.work;
    }
  }
}

/** Desenho do padrão: sequência de T/F para ilustrar o modelo. */
export function patternPreview(cfg: Pick<Config, 'model' | 'customWork' | 'customOff'>, len = 14): boolean[] {
  const s = cycleShape(cfg);
  const L = s.work + s.off;
  return Array.from({ length: len }, (_, i) => i % L < s.work);
}
