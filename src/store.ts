import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizePlan, samplePlan } from './engine/presets';
import { decodePlan } from './engine/share';
import type { Plan } from './engine/types';

const KEY = 'montesuaescala:v1';

function loadLocal(): Plan | null {
  try {
    return normalizePlan(JSON.parse(localStorage.getItem(KEY) || 'null'));
  } catch {
    return null;
  }
}

/** Estado do plano com desfazer/refazer, salvo no navegador e carregável por link (#e=...). */
export function usePlan() {
  const [plan, setPlanState] = useState<Plan>(() => loadLocal() ?? samplePlan());
  const past = useRef<Plan[]>([]);
  const future = useRef<Plan[]>([]);
  const [, force] = useState(0);
  const [fromLink, setFromLink] = useState(false);

  // abre um plano compartilhado por link
  useEffect(() => {
    const m = location.hash.match(/^#e=(.+)$/);
    if (!m) return;
    decodePlan(m[1]).then((p) => {
      const n = normalizePlan(p);
      if (n) {
        past.current.push(plan);
        setPlanState(n);
        setFromLink(true);
      }
      history.replaceState(null, '', location.pathname + location.search);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(plan));
      } catch {
        /* armazenamento indisponível: segue só em memória */
      }
    }, 250);
    return () => clearTimeout(t);
  }, [plan]);

  /** Aplica uma mudança. `coalesce` junta mudanças seguidas do mesmo campo (ex.: digitação) num só passo de desfazer. */
  const lastKey = useRef<{ k: string; t: number } | null>(null);
  const update = useCallback((fn: (p: Plan) => Plan, coalesce?: string) => {
    setPlanState((cur) => {
      const next = fn(cur);
      if (next === cur) return cur;
      const now = Date.now();
      const same = coalesce && lastKey.current && lastKey.current.k === coalesce && now - lastKey.current.t < 1200;
      if (!same) {
        past.current.push(cur);
        if (past.current.length > 80) past.current.shift();
      }
      lastKey.current = coalesce ? { k: coalesce, t: now } : null;
      future.current = [];
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    setPlanState((cur) => {
      future.current.push(cur);
      return prev;
    });
    lastKey.current = null;
    force((x) => x + 1);
  }, []);

  const redo = useCallback(() => {
    const nxt = future.current.pop();
    if (!nxt) return;
    setPlanState((cur) => {
      past.current.push(cur);
      return nxt;
    });
    lastKey.current = null;
    force((x) => x + 1);
  }, []);

  return { plan, update, undo, redo, canUndo: past.current.length > 0, canRedo: future.current.length > 0, fromLink, clearFromLink: () => setFromLink(false) };
}

export type Update = ReturnType<typeof usePlan>['update'];
