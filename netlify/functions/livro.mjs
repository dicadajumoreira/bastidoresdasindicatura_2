// Netlify Function v2 · /api/livro
// O livro avulso, fora dos planos.
//
// GET  ?t=...  abre o PDF. O endereço sai pronto do login da Área de Membros
//              (enderecosDosLivros, em netlify/lib/livros.mjs). Aqui confere
//              de novo se a pessoa tem o livro: devolveu o dinheiro, fechou.
// POST         compra pela página /livro/ ou pela inicial, sem conta aberta.
//              Body: { nome, email, whatsapp, metodo: 'card' | 'pix', de? }
//              de: 'inicio' faz quem desiste voltar pra página inicial.
//              Resposta: { url }
//
// Quem já está na Área de Membros compra por membros-checkout.mjs. Nos dois
// casos quem entrega é o stripe-webhook, depois do pagamento.

import Stripe from 'stripe';
import { verify, authSecret } from '../lib/auth-token.mjs';
import { findLeadByEmail } from '../lib/members-email-index.mjs';
import { LIVRO, LIVROS, abrirLivro } from '../lib/livros.mjs';
import { metadataDe, itemDoCheckout } from '../lib/ofertas.mjs';
import { criarSessao, erroDoCheckout } from '../lib/stripe-checkout.mjs';

export const config = {
  path: ['/api/livro', '/.netlify/functions/livro'],
};

const SITE = 'https://bastidoresdasindicatura.com.br';

export default async (req) => {
  if (req.method === 'GET') return entregar(req);
  if (req.method === 'POST') return vender(req);
  return json({error: 'Method not allowed'}, 405);
};

async function entregar(req) {
  const payload = verify(new URL(req.url).searchParams.get('t') || '', authSecret());
  const livro = payload && payload.type === 'livro' && LIVROS[payload.livro] ? payload.livro : null;
  // Endereço vencido ou copiado de outro lugar: volta pra Área de Membros, que
  // faz um novo pra quem tem o livro.
  const paraAConta = new Response(null, {status: 302, headers: {Location: '/membros/', 'Cache-Control': 'no-store'}});
  if (!livro) return paraAConta;

  const {lead, indexMissing} = await findLeadByEmail(payload.email);
  if (indexMissing) return aviso('Não consegui conferir sua conta agora. Tente de novo em um minuto.', 503);
  if (!lead || !(lead.livros || []).includes(livro)) return paraAConta;

  try {
    return new Response(await abrirLivro(livro), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${LIVROS[livro].arquivo}"`,
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, noarchive',
        'Referrer-Policy': 'no-referrer',
      },
    });
  } catch (err) {
    console.error('[livro] entrega:', err.message);
    return aviso('O livro não abriu agora. Tente de novo em um minuto ou escreva pra contato@dicadajumoreira.com.br.', 500);
  }
}

async function vender(req) {
  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON inválido'}, 400); }

  const nome = String((body && body.nome) || '').trim().slice(0, 120);
  const email = String((body && body.email) || '').trim().toLowerCase().slice(0, 200);
  const whatsapp = String((body && body.whatsapp) || '').replace(/\D/g, '').slice(0, 20);
  const metodo = body && body.metodo === 'pix' ? 'pix' : 'card';
  if (!nome) return json({error: 'Preencha o seu nome.'}, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({error: 'Confira o seu e-mail. É por ele que o livro chega.'}, 400);

  const metadata = {...metadataDe('livro'), nome, email, whatsapp, metodo};
  try {
    // Nunca cobra por um arquivo que não abre.
    await abrirLivro(LIVRO);
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '');
    const session = await criarSessao(stripe, metodo, {email}, {
      line_items: [await itemDoCheckout(stripe, 'livro', metodo)],
      success_url: `${SITE}/livro/obrigado/`,
      cancel_url: body.de === 'inicio' ? `${SITE}/?comprar=livro` : `${SITE}/livro/`,
      metadata,
      payment_intent_data: {metadata},
    });
    return json({url: session.url});
  } catch (err) {
    console.error('[livro] venda:', err.message);
    const {status, error} = erroDoCheckout(err);
    return json({error}, status);
  }
}

function aviso(texto, status) {
  return new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>O livro não abriu</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#1A1C29;color:#F7F5F2;font:18px/1.6 Georgia,serif;text-align:center"><p style="max-width:440px;padding:24px">${texto}<br><br><a href="/membros/" style="color:#DABDA9">Voltar pra Área de Membros</a></p>`, {
    status, headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'},
  });
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'},
  });
}
