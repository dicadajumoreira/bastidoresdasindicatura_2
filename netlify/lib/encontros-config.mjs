// Lib compartilhada · encontros mensais on-line do plano Plus.
//
// Um blob só (store `encontros-config`, chave `config`):
//   { teamsLink, encontros: [{data, tema, convidados, recordingLink, materiais}], updatedAt }
//
// Link do Teams em branco usa o da reunião já criada, que fica na variável
// TEAMS_LINK_ENCONTROS da Netlify.
//
// Os encontros são coletivos, pelo Microsoft Teams, toda primeira
// quinta-feira do mês às 8h de Brasília. Gravação e material de apoio
// entram em até 72 horas depois.

import { getStore } from '@netlify/blobs';

const TIPOS = new Set(['pdf', 'video', 'word', 'quiz', 'link']);

// Os 12 primeiros encontros. O primeiro é depois do Carnaval. Vale até a
// Juliana salvar pelo painel. O link do Teams nunca fica aqui, porque o
// repositório é público.
const AGENDA_INICIAL = [
  '2027-03-04', '2027-04-01', '2027-05-06', '2027-06-03', '2027-07-01',
  '2027-08-05', '2027-09-02', '2027-10-07', '2027-11-04', '2027-12-02',
  '2028-01-06', '2028-02-03',
];

const defaults = () => ({
  teamsLink: '',
  encontros: AGENDA_INICIAL.map((data) => ({data, tema: '', convidados: '', recordingLink: '', materiais: []})),
  updatedAt: null,
});

const openStore = () => getStore({name: 'encontros-config', consistency: 'strong'});

// Deixa o erro subir de propósito: se a leitura falhar e a gente devolver
// uma lista vazia, o painel salvaria essa lista vazia por cima da boa.
export async function loadEncontros() {
  const cfg = (await openStore().get('config', {type: 'json'})) || defaults();
  return {...cfg, teamsLink: cfg.teamsLink || link(process.env.TEAMS_LINK_ENCONTROS)};
}

export async function saveEncontros(input) {
  const cfg = {...sanitizeEncontros(input), updatedAt: new Date().toISOString()};
  await openStore().setJSON('config', cfg);
  return loadEncontros();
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
