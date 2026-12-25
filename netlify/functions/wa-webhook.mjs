// Netlify Function v2 · GET/POST /api/wa-webhook
//
// Endpoint que a Meta chama. NAO tem login do admin: a seguranca vem de
//   GET  → handshake com WHATSAPP_WEBHOOK_VERIFY_TOKEN (a Meta confere a URL)
//   POST → assinatura X-Hub-Signature-256 calculada com WHATSAPP_APP_SECRET
//
// O que ele processa:
//   - statuses  → eventos de entrega (sent, delivered, read, failed)
//   - messages  → respostas dos contatos: grava na conversa e, se a
//                 resposta for uma palavra de saida, marca opt-out definitivo
//   - message_template_status_update → template aprovado/rejeitado/pausado
//   - demais campos (account_update etc.) → so auditoria
//
// Se algo falhar ao gravar, devolve 500 de proposito: a Meta reenvia o
// evento e um pedido de saida nao se perde. Mensagem repetida nao duplica
// (a conversa confere o id).

import { verifyWebhookHandshake, verifyWebhookSignature } from '../lib/wa-meta.mjs';
import { toE164 } from '../lib/wa-phone.mjs';
import { matchOptOutKeyword } from '../lib/wa-optout.mjs';
import {
  getConfig, upsertContact, recordOptOut, isOptedOut,
  appendInboundMessage, saveMessageEvent, updateTemplateStatus, auditLog,
} from '../lib/wa-store.mjs';

export const config = {
  path: ['/api/wa-webhook', '/.netlify/functions/wa-webhook'],
};

export default async (req) => {
  const url = new URL(req.url);

  if (req.method === 'GET') {
    const challenge = verifyWebhookHandshake(url.searchParams);
    if (challenge === null || challenge === undefined) {
      return new Response('Forbidden', {status: 403});
    }
    return new Response(String(challenge), {status: 200, headers: {'Content-Type': 'text/plain'}});
  }

  if (req.method !== 'POST') return new Response('Method not allowed', {status: 405});

  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get('x-hub-signature-256'))) {
    return new Response('Assinatura inválida', {status: 401});
  }

  let payload;
  try { payload = JSON.parse(raw); } catch { return new Response('JSON inválido', {status: 400}); }

  try {
    const cfg = await getConfig();
    for (const entry of (payload.entry || [])) {
      for (const change of (entry.changes || [])) {
        await handleChange(change, cfg);
      }
    }
  } catch (err) {
    console.error('[wa-webhook] falha ao processar:', err.message);
    return new Response('Erro ao processar', {status: 500});
  }

  return new Response('OK', {status: 200});
};

async function handleChange(change, cfg) {
  const field = change.field;
  const value = change.value || {};

  if (field === 'messages') {
    for (const st of (value.statuses || [])) await handleStatus(st);
    const names = {};
    for (const c of (value.contacts || [])) names[c.wa_id] = c.profile?.name || null;
    for (const msg of (value.messages || [])) await handleInbound(msg, names, cfg);
    return;
  }

  if (field === 'message_template_status_update') {
    const tpl = await updateTemplateStatus({
      name: value.message_template_name,
      language: value.message_template_language,
      status: value.event,
      reason: value.reason,
    });
    await auditLog({actor: 'meta', action: 'wa-template-status', target: value.message_template_name || null, payload: {event: value.event, reason: value.reason || null, language: value.message_template_language || null, saved: !!tpl}});
    return;
  }

  // account_update, account_review_update, phone_number_quality_update etc.
  await auditLog({actor: 'meta', action: 'wa-webhook-' + String(field || 'desconhecido'), target: null, payload: value});
}

function metaTsToIso(ts) {
  const n = parseInt(ts, 10);
  if (!n) return new Date().toISOString();
  return new Date(n * 1000).toISOString();
}

async function handleStatus(st) {
  await saveMessageEvent({
    metaMessageId: st.id,
    status: st.status,
    phone: toE164(st.recipient_id) || st.recipient_id || null,
    timestamp: metaTsToIso(st.timestamp),
    errors: st.errors || null,
    raw: {conversation: st.conversation || null, pricing: st.pricing || null},
  });
}

// Extrai o texto de qualquer tipo de resposta (texto, botao de template,
// botao/lista interativa).
function inboundText(msg) {
  if (msg.type === 'text') return msg.text?.body || '';
  if (msg.type === 'button') return msg.button?.text || msg.button?.payload || '';
  if (msg.type === 'interactive') {
    return msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || '';
  }
  return '';
}

async function handleInbound(msg, names, cfg) {
  // A Meta as vezes manda o wa_id brasileiro sem o nono digito. toE164
  // poe de volta, pra chave bater com a do contato e do opt-out.
  const phone = toE164(msg.from) || String(msg.from || '');
  if (!phone) return;
  const text = inboundText(msg);
  const timestamp = metaTsToIso(msg.timestamp);

  const {duplicate} = await appendInboundMessage({
    phone,
    name: names[msg.from] || null,
    message: {id: msg.id, direction: 'in', type: msg.type, text, timestamp},
  });
  if (duplicate) return;

  await upsertContact({
    phone,
    ...(names[msg.from] ? {wa_name: names[msg.from]} : {}),
    last_inbound_at: timestamp,
  });

  const keyword = matchOptOutKeyword(text, cfg.optOutKeywords);
  if (keyword && !(await isOptedOut(phone))) {
    await recordOptOut({phone, reason: 'keyword:' + keyword, sourceMsgId: msg.id});
    await auditLog({actor: 'contato', action: 'wa-optout-keyword', target: phone, payload: {keyword, messageId: msg.id}});
  }
}
