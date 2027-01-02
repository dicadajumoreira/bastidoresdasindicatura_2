// Netlify Function v2 · POST /api/stripe-webhook
//
// Recebe eventos do Stripe (configurar em Dashboard > Developers > Webhooks).
// Quando vem checkout.session.completed, cria/atualiza o lead quente:
//   - origem: 'mentoria-paga'
//   - mentoria: true + modalidade do plano comprado
//   - dados do aluno do metadata da sessao
// E manda e-mail de boas-vindas com instrucao pra criar senha na Area
// de Membros. Livro avulso segue caminho próprio (processLivroCheckout): não
// dá plano nem Mentoria.
//
// Quando vem charge.refunded, tira o acesso que aquela compra deu
// (netlify/lib/reembolso.mjs).
//
// Variaveis de ambiente esperadas:
//   STRIPE_SECRET_KEY      — sk_live_... ou sk_test_...

import Stripe from 'stripe';
import { getStore } from '@netlify/blobs';
import { linkDeAcesso } from '../lib/link-de-acesso.mjs';
import { registrarReembolso, vendaDaqui } from '../lib/reembolso.mjs';
import { LIVROS, juntarLivros } from '../lib/livros.mjs';
import { toE164 } from '../lib/wa-phone.mjs';
import { registrarCompra, juntarAcesso, acessoAtual, dataBR, PRIMEIRO_ENCONTRO } from '../lib/premium-access.mjs';

export const config = {
  path: ['/api/stripe-webhook', '/.netlify/functions/stripe-webhook'],
};

const SITE = 'https://bastidoresdasindicatura.com.br';
const FROM = 'Bastidores da Sindicatura <contato@dicadajumoreira.com.br>';

export default async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', {status: 405});

  if (!process.env.STRIPE_SECRET_KEY) {
    return new Response('STRIPE_SECRET_KEY não configurada', {status: 500});
  }

  let aviso;
  try { aviso = await req.json(); } catch { return new Response('JSON inválido', {status: 400}); }
  const id = String(aviso?.data?.object?.id || '');

  // Pagamento confirmado. O segundo evento cobre meios que confirmam depois
  // de a pessoa fechar o checkout.
  if (aviso?.type === 'checkout.session.completed' || aviso?.type === 'checkout.session.async_payment_succeeded') {
    if (!/^cs_\w+$/.test(id)) return new Response('Sessão inválida', {status: 400});

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    try {
      // Do aviso só se aproveita o número da sessão. Quem pagou, o quê e quanto
      // vem sempre da própria Stripe, então aviso inventado não libera nada.
      const session = await stripe.checkout.sessions.retrieve(id);
      await processCheckoutCompleted(stripe, session);
    } catch (err) {
      console.error('[stripe-webhook] erro processando session:', err.message);
      if (err.statusCode === 404) return new Response('Sessão não encontrada', {status: 400});
      // Devolve erro pra Stripe tentar de novo: a pessoa ja pagou e ainda
      // nao tem acesso. Repetir e seguro, cada sessao so conta uma vez.
      return new Response('Falha ao registrar a compra', {status: 500});
    }
  }
  // Dinheiro devolvido. Também só se aproveita o número, e o resto vem da Stripe.
  if (aviso?.type === 'charge.refunded') {
    if (!/^(ch|py)_\w+$/.test(id)) return new Response('Cobrança inválida', {status: 400});
    try {
      await registrarReembolso(new Stripe(process.env.STRIPE_SECRET_KEY), id);
    } catch (err) {
      console.error('[stripe-webhook] erro no reembolso:', err.message);
      if (err.statusCode === 404) return new Response('Cobrança não encontrada', {status: 400});
      return new Response('Falha ao registrar o reembolso', {status: 500});
    }
  }
  // Pagamento recusado: só registra, pra dar visibilidade.
  if (aviso?.type === 'payment_intent.payment_failed' && /^pi_\w+$/.test(id)) {
    console.warn('[stripe-webhook] pagamento recusado:', id);
  }

  return new Response('ok', {status: 200});
};

