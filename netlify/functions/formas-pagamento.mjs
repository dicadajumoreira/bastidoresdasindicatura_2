// Netlify Function v2 · GET /api/formas-pagamento
// Diz pras páginas de compra o que a conta da Stripe já pode receber e quais
// formatos da Mentoria já encheram.
// Sem `vendas`, elas mostram o aviso de "em breve". Sem `pix`, só cartão.
// `esgotadas` traz 'experience' e/ou 'executive', nunca quantas vagas sobram.
//
// Toda visita à página inicial pergunta isso, então a resposta fica guardada
// por 1 minuto na Netlify. Quem confere de verdade é o checkout.

import Stripe from 'stripe';
import { formasAtivas } from '../lib/stripe-checkout.mjs';
import { turmasCheias } from '../lib/vagas-da-mentoria.mjs';

export const config = {
  path: ['/api/formas-pagamento', '/.netlify/functions/formas-pagamento'],
};

export default async () => {
  const chave = process.env.STRIPE_SECRET_KEY;
  const [formas, esgotadas] = await Promise.all([
    chave ? formasAtivas(new Stripe(chave)) : {vendas: false, pix: false},
    turmasCheias(),
  ]);
  return new Response(JSON.stringify({...formas, esgotadas}), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Netlify-CDN-Cache-Control': 'public, max-age=60, stale-while-revalidate=120',
    },
  });
};
