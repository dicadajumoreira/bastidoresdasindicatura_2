// Netlify Function v2 · POST /api/membros-encontros
// Encontros mensais on-line do plano Plus.
//
// Body: { token }
//   Plus:  { ok, teamsLink, encontros } com gravação e material de apoio.
//   Outros membros: { ok, bloqueado: true, encontros } só com data, tema e
//   convidados, que são públicos. Link do Teams e gravação nunca saem daqui
//   pra quem não é Plus.

import { verify } from '../lib/auth-token.mjs';
import { findLeadByEmail } from '../lib/members-email-index.mjs';
import { loadEncontros } from '../lib/encontros-config.mjs';

export const config = {
  path: ['/api/membros-encontros', '/.netlify/functions/membros-encontros'],
};

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON inválido'}, 400); }

  const secret = process.env.AUTH_SECRET || 'bastidores-da-sindicatura-fallback';
  const payload = verify(String((body && body.token) || ''), secret);
  if (!payload || !payload.email || payload.type !== 'membros-session') {
    return json({error: 'Sua sessão expirou. Entre de novo na Área de Membros.'}, 401);
  }

  const {lead, indexMissing} = await findLeadByEmail(payload.email);
  if (indexMissing) return json({error: 'Não consegui conferir seu cadastro agora. Tente de novo em um minuto.'}, 503);
  if (!lead) return json({error: 'Cadastro não encontrado ou desativado.'}, 403);

  try {
    const {teamsLink, encontros} = await loadEncontros();
    if (lead.premiumTier !== 'plus') {
      return json({ok: true, bloqueado: true, encontros: encontros.map(({data, tema, convidados}) => ({data, tema, convidados}))});
    }
    return json({ok: true, teamsLink, encontros});
  } catch {
    return json({error: 'Não consegui carregar os encontros. Tente de novo em um minuto.'}, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'},
  });
}
