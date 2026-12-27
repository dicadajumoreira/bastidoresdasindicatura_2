// Compartilhado entre auth, leads e update-status.
// Vive FORA de netlify/functions/ para o Netlify NÃO empacotar como function.
// Importando uma function em outra (./auth.mjs) quebrava o bundling em produção.
//
// Cada token diz pra que serve no campo `type`:
//   'admin'                 painel /admin e chamadas entre funções do próprio site
//   'membros-session'       membro logado
//   'membros-set-password'  link de criar senha
//   'transacional', ...     link de descadastro
// Quem confere aceita só o tipo que espera.

import crypto from 'node:crypto';

export const TOKEN_VALIDITY_HOURS = 12;

// Segredo das assinaturas. Sem AUTH_SECRET no Netlify, sai de outra chave que
// só o servidor conhece.
let avisado = false;
export function authSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  const base = process.env.RESEND_API_KEY || process.env.ADMIN_PASSWORD;
  if (!base) throw new Error('Falta AUTH_SECRET no Netlify');
  if (!avisado) { avisado = true; console.warn('[auth-token] AUTH_SECRET nao definido, usando chave derivada'); }
  return crypto.createHmac('sha256', base).update('bastidores-auth').digest('hex');
}

export function sign(payload, secret) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verify(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  const a = Buffer.from(String(sig || ''));
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!(payload.exp > Date.now())) return null;
    return payload;
  } catch {
    return null;
  }
}

// Link de descadastro. Vale 1 ano, então precisa abrir mesmo se o segredo mudar
// nesse meio tempo: aceita os antigos, só pra descadastro.
export function verifyDescadastro(token) {
  const payload = verify(token, authSecret())
    || (process.env.AUTH_SECRET ? null : verify(token, 'bastidores-da-sindicatura-fallback'));
  return payload && payload.email && ['transacional', 'broadcast'].includes(payload.type) ? payload : null;
}

// Token do painel. Também serve pras chamadas entre funções (`origem` diz quem chamou).
export function signAdmin(secret, {validade = TOKEN_VALIDITY_HOURS * 60 * 60 * 1000, origem} = {}) {
  return sign({type: 'admin', ...(origem ? {origem} : {}), iat: Date.now(), exp: Date.now() + validade}, secret);
}

// Lê o Bearer da requisição e confere se é uma sessão do admin.
export function verifyAdminRequest(req, secret) {
  const auth = req.headers.get('authorization') || '';
  const payload = verify(auth.startsWith('Bearer ') ? auth.slice(7) : '', secret);
  return payload && payload.type === 'admin' ? payload : null;
}
