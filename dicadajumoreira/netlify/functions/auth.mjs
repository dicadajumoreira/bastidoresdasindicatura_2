// Netlify Function v2 · POST /api/auth
//
// Confere a senha do painel e devolve um token assinado, que o navegador
// guarda so enquanto a aba estiver aberta.
//
// Variaveis no Netlify:
//   ADMIN_PASSWORD — senha do painel
//   AUTH_SECRET    — texto longo e aleatorio (16+ caracteres) que assina o login

import { createHash, timingSafeEqual } from 'node:crypto';
import { sign, TOKEN_VALIDITY_HOURS } from '../lib/auth-token.mjs';
import { authSecret, json } from '../lib/admin-auth.mjs';

export const config = { path: '/api/auth' };

function samePassword(a, b) {
  const ha = createHash('sha256').update(String(a)).digest();
  const hb = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  const adminPassword = process.env.ADMIN_PASSWORD;
  const secret = authSecret();
  if (!adminPassword || !secret) {
    return json({error: 'Painel ainda não configurado. Faltam ADMIN_PASSWORD e AUTH_SECRET no Netlify.'}, 500);
  }

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON inválido'}, 400); }
  const password = String(body.password || '').trim();
  if (!password) return json({error: 'Digite a senha.'}, 400);

  // Atraso fixo pra atrapalhar tentativa em serie
  await new Promise((r) => setTimeout(r, 400));

  if (!samePassword(password, adminPassword)) return json({error: 'Senha incorreta.'}, 401);

  const exp = Date.now() + TOKEN_VALIDITY_HOURS * 60 * 60 * 1000;
  return json({ok: true, token: sign({iat: Date.now(), exp}, secret), exp});
};
