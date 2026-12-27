// Netlify Function v2 · POST /api/create-premium-checkout
//
// Cria sessao de Stripe Checkout pra Biblioteca Premium.
// Dois tiers:
//   - basico (R$ 97 cartao em 12x / R$ 87,30 Pix): 14 PDFs + atualizacoes
//   - plus   (R$ 197 cartao em 12x / R$ 177,30 Pix): tudo do basico +
//            12 encontros mensais ao vivo (60min) + grupo WhatsApp VIP
//
// Body: { nome, email, whatsapp, tier: 'basico'|'plus', metodo: 'card'|'pix' }
// Resposta: { url: 'https://checkout.stripe.com/...' }
//
// Variaveis de ambiente esperadas no Netlify:
//   STRIPE_SECRET_KEY                 — sk_live_... ou sk_test_...
//   STRIPE_PRICE_PREMIUM_BASICO_CARD  — price_... (R$ 97, 12x)
//   STRIPE_PRICE_PREMIUM_BASICO_PIX   — price_... (R$ 87,30 a vista)
//   STRIPE_PRICE_PREMIUM_PLUS_CARD    — price_... (R$ 197, 12x)
//   STRIPE_PRICE_PREMIUM_PLUS_PIX     — price_... (R$ 177,30 a vista)

import Stripe from 'stripe';
import { pixAtivo, criarSessao } from '../lib/stripe-checkout.mjs';

export const config = {
  path: ['/api/create-premium-checkout', '/.netlify/functions/create-premium-checkout'],
};

const SITE = 'https://bastidoresdasindicatura.com.br';

const PRICE_MAP = {
  'basico-card': 'STRIPE_PRICE_PREMIUM_BASICO_CARD',
  'basico-pix':  'STRIPE_PRICE_PREMIUM_BASICO_PIX',
  'plus-card':   'STRIPE_PRICE_PREMIUM_PLUS_CARD',
  'plus-pix':    'STRIPE_PRICE_PREMIUM_PLUS_PIX',
};

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  if (!process.env.STRIPE_SECRET_KEY) {
    return json({error: 'STRIPE_SECRET_KEY nao configurada no Netlify'}, 500);
  }

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON invalido'}, 400); }

  const tier = body.tier === 'plus' ? 'plus' : 'basico';
  const metodo = body.metodo === 'pix' ? 'pix' : 'card';
  const priceVar = PRICE_MAP[`${tier}-${metodo}`];
  const priceId = process.env[priceVar];
  if (!priceId) return json({error: `Variavel ${priceVar} nao configurada no Netlify`}, 500);

  // Decodifica o codigo de indicacao (?ref=...) em e-mail de quem indicou.
  // O frontend envia base64(email).
  let referredBy = '';
  if (body.ref) {
    try {
      const decoded = Buffer.from(String(body.ref), 'base64').toString('utf-8');
      if (decoded.includes('@') && decoded.length < 200) referredBy = decoded.toLowerCase().trim();
    } catch {}
  }

  const cliente = {
    nome: String(body.nome || '').trim().slice(0, 120),
    email: String(body.email || '').trim().toLowerCase().slice(0, 200),
    whatsapp: String(body.whatsapp || '').replace(/\D/g, '').slice(0, 20),
    tier,
    metodo,
    referredBy,
  };
  if (!cliente.nome || !cliente.email) {
    return json({error: 'Nome e e-mail sao obrigatorios'}, 400);
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

  try {
    const params = {
      mode: 'payment',
      line_items: [{price: priceId, quantity: 1}],
      customer_email: cliente.email,
      success_url: `${SITE}/premium/obrigado/?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${SITE}/premium/`,
      locale: 'pt-BR',
      metadata: {
        produto: 'premium-biblioteca',
        tier,
        nome: cliente.nome,
        email: cliente.email,
        whatsapp: cliente.whatsapp,
        metodo,
        ...(referredBy ? {referredBy} : {}),
      },
      payment_intent_data: {
        metadata: {
          produto: 'premium-biblioteca',
          tier,
          metodo,
          nome: cliente.nome,
          whatsapp: cliente.whatsapp,
          ...(referredBy ? {referredBy} : {}),
        },
      },
    };

    if (metodo === 'pix' && !(await pixAtivo(stripe))) {
      return json({error: 'O Pix ainda não está disponível. Escolha cartão pra continuar.'}, 409);
    }
    if (metodo === 'pix') {
      params.payment_method_types = ['pix'];
    } else {
      params.payment_method_types = ['card'];
      params.payment_method_options = {
        card: { installments: {enabled: true} },
      };
    }

    const session = await criarSessao(stripe, params);
    return json({url: session.url});
  } catch (err) {
    console.error('[create-premium-checkout]', err.message);
    return json({error: 'Não consegui abrir o pagamento agora. Tente de novo em um minuto ou escreva pra contato@dicadajumoreira.com.br.'}, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: {'Content-Type': 'application/json; charset=utf-8'},
  });
}
