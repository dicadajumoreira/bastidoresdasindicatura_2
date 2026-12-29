// Lib compartilhada · link do botão dos e-mails que levam à Área de Membros.
// Quem já tem senha vai pro login. Quem nunca criou, cria agora (o link vale
// 7 dias).

import { getStore } from '@netlify/blobs';
import { sign, authSecret } from './auth-token.mjs';

const SITE = 'https://bastidoresdasindicatura.com.br';

export async function linkDeAcesso(email) {
  let semSenha = true;
  try {
    semSenha = !(await getStore({name: 'member-passwords', consistency: 'strong'}).get(email, {type: 'json'}));
  } catch {}
  if (!semSenha) return {semSenha, url: `${SITE}/membros/`};
  const token = sign({email, type: 'membros-set-password', exp: Date.now() + 7 * 24 * 60 * 60 * 1000}, authSecret());
  return {semSenha, url: `${SITE}/membros/?action=set-password&t=${encodeURIComponent(token)}`};
}
