// Netlify Function v2 · POST /api/submit
// Recebe uma aplicação (qualquer formulário) e salva no Netlify Blobs.
//
// O Blobs é o BANCO real e persistente (sobrevive a deploys). Gravamos no
// store principal "leads" com retry e, por segurança, uma cópia redundante
// em "leads-backup". Se a gravação principal falhar de vez, devolvemos erro —
// o front avisa o usuário pra refazer, então nenhum cadastro se perde em
// silêncio.
//
// Obs.: o Netlify Forms NÃO captura estes envios porque o site usa
// skip_processing (necessário pro preview de OG/WhatsApp das landings), o que
// desliga a detecção de forms do Netlify. Por isso o banco é o Blobs, lido
// pelo /admin/.

import { getStore } from '@netlify/blobs';
import { sendEmails } from '../lib/email-resend.mjs';
import { toE164 } from '../lib/wa-phone.mjs';
import { juntarAcesso } from '../lib/premium-access.mjs';
import { juntarLivros } from '../lib/livros.mjs';

export const config = {
  path: ['/api/submit', '/.netlify/functions/submit'],
};

// Os guias agora saem só pela Biblioteca. As origens deles (checklist, lgpd,
// conflitos...) continuam nos cadastros antigos, e é por elas que a Área de
// Membros sabe o que cada pessoa já tinha pedido. Aqui não entram mais.
// A Mentoria também saiu daqui: a aplicação acabou e a compra é direta, em
// bs-loja.jsx. Página nova com cadastro: a origem dela entra nesta lista.
const VALID_ORIGENS = new Set(['sorteio-mba']);

// Só o próprio sistema escreve estes campos (compra, painel, descadastro).
// Se vierem no corpo de um formulário, são ignorados.
const CAMPOS_DO_SISTEMA = new Set(['id', 'createdAt', 'updatedAt', 'deletedAt', 'status', 'notes', 'ativo', 'unsubscribed', 'unsubscribedAt', 'mentoria', 'mentoriaAt', 'mentoriaModalidade', 'premium', 'premiumAt', 'premiumMetodo', 'premiumTier', 'premiumExpiresAt', 'plusExpiresAt', 'livros', 'referredBy', 'stripeCustomerId', 'stripePayments', 'acessoHistorico']);

