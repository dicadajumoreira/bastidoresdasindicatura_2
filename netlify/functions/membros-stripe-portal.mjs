// Netlify Function v2 · POST /api/membros-stripe-portal
// Cria uma sessao do Stripe Customer Portal e devolve a URL. O membro
// usa essa pagina pra trocar cartao, atualizar dados de cobranca e
// baixar recibos.
//
// Body: { token, returnUrl? }
// Resposta: { ok, url } ou { error }

import { getStore } from '@netlify/blobs';
import Stripe from 'stripe';
import { verify, authSecret } from '../lib/auth-token.mjs';
import { findLeadByEmail } from '../lib/members-email-index.mjs';

export const config = {
  path: ['/api/membros-stripe-portal', '/.netlify/functions/membros-stripe-portal'],
};

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  const stripeSecret = process.env.STRIPE_SECRET_KEY;
  if (!stripeSecret) return json({error: 'Pagamento nao configurado. Fale com a gente.'}, 500);

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON invalido'}, 400); }

  const token = String(body.token || '');
  if (!token) return json({error: 'Sessao expirada.'}, 401);

  const secret = authSecret();
  const payload = verify(token, secret);
  if (!payload || !payload.email || (payload.type !== 'membros' && payload.type !== 'membros-session')) {
    return json({error: 'Sessao expirada.'}, 401);
  }

  const email = String(payload.email).toLowerCase();
  const lookup = await findLeadByEmail(email);
  if (!lookup.lead) return json({error: 'Cadastro nao encontrado.'}, 404);

  // Carrega o lead cru pra pegar o stripeCustomerId
  let lead;
  try {
    const store = getStore({name: 'leads', consistency: 'strong'});
    lead = await store.get(lookup.lead.id, {type: 'json'});
  } catch (err) {
    return json({error: 'Falha ao carregar: ' + err.message}, 500);
  }
  if (!lead) return json({error: 'Cadastro nao encontrado.'}, 404);

  const stripe = new Stripe(stripeSecret, {apiVersion: '2024-06-20'});
  let customerId = lead.stripeCustomerId;

  // Se o lead pagou pelo Stripe mas o customer ID nao foi guardado (ex.:
  // compra anterior ao commit que salva customerId), tenta recuperar pelo
  // e-mail via Stripe API.
  if (!customerId) {
    try {
      const search = await stripe.customers.list({email, limit: 1});
      if (search.data && search.data.length > 0) {
        customerId = search.data[0].id;
        // Persiste pra proximas chamadas
        try {
          const store = getStore({name: 'leads', consistency: 'strong'});
          await store.setJSON(lead.id, {...lead, stripeCustomerId: customerId});
        } catch {}
      }
    } catch (err) {
      console.error('[membros-stripe-portal] stripe customer search failed:', err.message);
    }
  }

  if (!customerId) {
    return json({
      error: 'Voce ainda nao tem pagamento pela Stripe. Compre a Biblioteca Premium ou a Mentoria pra abrir o portal.',
    }, 404);
  }

  // Monta returnUrl (de volta pra Area de Membros)
  const origin = new URL(req.url).origin;
  const returnUrl = String(body.returnUrl || `${origin}/membros/?tab=dados`);

  try {
    // Usa a configuração padrão do painel da Stripe. Se não houver, a primeira ativa.
    const {data} = await stripe.billingPortal.configurations.list({active: true, limit: 10});
    const config = data.find((c) => c.is_default) || data[0];
    const portal = await stripe.billingPortal.sessions.create({
      customer: customerId,
      ...(config ? {configuration: config.id} : {}),
      return_url: returnUrl,
    });
    return json({ok: true, url: portal.url});
  } catch (err) {
    console.error('[membros-stripe-portal] portal session create failed:', err.message);
    // Erro comum: portal nao configurado no Dashboard
    if (/No configuration provided/i.test(err.message || '')) {
      return json({
        error: 'Portal de pagamento ainda nao foi configurado no painel da Stripe. Fale com a gente.',
      }, 503);
    }
    return json({error: 'Não consegui abrir o portal agora. Tente de novo em um minuto.'}, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: {'Content-Type': 'application/json; charset=utf-8'},
  });
}
