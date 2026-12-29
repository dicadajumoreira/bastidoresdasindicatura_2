// Netlify Function v2 · GET/POST /api/assinaturas
// Aba Assinaturas do painel: quem comprou, quem tem acesso e até quando.
//
// GET  → { ok, pessoas, incompleto }
// POST → { acao: 'liberar', email, tier, ate?, motivo?, nome?, whatsapp? }
//        { acao: 'tirar', email, motivo? }
//        { acao: 'enviar-acesso', email }
//
// Só o admin. A lista sai dos cadastros quentes (a fonte da verdade) e as
// datas sempre de premium-access.mjs. A mesma pessoa pode ter vários
// cadastros: aqui ela aparece uma vez, com tudo somado.
//
// O que o painel libera ou tira fica anotado no cadastro, em `acessoHistorico`.

import { getStore } from '@netlify/blobs';
import { verifyAdminRequest, authSecret } from '../lib/auth-token.mjs';
import { buildLeads } from '../lib/leads-index.mjs';
import { acessoAtual, juntarAcesso, registrarCompra, definirAcesso, dataBR } from '../lib/premium-access.mjs';
import { linkDeAcesso } from '../lib/link-de-acesso.mjs';
import { toE164 } from '../lib/wa-phone.mjs';

export const config = {
  path: ['/api/assinaturas', '/.netlify/functions/assinaturas'],
};

const FROM = 'Bastidores da Sindicatura <contato@dicadajumoreira.com.br>';
const TRINTA_DIAS = 30 * 24 * 60 * 60 * 1000;

const abrir = (name) => getStore({name, consistency: 'strong'});
const chave = (email) => String(email || '').trim().toLowerCase();
const texto = (v, max) => String(v || '').trim().slice(0, max);