async function saveWithRetry(store, id, lead, tries = 4) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try { await store.setJSON(id, lead); return; }
    catch (e) { lastErr = e; await new Promise((r) => setTimeout(r, 200 * (i + 1))); }
  }
  throw lastErr;
}

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  let body;
  try { body = await req.json(); } catch { return json({error: 'Invalid JSON'}, 400); }

  // Sem origem era a aplicação da Mentoria. Página guardada no navegador ainda
  // pode mandar.
  const origem = body.origem || 'mentoria';
  if (!VALID_ORIGENS.has(origem)) {
    return json({
      error: origem === 'mentoria'
        ? 'A vaga na Mentoria agora se compra direto na página inicial: https://bastidoresdasindicatura.com.br/#vagas'
        : 'Este guia agora sai só pela Biblioteca: https://bastidoresdasindicatura.com.br/premium/',
      closed: true,
    }, 410);
  }

  // ENCERRAMENTO: sorteio do MBA fechou às 23h59 de 12/06/2026 (Brasília).
  // Bloqueia qualquer cadastro nessa origem depois disso, mesmo se alguém
  // tentar burlar o frontend (edição local, Postman, etc).
  const SORTEIO_MBA_CUTOFF_MS = Date.UTC(2026, 5, 13, 2, 59, 59); // 13/06 02:59:59 UTC = 12/06 23h59 BRT
  if (origem === 'sorteio-mba' && Date.now() >= SORTEIO_MBA_CUTOFF_MS) {
    return json({
      error: 'As inscrições do sorteio do MBA Executivo IBMEC foram encerradas em 12/06/2026 às 23h59 (Brasília). O sorteio acontece ao vivo no Instagram @dicadajumoreira.',
      closed: true,
    }, 403);
  }

  // Campos obrigatórios padronizados em TODOS os formulários:
  // nome, cidade, estado, e-mail, WhatsApp, Instagram, atuação, data de nascimento.
  const required = ['nome', 'cidade', 'estado', 'email', 'whatsapp', 'instagram', 'atuacao', 'data_nascimento'];

  for (const k of required) {
    if (!body[k] || String(body[k]).trim() === '') {
      return json({error: `Campo obrigatório ausente: ${k}`}, 400);
    }
  }

  // Gera id único
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // Normaliza data_nascimento pro formato MM-DD-YYYY (input type=date manda YYYY-MM-DD).
  // Se vier em outro formato, mantém o valor original (tolerante).
  const normDataNasc = (() => {
    const raw = String(body.data_nascimento || '').trim();
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${m[2]}-${m[3]}-${m[1]}`;
    return raw;
  })();

  // Normaliza WhatsApp pro padrao E.164 com +55 na frente.
  // Aceita qualquer coisa que o usuario digitou: '11999999999',
  // '(11) 99999-9999', '+55 11 99999-9999', '551199999999' etc.
  // Sempre grava '+5511999999999' (formato oficial internacional).
  // Se nao conseguir normalizar (numero invalido/curto demais), preserva
  // o valor original + guarda flag pra flagar no admin.
  const normWhatsapp = (() => {
    const raw = String(body.whatsapp || '').trim();
    const e164 = toE164(raw);
    return e164 ? '+' + e164 : raw;
  })();

  const campos = Object.fromEntries(Object.entries(body).filter(([k]) => !CAMPOS_DO_SISTEMA.has(k)));

  const lead = {
    id,
    createdAt: new Date().toISOString(),
    status: 'novo',  // novo | lido | respondido | convidado | recusado
    notes: '',
    ...campos,
    origem,
    data_nascimento: normDataNasc,
    whatsapp: normWhatsapp,
    // Preserva o original em campo separado pra referencia (se normalizacao
    // divergiu do que o usuario digitou, da pra investigar).
    whatsapp_raw: body.whatsapp && body.whatsapp !== normWhatsapp ? body.whatsapp : undefined,
  };

  // 1) Gravação principal (com retry). Se falhar de vez, devolve erro: o front
  //    mostra "tente novamente", então o lead não some.
  try {
    const store = getStore({name: 'leads', consistency: 'strong'});
    await saveWithRetry(store, id, lead);
  } catch (err) {
    return json({error: 'Não foi possível salvar agora. Por favor, tente novamente.'}, 500);
  }

  // 2) Cópia redundante de segurança (best-effort: não derruba o cadastro).
  try {
    const backup = getStore({name: 'leads-backup', consistency: 'strong'});
    await backup.setJSON(id, lead);
  } catch { /* o principal já está salvo */ }

  // 3) Atualiza o índice de e-mails da área de membros (best-effort).
  //    Se o índice não existir ainda, deixa pra próxima rebuild.
  try {
    const emailNorm = String(lead.email || '').trim().toLowerCase();
    if (emailNorm && emailNorm.includes('@')) {
      const idxStore = getStore({name: 'members-email-index', consistency: 'strong'});
      const idx = await idxStore.get('index', {type: 'json'});
      if (idx && idx.byEmail) {
        const existing = idx.byEmail[emailNorm];
        // Une origens (array): acumula todas as landings onde o e-mail se
        // inscreveu, pra Area de Membros saber o que esta desbloqueado.
        const prevOrigens = Array.isArray(existing?.origens) ? existing.origens : [];
        const nextOrigensSet = new Set(prevOrigens.map(String));
        if (lead.origem) nextOrigensSet.add(String(lead.origem));
        idx.byEmail[emailNorm] = {
          // Quem já pagou continua ligado ao cadastro que tem os pagamentos
          id: (existing?.premium || existing?.mentoria || existing?.livros?.length) ? existing.id : lead.id,
          nome: lead.nome || (existing?.nome || ''),
          unsubscribed: !!lead.unsubscribed,
          ativo: lead.ativo !== false,
          createdAt: lead.createdAt,
          // Preserva perfil existente se a aplicação atual não tem
          perfil: lead.perfil || existing?.perfil || null,
          perfil_nome: lead.perfil_nome || existing?.perfil_nome || null,
          // Preserva Mentoria e Premium, com as datas de acesso
          mentoria: !!existing?.mentoria,
          mentoriaAt: existing?.mentoriaAt || null,
          mentoriaModalidade: existing?.mentoriaModalidade || null,
          ...juntarAcesso(existing),
          livros: juntarLivros(existing),
          origens: Array.from(nextOrigensSet),
        };
        idx.count = Object.keys(idx.byEmail).length;
        idx.lastIncrementalAt = new Date().toISOString();
        await idxStore.setJSON('index', idx);
      }
    }
  } catch (err) {
    console.error('[submit] member index update failed:', err.message);
  }

  // 4) Disparo de e-mails via Resend (best-effort, em paralelo, com
  //    timeout próprio dentro do módulo). Se falhar, NÃO derruba o
  //    cadastro nem atrasa demais a resposta pro front.
  try {
    await sendEmails(lead);
  } catch (err) {
    console.error('[submit] sendEmails failed:', err.message);
  }

  return json({ok: true, id});
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {'Content-Type': 'application/json; charset=utf-8'},
  });
}
