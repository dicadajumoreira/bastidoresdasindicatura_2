// Netlify Function v2 · GET/POST /api/wa-templates
//
// GET  → devolve os templates ja sincronizados (store wa-templates)
// POST → puxa a lista atual da Meta, grava e devolve. Template que foi
//        apagado na Meta some daqui tambem.

import { requireAdmin, json } from '../lib/admin-auth.mjs';
import { listTemplates as metaListTemplates } from '../lib/wa-meta.mjs';
import { listTemplates, replaceTemplates, auditLog } from '../lib/wa-store.mjs';

export const config = { path: '/api/wa-templates' };

function sortTemplates(list) {
  return [...list].sort((a, b) => String(a.name).localeCompare(String(b.name)) || String(a.language).localeCompare(String(b.language)));
}

export default async (req) => {
  const payload = requireAdmin(req);
  if (!payload) return json({error: 'Não autorizado'}, 401);

  if (req.method === 'GET') {
    const templates = await listTemplates();
    return json({ok: true, templates: sortTemplates(templates)});
  }

  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  try {
    const {templates} = await metaListTemplates();
    const result = await replaceTemplates(templates);
    await auditLog({actor: 'admin', action: 'wa-templates-sync', target: 'templates', payload: result});
    const saved = await listTemplates();
    return json({ok: true, ...result, templates: sortTemplates(saved)});
  } catch (err) {
    return json({error: 'Não deu pra sincronizar com a Meta: ' + err.message}, 502);
  }
};
