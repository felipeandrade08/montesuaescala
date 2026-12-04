/** Avatar ilustrado gerado a partir do id da pessoa: sempre o mesmo rosto para a mesma pessoa. */
const SKIN = ['#f6d3b3', '#e8b48f', '#c98b5e', '#a26a43', '#6f4428'];
const HAIR = ['#2b1d14', '#5a3a22', '#8b5a2b', '#d9a441', '#1d1d1d', '#a0522d'];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function Avatar({ id, color, size = 32 }: { id: string; color: string; size?: number }) {
  const h = hash(id);
  const skin = SKIN[h % SKIN.length];
  const hair = HAIR[(h >> 3) % HAIR.length];
  const style = (h >> 6) % 5;
  const shirt = color;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="avatar">
      <circle cx="20" cy="20" r="20" fill="#fff" />
      {style === 1 && <path d="M8 22c0-10 5-15 12-15s12 5 12 15v10H8z" fill={hair} />}
      {style === 3 && <circle cx="20" cy="9" r="6" fill={hair} />}
      <path d="M6 40c1-8 7-11 14-11s13 3 14 11z" fill={shirt} />
      <rect x="17" y="24" width="6" height="6" rx="2" fill={skin} />
      <ellipse cx="20" cy="18" rx="8.5" ry="9.5" fill={skin} />
      {style === 0 && <path d="M11 17c0-7 4-10 9-10s9 3 9 10c-2-3-5-5-9-5s-7 2-9 5z" fill={hair} />}
      {style === 1 && <path d="M11 17c0-6 4-9 9-9s9 3 9 9c-3-2-6-4-9-4s-6 2-9 4z" fill={hair} />}
      {style === 2 && (
        <g fill={hair}>
          {[11, 14, 17, 20, 23, 26, 29].map((x, i) => <circle key={i} cx={x} cy={i % 2 ? 9 : 10.5} r="3.4" />)}
        </g>
      )}
      {style === 3 && <path d="M11.5 16c0-6 4-8.5 8.5-8.5s8.5 2.5 8.5 8.5c-2-2.5-5-3.5-8.5-3.5s-6.5 1-8.5 3.5z" fill={hair} />}
      {style === 4 && <path d="M12 14c1-4 4-6 8-6s7 2 8 6c-2-1-5-1.5-8-1.5s-6 .5-8 1.5z" fill={hair} />}
      <circle cx="16.8" cy="18.5" r="1.2" fill="#1b2430" />
      <circle cx="23.2" cy="18.5" r="1.2" fill="#1b2430" />
      <path d="M17 22.5c1.8 1.6 4.2 1.6 6 0" stroke="#1b2430" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <circle cx="14.6" cy="21" r="1.4" fill="#f28b82" opacity=".45" />
      <circle cx="25.4" cy="21" r="1.4" fill="#f28b82" opacity=".45" />
    </svg>
  );
}
