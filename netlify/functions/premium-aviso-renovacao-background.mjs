// Netlify Scheduled Function (background), todo dia às 9h de Brasília.
// Avisa por e-mail quem tem acesso pago vencendo nos próximos 30 dias.
// Não existe cobrança automática: a pessoa decide se renova.
//
// Cada vencimento gera um aviso só (store `premium-avisos`). Se o envio
// falhar, tenta de novo no dia seguinte.

import { getStore } from '@netlify/blobs';
import { acessoAtual, dataBR } from '../lib/premium-access.mjs';

export const config = {
  schedule: '0 12 * * *',
};

const SITE = 'https://bastidoresdasindicatura.com.br';
const FROM = 'Bastidores da Sindicatura <contato@dicadajumoreira.com.br>';
const JANELA = 30 * 24 * 60 * 60 * 1000;
const PAUSA = 250; // limite do Resend

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const escapa = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

export default async () => {
  if (!process.env.RESEND_API_KEY) return new Response('sem RESEND_API_KEY', {status: 500});

  const idx = await getStore({name: 'members-email-index', consistency: 'strong'}).get('index', {type: 'json'});
  const avisos = getStore({name: 'premium-avisos', consistency: 'strong'});
  const agora = Date.now();
  let enviados = 0;

  for (const [email, reg] of Object.entries((idx && idx.byEmail) || {})) {
    if (!reg.premium || reg.unsubscribed || reg.ativo === false) continue;
    const acesso = acessoAtual(reg, agora);
    if (!acesso.premium) continue;
    const plus = acesso.premiumTier === 'plus';
    const vence = plus ? acesso.plusExpiresAt : acesso.premiumExpiresAt;
    if (Date.parse(vence) - agora > JANELA) continue;

    const chave = `${email}:${vence}`;
    try {
      if (await avisos.get(chave, {type: 'json'})) continue;
      await envia(email, reg.nome, plus, vence);
      await avisos.setJSON(chave, {enviadoEm: new Date().toISOString()});
      enviados++;
    } catch (err) {
      console.error('[aviso-renovacao]', err.message);
    }
    await espera(PAUSA);
  }

  console.log('[aviso-renovacao] enviados:', enviados);
  return new Response(JSON.stringify({ok: true, enviados}), {headers: {'Content-Type': 'application/json'}});
};

async function envia(email, nome, plus, vence) {
  const primeiro = escapa(String(nome || '').trim().split(/\s+/)[0] || '');
  const ate = dataBR(vence);
  const plano = plus ? 'Premium Plus' : 'Biblioteca Premium';
  const perde = plus
    ? 'Depois dessa data você deixa de entrar nos encontros ao vivo e de ver as gravações.'
    : 'Depois dessa data os guias voltam a ter cadeado na Área de Membros.';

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
        <h1 style="font-weight:400;font-size:28px;line-height:1.2;margin:0 0 18px">${primeiro ? `${primeiro}, seu` : 'Seu'} acesso vai até ${ate}.</h1>
        <p style="margin:0 0 18px">Seu plano ${plano} está chegando ao fim. ${perde} Sua conta continua existindo, e os PDFs que você já baixou são seus.</p>
        <p style="margin:0 0 18px">Se quiser ficar mais 1 ano, é só comprar de novo com este mesmo e-mail. O novo ano começa quando o atual termina, então você não perde nenhum dia se renovar antes.</p>
        <p style="text-align:center;margin:28px 0">
          <a href="${SITE}/premium/#planos" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:16px 28px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">Renovar por 1 ano</a>
        </p>
        <p style="margin:0 0 18px">Se não quiser, não precisa fazer nada. Não tem cobrança automática.</p>
        <p style="margin:0;font-style:italic">Qualquer dúvida, é só responder este e-mail.<br><br>Juliana Moreira</p>
      </td></tr>
      <tr><td style="padding:18px 40px 28px;border-top:1px solid #E8E2D8;font-size:12px;line-height:1.6;color:#8a8881">
        Você recebeu este aviso porque comprou o ${plano} em bastidoresdasindicatura.com.br. <a href="${SITE}/politica-de-privacidade/" style="color:#8a8881">Política de privacidade</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json'},
    body: JSON.stringify({from: FROM, to: [email], subject: `Seu acesso vai até ${ate}`, html, reply_to: 'contato@dicadajumoreira.com.br'}),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
}
