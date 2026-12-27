// Netlify Function v2 (Background) · Nudge pra leads quentes que ainda
// nao sao Premium.
//
// ESTA DESLIGADA ATE A JULIANA DECIDIR LIGAR.
// O bloco `config` com `schedule: '0 10 * * 1'` esta comentado abaixo:
// descomentando e commitando, ela roda toda segunda 10:00 UTC (7:00 BRT).
//
// Pra testar manualmente antes de ligar o cron, basta chamar o endpoint
// da function uma vez (POST sem corpo pro URL do background function).
//
// Pra cada lead que baixou pelo menos 1 material e nao e Premium nem
// Mentoria nem unsubscribed:
//   - manda e-mail convidando pro Premium
//   - respeita cooldown de 21 dias (campo nudgedAt no lead)
//   - cap por run: 250 e-mails

import { getStore } from '@netlify/blobs';

// export const config = {
//   schedule: '0 10 * * 1',
// };

const COOLDOWN_DAYS = 21;
const CAP_PER_RUN = 250;
const DELAY_MS = 250;
const SITE = 'https://bastidoresdasindicatura.com.br';

export default async (req) => {
  const now = new Date();
  const log = (msg, ...rest) => console.log('[members-nudge]', msg, ...rest);
  log('run start', now.toISOString());

  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) {
    log('RESEND_API_KEY ausente — abortando');
    return new Response('no-resend-key', {status: 200});
  }

  const leads = getStore({name: 'leads', consistency: 'strong'});
  const list = await leads.list();
  const keys = (list.blobs || [])
    .map((b) => b.key)
    .filter((k) => !k.startsWith('stripe:') && !k.startsWith('__') && k !== 'members-nudge-state');

  const cooldownMs = COOLDOWN_DAYS * 24 * 60 * 60 * 1000;
  const cutoff = Date.now() - cooldownMs;

  let sent = 0;
  let scanned = 0;
  let skipped = 0;

  // Scan paralelo em batches, mas envio sequencial pra respeitar rate limit
  const SCAN_CONC = 40;
  const batches = [];
  for (let i = 0; i < keys.length; i += SCAN_CONC) batches.push(keys.slice(i, i + SCAN_CONC));

  for (const batch of batches) {
    if (sent >= CAP_PER_RUN) break;
    const got = await Promise.allSettled(batch.map((k) => leads.get(k, {type: 'json'})));

    for (const r of got) {
      if (sent >= CAP_PER_RUN) break;
      if (r.status !== 'fulfilled' || !r.value) continue;
      scanned++;
      const v = r.value;

      // Filtros de skip
      if (v.premium) { skipped++; continue; }
      if (v.mentoria) { skipped++; continue; }
      if (v.unsubscribed) { skipped++; continue; }
      if (v.ativo === false) { skipped++; continue; }
      if (!v.email || !String(v.email).includes('@')) { skipped++; continue; }
      if (v.deletedAt) { skipped++; continue; }

      // Cooldown
      if (v.nudgedAt) {
        const last = new Date(v.nudgedAt).getTime();
        if (last && last > cutoff) { skipped++; continue; }
      }

      // Precisa ter pelo menos 1 origem (ou seja, ja baixou algo)
      const origens = Array.isArray(v.origens) ? v.origens : (v.origem ? [v.origem] : []);
      if (origens.length === 0 && !v.origem) { skipped++; continue; }

      const firstName = String(v.nome || '').split(' ')[0] || 'oi';
      const quantos = Math.max(1, origens.length || 1);
      const subject = quantos === 1
        ? `${firstName}, que tal a biblioteca inteira por R$ 97?`
        : `${firstName}, você já leu ${quantos}. Falta pouco pra biblioteca inteira.`;

      const body = buildEmail({firstName, quantos, email: v.email});

      // Envia (sequencial)
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'Juliana Moreira <contato@dicadajumoreira.com.br>',
            to: [v.email],
            reply_to: 'contato@dicadajumoreira.com.br',
            subject,
            html: body,
          }),
        });
        if (!resp.ok) {
          log('resend fail', v.email, resp.status);
          skipped++;
          continue;
        }
        // Marca nudgedAt no lead
        try {
          await leads.setJSON(v.id, {...v, nudgedAt: new Date().toISOString()});
        } catch (err) {
          log('setJSON failed', v.id, err.message);
        }
        sent++;
        await sleep(DELAY_MS);
      } catch (err) {
        log('send error', v.email, err.message);
        skipped++;
      }
    }
  }

  log('run done', {scanned, sent, skipped, total: keys.length});
  return new Response(JSON.stringify({ok: true, scanned, sent, skipped}), {
    status: 200,
    headers: {'Content-Type': 'application/json'},
  });
};

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function buildEmail({firstName, quantos, email}) {
  const linkPremium = `${SITE}/premium/`;
  const linkMembros = `${SITE}/membros/`;
  return `<!doctype html>
<html lang="pt-BR">
<head><meta charset="utf-8"><title>Sua biblioteca</title></head>
<body style="margin:0;padding:0;background:#F7F5F2;font-family:-apple-system,'Segoe UI',sans-serif;color:#1A1C29">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#F7F5F2">
    <tr><td align="center" style="padding:40px 20px">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:580px;background:#FFF">
        <tr><td style="padding:40px 40px 0">
          <p style="margin:0 0 6px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;font-weight:800;color:#B89579">Bastidores da Sindicatura</p>
          <h1 style="font-family:'Bodoni Moda',Georgia,serif;font-size:32px;font-weight:500;line-height:1.1;margin:0 0 18px;letter-spacing:-0.01em">
            Oi, <em style="color:#B89579;font-style:italic">${firstName}</em>.
          </h1>
        </td></tr>
        <tr><td style="padding:0 40px 20px">
          <p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#1A1C29">
            Você já pegou ${quantos === 1 ? 'um dos nossos guias' : `${quantos} dos nossos guias`}. Que bom. Esses materiais foram feitos pra atravessar o dia a dia da sindicatura sem ter que reinventar a roda.
          </p>
          <p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#1A1C29">
            Agora, posso te contar um atalho? A Biblioteca Premium reúne <strong>todos os 15 guias</strong> por <strong>R$ 97 (pagamento único)</strong>. Pix com 10% off, cartão em até 12x sem juros. E todo material novo que eu for lançando entra automático na sua Área de Membros — você não paga de novo.
          </p>
          <p style="margin:0 0 28px;font-size:15px;line-height:1.65;color:#1A1C29">
            Se quiser ir além dos guias, tem também o Plano Plus, com encontro mensal ao vivo comigo (60 min) e grupo VIP no WhatsApp.
          </p>
        </td></tr>
        <tr><td align="center" style="padding:0 40px 28px">
          <a href="${linkPremium}" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:16px 32px;text-decoration:none;font-size:12px;letter-spacing:.2em;text-transform:uppercase;font-weight:800">Conhecer a Biblioteca</a>
        </td></tr>
        <tr><td style="padding:0 40px 24px">
          <p style="margin:0;font-size:12px;line-height:1.5;color:rgba(26,28,41,0.5);text-align:center">
            Ou <a href="${linkMembros}" style="color:#B89579">entra na Área de Membros</a> pra conferir os materiais que já são seus.
          </p>
        </td></tr>
        <tr><td style="padding:20px 40px;border-top:1px solid #E8E2D8;background:#FBF8F2">
          <p style="margin:0 0 8px;font-size:11px;line-height:1.6;color:#8a8881;text-align:center">
            Você está recebendo isso porque se cadastrou em <a href="${SITE}" style="color:#B89579">bastidoresdasindicatura.com.br</a>.
          </p>
          <p style="margin:0 0 8px;font-size:11px;line-height:1.6;color:#8a8881;text-align:center">
            Prefere não receber esse tipo de e-mail? <a href="${SITE}/api/unsubscribe?email=${encodeURIComponent(email)}" style="color:#B89579">Descadastrar</a>.
          </p>
          <p style="margin:0;font-size:10px;line-height:1.6;color:#8a8881;text-align:center;letter-spacing:.06em">
            <a href="${SITE}/politica-de-privacidade/" style="color:#B89579">Política de Privacidade</a>
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
