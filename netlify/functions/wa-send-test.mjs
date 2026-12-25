// Netlify Function v2 · POST /api/wa-send-test
//
// Envia UM template aprovado pra UM numero, direto pela Cloud API da Meta.
// Serve pra validar a conexao do numero e conferir como o template chega
// antes de qualquer campanha.
//
// Body: { to, templateName, language?, bodyParams?: string[], confirmOptIn?: boolean }
//
// As travas de compliance valem aqui tambem:
//   - numero com opt-out → nunca envia
//   - numero sem opt-in → so envia se o operador marcar que o dono do
//     numero autorizou (fica gravado como prova, origem 'admin-teste')
//   - template precisa estar APROVADO na ultima sincronizacao
//   - respeita o limite diario e a trava de 1 mensagem por numero por dia

import { verify } from '../lib/auth-token.mjs';
import { sendTemplate } from '../lib/wa-meta.mjs';
import { toE164 } from '../lib/wa-phone.mjs';
import {
  isOptedOut, isOptedIn, recordOptIn, getTemplate,
  reserveDailySlots, releaseDailySlot, saveMessage, auditLog,
} from '../lib/wa-store.mjs';

export const config = {
  path: ['/api/wa-send-test', '/.netlify/functions/wa-send-test'],
};

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  const secret = process.env.AUTH_SECRET || 'bastidores-da-sindicatura-fallback';
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const payload = verify(token, secret);
  if (!payload) return json({error: 'Não autorizado'}, 401);
  const actor = payload.email || 'admin';

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON inválido'}, 400); }

  const phone = toE164(body.to);
  if (!phone) return json({error: 'Número inválido. Use DDD + número, ex.: 11 99999-1234.'}, 400);

  const templateName = String(body.templateName || '').trim();
  const language = String(body.language || 'pt_BR').trim();
  if (!templateName) return json({error: 'Escolha um template.'}, 400);

  if (await isOptedOut(phone)) {
    return json({error: 'Esse número pediu pra sair da lista. O sistema não envia mais pra ele.'}, 403);
  }

  const tpl = await getTemplate(templateName, language);
  if (!tpl) return json({error: 'Template não encontrado. Sincronize os templates com a Meta primeiro.'}, 400);
  if (tpl.status !== 'APPROVED') {
    return json({error: `Esse template está com status ${tpl.status || 'desconhecido'} na Meta. Só dá pra enviar template aprovado.`}, 400);
  }

  if (!(await isOptedIn(phone))) {
    if (body.confirmOptIn !== true) {
      return json({error: 'Esse número ainda não tem autorização registrada. Marque a confirmação de que o dono do número autorizou o recebimento.'}, 400);
    }
    await recordOptIn({
      phone,
      source: 'admin-teste',
      channel: 'whatsapp',
      ip: req.headers.get('x-nf-client-connection-ip') || null,
      userAgent: req.headers.get('user-agent') || null,
      formData: {confirmadoPor: actor},
    });
  }

  const {accepted, rejected} = await reserveDailySlots([phone]);
  if (!accepted.length) {
    const reason = rejected[0]?.reason;
    return json({
      error: reason === 'already-sent-today'
        ? 'Esse número já recebeu mensagem hoje. O sistema envia no máximo uma por dia pra cada número.'
        : 'O limite diário de envios já foi atingido. Tente amanhã ou ajuste o limite na Configuração.',
    }, 429);
  }

  const bodyParams = Array.isArray(body.bodyParams)
    ? body.bodyParams.map((p) => String(p || '').trim()).filter(Boolean)
    : [];
  const components = bodyParams.length
    ? [{type: 'body', parameters: bodyParams.map((text) => ({type: 'text', text}))}]
    : [];

  const sentAt = new Date().toISOString();
  const campaignId = 'teste-' + sentAt;
  try {
    const result = await sendTemplate({to: phone, templateName, language, components});
    await saveMessage(`${campaignId}__${phone}`, {
      campaignId, phone, templateName, language, bodyParams,
      metaMessageId: result.metaMessageId, status: 'sent', sentAt, test: true,
    });
    await auditLog({actor, action: 'wa-send-test', target: phone, payload: {templateName, language, metaMessageId: result.metaMessageId}});
    return json({ok: true, phone, metaMessageId: result.metaMessageId});
  } catch (err) {
    await releaseDailySlot(phone).catch(() => {});
    await auditLog({actor, action: 'wa-send-test-falhou', target: phone, payload: {templateName, language, error: err.message}});
    return json({error: 'A Meta recusou o envio: ' + err.message, metaError: err.metaError || null}, 502);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: {'Content-Type': 'application/json; charset=utf-8'},
  });
}
