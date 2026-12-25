// Netlify Function v2 · GET/POST /api/wa-templates
//
// GET  → devolve os templates ja sincronizados (store wa-templates)
// POST → puxa a lista atual da Meta, grava e devolve. Template que foi
//        apagado na Meta some daqui tambem.

import { verify } from '../lib/auth-token.mjs';
import { listTemplates as metaListTemplates } from '../lib/wa-meta.mjs';
import { listTemplates, replaceTemplates, auditLog } from '../lib/wa-store.mjs';

export const config = {
  path: ['/api/wa-templates', '/.netlify/functions/wa-templates'],
};

function sortTemplates(list) {
  return [...list].sort((a, b) => String(a.name).localeCompare(String(b.name)) || String(a.language).localeCompare(String(b.language)));
}

export default async (req) => {
  const secret = process.env.AUTH_SECRET || 'bastidores-da-sindicatura-fallback';
  const auth = req.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const payload = verify(token, secret);
  if (!payload) return json({error: 'Não autorizado'}, 401);

  if (req.method === 'GET') {
    const templates = await listTemplates();
    return json({ok: true, templates: sortTemplates(templates)});
  }

  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  try {
    const {templates} = await metaListTemplates();
    const result = await replaceTemplates(templates);
    await auditLog({actor: payload.email || 'admin', action: 'wa-templates-sync', target: 'templates', payload: result});
    const saved = await listTemplates();
    return json({ok: true, ...result, templates: sortTemplates(saved)});
  } catch (err) {
    return json({error: 'Não deu pra sincronizar com a Meta: ' + err.message}, 502);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: {'Content-Type': 'application/json; charset=utf-8'},
  });
}
