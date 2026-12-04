import type { Plan } from './types';

const b64url = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** Codifica o plano num trecho de link (#e=...), comprimido quando o navegador permite. */
export async function encodePlan(plan: Plan): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(plan));
  if (typeof CompressionStream !== 'undefined') {
    return 'z' + b64url(await pipe(raw, new CompressionStream('deflate-raw')));
  }
  return 'j' + b64url(raw);
}

export async function decodePlan(code: string): Promise<Plan | null> {
  try {
    const kind = code[0];
    const bytes = fromB64url(code.slice(1));
    const raw = kind === 'z' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes;
    const plan = JSON.parse(new TextDecoder().decode(raw)) as Plan;
    return plan && plan.cfg && Array.isArray(plan.people) ? plan : null;
  } catch {
    return null;
  }
}
