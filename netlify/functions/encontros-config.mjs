// Netlify Function v2 · GET/POST /api/encontros-config
// Painel do admin: lê e salva os encontros mensais on-line do plano Plus.
//
// GET e POST exigem o token do admin. O GET também, porque a resposta traz
// o link do Teams e as gravações, que são de quem pagou.

import { verifyAdminRequest } from '../lib/auth-token.mjs';
import { loadEncontros, saveEncontros } from '../lib/encontros-config.mjs';

export const config = {
  path: ['/api/encontros-config', '/.netlify/functions/encontros-config'],
};

export default async (req) => {
  if (req.method !== 'GET' && req.method !== 'POST') return json({error: 'Method not allowed'}, 405);
  const secret = process.env.AUTH_SECRET || 'bastidores-da-sindicatura-fallback';
  if (!verifyAdminRequest(req, secret)) return json({error: 'Não autorizado'}, 401);

  if (req.method === 'GET') {
    try {
      return json({ok: true, config: await loadEncontros()});
    } catch (err) {
      return json({error: 'Falha ao carregar os encontros: ' + err.message}, 500);
    }
  }

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON inválido'}, 400); }
  if (!body || !Array.isArray(body.encontros)) return json({error: 'Lista de encontros ausente'}, 400);

  try {
    // Outra aba salvou depois que esta carregou: não passa por cima.
    const current = await loadEncontros();
    if ((current.updatedAt || null) !== (body.updatedAt || null)) {
      return json({error: 'Os encontros foram alterados em outra aba. Recarregue a página antes de salvar.'}, 409);
    }
    return json({ok: true, config: await saveEncontros(body)});
  } catch (err) {
    return json({error: 'Falha ao salvar: ' + err.message}, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'},
  });
}
