// Lib compartilhada · carrega config da Mentoria com defaults completos
// (cronograma das 14 aulas, link do Teams, horário) e devolve em duas
// modalidades: completa (pra inscritos) ou sanitizada (pra não-inscritos
// que vão ver só o calendário como teaser).
//
// Sanitizada: remove teamsLink e recordingLinks (segredo) mas mantém
// data + título + descrição das aulas (informação pública, é o próprio
// teaser da turma).

import { getStore } from '@netlify/blobs';

export function defaultAulas() {
  return [
    {numero: 1,  data: '2027-03-02', titulo: 'Aula 01', tipo: 'grupo',      descricao: '', recordingLink: ''},
    {numero: 2,  data: '2027-03-09', titulo: 'Aula 02', tipo: 'grupo',      descricao: '', recordingLink: ''},
    {numero: 3,  data: '', titulo: 'Mentoria Particular', tipo: 'particular', descricao: 'Sessão individual · só Executive', recordingLink: ''},
    {numero: 4,  data: '2027-03-16', titulo: 'Aula 03', tipo: 'grupo',      descricao: '', recordingLink: ''},
    {numero: 5,  data: '2027-03-23', titulo: 'Aula 04', tipo: 'grupo',      descricao: '', recordingLink: ''},
    {numero: 6,  data: '2027-03-30', titulo: 'Aula 05', tipo: 'grupo',      descricao: '', recordingLink: ''},
    {numero: 7,  data: '2027-04-06', titulo: 'Aula 06', tipo: 'grupo',      descricao: '', recordingLink: ''},
    {numero: 8,  data: '2027-04-13', titulo: 'Aula 07', tipo: 'grupo',      descricao: '', recordingLink: ''},
    {numero: 9,  data: '', titulo: 'Mentoria Particular', tipo: 'particular', descricao: 'Sessão individual · só Executive', recordingLink: ''},
    {numero: 10, data: '2027-04-20', titulo: 'Aula 08', tipo: 'grupo',      descricao: '', recordingLink: ''},
    {numero: 11, data: '2027-04-27', titulo: 'Aula 09', tipo: 'grupo',      descricao: '', recordingLink: ''},
    {numero: 12, data: '2027-05-04', titulo: 'Aula 10', tipo: 'grupo',      descricao: '', recordingLink: ''},
    {numero: 13, data: '2027-05-11', titulo: 'Aula 11', tipo: 'grupo',      descricao: '', recordingLink: ''},
    {numero: 14, data: '2027-05-18', titulo: 'Aula 12', tipo: 'grupo',      descricao: '', recordingLink: ''},
  ];
}

export function defaultConfig() {
  return {
    // Sala da Turma 01. Fica na Netlify porque o repositório é público.
    teamsLink: process.env.TEAMS_LINK_MENTORIA || '',
    horario: 'Terças · 07h30 às 09h00 (horário de Brasília)',
    horarioParticular: 'Horário individual a combinar',
    calendario: 'Março a Maio de 2027',
    notes: '',
    aulas: defaultAulas(),
    updatedAt: null,
  };
}

// Carrega config salva e preenche com defaults o que estiver vazio.
// `sanitize: true` remove segredos (teamsLink, recordingLinks) — usado
// pra entregar o cronograma como teaser pra quem nao eh inscrito.
export async function loadMentoriaConfig({sanitize = false} = {}) {
  const store = getStore({name: 'mentoria-config', consistency: 'strong'});
  const defaults = defaultConfig();
  let cfg = null;
  try { cfg = await store.get('config', {type: 'json'}); } catch {}
  if (!cfg) cfg = {...defaults};

  if (!Array.isArray(cfg.aulas) || cfg.aulas.length === 0) {
    cfg.aulas = defaults.aulas;
  } else {
    const hasTipo = cfg.aulas.every((a) => a.tipo);
    if (!hasTipo) cfg.aulas = defaults.aulas;
  }
  // A turma começa em 2/3/2027. Se a agenda salva for toda de antes disso,
  // troca só as datas e mantém título, descrição e materiais.
  const datas = cfg.aulas.map((a) => String(a.data || '')).filter(Boolean);
  if (cfg.aulas.length === defaults.aulas.length && datas.length > 0 && datas.every((d) => d < '2027-03-01')) {
    cfg.aulas = cfg.aulas.map((a, i) => ({...a, data: defaults.aulas[i].data}));
    cfg.calendario = defaults.calendario;
  }
  // Sala da turma de 2026, que não vale mais.
  if (String(cfg.teamsLink || '').includes('276780535847602')) cfg.teamsLink = '';
  if (!cfg.teamsLink || !cfg.teamsLink.trim()) cfg.teamsLink = defaults.teamsLink;
  if (!cfg.horario || !cfg.horario.trim()) cfg.horario = defaults.horario;
  if (!cfg.horarioParticular || !cfg.horarioParticular.trim()) cfg.horarioParticular = defaults.horarioParticular;
  if (!cfg.calendario || !cfg.calendario.trim()) cfg.calendario = defaults.calendario;

  if (!sanitize) return cfg;

  // Versao publica: sem link do Teams, sem gravacoes, sem materiais
  // exclusivos. Mantem datas, titulos, descricoes, horarios — info
  // publica que serve de teaser.
  return {
    horario: cfg.horario,
    horarioParticular: cfg.horarioParticular,
    calendario: cfg.calendario,
    notes: cfg.notes || '',
    teamsLink: null,
    aulas: (cfg.aulas || []).map((a) => ({
      numero: a.numero,
      data: a.data,
      titulo: a.titulo,
      tipo: a.tipo,
      descricao: a.descricao || '',
      recordingLink: null,
      materiais: [],
    })),
    updatedAt: cfg.updatedAt || null,
  };
}
