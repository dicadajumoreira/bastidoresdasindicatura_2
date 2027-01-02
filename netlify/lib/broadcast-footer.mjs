// Rodapé padrão pra TODO disparo em massa: link de descadastro
// (token assinado por destinatário) + redes sociais + política de
// privacidade.
//
// Uso típico:
//   import { withBroadcastFooter } from '../lib/broadcast-footer.mjs';
//   const personalizedHtml = withBroadcastFooter(html, email, vars);
//
// O rodapé entra no fim do e-mail, menos quando o texto já traz o próprio
// link de descadastro ({{unsubscribe_url}}), como os rascunhos do painel.
// Assim ninguém recebe dois rodapés, e nenhum e-mail sai sem o link.

import { makeUnsubscribeUrl } from './email-resend.mjs';

const BROADCAST_FOOTER = `
<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
  <tr><td align="center" style="padding:0 16px 32px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px">
      <tr><td style="padding:14px 40px 8px;background:#F7F5F2;border-top:1px solid #E8E2D8;text-align:center">
        <p style="margin:0;font-size:12px;line-height:1.7;color:#8a8881">
          <a href="https://instagram.com/dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">Instagram @dicadajumoreira</a>
          &nbsp;·&nbsp;
          <a href="https://youtube.com/@dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">YouTube @dicadajumoreira</a>
        </p>
      </td></tr>
      <tr><td style="padding:14px 40px 18px;background:#FBF8F2;border-top:1px solid #E8E2D8;text-align:center">
        <p style="margin:0;font-size:11px;line-height:1.6;color:#8a8881">
          Não quer mais receber? <a href="{{unsubscribe_url}}" style="color:#B89579">Descadastre ou reduza a frequência</a>.
        </p>
        <p style="margin:6px 0 0;font-size:10px;line-height:1.6;color:#8a8881;letter-spacing:.06em">
          <a href="https://bastidoresdasindicatura.com.br/politica-de-privacidade/" style="color:#B89579">Política de Privacidade</a>
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>`;

// Aplica personalização de variáveis ({{nome}}, etc) E injeta a URL
// única de descadastro do destinatário no rodapé.
// IMPORTANTE: passa unsubscribe_url DENTRO das vars, senão o personalize
// (que apaga placeholders desconhecidos) come o {{unsubscribe_url}} antes
// do replace acontecer e o link sai vazio.
export function withBroadcastFooter(html, recipientEmail, vars = {}) {
  const unsubUrl = makeUnsubscribeUrl(recipientEmail, 'broadcast') || '';
  const corpo = String(html || '');
  return personalize(corpo.includes('{{unsubscribe_url}}') ? corpo : corpo + BROADCAST_FOOTER, {...vars, unsubscribe_url: unsubUrl});
}

// Sem nome, a saudação fica só "Oi." em vez de chamar a pessoa de "aí".
export function personalize(template, vars) {
  let texto = String(template == null ? '' : template);
  if (!vars.nome) texto = texto.replace(/,\s*\{\{nome\}\}/g, '').replace(/\{\{nome\}\},\s*(\S)/g, (_, l) => l.toUpperCase());
  return texto.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    const v = vars[k];
    return v == null ? '' : String(v);
  });
}

// Primeiro nome pra saudação. Devolve vazio quando o que está no cadastro não é
// nome de gente (e-mail, número, nome de prédio ou cargo).
export function primeiroNome(nome) {
  const p = String(nome || '').trim().split(/\s+/)[0] || '';
  if (!/^[\p{L}'-]{2,}$/u.test(p)) return '';
  if (/^(condom[ií]nio|edif[ií]cio|residencial|administradora?|s[ií]ndic[oa]|portaria|contato|dra?|sra?|dona?)$/i.test(p)) return '';
  return p === p.toUpperCase() || p === p.toLowerCase() ? p[0].toUpperCase() + p.slice(1).toLowerCase() : p;
}

export { BROADCAST_FOOTER };
