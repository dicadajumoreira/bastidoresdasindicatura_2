// Netlify Function v2 · POST /api/membros-update-profile
// Atualiza os dados do cadastro do membro autenticado.
//
// Body: { token, nome, cidade, estado, whatsapp, instagram, linkedin, facebook,
//          site, bio, atuacao, data_nascimento, modalidade,
//          documento, cep, endereco, numero, complemento,
//          bairro, pais, condominio }
// Resposta: { ok, lead } ou { error }
//
// Validações:
// - Token de sessão (type='membros-session' ou 'membros') válido
// - Só altera os campos editáveis. NÃO permite mudar e-mail (é a
//   chave de identidade), origem, status, ativo, unsubscribed.

import { getStore } from '@netlify/blobs';
import { verify, authSecret } from '../lib/auth-token.mjs';
import { findLeadByEmail } from '../lib/members-email-index.mjs';
import { limparDocumento, tipoDoDocumento } from '../lib/documento.mjs';
import { toE164 } from '../lib/wa-phone.mjs';

export const config = {
  path: ['/api/membros-update-profile', '/.netlify/functions/membros-update-profile'],
};

const UF_VALID = new Set(['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']);

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON inválido'}, 400); }

  const token = String(body.token || '');
  if (!token) return json({error: 'Sessão expirada. Faça login de novo.'}, 401);

  const secret = authSecret();
  const payload = verify(token, secret);
  if (!payload || !payload.email || (payload.type !== 'membros' && payload.type !== 'membros-session')) {
    return json({error: 'Sessão expirada. Faça login de novo.'}, 401);
  }

  const email = String(payload.email).toLowerCase();

  // Encontra o lead via índice (com fallback de scan)
  const lookup = await findLeadByEmail(email);
  if (!lookup.lead) return json({error: 'Cadastro não encontrado ou desativado.'}, 403);

  // Carrega o registro completo pra atualizar
  let current;
  try {
    const store = getStore({name: 'leads', consistency: 'strong'});
    current = await store.get(lookup.lead.id, {type: 'json'});
  } catch (err) {
    return json({error: 'Falha ao carregar o cadastro: ' + err.message}, 500);
  }
  if (!current) return json({error: 'Cadastro não encontrado.'}, 404);

  // Sanitiza os campos editáveis
  const sanitize = (v) => String(v == null ? '' : v).trim();
  const digits = (v) => sanitize(v).replace(/\D/g, '');
  const stripAt = (v) => sanitize(v).replace(/^@+/, '').replace(/^https?:\/\/(www\.)?(instagram\.com|linkedin\.com\/in|facebook\.com)\//i, '').replace(/\/+$/, '');
  const documento = limparDocumento(body.documento);
  // Número de fora do Brasil chega com + e o código do país: fica como está.
  const tel = sanitize(body.whatsapp);
  const e164 = /^\+(?!55)/.test(tel) ? digits(tel).slice(0, 15) : toE164(tel);
  const noBrasil = /^(bra[sz]il)?$/i.test(sanitize(body.pais));
  const cleaned = {
    nome: sanitize(body.nome),
    cidade: sanitize(body.cidade),
    estado: sanitize(body.estado).toUpperCase().slice(0, 2),
    whatsapp: e164 ? '+' + e164 : tel,
    instagram: stripAt(body.instagram),
    linkedin: stripAt(body.linkedin),
    facebook: stripAt(body.facebook),
    site: sanitize(body.site).slice(0, 200),
    bio: sanitize(body.bio).slice(0, 500),
    atuacao: sanitize(body.atuacao),
    data_nascimento: normalizeDataNasc(sanitize(body.data_nascimento)),
    modalidade: sanitize(body.modalidade),
    documento_tipo: tipoDoDocumento(documento),
    documento,
    cep: noBrasil ? digits(body.cep).slice(0, 8) : sanitize(body.cep).slice(0, 12),
    endereco: sanitize(body.endereco).slice(0, 200),
    numero: sanitize(body.numero).slice(0, 20),
    complemento: sanitize(body.complemento).slice(0, 80),
    bairro: sanitize(body.bairro).slice(0, 100),
    pais: sanitize(body.pais).slice(0, 60) || 'Brasil',
    condominio: sanitize(body.condominio).slice(0, 150),
  };

  if (cleaned.estado && !UF_VALID.has(cleaned.estado)) {
    return json({error: 'UF inválido.'}, 400);
  }
  if (!cleaned.nome) return json({error: 'Nome é obrigatório.'}, 400);
  if (cleaned.documento && !cleaned.documento_tipo) {
    return json({error: 'O CPF ou CNPJ não confere. Olhe os números de novo.'}, 400);
  }
  if (cleaned.cep && noBrasil && cleaned.cep.length !== 8) {
    return json({error: 'CEP precisa ter 8 números.'}, 400);
  }

  // Monta o registro atualizado (preserva campos não-editáveis)
  const updated = {
    ...current,
    nome: cleaned.nome,
    cidade: cleaned.cidade,
    estado: cleaned.estado,
    whatsapp: cleaned.whatsapp,
    instagram: cleaned.instagram,
    linkedin: cleaned.linkedin,
    facebook: cleaned.facebook,
    site: cleaned.site,
    bio: cleaned.bio,
    atuacao: cleaned.atuacao,
    data_nascimento: cleaned.data_nascimento,
    documento_tipo: cleaned.documento_tipo,
    documento: cleaned.documento,
    cep: cleaned.cep,
    endereco: cleaned.endereco,
    numero: cleaned.numero,
    complemento: cleaned.complemento,
    bairro: cleaned.bairro,
    pais: cleaned.pais,
    condominio: cleaned.condominio,
    ...(cleaned.modalidade ? {modalidade: cleaned.modalidade} : {}),
    updatedAt: new Date().toISOString(),
    profileUpdatedAt: new Date().toISOString(),
  };

  try {
    const store = getStore({name: 'leads', consistency: 'strong'});
    await store.setJSON(current.id, updated);
  } catch (err) {
    return json({error: 'Falha ao salvar: ' + err.message}, 500);
  }

  // Atualiza o índice incrementalmente
  try {
    const idxStore = getStore({name: 'members-email-index', consistency: 'strong'});
    const idx = await idxStore.get('index', {type: 'json'});
    if (idx && idx.byEmail && idx.byEmail[email]) {
      idx.byEmail[email] = {
        ...idx.byEmail[email],
        nome: updated.nome,
      };
      idx.lastIncrementalAt = new Date().toISOString();
      await idxStore.setJSON('index', idx);
    }
  } catch (err) {
    console.error('[membros-update-profile] index update failed:', err.message);
  }

  return json({
    ok: true,
    lead: {
      nome: updated.nome,
      email: updated.email,
      cidade: updated.cidade,
      estado: updated.estado,
      whatsapp: updated.whatsapp,
      instagram: updated.instagram,
      linkedin: updated.linkedin,
      facebook: updated.facebook,
      site: updated.site,
      bio: updated.bio,
      atuacao: updated.atuacao,
      data_nascimento: updated.data_nascimento,
      documento_tipo: updated.documento_tipo,
      documento: updated.documento,
      cep: updated.cep,
      endereco: updated.endereco,
      numero: updated.numero,
      complemento: updated.complemento,
      bairro: updated.bairro,
      pais: updated.pais,
      condominio: updated.condominio,
      modalidade: updated.modalidade || '',
    },
  });
};

function normalizeDataNasc(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  let m;
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return `${m[2]}-${m[3]}-${m[1]}`;
  if ((m = s.match(/^(\d{2})-(\d{2})-(\d{4})$/))) return s;
  if ((m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) return `${m[2]}-${m[1]}-${m[3]}`;
  return s;
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: {'Content-Type': 'application/json; charset=utf-8'},
  });
}