async function processCheckoutCompleted(stripe, session) {
  // Garante que o pagamento foi quitado (Pix e cartao quitam quando
  // checkout.session.completed eh disparado com payment_status=paid).
  if (session.payment_status !== 'paid') {
    console.warn('[stripe-webhook] session completed mas nao paid:', session.id, session.payment_status);
    return;
  }

  const meta = session.metadata || {};
  // A conta da Stripe pode receber outras vendas. Só as daqui liberam acesso.
  if (!vendaDaqui(meta)) {
    console.warn('[stripe-webhook] venda de outro produto, ignorada:', session.id);
    return;
  }
  const email = String(meta.email || session.customer_email || '').trim().toLowerCase();
  if (!email) {
    console.error('[stripe-webhook] session sem email:', session.id);
    return;
  }

  // Roteia por produto. 'premium-biblioteca' = Biblioteca Premium (Basico ou Plus).
  // Sem produto declarado = Mentoria (fluxo original).
  if (meta.produto === 'premium-biblioteca') {
    return processPremiumCheckout(session, email, meta);
  }
  if (meta.produto === 'livro') return processLivroCheckout(session, email, meta);

  const modalidade = meta.modalidade === 'executive' ? 'executive' : 'experience';
  const nome = meta.nome || '';

  // Idempotencia: ja processamos esse session.id antes? (caso o Stripe
  // re-tente o webhook por timeout/network). Usa a store de leads-backup
  // como cache rapido.
  const leadsStore = getStore({name: 'leads', consistency: 'strong'});
  const idempotencyKey = `stripe:${session.id}`;
  try {
    const seen = await leadsStore.get(idempotencyKey, {type: 'json'});
    if (seen) {
      console.log('[stripe-webhook] sessao ja processada:', session.id);
      return;
    }
  } catch {}

  // Cria/atualiza o lead. Se ja existe um lead com mesmo email, soma
  // mentoria=true em vez de duplicar.
  let leadId;
  let plusAte;
  try {
    const {existing, acesso, pago} = await acharCadastro(leadsStore, email, session.id);

    const now = new Date().toISOString();
    const base = existing ? {...existing} : {
      id: `lead-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      email,
      nome,
      whatsapp: meta.whatsapp || '',
      cidade: meta.cidade || '',
      estado: meta.estado || '',
      instagram: meta.instagram || '',
      atuacao: meta.atuacao || '',
      data_nascimento: meta.data_nascimento || '',
      origem: 'mentoria-paga',
      createdAt: now,
      status: 'convidado',
      notes: '',
    };

    // A Mentoria inclui o Plus por 1 ano. Quem nunca teve plano ganha pela
    // propria inscricao (premium-access.mjs). Quem ja tinha soma mais 1 ano.
    // Upgrade de modalidade nao mexe no prazo.
    const atual = acessoComprado(existing, acesso);
    const soma = !pago && !meta.upgrade && (atual.premium || atual.mentoria);
    const premium = soma ? registrarCompra(atual, 'plus') : juntarAcesso(atual);
    const modalidadeFinal = base.mentoria && base.mentoriaModalidade === 'executive' ? 'executive' : modalidade;

    // `pago`: o pagamento ja esta no cadastro (tentativa anterior parou no
    // meio). Nao registra de novo, so termina o que faltou.
    const updated = pago ? existing : {
      ...base,
      ...(premium.premium ? premium : {}),
      nome: base.nome || nome,
      // Ativa mentoria na hora — o membro entra na Area de Membros e
      // ja ve a Sala desbloqueada.
      mentoria: true,
      mentoriaModalidade: modalidadeFinal,
      mentoriaAt: base.mentoriaAt || now,
      // Garante recebimento de e-mails
      unsubscribed: false,
      ativo: true,
      updatedAt: now,
      // Guarda o Customer ID da Stripe pra abrir o Customer Portal (trocar
      // cartao, baixar recibos). Preserva o existente se ja tiver.
      stripeCustomerId: base.stripeCustomerId || (typeof session.customer === 'string' ? session.customer : (session.customer && session.customer.id) || null),
      // Trilha do pagamento (sempre acumula)
      stripePayments: [
        ...(Array.isArray(base.stripePayments) ? base.stripePayments : []),
        {
          sessionId: session.id,
          amount: session.amount_total, // em centavos
          currency: session.currency,
          metodo: meta.metodo || (session.payment_method_types || [])[0] || 'unknown',
          modalidade,
          paidAt: now,
        },
      ],
    };

    leadId = updated.id;
    await leadsStore.setJSON(leadId, updated);

    // Marca idempotencia (ttl natural pelas chaves de stripe:)
    await leadsStore.setJSON(idempotencyKey, {processedAt: now, leadId});

    // Atualiza o cache members-email-index pra liberar a Sala da Mentoria
    // sem esperar o build do indice.
    await liberarNoIndice(email, updated, {
      ...premium,
      mentoria: true,
      mentoriaAt: updated.mentoriaAt,
      mentoriaModalidade: updated.mentoriaModalidade,
    });
    plusAte = acessoAtual({...premium, mentoria: true, mentoriaAt: updated.mentoriaAt}).plusExpiresAt;
  } catch (err) {
    throw new Error('falha ao salvar lead: ' + err.message);
  }

  // Manda e-mail de boas-vindas (best-effort)
  try {
    await sendWelcomeEmail({email, nome, modalidade, sessionAmount: session.amount_total, upgrade: !!meta.upgrade, plusAte});
  } catch (e) {
    console.error('[stripe-webhook] welcome email:', e.message);
  }
}

// Acha o cadastro da pessoa pelo e-mail: primeiro pelo indice (uma leitura),
// depois varrendo a store. `pago` diz se esta sessao ja foi registrada nele.
async function acharCadastro(leadsStore, email, sessionId) {
  const serve = (v) => v && !v.deletedAt && String(v.email || '').trim().toLowerCase() === email;
  let existing = null;
  let acesso = null;
  try {
    const idx = await getStore({name: 'members-email-index', consistency: 'strong'}).get('index', {type: 'json'});
    acesso = (idx && idx.byEmail && idx.byEmail[email]) || null;
    const lead = acesso && acesso.id ? await leadsStore.get(acesso.id, {type: 'json'}) : null;
    if (serve(lead)) existing = lead;
  } catch (err) {
    console.error('[stripe-webhook] indice:', err.message);
  }
  if (!existing) {
    const list = await leadsStore.list();
    const keys = (list.blobs || []).map((b) => b.key).filter((k) => k !== '__leads_index__' && !k.startsWith('stripe:'));
    const CONC = 60;
    for (let i = 0; i < keys.length && !existing; i += CONC) {
      const got = await Promise.allSettled(keys.slice(i, i + CONC).map((k) => leadsStore.get(k, {type: 'json'})));
      const achou = got.find((r) => r.status === 'fulfilled' && serve(r.value));
      if (achou) existing = achou.value;
    }
  }
  const pago = !!existing && (existing.stripePayments || []).some((p) => p.sessionId === sessionId);
  return {existing, acesso, pago};
}

// Poe no indice de membros o que a compra deu, pra pessoa entrar na hora. Se
// falhar, a compra ja esta salva no cadastro e a reconstrucao do indice acerta.
async function liberarNoIndice(email, cadastro, campos) {
  const now = new Date().toISOString();
  try {
    const store = getStore({name: 'members-email-index', consistency: 'strong'});
    const idx = (await store.get('index', {type: 'json'})) || {builtAt: now, byEmail: {}, count: 0};
    if (!idx.byEmail) idx.byEmail = {};
    idx.byEmail[email] = {
      ...(idx.byEmail[email] || {id: cadastro.id, createdAt: cadastro.createdAt}),
      nome: cadastro.nome || '',
      ...campos,
      ativo: true,
      unsubscribed: false,
    };
    idx.lastIncrementalAt = now;
    await store.setJSON('index', idx);
  } catch (e) {
    console.error('[stripe-webhook] indice:', e.message);
  }
}

// O que a pessoa ja comprou, somando o cadastro e o indice.
function acessoComprado(existing, acesso) {
  const quem = [existing, acesso].find((r) => r && r.mentoria);
  return {...juntarAcesso(existing, acesso), mentoria: !!quem, mentoriaAt: (quem && quem.mentoriaAt) || null};
}

async function processPremiumCheckout(session, email, meta) {
  const nome = meta.nome || '';
  const metodo = meta.metodo || (session.payment_method_types || [])[0] || 'unknown';
  const tier = meta.tier === 'plus' ? 'plus' : 'basico';

  const leadsStore = getStore({name: 'leads', consistency: 'strong'});
  const idempotencyKey = `stripe:${session.id}`;
  try {
    const seen = await leadsStore.get(idempotencyKey, {type: 'json'});
    if (seen) {
      console.log('[stripe-webhook] premium session ja processada:', session.id);
      return;
    }
  } catch {}

  const {existing, acesso, pago} = await acharCadastro(leadsStore, email, session.id);

  const now = new Date().toISOString();
  const base = existing ? {...existing} : {
    id: `lead-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    email,
    nome,
    whatsapp: meta.whatsapp ? '+' + String(meta.whatsapp).replace(/\D/g, '') : '',
    origem: 'biblioteca-premium',
    createdAt: now,
    status: 'convidado',
    notes: '',
  };

  // Cada compra da 1 ano. Se ainda tem prazo, soma no fim dele. Se o
  // pagamento ja esta no cadastro (tentativa anterior parou no meio), nao
  // soma de novo, so termina o que faltou.
  // No upgrade, a pessoa pagou so a diferenca: vira Plus sem somar outro ano
  // de biblioteca.
  const anterior = acessoComprado(existing, acesso);
  const upgrade = !!meta.upgrade;
  const novo = pago ? juntarAcesso(anterior) : registrarCompra(anterior, tier, {upgrade});

  const updated = pago ? existing : {
    ...base,
    nome: base.nome || nome,
    // Preserva origem original se ja existia (ex.: lead veio de checklist antes)
    origem: base.origem || 'biblioteca-premium',
    // Ativa Premium — libera na Area de Membros
    ...novo,
    premiumAt: base.premiumAt || now,
    premiumMetodo: metodo,
    // Garante recebimento de e-mails
    unsubscribed: false,
    ativo: true,
    updatedAt: now,
    // Guarda o Customer ID da Stripe pra abrir o Customer Portal (trocar cartao, baixar recibos)
    stripeCustomerId: base.stripeCustomerId || (typeof session.customer === 'string' ? session.customer : (session.customer && session.customer.id) || null),
    // Programa de indicacao: guarda quem indicou essa compra (se tiver)
    ...(meta.referredBy && !base.referredBy ? {referredBy: String(meta.referredBy).toLowerCase().slice(0, 200)} : {}),
    stripePayments: [
      ...(Array.isArray(base.stripePayments) ? base.stripePayments : []),
      {
        sessionId: session.id,
        amount: session.amount_total,
        currency: session.currency,
        metodo,
        produto: 'premium-biblioteca',
        tier,
        ...(upgrade ? {upgrade: true} : {}),
        paidAt: now,
      },
    ],
  };

  const leadId = updated.id;
  await leadsStore.setJSON(leadId, updated);
  await leadsStore.setJSON(idempotencyKey, {processedAt: now, leadId, produto: 'premium-biblioteca'});

  // Atualiza cache do index pra liberar Premium sem esperar o build
  await liberarNoIndice(email, updated, novo);

  // E-mail de boas-vindas do Premium
  try {
    await sendPremiumWelcomeEmail({email, nome, sessionAmount: session.amount_total, tier, upgrade, renovacao: anterior.premium || anterior.mentoria, acesso: novo});
  } catch (e) {
    console.error('[stripe-webhook] premium welcome email:', e.message);
  }
}

// Livro avulso: entra na conta da pessoa sem prazo e nao mexe em plano.
async function processLivroCheckout(session, email, meta) {
  if (!LIVROS[meta.livro]) throw new Error('livro desconhecido: ' + meta.livro);
  const leadsStore = getStore({name: 'leads', consistency: 'strong'});
  const idempotencyKey = `stripe:${session.id}`;
  if (await leadsStore.get(idempotencyKey, {type: 'json'})) {
    console.log('[stripe-webhook] livro ja entregue:', session.id);
    return;
  }

  const {existing, acesso, pago} = await acharCadastro(leadsStore, email, session.id);
  const now = new Date().toISOString();
  const e164 = toE164(meta.whatsapp);
  const base = existing || {
    id: `lead-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    email,
    whatsapp: e164 ? '+' + e164 : '',
    origem: 'livro',
    createdAt: now,
    status: 'convidado',
    notes: '',
  };
  // `pago`: a tentativa anterior parou no meio. Nao registra de novo, so
  // termina o que faltou.
  const updated = pago ? existing : {
    ...base,
    nome: base.nome || meta.nome || '',
    livros: juntarLivros(base, {livros: [meta.livro]}),
    // Sem isso a pessoa nao entra na Area de Membros pra ler.
    unsubscribed: false,
    ativo: true,
    updatedAt: now,
    stripeCustomerId: base.stripeCustomerId || (typeof session.customer === 'string' ? session.customer : session.customer?.id) || null,
    stripePayments: [
      ...(Array.isArray(base.stripePayments) ? base.stripePayments : []),
      {
        sessionId: session.id,
        amount: session.amount_total,
        currency: session.currency,
        metodo: meta.metodo || (session.payment_method_types || [])[0] || 'unknown',
        produto: 'livro',
        livro: meta.livro,
        paidAt: now,
      },
    ],
  };

  await leadsStore.setJSON(updated.id, updated);
  await leadsStore.setJSON(idempotencyKey, {processedAt: now, leadId: updated.id, produto: 'livro'});
  await liberarNoIndice(email, updated, {livros: juntarLivros(updated, acesso)});

  try {
    await sendLivroEmail({email, nome: updated.nome, valor: session.amount_total, titulo: LIVROS[meta.livro].titulo});
  } catch (e) {
    console.error('[stripe-webhook] e-mail do livro:', e.message);
  }
}

// Recusa do Resend tambem e erro: quem chama registra, e a compra continua valendo.
async function enviarEmail({email, subject, html}) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({from: FROM, to: [email], subject, html, reply_to: 'contato@dicadajumoreira.com.br'}),
  });
  if (!res.ok) throw new Error(`Resend recusou (${res.status})`);
}

async function sendLivroEmail({email, nome, valor, titulo}) {
  if (!process.env.RESEND_API_KEY) return;
  const {semSenha, url} = await linkDeAcesso(email);
  const primeiro = String(nome || '').trim().split(/\s+/)[0].replace(/[<>&"]/g, '');
  const valorFmt = `R$ ${((valor || 0) / 100).toLocaleString('pt-BR', {minimumFractionDigits: 2})}`;
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:0;background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-style:italic;font-size:20px;color:#1A1C29">Bastidores da Sindicatura</p>
      </td></tr>
      <tr><td style="padding:40px;color:#1A1C29;font-size:15px;line-height:1.65">
        <p style="text-align:center;margin:0 0 28px"><img src="${SITE}/assets/livro/capa-400.jpg" width="170" alt="Capa do livro ${titulo}" style="width:170px;height:auto;border:0" /></p>
        <h1 style="font-weight:400;font-size:30px;line-height:1.15;margin:0 0 18px">O livro é seu${primeiro ? `, ${primeiro}` : ''}.</h1>
        <p style="margin:0 0 18px">Recebi o pagamento de <strong>${valorFmt}</strong>, e <strong>${titulo}</strong> já está na sua conta. Ele é um PDF: dá pra ler na tela ou guardar no celular. Não tem prazo pra terminar.</p>
        <p style="margin:0 0 18px">${semSenha ? 'Falta só criar a sua senha. O link abaixo vale 7 dias.' : 'É só entrar com seu e-mail e sua senha.'} O livro aparece logo no começo da página.</p>
        <p style="text-align:center;margin:28px 0">
          <a href="${url}" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:16px 28px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">${semSenha ? 'Criar minha senha e ler' : 'Entrar e ler'}</a>
        </p>
        <p style="margin:0 0 18px">Se for síndico, leia com caneta. Se for morador, leia com carinho pelo seu prédio. E se alguma história parecer com uma que você viveu, me conta respondendo este e-mail.</p>
        <p style="margin:0;font-style:italic">Juliana Moreira</p>
      </td></tr>
      <tr><td style="padding:18px 40px 28px;border-top:1px solid #E8E2D8;font-size:12px;line-height:1.6;color:#8a8881">
        Garantia de 7 dias: não gostou, responda este e-mail que eu devolvo tudo. <a href="${SITE}/politica-de-privacidade/" style="color:#8a8881">Política de privacidade</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
  await enviarEmail({email, subject: `Seu livro chegou · ${titulo}`, html});
}

async function sendPremiumWelcomeEmail({email, nome, sessionAmount, tier, upgrade, renovacao, acesso}) {
  if (!process.env.RESEND_API_KEY) return;

  const firstName = String(nome || '').trim().split(/\s+/)[0] || 'aí';
  const valorFmt = sessionAmount ? `R$ ${(sessionAmount / 100).toLocaleString('pt-BR', {minimumFractionDigits: 2})}` : '';

  const {semSenha, url: accessUrl} = await linkDeAcesso(email);

  const isPlus = tier === 'plus';
  const tierLabel = isPlus ? 'Premium Plus' : 'Premium Básico';
  const tierSubtitle = isPlus
    ? 'Biblioteca + encontros on-line + grupo VIP'
    : 'Biblioteca completa · 1 ano de acesso';
  const ate = dataBR(isPlus ? acesso.plusExpiresAt : acesso.premiumExpiresAt);
  const antesDoInicio = Date.now() < PRIMEIRO_ENCONTRO;

  const bulletList = isPlus ? `
          <li>Todos os guias da Biblioteca (LGPD, NR-1, Reforma Tributária, ChatGPT, Claude, Gemini, Saúde Mental, Terceirizados, Carregadores e mais)</li>
          <li>Todo guia novo que eu lançar enquanto seu acesso estiver valendo</li>
          <li><strong>12 encontros mensais on-line</strong>, ao vivo pelo Microsoft Teams, comigo e convidados (60 minutos cada). Toda primeira quinta-feira do mês, às 8h (horário de Brasília), com um tema específico. O primeiro é em 4 de março de 2027. Link, gravação e material de apoio (em até 72 horas) ficam na aba Encontros da Área de Membros</li>
          <li><strong>Grupo VIP no WhatsApp</strong>, só pra quem é Plus</li>
          <li>Certificado de participação (em breve)</li>` : `
          <li>Todos os guias da Biblioteca (LGPD, NR-1, Reforma Tributária, ChatGPT, Claude, Gemini, Saúde Mental, Terceirizados, Carregadores e mais)</li>
          <li>Todo guia novo que eu lançar enquanto seu acesso estiver valendo</li>
          <li>Certificado de participação (em breve)</li>
          <li style="opacity:0.6">Encontros on-line e grupo VIP ficam no plano Plus</li>`;

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:0;background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29">Bastidores da Sindicatura</p>
        <p style="margin:6px 0 0;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#B89579;font-weight:600">Biblioteca ${tierLabel}</p>
      </td></tr>
      <tr><td style="padding:40px">
        <p style="margin:0 0 8px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#819470;font-weight:700">✓ Pagamento confirmado</p>
        <h1 style="font-family:'Bodoni Moda',Georgia,serif;font-weight:400;font-size:32px;line-height:1.1;margin:0 0 18px;color:#1A1C29">${upgrade ? `Agora você é Plus, ${firstName}.` : renovacao ? `Pagamento recebido, ${firstName}.` : `Bem-vindo(a) à Biblioteca ${tierLabel}, ${firstName}.`}</h1>
        <p style="font-size:18px;line-height:1.5;color:#1A1C29;margin:0 0 22px;font-family:'Bodoni Moda',Georgia,serif;font-style:italic">
          ${tierSubtitle}.
        </p>
        <p style="font-size:15px;line-height:1.65;color:#1A1C29;margin:0 0 22px">
          ${valorFmt ? `Recebemos o pagamento de <strong>${valorFmt}</strong>. ` : ''}${renovacao ? 'Você continua com' : 'Você já tem'} acesso a <strong>todos os guias Bastidores</strong>, mais cada guia novo que eu lançar nesse período. <strong>Seu acesso vale até ${ate}.</strong>${antesDoInicio && !renovacao ? ' O seu ano só começa a contar em 4 de março de 2027. Até lá é por minha conta.' : ''} Não tem cobrança automática: 30 dias antes de vencer eu te aviso por e-mail, e você decide se renova.
        </p>
        <p style="font-size:15px;line-height:1.65;color:#1A1C29;margin:0 0 22px">
          <strong>${semSenha ? 'Próximo passo' : 'Como acessar'}:</strong> ${semSenha ? 'crie sua senha na Área de Membros' : 'entre com seu e-mail e senha na Área de Membros'} pra abrir a biblioteca completa.
        </p>
        <p style="text-align:center;margin:0 0 32px">
          <a href="${accessUrl}" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:16px 28px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">${semSenha ? 'Criar minha senha' : 'Entrar na Área de Membros'}</a>
        </p>
        <hr style="border:none;border-top:1px dashed #E8E2D8;margin:28px 0">
        <p style="font-size:13px;line-height:1.6;color:#1A1C29;margin:0 0 8px">
          <strong>O que você tem acesso agora:</strong>
        </p>
        <ul style="font-size:13px;line-height:1.7;color:#1A1C29;margin:0 0 18px;padding-left:20px">${bulletList}
        </ul>
        <p style="font-size:13px;line-height:1.6;color:#1A1C29;margin:18px 0 0;font-style:italic">
          Qualquer dúvida, é só responder este e-mail.<br><br>
          — Juliana Moreira
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;

  await enviarEmail({email, subject: `✓ Biblioteca ${tierLabel} liberada · Bastidores da Sindicatura`, html});
}

async function sendWelcomeEmail({email, nome, modalidade, sessionAmount, upgrade, plusAte}) {
  if (!process.env.RESEND_API_KEY) return;

  const {semSenha, url: accessUrl} = await linkDeAcesso(email);

  const planoLabel = modalidade === 'executive' ? 'Executive' : 'Experience';
  const firstName = String(nome || '').trim().split(/\s+/)[0] || 'aí';
  const valorFmt = sessionAmount ? `R$ ${(sessionAmount / 100).toLocaleString('pt-BR', {minimumFractionDigits: 2})}` : '';

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:0;background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29">Bastidores da Sindicatura</p>
        <p style="margin:6px 0 0;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#B89579;font-weight:600">Mentoria · Turma 01 · 2027</p>
      </td></tr>
      <tr><td style="padding:40px">
        <p style="margin:0 0 8px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#819470;font-weight:700">✓ Pagamento confirmado</p>
        <h1 style="font-family:'Bodoni Moda',Georgia,serif;font-weight:400;font-size:32px;line-height:1.1;margin:0 0 18px;color:#1A1C29">${upgrade ? `Agora você é ${planoLabel}, ${firstName}.` : `Bem-vindo(a) à Mentoria, ${firstName}.`}</h1>
        <p style="font-size:18px;line-height:1.5;color:#1A1C29;margin:0 0 22px;font-family:'Bodoni Moda',Georgia,serif;font-style:italic">
          Sua vaga na modalidade ${planoLabel} está garantida.
        </p>
        <p style="font-size:15px;line-height:1.65;color:#1A1C29;margin:0 0 26px">
          ${valorFmt ? `Recebemos o pagamento de <strong>${valorFmt}</strong>. ` : ''}Você já está oficialmente inscrito(a) na Mentoria Bastidores da Sindicatura, Turma 01 · 2027.
        </p>${upgrade ? '' : `
        <p style="font-size:15px;line-height:1.65;color:#1A1C29;margin:0 0 26px">
          A Mentoria inclui o plano Plus até <strong>${dataBR(plusAte)}</strong>: todos os guias, os novos que eu lançar nesse período, os 12 encontros mensais on-line e o grupo VIP no WhatsApp.
        </p>`}
        <p style="font-size:15px;line-height:1.65;color:#1A1C29;margin:0 0 22px">
          <strong>${semSenha ? 'Próximo passo' : 'Como acessar'}:</strong> ${semSenha ? 'crie sua senha na Área de Membros' : 'entre com seu e-mail e senha na Área de Membros'} pra ver a Sala da Mentoria, o calendário das aulas e os materiais exclusivos.
        </p>
        <p style="text-align:center;margin:0 0 32px">
          <a href="${accessUrl}" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:16px 28px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">${semSenha ? 'Criar minha senha' : 'Entrar na Área de Membros'}</a>
        </p>
${semSenha ? `
        <p style="font-size:13px;line-height:1.6;color:#1A1C29;margin:0 0 12px">
          O link acima expira em <strong>7 dias</strong>. Depois disso, é só pedir um novo em <a href="${SITE}/membros/" style="color:#B89579">${SITE}/membros/</a>.
        </p>` : ''}
        <hr style="border:none;border-top:1px dashed #E8E2D8;margin:28px 0">
        <p style="font-size:13px;line-height:1.6;color:#1A1C29;margin:0 0 8px">
          As aulas começam em <strong>março de 2027</strong>, terças às 07h30 (horário de Brasília). O link do Microsoft Teams fica na aba Mentoria da Área de Membros.
        </p>
        <p style="font-size:13px;line-height:1.6;color:#1A1C29;margin:18px 0 0;font-style:italic">
          Qualquer dúvida, é só responder este e-mail.<br><br>
          Juliana Moreira
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;

  await enviarEmail({email, subject: `✓ Inscrição confirmada · Mentoria ${planoLabel} · Bastidores da Sindicatura`, html});
}
