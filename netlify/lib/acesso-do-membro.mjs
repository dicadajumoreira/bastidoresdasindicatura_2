// Lib compartilhada · lê e grava o acesso de uma pessoa.
//
// A mesma pessoa pode ter vários cadastros quentes. O direito dela é a soma de
// todos, e quem a Área de Membros lê é o índice (`members-email-index`). Aqui
// os dois mudam juntos. As datas vêm sempre de premium-access.mjs.

import { getStore } from '@netlify/blobs';
import { buildLeads } from './leads-index.mjs';
import { juntarAcesso } from './premium-access.mjs';
import { juntarLivros } from './livros.mjs';

const abrir = (name) => getStore({name, consistency: 'strong'});

export const chaveDe = (email) => String(email || '').trim().toLowerCase();
export const lista = (v) => (Array.isArray(v) ? v : []);
export const maisNovoAntes = (campo) => (a, b) => String(b[campo] || '').localeCompare(String(a[campo] || ''));

// Mesma soma do índice de membros: vale a maior data de cada cadastro ativo.
export function acessoDe(vivos) {
  const alunos = vivos.filter((l) => l.mentoria);
  const comData = alunos.find((l) => l.mentoriaAt);
  return {...juntarAcesso(...vivos), mentoria: alunos.length > 0, mentoriaAt: comData ? comData.mentoriaAt : null};
}

export function modalidadeDe(vivos) {
  const alunos = vivos.filter((l) => l.mentoria);
  if (!alunos.length) return null;
  return alunos.some((l) => l.mentoriaModalidade === 'executive') ? 'executive' : 'experience';
}

// Cadastro que guarda os pagamentos, senão o mais recente entre os ativos.
export function principal(regs) {
  const ordem = [...regs].sort(maisNovoAntes('createdAt'));
  return ordem.find((l) => lista(l.stripePayments).length)
    || ordem.find((l) => !l.unsubscribed && l.ativo !== false)
    || ordem[0];
}

export async function cadastrosDe(email) {
  const store = abrir('leads');
  const {leads, truncated} = await buildLeads(store);
  if (truncated) throw new Error('a base ainda está carregando, tente de novo em um minuto');
  // Relê do banco: a lista acima pode trazer uma cópia de antes de uma compra.
  const achados = leads.filter((l) => chaveDe(l.email) === email);
  return (await Promise.all(achados.map((l) => store.get(l.id, {type: 'json'})))).filter(Boolean);
}

// Grava `campos` (o acesso) no cadastro `alvo` e zera nos outros da mesma
// pessoa, porque vale sempre a maior data entre todos. `mudar(cadastro)`
// devolve o que mais muda em cada um. Devolve os cadastros como ficaram.
export async function gravarAcesso(email, regs, alvo, campos, mudar = () => null) {
  const store = abrir('leads');
  const now = new Date().toISOString();
  const depois = [];
  for (const l of regs.some((r) => r.id === alvo.id) ? regs : [alvo, ...regs]) {
    const patch = {
      ...(l.id === alvo.id ? campos : !l.deletedAt && l.premium ? juntarAcesso() : null),
      ...mudar(l),
    };
    if (!Object.keys(patch).length) { depois.push(l); continue; }
    const novo = {...l, ...patch, updatedAt: now};
    await store.setJSON(novo.id, novo);
    depois.push(novo);
  }

  const idxStore = abrir('members-email-index');
  const idx = await idxStore.get('index', {type: 'json'});
  if (idx && idx.byEmail) {
    const vivos = depois.filter((l) => !l.deletedAt);
    const rep = depois.find((l) => l.id === alvo.id);
    const {mentoria, mentoriaAt} = acessoDe(vivos);
    idx.byEmail[email] = {
      ...(idx.byEmail[email] || {
        id: rep.id,
        nome: rep.nome || '',
        createdAt: rep.createdAt,
        ativo: vivos.some((l) => !l.unsubscribed && l.ativo !== false),
        unsubscribed: vivos.every((l) => l.unsubscribed),
        origens: [...new Set(vivos.map((l) => l.origem).filter(Boolean))],
      }),
      ...campos,
      mentoria,
      mentoriaAt,
      mentoriaModalidade: modalidadeDe(vivos),
      livros: juntarLivros(...vivos),
    };
    idx.count = Object.keys(idx.byEmail).length;
    idx.lastIncrementalAt = now;
    await idxStore.setJSON('index', idx);
  }
  return depois;
}
