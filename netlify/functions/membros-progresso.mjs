// Netlify Function v2 · POST /api/membros-progresso
// Guarda na conta o que o membro abriu, já leu e pôs na lista dele, pra
// aparecer igual no celular e no computador.
//
// Body: { token }             devolve { ok, progresso } (null se nunca salvou)
// Body: { token, progresso }  salva { abertos, lidos, lista }

import { getStore } from '@netlify/blobs';
import { verify, authSecret } from '../lib/auth-token.mjs';

export const config = {
  path: ['/api/membros-progresso', '/.netlify/functions/membros-progresso'],
};

// Só os códigos dos volumes (V01, V02..., IA01, da série IA na Vida Real, e L01, do livro), sem repetir.
const volumes = (v) => [...new Set((Array.isArray(v) ? v : []).filter((x) => /^(V\d{2,3}|IA\d{2}|L\d{2})$/.test(x)))].slice(0, 200);

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON inválido'}, 400); }

  const secret = authSecret();
  const payload = verify(String((body && body.token) || ''), secret);
  if (!payload || !payload.email || payload.type !== 'membros-session') {
    return json({error: 'Sua sessão expirou.'}, 401);
  }

  const store = getStore({name: 'member-progress', consistency: 'strong'});
  const email = String(payload.email).toLowerCase();
  try {
    if (!body.progresso) return json({ok: true, progresso: await store.get(email, {type: 'json'})});
    const {abertos, lidos, lista} = body.progresso;
    await store.setJSON(email, {
      abertos: volumes(abertos), lidos: volumes(lidos), lista: volumes(lista), updatedAt: new Date().toISOString(),
    });
    return json({ok: true});
  } catch (err) {
    console.error('[membros-progresso]', err.message);
    return json({error: 'Não consegui salvar agora.'}, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'},
  });
}
