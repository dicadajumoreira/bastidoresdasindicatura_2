// Lib compartilhada · encontros mensais on-line do plano Plus.
//
// Um blob só (store `encontros-config`, chave `config`):
//   { teamsLink, encontros: [{data, tema, convidados, recordingLink, materiais}], updatedAt }
//
// Os encontros são coletivos, pelo Microsoft Teams, toda primeira
// quinta-feira do mês às 8h de Brasília. Gravação e material de apoio
// entram em até 72 horas depois.

import { getStore } from '@netlify/blobs';

const TIPOS = new Set(['pdf', 'video', 'word', 'quiz', 'link']);
const EMPTY = {teamsLink: '', encontros: [], updatedAt: null};

const openStore = () => getStore({name: 'encontros-config', consistency: 'strong'});

// Deixa o erro subir de propósito: se a leitura falhar e a gente devolver
// uma lista vazia, o painel salvaria essa lista vazia por cima da boa.
export async function loadEncontros() {
  const cfg = await openStore().get('config', {type: 'json'});
  return {...EMPTY, ...(cfg || {})};
}

export async function saveEncontros(input) {
  const cfg = {...sanitizeEncontros(input), updatedAt: new Date().toISOString()};
  await openStore().setJSON('config', cfg);
  return cfg;
}

const text = (v, max) => String(v || '').trim().slice(0, max);

// Só aceita http(s): esses campos viram link clicável pro membro.
const link = (v) => {
  const s = text(v, 2000);
  return /^https?:\/\//i.test(s) ? s : '';
};

export function sanitizeEncontros(input) {
  const list = Array.isArray(input && input.encontros) ? input.encontros : [];
  return {
    teamsLink: link(input && input.teamsLink),
    encontros: list
      .filter((e) => e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.data || '')))
      .slice(0, 240)
      .map((e) => ({
        data: String(e.data),
        tema: text(e.tema, 200),
        convidados: text(e.convidados, 300),
        recordingLink: link(e.recordingLink),
        materiais: (Array.isArray(e.materiais) ? e.materiais : [])
          .map((m) => ({
            tipo: TIPOS.has(m && m.tipo) ? m.tipo : 'link',
            titulo: text(m && m.titulo, 200),
            url: link(m && m.url),
          }))
          .filter((m) => m.titulo && m.url),
      }))
      .sort((a, b) => a.data.localeCompare(b.data)),
  };
}
