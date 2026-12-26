// Netlify Function v2 · POST /api/create-premium-checkout
//
// Cria sessao de Stripe Checkout pra Biblioteca Premium.
// Produto unico (R$ 297 cartao / R$ 267,30 Pix) com acesso vitalicio
// aos 14 PDFs principais + atualizacoes futuras + certificado.
//
// Body: { nome, email, whatsapp, metodo: 'card'|'pix' }
// Resposta: { url: 'https://checkout.stripe.com/...' }
//
// Variaveis de ambiente esperadas no Netlify:
//   STRIPE_SECRET_KEY           — sk_live_... ou sk_test_...
//   STRIPE_PRICE_PREMIUM_CARD   — price_... (R$ 297, parcelado ate 12x)
//   STRIPE_PRICE_PREMIUM_PIX    — price_... (R$ 267,30 a vista)

import Stripe from 'stripe';

export const config = {
  path: ['/api/create-premium-checkout', '/.netlify/functions/create-premium-checkout'],
};

const SITE = 'https://bastidoresdasindicatura.com.br';

const PRICE_MAP = {
  card: 'STRIPE_PRICE_PREMIUM_CARD',
  pix:  'STRIPE_PRICE_PREMIUM_PIX',
};

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  if (!process.env.STRIPE_SECRET_KEY) {
    return json({error: 'STRIPE_SECRET_KEY nao configurada no Netlify'}, 500);
  }

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON invalido'}, 400); }

  const metodo = body.metodo === 'pix' ? 'pix' : 'card';
  const priceVar = PRICE_MAP[metodo];
  const priceId = process.env[priceVar];
  if (!priceId) return json({error: `Variavel ${priceVar} nao configurada no Netlify`}, 500);

  const cliente = {
    nome: String(body.nome || '').trim().slice(0, 120),
    email: String(body.email || '').trim().toLowerCase().slice(0, 200),
    whatsapp: String(body.whatsapp || '').replace(/\D/g, '').slice(0, 20),
    metodo,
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
        nome: cliente.nome,
        email: cliente.email,
        whatsapp: cliente.whatsapp,
        metodo,
      },
      payment_intent_data: {
        metadata: {
          produto: 'premium-biblioteca',
          metodo,
          nome: cliente.nome,
          whatsapp: cliente.whatsapp,
        },
      },
    };

    if (metodo === 'pix') {
      params.payment_method_types = ['pix'];
    } else {
      params.payment_method_types = ['card'];
      params.payment_method_options = {
        card: { installments: {enabled: true} },
      };
    }

    const session = await stripe.checkout.sessions.create(params);
    return json({url: session.url});
  } catch (err) {
    console.error('[create-premium-checkout]', err.message);
    return json({error: 'Falha ao criar checkout: ' + err.message}, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: {'Content-Type': 'application/json; charset=utf-8'},
  });
}
