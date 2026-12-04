import { useEffect, useRef, useState } from 'react';

export const AUTHOR = {
  name: 'Felipe Andrade',
  github: 'https://github.com/felipeandrade08',
  repo: 'https://github.com/felipeandrade08/montesuaescala',
};

const KEY = 'montesuaescala:creditos';

/** Popup de créditos: aparece ao abrir o site (uma vez por visita) e pode ser reaberto pelo rodapé. */
export function Credits({ open, onClose, onStart }: { open: boolean; onClose: () => void; onStart: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="credits-scrim" onClick={onClose}>
      <div className="credits" role="dialog" aria-modal="true" aria-labelledby="credits-title" onClick={(e) => e.stopPropagation()}>
        <div className="credits-art" aria-hidden="true">
          {Array.from({ length: 21 }, (_, i) => (
            <i key={i} className={[3, 5, 6, 9, 12, 13, 17, 20].includes(i) ? 'o' : 'w'} style={{ animationDelay: `${i * 35}ms` }} />
          ))}
        </div>
        <p className="credits-kicker">Monte sua Escala</p>
        <h2 id="credits-title">
          Criado por <span>{AUTHOR.name}</span>
        </h2>
        <p className="credits-text">A escala da sua equipe em 2 minutos, já nas regras da EC 141/2026: turnos 24h, funções, folgas justas e custos. Grátis e de código aberto.</p>
        <div className="credits-actions">
          <button ref={ref} type="button" className="btn yellow big" onClick={() => { onClose(); onStart(); }}>
            Montar minha escala
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Ver o exemplo
          </button>
          <a className="btn" href={AUTHOR.github} target="_blank" rel="noreferrer">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.7 1.7.3 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5z" /></svg>
            Ver no GitHub
          </a>
        </div>
      </div>
    </div>
  );
}

export function useCreditsOnOpen() {
  const [open, setOpen] = useState(() => {
    try {
      return sessionStorage.getItem(KEY) !== '1';
    } catch {
      return true;
    }
  });
  const close = () => {
    setOpen(false);
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {
      /* sem armazenamento: só fecha */
    }
  };
  return { open, close, show: () => setOpen(true) };
}
