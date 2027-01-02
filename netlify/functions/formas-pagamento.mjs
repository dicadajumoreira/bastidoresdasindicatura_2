// Netlify Function v2 · GET /api/formas-pagamento
// Diz pras páginas de compra o que a conta da Stripe já pode receber.
// Sem `vendas`, elas mostram o aviso de "em breve". Sem `pix`, só cartão.

import Stripe from 'stripe';
import { formasAtivas } from '../lib/stripe-checkout.mjs';

export const config = {
  path: ['/api/formas-pagamento', '/.netlify/functions/formas-pagamento'],
};

export default async () => {
  const chave = process.env.STRIPE_SECRET_KEY;
  const formas = chave ? await formasAtivas(new Stripe(chave)) : {vendas: false, pix: false};
  return new Response(JSON.stringify(formas), {
    headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'},
  });
};
