// Netlify Scheduled Function (background), às 10h, 14h e 18h de Brasília.
// Na véspera de cada encontro mensal on-line, avisa por e-mail quem tem o
// Plus valendo no dia do encontro (inclusive o que vem com a Mentoria).
//
// Cada pessoa recebe um aviso por encontro (store `encontros-lembretes`,
// chave `data:email`). As rodadas da tarde pegam quem comprou depois das 10h
// e quem ficou sem o e-mail por falha no envio. Sem encontro amanhã, não faz
// nada.

import { getStore } from '@netlify/blobs';
import { acessoAtual } from '../lib/premium-access.mjs';
import { loadEncontros } from '../lib/encontros-config.mjs';

export const config = {
  schedule: '0 13,17,21 * * *',
};

const SITE = 'https://bastidoresdasindicatura.com.br';
const FROM = 'Bastidores da Sindicatura <contato@dicadajumoreira.com.br>';
const HORA = 60 * 60 * 1000;
const PAUSA = 250; // limite do Resend

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const escapa = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

export default async () => {
  if (!process.env.RESEND_API_KEY) return new Response('sem RESEND_API_KEY', {status: 500});

  // Brasília é UTC-3 o ano todo.
  const amanha = new Date(Date.now() - 3 * HORA + 24 * HORA).toISOString().slice(0, 10);
  const {teamsLink, encontros} = await loadEncontros();
  const encontro = encontros.find((e) => e.data === amanha);
  if (!encontro) return resposta({ok: true, enviados: 0});

  const inicio = Date.parse(`${amanha}T08:00:00-03:00`);
  const idx = await getStore({name: 'members-email-index', consistency: 'strong'}).get('index', {type: 'json'});
  const lembretes = getStore({name: 'encontros-lembretes', consistency: 'strong'});
  let enviados = 0;
  let falhas = 0;

  for (const [email, reg] of Object.entries((idx && idx.byEmail) || {})) {
    if (reg.unsubscribed || reg.ativo === false) continue;
    if (acessoAtual(reg, inicio).premiumTier !== 'plus') continue;

    const chave = `${amanha}:${email}`;
    try {
      if (await lembretes.get(chave, {type: 'json'})) continue;
      await envia(email, reg.nome, encontro, inicio, teamsLink, chave);
      await lembretes.setJSON(chave, {enviadoEm: new Date().toISOString()});
      enviados++;
    } catch (err) {
      falhas++;
      console.error('[encontro-lembrete]', err.message);
    }
    await espera(PAUSA);
  }

  console.log('[encontro-lembrete]', amanha, 'enviados:', enviados, 'falhas:', falhas);
  return resposta({ok: true, enviados, falhas});
};

async function envia(email, nome, {tema, convidados}, inicio, teamsLink, chave) {
  const primeiro = escapa(String(nome || '').trim().split(/\s+/)[0]);
  const dia = new Date(inicio).toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo'});
  const naArea = `${SITE}/membros/?ir=encontros`;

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
        <h1 style="font-weight:400;font-size:28px;line-height:1.2;margin:0 0 18px">${primeiro ? `${primeiro}, amanhã` : 'Amanhã'} tem encontro.</h1>
        <p style="margin:0 0 18px"><strong>${dia.charAt(0).toUpperCase() + dia.slice(1)}, às 8h</strong> (horário de Brasília). É on-line, pelo Microsoft Teams, e dura 60 minutos.</p>
        ${tema ? `<p style="margin:0 0 18px">O tema é <strong>${escapa(tema)}</strong>.${convidados ? ` Quem vem conversar com a gente: ${escapa(convidados)}.` : ''}</p>` : convidados ? `<p style="margin:0 0 18px">Quem vem conversar com a gente: ${escapa(convidados)}.</p>` : ''}
        <p style="margin:0 0 18px">Deixe o café pronto e a sua dúvida anotada. A gente começa no horário.</p>
        <p style="text-align:center;margin:28px 0">
          <a href="${escapa(teamsLink || naArea)}" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:16px 28px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">Entrar no encontro</a>
        </p>
        <p style="margin:0 0 18px">${teamsLink
    ? `Guarde este e-mail, porque o botão abre direto a sala. O link também está na <a href="${naArea}" style="color:#1A1C29">aba Encontros da Área de Membros</a>.`
    : 'O botão abre a aba Encontros da Área de Membros, e o link da sala está lá.'}</p>
        <p style="margin:0 0 18px">Não vai conseguir? A gravação e o material de apoio entram nessa mesma aba em até 72 horas.</p>
        <p style="margin:0;font-style:italic">Até amanhã,<br>Juliana Moreira</p>
      </td></tr>
      <tr><td style="padding:18px 40px 28px;border-top:1px solid #E8E2D8;font-size:12px;line-height:1.6;color:#8a8881">
        Você recebeu este lembrete porque tem o plano Plus em bastidoresdasindicatura.com.br. <a href="${SITE}/politica-de-privacidade/" style="color:#8a8881">Política de privacidade</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      // Se o e-mail sair e a anotação falhar, a próxima rodada não repete.
      'Idempotency-Key': `lembrete:${chave}`,
    },
    body: JSON.stringify({
      from: FROM,
      to: [email],
      subject: tema ? `Amanhã, às 8h: ${tema}` : 'Amanhã, às 8h, tem encontro on-line',
      html,
      reply_to: 'contato@dicadajumoreira.com.br',
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
}

const resposta = (obj) => new Response(JSON.stringify(obj), {headers: {'Content-Type': 'application/json'}});
