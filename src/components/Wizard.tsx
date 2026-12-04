import { useEffect, useState } from 'react';
import { PERSON_COLORS, PRESETS, uid } from '../engine/presets';
import type { Plan } from '../engine/types';
import { Icon } from './ui';

/** Montar em 2 minutos: negócio, equipe e quantos precisa por dia. */
export function Wizard({ current, onDone, onClose }: { current: Plan; onDone: (p: Plan) => void; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [presetId, setPreset] = useState(PRESETS[0].id);
  const preset = PRESETS.find((p) => p.id === presetId)!;
  const sample = preset.build();
  const [company, setCompany] = useState(current.cfg.brand.name);
  const [names, setNames] = useState('');
  const [min, setMin] = useState<number | null>(null);
  const [weekend, setWeekend] = useState(true);
  const multi = sample.cfg.useShifts && sample.cfg.shifts.length > 1;
  const baseMin = multi ? sample.cfg.shifts[0].min : sample.cfg.single.min;
  const effMin = min ?? baseMin;
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const list = names.split(/[\n,;]/).map((n) => n.trim()).filter(Boolean);

  const build = () => {
    const p = preset.build();
    const roles = p.cfg.roles;
    const people = (list.length ? list : p.people.map((x) => x.name)).slice(0, 200).map((n, j) => {
      const a = roles.length ? roles[j % roles.length].id : '';
      const b = roles.length > 1 ? roles[(j + 1) % roles.length].id : '';
      return { id: uid(), name: n.slice(0, 40), color: PERSON_COLORS[j % PERSON_COLORS.length], shift: 'auto', phase: -1, absences: [], roles: roles.length ? [a, b].filter(Boolean) : [] };
    });
    const cfg = { ...p.cfg, brand: { ...current.cfg.brand, name: company.trim() } };
    if (multi) cfg.shifts = cfg.shifts.map((s) => ({ ...s, min: effMin }));
    else cfg.single = { ...cfg.single, min: effMin };
    cfg.peakDays = weekend ? [5, 6] : [];
    cfg.peakExtra = weekend ? Math.max(1, cfg.peakExtra) : cfg.peakExtra;
    onDone({ cfg, people });
  };

  return (
    <div className="modal-scrim" onClick={onClose}>
      <div className="modal wiz" role="dialog" aria-modal="true" aria-labelledby="wz-t" onClick={(e) => e.stopPropagation()}>
        <header className="modal-h">
          <div>
            <p className="wz-step">Passo {step + 1} de 3</p>
            <h2 id="wz-t">{['Qual é o seu negócio?', 'Quem trabalha com você?', 'Quantos precisa por dia?'][step]}</h2>
          </div>
          <button type="button" className="x round" aria-label="Fechar" onClick={onClose}><Icon n="close" /></button>
        </header>
        <div className="wz-bar"><i style={{ width: `${((step + 1) / 3) * 100}%` }} /></div>

        {step === 0 && (
          <div className="wz-biz">
            {PRESETS.map((p) => (
              <button key={p.id} type="button" aria-pressed={p.id === presetId} onClick={() => { setPreset(p.id); setMin(null); }}>
                <b>{p.label}</b>
                <span>{p.desc}</span>
              </button>
            ))}
          </div>
        )}

        {step === 1 && (
          <>
            <div className="f">
              <label htmlFor="wz-co">Nome da empresa</label>
              <input id="wz-co" type="text" value={company} maxLength={48} placeholder={`Ex.: ${preset.label} Bom Dia`} onChange={(e) => setCompany(e.target.value)} />
            </div>
            <div className="f">
              <label htmlFor="wz-n">Nomes da equipe, um por linha</label>
              <textarea id="wz-n" rows={7} value={names} onChange={(e) => setNames(e.target.value)} placeholder={sample.people.map((x) => x.name).join('\n')} />
              <small>{list.length ? `${list.length} ${list.length === 1 ? 'pessoa' : 'pessoas'}.` : `Se deixar em branco, uso uma equipe de exemplo com ${sample.people.length} pessoas.`}{sample.cfg.roles.length ? ` Depois você marca o que cada um sabe fazer (${sample.cfg.roles.map((r) => r.name).join(', ')}).` : ''}</small>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="wz-row">
              <span>{multi ? 'Pessoas por turno' : 'Pessoas por dia'}</span>
              <div className="stepper big">
                <button type="button" aria-label="Menos" onClick={() => setMin(Math.max(1, effMin - 1))}>−</button>
                <b className="num">{effMin}</b>
                <button type="button" aria-label="Mais" onClick={() => setMin(Math.min(50, effMin + 1))}>+</button>
              </div>
            </div>
            <label className="chk"><input type="checkbox" checked={weekend} onChange={(e) => setWeekend(e.target.checked)} /> Sábado e domingo com mais movimento</label>
            <p className="desc">Dá para ajustar tudo depois: turnos, funções, feriados, férias e regras.</p>
          </>
        )}

        <div className="modal-actions">
          {step > 0 ? <button type="button" className="btn" onClick={() => setStep(step - 1)}>Voltar</button> : <span />}
          {step < 2 ? (
            <button type="button" className="btn yellow big" onClick={() => setStep(step + 1)}>Continuar</button>
          ) : (
            <button type="button" className="btn yellow big" onClick={build}>Montar a escala</button>
          )}
        </div>
      </div>
    </div>
  );
}