export default async (req) => {
  if (req.method !== 'GET' && req.method !== 'POST') return json({error: 'Method not allowed'}, 405);
  if (!verifyAdminRequest(req, authSecret())) return json({error: 'Não autorizado'}, 401);

  try {
    if (req.method === 'GET') return await listar();
    let body;
    try { body = await req.json(); } catch { return json({error: 'JSON inválido'}, 400); }
    const email = chave(body && body.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({error: 'E-mail inválido.'}, 400);
    if (body.acao === 'liberar') return await liberar(email, body);
    if (body.acao === 'tirar') return await tirar(email, body);
    if (body.acao === 'enviar-acesso') return await enviarAcesso(email);
    return json({error: 'Ação desconhecida.'}, 400);
  } catch (err) {
    console.error('[assinaturas]', err.message);
    return json({error: 'Não consegui concluir: ' + err.message}, 500);
  }
};

async function listar() {
  const [{leads, total, truncated}, senhas] = await Promise.all([
    buildLeads(abrir('leads')),
    abrir('member-passwords').list().then((r) => new Set(r.blobs.map((b) => b.key))),
  ]);
  const porEmail = new Map();
  for (const l of leads) {
    const email = chave(l.email);
    if (!email) continue;
    if (!porEmail.has(email)) porEmail.set(email, []);
    porEmail.get(email).push(l);
  }
  const pessoas = [...porEmail].map(([email, regs]) => resumo(email, regs, senhas.has(email))).filter(Boolean);
  return json({ok: true, pessoas, incompleto: truncated || leads.length < total});
}

const lista = (v) => (Array.isArray(v) ? v : []);
const maisNovoAntes = (campo) => (a, b) => String(b[campo] || '').localeCompare(String(a[campo] || ''));

// Mesma soma do índice de membros: vale a maior data de cada cadastro ativo.
function acessoDe(vivos) {
  const alunos = vivos.filter((l) => l.mentoria);
  const comData = alunos.find((l) => l.mentoriaAt);
  return {...juntarAcesso(...vivos), mentoria: alunos.length > 0, mentoriaAt: comData ? comData.mentoriaAt : null};
}

// null pra quem nunca comprou, nunca teve plano e não é da Mentoria.
function resumo(email, regs, temSenha) {
  const vivos = regs.filter((l) => !l.deletedAt);
  const pagamentos = regs.flatMap((l) => lista(l.stripePayments)).sort(maisNovoAntes('paidAt'));
  const historico = regs.flatMap((l) => lista(l.acessoHistorico)).sort(maisNovoAntes('em'));
  const registro = acessoDe(vivos);
  const acesso = acessoAtual(registro);
  if (!acesso.premiumExpiresAt && !pagamentos.length && !historico.length) return null;

  const plus = acesso.premiumTier === 'plus';
  const venceEm = plus ? acesso.plusExpiresAt : acesso.premiumExpiresAt;
  const rep = principal(vivos.length ? vivos : regs);
  return {
    email,
    id: rep.id,
    nome: rep.nome || '',
    whatsapp: rep.whatsapp || '',
    situacao: acesso.premium
      ? (Date.parse(venceEm) - Date.now() <= TRINTA_DIAS ? 'vencendo' : 'ativa')
      : (acesso.premiumExpired ? 'vencida' : 'sem-acesso'),
    plano: acesso.premiumTier,
    venceEm,
    premiumExpiresAt: acesso.premiumExpiresAt,
    plusExpiresAt: acesso.plusExpiresAt,
    mentoria: registro.mentoria,
    mentoriaModalidade: registro.mentoria ? (vivos.some((l) => l.mentoria && l.mentoriaModalidade === 'executive') ? 'executive' : 'experience') : null,
    // Plano comprado ou liberado, sem contar o que vem com a Mentoria.
    temPlanoProprio: vivos.some((l) => l.premium),
    // Sem a Mentoria, a pessoa teria menos do que tem hoje?
    planoVemDaMentoria: acesso.premium && acessoAtual(juntarAcesso(...vivos)).premiumTier !== acesso.premiumTier,
    // Quem se descadastra ou é desativado não consegue entrar na Área de Membros.
    semLogin: vivos.length === 0 || vivos.every((l) => l.unsubscribed || l.ativo === false),
    temSenha,
    desde: pagamentos.length ? pagamentos[pagamentos.length - 1].paidAt : (rep.premiumAt || registro.mentoriaAt || (historico.length ? historico[historico.length - 1].em : null)),
    pagamentos,
    historico,
  };
}

// Cadastro que guarda os pagamentos, senão o mais recente entre os ativos.
function principal(regs) {
  const ordem = [...regs].sort(maisNovoAntes('createdAt'));
  return ordem.find((l) => lista(l.stripePayments).length)
    || ordem.find((l) => !l.unsubscribed && l.ativo !== false)
    || ordem[0];
}

async function cadastrosDe(email) {
  const store = abrir('leads');
  const {leads, truncated} = await buildLeads(store);
  if (truncated) throw new Error('a base ainda está carregando, tente de novo em um minuto');
  // Relê do banco: a lista acima pode trazer uma cópia de antes de uma compra.
  const achados = leads.filter((l) => chave(l.email) === email);
  return (await Promise.all(achados.map((l) => store.get(l.id, {type: 'json'})))).filter(Boolean);
}

async function liberar(email, body) {
  const tier = body.tier === 'plus' ? 'plus' : body.tier === 'basico' ? 'basico' : null;
  if (!tier) return json({error: 'Escolha o plano.'}, 400);
  const ate = String(body.ate || '');
  if (ate && (!/^\d{4}-\d{2}-\d{2}$/.test(ate) || !(Date.parse(`${ate}T23:59:59-03:00`) > Date.now()))) {
    return json({error: 'A data precisa ser de hoje em diante.'}, 400);
  }

  const regs = await cadastrosDe(email);
  const vivos = regs.filter((l) => !l.deletedAt);
  const now = new Date().toISOString();
  let alvo = vivos.length ? principal(vivos) : null;
  if (!alvo) {
    const nome = texto(body.nome, 150);
    if (!nome) return json({error: 'Esse e-mail ainda não tem cadastro. Preencha o nome.', faltaNome: true}, 400);
    const e164 = toE164(body.whatsapp);
    alvo = {
      id: `lead-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      email, nome,
      whatsapp: e164 ? '+' + e164 : '',
      origem: 'biblioteca-premium',
      createdAt: now,
      status: 'convidado',
      notes: '',
      ativo: true,
      unsubscribed: false,
    };
  }
  const campos = ate ? definirAcesso(tier, ate) : registrarCompra(acessoDe(vivos), tier);
  return gravar(email, regs, alvo, campos, {
    em: now, acao: 'liberado', tier, ate: tier === 'plus' ? campos.plusExpiresAt : campos.premiumExpiresAt, motivo: texto(body.motivo, 300),
  });
}

async function tirar(email, body) {
  const regs = await cadastrosDe(email);
  const vivos = regs.filter((l) => !l.deletedAt);
  if (!vivos.some((l) => l.premium)) {
    return json({error: vivos.some((l) => l.mentoria)
      ? 'O acesso desta pessoa vem da Mentoria. Pra tirar, desmarque a inscrição na tela Mentoria.'
      : 'Essa pessoa não tem plano pra tirar.'}, 400);
  }
  // Guarda o que a pessoa tinha, pra dar pra devolver igual.
  const tinha = juntarAcesso(...vivos);
  return gravar(email, regs, principal(vivos), juntarAcesso(), {
    em: new Date().toISOString(),
    acao: 'tirado',
    tier: tinha.premiumTier,
    ate: tinha.plusExpiresAt || tinha.premiumExpiresAt,
    motivo: texto(body.motivo, 300),
  });
}

// Grava o acesso no cadastro principal e zera nos outros da mesma pessoa,
// porque vale sempre a maior data entre todos.
async function gravar(email, regs, alvo, campos, anotacao) {
  const store = abrir('leads');
  const novo = {
    ...alvo,
    ...campos,
    premiumAt: campos.premium ? (alvo.premiumAt || anotacao.em) : (alvo.premiumAt || null),
    acessoHistorico: [...lista(alvo.acessoHistorico), anotacao],
    updatedAt: anotacao.em,
  };
  await store.setJSON(novo.id, novo);
  const depois = [novo];
  for (const l of regs) {
    if (l.id === novo.id) continue;
    if (l.deletedAt || !l.premium) { depois.push(l); continue; }
    const limpo = {...l, ...juntarAcesso(), updatedAt: anotacao.em};
    await store.setJSON(l.id, limpo);
    depois.push(limpo);
  }

  // Índice de membros: é ele que a Área de Membros lê.
  const idxStore = abrir('members-email-index');
  const idx = await idxStore.get('index', {type: 'json'});
  if (idx && idx.byEmail) {
    const vivos = depois.filter((l) => !l.deletedAt);
    const {mentoria, mentoriaAt} = acessoDe(vivos);
    idx.byEmail[email] = {
      ...(idx.byEmail[email] || {
        id: novo.id,
        nome: novo.nome || '',
        createdAt: novo.createdAt,
        ativo: vivos.some((l) => !l.unsubscribed && l.ativo !== false),
        unsubscribed: vivos.every((l) => l.unsubscribed),
        mentoria,
        mentoriaAt,
        mentoriaModalidade: mentoria ? (vivos.find((l) => l.mentoria).mentoriaModalidade || 'experience') : null,
        origens: [...new Set(vivos.map((l) => l.origem).filter(Boolean))],
      }),
      ...campos,
    };
    idx.count = Object.keys(idx.byEmail).length;
    idx.lastIncrementalAt = anotacao.em;
    await idxStore.setJSON('index', idx);
  }

  const temSenha = !!(await abrir('member-passwords').get(email, {type: 'json'}));
  return json({ok: true, pessoa: resumo(email, depois, temSenha)});
}

async function enviarAcesso(email) {
  if (!process.env.RESEND_API_KEY) return json({error: 'O envio de e-mail não está configurado.'}, 500);
  const pessoa = resumo(email, await cadastrosDe(email), false);
  if (!pessoa || !pessoa.plano) return json({error: 'Essa pessoa não tem acesso valendo.'}, 400);
  if (pessoa.semLogin) return json({error: 'Essa pessoa se descadastrou dos e-mails e não consegue entrar. Reative o cadastro antes.'}, 400);

  const {semSenha, url} = await linkDeAcesso(email);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json'},
    body: JSON.stringify({
      from: FROM,
      to: [email],
      subject: 'Seu acesso está liberado · Bastidores da Sindicatura',
      html: emailDeAcesso(pessoa, semSenha, url),
      reply_to: 'contato@dicadajumoreira.com.br',
    }),
  });
  if (!res.ok) return json({error: `O e-mail não saiu (Resend ${res.status}).`}, 502);
  return json({ok: true});
}

function emailDeAcesso({nome, plano, venceEm}, semSenha, url) {
  const primeiro = escapa(String(nome || '').trim().split(/\s+/)[0]);
  const plus = plano === 'plus';
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"/></head>
<body style="margin:0;padding:0;background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-style:italic;font-size:20px;color:#1A1C29">Bastidores da Sindicatura</p>
      </td></tr>
      <tr><td style="padding:40px;color:#1A1C29;font-size:15px;line-height:1.65">
        <h1 style="font-weight:400;font-size:28px;line-height:1.2;margin:0 0 18px">${primeiro ? `${primeiro}, seu` : 'Seu'} acesso está liberado.</h1>
        <p style="margin:0 0 18px">Seu plano é o <strong>${plus ? 'Premium Plus' : 'Premium Básico'}</strong> e vale até <strong>${dataBR(venceEm)}</strong>. Você abre todos os guias e cada guia novo que eu lançar nesse período${plus ? ', e participa dos encontros mensais on-line' : ''}.</p>
        <p style="margin:0 0 18px">${semSenha ? 'Falta só criar a sua senha. O link abaixo vale 7 dias.' : 'É só entrar com seu e-mail e sua senha.'}</p>
        <p style="text-align:center;margin:28px 0">
          <a href="${url}" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:16px 28px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">${semSenha ? 'Criar minha senha' : 'Entrar na Área de Membros'}</a>
        </p>
        <p style="margin:0;font-style:italic">Qualquer dúvida, é só responder este e-mail.<br><br>Juliana Moreira</p>
      </td></tr>
      <tr><td style="padding:18px 40px 28px;border-top:1px solid #E8E2D8;font-size:12px;line-height:1.6;color:#8a8881">
        Você recebeu este e-mail porque tem um plano em bastidoresdasindicatura.com.br. <a href="https://bastidoresdasindicatura.com.br/politica-de-privacidade/" style="color:#8a8881">Política de privacidade</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

const escapa = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'},
  });
}
