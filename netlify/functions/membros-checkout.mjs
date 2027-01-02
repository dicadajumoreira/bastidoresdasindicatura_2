// Netlify Function v2 · POST /api/membros-checkout
// Compra e upgrade de dentro da Área de Membros. A pessoa já está logada,
// então nome e e-mail vêm do cadastro: é um clique e cai no pagamento.
//
// Body: { token, produto, metodo: 'card' | 'pix' }
//   produto: basico | plus | upgrade-plus | experience | executive | upgrade-executive | livro
// Resposta: { url }
//
// Quem libera o acesso é o stripe-webhook, depois do pagamento.

import Stripe from 'stripe';
import { getStore } from '@netlify/blobs';
import { verify, authSecret } from '../lib/auth-token.mjs';
import { findLeadByEmail } from '../lib/members-email-index.mjs';
import { ofertas, metadataDe, itemDoCheckout } from '../lib/ofertas.mjs';
import { criarSessao, erroDoCheckout } from '../lib/stripe-checkout.mjs';
import { turmasCheias, TURMA_CHEIA } from '../lib/vagas-da-mentoria.mjs';

export const config = {
  path: ['/api/membros-checkout', '/.netlify/functions/membros-checkout'],
};

const AREA = 'https://bastidoresdasindicatura.com.br/membros/';

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON inválido'}, 400); }

  const secret = authSecret();
  const payload = verify(String((body && body.token) || ''), secret);
  if (!payload || !payload.email || payload.type !== 'membros-session') {
    return json({error: 'Sua sessão expirou. Entre de novo na Área de Membros.'}, 401);
  }

  const email = String(payload.email).toLowerCase();
  const {lead, indexMissing} = await findLeadByEmail(email);
  if (indexMissing) return json({error: 'Não consegui conferir seu cadastro agora. Tente de novo em um minuto.'}, 503);
  if (!lead) return json({error: 'Cadastro não encontrado ou desativado.'}, 403);

  const produto = String(body.produto || '');
  if (!ofertas(lead).includes(produto)) {
    return json({error: 'Essa opção não está disponível pro seu plano de hoje. Atualize a página pra ver as opções certas.'}, 409);
  }
  const turma = metadataDe(produto).modalidade;
  if (turma && (await turmasCheias()).includes(turma)) return json({error: TURMA_CHEIA}, 409);
  const metodo = body.metodo === 'pix' ? 'pix' : 'card';

  let customer = null;
  try {
    const cadastro = await getStore({name: 'leads', consistency: 'strong'}).get(lead.id, {type: 'json'});
    customer = (cadastro && cadastro.stripeCustomerId) || null;
  } catch {}

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '');
  const metadata = {...metadataDe(produto), nome: String(lead.nome || '').slice(0, 120), email, metodo};
  try {
    const session = await criarSessao(stripe, metodo, {email, customer}, {
      line_items: [await itemDoCheckout(stripe, produto, metodo)],
      success_url: `${AREA}?compra=ok`,
      cancel_url: `${AREA}?compra=cancelada`,
      metadata,
      payment_intent_data: {metadata},
    });
    return json({url: session.url});
  } catch (err) {
    console.error('[membros-checkout]', produto, metodo, err.message);
    const {status, error} = erroDoCheckout(err);
    return json({error}, status);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'},
  });
}
