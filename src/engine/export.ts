import { addDays, DN, fmtDM, fmtDMY, hm, parseISO, toISO } from './dates';
import { shiftSpan } from './shifts';
import type { Cell, Plan, Schedule } from './types';

export function cellText(sc: Schedule, c: Cell): string {
  switch (c.s) {
    case 'T': return sc.shifts.length > 1 ? sc.shifts[c.shift].name : 'Trabalho';
    case 'H': return 'Feriado';
    case 'A': return c.abs === 'ferias' ? 'Férias' : c.abs === 'atestado' ? 'Atestado' : 'Ausente';
    default: return 'Folga';
  }
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV com ";" e BOM, que o Excel em português abre direto com acentos. */
export function toCSV(sc: Schedule): string {
  const multi = sc.shifts.length > 1;
  const head = ['Data', 'Dia', 'Feriado', ...sc.plan.people.map((p) => p.name), ...(multi ? sc.shifts.map((s) => `Equipe ${s.name}`) : []), 'Total na escala'];
  const rows = sc.days.map((d) => [
    fmtDMY(d.date),
    DN[d.wd],
    d.hol?.name ?? '',
    ...d.cells.map((c) => cellText(sc, c)),
    ...(multi ? d.cov : []),
    d.total,
  ]);
  return '﻿' + [head, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
}

const icsDate = (iso: string, min: number) => {
  const d = addDays(parseISO(iso), Math.floor(min / 1440));
  const m = ((min % 1440) + 1440) % 1440;
  return `${toISO(d).replace(/-/g, '')}T${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}00`;
};
const icsEsc = (s: string) => s.replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');

/** Agenda .ics (Google Agenda, Outlook, iPhone) com os dias de trabalho e folgas de uma ou mais pessoas. */
export function toICS(sc: Schedule, personIdx: number[]): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Monte sua Escala//PT-BR', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${icsEsc(sc.plan.cfg.brand?.name ? `Escala · ${sc.plan.cfg.brand.name}` : 'Escala de trabalho')}`, 'X-WR-TIMEZONE:America/Sao_Paulo'];
  for (const i of personIdx) {
    const p = sc.plan.people[i];
    for (const d of sc.days) {
      const c = d.cells[i];
      const uid = `${p.id}-${d.iso}@montesuaescala`;
      lines.push('BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp}`);
      if (c.s === 'T') {
        const s = sc.shifts[c.shift];
        const st = hm(s.start);
        lines.push(
          `DTSTART;TZID=America/Sao_Paulo:${icsDate(d.iso, st)}`,
          `DTEND;TZID=America/Sao_Paulo:${icsDate(d.iso, st + shiftSpan(s))}`,
          `SUMMARY:${icsEsc(`${personIdx.length > 1 ? p.name + ': ' : ''}${sc.shifts.length > 1 ? 'Turno ' + s.name : 'Trabalho'}`)}`,
        );
      } else {
        lines.push(`DTSTART;VALUE=DATE:${d.iso.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${toISO(addDays(d.date, 1)).replace(/-/g, '')}`, `SUMMARY:${icsEsc(`${personIdx.length > 1 ? p.name + ': ' : ''}${cellText(sc, c)}`)}`, 'TRANSP:TRANSPARENT');
      }
      lines.push('END:VEVENT');
    }
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/** Texto pronto para colar no WhatsApp com a escala de uma semana. */
export function toWhatsApp(sc: Schedule, week: number): string {
  const days = sc.days.filter((d) => d.w === week);
  if (!days.length) return '';
  const multi = sc.shifts.length > 1;
  const brand = sc.plan.cfg.brand?.name ? ` · ${sc.plan.cfg.brand.name}` : '';
  const out = [`*Escala${brand} · ${sc.plan.cfg.model === 'custom' ? `${sc.plan.cfg.customWork}x${sc.plan.cfg.customOff}` : sc.plan.cfg.model} · ${fmtDM(days[0].date)} a ${fmtDM(days[days.length - 1].date)}*`, ''];
  if (multi) {
    for (const d of days) {
      out.push(`*${DN[d.wd]} ${fmtDM(d.date)}*${d.hol ? ` (${d.hol.name})` : ''}`);
      sc.shifts.forEach((s, k) => {
        const names = sc.plan.people.filter((_, i) => d.cells[i].s === 'T' && d.cells[i].shift === k).map((p) => p.name);
        out.push(`${s.name} ${s.start}–${s.end}: ${names.join(', ') || '—'}`);
      });
      out.push('');
    }
  } else {
    sc.plan.people.forEach((p, i) => {
      const off = days.filter((d) => d.cells[i].s !== 'T').map((d) => DN[d.wd]);
      out.push(`${p.name}: folga ${off.length ? off.join(', ') : 'nenhuma'}`);
    });
    const hol = days.filter((d) => d.hol);
    if (hol.length) out.push('', ...hol.map((d) => `Feriado: ${d.hol!.name} (${DN[d.wd]} ${fmtDM(d.date)})`));
  }
  return out.join('\n').trim();
}

export function toJSON(plan: Plan): string {
  return JSON.stringify({ app: 'montesuaescala', version: 1, ...plan }, null, 2);
}

export function download(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
