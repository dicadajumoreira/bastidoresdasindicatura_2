// Netlify Function v2 · POST /api/membros-login
// Autentica via e-mail + senha. Devolve um token de sessão (HMAC, 7 dias).
//
// Body: { email, password }
// Resposta: { ok: true, token, email, nome } ou { error }
//
// Importante: a resposta de "credenciais inválidas" e "e-mail não cadastrado"
// é IDÊNTICA pra não permitir enumerar a base.

import { getStore } from '@netlify/blobs';
import { sign, authSecret, signAdmin } from '../lib/auth-token.mjs';
import { verifyPassword } from '../lib/password.mjs';
import { findLeadByEmail } from '../lib/members-email-index.mjs';
import { loadMentoriaConfig } from '../lib/mentoria-config.mjs';
import { ofertas } from '../lib/ofertas.mjs';
import { enderecosDosLivros } from '../lib/livros.mjs';

export const config = {
  path: ['/api/membros-login', '/.netlify/functions/membros-login'],
};

export default async (req) => {
  if (req.method !== 'POST') return json({error: 'Method not allowed'}, 405);

  let body;
  try { body = await req.json(); } catch { return json({error: 'JSON inválido'}, 400); }

  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!email || !email.includes('@') || !password) {
    return json({error: 'E-mail ou senha inválidos.'}, 400);
  }

  // 1) Procura senha cadastrada
  let credentials = null;
  try {
    const pwStore = getStore({name: 'member-passwords', consistency: 'strong'});
    credentials = await pwStore.get(email, {type: 'json'});
  } catch {}

  // 2) Procura o cadastro do lead via índice (com fallback pra scan)
  const lookup = await findLeadByEmail(email);
  const lead = lookup.lead;

  // 3) Valida
  if (!lead || !credentials || !verifyPassword(password, credentials.passwordHash)) {
    return json({error: 'E-mail ou senha inválidos. Se ainda não criou senha, use a opção "Criar minha senha".'}, 401);
  }

  // 4) Emite token de sessão de 7 dias
  const secret = authSecret();
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const token = sign({email, type: 'membros-session', exp}, secret);

  // Sempre devolve a config da Mentoria. Sanitizada (sem teamsLink,
  // sem gravações) pra quem nao eh inscrito — assim o frontend usa o
  // mesmo cronograma como teaser pra todos os membros logados.
  let mentoriaConfig = null;
  try {
    mentoriaConfig = await loadMentoriaConfig({sanitize: !lead.mentoria});
  } catch {}

  return json({
    ok: true, token, email,
    nome: lead.nome || '',
    perfil: lead.perfil || null,
    perfil_nome: lead.perfil_nome || null,
    mentoria: !!lead.mentoria,
    mentoriaModalidade: lead.mentoriaModalidade || null,
    mentoriaConfig,
    premium: lead.premium,
    premiumTier: lead.premiumTier,
    premiumExpired: lead.premiumExpired,
    premiumExpiresAt: lead.premiumExpiresAt,
    plusExpiresAt: lead.plusExpiresAt,
    ofertas: ofertas(lead),
    livros: enderecosDosLivros(email, lead.livros),
    origens: Array.isArray(lead.origens) ? lead.origens : (lead.origem ? [lead.origem] : []),
  });
};

async function triggerIndexBuild(req) {
  try {
    const origin = new URL(req.url).origin;
    fetch(`${origin}/.netlify/functions/members-email-index-build-background`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'Authorization': `Bearer ${signAdmin(authSecret(), {validade: 5 * 60 * 1000, origem: 'login'})}`},
      body: JSON.stringify({}),
    }).catch(() => {});
  } catch {}
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: {'Content-Type': 'application/json; charset=utf-8'},
  });
}
