// Netlify Function v2 · GET /api/formas-pagamento
// Diz pras páginas de compra se o Pix está ativo na conta da Stripe.
// Enquanto não estiver, elas mostram só cartão.

import Stripe from 'stripe';
import { pixAtivo } from '../lib/stripe-checkout.mjs';

export const config = {
  path: ['/api/formas-pagamento', '/.netlify/functions/formas-pagamento'],
};

export default async () => {
  const chave = process.env.STRIPE_SECRET_KEY;
  const pix = chave ? await pixAtivo(new Stripe(chave)) : false;
  return new Response(JSON.stringify({pix}), {
    headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'},
  });
};
