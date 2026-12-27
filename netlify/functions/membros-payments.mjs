// Netlify Function v2 · POST /api/membros-payments
// Devolve os pagamentos do lead autenticado (de stripePayments no blob).
//
// Body: { token }
// Resposta: { ok, payments: [{sessionId, amount, currency, metodo, produto, tier, modalidade, paidAt}] }

import { getStore } from '@netlify/blobs';
import { verify } from '../lib/auth-token.mjs';
import { findLeadByEmail } from '../lib/members-email-index.mjs';

export const config = {
  path: ['/api/membros-payments', '/.netlify/functions/membros-payments'],
};

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON invalido'}, 400); }

  const token = String(body.token || '');
  if (!token) return json({error: 'Sessao expirada.'}, 401);

  const secret = process.env.AUTH_SECRET || 'bastidores-da-sindicatura-fallback';
  const payload = verify(token, secret);
  if (!payload || !payload.email || (payload.type !== 'membros' && payload.type !== 'membros-session')) {
    return json({error: 'Sessao expirada.'}, 401);
  }

  const email = String(payload.email).toLowerCase();
  const lookup = await findLeadByEmail(email);
  if (!lookup.lead) return json({error: 'Cadastro nao encontrado.'}, 404);

  try {
    const store = getStore({name: 'leads', consistency: 'strong'});
    const lead = await store.get(lookup.lead.id, {type: 'json'});
    const raw = Array.isArray(lead?.stripePayments) ? lead.stripePayments : [];
    // Ordena do mais recente pro mais antigo
    const payments = raw.slice().sort((a, b) => {
      const ta = a.paidAt ? new Date(a.paidAt).getTime() : 0;
      const tb = b.paidAt ? new Date(b.paidAt).getTime() : 0;
      return tb - ta;
    });
    return json({ok: true, payments});
  } catch (err) {
    return json({error: 'Falha ao carregar: ' + err.message}, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: {'Content-Type': 'application/json; charset=utf-8'},
  });
}
