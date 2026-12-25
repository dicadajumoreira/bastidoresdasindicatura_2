// Lib compartilhada · confere o login do painel.
//
// Sem AUTH_SECRET configurado no Netlify ninguem entra: nao existe segredo
// reserva no codigo (o repositorio e publico, um segredo fixo aqui
// permitiria fabricar um login).

import { verify } from './auth-token.mjs';

export function authSecret() {
  const s = process.env.AUTH_SECRET;
  return s && s.length >= 16 ? s : null;
}

// Devolve o payload do token quando o pedido vem de um admin logado,
// senao null.
export function requireAdmin(req) {
  const secret = authSecret();
  if (!secret) return null;
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  return verify(token, secret);
}

export function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'},
  });
}
