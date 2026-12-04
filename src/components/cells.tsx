import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { DL, fmtDM } from '../engine/dates';
import { shiftLetter } from '../engine/shifts';
import type { Cell, Day, OverrideValue, Person, Schedule, Shift } from '../engine/types';
import type { Update } from '../store';

/** Texto escuro ou claro, o que contrastar melhor com a cor de fundo. */
export function inkOn(hex: string): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#10223a' : '#ffffff';
}

export function cellLabel(c: Cell, shifts: Shift[]): string {
  if (c.s === 'T') return shifts.length > 1 ? shiftLetter(shifts[c.shift], shifts) : 'T';
  if (c.s === 'H') return 'FR';
  if (c.s === 'A') return c.abs === 'ferias' ? 'FÉ' : c.abs === 'atestado' ? 'AT' : 'AU';
  return 'F';
}

export function cellName(c: Cell, shifts: Shift[]): string {
  if (c.s === 'T') return shifts.length > 1 ? `turno ${shifts[c.shift].name}` : 'trabalho';
  if (c.s === 'H') return 'feriado de folga';
  if (c.s === 'A') return c.abs === 'ferias' ? 'férias' : c.abs === 'atestado' ? 'atestado' : 'ausente';
  return 'folga';
}

export function cellStyle(c: Cell, shifts: Shift[]): CSSProperties | undefined {
  if (c.s !== 'T' || shifts.length < 2) return undefined;
  const col = shifts[c.shift].color;
  return { background: col, color: inkOn(col) };
}

export interface MenuTarget {
  person: Person;
  pi: number;
  day: Day;
  rect: DOMRect;
}

/** Menu que abre ao tocar num dia: escolhe turno, folga ou volta ao automático. */
export function CellMenu({ target, sc, update, onClose, onSwap }: { target: MenuTarget; sc: Schedule; update: Update; onClose: () => void; onSwap: (aId: string, iso: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const key = `${target.person.id}|${target.day.iso}`;
  const cur = sc.plan.cfg.overrides[key];
  const cell = target.day.cells[target.pi];

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const r = target.rect;
    let left = r.left + r.width / 2 - w / 2;
    left = Math.max(8, Math.min(window.innerWidth - w - 8, left));
    let top = r.bottom + 8;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 8);
    setPos({ left, top });
  }, [target]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onScroll = () => onClose();
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', onScroll, true);
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [onClose]);

  const set = (v: OverrideValue | null) => {
    update((p) => {
      const ov = { ...p.cfg.overrides };
      if (v) ov[key] = v;
      else delete ov[key];
      return { ...p, cfg: { ...p.cfg, overrides: ov } };
    });
    onClose();
  };

  return (
    <div className="menu" ref={ref} role="dialog" aria-label="Ajustar dia" style={{ left: pos.left, top: pos.top }}>
      <p className="menu-h">
        <b>{target.person.name}</b> · {DL[target.day.wd]} {fmtDM(target.day.date)}
        {target.day.hol && <span className="hol-tag">{target.day.hol.name}</span>}
      </p>
      {cell.s === 'A' ? (
        <p className="desc">Dia de {cellName(cell, sc.shifts)}. Mude as ausências em Equipe.</p>
      ) : (
        <div className="menu-opts">
          {sc.shifts.map((s) => {
            const v = `T:${s.id}` as OverrideValue;
            const active = cell.s === 'T' && sc.shifts[cell.shift].id === s.id;
            return (
              <button key={s.id} type="button" aria-pressed={active} onClick={() => set(v)}>
                <i style={{ background: s.color }} />
                {sc.shifts.length > 1 ? `${s.name} ${s.start}–${s.end}` : 'Trabalho'}
              </button>
            );
          })}
          <button type="button" aria-pressed={cell.s === 'F' || cell.s === 'H'} onClick={() => set('F')}>
            <i className="off" />
            Folga
          </button>
          {(cell.s === 'T' || cell.s === 'F') && (
            <button type="button" className="reset" onClick={() => { onClose(); onSwap(target.person.id, target.day.iso); }}>
              Trocar com alguém…
            </button>
          )}
          {cur && (
            <button type="button" className="reset" onClick={() => set(null)}>
              Voltar ao automático
            </button>
          )}
        </div>
      )}
    </div>
  );
}
