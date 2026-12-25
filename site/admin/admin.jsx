// Painel admin · Bastidores da Sindicatura
// Login → lista de leads → detalhe → status + notas → export planilha .xlsx

const TOKEN_KEY = 'bs-admin-token';

const STATUS_LABELS = {
  novo: 'Novo',
  lido: 'Lido',
  respondido: 'Respondido',
  convidado: 'Convidado',
  recusado: 'Recusado',
};
const STATUS_ORDER = ['novo', 'lido', 'respondido', 'convidado', 'recusado'];

const ORIGEM_LABELS = {
  mentoria: 'Aplicação Mentoria',
  checklist: 'Checklist Assembleias',
  'ebook-ia': 'E-book IA',
  'sindico-profissional': 'E-book Síndico Profissional',
  'sobrevivencia-whatsapp': 'Manual WhatsApp',
  '50-frases': 'Guia 50 Frases',
  'nr1': 'Guia NR-1',
  'conflitos': 'Guia Conflitos',
  'saude-mental': 'Saúde Mental',
  'gestao-sob-ataque': 'Gestão sob Ataque',
  'terceirizados': 'Terceirizados',
  'carregadores': 'Carregadores elétricos',
  'lgpd': 'Guia LGPD',
  'reforma-tributaria': 'Guia Reforma Tributária',
  'reputacao-sindico': 'Guia Reputação do Síndico',
  'copa-condominio': 'Guia Copa do Mundo',
  'bombeiro': 'Arquétipo · Bombeiro',
  'politico': 'Arquétipo · Político',
  'solitario': 'Arquétipo · Solitário',
  'burocrata': 'Arquétipo · Burocrata',
  'estrategista': 'Arquétipo · Estrategista',
  'sargento': 'Arquétipo · Sargento',
  'sorteio-mba': 'Sorteio MBA IBMEC',
};
const ORIGEM_ORDER = ['mentoria', 'sorteio-mba', 'checklist', 'ebook-ia', 'sindico-profissional', 'sobrevivencia-whatsapp', '50-frases', 'nr1', 'reputacao-sindico', 'copa-condominio', 'conflitos', 'saude-mental', 'gestao-sob-ataque', 'terceirizados', 'carregadores', 'lgpd', 'reforma-tributaria', 'bombeiro', 'politico', 'solitario', 'burocrata', 'estrategista', 'sargento'];

/* ============================================================
   Helpers — gênero (inferido pelo primeiro nome)
   ============================================================ */
// Lista de exceções comuns que escapam à regra de terminação "a/o"
const NOMES_MASCULINOS = new Set([
  'andre','andré','tomas','tomás','lucas','jonas','elias','mateus','matheus',
  'vinicius','vinícius','marcus','silas','tobias','barnabas','barnabás','isaias','isaías',
  'jeremias','tales','thales','luca','noah','iuri','yuri','daniel','rafael','gabriel',
  'miguel','manoel','manuel','samuel','jose','josé','joaquim','joaquin','enzo',
  'kauã','kauan','enzo','heitor','arthur','artur','antonio','antônio','ezequiel',
  'lucca','ravi','davi','levi','liam','noah','benicio','benício','aaron','aarão',
]);
const NOMES_FEMININOS = new Set([
  'jaqueline','jacqueline','isis','íris','iris','beatris','beatriz','ines','inês','lais','laís',
  'tais','taís','jasmin','jazmin','carmem','carmen','helen','dolores','mercedes',
  'mirtes','iolanda','ester','esther','rute','ruth','raquel','isabel','mabel',
  'soraya','catherine','katherine','jennifer','heather','margareth','elizabeth',
  'meredith','judith','aparecida','astrid','ingrid','consuelo',
]);

const inferGender = (nome) => {
  if (!nome) return 'desconhecido';
  // Pega o primeiro nome, sem acentos e em minúsculas pra comparar com listas
  const first = String(nome).trim().split(/\s+/)[0].toLowerCase();
  if (!first) return 'desconhecido';
  if (NOMES_MASCULINOS.has(first)) return 'masculino';
  if (NOMES_FEMININOS.has(first)) return 'feminino';
  // Heurística por terminação (cobre ~85% dos nomes brasileiros)
  const last = first.slice(-1);
  if (last === 'a') return 'feminino';
  if (last === 'o') return 'masculino';
  if (last === 'e') return 'masculino'; // "Felipe", "Vicente", etc. (a maioria)
  // Outras terminações comuns
  if (/(son|ton|der|var|niel|rael|riel|riel|bel|nael|fael)$/.test(first)) return 'masculino';
  return 'desconhecido';
};

/* ============================================================
   Helpers
   ============================================================ */
// Formata data/hora SEMPRE no fuso de Brasília, independente do navegador.
const fmtDate = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    }).replace(',', ' ·');
  } catch { return ''; }
};

// Versão curta (sem ano) também em Brasília.
const fmtDateShort = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit', month: '2-digit',
      hour: '2-digit', minute: '2-digit',
    }).replace(',', ' ·');
  } catch { return ''; }
};

// Converte "YYYY-MM-DDTHH:mm" (do input datetime-local) em ISO UTC,
// assumindo SEMPRE que o input está em horário de Brasília (UTC-3).
// Brasília não usa horário de verão desde 2019, então o offset é fixo.
const brasiliaInputToUtcIso = (local) => {
  if (!local) return null;
  // local format: "2026-06-13T22:30" — colamos o offset -03:00 antes de Date
  return new Date(local + ':00-03:00').toISOString();
};

// Normalização para detecção de duplicidade
const normEmail = (e) => (e || '').trim().toLowerCase();
const normPhone = (p) => (p || '').replace(/\D/g, '');
const normHandle = (h) => (h || '').trim().toLowerCase().replace(/^@+/, '');

// Retorna todos os emails / whatsapps / handles distintos de um lead
// (campo principal + arrays *Extras). Já normalizados, sem vazios.
const getAllEmails = (l) => {
  const set = new Set();
  if (l.email) set.add(normEmail(l.email));
  for (const e of (l.emailsExtras || [])) if (e) set.add(normEmail(e));
  set.delete('');
  return [...set];
};
const getAllPhones = (l) => {
  const set = new Set();
  if (l.whatsapp) set.add(normPhone(l.whatsapp));
  for (const p of (l.whatsappsExtras || [])) if (p) set.add(normPhone(p));
  set.delete('');
  return [...set];
};
const getAllHandles = (l) => {
  const set = new Set();
  if (l.instagram) set.add(normHandle(l.instagram));
  for (const h of (l.instagramsExtras || [])) if (h) set.add(normHandle(h));
  set.delete('');
  return [...set];
};

const intersects = (a, b) => a.some((x) => b.includes(x));

// Retorna os outros leads que compartilham QUALQUER email, WhatsApp ou @ com este
const findDuplicates = (lead, allLeads) => {
  const emails = getAllEmails(lead);
  const phones = getAllPhones(lead);
  const handles = getAllHandles(lead);
  if (!emails.length && !phones.length && !handles.length) return [];
  return allLeads.filter((other) => {
    if (other.id === lead.id) return false;
    if (emails.length && intersects(emails, getAllEmails(other))) return true;
    if (phones.length && intersects(phones, getAllPhones(other))) return true;
    if (handles.length && intersects(handles, getAllHandles(other))) return true;
    return false;
  });
};

// Une todos os e-mails/WhatsApps/@ distintos de um conjunto de formulários (cadastro único)
const unionContacts = (forms, getter) => {
  const set = new Set();
  forms.forEach((f) => getter(f).forEach((v) => set.add(v)));
  set.delete('');
  return [...set];
};

// Monta um "cadastro único" a partir das aplicações de uma mesma pessoa.
const aggregateCluster = (forms) => {
  const sorted = [...forms].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const rep = sorted[0]; // aplicação mais recente = representante do cadastro
  const origens = [];
  ORIGEM_ORDER.forEach((o) => { if (sorted.some((f) => (f.origem || 'mentoria') === o)) origens.push(o); });
  sorted.forEach((f) => { const o = f.origem || 'mentoria'; if (!origens.includes(o)) origens.push(o); }); // defensivo
  return {
    id: rep.id,                 // id do representante (seleção / detalhe)
    rep,
    forms: sorted,              // todos os formulários, do mais recente ao mais antigo
    ids: sorted.map((f) => f.id),
    count: sorted.length,
    origens,
    status: rep.status || 'novo',
    latestAt: sorted[0].createdAt,
  };
};

// Agrupa leads que são a mesma pessoa — transitivamente — por e-mail OU WhatsApp OU @.
// Ex.: A divide e-mail com B, B divide WhatsApp com C → {A, B, C} viram um cadastro.
const buildClusters = (leads) => {
  const parent = new Map();
  leads.forEach((l) => parent.set(l.id, l.id));
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const linkByKey = (getter) => {
    const map = new Map();
    leads.forEach((l) => getter(l).forEach((k) => { if (!map.has(k)) map.set(k, []); map.get(k).push(l.id); }));
    map.forEach((ids) => { for (let i = 1; i < ids.length; i++) union(ids[0], ids[i]); });
  };
  linkByKey(getAllEmails);
  linkByKey(getAllPhones);
  linkByKey(getAllHandles);
  const groups = new Map();
  leads.forEach((l) => { const r = find(l.id); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(l); });
  return [...groups.values()].map(aggregateCluster);
};

const api = async (path, opts = {}) => {
  const token = sessionStorage.getItem(TOKEN_KEY) || '';
  // Chama a function diretamente (sem depender do redirect /api/*)
  const realPath = path.startsWith('/api/')
    ? '/.netlify/functions/' + path.slice('/api/'.length)
    : path;
  const res = await fetch(realPath, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? {Authorization: `Bearer ${token}`} : {}),
      ...(opts.headers || {}),
    },
  });
  const body = await res.json().catch(() => ({error: 'Resposta inválida'}));
  if (!res.ok) {
    const err = new Error(body.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return body;
};

// Separa cidade e estado para a planilha.
// Leads novos do checklist: já vem separado (cidade + estado).
// Leads antigos da mentoria: cidade vem como "São Paulo / SP" sem estado.
const splitLocation = (lead) => {
  if (lead.estado) return {cidade: lead.cidade || '', estado: lead.estado};
  const raw = lead.cidade || '';
  const m = raw.match(/^(.+?)\s*\/\s*([A-Za-z]{2})\s*$/);
  if (m) return {cidade: m[1].trim(), estado: m[2].toUpperCase()};
  return {cidade: raw, estado: ''};
};

// Linha de planilha a partir de uma aplicação isolada (usada na Lixeira)
const leadToRow = (l) => {
  const loc = splitLocation(l);
  return {
    nome: l.nome || '',
    whatsapp: l.whatsapp || '',
    email: l.email || '',
    instagram: l.instagram || '',
    cidade: loc.cidade,
    estado: loc.estado,
    atuacao: l.atuacao || '',
    modalidade: l.modalidade || '',
    pagina: ORIGEM_LABELS[l.origem || 'mentoria'] || l.origem || '',
    perfil: l.perfil_nome ? `${l.perfil_nome} (${l.perfil || ''})` : '',
    status: STATUS_LABELS[l.status || 'novo'] || l.status || '',
    data: fmtDate(l.createdAt),
    notas: l.notes || '',
  };
};

// Linha de planilha a partir de um cadastro único (todas as origens da pessoa juntas)
const clusterToRow = (c) => {
  const loc = splitLocation(c.rep);
  // Coleta perfil do quiz se a pessoa tiver passado por ele em qualquer cadastro
  const formComPerfil = c.forms.find((f) => f.perfil_nome);
  // Modalidades vindas de aplicações de mentoria (qualquer cadastro)
  const modalidades = [...new Set(c.forms.map((f) => f.modalidade).filter(Boolean))];
  return {
    nome: c.rep.nome || '',
    whatsapp: unionContacts(c.forms, getAllPhones).join(' · ') || (c.rep.whatsapp || ''),
    email: unionContacts(c.forms, getAllEmails).join(' · ') || (c.rep.email || ''),
    instagram: c.rep.instagram || c.forms.map((f) => f.instagram).find(Boolean) || '',
    cidade: loc.cidade,
    estado: loc.estado,
    atuacao: c.rep.atuacao || c.forms.map((f) => f.atuacao).find(Boolean) || '',
    modalidade: modalidades.join(' · '),
    pagina: c.origens.map((o) => ORIGEM_LABELS[o] || o).join(', '),
    perfil: formComPerfil ? `${formComPerfil.perfil_nome} (${formComPerfil.perfil || ''})` : '',
    status: STATUS_LABELS[c.status || 'novo'] || c.status || '',
    data: fmtDate(c.rep.createdAt),
    notas: c.rep.notes || '',
  };
};

// Linha de planilha pra UM lead frio. Mantem todos os campos uteis pra
// auditoria/migracao: e-mails, telefones, status detalhado, datas de
// disparo, bounces, conversao, data de nascimento.
const coldLeadToRow = (l) => {
  const emails = Array.isArray(l.emails) ? l.emails : (l.email ? [l.email] : []);
  const phones = Array.isArray(l.whatsapps) ? l.whatsapps : (l.whatsapp ? [l.whatsapp] : []);
  const origens = Array.isArray(l.sources) ? l.sources : (l.source ? [l.source] : []);
  let statusLabel = 'ativo';
  if (l.convertedToHotAt) statusLabel = 'virou quente';
  else if (l.unsubscribed || l.ativo === false) statusLabel = 'descadastrado';
  else if (l.emailStatus && String(l.emailStatus).toLowerCase().includes("can't send")) statusLabel = 'bounce';
  else if (l.frequencia === 'menor') statusLabel = 'freq. menor';
  return {
    nome: l.nome || '',
    emails: emails.join(' · '),
    whatsapps: phones.join(' · '),
    instagram: l.instagram || '',
    cidade: l.cidade || '',
    estado: l.estado || '',
    atuacao: l.atuacao || '',
    dataNascimento: l.data_nascimento || '',
    origens: origens.join(' · '),
    status: statusLabel,
    emailStatus: l.emailStatus || '',
    frequencia: l.frequencia || 'normal',
    bounceCount: typeof l.bounceCount === 'number' ? l.bounceCount : '',
    primeiroEnvio: l.firstBroadcastAt ? fmtDate(l.firstBroadcastAt) : '',
    ultimoEnvio: l.lastBroadcastAt ? fmtDate(l.lastBroadcastAt) : '',
    totalRecebidos: typeof l.broadcastsReceived === 'number' ? l.broadcastsReceived : '',
    descadastradoEm: l.unsubscribedAt ? fmtDate(l.unsubscribedAt) : '',
    convertidoEm: l.convertedToHotAt ? fmtDate(l.convertedToHotAt) : '',
    importadoEm: l.importedAt ? fmtDate(l.importedAt) : (l.createdAt ? fmtDate(l.createdAt) : ''),
    atualizadoEm: l.updatedAt ? fmtDate(l.updatedAt) : '',
  };
};

// Exporta planilha XLSX especifica de leads frios. Colunas diferentes da
// de leads quentes — guarda info de envio/bounce/conversao.
const downloadColdXlsx = async (rows) => {
  if (typeof ExcelJS === 'undefined') {
    alert('Biblioteca de planilha ainda carregando. Aguarde e tente de novo.');
    return;
  }
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Bastidores da Sindicatura';
  wb.created = new Date();
  const ws = wb.addWorksheet('Leads frios', {views: [{state: 'frozen', ySplit: 1}]});
  ws.columns = [
    {header: 'Nome', key: 'nome', width: 32},
    {header: 'E-mails', key: 'emails', width: 40},
    {header: 'WhatsApps', key: 'whatsapps', width: 28},
    {header: 'Instagram', key: 'instagram', width: 20},
    {header: 'Cidade', key: 'cidade', width: 22},
    {header: 'Estado', key: 'estado', width: 8},
    {header: 'Atuação', key: 'atuacao', width: 22},
    {header: 'Data de nascimento', key: 'dataNascimento', width: 16},
    {header: 'Origens (planilhas)', key: 'origens', width: 32},
    {header: 'Status', key: 'status', width: 14},
    {header: 'E-mail status', key: 'emailStatus', width: 24},
    {header: 'Frequência', key: 'frequencia', width: 12},
    {header: 'Bounces', key: 'bounceCount', width: 9},
    {header: 'Primeiro envio', key: 'primeiroEnvio', width: 22},
    {header: 'Último envio', key: 'ultimoEnvio', width: 22},
    {header: 'Total recebidos', key: 'totalRecebidos', width: 12},
    {header: 'Descadastrado em', key: 'descadastradoEm', width: 22},
    {header: 'Convertido em quente', key: 'convertidoEm', width: 22},
    {header: 'Importado em', key: 'importadoEm', width: 22},
    {header: 'Atualizado em', key: 'atualizadoEm', width: 22},
  ];
  rows.forEach((row) => ws.addRow(row));
  ws.getRow(1).font = {bold: true};
  ws.getRow(1).fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FFEDE5DC'}};

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const date = new Date().toISOString().slice(0, 10);
  a.download = `leads-frios-${date}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 100);
};

const downloadXlsx = async (rows) => {
  if (typeof ExcelJS === 'undefined') {
    alert('Biblioteca de planilha ainda carregando. Aguarde e tente de novo.');
    return;
  }
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Bastidores da Sindicatura';
  wb.created = new Date();

  const ws = wb.addWorksheet('Leads', {
    views: [{state: 'frozen', ySplit: 1}],
  });

  ws.columns = [
    {header: 'Nome', key: 'nome', width: 32},
    {header: 'WhatsApp', key: 'whatsapp', width: 22},
    {header: 'E-mail', key: 'email', width: 36},
    {header: 'Instagram', key: 'instagram', width: 22},
    {header: 'Cidade', key: 'cidade', width: 22},
    {header: 'Estado', key: 'estado', width: 8},
    {header: 'Atuação', key: 'atuacao', width: 22},
    {header: 'Modalidade', key: 'modalidade', width: 18},
    {header: 'Origem', key: 'pagina', width: 28},
    {header: 'Perfil (Quiz)', key: 'perfil', width: 22},
    {header: 'Status', key: 'status', width: 14},
    {header: 'Data do cadastro', key: 'data', width: 22},
    {header: 'Anotações', key: 'notas', width: 40},
  ];

  rows.forEach((row) => ws.addRow(row));

  // Header destacado
  const header = ws.getRow(1);
  header.height = 22;
  header.eachCell((cell) => {
    cell.font = {bold: true, color: {argb: 'FFF7F5F2'}, size: 11};
    cell.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF1A1C29'}};
    cell.alignment = {vertical: 'middle', horizontal: 'left', indent: 1};
    cell.border = {
      top: {style: 'thin', color: {argb: 'FF1A1C29'}},
      left: {style: 'thin', color: {argb: 'FF1A1C29'}},
      bottom: {style: 'thin', color: {argb: 'FF1A1C29'}},
      right: {style: 'thin', color: {argb: 'FF1A1C29'}},
    };
  });

  // Bordas + zebra striping nas linhas de dados
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    row.height = 20;
    row.eachCell({includeEmpty: true}, (cell) => {
      cell.font = {color: {argb: 'FF1A1C29'}, size: 11};
      cell.alignment = {vertical: 'middle', horizontal: 'left', indent: 1};
      cell.border = {
        top: {style: 'thin', color: {argb: 'FFE0DAD0'}},
        left: {style: 'thin', color: {argb: 'FFE0DAD0'}},
        bottom: {style: 'thin', color: {argb: 'FFE0DAD0'}},
        right: {style: 'thin', color: {argb: 'FFE0DAD0'}},
      };
      if (r % 2 === 0) {
        cell.fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FFFBF9F5'}};
      }
    });
  }

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bastidores-leads-${new Date().toISOString().slice(0, 10)}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/* ============================================================
   LOGIN
   ============================================================ */
const Login = ({onSuccess}) => {
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api('/api/auth', {
        method: 'POST',
        body: JSON.stringify({password}),
      });
      sessionStorage.setItem(TOKEN_KEY, res.token);
      onSuccess();
    } catch (err) {
      setError(err.message || 'Erro ao autenticar');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ad-login">
      <div className="ad-login-card">
        <div className="ad-brand">
          <span className="ad-brand-l1">Bastidores</span>
          <span className="ad-brand-l2">da Sindicatura</span>
        </div>
        <span className="ad-tag">Painel restrito</span>
        <h1 className="ad-login-title">Acesso<br/><em>privado.</em></h1>

        <form onSubmit={submit} className="ad-login-form">
          <label className="ad-field">
            <span className="ad-label">Senha</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoFocus
              placeholder="••••••••"
            />
          </label>
          {error && <p className="ad-error">{error}</p>}
          <button type="submit" disabled={loading || !password} className="ad-btn ad-btn-primary">
            {loading ? 'Verificando…' : 'Entrar'}
          </button>
        </form>

        <p className="ad-login-foot">Por Juliana Moreira · 2026</p>
      </div>
    </div>
  );
};

/* ============================================================
   LEAD DETAIL (drawer lateral)
   ============================================================ */
const LeadDetail = ({lead, onClose, onUpdated, onDeleted, onHardDeleted, clusterForms = [], onSelectLead, allLeads = []}) => {
  const mergedFromList = Array.isArray(lead.mergedFrom) ? lead.mergedFrom : [];
  const mergedIntoLead = lead.mergedInto ? allLeads.find((l) => l.id === lead.mergedInto) : null;

  // Todos os formulários deste cadastro (mais recente primeiro) e os "outros"
  const forms = clusterForms.length ? clusterForms : [lead];
  const otherForms = forms.filter((f) => f.id !== lead.id);

  // Junta os contatos distintos de TODAS as aplicações da pessoa (formatação original, sem repetir)
  const collectContacts = (primaryKey, extrasKey, norm) => {
    const seen = new Set();
    const out = [];
    forms.forEach((f) => {
      [f[primaryKey], ...((f[extrasKey]) || [])].forEach((v) => {
        if (!v || !String(v).trim()) return;
        const k = norm(v);
        if (seen.has(k)) return;
        seen.add(k);
        out.push(String(v).trim());
      });
    });
    return out;
  };
  const allWhats = collectContacts('whatsapp', 'whatsappsExtras', normPhone);
  const allEmails = collectContacts('email', 'emailsExtras', normEmail);
  const allHandles = collectContacts('instagram', 'instagramsExtras', normHandle);
  const [status, setStatus] = React.useState(lead.status || 'novo');
  const [notes, setNotes] = React.useState(lead.notes || '');
  const [saving, setSaving] = React.useState(false);
  const [savedAt, setSavedAt] = React.useState(null);
  const [editOpen, setEditOpen] = React.useState(false);

  React.useEffect(() => {
    setStatus(lead.status || 'novo');
    setNotes(lead.notes || '');
    setSavedAt(null);
  }, [lead.id]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await api('/api/update-status', {
        method: 'POST',
        body: JSON.stringify({id: lead.id, status, notes}),
      });
      onUpdated(res.lead);
      setSavedAt(new Date());
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const softDelete = async () => {
    if (!window.confirm(`Excluir a aplicação de ${lead.nome}? Vai pra Lixeira — você pode restaurar depois.`)) return;
    try {
      const res = await api('/api/update-status', {
        method: 'POST',
        body: JSON.stringify({id: lead.id, deleted: true}),
      });
      onDeleted(res.lead);
    } catch (err) {
      alert(err.message);
    }
  };

  const restore = async () => {
    try {
      const res = await api('/api/update-status', {
        method: 'POST',
        body: JSON.stringify({id: lead.id, deleted: false}),
      });
      onUpdated(res.lead);
    } catch (err) {
      alert(err.message);
    }
  };

  const hardDelete = async () => {
    if (!window.confirm(`Apagar DEFINITIVAMENTE a aplicação de ${lead.nome}? Esta ação NÃO pode ser desfeita.`)) return;
    try {
      await api('/api/delete-permanent', {
        method: 'POST',
        body: JSON.stringify({id: lead.id}),
      });
      onHardDeleted(lead.id);
    } catch (err) {
      alert(err.message);
    }
  };

  const waUrl = lead.whatsapp ? `https://wa.me/${String(lead.whatsapp).replace(/\D/g, '')}` : '';
  const mailUrl = lead.email ? `mailto:${lead.email}` : '';

  return (
    <div className="ad-detail">
      <header className="ad-detail-head">
        <div>
          <span className="ad-tag-sm">Aplicação · {fmtDate(lead.createdAt)}</span>
          <h2 className="ad-detail-name">
            {lead.nome}
            {(lead.unsubscribed || lead.ativo === false) && (
              <span title={lead.unsubscribed
                ? (lead.unsubscribedAt ? 'Pediu descadastro via /sair em ' + fmtDate(lead.unsubscribedAt) : 'Pediu descadastro via /sair')
                : 'Inativado manualmente no admin'} style={{
                marginLeft: 12, fontSize: 12, padding: '4px 10px',
                background: 'rgba(217,119,87,0.18)', color: '#d97757',
                borderRadius: 2, letterSpacing: '0.12em', textTransform: 'uppercase',
                fontWeight: 700, verticalAlign: 'middle',
              }}>Descadastrado</span>
            )}
            {!lead.unsubscribed && lead.ativo !== false && lead.frequencia === 'menor' && (
              <span title="Recebe 1 a cada 4 disparos" style={{
                marginLeft: 12, fontSize: 12, padding: '4px 10px',
                background: 'rgba(184,149,121,0.18)', color: '#B89579',
                borderRadius: 2, letterSpacing: '0.12em', textTransform: 'uppercase',
                fontWeight: 700, verticalAlign: 'middle',
              }}>Freq. reduzida</span>
            )}
            {lead.mentoria && (
              <span style={{
                marginLeft: 12, fontSize: 12, padding: '4px 10px',
                background: lead.mentoriaModalidade === 'executive' ? 'rgba(184,149,121,0.22)' : 'rgba(129,148,112,0.18)',
                color: lead.mentoriaModalidade === 'executive' ? '#B89579' : '#819470',
                borderRadius: 2, letterSpacing: '0.12em', textTransform: 'uppercase',
                fontWeight: 700, verticalAlign: 'middle',
              }}>{lead.mentoriaModalidade === 'executive' ? 'Executive' : 'Experience'}</span>
            )}
          </h2>
          <p className="ad-detail-sub">
            <span className="ad-detail-origem">{ORIGEM_LABELS[lead.origem || 'mentoria']}</span>
            {lead.cidade ? <> · {lead.cidade}</> : null}
            {lead.modalidade ? <> · <em>{lead.modalidade}</em></> : null}
          </p>
        </div>
        <button className="ad-detail-close" onClick={onClose} aria-label="Fechar">×</button>
      </header>

      <div className="ad-detail-actions">
        {waUrl && <a className="ad-btn ad-btn-ghost" href={waUrl} target="_blank" rel="noreferrer">WhatsApp</a>}
        {mailUrl && <a className="ad-btn ad-btn-ghost" href={mailUrl}>E-mail</a>}
        {lead.instagram && (
          <a className="ad-btn ad-btn-ghost"
             href={`https://instagram.com/${String(lead.instagram).replace(/^@/, '')}`}
             target="_blank" rel="noreferrer">Instagram</a>
        )}
        <button className="ad-btn ad-btn-ghost" onClick={() => setEditOpen(true)}>Editar</button>
      </div>

      {editOpen && (
        <EditLeadModal
          lead={lead}
          onCancel={() => setEditOpen(false)}
          onSaved={(updated) => { onUpdated(updated); setEditOpen(false); }}
        />
      )}

      {/* Painel Mentoria · ativacao manual quando o curso for pago.
          Painel grande, sem confirm() nativo (que falha em alguns
          navegadores mobile). Plano selecionavel ANTES e DEPOIS da
          ativacao. Botao com loading + sucesso visivel. */}
      <MentoriaActivator lead={lead} onUpdated={onUpdated} />

      {/* Formulários baixados por esta pessoa (cadastro único) */}
      {forms.length > 1 && (
        <div className="ad-dup-card">
          <div className="ad-dup-head">
            <span className="ad-dup-badge ad-dup-badge-lg">{forms.length}</span>
            <div>
              <span className="ad-label">Formulários baixados por esta pessoa</span>
              <p className="ad-dup-hint">Mesmo e-mail, WhatsApp ou @. Clique em um para abrir os detalhes dele.</p>
            </div>
          </div>
          <ul className="ad-dup-list">
            {forms.map((d) => {
              const isCurrent = d.id === lead.id;
              return (
                <li key={d.id}
                    className={'ad-dup-item' + (isCurrent ? ' is-current' : '')}
                    onClick={() => { if (!isCurrent && onSelectLead) onSelectLead(d); }}>
                  <span className={'ad-status-dot ad-status-' + (d.status || 'novo')} aria-hidden="true"></span>
                  <div className="ad-dup-item-main">
                    <div className="ad-dup-item-meta">
                      <span className={'ad-chip ad-chip-origem ad-chip-origem-' + (d.origem || 'mentoria')}>{ORIGEM_LABELS[d.origem || 'mentoria']}</span>
                      <span className="ad-dot">·</span>
                      <span>{STATUS_LABELS[d.status || 'novo']}</span>
                      {d.modalidade && <><span className="ad-dot">·</span><em>{d.modalidade}</em></>}
                      {isCurrent && <span className="ad-dup-current-tag">aberto</span>}
                    </div>
                  </div>
                  <div className="ad-dup-item-date">{fmtDate(d.createdAt)}</div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Status + notas */}
      <div className="ad-status-card">
        <span className="ad-label">Status</span>
        <div className="ad-status-options">
          {STATUS_ORDER.map((s) => (
            <button
              key={s}
              type="button"
              className={'ad-status-chip ' + (status === s ? 'is-on' : '')}
              onClick={() => setStatus(s)}>
              {STATUS_LABELS[s]}
            </button>
          ))}
        </div>

        <label className="ad-field ad-field-notes">
          <span className="ad-label">Notas privadas</span>
          <textarea rows="4" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observações pessoais sobre essa aplicação." />
        </label>

        <div className="ad-status-foot">
          <button className="ad-btn ad-btn-primary ad-btn-sm" onClick={save} disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar alterações'}
          </button>
          {savedAt && <span className="ad-saved">Salvo às {fmtDate(savedAt.toISOString()).split(' · ')[1]}</span>}
        </div>
      </div>

      {/* Respostas */}
      <div className="ad-fields">
        <Section title="Dados de contato">
          <Field k="Nome" v={lead.nome} />
          {lead.cidade && (
            <Field
              k="Cidade / Estado"
              v={`${lead.cidade}${lead.estado ? ' / ' + lead.estado : ''}`}
            />
          )}
          <MultiField k="WhatsApp" primary={allWhats[0]} extras={allWhats.slice(1)} />
          <MultiField k="E-mail" primary={allEmails[0]} extras={allEmails.slice(1)} />
          <MultiField k="Instagram" primary={allHandles[0]} extras={allHandles.slice(1)} />
        </Section>

        <Section title="Atuação">
          <Field k="Atua como" v={lead.atuacao} />
          {lead.tempoMercado && <Field k="Tempo no mercado" v={lead.tempoMercado} />}
          {lead.qtdCondominios && <Field k="Condomínios sob gestão" v={lead.qtdCondominios} />}
        </Section>

        {/* Seções exclusivas da aplicação da mentoria */}
        {lead.origem !== 'checklist' && (lead.maiorDesafio || lead.desgaste || lead.areas) && (
          <Section title="Momento profissional">
            <Field k="Maior desafio da rotina" v={lead.maiorDesafio} long />
            <Field k="O que tem desgastado emocionalmente" v={lead.desgaste} long />
            <Field k="Áreas para evoluir" v={Array.isArray(lead.areas) ? lead.areas.join(' · ') : lead.areas} />
          </Section>
        )}

        {lead.origem !== 'checklist' && (lead.desenvolvimento || lead.objetivo || lead.onde2anos) && (
          <Section title="Sobre o futuro">
            <Field k="O que espera desenvolver" v={lead.desenvolvimento} long />
            <Field k="Maior objetivo profissional" v={lead.objetivo} long />
            <Field k="Onde quer estar em dois anos" v={lead.onde2anos} long />
          </Section>
        )}

        {lead.origem !== 'checklist' && lead.bastidor && (
          <Section title="A pergunta mais importante" highlight>
            <Field k="O que ninguém vê sobre a sua rotina" v={lead.bastidor} long />
          </Section>
        )}

        {lead.modalidade && (
          <Section title="Modalidade desejada (preferência no formulário)">
            <Field k="Modalidade" v={lead.modalidade} />
            {!lead.mentoria && (
              <p style={{margin: '8px 0 0', fontSize: 11, color: 'rgba(247,245,242,0.5)', lineHeight: 1.5, fontStyle: 'italic'}}>
                Essa é a modalidade que a pessoa escolheu ao preencher a aplicação — ainda <strong>não está inscrita</strong>. Pra confirmar a inscrição, use os botões "Mentoria Experience" ou "Mentoria Executive" abaixo.
              </p>
            )}
          </Section>
        )}
      </div>

      {/* Info de mescla */}
      {mergedFromList.length > 0 && (
        <div className="ad-dup-card">
          <div className="ad-dup-head">
            <span className="ad-dup-badge ad-dup-badge-lg">+{mergedFromList.length}</span>
            <div>
              <span className="ad-label">Leads mesclados aqui</span>
              <p className="ad-dup-hint">
                Estas aplicações foram identificadas como a mesma pessoa e mescladas neste lead.
              </p>
            </div>
          </div>
          <ul className="ad-dup-list">
            {mergedFromList.map((m) => (
              <li key={m.id} className="ad-dup-item is-static">
                <span className="ad-status-dot ad-status-recusado" aria-hidden="true"></span>
                <div className="ad-dup-item-main">
                  <div className="ad-dup-item-meta">
                    <span className="ad-dup-item-origem">{ORIGEM_LABELS[m.origem || 'mentoria']}</span>
                    <span className="ad-dot">·</span>
                    <span>Mesclado em {fmtDate(m.mergedAt)}</span>
                  </div>
                </div>
                <div className="ad-dup-item-date">de {fmtDate(m.createdAt)}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {mergedIntoLead && (
        <div className="ad-dup-card">
          <div className="ad-dup-head">
            <span className="ad-dup-badge ad-dup-badge-lg">→</span>
            <div>
              <span className="ad-label">Mesclado em outro lead</span>
              <p className="ad-dup-hint">Esta aplicação foi mesclada como duplicata. Clique para abrir o lead principal.</p>
            </div>
          </div>
          <ul className="ad-dup-list">
            <li className="ad-dup-item" onClick={() => onSelectLead && onSelectLead(mergedIntoLead)}>
              <span className={'ad-status-dot ad-status-' + (mergedIntoLead.status || 'novo')} aria-hidden="true"></span>
              <div className="ad-dup-item-main">
                <div className="ad-dup-item-meta">
                  <span className="ad-dup-item-origem">{mergedIntoLead.nome}</span>
                  <span className="ad-dot">·</span>
                  <span>{ORIGEM_LABELS[mergedIntoLead.origem || 'mentoria']}</span>
                </div>
              </div>
              <div className="ad-dup-item-date">{fmtDate(mergedIntoLead.createdAt)}</div>
            </li>
          </ul>
        </div>
      )}

      {/* Zona de exclusão */}
      <div className="ad-danger-zone">
        {lead.deleted ? (
          <>
            <p className="ad-danger-info">
              Esta aplicação está na <em>Lixeira</em> desde {fmtDate(lead.deletedAt)}.
            </p>
            <div className="ad-danger-actions">
              <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={restore}>Restaurar</button>
              <button className="ad-btn ad-btn-danger ad-btn-sm" onClick={hardDelete}>Apagar definitivamente</button>
            </div>
          </>
        ) : (
          <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
            <button
              className="ad-btn ad-btn-ghost ad-btn-sm"
              onClick={async () => {
                const isAtivo = !(lead.ativo === false || lead.unsubscribed);
                const label = isAtivo ? 'Inativar este cadastro? Vai parar de receber e-mails.' : 'Reativar este cadastro? Vai voltar a receber e-mails.';
                if (!window.confirm(label)) return;
                try {
                  const res = await api('/api/update-status', {
                    method: 'POST',
                    body: JSON.stringify({id: lead.id, ativo: !isAtivo}),
                  });
                  onUpdated(res.lead);
                } catch (err) { alert(err.message); }
              }}
              style={{color: (lead.ativo === false || lead.unsubscribed) ? '#819470' : '#d97757'}}
            >
              {(lead.ativo === false || lead.unsubscribed) ? '↻ Reativar cadastro' : '⊘ Inativar cadastro'}
            </button>
            {/* Mentoria foi movida pra um painel proprio no topo do cadastro */}
            <button className="ad-btn ad-btn-danger-ghost ad-btn-sm" onClick={softDelete}>
              Excluir aplicação
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// Painel grande de ativacao da Mentoria. Aparece logo abaixo das
// acoes de contato no detalhe da aplicacao. Usa confirmacao INLINE
// (sem window.confirm) pra evitar bugs de WebView no mobile.
const MentoriaActivator = ({lead, onUpdated}) => {
  const [busy, setBusy] = React.useState(false);
  const [doneFlash, setDoneFlash] = React.useState('');
  const [confirming, setConfirming] = React.useState(null); // 'ativar' | 'tirar' | null
  // Plano escolhido antes de ativar. Default = preferencia do formulario, ou experience.
  const initialPlano = String(lead.modalidade || '').toLowerCase().includes('executive') ? 'executive' : 'experience';
  const [planoEscolhido, setPlanoEscolhido] = React.useState(lead.mentoriaModalidade || initialPlano);

  React.useEffect(() => {
    setPlanoEscolhido(lead.mentoriaModalidade || initialPlano);
    setConfirming(null);
    setDoneFlash('');
  }, [lead.id]);

  const flashSuccess = (msg) => {
    setDoneFlash(msg);
    setTimeout(() => setDoneFlash(''), 3500);
  };

  const apiCall = async (body, successMsg) => {
    setBusy(true);
    try {
      const res = await api('/api/update-status', {method: 'POST', body: JSON.stringify(body)});
      onUpdated(res.lead);
      flashSuccess(successMsg);
      setConfirming(null);
    } catch (err) {
      alert('Falha: ' + err.message);
    } finally {
      setBusy(false);
    }
  };

  const ativar = () => apiCall(
    {id: lead.id, mentoria: true, mentoriaModalidade: planoEscolhido},
    'Aluno ativado. A Sala da Mentoria desbloqueou na área de membros.',
  );
  const tirar = () => apiCall(
    {id: lead.id, mentoria: false},
    'Aluno removido da Mentoria.',
  );
  const mudarPlano = (novo) => {
    if (lead.mentoriaModalidade === novo) return;
    apiCall(
      {id: lead.id, mentoriaModalidade: novo},
      `Plano alterado pra ${novo === 'executive' ? 'Executive' : 'Experience'}.`,
    );
  };

  const isAtivo = !!lead.mentoria;
  const modalidade = lead.mentoriaModalidade || planoEscolhido;
  const corPlano = (m) => m === 'executive' ? '#B89579' : '#819470';
  const bgPlano = (m) => m === 'executive' ? 'rgba(184,149,121,0.18)' : 'rgba(129,148,112,0.18)';

  return (
    <div style={{
      border: isAtivo ? '2px solid ' + corPlano(modalidade) : '2px solid rgba(218,189,169,0.4)',
      background: isAtivo ? bgPlano(modalidade) : 'rgba(218,189,169,0.05)',
      padding: 18,
      margin: '12px 0 18px',
      borderRadius: 4,
    }}>
      <div style={{display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap'}}>
        <span style={{
          fontSize: 11, letterSpacing: '0.22em', textTransform: 'uppercase',
          color: isAtivo ? corPlano(modalidade) : 'var(--sand)', fontWeight: 700,
        }}>
          {isAtivo ? '✓ Aluno ativo · Mentoria' : '○ Mentoria · acesso à Sala'}
        </span>
        {isAtivo && (
          <span style={{
            fontSize: 10, padding: '4px 10px', fontWeight: 700, letterSpacing: '0.14em',
            textTransform: 'uppercase', background: bgPlano(modalidade), color: corPlano(modalidade),
            borderRadius: 2,
          }}>{modalidade === 'executive' ? 'Executive' : 'Experience'}</span>
        )}
      </div>

      {isAtivo ? (
        <>
          <p style={{margin: '0 0 12px', fontSize: 14, color: '#a8d4a8', lineHeight: 1.4}}>
            <strong>Aluno(a) com acesso liberado.</strong> A Sala da Mentoria está desbloqueada pra <strong>{lead.email}</strong> na área de membros.
            {lead.mentoriaAt && <> Inscrição registrada em {fmtDate(lead.mentoriaAt)}.</>}
          </p>

          <div style={{marginBottom: 12}}>
            <span style={{
              display: 'block', fontSize: 10, letterSpacing: '0.22em', textTransform: 'uppercase',
              color: 'rgba(247,245,242,0.55)', fontWeight: 700, marginBottom: 8,
            }}>Plano contratado</span>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8}}>
              <button
                type="button"
                onClick={() => mudarPlano('experience')}
                disabled={busy}
                style={{
                  padding: '14px 16px', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em',
                  background: modalidade === 'experience' ? 'rgba(129,148,112,0.30)' : 'transparent',
                  color: modalidade === 'experience' ? '#819470' : 'rgba(247,245,242,0.65)',
                  border: '1px solid ' + (modalidade === 'experience' ? '#819470' : 'rgba(247,245,242,0.18)'),
                  borderRadius: 2, cursor: busy ? 'wait' : 'pointer', textAlign: 'left',
                }}>
                {modalidade === 'experience' ? '● ' : '○ '}Experience
                <span style={{display: 'block', fontSize: 11, fontWeight: 400, marginTop: 2, opacity: 0.8}}>
                  12 aulas em grupo
                </span>
              </button>
              <button
                type="button"
                onClick={() => mudarPlano('executive')}
                disabled={busy}
                style={{
                  padding: '14px 16px', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em',
                  background: modalidade === 'executive' ? 'rgba(184,149,121,0.30)' : 'transparent',
                  color: modalidade === 'executive' ? '#B89579' : 'rgba(247,245,242,0.65)',
                  border: '1px solid ' + (modalidade === 'executive' ? '#B89579' : 'rgba(247,245,242,0.18)'),
                  borderRadius: 2, cursor: busy ? 'wait' : 'pointer', textAlign: 'left',
                }}>
                {modalidade === 'executive' ? '● ' : '○ '}Executive
                <span style={{display: 'block', fontSize: 11, fontWeight: 400, marginTop: 2, opacity: 0.8}}>
                  12 grupo + 2 particulares
                </span>
              </button>
            </div>
          </div>

          {confirming === 'tirar' ? (
            <div style={{padding: 14, background: 'rgba(217,119,87,0.10)', border: '1px solid #d97757', borderRadius: 2}}>
              <p style={{margin: '0 0 12px', fontSize: 13, color: '#d97757', fontWeight: 600}}>
                Tirar {lead.nome} da Mentoria? A Sala vai bloquear pra ele(a).
              </p>
              <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
                <button type="button" onClick={tirar} disabled={busy} style={{
                  padding: '12px 20px', fontSize: 12, fontWeight: 700, letterSpacing: '0.14em',
                  background: '#d97757', color: '#0F1116', border: 'none', borderRadius: 2,
                  cursor: busy ? 'wait' : 'pointer', textTransform: 'uppercase', flex: 1, minWidth: 140,
                }}>
                  {busy ? 'Tirando…' : 'Sim, tirar da Mentoria'}
                </button>
                <button type="button" onClick={() => setConfirming(null)} disabled={busy} style={{
                  padding: '12px 20px', fontSize: 12, fontWeight: 600, letterSpacing: '0.14em',
                  background: 'transparent', color: 'rgba(247,245,242,0.7)',
                  border: '1px solid rgba(247,245,242,0.25)', borderRadius: 2,
                  cursor: busy ? 'wait' : 'pointer', textTransform: 'uppercase',
                }}>Cancelar</button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming('tirar')} disabled={busy} style={{
              padding: '12px 20px', fontSize: 12, fontWeight: 600, letterSpacing: '0.14em',
              background: 'transparent', color: '#d97757', border: '1px solid #d97757',
              borderRadius: 2, cursor: busy ? 'wait' : 'pointer', textTransform: 'uppercase',
            }}>
              ⊘ Tirar da Mentoria
            </button>
          )}
        </>
      ) : (
        <>
          <p style={{margin: '0 0 14px', fontSize: 14, color: 'rgba(247,245,242,0.85)', lineHeight: 1.45}}>
            Quando confirmar o pagamento, clica em <strong>Ativar</strong> abaixo. A Sala da Mentoria desbloqueia <strong>na hora</strong> pra <strong>{lead.email}</strong> na área de membros.
          </p>

          <div style={{marginBottom: 14}}>
            <span style={{
              display: 'block', fontSize: 10, letterSpacing: '0.22em', textTransform: 'uppercase',
              color: 'rgba(247,245,242,0.55)', fontWeight: 700, marginBottom: 8,
            }}>Escolha o plano contratado</span>
            <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8}}>
              <button
                type="button"
                onClick={() => setPlanoEscolhido('experience')}
                disabled={busy}
                style={{
                  padding: '14px 16px', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em',
                  background: planoEscolhido === 'experience' ? 'rgba(129,148,112,0.30)' : 'transparent',
                  color: planoEscolhido === 'experience' ? '#819470' : 'rgba(247,245,242,0.65)',
                  border: '2px solid ' + (planoEscolhido === 'experience' ? '#819470' : 'rgba(247,245,242,0.18)'),
                  borderRadius: 2, cursor: busy ? 'wait' : 'pointer', textAlign: 'left',
                }}>
                {planoEscolhido === 'experience' ? '● ' : '○ '}Experience
                <span style={{display: 'block', fontSize: 11, fontWeight: 400, marginTop: 2, opacity: 0.85}}>
                  12 aulas em grupo
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPlanoEscolhido('executive')}
                disabled={busy}
                style={{
                  padding: '14px 16px', fontSize: 13, fontWeight: 700, letterSpacing: '0.06em',
                  background: planoEscolhido === 'executive' ? 'rgba(184,149,121,0.30)' : 'transparent',
                  color: planoEscolhido === 'executive' ? '#B89579' : 'rgba(247,245,242,0.65)',
                  border: '2px solid ' + (planoEscolhido === 'executive' ? '#B89579' : 'rgba(247,245,242,0.18)'),
                  borderRadius: 2, cursor: busy ? 'wait' : 'pointer', textAlign: 'left',
                }}>
                {planoEscolhido === 'executive' ? '● ' : '○ '}Executive
                <span style={{display: 'block', fontSize: 11, fontWeight: 400, marginTop: 2, opacity: 0.85}}>
                  12 grupo + 2 particulares
                </span>
              </button>
            </div>
            {lead.modalidade && (
              <p style={{fontSize: 11, color: 'rgba(247,245,242,0.45)', fontStyle: 'italic', margin: '8px 0 0'}}>
                Preferência marcada no formulário: <strong style={{color: 'var(--sand)'}}>{lead.modalidade}</strong>
              </p>
            )}
          </div>

          {confirming === 'ativar' ? (
            <div style={{padding: 14, background: 'rgba(129,148,112,0.12)', border: '1px solid #819470', borderRadius: 2}}>
              <p style={{margin: '0 0 12px', fontSize: 14, color: '#a8d4a8', fontWeight: 600}}>
                Ativar <strong>{lead.nome}</strong> no plano <strong>{planoEscolhido === 'executive' ? 'Executive' : 'Experience'}</strong>?
              </p>
              <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
                <button type="button" onClick={ativar} disabled={busy} style={{
                  padding: '14px 22px', fontSize: 13, fontWeight: 800, letterSpacing: '0.14em',
                  background: '#819470', color: '#0F1116', border: 'none', borderRadius: 2,
                  cursor: busy ? 'wait' : 'pointer', textTransform: 'uppercase', flex: 1, minWidth: 180,
                }}>
                  {busy ? 'Ativando…' : '✓ Sim, ativar agora'}
                </button>
                <button type="button" onClick={() => setConfirming(null)} disabled={busy} style={{
                  padding: '14px 22px', fontSize: 13, fontWeight: 600, letterSpacing: '0.14em',
                  background: 'transparent', color: 'rgba(247,245,242,0.7)',
                  border: '1px solid rgba(247,245,242,0.25)', borderRadius: 2,
                  cursor: busy ? 'wait' : 'pointer', textTransform: 'uppercase',
                }}>Cancelar</button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming('ativar')}
              disabled={busy}
              style={{
                width: '100%', padding: '18px 22px', fontSize: 14, fontWeight: 800, letterSpacing: '0.16em',
                background: '#819470', color: '#0F1116', border: 'none', borderRadius: 2,
                cursor: busy ? 'wait' : 'pointer', textTransform: 'uppercase',
              }}>
              ✓ Ativar como aluno da Mentoria
            </button>
          )}
        </>
      )}

      {doneFlash && (
        <div style={{
          marginTop: 12, padding: 12,
          background: 'rgba(129,148,112,0.15)', border: '1px solid #a8d4a8',
          color: '#a8d4a8', fontSize: 13, fontWeight: 600, borderRadius: 2,
        }}>
          ✓ {doneFlash}
        </div>
      )}
    </div>
  );
};

const Section = ({title, children, highlight}) => (
  <section className={'ad-section ' + (highlight ? 'is-highlight' : '')}>
    <h3 className="ad-section-title">{title}</h3>
    <dl className="ad-section-list">{children}</dl>
  </section>
);

const Field = ({k, v, long}) => (
  <div className={'ad-field-row ' + (long ? 'is-long' : '')}>
    <dt>{k}</dt>
    <dd>{v && String(v).trim() ? v : <span className="ad-empty">—</span>}</dd>
  </div>
);

// Campo de contato que mostra principal + extras como lista vertical
const MultiField = ({k, primary, extras = []}) => {
  const all = [primary, ...(extras || [])].filter((v) => v && String(v).trim());
  if (all.length === 0) return (
    <div className="ad-field-row">
      <dt>{k}</dt>
      <dd><span className="ad-empty">—</span></dd>
    </div>
  );
  return (
    <div className="ad-field-row ad-field-multi">
      <dt>
        {k}
        {all.length > 1 && <span className="ad-multi-count">+{all.length - 1}</span>}
      </dt>
      <dd>
        {all.map((v, i) => (
          <div key={i} className={'ad-multi-item' + (i === 0 ? ' is-primary' : '')}>
            {v}
          </div>
        ))}
      </dd>
    </div>
  );
};

/* ============================================================
   DASHBOARD
   ============================================================ */
const LeadsPanel = ({onLogout, onBackToOverview}) => {
  const [leads, setLeads] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [progress, setProgress] = React.useState(null);
  const [statusFilter, setStatusFilter] = React.useState('todos');
  const [modFilter, setModFilter] = React.useState('todos');
  const [origemFilter, setOrigemFilter] = React.useState('todos');
  const [dupFilter, setDupFilter] = React.useState(false);
  // 'recebimento' filtra pelo estado de envio de e-mail do cluster:
  // 'todos' | 'descadastrado' (pediu /sair) | 'freq-menor' (pediu reduzir) |
  // 'inativo' (admin desativou)
  const [recebimentoFilter, setRecebimentoFilter] = React.useState('todos');
  const [showLixeira, setShowLixeira] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState(() => new Set());
  const [bulkBusy, setBulkBusy] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [selected, setSelected] = React.useState(null);

  const clearSelection = () => setSelectedIds(new Set());

  const toggleSelected = (id) => {
    setSelectedIds((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      // Recarrega até TODOS os blobs entrarem no índice (leads.length >= total).
      for (let attempts = 0; attempts < 15; attempts++) {
        const res = await api('/api/leads');
        setLeads(res.leads || []);
        setProgress({loaded: (res.leads || []).length, total: res.total || 0});
        if (!res.total || (res.leads || []).length >= res.total) break;
        await new Promise((r) => setTimeout(r, 400));
      }
    } catch (err) {
      if (err.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        onLogout();
        return;
      }
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => { load(); }, []);

  // Active leads = não-deletados; deletados ficam separados pra Lixeira
  const activeLeads = React.useMemo(() => leads.filter((l) => !l.deleted), [leads]);
  const deletedLeads = React.useMemo(() => leads.filter((l) => l.deleted), [leads]);

  // Cadastros únicos: agrupa as aplicações da mesma pessoa (e-mail OU WhatsApp OU @).
  // Ordenados pela atividade mais recente.
  const clusters = React.useMemo(
    () => buildClusters(activeLeads).sort((a, b) => (a.latestAt < b.latestAt ? 1 : -1)),
    [activeLeads]
  );
  const clusterById = React.useMemo(() => {
    const m = new Map();
    clusters.forEach((c) => c.ids.forEach((id) => m.set(id, c)));
    return m;
  }, [clusters]);

  // Lixeira: continua por aplicação (não agrupa).
  const filteredDeleted = deletedLeads.filter((l) => {
    if (search) {
      const q = search.toLowerCase();
      const hay = [l.nome, l.cidade, l.email, l.whatsapp, l.instagram].filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Ativos: filtra cadastros únicos.
  // Helpers de classificacao do "estado de recebimento" de um cluster.
  // Um cluster representa uma pessoa (vario cadastros do mesmo email).
  // Basta UMA aplicacao do cluster ter o flag pra considerar.
  // "Descadastrado" engloba TUDO que deixou de receber e-mail:
  //   - quem pediu sair via /sair (unsubscribed: true)
  //   - quem foi inativado manualmente pelo admin (ativo === false)
  // (do ponto de vista do disparador, os dois sao tratados igual.)
  const clusterUnsub = (c) => c.forms.some((l) => l.unsubscribed || l.ativo === false);
  const clusterFreqMenor = (c) => !clusterUnsub(c) && c.forms.some((l) => l.frequencia === 'menor');

  const filteredClusters = clusters.filter((c) => {
    if (statusFilter !== 'todos' && c.status !== statusFilter) return false;
    if (origemFilter !== 'todos' && !c.origens.includes(origemFilter)) return false;
    if (modFilter !== 'todos' && !c.forms.some((f) => f.modalidade === modFilter)) return false;
    if (dupFilter && c.count < 2) return false;
    if (recebimentoFilter === 'descadastrado' && !clusterUnsub(c)) return false;
    if (recebimentoFilter === 'freq-menor' && !clusterFreqMenor(c)) return false;
    if (search) {
      const q = search.toLowerCase();
      const hay = c.forms.flatMap((l) => [
        l.nome, l.cidade, l.email, l.whatsapp, l.instagram,
        ...(l.emailsExtras || []), ...(l.whatsappsExtras || []), ...(l.instagramsExtras || []),
      ]).filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const counts = React.useMemo(() => {
    const c = {todos: clusters.length, duplicates: 0, lixeira: deletedLeads.length, descadastrado: 0, 'freq-menor': 0};
    STATUS_ORDER.forEach((s) => c[s] = 0);
    ORIGEM_ORDER.forEach((o) => c['origem_' + o] = 0);
    clusters.forEach((cl) => {
      c[cl.status] = (c[cl.status] || 0) + 1;
      cl.origens.forEach((o) => { c['origem_' + o] = (c['origem_' + o] || 0) + 1; });
      if (cl.count > 1) c.duplicates += 1;
      if (clusterUnsub(cl)) c.descadastrado++;
      else if (clusterFreqMenor(cl)) c['freq-menor']++;
    });
    return c;
  }, [clusters, deletedLeads]);

  // Contagem/topo e exportação dependem da visão (cadastros únicos vs lixeira)
  const visibleCount = showLixeira ? filteredDeleted.length : filteredClusters.length;
  const totalCount = showLixeira ? deletedLeads.length : clusters.length;

  // Seleção por cadastro (marca/desmarca todas as aplicações da pessoa)
  const clusterChecked = (c) => c.ids.length > 0 && c.ids.every((id) => selectedIds.has(id));
  const toggleCluster = (c) => setSelectedIds((s) => {
    const next = new Set(s);
    const all = c.ids.every((id) => next.has(id));
    if (all) c.ids.forEach((id) => next.delete(id)); else c.ids.forEach((id) => next.add(id));
    return next;
  });

  const onUpdated = (updated) => {
    setLeads((all) => all.map((l) => (l.id === updated.id ? updated : l)));
    setSelected(updated);
  };

  const onDeleted = (updated) => {
    setLeads((all) => all.map((l) => (l.id === updated.id ? updated : l)));
    setSelected(null);
    setSelectedIds((s) => { const n = new Set(s); n.delete(updated.id); return n; });
  };

  const onHardDeleted = (id) => {
    setLeads((all) => all.filter((l) => l.id !== id));
    setSelected(null);
    setSelectedIds((s) => { const n = new Set(s); n.delete(id); return n; });
  };

  const bulkSoftDelete = async () => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    if (!window.confirm(`Excluir ${ids.length} ${ids.length === 1 ? 'aplicação' : 'aplicações'}? Vai${ids.length === 1 ? '' : 'm'} pra Lixeira — você pode restaurar depois.`)) return;
    setBulkBusy(true);
    try {
      const results = await Promise.all(ids.map((id) =>
        api('/api/update-status', {method: 'POST', body: JSON.stringify({id, deleted: true})})
          .then((r) => r.lead).catch(() => null)
      ));
      const okMap = new Map(results.filter(Boolean).map((l) => [l.id, l]));
      setLeads((all) => all.map((l) => okMap.get(l.id) || l));
      clearSelection();
    } finally {
      setBulkBusy(false);
    }
  };

  const bulkRestore = async () => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    setBulkBusy(true);
    try {
      const results = await Promise.all(ids.map((id) =>
        api('/api/update-status', {method: 'POST', body: JSON.stringify({id, deleted: false})})
          .then((r) => r.lead).catch(() => null)
      ));
      const okMap = new Map(results.filter(Boolean).map((l) => [l.id, l]));
      setLeads((all) => all.map((l) => okMap.get(l.id) || l));
      clearSelection();
    } finally {
      setBulkBusy(false);
    }
  };

  const bulkHardDelete = async () => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    if (!window.confirm(`Apagar DEFINITIVAMENTE ${ids.length} ${ids.length === 1 ? 'aplicação' : 'aplicações'}? Esta ação NÃO pode ser desfeita.`)) return;
    setBulkBusy(true);
    try {
      const results = await Promise.all(ids.map((id) =>
        api('/api/delete-permanent', {method: 'POST', body: JSON.stringify({id})})
          .then(() => id).catch(() => null)
      ));
      const okSet = new Set(results.filter(Boolean));
      setLeads((all) => all.filter((l) => !okSet.has(l.id)));
      clearSelection();
    } finally {
      setBulkBusy(false);
    }
  };

  const selectAllVisible = () => {
    const ids = showLixeira
      ? filteredDeleted.map((l) => l.id)
      : filteredClusters.flatMap((c) => c.ids);
    setSelectedIds(new Set(ids));
  };

  // Mesclar leads — abre modal de escolha do principal
  const [mergeOpen, setMergeOpen] = React.useState(false);
  const openMerge = () => setMergeOpen(true);
  const closeMerge = () => setMergeOpen(false);

  const doMerge = async (primaryId) => {
    const secondaryIds = [...selectedIds].filter((id) => id !== primaryId);
    if (!secondaryIds.length) return;
    setBulkBusy(true);
    try {
      const res = await api('/api/merge-leads', {
        method: 'POST',
        body: JSON.stringify({primaryId, secondaryIds}),
      });
      const secondarySet = new Set(secondaryIds);
      setLeads((all) => all.map((l) => {
        if (l.id === primaryId) return res.primary;
        if (secondarySet.has(l.id)) return {...l, deleted: true, deletedAt: new Date().toISOString(), mergedInto: primaryId};
        return l;
      }));
      clearSelection();
      closeMerge();
      setSelected(res.primary);
    } catch (err) {
      alert(err.message);
    } finally {
      setBulkBusy(false);
    }
  };

  const logout = () => {
    sessionStorage.removeItem(TOKEN_KEY);
    onLogout();
  };

  return (
    <div className={'ad-app ' + (selected ? 'has-detail' : '')}>
      {/* Sidebar */}
      <aside className="ad-side">
        <div className="ad-brand">
          <span className="ad-brand-l1">Bastidores</span>
          <span className="ad-brand-l2">Painel</span>
        </div>

        <span className="ad-side-section">Origem</span>
        <nav className="ad-side-nav">
          <button className={origemFilter === 'todos' ? 'is-on' : ''} onClick={() => setOrigemFilter('todos')}>
            <span>Todas</span><em>{counts.todos}</em>
          </button>
          {ORIGEM_ORDER.map((o) => (
            <button key={o} className={origemFilter === o ? 'is-on' : ''} onClick={() => setOrigemFilter(o)}>
              <span>{ORIGEM_LABELS[o]}</span><em>{counts['origem_' + o] || 0}</em>
            </button>
          ))}
        </nav>

        <span className="ad-side-section">Status</span>
        <nav className="ad-side-nav">
          <button className={statusFilter === 'todos' ? 'is-on' : ''} onClick={() => setStatusFilter('todos')}>
            <span>Todas</span><em>{counts.todos}</em>
          </button>
          {STATUS_ORDER.map((s) => (
            <button key={s} className={statusFilter === s ? 'is-on' : ''} onClick={() => setStatusFilter(s)}>
              <span>{STATUS_LABELS[s]}</span><em>{counts[s] || 0}</em>
            </button>
          ))}
        </nav>

        <span className="ad-side-section">Modalidade</span>
        <nav className="ad-side-nav">
          <button className={modFilter === 'todos' ? 'is-on' : ''} onClick={() => setModFilter('todos')}>Todas</button>
          <button className={modFilter === 'Experience' ? 'is-on' : ''} onClick={() => setModFilter('Experience')}>Experience</button>
          <button className={modFilter === 'Executive' ? 'is-on' : ''} onClick={() => setModFilter('Executive')}>Executive</button>
        </nav>

        <span className="ad-side-section">Recebimento de e-mails</span>
        <nav className="ad-side-nav">
          <button className={recebimentoFilter === 'todos' ? 'is-on' : ''} onClick={() => setRecebimentoFilter('todos')}>
            <span>Todos</span>
          </button>
          <button className={recebimentoFilter === 'descadastrado' ? 'is-on' : ''} onClick={() => setRecebimentoFilter('descadastrado')} style={{color: '#d97757'}} title="Inclui quem pediu sair via /sair e quem foi inativado manualmente">
            <span>Descadastrados</span><em>{counts.descadastrado}</em>
          </button>
          <button className={recebimentoFilter === 'freq-menor' ? 'is-on' : ''} onClick={() => setRecebimentoFilter('freq-menor')} style={{color: '#B89579'}}>
            <span>Frequência reduzida</span><em>{counts['freq-menor']}</em>
          </button>
          <button
            style={{color: 'rgba(247,245,242,0.55)', fontSize: 11}}
            title="Roda em background. Procura pessoas marcadas como descadastradas no cache ou nos leads frios e propaga pros leads quentes. Use quando os contadores acima parecem baixos demais."
            onClick={async () => {
              if (!window.confirm('Vai rodar o ressync dos descadastros (background, 1-2 min). Util pra propagar descadastros antigos que nao foram refletidos nos leads quentes. Continuar?')) return;
              try {
                const res = await api('/api/sync-unsubscribes-background', {method: 'POST'});
                alert(`Sincronização rodando em background. Aguarde 1-2 min e clica em "Atualizar" pra ver as contagens atualizadas.\n\n(Roda em background — esse retorno é só o status inicial.)`);
              } catch (e) { alert('Falha: ' + e.message); }
            }}>
            <span>↻ Sincronizar descadastros</span>
          </button>
          <button
            style={{color: 'rgba(247,245,242,0.55)', fontSize: 11}}
            title="Migração one-off: converte todos os WhatsApp da base pro formato +5511999999999. Idempotente: pode rodar quantas vezes quiser, só migra os que ainda não foram migrados."
            onClick={async () => {
              if (!window.confirm('Vai rodar a migração de WhatsApp pra formato +55 (background, 3-8 min pra ~14k leads quentes + ~14k frios). É idempotente e não apaga dados. Continuar?')) return;
              try {
                await api('/api/leads-migrate-whatsapp-background', {method: 'POST', body: JSON.stringify({})});
                alert('Migração rodando em background. Vai levar uns 3-8 min pra terminar.\n\nPra ver o progresso, chama no console:\n  fetch("/api/leads-migrate-whatsapp-status", {headers:{Authorization:"Bearer "+localStorage.getItem("bs-admin-token")}}).then(r=>r.json()).then(console.log)\n\nOu me chama pra ver depois.');
              } catch (e) { alert('Falha: ' + e.message); }
            }}>
            <span>↻ Migrar WhatsApp pra +55</span>
          </button>
        </nav>

        <span className="ad-side-section">Duplicatas</span>
        <nav className="ad-side-nav">
          <button className={dupFilter ? 'is-on' : ''} onClick={() => setDupFilter(!dupFilter)}>
            <span>Apenas com duplicata</span><em>{counts.duplicates}</em>
          </button>
        </nav>

        <span className="ad-side-section">Lixeira</span>
        <nav className="ad-side-nav">
          <button className={showLixeira ? 'is-on' : ''} onClick={() => { setShowLixeira(!showLixeira); clearSelection(); setSelected(null); }}>
            <span>{showLixeira ? 'Voltar pra aplicações' : 'Ver excluídos'}</span><em>{counts.lixeira}</em>
          </button>
        </nav>

        <div className="ad-side-foot">
          {onBackToOverview && (
            <button className="ad-btn-link" onClick={onBackToOverview}>← Dashboard</button>
          )}
          <button className="ad-btn-link" onClick={() => downloadXlsx(showLixeira ? filteredDeleted.map(leadToRow) : filteredClusters.map(clusterToRow))} disabled={!visibleCount}>Exportar planilha</button>
          <button className="ad-btn-link" onClick={load}>Atualizar</button>
          <button className="ad-btn-link ad-btn-logout" onClick={logout}>Sair</button>
        </div>
      </aside>

      {/* Main: lista */}
      <main className="ad-main">
        <header className="ad-main-head">
          <div>
            <h1 className="ad-h1">{showLixeira ? 'Lixeira' : 'Cadastros'}</h1>
            <p className="ad-h1-sub">
              {visibleCount} {showLixeira
                ? (visibleCount === 1 ? 'aplicação' : 'aplicações')
                : (visibleCount === 1 ? 'cadastro' : 'cadastros')}
              {totalCount !== visibleCount ? ` (de ${totalCount})` : ''}
              {!showLixeira && progress && progress.total ? ` · ${progress.total} formulários` : ''}
              {loading && progress && progress.total && progress.loaded < progress.total ? ` · carregando ${progress.loaded}/${progress.total}…` : ''}
            </p>
          </div>
          <input
            className="ad-search"
            placeholder="Buscar por nome, cidade, e-mail…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </header>

        {selectedIds.size > 0 && (
          <div className="ad-bulk-bar">
            <span className="ad-bulk-count">
              <strong>{selectedIds.size}</strong> selecionada{selectedIds.size > 1 ? 's' : ''}
            </span>
            <div className="ad-bulk-actions">
              <button className="ad-btn ad-btn-ghost-light ad-btn-sm" onClick={selectAllVisible} disabled={bulkBusy}>
                Selecionar todas visíveis ({visibleCount})
              </button>
              {showLixeira ? (
                <>
                  <button className="ad-btn ad-btn-light ad-btn-sm" onClick={bulkRestore} disabled={bulkBusy}>
                    {bulkBusy ? 'Restaurando…' : 'Restaurar'}
                  </button>
                  <button className="ad-btn ad-btn-danger ad-btn-sm" onClick={bulkHardDelete} disabled={bulkBusy}>
                    {bulkBusy ? 'Apagando…' : 'Apagar definitivamente'}
                  </button>
                </>
              ) : (
                <>
                  {selectedIds.size >= 2 && (
                    <button className="ad-btn ad-btn-light ad-btn-sm" onClick={openMerge} disabled={bulkBusy}>
                      Mesclar selecionadas
                    </button>
                  )}
                  <button className="ad-btn ad-btn-danger ad-btn-sm" onClick={bulkSoftDelete} disabled={bulkBusy}>
                    {bulkBusy ? 'Excluindo…' : 'Excluir selecionadas'}
                  </button>
                </>
              )}
              <button className="ad-btn ad-btn-ghost-light ad-btn-sm" onClick={clearSelection} disabled={bulkBusy}>
                Cancelar
              </button>
            </div>
          </div>
        )}

        {loading && <div className="ad-state">Carregando cadastros…{progress && progress.total ? ` ${progress.loaded}/${progress.total}` : ''}</div>}
        {error && (
          <div className="ad-state ad-state-err">
            <p>{error}</p>
            <button className="ad-btn ad-btn-primary ad-btn-sm" onClick={load} style={{marginTop: '14px'}}>Tentar de novo</button>
          </div>
        )}
        {!loading && !error && visibleCount === 0 && (
          <div className="ad-empty-state">
            <h2>{showLixeira ? 'Lixeira vazia.' : 'Sem cadastros por aqui ainda.'}</h2>
            <p>Quando alguém preencher o formulário, aparece aqui.</p>
          </div>
        )}

        {!loading && visibleCount > 0 && (
          <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th className="ad-th-check" aria-label="Selecionar"></th>
                <th>Nome</th>
                <th>WhatsApp</th>
                <th>E-mail</th>
                <th>Cidade / UF</th>
                <th>Atuação</th>
                <th>{showLixeira ? 'Origem' : 'Materiais'}</th>
                <th>Status</th>
                <th className="ad-th-date">Data</th>
              </tr>
            </thead>
            <tbody>
              {showLixeira
                ? filteredDeleted.map((l) => {
                  const loc = splitLocation(l);
                  const locStr = loc.cidade ? `${loc.cidade}${loc.estado ? ' / ' + loc.estado : ''}` : '';
                  const waDigits = String(l.whatsapp || '').replace(/\D/g, '');
                  const stopProp = (e) => e.stopPropagation();
                  return (
                    <tr
                      key={l.id}
                      className={'ad-tr ' + (selected && selected.id === l.id ? 'is-on ' : '') + (selectedIds.has(l.id) ? 'is-checked' : '')}
                      onClick={() => setSelected(l)}>
                      <td className="ad-td-check" data-label="">
                        <input type="checkbox" className="ad-list-check" checked={selectedIds.has(l.id)} onChange={() => toggleSelected(l.id)} onClick={stopProp} aria-label="Selecionar" />
                      </td>
                      <td className="ad-td-name" data-label="Nome">
                        <div className="ad-td-name-row">
                          <span className={'ad-status-dot ad-status-' + (l.status || 'novo')} aria-hidden="true"></span>
                          <span className="ad-td-name-text">{l.nome}</span>
                        </div>
                      </td>
                      <td data-label="WhatsApp">
                        {l.whatsapp ? (
                          <a className="ad-td-link" href={`https://wa.me/${waDigits}`} target="_blank" rel="noreferrer" onClick={stopProp}>{l.whatsapp}</a>
                        ) : <span className="ad-td-empty">—</span>}
                      </td>
                      <td data-label="E-mail">
                        {l.email ? <a className="ad-td-link" href={`mailto:${l.email}`} onClick={stopProp}>{l.email}</a> : <span className="ad-td-empty">—</span>}
                      </td>
                      <td data-label="Cidade / UF">{locStr || <span className="ad-td-empty">—</span>}</td>
                      <td data-label="Atuação">{l.atuacao || <span className="ad-td-empty">—</span>}</td>
                      <td data-label="Origem">
                        <span className={'ad-chip ad-chip-origem ad-chip-origem-' + (l.origem || 'mentoria')}>{ORIGEM_LABELS[l.origem || 'mentoria']}</span>
                      </td>
                      <td data-label="Status">
                        <span className={'ad-chip ad-chip-status ad-chip-status-' + (l.status || 'novo')}>{STATUS_LABELS[l.status || 'novo']}</span>
                      </td>
                      <td className="ad-td-date" data-label="Data">{fmtDate(l.createdAt).split(' · ')[0]}</td>
                    </tr>
                  );
                })
                : filteredClusters.map((c) => {
                  const l = c.rep;
                  const loc = splitLocation(l);
                  const locStr = loc.cidade ? `${loc.cidade}${loc.estado ? ' / ' + loc.estado : ''}` : '';
                  const waDigits = String(l.whatsapp || '').replace(/\D/g, '');
                  const stopProp = (e) => e.stopPropagation();
                  return (
                    <tr
                      key={c.id}
                      className={'ad-tr ' + (selected && c.ids.includes(selected.id) ? 'is-on ' : '') + (clusterChecked(c) ? 'is-checked' : '')}
                      onClick={() => setSelected(l)}>
                      <td className="ad-td-check" data-label="">
                        <input type="checkbox" className="ad-list-check" checked={clusterChecked(c)} onChange={() => toggleCluster(c)} onClick={stopProp} aria-label="Selecionar" />
                      </td>
                      <td className="ad-td-name" data-label="Nome">
                        <div className="ad-td-name-row">
                          <span className={'ad-status-dot ad-status-' + c.status} aria-hidden="true"></span>
                          <span className="ad-td-name-text">{l.nome}</span>
                          {c.count > 1 && (
                            <span className="ad-dup-badge" title={`${c.count} formulários desta pessoa`}>{c.count}x</span>
                          )}
                        </div>
                      </td>
                      <td data-label="WhatsApp">
                        {l.whatsapp ? (
                          <a className="ad-td-link" href={`https://wa.me/${waDigits}`} target="_blank" rel="noreferrer" onClick={stopProp}>{l.whatsapp}</a>
                        ) : <span className="ad-td-empty">—</span>}
                      </td>
                      <td data-label="E-mail">
                        {l.email ? <a className="ad-td-link" href={`mailto:${l.email}`} onClick={stopProp}>{l.email}</a> : <span className="ad-td-empty">—</span>}
                      </td>
                      <td data-label="Cidade / UF">{locStr || <span className="ad-td-empty">—</span>}</td>
                      <td data-label="Atuação">{l.atuacao || <span className="ad-td-empty">—</span>}</td>
                      <td data-label="Materiais">
                        <div className="ad-chip-group">
                          {c.origens.map((o) => (
                            <span key={o} className={'ad-chip ad-chip-origem ad-chip-origem-' + o}>{ORIGEM_LABELS[o] || o}</span>
                          ))}
                        </div>
                      </td>
                      <td data-label="Status">
                        <span className={'ad-chip ad-chip-status ad-chip-status-' + c.status}>{STATUS_LABELS[c.status]}</span>
                      </td>
                      <td className="ad-td-date" data-label="Data">{fmtDate(c.latestAt).split(' · ')[0]}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          </div>
        )}
      </main>

      {selected && (
        <LeadDetail
          lead={selected}
          onClose={() => setSelected(null)}
          onUpdated={onUpdated}
          onDeleted={onDeleted}
          onHardDeleted={onHardDeleted}
          clusterForms={(clusterById.get(selected.id) || {forms: [selected]}).forms}
          onSelectLead={setSelected}
          allLeads={leads}
        />
      )}

      {mergeOpen && (
        <MergeModal
          leads={leads.filter((l) => selectedIds.has(l.id))}
          onCancel={closeMerge}
          onConfirm={doMerge}
          busy={bulkBusy}
        />
      )}
    </div>
  );
};

/* ============================================================
   EDIT LEAD MODAL — editar campos do lead (incl. emails/whatsapps extras)
   ============================================================ */
const UFS_ADMIN = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];

const EditLeadModal = ({lead, onCancel, onSaved}) => {
  const [form, setForm] = React.useState({
    nome: lead.nome || '',
    cidade: lead.cidade || '',
    estado: lead.estado || '',
    whatsapp: lead.whatsapp || '',
    whatsappsExtras: [...(lead.whatsappsExtras || [])],
    email: lead.email || '',
    emailsExtras: [...(lead.emailsExtras || [])],
    instagram: lead.instagram || '',
    instagramsExtras: [...(lead.instagramsExtras || [])],
    atuacao: lead.atuacao || '',
    // Banco guarda MM-DD-YYYY (especificacao da Juliana). O input
    // type=date precisa de YYYY-MM-DD. Converte ida e volta.
    data_nascimento: (() => {
      const s = String(lead.data_nascimento || '').trim();
      const m = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
      return m ? `${m[3]}-${m[1]}-${m[2]}` : s;
    })(),
    modalidade: lead.modalidade || '',
    status: lead.status || 'novo',
  });
  const [saving, setSaving] = React.useState(false);

  const set = (k, v) => setForm((f) => ({...f, [k]: v}));
  const addExtra = (arrKey) => setForm((f) => ({...f, [arrKey]: [...f[arrKey], '']}));
  const setExtra = (arrKey, i, v) => setForm((f) => ({...f, [arrKey]: f[arrKey].map((x, j) => (j === i ? v : x))}));
  const rmExtra = (arrKey, i) => setForm((f) => ({...f, [arrKey]: f[arrKey].filter((_, j) => j !== i)}));

  const save = async () => {
    setSaving(true);
    try {
      // Converte data_nascimento YYYY-MM-DD (input) -> MM-DD-YYYY (banco)
      const fieldsToSave = {...form};
      const dn = String(form.data_nascimento || '').trim();
      const m = dn.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      fieldsToSave.data_nascimento = m ? `${m[2]}-${m[3]}-${m[1]}` : dn;
      const res = await api('/api/update-lead', {
        method: 'POST',
        body: JSON.stringify({id: lead.id, fields: fieldsToSave}),
      });
      // Status mudou? Atualiza via update-status pra disparar lógica adequada
      if (form.status !== (lead.status || 'novo')) {
        await api('/api/update-status', {
          method: 'POST',
          body: JSON.stringify({id: lead.id, status: form.status}),
        });
      }
      onSaved({...res.lead, status: form.status});
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const renderExtraList = (arrKey, label, placeholder, type = 'text') => (
    <>
      {form[arrKey].map((v, i) => (
        <div className="ad-edit-extra-row" key={`${arrKey}-${i}`}>
          <input
            type={type}
            value={v}
            onChange={(e) => setExtra(arrKey, i, e.target.value)}
            placeholder={placeholder}
          />
          <button type="button" className="ad-edit-extra-rm" onClick={() => rmExtra(arrKey, i)} aria-label="Remover">×</button>
        </div>
      ))}
      <button type="button" className="ad-btn-link ad-edit-add" onClick={() => addExtra(arrKey)}>
        + Adicionar outro {label.toLowerCase()}
      </button>
    </>
  );

  return (
    <div className="ad-modal-backdrop" onClick={onCancel}>
      <div className="ad-modal ad-modal-edit" onClick={(e) => e.stopPropagation()}>
        <header className="ad-modal-head">
          <h2 className="ad-modal-title">Editar aplicação</h2>
          <button className="ad-modal-close" onClick={onCancel} aria-label="Fechar">×</button>
        </header>
        <div className="ad-edit-body">
          <div className="ad-edit-grid">
            <label className="ad-edit-field ad-edit-full">
              <span>Nome</span>
              <input type="text" value={form.nome} onChange={(e) => set('nome', e.target.value)} />
            </label>
            <label className="ad-edit-field">
              <span>Cidade</span>
              <input type="text" value={form.cidade} onChange={(e) => set('cidade', e.target.value)} />
            </label>
            <label className="ad-edit-field ad-edit-narrow">
              <span>Estado (UF)</span>
              <select value={form.estado} onChange={(e) => set('estado', e.target.value)}>
                <option value="">—</option>
                {UFS_ADMIN.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
              </select>
            </label>
            <div className="ad-edit-field ad-edit-full">
              <span>WhatsApp</span>
              <input type="tel" value={form.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} placeholder="Principal" />
              {renderExtraList('whatsappsExtras', 'WhatsApp', '(11) 99999-9999', 'tel')}
            </div>
            <div className="ad-edit-field ad-edit-full">
              <span>E-mail</span>
              <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="Principal" />
              {renderExtraList('emailsExtras', 'e-mail', 'outro@email.com', 'email')}
            </div>
            <div className="ad-edit-field ad-edit-full">
              <span>Instagram / @ redes sociais</span>
              <input type="text" value={form.instagram} onChange={(e) => set('instagram', e.target.value)} placeholder="@principal" />
              {renderExtraList('instagramsExtras', '@', '@outro_user')}
            </div>
            <label className="ad-edit-field">
              <span>Atuação</span>
              <select value={form.atuacao} onChange={(e) => set('atuacao', e.target.value)}>
                <option value="">—</option>
                <option>Síndico profissional</option>
                <option>Síndico morador</option>
                <option>Gestor condominial</option>
                <option>Administradora</option>
                <option>Conselheiro</option>
                <option>Outro</option>
              </select>
            </label>
            <label className="ad-edit-field">
              <span>Data de nascimento</span>
              <input
                type="date"
                value={form.data_nascimento}
                onChange={(e) => set('data_nascimento', e.target.value)}
              />
            </label>
            <label className="ad-edit-field">
              <span>Modalidade (mentoria)</span>
              <select value={form.modalidade} onChange={(e) => set('modalidade', e.target.value)}>
                <option value="">—</option>
                <option>Experience</option>
                <option>Executive</option>
              </select>
            </label>
            <label className="ad-edit-field ad-edit-full">
              <span>Status</span>
              <div className="ad-edit-status">
                {STATUS_ORDER.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={'ad-status-chip ' + (form.status === s ? 'is-on' : '')}
                    onClick={() => set('status', s)}>
                    {STATUS_LABELS[s]}
                  </button>
                ))}
              </div>
            </label>
          </div>
        </div>
        <footer className="ad-modal-foot">
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onCancel} disabled={saving}>
            Cancelar
          </button>
          <button className="ad-btn ad-btn-primary ad-btn-sm" onClick={save} disabled={saving}>
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </footer>
      </div>
    </div>
  );
};

/* ============================================================
   BRAZIL MAP — choropleth de cadastros por UF
   ============================================================ */
const BrazilMap = ({ufCount = {}}) => {
  const states = window.BR_STATES || [];
  const vb = window.BR_VB || {w: 1000, h: 938};
  const max = Math.max(1, ...Object.values(ufCount));
  // 5 cores em escala (mais frio → mais quente), no tom da marca (sand → lavender → ataque)
  const palette = ['#23263a', '#3a3a55', '#5c5174', '#896a86', '#b26a3d'];
  const colorFor = (n) => {
    if (!n) return palette[0];
    const t = n / max;
    if (t <= 0.20) return palette[1];
    if (t <= 0.45) return palette[2];
    if (t <= 0.75) return palette[3];
    return palette[4];
  };
  const [hover, setHover] = React.useState(null);

  return (
    <div className="ad-br-map">
      <svg viewBox={`0 0 ${vb.w} ${vb.h}`} className="ad-br-map-svg" role="img" aria-label="Mapa do Brasil com cadastros por estado">
        {states.map((s) => {
          const n = ufCount[s.uf] || 0;
          return (
            <path
              key={s.uf}
              d={s.d}
              fill={colorFor(n)}
              stroke="rgba(247,245,242,0.18)"
              strokeWidth="0.8"
              className={'ad-br-map-state' + (hover === s.uf ? ' is-hover' : '')}
              onMouseEnter={() => setHover(s.uf)}
              onMouseLeave={() => setHover(null)}
            >
              <title>{`${s.name} (${s.uf}): ${n} ${n === 1 ? 'cadastro' : 'cadastros'}`}</title>
            </path>
          );
        })}
        {states.map((s) => {
          const n = ufCount[s.uf] || 0;
          const showCount = n > 0;
          return (
            <g key={s.uf + '-l'} className="ad-br-map-label" pointerEvents="none">
              <text x={s.cx} y={s.cy - 4} textAnchor="middle" className="ad-br-map-uf">{s.uf}</text>
              {showCount && (
                <text x={s.cx} y={s.cy + 14} textAnchor="middle" className="ad-br-map-n">{n}</text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="ad-br-map-legend">
        <span className="ad-br-map-legend-k">Cadastros por UF</span>
        <div className="ad-br-map-scale">
          {palette.map((c, i) => (
            <span key={i} className="ad-br-map-scale-sw" style={{background: c}}></span>
          ))}
        </div>
        <span className="ad-br-map-legend-v">0 a {max}</span>
      </div>
    </div>
  );
};

/* ============================================================
   MERGE MODAL — escolher lead principal pra mescla manual
   ============================================================ */
const MergeModal = ({leads, onCancel, onConfirm, busy}) => {
  // Default: lead mais recente como principal (preserva status atualizado)
  const sorted = [...leads].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const [primaryId, setPrimaryId] = React.useState(sorted[0]?.id);

  return (
    <div className="ad-modal-backdrop" onClick={onCancel}>
      <div className="ad-modal" onClick={(e) => e.stopPropagation()}>
        <header className="ad-modal-head">
          <h2 className="ad-modal-title">Mesclar {leads.length} aplicações</h2>
          <button className="ad-modal-close" onClick={onCancel} aria-label="Fechar">×</button>
        </header>
        <p className="ad-modal-intro">
          Qual aplicação será o <strong>lead principal</strong>? Os outros vão pra Lixeira
          marcados como mesclados. Campos vazios do principal são preenchidos com dados das
          outras; notas são concatenadas.
        </p>
        <ul className="ad-merge-list">
          {sorted.map((l) => {
            const isPrimary = primaryId === l.id;
            return (
              <li key={l.id} className={'ad-merge-item ' + (isPrimary ? 'is-primary' : '')}>
                <label>
                  <input
                    type="radio"
                    name="primary"
                    checked={isPrimary}
                    onChange={() => setPrimaryId(l.id)}
                  />
                  <div className="ad-merge-info">
                    <div className="ad-merge-name">
                      {l.nome}
                      {isPrimary && <span className="ad-merge-badge">PRINCIPAL</span>}
                    </div>
                    <div className="ad-merge-meta">
                      <span>{ORIGEM_LABELS[l.origem || 'mentoria']}</span>
                      <span className="ad-dot">·</span>
                      <span>{fmtDate(l.createdAt)}</span>
                      <span className="ad-dot">·</span>
                      <span>{STATUS_LABELS[l.status || 'novo']}</span>
                    </div>
                    <div className="ad-merge-contact">
                      {l.email && <span>{l.email}</span>}
                      {l.whatsapp && <span>· {l.whatsapp}</span>}
                      {l.instagram && <span>· @{String(l.instagram).replace(/^@/, '')}</span>}
                    </div>
                  </div>
                </label>
              </li>
            );
          })}
        </ul>
        <footer className="ad-modal-foot">
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button className="ad-btn ad-btn-primary ad-btn-sm" onClick={() => onConfirm(primaryId)} disabled={busy || !primaryId}>
            {busy ? 'Mesclando…' : 'Mesclar'}
          </button>
        </footer>
      </div>
    </div>
  );
};

/* ============================================================
   OVERVIEW — Dashboard com estatísticas, tela inicial do admin
   ============================================================ */
const Overview = ({onLogout, onOpenLeads, onOpenBroadcast, onOpenColdLeads, onOpenSorteio, onOpenMentoria, onOpenWhatsApp}) => {
  const [leads, setLeads] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [progress, setProgress] = React.useState(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      // O índice pode vir incompleto nas primeiras leituras (muitos cadastros
      // + rate-limit). Recarrega até TODOS os blobs entrarem no índice
      // (leads.length >= total), não só enquanto o tempo estoura.
      for (let attempts = 0; attempts < 15; attempts++) {
        const res = await api('/api/leads');
        setLeads(res.leads || []);
        setProgress({loaded: (res.leads || []).length, total: res.total || 0});
        if (!res.total || (res.leads || []).length >= res.total) break;
        await new Promise((r) => setTimeout(r, 400));
      }
    } catch (err) {
      if (err.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        onLogout();
        return;
      }
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [onLogout]);

  React.useEffect(() => { load(); }, [load]);

  // Considera só leads ativos (não-excluídos) pras estatísticas
  const active = React.useMemo(() => leads.filter((l) => !l.deleted), [leads]);

  // Agrupa em CADASTROS ÚNICOS (mesmo critério da lista) — pra Visão geral
  // bater com a lista interna: contagem por pessoa, não por envio.
  const clusters = React.useMemo(() => buildClusters(active), [active]);

  const stats = React.useMemo(() => {
    const ufCount = {};
    const cidadeCount = {};
    const atuacaoCount = {};
    const origemCount = {};
    let masc = 0, fem = 0, indef = 0;

    clusters.forEach((c) => {
      const rep = c.rep;
      const loc = splitLocation(rep);
      if (loc.estado) ufCount[loc.estado] = (ufCount[loc.estado] || 0) + 1;
      if (loc.cidade) {
        const key = loc.estado ? `${loc.cidade} / ${loc.estado}` : loc.cidade;
        cidadeCount[key] = (cidadeCount[key] || 0) + 1;
      }
      const a = (rep.atuacao || '').trim();
      if (a) atuacaoCount[a] = (atuacaoCount[a] || 0) + 1;
      // Origens: conta 1 por material que a pessoa baixou (uma pessoa que
      // pegou 3 materiais aparece em cada um dos 3, mas conta 1x no total).
      c.origens.forEach((o) => { origemCount[o] = (origemCount[o] || 0) + 1; });

      const g = inferGender(rep.nome);
      if (g === 'masculino') masc++;
      else if (g === 'feminino') fem++;
      else indef++;
    });

    const sortDesc = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]);

    return {
      ufs: sortDesc(ufCount),
      cidades: sortDesc(cidadeCount),
      atuacoes: sortDesc(atuacaoCount),
      origens: sortDesc(origemCount),
      genero: {masculino: masc, feminino: fem, desconhecido: indef},
      total: clusters.length,        // cadastros únicos (pessoas)
      formularios: active.length,    // total bruto de envios
    };
  }, [clusters, active]);

  const logout = () => {
    sessionStorage.removeItem(TOKEN_KEY);
    onLogout();
  };

  const pct = (n) => stats.total ? Math.round((n / stats.total) * 100) : 0;
  const maxOf = (arr) => arr.length ? arr[0][1] : 1;

  if (loading) return <div className="ad-overview-loading">Carregando dashboard…{progress && progress.total ? ` · ${progress.loaded}/${progress.total}` : ''}</div>;
  if (error) return (
    <div className="ad-overview-error">
      <p className="ad-overview-error-msg">{error}</p>
      <div className="ad-overview-error-actions">
        <button className="ad-btn ad-btn-primary ad-btn-sm" onClick={load}>Tentar de novo</button>
        <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onOpenLeads}>Ver aplicações</button>
        <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={logout}>Sair</button>
      </div>
    </div>
  );

  return (
    <div className="ad-overview">
      <header className="ad-overview-head">
        <div>
          <span className="ad-tag-sm">Painel · {fmtDate(new Date().toISOString()).split(' · ')[0]}</span>
          <h1 className="ad-overview-title">
            Visão geral<em> · {stats.total} {stats.total === 1 ? 'cadastro' : 'cadastros'}{stats.formularios > stats.total ? ` · ${stats.formularios} formulários` : ''}</em>
          </h1>
        </div>
        <div className="ad-overview-actions">
          <button className="ad-btn ad-btn-primary" onClick={onOpenLeads}>Ver aplicações</button>
          {onOpenBroadcast && (
            <button className="ad-btn ad-btn-ghost" onClick={onOpenBroadcast}>Disparar e-mail</button>
          )}
          {onOpenColdLeads && (
            <button className="ad-btn ad-btn-ghost" onClick={onOpenColdLeads}>Leads frios</button>
          )}
          {onOpenSorteio && (
            <button className="ad-btn ad-btn-ghost" onClick={onOpenSorteio} style={{borderColor: '#d97757', color: '#d97757'}}>Roleta do sorteio</button>
          )}
          {onOpenMentoria && (
            <button className="ad-btn ad-btn-ghost" onClick={onOpenMentoria} style={{borderColor: '#819470', color: '#819470'}}>Mentoria</button>
          )}
          {onOpenWhatsApp && (
            <button className="ad-btn ad-btn-ghost" onClick={onOpenWhatsApp} style={{borderColor: '#25d366', color: '#25d366'}}>WhatsApp</button>
          )}
          <button className="ad-btn ad-btn-ghost" onClick={logout}>Sair</button>
        </div>
      </header>

      {stats.total === 0 ? (
        <div className="ad-empty-state">
          <h2>Sem cadastros ainda.</h2>
          <p>Quando alguém preencher um formulário, as estatísticas aparecem aqui.</p>
        </div>
      ) : (
        <div className="ad-overview-grid">

          {/* Origem — ranking de páginas que mais geram cadastro */}
          <section className="ad-widget ad-widget-wide">
            <header className="ad-widget-head">
              <span className="ad-widget-eyebrow">Ranking</span>
              <h2 className="ad-widget-title">Origens que mais geram cadastro</h2>
            </header>
            <ul className="ad-rank-list">
              {stats.origens.map(([key, n], i) => (
                <li key={key} className="ad-rank-item">
                  <span className="ad-rank-pos">{String(i + 1).padStart(2, '0')}</span>
                  <div className="ad-rank-main">
                    <div className="ad-rank-name">{ORIGEM_LABELS[key] || key}</div>
                    <div className="ad-rank-bar">
                      <span className="ad-rank-bar-fill" style={{width: `${(n / maxOf(stats.origens)) * 100}%`}}></span>
                    </div>
                  </div>
                  <span className="ad-rank-value">{n} <em>· {pct(n)}%</em></span>
                </li>
              ))}
            </ul>
          </section>

          {/* Sexo */}
          <section className="ad-widget">
            <header className="ad-widget-head">
              <span className="ad-widget-eyebrow">Público</span>
              <h2 className="ad-widget-title">Sexo <small>(inferido)</small></h2>
            </header>
            <div className="ad-gender">
              <div className="ad-gender-bar" aria-hidden="true">
                <span className="ad-gender-seg ad-gender-fem" style={{width: pct(stats.genero.feminino) + '%'}}></span>
                <span className="ad-gender-seg ad-gender-masc" style={{width: pct(stats.genero.masculino) + '%'}}></span>
                <span className="ad-gender-seg ad-gender-indef" style={{width: pct(stats.genero.desconhecido) + '%'}}></span>
              </div>
              <ul className="ad-gender-legend">
                <li><span className="ad-gender-dot ad-gender-fem"></span>Feminino<em>{stats.genero.feminino} · {pct(stats.genero.feminino)}%</em></li>
                <li><span className="ad-gender-dot ad-gender-masc"></span>Masculino<em>{stats.genero.masculino} · {pct(stats.genero.masculino)}%</em></li>
                {stats.genero.desconhecido > 0 && (
                  <li><span className="ad-gender-dot ad-gender-indef"></span>Indefinido<em>{stats.genero.desconhecido} · {pct(stats.genero.desconhecido)}%</em></li>
                )}
              </ul>
            </div>
          </section>

          {/* Localização — estados + cidades */}
          <section className="ad-widget ad-widget-wide">
            <header className="ad-widget-head">
              <span className="ad-widget-eyebrow">Público</span>
              <h2 className="ad-widget-title">Localização</h2>
            </header>
            <div className="ad-loc-grid">
              <div className="ad-loc-mapcol">
                <h3 className="ad-loc-sub">Cadastros por estado</h3>
                <BrazilMap ufCount={Object.fromEntries(stats.ufs)} />
              </div>
              <div>
                <h3 className="ad-loc-sub">Top cidades</h3>
                <ul className="ad-rank-list ad-rank-list-compact">
                  {stats.cidades.slice(0, 10).map(([cid, n]) => (
                    <li key={cid} className="ad-rank-item">
                      <span className="ad-rank-cid">{cid}</span>
                      <div className="ad-rank-bar">
                        <span className="ad-rank-bar-fill" style={{width: `${(n / maxOf(stats.cidades)) * 100}%`}}></span>
                      </div>
                      <span className="ad-rank-value">{n}</span>
                    </li>
                  ))}
                  {stats.cidades.length === 0 && <li className="ad-empty">Sem dados</li>}
                </ul>
              </div>
            </div>
          </section>

          {/* Atuação */}
          <section className="ad-widget">
            <header className="ad-widget-head">
              <span className="ad-widget-eyebrow">Público</span>
              <h2 className="ad-widget-title">Atuação</h2>
            </header>
            <ul className="ad-rank-list ad-rank-list-compact">
              {stats.atuacoes.map(([a, n]) => (
                <li key={a} className="ad-rank-item">
                  <span className="ad-rank-cid">{a}</span>
                  <div className="ad-rank-bar">
                    <span className="ad-rank-bar-fill" style={{width: `${(n / maxOf(stats.atuacoes)) * 100}%`}}></span>
                  </div>
                  <span className="ad-rank-value">{n}</span>
                </li>
              ))}
              {stats.atuacoes.length === 0 && <li className="ad-empty">Sem dados</li>}
            </ul>
          </section>

        </div>
      )}
    </div>
  );
};

/* ============================================================
   COLD LEAD EDIT MODAL — edita um cadastro frio individualmente
   ============================================================ */
const COLD_UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
const COLD_ATUACOES = ['Síndico profissional', 'Síndico morador', 'Gestor condominial', 'Administradora', 'Conselheiro', 'Outro'];

const ColdLeadEditModal = ({lead, onClose, onSave}) => {
  const [form, setForm] = React.useState(() => ({
    emails: lead.emails && lead.emails.length ? [...lead.emails] : (lead.email ? [lead.email] : ['']),
    whatsapps: lead.whatsapps && lead.whatsapps.length ? [...lead.whatsapps] : (lead.whatsapp ? [lead.whatsapp] : ['']),
    nome: lead.nome || '',
    instagram: lead.instagram || '',
    cidade: lead.cidade || '',
    estado: lead.estado || '',
    atuacao: lead.atuacao || '',
    // Aceita MM-DD-YYYY ou YYYY-MM-DD no banco e converte pro input type=date (YYYY-MM-DD)
    data_nascimento: (() => {
      const s = String(lead.data_nascimento || '').trim();
      const m = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
      return m ? `${m[3]}-${m[1]}-${m[2]}` : s;
    })(),
    notes: lead.notes || '',
    // 'ativo' agrega o estado: inativo = unsubscribed OU ativo===false
    ativo: !(lead.unsubscribed || lead.ativo === false),
    frequencia: lead.frequencia || 'normal',
  }));
  const [busy, setBusy] = React.useState(false);

  const setField = (k, v) => setForm((s) => ({...s, [k]: v}));
  const setArrayItem = (k, i, v) => setForm((s) => {
    const arr = [...s[k]];
    arr[i] = v;
    return {...s, [k]: arr};
  });
  const removeArrayItem = (k, i) => setForm((s) => {
    const arr = s[k].filter((_, idx) => idx !== i);
    return {...s, [k]: arr.length ? arr : ['']};
  });
  const addArrayItem = (k) => setForm((s) => ({...s, [k]: [...s[k], '']}));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave({
        ...form,
        emails: form.emails.map((x) => x.trim()).filter(Boolean),
        whatsapps: form.whatsapps.map((x) => x.replace(/\D/g, '')).filter(Boolean),
      });
    } finally { setBusy(false); }
  };

  return (
    <div className="ad-modal-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ad-modal-card ad-modal-card-wide">
        <header className="ad-rec-head">
          <span className="ad-widget-eyebrow">Editar lead frio</span>
          <h3>{lead.nome || lead.emails?.[0] || lead.whatsapps?.[0] || 'sem nome'}</h3>
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onClose}>Fechar</button>
        </header>
        <form onSubmit={submit} className="ad-cold-edit-form">
          <label className="ad-bc-field">
            <span className="ad-bc-label">Nome</span>
            <input type="text" value={form.nome} onChange={(e) => setField('nome', e.target.value)} />
          </label>

          <div className="ad-bc-field">
            <span className="ad-bc-label">E-mails</span>
            {form.emails.map((em, i) => (
              <div key={i} className="ad-cold-arr-row">
                <input type="email" value={em} onChange={(e) => setArrayItem('emails', i, e.target.value)} placeholder="email@exemplo.com" />
                <button type="button" className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => removeArrayItem('emails', i)}>×</button>
              </div>
            ))}
            <button type="button" className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => addArrayItem('emails')}>+ E-mail</button>
          </div>

          <div className="ad-bc-field">
            <span className="ad-bc-label">WhatsApp / Telefones</span>
            {form.whatsapps.map((ph, i) => (
              <div key={i} className="ad-cold-arr-row">
                <input type="tel" value={ph} onChange={(e) => setArrayItem('whatsapps', i, e.target.value)} placeholder="11999999999" />
                <button type="button" className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => removeArrayItem('whatsapps', i)}>×</button>
              </div>
            ))}
            <button type="button" className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => addArrayItem('whatsapps')}>+ Telefone</button>
          </div>

          <label className="ad-bc-field">
            <span className="ad-bc-label">@ Instagram</span>
            <input type="text" value={form.instagram} onChange={(e) => setField('instagram', e.target.value.replace(/^@+/, ''))} placeholder="usuario (sem @)" />
          </label>

          <div className="ad-cold-edit-row">
            <label className="ad-bc-field">
              <span className="ad-bc-label">Cidade</span>
              <input type="text" value={form.cidade} onChange={(e) => setField('cidade', e.target.value)} />
            </label>
            <label className="ad-bc-field">
              <span className="ad-bc-label">UF</span>
              <select value={form.estado} onChange={(e) => setField('estado', e.target.value)}>
                <option value="">—</option>
                {COLD_UFS.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
              </select>
            </label>
          </div>

          <label className="ad-bc-field">
            <span className="ad-bc-label">Atuação</span>
            <select value={form.atuacao} onChange={(e) => setField('atuacao', e.target.value)}>
              <option value="">—</option>
              {COLD_ATUACOES.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>

          <label className="ad-bc-field">
            <span className="ad-bc-label">Data de nascimento</span>
            <input type="date" value={form.data_nascimento} onChange={(e) => setField('data_nascimento', e.target.value)} />
          </label>

          <label className="ad-bc-field">
            <span className="ad-bc-label">Notas internas</span>
            <textarea value={form.notes} onChange={(e) => setField('notes', e.target.value)} rows={3} />
          </label>

          <div className="ad-cold-edit-row">
            <label className="ad-cold-check">
              <input type="checkbox" checked={form.ativo} onChange={(e) => setField('ativo', e.target.checked)} />
              <span><strong>Ativo</strong> · recebe e-mails normalmente (desmarque pra inativar)</span>
            </label>
          </div>
          <div className="ad-cold-edit-row">
            <label className="ad-cold-check">
              <input type="radio" name="freq" checked={form.frequencia === 'normal'} onChange={() => setField('frequencia', 'normal')} />
              <span>Frequência normal</span>
            </label>
            <label className="ad-cold-check">
              <input type="radio" name="freq" checked={form.frequencia === 'menor'} onChange={() => setField('frequencia', 'menor')} />
              <span>Frequência menor (1 a cada 4 disparos)</span>
            </label>
          </div>

          <div className="ad-modal-actions">
            <button type="button" className="ad-btn ad-btn-ghost" onClick={onClose}>Cancelar</button>
            <button type="submit" className="ad-btn ad-btn-primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar alterações'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};

/* ============================================================
   COLD LEADS PANEL — importação e gestão de bases frias
   ============================================================ */
const ColdLeadsPanel = ({onLogout, onBackToOverview}) => {
  const [fileName, setFileName] = React.useState('');
  const [parsed, setParsed] = React.useState(null);
  const [importing, setImporting] = React.useState(false);
  const [importProgress, setImportProgress] = React.useState(null);
  const [importResult, setImportResult] = React.useState(null);
  const [coldList, setColdList] = React.useState(null);
  const [search, setSearch] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState('todos'); // todos | ativo | freq-menor | unsub | bounce | quente
  // Edição inline
  const [editing, setEditing] = React.useState(null); // lead em edição (modal)
  // Seleção pra mesclagem
  const [selectedIds, setSelectedIds] = React.useState(() => new Set());
  const [mergeBusy, setMergeBusy] = React.useState(false);
  // Exportacao completa da base (paginada via /api/cold-leads)
  const [exporting, setExporting] = React.useState(false);
  const [exportProgress, setExportProgress] = React.useState(null);

  // Pagina por toda a base de leads frios e gera XLSX completa. Sem
  // limite de pagina — coleta TUDO. Mostra progresso. Cap de 200 calls
  // como guarda (= 100k leads max, bem alem do esperado).
  const exportAllCold = async () => {
    if (exporting) return;
    if (!window.confirm('Vai gerar uma planilha XLSX com TODOS os leads frios cadastrados (pode levar 30s-2min dependendo do tamanho da base). Continuar?')) return;
    setExporting(true);
    setExportProgress({loaded: 0, total: coldList?.totalAll || 0});
    try {
      const LIMIT = 500;
      let offset = 0;
      const all = [];
      for (let i = 0; i < 200; i++) {
        const res = await api(`/api/cold-leads?limit=${LIMIT}&offset=${offset}`);
        const page = res.leads || [];
        all.push(...page);
        setExportProgress({loaded: all.length, total: res.totalAll || all.length});
        if (page.length < LIMIT) break;
        offset += LIMIT;
      }
      if (all.length === 0) {
        alert('Nenhum lead frio encontrado pra exportar.');
        return;
      }
      const rows = all.map(coldLeadToRow);
      await downloadColdXlsx(rows);
    } catch (e) {
      alert('Falha ao exportar: ' + e.message);
    } finally {
      setExporting(false);
      setExportProgress(null);
    }
  };

  const loadCold = React.useCallback(async (q = '') => {
    setLoading(true);
    try {
      const params = new URLSearchParams({limit: '200'});
      if (q) params.set('search', q);
      const res = await api(`/api/cold-leads?${params}`);
      setColdList({leads: res.leads || [], total: res.total || 0, totalAll: res.totalAll || 0});
    } catch (e) {
      setColdList({leads: [], total: 0, error: e.message});
    } finally { setLoading(false); }
  }, []);
  React.useEffect(() => { loadCold(); }, [loadCold]);

  const handleFile = async (file) => {
    if (!file) return;
    setFileName(file.name);
    setImportResult(null);
    setParsed(null);
    try {
      const data = await file.arrayBuffer();
      const ext = file.name.toLowerCase().split('.').pop();
      let wb;
      if (ext === 'csv' || ext === 'txt') {
        // Pra CSV/TXT, detecta encoding com TextDecoder do navegador.
        // Tenta UTF-8 (padrão moderno). Se o arquivo for Windows-1252/Latin-1,
        // o decoder lança erro e a gente cai no fallback.
        let text;
        try {
          text = new TextDecoder('utf-8', {fatal: true}).decode(data);
        } catch {
          // Não é UTF-8 válido; assume Windows-1252 (export antigo de Excel/email)
          text = new TextDecoder('windows-1252').decode(data);
        }
        wb = window.XLSX.read(text, {type: 'string', raw: true});
      } else {
        // XLSX/XLS: SheetJS lê os bytes binários direto (encoding interno UTF-8)
        wb = window.XLSX.read(data, {type: 'array', raw: true});
      }

      const findCol = (headers, regex) => headers.find((h) => regex.test(String(h).toLowerCase().trim()));

      const sheets = wb.SheetNames.map((sheetName) => {
        const ws = wb.Sheets[sheetName];
        const rows = window.XLSX.utils.sheet_to_json(ws, {defval: '', raw: false});
        if (!rows.length) {
          return {name: sheetName, rows: [], headers: [], validCount: 0, selected: false, emailCol: null};
        }
        const headers = Object.keys(rows[0]);
        const emailCol = findCol(headers, /^e-?mail$/) || findCol(headers, /email/);
        const nameCol = findCol(headers, /^nome$/) || findCol(headers, /^name$/) || findCol(headers, /nome completo/) || findCol(headers, /nome/) || findCol(headers, /name/);
        const phoneCol = findCol(headers, /^celular$/) || findCol(headers, /^telefone$/) || findCol(headers, /^phone$/) || findCol(headers, /whatsapp/i) || findCol(headers, /celular/) || findCol(headers, /telefone/);
        const statusCol = findCol(headers, /email_status/) || findCol(headers, /verifierstatus/) || findCol(headers, /status/);
        const instagramCol = findCol(headers, /^@?\s*instagram$/) || findCol(headers, /instagram/) || findCol(headers, /^@$/) || findCol(headers, /^arroba$/);
        const cidadeCol = findCol(headers, /^cidade$/) || findCol(headers, /cidade/) || findCol(headers, /municipio/) || findCol(headers, /município/);
        const estadoCol = findCol(headers, /^(uf|estado)$/) || findCol(headers, /^estado$/) || findCol(headers, /uf/);
        const atuacaoCol = findCol(headers, /^atua/) || findCol(headers, /atuação/) || findCol(headers, /atuacao/) || findCol(headers, /cargo/) || findCol(headers, /função/) || findCol(headers, /funcao/);
        const dataNascCol = findCol(headers, /nascimento/)
          || findCol(headers, /anivers[aá]rio/)
          || findCol(headers, /data.*nasc/)
          || findCol(headers, /dt.*nasc/)
          || findCol(headers, /birth/);
        // Conta linhas com e-mail válido OU telefone válido (ambos servem
        // como canal de contato — e-mail pro Resend, telefone pro WhatsApp).
        let countEmail = 0, countPhone = 0, countBoth = 0;
        for (const r of rows) {
          const email = String(emailCol ? r[emailCol] || '' : '').trim();
          const phoneRaw = String(phoneCol ? r[phoneCol] || '' : '').replace(/\D/g, '');
          const hasEmail = email && email.includes('@');
          const hasPhone = phoneRaw && phoneRaw.length >= 10;
          if (hasEmail && hasPhone) countBoth++;
          else if (hasEmail) countEmail++;
          else if (hasPhone) countPhone++;
        }
        const validCount = countEmail + countPhone + countBoth;
        return {
          name: sheetName,
          rows,
          headers,
          emailCol, nameCol, phoneCol, statusCol,
          instagramCol, cidadeCol, estadoCol, atuacaoCol, dataNascCol,
          validCount,
          countEmail, countPhone, countBoth,
          selected: validCount > 0, // selecionada por default se tem qualquer canal
          hasContact: !!(emailCol || phoneCol), // serve pra checkbox ativa/desativa
        };
      });

      if (sheets.every((s) => s.rows.length === 0)) {
        alert('Arquivo vazio ou sem dados.'); return;
      }
      setParsed({sheets});
    } catch (e) {
      alert('Falha ao ler o arquivo: ' + e.message);
    }
  };

  const toggleSheet = (name) => {
    setParsed((cur) => cur ? {
      ...cur,
      sheets: cur.sheets.map((s) => s.name === name ? {...s, selected: !s.selected} : s),
    } : cur);
  };

  const totalValidToImport = parsed
    ? parsed.sheets.filter((s) => s.selected && s.hasContact).reduce((sum, s) => sum + s.validCount, 0)
    : 0;
  const totalEmailToImport = parsed
    ? parsed.sheets.filter((s) => s.selected && s.hasContact).reduce((sum, s) => sum + (s.countEmail || 0) + (s.countBoth || 0), 0)
    : 0;
  const totalPhoneOnlyToImport = parsed
    ? parsed.sheets.filter((s) => s.selected && s.hasContact).reduce((sum, s) => sum + (s.countPhone || 0), 0)
    : 0;

  const doImport = async () => {
    if (!parsed) return;
    const selected = parsed.sheets.filter((s) => s.selected && s.hasContact);
    if (selected.length === 0) {
      alert('Selecione pelo menos uma aba que tenha e-mail ou telefone.');
      return;
    }
    if (!confirm(`Vai importar ${totalValidToImport} entradas (${totalEmailToImport} com e-mail · ${totalPhoneOnlyToImport} só com telefone) de ${selected.length} aba${selected.length === 1 ? '' : 's'}. Duplicatas vão ser MESCLADAS no registro existente. Continuar?`)) return;

    setImporting(true);
    setImportResult(null);
    setImportProgress({sent: 0, imported: 0, merged: 0, invalid: 0, total: totalValidToImport});

    // Coleta entries de todas as abas selecionadas: e-mail OU telefone basta
    const allEntries = [];
    for (const s of selected) {
      for (const r of s.rows) {
        const email = String(s.emailCol ? r[s.emailCol] || '' : '').trim();
        const phone = String(s.phoneCol ? r[s.phoneCol] || '' : '').replace(/\D/g, '');
        const hasEmail = email && email.includes('@');
        const hasPhone = phone && phone.length >= 10;
        if (!hasEmail && !hasPhone) continue;
        allEntries.push({
          email: hasEmail ? email : '',
          nome: s.nameCol ? String(r[s.nameCol] || '').trim() : '',
          whatsapp: hasPhone ? phone : '',
          instagram: s.instagramCol ? String(r[s.instagramCol] || '').trim() : '',
          cidade: s.cidadeCol ? String(r[s.cidadeCol] || '').trim() : '',
          estado: s.estadoCol ? String(r[s.estadoCol] || '').trim() : '',
          atuacao: s.atuacaoCol ? String(r[s.atuacaoCol] || '').trim() : '',
          data_nascimento: s.dataNascCol ? String(r[s.dataNascCol] || '').trim() : '',
          emailStatus: s.statusCol ? String(r[s.statusCol] || '').trim() : '',
          source: `${fileName} · ${s.name}`,
        });
      }
    }

    // Chunks pequenos pra cada chamada caber no timeout de 10s da Netlify
    // Function (cada entrada faz ~6 ops no Blobs). 40 é folgado e seguro.
    const CHUNK = 40;
    let totals = {imported: 0, merged: 0, invalid: 0};
    const errorsAcc = [];
    try {
      for (let i = 0; i < allEntries.length; i += CHUNK) {
        const chunk = allEntries.slice(i, i + CHUNK);
        // Retry até 3x em falhas de rede/timeout (resposta inválida = HTML)
        let res = null;
        let attempt = 0;
        let lastErr = '';
        while (attempt < 3 && !res) {
          attempt++;
          try {
            res = await api('/api/cold-leads', {
              method: 'POST',
              body: JSON.stringify({entries: chunk, source: fileName}),
            });
          } catch (e) {
            lastErr = e.message || 'erro de rede';
            if (attempt < 3) await new Promise((r) => setTimeout(r, 1200 * attempt));
          }
        }
        if (!res) {
          errorsAcc.push(`Lote ${i}-${i + chunk.length}: ${lastErr} (3 tentativas)`);
          // Continua importando os próximos lotes mesmo assim
        } else if (res.ok) {
          totals.imported += res.imported || 0;
          totals.merged += res.merged || 0;
          totals.invalid += res.invalid || 0;
          if (res.errors?.length) errorsAcc.push(...res.errors);
        } else {
          errorsAcc.push(res.error || 'erro');
        }
        setImportProgress({sent: i + chunk.length, total: allEntries.length, ...totals});
      }
      setImportResult({ok: errorsAcc.length === 0 || (totals.imported + totals.merged) > 0,
        ...totals, total: allEntries.length, errors: errorsAcc.slice(0, 10), partial: errorsAcc.length > 0});
      loadCold();
    } catch (e) {
      setImportResult({ok: false, error: e.message, ...totals, errors: errorsAcc.slice(0, 10)});
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const deleteCold = async (lead) => {
    const emails = lead.emails || (lead.email ? [lead.email] : []);
    const phones = lead.whatsapps || (lead.whatsapp ? [lead.whatsapp] : []);
    const label = emails[0] || phones[0] || lead.nome || lead.id;
    if (!confirm(`Remover ${label} da base de leads frios?`)) return;
    try {
      const qs = lead.id ? `leadId=${encodeURIComponent(lead.id)}`
        : emails[0] ? `email=${encodeURIComponent(emails[0])}`
        : `phone=${encodeURIComponent(phones[0])}`;
      await api(`/api/cold-leads?${qs}`, {method: 'DELETE'});
      loadCold(search);
    } catch (e) { alert('Falha: ' + e.message); }
  };

  const deleteBySource = async () => {
    const source = prompt(
      'Digite parte do nome do arquivo importado pra apagar todos os leads daquele import.\n\nExemplo: pra apagar tudo do "addressbookreport_xxx.csv" você pode digitar "addressbookreport".'
    );
    if (!source || !source.trim()) return;
    if (!confirm(`ATENÇÃO: vai apagar TODOS os leads frios cuja origem contém "${source}". Essa ação não dá pra desfazer. Continuar?`)) return;
    try {
      const res = await api(`/api/cold-leads?sourceContains=${encodeURIComponent(source.trim())}`, {method: 'DELETE'});
      alert(`${res.deleted || 0} leads removidos.`);
      loadCold(search);
    } catch (e) { alert('Falha: ' + e.message); }
  };

  const toggleSelect = (id) => setSelectedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const startMerge = () => {
    if (selectedIds.size < 2) { alert('Selecione 2 ou mais cadastros pra mesclar.'); return; }
    if (!coldList) return;
    const leads = coldList.leads.filter((l) => selectedIds.has(l.id));
    if (leads.length < 2) { alert('Cadastros selecionados não estão na visão atual.'); return; }
    // Primary: o que tem mais dado preenchido
    const score = (l) => (l.emails?.length || 0) + (l.whatsapps?.length || 0) + (l.nome ? 1 : 0) + (l.instagram ? 1 : 0);
    const sorted = [...leads].sort((a, b) => score(b) - score(a));
    const primaryId = prompt(
      'Qual cadastro mantemos como base?\n\n' + sorted.map((l, i) => `${i + 1}. ${l.nome || l.emails?.[0] || l.whatsapps?.[0]} (${l.emails?.length || 0} e-mails · ${l.whatsapps?.length || 0} tel)`).join('\n') + '\n\nDigite o número (Enter pra usar o 1):',
      '1'
    );
    if (!primaryId) return;
    const idx = (parseInt(primaryId, 10) || 1) - 1;
    const primary = sorted[idx];
    if (!primary) { alert('Opção inválida.'); return; }
    doMerge([...selectedIds], primary.id);
  };

  const doMerge = async (leadIds, primaryId) => {
    setMergeBusy(true);
    try {
      const res = await api('/api/cold-leads?action=merge', {
        method: 'PATCH',
        body: JSON.stringify({leadIds, primaryId}),
      });
      if (res.ok) {
        alert(`Mesclados ${leadIds.length} cadastros em um. ${res.removed || 0} removidos.`);
        setSelectedIds(new Set());
        loadCold(search);
      } else {
        alert('Falha: ' + (res.error || 'erro'));
      }
    } catch (e) { alert('Falha: ' + e.message); }
    finally { setMergeBusy(false); }
  };

  const saveEdit = async (form) => {
    try {
      const res = await api('/api/cold-leads', {
        method: 'PATCH',
        body: JSON.stringify({
          leadId: editing.id,
          ...form,
        }),
      });
      if (res.ok) {
        setEditing(null);
        loadCold(search);
      } else {
        alert('Falha: ' + (res.error || 'erro'));
      }
    } catch (e) { alert('Falha: ' + e.message); }
  };

  const fixEncoding = async () => {
    if (!confirm('Vai escanear todos os leads frios e tentar consertar acentos quebrados (mojibake do tipo "RogÃ©rio" → "Rogério"). Pode demorar alguns segundos. Continuar?')) return;
    try {
      const res = await api('/api/cold-leads-fix-encoding', {method: 'POST', body: JSON.stringify({})});
      const ex = res.examples?.length ? '\n\nExemplos:\n' + res.examples.map((e) => `${e.old} → ${e.new}`).join('\n') : '';
      alert(`Escaneados: ${res.scanned}\nConsertados: ${res.fixed}${ex}`);
      loadCold(search);
    } catch (e) { alert('Falha: ' + e.message); }
  };

  // ============ Índice resumo (usado pelo disparo) ============
  const [summaryStatus, setSummaryStatus] = React.useState(null);
  const loadSummaryStatus = React.useCallback(async () => {
    try {
      const res = await api('/api/cold-leads-summary');
      setSummaryStatus(res);
    } catch { setSummaryStatus({exists: false, status: 'unknown'}); }
  }, []);
  React.useEffect(() => { loadSummaryStatus(); }, [loadSummaryStatus]);
  React.useEffect(() => {
    if (summaryStatus?.status !== 'building') return;
    const id = setInterval(loadSummaryStatus, 4000);
    return () => clearInterval(id);
  }, [summaryStatus?.status, loadSummaryStatus]);

  const rebuildSummary = async () => {
    if (!confirm('Vai reconstruir o índice de leads frios usado pelo disparo de e-mail. Demora ~1-2 min em background. Continuar?')) return;
    try {
      await api('/api/cold-leads-summary', {method: 'POST', body: JSON.stringify({})});
      loadSummaryStatus();
    } catch (e) { alert('Falha: ' + e.message); }
  };

  return (
    <div className="ad-broadcast">
      <header className="ad-broadcast-head">
        <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onBackToOverview}>← Voltar à visão geral</button>
        <h1 className="ad-broadcast-title">Leads frios</h1>
        <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onLogout}>Sair</button>
      </header>

      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">Importar nova base</span>
          <h2 className="ad-widget-title">Upload de planilha</h2>
        </header>
        <p className="ad-bc-drafts-lead">
          Aceita <strong>CSV</strong> ou <strong>XLSX</strong>. O sistema detecta automaticamente as colunas de e-mail, nome e telefone. Entradas sem e-mail são <em>ignoradas</em>. Bounces (status "You can't send emails…") são <em>importados marcados</em> pra não receberem disparos.
        </p>
        <input
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={(e) => handleFile(e.target.files[0])}
          disabled={importing}
          className="ad-cold-file"
        />

        {parsed && (
          <div className="ad-cold-preview">
            <p className="ad-bc-drafts-lead">
              Arquivo tem <strong>{parsed.sheets.length} aba{parsed.sheets.length === 1 ? '' : 's'}</strong>. Marque as que quer importar:
            </p>

            <div className="ad-cold-sheets">
              {parsed.sheets.map((s) => (
                <label key={s.name} className={'ad-cold-sheet' + (s.selected ? ' is-on' : '') + (!s.hasContact ? ' is-disabled' : '')}>
                  <input
                    type="checkbox"
                    checked={s.selected && !!s.hasContact}
                    disabled={!s.hasContact}
                    onChange={() => toggleSheet(s.name)}
                  />
                  <div className="ad-cold-sheet-body">
                    <p className="ad-cold-sheet-name">{s.name}</p>
                    <p className="ad-cold-sheet-info">
                      {s.rows.length === 0 ? <span style={{color:'rgba(247,245,242,0.4)'}}>vazia</span>
                        : !s.hasContact ? <span style={{color:'#d97757'}}>sem coluna de e-mail nem telefone · ignorada</span>
                        : (
                          <>
                            <strong>{s.validCount}</strong> contatos de {s.rows.length} linhas
                            {' ('}
                            {(s.countBoth || 0) > 0 && <span style={{color:'#819470'}}>{s.countBoth} e-mail+tel · </span>}
                            {(s.countEmail || 0) > 0 && <span style={{color:'var(--sand)'}}>{s.countEmail} só e-mail · </span>}
                            {(s.countPhone || 0) > 0 && <span style={{color:'#B89579'}}>{s.countPhone} só tel</span>}
                            {')'}
                            <span className="ad-cold-tag" style={{marginLeft: 8}}>
                              {s.emailCol && <>e-mail: <code>{s.emailCol}</code></>}
                              {s.nameCol && <> · nome: <code>{s.nameCol}</code></>}
                              {s.phoneCol && <> · telefone: <code>{s.phoneCol}</code></>}
                              {s.instagramCol && <> · @ Instagram: <code>{s.instagramCol}</code></>}
                              {s.cidadeCol && <> · cidade: <code>{s.cidadeCol}</code></>}
                              {s.estadoCol && <> · UF: <code>{s.estadoCol}</code></>}
                              {s.atuacaoCol && <> · atuação: <code>{s.atuacaoCol}</code></>}
                              {s.dataNascCol && <> · nascimento: <code>{s.dataNascCol}</code></>}
                            </span>
                          </>
                        )
                      }
                    </p>
                  </div>
                </label>
              ))}
            </div>

            <button
              className="ad-btn ad-btn-primary ad-btn-lg"
              disabled={importing || totalValidToImport === 0}
              onClick={doImport}
            >
              {importing ? 'Importando…' : `Importar ${totalValidToImport} contatos (${totalEmailToImport} com e-mail · ${totalPhoneOnlyToImport} só com telefone)`}
            </button>

            {importProgress && (
              <div className="ad-bc-progress">
                <div className="ad-bc-progress-track">
                  <div className="ad-bc-progress-fill" style={{width: `${Math.round((importProgress.sent / importProgress.total) * 100)}%`}}></div>
                </div>
                <p className="ad-bc-progress-label">
                  Processando {importProgress.sent} de {importProgress.total} ·
                  <strong style={{color:'#819470'}}> {importProgress.imported} novos</strong> ·
                  <span style={{color:'var(--sand)'}}> {importProgress.merged} complementados</span>
                </p>
              </div>
            )}

            {importResult && (
              <div className={'ad-bc-result ' + (importResult.ok ? 'is-ok' : 'is-err')}>
                {importResult.ok ? (
                  <>
                    <p>✓ Import concluído: <strong>{importResult.imported} novos</strong> · <strong>{importResult.merged} complementados</strong> · {importResult.invalid} inválidos</p>
                    {importResult.summaryRebuilding && (
                      <p style={{margin: '8px 0 0', padding: '10px 12px', background: 'rgba(218,189,169,0.08)', border: '1px dashed rgba(218,189,169,0.4)', fontSize: 12, color: 'var(--sand)'}}>
                        ⚙ <strong>Reconstruindo índice de disparo em segundo plano.</strong> Demora 1-2 min. Só DEPOIS que o status virar <em>"pronto"</em> os novos contatos entram nos próximos disparos. Acompanhe abaixo, ou clica em <em>"↻ Reconstruir índice"</em> se quiser forçar.
                      </p>
                    )}
                  </>
                ) : <p>Erro: {importResult.error}</p>}
                {importResult.errors?.length > 0 && (
                  <details><summary>Erros</summary><ul>{importResult.errors.map((e, i) => <li key={i}>{e}</li>)}</ul></details>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {editing && (
        <ColdLeadEditModal
          lead={editing}
          onClose={() => setEditing(null)}
          onSave={saveEdit}
        />
      )}

      <section className="ad-widget ad-bc-history">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">Base atual</span>
          <h2 className="ad-widget-title">Leads frios cadastrados <small style={{color:'rgba(247,245,242,0.55)'}}>{coldList?.totalAll != null ? `· ${coldList.totalAll} total` : ''}</small></h2>
        </header>
        <div className="ad-cold-search">
          <input
            type="search"
            placeholder="Buscar por e-mail…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadCold(search)}
          />
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => loadCold(search)}>Buscar</button>
          <button
            className="ad-btn ad-btn-primary ad-btn-sm"
            onClick={exportAllCold}
            disabled={exporting}
            title="Baixa uma planilha XLSX com TODOS os leads frios cadastrados"
            style={{background: '#819470', color: '#0F1116', borderColor: '#819470', fontWeight: 700}}
          >
            {exporting
              ? (exportProgress ? `Exportando… ${exportProgress.loaded}/${exportProgress.total || '?'}` : 'Exportando…')
              : '⬇ Exportar planilha completa'}
          </button>
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={fixEncoding}>↻ Consertar acentos</button>
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={rebuildSummary} disabled={summaryStatus?.status === 'building'}>
            {summaryStatus?.status === 'building'
              ? `Construindo índice… ${summaryStatus.progress || 0}/${summaryStatus.progressTotal || '?'}`
              : '↻ Reconstruir índice de disparo'}
          </button>
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={deleteBySource} style={{color: '#d97757'}}>Limpar por origem…</button>
        </div>
        {summaryStatus && (() => {
          // Indice fica DESATUALIZADO quando o numero de leads atual
          // (totalAll) eh maior que o sourceRecords salvo no indice. Sinal
          // de import recente que ainda nao foi indexado.
          const desatualizado =
            summaryStatus.status === 'ready' &&
            coldList && typeof coldList.totalAll === 'number' &&
            typeof summaryStatus.sourceRecords === 'number' &&
            coldList.totalAll > summaryStatus.sourceRecords + 5; // tolerancia pequena
          return (
            <>
              {desatualizado && (
                <div style={{
                  margin: '6px 0 14px', padding: '12px 14px',
                  background: 'rgba(217,119,87,0.12)', border: '2px solid #d97757',
                }}>
                  <p style={{margin: 0, fontSize: 13, color: '#d97757', fontWeight: 700}}>
                    ⚠ Índice de disparo está desatualizado.
                  </p>
                  <p style={{margin: '6px 0 0', fontSize: 12, color: 'rgba(247,245,242,0.85)', lineHeight: 1.5}}>
                    Tem <strong>{coldList.totalAll - summaryStatus.sourceRecords} novos cadastros</strong> que <strong>NÃO vão entrar no próximo disparo</strong> até o índice ser reconstruído. Clica em <strong>↻ Reconstruir índice de disparo</strong> acima e aguarda virar "pronto" antes de disparar.
                  </p>
                </div>
              )}
              <p className="ad-bc-hint" style={{margin: '6px 0 14px', fontSize: 12, color: 'rgba(247,245,242,0.55)'}}>
                Índice de disparo:
                {summaryStatus.status === 'ready' && summaryStatus.builtAt && (
                  <> <span style={{color: desatualizado ? '#d97757' : '#819470'}}>{desatualizado ? 'desatualizado' : 'pronto'}</span> · {summaryStatus.count} e-mails únicos · atualizado em {fmtDate(summaryStatus.builtAt)}</>
                )}
                {summaryStatus.status === 'building' && (
                  <> <span style={{color: 'var(--sand)'}}>construindo…</span> {summaryStatus.progress}/{summaryStatus.progressTotal || '?'} registros processados</>
                )}
                {summaryStatus.status === 'missing' && (
                  <> <span style={{color: '#d97757'}}>não construído</span> · clica em "Reconstruir índice" antes de fazer disparo com leads frios</>
                )}
                {summaryStatus.status === 'error' && (
                  <> <span style={{color: '#d97757'}}>erro: {summaryStatus.error}</span></>
                )}
                <br/>
                <span style={{color: 'rgba(247,245,242,0.4)'}}>O índice é o que o disparo de e-mail lê pra mandar pros leads frios. Importações novas disparam reconstrução automática — esse aviso aparece se algo der errado.</span>
              </p>
            </>
          );
        })()}
        {/* Filtro por status — aplica sobre os leads atualmente carregados (pagina de 200).
            "Descadastrados" engloba pediu /sair (unsubscribed) E inativado manualmente.
            "Nunca recebeu" sao os que nunca tiveram firstBroadcastAt setado. */}
        {coldList && coldList.leads.length > 0 && (() => {
          const counts = {todos: 0, ativo: 0, 'nunca-recebeu': 0, 'freq-menor': 0, unsub: 0, bounce: 0, quente: 0};
          for (const l of coldList.leads) {
            counts.todos++;
            if (l.convertedToHotAt) counts.quente++;
            else if (l.unsubscribed || l.ativo === false) counts.unsub++;
            else if (l.emailStatus && String(l.emailStatus).toLowerCase().includes("can't send")) counts.bounce++;
            else if (l.frequencia === 'menor') counts['freq-menor']++;
            else counts.ativo++;
            // "Nunca recebeu" eh sub-grupo dos ativos. Conta separado.
            if (!l.firstBroadcastAt
                && !l.convertedToHotAt
                && !l.unsubscribed
                && l.ativo !== false
                && !(l.emailStatus && String(l.emailStatus).toLowerCase().includes("can't send"))) {
              counts['nunca-recebeu']++;
            }
          }
          const chip = (id, label, color, title) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              title={title}
              style={{
                padding: '6px 12px', fontSize: 11, fontWeight: 700,
                letterSpacing: '0.10em', textTransform: 'uppercase',
                background: statusFilter === id ? color : 'transparent',
                color: statusFilter === id ? '#0F1116' : color,
                border: `1px solid ${color}`, cursor: 'pointer',
              }}>{label} <span style={{opacity: 0.75}}>· {counts[id]}</span></button>
          );
          return (
            <div style={{display: 'flex', gap: 6, flexWrap: 'wrap', margin: '0 0 14px'}}>
              {chip('todos', 'Todos', 'rgba(247,245,242,0.55)')}
              {chip('ativo', 'Ativos', '#819470')}
              {chip('nunca-recebeu', 'Nunca recebeu e-mail', 'var(--sand)', 'Ativos que ainda nao receberam nenhum disparo. Ideal pra mandar boas-vindas pra uma base recem-importada')}
              {chip('freq-menor', 'Freq. menor', '#B89579')}
              {chip('unsub', 'Descadastrados', '#d97757', 'Inclui quem pediu sair via /sair e quem foi inativado manualmente')}
              {chip('bounce', 'Bounce', '#d97757', 'E-mails que falharam — viraram inativos automaticamente apos o ultimo disparo')}
              {chip('quente', 'Viraram quente', 'var(--sand)')}
            </div>
          );
        })()}
        {loading ? <p className="ad-bc-empty">Carregando…</p>
          : !coldList || coldList.leads.length === 0 ? <p className="ad-bc-empty">Nenhum lead frio {search ? 'encontrado pra busca' : 'ainda. Importe uma planilha acima.'}</p>
          : (() => {
            const visibleLeads = coldList.leads.filter((l) => {
              if (statusFilter === 'todos') return true;
              if (statusFilter === 'quente') return !!l.convertedToHotAt;
              const isUnsub = !l.convertedToHotAt && (l.unsubscribed || l.ativo === false);
              if (statusFilter === 'unsub') return isUnsub;
              const isBounce = !isUnsub && !l.convertedToHotAt && l.emailStatus && String(l.emailStatus).toLowerCase().includes("can't send");
              if (statusFilter === 'bounce') return isBounce;
              if (statusFilter === 'freq-menor') return !isUnsub && !isBounce && !l.convertedToHotAt && l.frequencia === 'menor';
              const isAtivo = !isUnsub && !isBounce && !l.convertedToHotAt && l.frequencia !== 'menor';
              if (statusFilter === 'nunca-recebeu') return isAtivo && !l.firstBroadcastAt;
              if (statusFilter === 'ativo') return isAtivo;
              return true;
            });
            if (visibleLeads.length === 0) {
              return <p className="ad-bc-empty">Nenhum lead frio com esse status na página atual. Tenta um filtro diferente ou role mais leads.</p>;
            }
            return (
            <>
            <table className="ad-bc-history-table">
              <thead>
                <tr>
                  <th style={{width: 32}}><input type="checkbox" onChange={(e) => {
                    if (e.target.checked) setSelectedIds(new Set(visibleLeads.map((l) => l.id)));
                    else setSelectedIds(new Set());
                  }} checked={visibleLeads.length > 0 && selectedIds.size === visibleLeads.length} /></th>
                  <th>Canal</th>
                  <th>E-mail</th>
                  <th>Nome</th>
                  <th>WhatsApp</th>
                  <th>Instagram</th>
                  <th>Origem</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visibleLeads.map((l) => {
                  const emails = l.emails || (l.email ? [l.email] : []);
                  const phones = l.whatsapps || (l.whatsapp ? [l.whatsapp] : []);
                  const checked = selectedIds.has(l.id);
                  return (
                  <tr key={l.id || l.email || l.whatsapp} className={checked ? 'is-selected' : ''}>
                    <td><input type="checkbox" checked={checked} onChange={() => toggleSelect(l.id)} /></td>
                    <td>
                      {l.canal === 'both' ? <span style={{color: '#819470'}}>e-mail + WA</span>
                        : l.canal === 'email' ? <span style={{color: 'var(--sand)'}}>e-mail</span>
                        : l.canal === 'whatsapp' ? <span style={{color: '#B89579'}}>WhatsApp</span>
                        : <span style={{color: 'rgba(247,245,242,0.4)'}}>—</span>}
                    </td>
                    <td className="ad-bc-history-subject">
                      {emails.length === 0 ? <span style={{color:'rgba(247,245,242,0.35)'}}>—</span>
                        : emails.length === 1 ? emails[0]
                        : <span title={emails.join('\n')}>{emails[0]} <span style={{color:'var(--sand)', fontSize:'10px'}}>+{emails.length - 1}</span></span>}
                    </td>
                    <td>{l.nome || <span style={{color:'rgba(247,245,242,0.35)'}}>—</span>}</td>
                    <td>
                      {phones.length === 0 ? <span style={{color:'rgba(247,245,242,0.35)'}}>—</span>
                        : phones.length === 1 ? phones[0]
                        : <span title={phones.join('\n')}>{phones[0]} <span style={{color:'var(--sand)', fontSize:'10px'}}>+{phones.length - 1}</span></span>}
                    </td>
                    <td>{l.instagram ? '@' + l.instagram : <span style={{color:'rgba(247,245,242,0.35)'}}>—</span>}</td>
                    <td className="ad-bc-history-filter" title={(l.sources || [l.source]).join('\n')}>
                      {l.source}{l.sources && l.sources.length > 1 ? <span style={{color:'var(--sand)', fontSize:'10px'}}> +{l.sources.length - 1}</span> : ''}
                    </td>
                    <td>
                      {(l.unsubscribed || l.ativo === false) ? <span style={{color:'#d97757', fontWeight: 600}}>inativo</span>
                        : l.convertedToHotAt ? <span style={{color:'#819470'}}>virou quente</span>
                        : l.emailStatus && l.emailStatus.toLowerCase().includes("can't send") ? <span style={{color:'#d97757'}}>bounce</span>
                        : l.frequencia === 'menor' ? <span style={{color:'#B89579'}}>ativo · freq. menor</span>
                        : <span style={{color:'#819470'}}>ativo</span>}
                    </td>
                    <td style={{textAlign:'right', whiteSpace:'nowrap'}}>
                      <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => setEditing(l)} style={{marginRight: 6}}>Editar</button>
                      <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => deleteCold(l)}>Remover</button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            {selectedIds.size >= 2 && (
              <div className="ad-cold-merge-bar">
                <span><strong>{selectedIds.size}</strong> selecionados</span>
                <button className="ad-btn ad-btn-primary ad-btn-sm" onClick={startMerge} disabled={mergeBusy}>
                  {mergeBusy ? 'Mesclando…' : 'Mesclar selecionados'}
                </button>
                <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => setSelectedIds(new Set())}>Limpar seleção</button>
              </div>
            )}
            </>
            );
          })()}
        {coldList && coldList.leads.length === 200 && (
          <p className="ad-bc-empty" style={{marginTop: 16}}>Mostrando primeiros 200. Use a busca pra filtrar.</p>
        )}
      </section>
    </div>
  );
};

/* ============================================================
   SORTEIO PANEL — roleta visual pra sortear ganhador entre os
   cadastrados em uma origem (ex.: 'sorteio-mba')
   ============================================================ */
const SorteioPanel = ({onLogout, onBackToOverview}) => {
  const [origem, setOrigem] = React.useState('sorteio-mba');
  const [excludeUnsub, setExcludeUnsub] = React.useState(true);
  const [excludeBounce, setExcludeBounce] = React.useState(true);
  const [leadsAll, setLeadsAll] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [spinning, setSpinning] = React.useState(false);
  const [displayName, setDisplayName] = React.useState('—');
  const [winner, setWinner] = React.useState(null);
  const [history, setHistory] = React.useState([]); // sorteios anteriores nesta sessão

  // Carrega TODOS os leads (paginado se necessário)
  const loadLeads = React.useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let merged = [];
      for (let i = 0; i < 30; i++) {
        const res = await api('/api/leads');
        if (!res.leads) break;
        merged = res.leads;
        if (!res.truncated) break;
        await new Promise((r) => setTimeout(r, 400));
      }
      setLeadsAll(merged);
    } catch (e) {
      setError(e.message);
      setLeadsAll([]);
    } finally { setLoading(false); }
  }, []);
  React.useEffect(() => { loadLeads(); }, [loadLeads]);

  // Lista de candidatos elegíveis baseado nos filtros
  const candidates = React.useMemo(() => {
    if (!leadsAll || !leadsAll.length) return [];
    // Dedup por e-mail — mesma pessoa não conta duas vezes
    const seen = new Set();
    const out = [];
    for (const l of leadsAll) {
      if (l.deletedAt) continue;
      if (l.origem !== origem) continue;
      const email = String(l.email || '').trim().toLowerCase();
      if (excludeUnsub && (l.unsubscribed || l.ativo === false)) continue;
      if (excludeBounce && l.emailStatus && String(l.emailStatus).toLowerCase().includes("can't send")) continue;
      // Evita candidato sem nome (anônimo) — opcional, podemos relaxar
      const nome = String(l.nome || '').trim();
      if (!nome) continue;
      if (email && seen.has(email)) continue;
      if (email) seen.add(email);
      out.push({
        nome,
        email,
        whatsapp: l.whatsapp || '',
        cidade: l.cidade || '',
        estado: l.estado || '',
        id: l.id || `${email || nome}-${out.length}`,
      });
    }
    return out;
  }, [leadsAll, origem, excludeUnsub, excludeBounce]);

  // Origens disponíveis com contagem
  const origemCounts = React.useMemo(() => {
    if (!leadsAll) return {};
    const counts = {};
    for (const l of leadsAll) {
      if (l.deletedAt) continue;
      const o = l.origem || 'desconhecida';
      counts[o] = (counts[o] || 0) + 1;
    }
    return counts;
  }, [leadsAll]);

  const spin = () => {
    if (candidates.length === 0) {
      alert('Nenhum candidato elegível com os filtros atuais.');
      return;
    }
    setWinner(null);
    setSpinning(true);
    // Seleciona o ganhador aleatoriamente AGORA pra não dar pra "ler"
    // visualmente quem vai sair. O algoritmo embaralha um pouco mais
    // misturando timestamp + math.random pra reduzir vieses.
    const seed = Date.now() ^ Math.floor(Math.random() * 0xffffffff);
    const rng = (function () {
      let s = seed >>> 0;
      return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
      };
    })();
    const idx = Math.floor(rng() * candidates.length);
    const chosen = candidates[idx];

    // Animação: cicla nomes aleatórios com velocidade que diminui
    let elapsed = 0;
    const TOTAL_MS = 5000; // duração total da roleta
    const tick = () => {
      elapsed += 60 + (elapsed * elapsed) / 40000; // acelera o intervalo conforme passa o tempo (desacelera visualmente)
      if (elapsed >= TOTAL_MS) {
        setDisplayName(chosen.nome);
        setWinner(chosen);
        setHistory((prev) => [{...chosen, drawnAt: new Date().toISOString()}, ...prev]);
        setSpinning(false);
        // Confete simples via emoji ou alert
        return;
      }
      const rand = candidates[Math.floor(rng() * candidates.length)];
      setDisplayName(rand.nome);
      const nextDelay = Math.max(60, Math.min(280, 60 + (elapsed / TOTAL_MS) * 250));
      setTimeout(tick, nextDelay);
    };
    setDisplayName(candidates[Math.floor(rng() * candidates.length)].nome);
    setTimeout(tick, 80);
  };

  const ORIGEM_LIST = React.useMemo(() => {
    const all = [...new Set([...Object.keys(origemCounts), 'sorteio-mba'])];
    all.sort((a, b) => (origemCounts[b] || 0) - (origemCounts[a] || 0));
    return all;
  }, [origemCounts]);

  return (
    <div className="ad-broadcast">
      <header className="ad-broadcast-head">
        <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onBackToOverview}>← Voltar à visão geral</button>
        <h1 className="ad-broadcast-title">Roleta do sorteio</h1>
        <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onLogout}>Sair</button>
      </header>

      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">Configurar</span>
          <h2 className="ad-widget-title">Base do sorteio</h2>
        </header>
        <div className="ad-bc-section">
          <p className="ad-bc-section-title">Origem dos inscritos:</p>
          <select
            value={origem}
            onChange={(e) => { setOrigem(e.target.value); setWinner(null); setDisplayName('—'); }}
            disabled={spinning || loading}
            style={{width: '100%', padding: 12, background: 'rgba(247,245,242,0.05)', border: '1px solid rgba(247,245,242,0.18)', color: 'var(--offwhite)', fontSize: 14}}
          >
            {ORIGEM_LIST.map((o) => (
              <option key={o} value={o}>
                {(ORIGEM_LABELS[o] || o)} ({origemCounts[o] || 0} cadastros)
              </option>
            ))}
          </select>
        </div>
        <div className="ad-bc-section">
          <label className={'ad-bc-check' + (excludeUnsub ? ' is-on' : '')}>
            <input type="checkbox" checked={excludeUnsub} onChange={(e) => setExcludeUnsub(e.target.checked)} disabled={spinning} />
            <span>Excluir descadastrados</span>
          </label>
          <label className={'ad-bc-check' + (excludeBounce ? ' is-on' : '')} style={{marginLeft: 12}}>
            <input type="checkbox" checked={excludeBounce} onChange={(e) => setExcludeBounce(e.target.checked)} disabled={spinning} />
            <span>Excluir bounces de e-mail</span>
          </label>
        </div>
        <p className="ad-bc-hint">
          {loading ? 'Carregando base de leads…'
            : error ? <span style={{color: '#d97757'}}>Erro: {error}</span>
            : <><strong>{candidates.length}</strong> candidatos elegíveis na origem <strong>{ORIGEM_LABELS[origem] || origem}</strong> (sem duplicatas por e-mail).</>}
        </p>
      </section>

      {/* Roleta */}
      <section className="ad-widget ad-sorteio-roleta">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow" style={{color: '#d97757'}}>Sorteio ao vivo</span>
          <h2 className="ad-widget-title">A roleta</h2>
        </header>

        <div className="ad-sorteio-stage">
          <div className={'ad-sorteio-name' + (spinning ? ' is-spinning' : '') + (winner ? ' is-winner' : '')}>
            {displayName}
          </div>
          {winner && (
            <div className="ad-sorteio-meta">
              {(winner.cidade || winner.estado) && <p>📍 {winner.cidade}{winner.estado ? ` · ${winner.estado}` : ''}</p>}
            </div>
          )}
        </div>

        <div className="ad-sorteio-actions">
          <button
            className="ad-btn ad-btn-primary ad-btn-lg"
            style={{background: '#d97757', borderColor: '#d97757', minWidth: 220}}
            disabled={spinning || loading || candidates.length === 0}
            onClick={spin}
          >
            {spinning ? 'Sorteando…' : winner ? '↻ Sortear de novo' : '▶ Girar roleta'}
          </button>
          {winner && !spinning && (
            <button
              className="ad-btn ad-btn-ghost ad-btn-lg"
              onClick={() => { setWinner(null); setDisplayName('—'); }}
            >
              Limpar resultado
            </button>
          )}
        </div>
      </section>

      {/* Histórico desta sessão */}
      {history.length > 0 && (
        <section className="ad-widget">
          <header className="ad-widget-head">
            <span className="ad-widget-eyebrow">Sorteios desta sessão</span>
            <h2 className="ad-widget-title">Histórico</h2>
          </header>
          <ul style={{listStyle: 'none', padding: 0, margin: 0}}>
            {history.map((h, i) => (
              <li key={i} style={{padding: '12px 0', borderBottom: i < history.length - 1 ? '1px solid rgba(247,245,242,0.08)' : 'none'}}>
                <p style={{margin: 0, fontSize: 16, color: 'var(--offwhite)'}}>
                  <strong>{h.nome}</strong>
                  {(h.cidade || h.estado) && <span style={{color: 'rgba(247,245,242,0.6)', fontSize: 13}}> · {h.cidade}{h.estado ? `/${h.estado}` : ''}</span>}
                </p>
                <p style={{margin: '4px 0 0', fontSize: 11, color: 'rgba(247,245,242,0.45)', fontFamily: 'monospace'}}>
                  {fmtDate(h.drawnAt)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

/* ============================================================
   MENTORIA PANEL — config da sala de transmissão + inscritos
   ============================================================ */
// Editor de uma aula individual no cronograma da Mentoria.
// Mostra os dados basicos (numero, tipo, data, titulo, gravacao) em uma
// linha, e os "Materiais exclusivos" expansiveis embaixo. Cada material:
// {tipo: 'pdf'|'video'|'word'|'quiz'|'link', titulo, url}.
const MATERIAL_TIPOS = [
  {id: 'pdf',   label: 'PDF',   icon: '📄', color: '#d97757'},
  {id: 'video', label: 'Vídeo', icon: '▶',  color: '#B89579'},
  {id: 'word',  label: 'Word',  icon: '📝', color: '#5b8caf'},
  {id: 'quiz',  label: 'Quiz',  icon: '🧠', color: '#819470'},
  {id: 'link',  label: 'Link',  icon: '🔗', color: 'rgba(247,245,242,0.55)'},
];
const tipoMeta = (id) => MATERIAL_TIPOS.find((t) => t.id === id) || MATERIAL_TIPOS[4];

const AulaEditor = ({aula, idx, busy, onChange, onSave}) => {
  const hoje = new Date().toISOString().slice(0, 10);
  const isPast = aula.data < hoje;
  const hasRecording = !!(aula.recordingLink && String(aula.recordingLink).trim());
  const materiais = Array.isArray(aula.materiais) ? aula.materiais : [];
  const [expanded, setExpanded] = React.useState(false);
  const [novoTipo, setNovoTipo] = React.useState('pdf');
  const [novoTitulo, setNovoTitulo] = React.useState('');
  const [novoUrl, setNovoUrl] = React.useState('');

  const addMaterial = () => {
    const titulo = novoTitulo.trim();
    const url = novoUrl.trim();
    if (!titulo || !url) {
      alert('Preencha título e URL do material.');
      return;
    }
    const next = [...materiais, {tipo: novoTipo, titulo, url}];
    onChange({materiais: next});
    setNovoTitulo('');
    setNovoUrl('');
    // Salva imediato pra nao perder se trocar de aula
    onSave({materiais: next});
  };

  const removeMaterial = (i) => {
    const next = materiais.filter((_, k) => k !== i);
    onChange({materiais: next});
    onSave({materiais: next});
  };

  return (
    <div style={{
      background: aula.tipo === 'particular' ? 'rgba(184,149,121,0.06)' : 'rgba(247,245,242,0.03)',
      border: '1px solid rgba(247,245,242,0.10)',
      borderLeft: `3px solid ${hasRecording ? '#819470' : isPast ? '#d97757' : aula.tipo === 'particular' ? '#B89579' : 'rgba(218,189,169,0.5)'}`,
    }}>
      {/* Linha principal · dados basicos */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 60px) minmax(0, 100px) minmax(0, 120px) minmax(0, 1fr) minmax(0, 1.4fr) auto',
        gap: 10,
        alignItems: 'center',
        padding: '14px 16px',
      }}>
        <span style={{fontFamily: 'monospace', fontSize: 13, color: 'var(--sand)', fontWeight: 700}}>
          {String(aula.numero).padStart(2, '0')}
        </span>
        <span style={{
          fontSize: 9, padding: '4px 8px', fontWeight: 700,
          letterSpacing: '0.12em', textTransform: 'uppercase',
          color: aula.tipo === 'particular' ? '#B89579' : '#819470',
          border: `1px solid ${aula.tipo === 'particular' ? '#B89579' : '#819470'}`,
          textAlign: 'center',
        }}>{aula.tipo === 'particular' ? 'Particular' : 'Grupo'}</span>
        <input
          type="date"
          value={aula.data || ''}
          onChange={(e) => onChange({data: e.target.value})}
          style={{background: 'transparent', border: 'none', borderBottom: '1px solid rgba(247,245,242,0.18)', color: 'var(--offwhite)', fontSize: 13, fontFamily: 'monospace', padding: '6px 0'}}
        />
        <input
          type="text"
          value={aula.titulo || ''}
          onChange={(e) => onChange({titulo: e.target.value})}
          placeholder={`Título da aula ${idx + 1}`}
          style={{background: 'transparent', border: 'none', borderBottom: '1px solid rgba(247,245,242,0.18)', color: 'var(--offwhite)', fontSize: 13, padding: '6px 0'}}
        />
        <input
          type="url"
          value={aula.recordingLink || ''}
          onChange={(e) => onChange({recordingLink: e.target.value})}
          placeholder="Link da gravação (cola depois da aula)"
          style={{background: 'transparent', border: 'none', borderBottom: '1px solid rgba(247,245,242,0.18)', color: 'var(--offwhite)', fontSize: 12, fontFamily: 'monospace', padding: '6px 0'}}
        />
        <div style={{display: 'flex', gap: 6}}>
          <button
            type="button"
            className="ad-btn ad-btn-ghost ad-btn-sm"
            disabled={busy}
            onClick={() => onSave()}
          >
            Salvar
          </button>
          <button
            type="button"
            className="ad-btn ad-btn-ghost ad-btn-sm"
            onClick={() => setExpanded((v) => !v)}
            style={{color: materiais.length > 0 ? 'var(--sand)' : 'rgba(247,245,242,0.55)'}}
          >
            {expanded ? '▲' : '▼'} Materiais ({materiais.length})
          </button>
        </div>
      </div>

      {/* Materiais exclusivos · expansivel */}
      {expanded && (
        <div style={{
          borderTop: '1px solid rgba(247,245,242,0.10)',
          padding: '14px 16px',
          background: 'rgba(0,0,0,0.18)',
        }}>
          <p style={{margin: '0 0 12px', fontSize: 11, color: 'rgba(247,245,242,0.55)', letterSpacing: '0.16em', textTransform: 'uppercase', fontWeight: 700}}>
            Materiais exclusivos da aula
          </p>

          {materiais.length > 0 ? (
            <div style={{display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14}}>
              {materiais.map((m, i) => {
                const meta = tipoMeta(m.tipo);
                return (
                  <div key={i} style={{
                    display: 'grid',
                    gridTemplateColumns: '80px 1fr 1.4fr auto',
                    gap: 10,
                    alignItems: 'center',
                    padding: '10px 12px',
                    background: 'rgba(247,245,242,0.03)',
                    border: '1px solid rgba(247,245,242,0.08)',
                  }}>
                    <span style={{
                      fontSize: 10, padding: '4px 8px', fontWeight: 700,
                      letterSpacing: '0.12em', textTransform: 'uppercase',
                      color: meta.color, border: `1px solid ${meta.color}`,
                      textAlign: 'center',
                    }}>{meta.icon} {meta.label}</span>
                    <span style={{fontSize: 13, color: 'var(--offwhite)'}}>{m.titulo}</span>
                    <a href={m.url} target="_blank" rel="noreferrer" style={{
                      fontSize: 11, fontFamily: 'monospace', color: 'rgba(247,245,242,0.5)',
                      textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap',
                    }}>{m.url}</a>
                    <button
                      type="button"
                      className="ad-btn ad-btn-ghost ad-btn-sm"
                      onClick={() => removeMaterial(i)}
                      style={{color: '#d97757', borderColor: 'transparent', background: 'transparent'}}
                      title="Remover material"
                    >⊘</button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p style={{margin: '0 0 14px', fontSize: 12, color: 'rgba(247,245,242,0.45)', fontStyle: 'italic'}}>
              Nenhum material adicionado nesta aula ainda.
            </p>
          )}

          {/* Form pra adicionar novo */}
          <div style={{
            padding: 12,
            background: 'rgba(218,189,169,0.05)',
            border: '1px dashed rgba(218,189,169,0.30)',
          }}>
            <p style={{margin: '0 0 10px', fontSize: 11, color: 'var(--sand)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase'}}>
              Adicionar material
            </p>
            <div style={{display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8}}>
              {MATERIAL_TIPOS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setNovoTipo(t.id)}
                  style={{
                    padding: '8px 12px', fontSize: 11, fontWeight: 700,
                    letterSpacing: '0.10em', textTransform: 'uppercase',
                    background: novoTipo === t.id ? t.color : 'transparent',
                    color: novoTipo === t.id ? '#0F1116' : t.color,
                    border: `1px solid ${t.color}`,
                    cursor: 'pointer',
                  }}>
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={novoTitulo}
              onChange={(e) => setNovoTitulo(e.target.value)}
              placeholder="Título do material (ex.: Apostila Aula 01, Vídeo bônus, Teste prático)"
              style={{width: '100%', boxSizing: 'border-box', background: 'transparent', border: 'none', borderBottom: '1px solid rgba(247,245,242,0.18)', color: 'var(--offwhite)', fontSize: 13, padding: '8px 0', marginBottom: 6}}
            />
            <input
              type="url"
              value={novoUrl}
              onChange={(e) => setNovoUrl(e.target.value)}
              placeholder="URL pública (Google Drive, OneDrive, YouTube, Vimeo, Google Forms…)"
              style={{width: '100%', boxSizing: 'border-box', background: 'transparent', border: 'none', borderBottom: '1px solid rgba(247,245,242,0.18)', color: 'var(--offwhite)', fontSize: 12, fontFamily: 'monospace', padding: '8px 0', marginBottom: 10}}
            />
            <button
              type="button"
              className="ad-btn ad-btn-primary ad-btn-sm"
              onClick={addMaterial}
              disabled={busy || !novoTitulo.trim() || !novoUrl.trim()}
            >
              + Adicionar à aula {String(aula.numero).padStart(2, '0')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const MentoriaPanel = ({onLogout, onBackToOverview, leadsAll, leadsLoading, onReloadLeads}) => {
  const [config, setConfig] = React.useState(null);
  const [loadingCfg, setLoadingCfg] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  const [err, setErr] = React.useState('');
  const [search, setSearch] = React.useState('');

  const loadConfig = React.useCallback(async () => {
    setLoadingCfg(true);
    try {
      const res = await api('/api/mentoria-config');
      setConfig(res.config || {teamsLink: '', horario: '', calendario: '', notes: ''});
    } catch (e) { setErr(e.message); }
    finally { setLoadingCfg(false); }
  }, []);
  React.useEffect(() => { loadConfig(); }, [loadConfig]);

  React.useEffect(() => {
    if (!leadsAll && !leadsLoading && onReloadLeads) onReloadLeads();
  }, [leadsAll, leadsLoading, onReloadLeads]);

  const setField = (k, v) => setConfig((c) => ({...c, [k]: v}));

  const saveConfig = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(''); setErr('');
    try {
      const res = await api('/api/mentoria-config', {
        method: 'POST',
        body: JSON.stringify(config),
      });
      setConfig(res.config);
      setMsg('Configuração salva. Os membros inscritos já estão vendo o novo link.');
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  // Inscritos = leads com mentoria === true, ativos, não deletados.
  // Dedupe por email — uma pessoa pode ter mais de uma aplicação.
  const inscritos = React.useMemo(() => {
    if (!leadsAll) return [];
    const seen = new Set();
    const out = [];
    for (const l of leadsAll) {
      if (l.deletedAt) continue;
      if (!l.mentoria) continue;
      const em = String(l.email || '').trim().toLowerCase();
      if (em && seen.has(em)) continue;
      if (em) seen.add(em);
      out.push(l);
    }
    out.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    return out;
  }, [leadsAll]);

  const filteredInscritos = React.useMemo(() => {
    if (!search.trim()) return inscritos;
    const q = search.trim().toLowerCase();
    return inscritos.filter((l) =>
      String(l.nome || '').toLowerCase().includes(q)
      || String(l.email || '').toLowerCase().includes(q)
      || String(l.cidade || '').toLowerCase().includes(q)
      || String(l.estado || '').toLowerCase().includes(q)
    );
  }, [inscritos, search]);

  const toggleMentoria = async (lead) => {
    if (!confirm(`Tirar ${lead.nome} da Mentoria? O acesso ao Teams vai sumir pra ele(a) na próxima visita à Área de Membros.`)) return;
    try {
      await api('/api/update-status', {
        method: 'POST',
        body: JSON.stringify({id: lead.id, mentoria: false}),
      });
      onReloadLeads && onReloadLeads();
    } catch (e) { alert('Falha: ' + e.message); }
  };

  const [diagEmail, setDiagEmail] = React.useState('');
  const [diagResult, setDiagResult] = React.useState(null);
  const [diagBusy, setDiagBusy] = React.useState(false);

  const runDiag = async () => {
    const em = diagEmail.trim().toLowerCase();
    if (!em) return;
    setDiagBusy(true); setDiagResult(null);
    try {
      const res = await api('/api/mentoria-diag', {
        method: 'POST',
        body: JSON.stringify({email: em}),
      });
      setDiagResult(res);
    } catch (e) { setDiagResult({error: e.message}); }
    finally { setDiagBusy(false); }
  };

  return (
    <div className="ad-broadcast">
      <header className="ad-broadcast-head">
        <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onBackToOverview}>← Voltar à visão geral</button>
        <h1 className="ad-broadcast-title">Mentoria · Turma 01</h1>
        <div style={{display: 'flex', gap: 8}}>
          <a className="ad-btn ad-btn-ghost ad-btn-sm" href="/membros/" target="_blank" rel="noreferrer" style={{borderColor: '#819470', color: '#819470'}}>
            Ver área de membros
          </a>
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onLogout}>Sair</button>
        </div>
      </header>

      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">Sala de transmissão</span>
          <h2 className="ad-widget-title">Microsoft Teams</h2>
        </header>
        <p className="ad-bc-drafts-lead">
          O link e o horário aqui são os que aparecem na Área de Membros pra todos os inscritos da Mentoria. Pode mudar a qualquer momento — atualiza pra todo mundo na hora.
        </p>

        {loadingCfg || !config ? <p className="ad-bc-empty">Carregando…</p> : (
          <form onSubmit={saveConfig}>
            <label className="ad-bc-field">
              <span className="ad-bc-label">Link do Teams</span>
              <input
                type="url"
                value={config.teamsLink}
                onChange={(e) => setField('teamsLink', e.target.value)}
                placeholder="https://teams.microsoft.com/l/meetup-join/..."
                style={{fontFamily: 'monospace'}}
              />
              <span className="ad-bc-hint">Cole o convite de reunião do Teams da turma. Esse é o botão "Entrar no Teams" que cada inscrito vê.</span>
            </label>

            <label className="ad-bc-field">
              <span className="ad-bc-label">Horário dos encontros</span>
              <input
                type="text"
                value={config.horario}
                onChange={(e) => setField('horario', e.target.value)}
                placeholder="Ex.: Terças, 07h30 (horário de Brasília)"
              />
            </label>

            <label className="ad-bc-field">
              <span className="ad-bc-label">Período da turma</span>
              <input
                type="text"
                value={config.calendario}
                onChange={(e) => setField('calendario', e.target.value)}
                placeholder="Ex.: Setembro de 2026 a Setembro de 2027"
              />
            </label>

            <label className="ad-bc-field">
              <span className="ad-bc-label">Observações (opcional)</span>
              <textarea
                value={config.notes}
                onChange={(e) => setField('notes', e.target.value)}
                rows={3}
                placeholder="Recados, lembretes, link da pasta de materiais… (aparece embaixo do card no painel do membro)"
              />
            </label>

            <button className="ad-btn ad-btn-primary ad-btn-lg" type="submit" disabled={busy}>
              {busy ? 'Salvando…' : 'Salvar alterações'}
            </button>
            {msg && <p style={{margin: '14px 0 0', color: '#819470', fontSize: 13}}>{msg}</p>}
            {err && <p style={{margin: '14px 0 0', color: '#d97757', fontSize: 13}}>{err}</p>}
            {config.updatedAt && (
              <p style={{margin: '14px 0 0', color: 'rgba(247,245,242,0.45)', fontSize: 11}}>
                Última atualização: {fmtDate(config.updatedAt)}
              </p>
            )}
          </form>
        )}
      </section>

      {/* Cronograma · cada aula tem dados basicos + recordingLink + materiais
          exclusivos (PDFs, videos, words, quizzes) acessiveis pelos inscritos. */}
      {config && Array.isArray(config.aulas) && (
        <section className="ad-widget">
          <header className="ad-widget-head">
            <span className="ad-widget-eyebrow">Cronograma · {config.aulas.length} aulas</span>
            <h2 className="ad-widget-title">Calendário das aulas + Materiais</h2>
          </header>
          <p className="ad-bc-drafts-lead">
            Cada aula tem data, título, link da gravação (cola depois da aula) e os <strong>materiais exclusivos</strong> que só os inscritos veem na área de membros. Pra cada material, cole um link público (Google Drive, OneDrive, Vimeo, YouTube, Google Forms — qualquer URL).
          </p>
          <div style={{display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14}}>
            {config.aulas.map((aula, idx) => (
              <AulaEditor
                key={idx}
                aula={aula}
                idx={idx}
                busy={busy}
                onChange={(patch) => {
                  const next = [...config.aulas];
                  next[idx] = {...next[idx], ...patch};
                  setConfig((c) => ({...c, aulas: next}));
                }}
                onSave={async (extraPayload) => {
                  try {
                    await api('/api/mentoria-config', {
                      method: 'POST',
                      body: JSON.stringify({
                        action: 'update-aula',
                        aulaIndex: idx,
                        data: aula.data,
                        titulo: aula.titulo,
                        recordingLink: aula.recordingLink,
                        materiais: aula.materiais || [],
                        ...extraPayload,
                      }),
                    });
                    setMsg(`Aula ${aula.numero} salva.`);
                  } catch (e) { setErr(e.message); }
                }}
              />
            ))}
          </div>
          <p className="ad-bc-hint" style={{marginTop: 14}}>
            Borda verde = aula com gravação preenchida. Borda laranja = aula passada sem gravação. Borda dourada = aula particular.
          </p>
        </section>
      )}

      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">Diagnóstico</span>
          <h2 className="ad-widget-title">Por que o aluno não vê desbloqueado?</h2>
        </header>
        <p className="ad-bc-drafts-lead">
          Cola o e-mail do aluno. Vai mostrar (1) todas as aplicações dele no banco, (2) o que o cache de membros tem, e (3) o que a página /membros/ recebe.
        </p>
        <div style={{display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12}}>
          <input
            type="email"
            value={diagEmail}
            onChange={(e) => setDiagEmail(e.target.value)}
            placeholder="email@dominio.com"
            style={{flex: 1, padding: '10px 12px', fontFamily: 'monospace'}}
          />
          <button className="ad-btn ad-btn-primary" onClick={runDiag} disabled={diagBusy || !diagEmail.trim()}>
            {diagBusy ? 'Verificando…' : 'Diagnosticar'}
          </button>
        </div>
        {diagResult && (
          <div style={{background: 'rgba(0,0,0,0.35)', padding: 16, fontFamily: 'monospace', fontSize: 12, color: '#a8d4a8', maxHeight: 480, overflow: 'auto', whiteSpace: 'pre-wrap', border: '1px solid rgba(247,245,242,0.1)'}}>
            {diagResult.error ? (
              <span style={{color: '#d97757'}}>Erro: {diagResult.error}</span>
            ) : (
              <>
                <div style={{color: 'var(--sand)', marginBottom: 8, fontWeight: 700}}>
                  RESUMO PARA "{diagResult.email}":
                </div>
                <div style={{marginBottom: 12, color: '#e0e0e0'}}>
                  • Aplicações encontradas: <strong>{diagResult.leads.length}</strong>{'\n'}
                  • Aplicações com mentoria=true: <strong style={{color: diagResult.leads.some((l) => l.mentoria) ? '#a8d4a8' : '#d97757'}}>{diagResult.leads.filter((l) => l.mentoria).length}</strong>{'\n'}
                  • Cache existe pra esse e-mail? <strong>{diagResult.cacheEntry ? 'sim' : 'não'}</strong>{'\n'}
                  • Cache.mentoria: <strong style={{color: diagResult.cacheEntry && diagResult.cacheEntry.mentoria ? '#a8d4a8' : '#d97757'}}>{diagResult.cacheEntry ? String(!!diagResult.cacheEntry.mentoria) : 'N/A'}</strong>{'\n'}
                  • Lookup final (o que /membros/ recebe): <strong style={{color: diagResult.lookupResult && diagResult.lookupResult.lead && diagResult.lookupResult.lead.mentoria ? '#a8d4a8' : '#d97757'}}>mentoria={diagResult.lookupResult && diagResult.lookupResult.lead ? String(!!diagResult.lookupResult.lead.mentoria) : 'lead não encontrado'}</strong>
                </div>
                <details><summary style={{cursor:'pointer', color: 'var(--sand)'}}>JSON completo</summary>
                  <div style={{marginTop: 8}}>{JSON.stringify(diagResult, null, 2)}</div>
                </details>
              </>
            )}
          </div>
        )}
      </section>

      <section className="ad-widget ad-bc-history">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">Quem tem acesso</span>
          <h2 className="ad-widget-title">Inscritos na Mentoria <small style={{color:'rgba(247,245,242,0.55)'}}>· {inscritos.length} {inscritos.length === 1 ? 'membro' : 'membros'}</small></h2>
        </header>

        <p className="ad-bc-drafts-lead">
          Pra adicionar um novo inscrito, vai em <strong>Ver aplicações</strong>, abre o detalhe do lead e clica em <em>"Mentoria Experience"</em> (12 aulas em grupo) ou <em>"Mentoria Executive"</em> (12 em grupo + 2 particulares). Pra tirar, use o botão da linha.
        </p>

        <div className="ad-cold-search">
          <input
            type="search"
            placeholder="Buscar por nome, e-mail, cidade…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onReloadLeads} disabled={leadsLoading}>
            {leadsLoading ? 'Atualizando…' : '↻ Atualizar'}
          </button>
        </div>

        {leadsLoading && !leadsAll ? <p className="ad-bc-empty">Carregando inscritos…</p>
          : filteredInscritos.length === 0 ? (
            <p className="ad-bc-empty">
              {inscritos.length === 0
                ? 'Nenhum inscrito ainda. Vai em Ver aplicações → abre um lead → "Mentoria Experience" ou "Mentoria Executive".'
                : 'Nenhum inscrito bate com a busca.'}
            </p>
          ) : (
            <table className="ad-bc-history-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Modalidade</th>
                  <th>E-mail</th>
                  <th>WhatsApp</th>
                  <th>Cidade</th>
                  <th>Inscrição</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filteredInscritos.map((l) => (
                  <tr key={l.id}>
                    <td><strong>{l.nome || '—'}</strong></td>
                    <td>
                      <span style={{
                        fontSize: 10, padding: '3px 8px', fontWeight: 700,
                        letterSpacing: '0.12em', textTransform: 'uppercase',
                        background: l.mentoriaModalidade === 'executive' ? 'rgba(184,149,121,0.22)' : 'rgba(129,148,112,0.18)',
                        color: l.mentoriaModalidade === 'executive' ? '#B89579' : '#819470',
                      }}>{l.mentoriaModalidade === 'executive' ? 'Executive' : 'Experience'}</span>
                    </td>
                    <td className="ad-bc-history-subject">{l.email}</td>
                    <td>{l.whatsapp || <span style={{color:'rgba(247,245,242,0.35)'}}>—</span>}</td>
                    <td>{l.cidade}{l.estado ? `/${l.estado}` : ''}</td>
                    <td style={{fontSize: 11, color: 'rgba(247,245,242,0.55)'}}>
                      {l.mentoriaAt ? fmtDate(l.mentoriaAt) : '—'}
                    </td>
                    <td style={{textAlign:'right', whiteSpace:'nowrap'}}>
                      <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => toggleMentoria(l)} style={{color: '#d97757'}}>
                        Tirar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>
    </div>
  );
};

/* ============================================================
   BROADCAST PANEL — disparo de e-mail pros leads
   ============================================================ */

// Templates de materiais (rascunhos prontos). Pra cada material publicado,
// um e-mail pré-formatado que convida quem AINDA NÃO baixou a pegar.
// Quando você publicar um novo material, basta adicionar uma entrada aqui
// e ele já aparece na lista de rascunhos disponíveis.
const MATERIAL_BROADCASTS = [
  {
    origem: 'reforma-tributaria',
    nome: 'Reforma Tributária nos Condomínios',
    eyebrow: 'Guia gratuito · Reforma Tributária',
    titulo: 'Um guia gratuito para entender a Reforma Tributária no seu condomínio.',
    desc: 'Preparei um material prático em PDF para síndicos, administradoras, contadores e conselheiros. O que muda na prática, o que já está valendo e o que ainda depende de regulamentação. Sem juridiquês, com o que você precisa saber antes da próxima assembleia.',
    landingPath: '/reforma-tributaria/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'copa-condominio',
    nome: 'Copa do Mundo no Condomínio',
    eyebrow: 'Guia gratuito · Copa do Mundo',
    titulo: 'Um guia gratuito para atravessar a Copa sem crise no condomínio.',
    desc: 'Preparei um material prático em PDF para síndicos e administradoras. As 50 confusões mais comuns durante os jogos — de bandeira na fachada a churrasco lotado, de barulho tarde da noite ao fiscal do grupo — com base legal, matriz jurídica, kit de comunicados prontos, plano de ação em 7 marcos e checklists operacionais.',
    landingPath: '/copa-condominio/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'reputacao-sindico',
    nome: 'Reputação do Síndico',
    eyebrow: 'Guia gratuito · Reputação do síndico',
    titulo: 'Um guia gratuito para proteger sua reputação como síndico.',
    desc: 'Preparei um material prático em PDF para síndicos que querem crescer na carreira sem perder autoridade, credibilidade e mercado. 18 capítulos sobre o que corrói a reputação (comunicação, registro, WhatsApp, prestação de contas, conselho, favorecimento) com 5 testes diagnósticos, diagnóstico completo de risco e plano de ação de 30 dias.',
    landingPath: '/reputacao-sindico/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'lgpd',
    nome: 'LGPD em Condomínios',
    eyebrow: 'Guia gratuito · LGPD em condomínios',
    titulo: 'LGPD. O manual de quem vive a Sindicatura.',
    desc: 'Preparei um material prático em PDF para síndicos, administradoras e conselheiros. 16 capítulos e 25 falhas mapeadas em cinco áreas críticas — cadastro, portaria, câmeras, comunicação e fornecedor. Sem juridiquês, com o que você precisa olhar, cobrar e documentar antes que o vazamento bata na porta da assembleia.',
    landingPath: '/lgpd/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'carregadores',
    nome: 'Carregadores elétricos em condomínios',
    eyebrow: 'Volume 21 · Guia prático',
    titulo: 'Carregador: O que o síndico precisa saber antes de aprovar.',
    desc: 'O carro elétrico chegou na garagem e veio com pressa. 27 capítulos + 4 modelos prontos sobre marco regulatório (NBR 17019, NBR 5410, IEC 61851-1, LIGABOM 029/2025), aprovação interna, fluxo de assembleia, checklist e termo de responsabilidade.',
    landingPath: '/carregadores/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'terceirizados',
    nome: 'Terceirizados em Condomínios',
    eyebrow: 'Volume 20 · Guia prático',
    titulo: 'O que ninguém fiscaliza até dar problema.',
    desc: 'Um guia prático pra o síndico evitar passivo trabalhista, falha contratual, acidente e desvio de função. 30 capítulos sobre risco, contrato, fiscalização, jornada, LGPD — mais 4 bônus práticos.',
    landingPath: '/terceirizados/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'saude-mental',
    nome: 'Saúde Mental do Síndico',
    eyebrow: 'Volume 09 · Guia editorial',
    titulo: 'A profissão que todo mundo cobra mas poucos compreendem.',
    desc: 'Um guia sobre o custo emocional invisível da profissão, com 10 capítulos, autoavaliação com +50 itens e plano de ação de 30 dias.',
    landingPath: '/saude-mental/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'gestao-sob-ataque',
    nome: 'Gestão sob Ataque',
    eyebrow: 'Volume 07 · Guia editorial',
    titulo: 'Quando a oposição saudável vira sabotagem.',
    desc: '20 capítulos pra atravessar boatos, grupos inflamados e tentativas de destituição. Com 10 modelos prontos de resposta e checklist de proteção da gestão.',
    landingPath: '/gestao-sob-ataque/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'conflitos',
    nome: 'Conflitos absurdos em condomínio',
    eyebrow: 'Volume 08 · Guia editorial',
    titulo: 'O que ninguém te conta sobre conflito no condomínio.',
    desc: 'Os casos mais absurdos de conflito real em condomínio, com método pra desarmar antes de virarem crise.',
    landingPath: '/conflitos/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'nr1',
    nome: 'NR-1 nos Condomínios',
    eyebrow: 'Volume 06 · Guia editorial',
    titulo: 'A norma que mudou o jogo da gestão de pessoas no condomínio.',
    desc: 'Tudo sobre a NR-1 aplicada à realidade condominial. O que muda na prática e como se adequar sem virar refém de auditoria.',
    landingPath: '/nr1/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: '50-frases',
    nome: '50 Frases pra responder sem perder a cabeça',
    eyebrow: 'Volume 05 · Guia editorial',
    titulo: 'As frases certas pra responder no condomínio.',
    desc: '50 respostas prontas para os comentários, cobranças e provocações mais comuns no dia a dia da sindicatura.',
    landingPath: '/50-frases/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'sobrevivencia-whatsapp',
    nome: 'Sobrevivência ao WhatsApp do Condomínio',
    eyebrow: 'Volume 04 · Manual',
    titulo: 'Como sobreviver ao grupo de WhatsApp do condomínio.',
    desc: 'O guia prático pra parar de ser refém do grupo. Comunicação, protocolo e quando responder (ou não).',
    landingPath: '/sobrevivencia-whatsapp/',
    ctaLabel: 'Baixar o manual em PDF',
  },
  {
    origem: 'checklist',
    nome: 'Checklist para Assembleias Condominiais',
    eyebrow: 'Guia gratuito · Checklist de assembleia',
    titulo: 'Um checklist gratuito para conduzir assembleias sem susto.',
    desc: 'Preparei um material prático em PDF para síndicos, gestores e conselheiros. Como convocar, conduzir, apurar votos e lavrar ata do jeito que a lei pede. Sem improviso, com o que você precisa antes de bater o martelo.',
    landingPath: '/checklist/',
    ctaLabel: 'Baixar o checklist em PDF',
  },
  {
    origem: 'ebook-ia',
    nome: 'IA aplicada aos Condomínios',
    eyebrow: 'E-book gratuito · IA em condomínios',
    titulo: 'Um e-book gratuito para usar IA no seu condomínio.',
    desc: 'Preparei um material prático em PDF para síndicos, administradoras e gestores. Como aplicar Inteligência Artificial no dia a dia — comunicação, ata, resposta a morador, análise de balancete. Sem tecniquês, com casos reais e prompts prontos pra copiar e usar.',
    landingPath: '/ebook-ia/',
    ctaLabel: 'Baixar o e-book em PDF',
  },
  {
    origem: 'sindico-profissional',
    nome: 'Síndico Profissional',
    eyebrow: 'E-book gratuito · Síndico profissional',
    titulo: 'Um e-book gratuito para viver da sindicatura profissional.',
    desc: 'Preparei um material prático em PDF para quem quer se profissionalizar como síndico. Como se posicionar, precificar, prospectar condomínio e entregar valor — com método, não improviso. O que ninguém te conta antes de começar.',
    landingPath: '/sindico-profissional/',
    ctaLabel: 'Baixar o e-book em PDF',
  },
  {
    origem: 'bombeiro',
    nome: 'O Bombeiro · Série Arquétipos',
    eyebrow: 'Volume 12 · Série Arquétipos',
    titulo: 'Você vive apagando incêndio?',
    desc: 'Diagnóstico pra síndicos que vivem correndo atrás de problema. Matriz de prioridades, método 30-30-30 e plano de 30 dias.',
    landingPath: '/bombeiro/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'politico',
    nome: 'O Político · Série Arquétipos',
    eyebrow: 'Volume 13 · Série Arquétipos',
    titulo: 'Quer agradar todo mundo? Tem preço.',
    desc: 'Pra síndicos bem-intencionados que estão perdendo autoridade na busca por consenso. Equilibrar ser aprovado e ser respeitado.',
    landingPath: '/politico/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'solitario',
    nome: 'O Solitário · Série Arquétipos',
    eyebrow: 'Volume 14 · Série Arquétipos',
    titulo: 'Você carrega o condomínio sozinho?',
    desc: 'Pra síndicos dedicados que viraram o gargalo da gestão. Delegação, processo e fim do modo herói.',
    landingPath: '/solitario/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'burocrata',
    nome: 'O Burocrata · Série Arquétipos',
    eyebrow: 'Volume 15 · Série Arquétipos',
    titulo: 'Você informa, mas não conecta?',
    desc: 'Pra síndicos organizados que escrevem comunicado impecável e ninguém lê. Transforme informação em conexão.',
    landingPath: '/burocrata/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'estrategista',
    nome: 'O Estrategista · Série Arquétipos',
    eyebrow: 'Volume 16 · Série Arquétipos',
    titulo: 'Os bastidores das gestões que viram referência.',
    desc: 'Pra quem já opera em modo estratégico e quer sustentar esse jeito de trabalhar. Visão dos 5 horizontes e plano de 12 meses.',
    landingPath: '/estrategista/',
    ctaLabel: 'Baixar o guia em PDF',
  },
  {
    origem: 'sargento',
    nome: 'O Sargento · Série Arquétipos',
    eyebrow: 'Volume 17 · Série Arquétipos',
    titulo: 'Obedecido ou seguido?',
    desc: 'Pra síndicos firmes que confundem autoridade com medo. 10 sinais de alerta e os 5 pilares da autoridade verdadeira.',
    landingPath: '/sargento/',
    ctaLabel: 'Baixar o guia em PDF',
  },
];

// Rodape padrao usado por TODOS os rascunhos de disparo. Qualquer
// rascunho novo deve interpolar ${DRAFT_FOOTER_HTML} no final do
// <table> do corpo, antes do fechamento. Os links sao:
//   - bastidoresdasindicatura.com.br (recebimento)
//   - {{unsubscribe_url}} (reduzir/descadastrar — backend troca por
//     URL unica assinada por destinatario)
//   - /politica-de-privacidade/ (politica)
const DRAFT_FOOTER_HTML = `<tr><td style="padding:20px 40px;border-top:1px solid #E8E2D8;background:#FBF8F2">
        <p style="margin:0 0 8px;font-size:11px;line-height:1.6;color:#8a8881;text-align:center">
          Você está recebendo este material por estar cadastrado em <a href="https://bastidoresdasindicatura.com.br" style="color:#B89579">bastidoresdasindicatura.com.br</a>.
        </p>
        <p style="margin:0 0 8px;font-size:11px;line-height:1.6;color:#8a8881;text-align:center">
          Está recebendo e-mails demais? Você pode <a href="{{unsubscribe_url}}" style="color:#B89579">reduzir a frequência ou se descadastrar</a> a qualquer momento.
        </p>
        <p style="margin:0;font-size:10px;line-height:1.6;color:#8a8881;text-align:center;letter-spacing:.06em">
          <a href="https://bastidoresdasindicatura.com.br/politica-de-privacidade/" style="color:#B89579">Política de Privacidade</a>
        </p>
      </td></tr>`;

// Constrói o HTML do e-mail pra um material, com a identidade da marca.
function buildMaterialHtml(m) {
  const url = `https://bastidoresdasindicatura.com.br${m.landingPath}`;
  return `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;letter-spacing:-.01em">Bastidores da Sindicatura</p>
        <p style="margin:6px 0 0;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#B89579;font-weight:600">por Juliana Moreira</p>
      </td></tr>
      <tr><td style="padding:40px">
        <p style="margin:0 0 8px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">${m.eyebrow}</p>
        <h1 style="font-family:'Bodoni Moda',Georgia,serif;font-weight:400;font-size:32px;line-height:1.1;margin:0 0 18px;color:#1A1C29">Olá, {{nome}}.</h1>
        <p style="font-size:18px;line-height:1.4;color:#1A1C29;margin:0 0 18px;font-family:'Bodoni Moda',Georgia,serif;font-style:italic">${m.titulo}</p>
        <p style="font-size:15px;line-height:1.6;color:#1A1C29;margin:0 0 28px">${m.desc}</p>
        <p style="text-align:center;margin:0 0 32px">
          <a href="${url}" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:16px 28px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">${m.ctaLabel}</a>
        </p>
        <hr style="border:none;border-top:1px dashed #E8E2D8;margin:24px 0">
        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:18px;color:#1A1C29;margin:0 0 8px">P.S.</p>
        <p style="font-size:14px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          Se quiser ir além dos materiais, conheça a <strong>Mentoria Bastidores da Sindicatura.</strong> Turma 01 começa em setembro de 2026, com vagas limitadas.
        </p>
        <p style="margin:0 0 8px">
          <a href="https://bastidoresdasindicatura.com.br/#vagas" style="color:#B89579;font-weight:600">Conhecer a Mentoria</a>
        </p>
        <div style="margin-top:28px;padding-top:24px;border-top:1px solid #E8E2D8">
          <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29">Juliana Moreira</p>
          <p style="margin:6px 0 0;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#8a8881;font-weight:600">CEO Sindicompany · Condo Academy</p>
          <p style="margin:12px 0 0;font-size:12px;line-height:1.7;color:#8a8881">
            <a href="https://instagram.com/dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">Instagram @dicadajumoreira</a><br>
            <a href="https://youtube.com/@dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">YouTube @dicadajumoreira</a>
          </p>
        </div>
      </td></tr>
      ${DRAFT_FOOTER_HTML}
    </table>
  </td></tr>
</table>`;
}

const MBA_DEFAULT_SUBJECT = 'Uma bolsa integral do MBA Executivo IBMEC vai ser sorteada no sábado.';
const MBA_DEFAULT_HTML = `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;letter-spacing:-.01em">Bastidores da Sindicatura</p>
        <p style="margin:6px 0 0;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#B89579;font-weight:600">por Juliana Moreira</p>
      </td></tr>
      <tr><td style="padding:40px">
        <p style="margin:0 0 6px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">Concurso · Patrocínio Condo Academy</p>
        <h1 style="font-family:'Bodoni Moda',Georgia,serif;font-weight:400;font-size:34px;line-height:1.05;margin:0 0 18px;color:#1A1C29">Olá, {{nome}}.</h1>
        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          Tenho uma notícia importante e o tempo é curto.
        </p>
        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          A <strong>Condo Academy</strong>, em parceria com a <strong>IBMEC</strong>, vai sortear <strong>uma bolsa integral de 100%</strong> do MBA Executivo em Gestão Condominial. 360 horas de aula, 12 meses, certificação IBMEC.
        </p>
        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:22px 0;background:#FBF8F2;border-left:3px solid #B89579">
          <tr><td style="padding:18px 22px">
            <p style="margin:0 0 8px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">Inscrições até</p>
            <p style="margin:0 0 16px;font-family:'Bodoni Moda',Georgia,serif;font-size:24px;color:#1A1C29">12 de junho de 2026</p>
            <p style="margin:0 0 8px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">Sorteio · ao vivo</p>
            <p style="margin:0 0 4px;font-family:'Bodoni Moda',Georgia,serif;font-size:24px;color:#1A1C29">Sábado, 13 de junho · 12h</p>
            <p style="margin:0;font-size:13px;color:#1A1C29">No Instagram <a href="https://instagram.com/dicadajumoreira" style="color:#B89579;font-weight:600;text-decoration:none">@dicadajumoreira</a></p>
          </td></tr>
        </table>
        <p style="text-align:center;margin:0 0 12px">
          <a href="https://bastidoresdasindicatura.com.br/mba/" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:16px 28px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">Quero concorrer à bolsa</a>
        </p>
        <p style="text-align:center;font-size:11px;line-height:1.5;color:#8a8881;margin:0 0 28px">
          Ao se inscrever você aceita o <a href="https://bastidoresdasindicatura.com.br/regulamento-mba/" style="color:#B89579">regulamento do sorteio</a> e a <a href="https://bastidoresdasindicatura.com.br/politica-de-privacidade/" style="color:#B89579">política de privacidade</a>.
        </p>
        <p style="font-size:14px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          A inscrição leva 2 minutos. A turma começa semana que vem.
        </p>
        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:16px;color:#B89579;margin:24px 0 0">
          Boa sorte.
        </p>
        <div style="margin-top:32px;padding-top:24px;border-top:1px solid #E8E2D8">
          <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29">Juliana Moreira</p>
          <p style="margin:6px 0 0;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#8a8881;font-weight:600">CEO Sindicompany · Condo Academy</p>
          <p style="margin:12px 0 0;font-size:12px;line-height:1.7;color:#8a8881">
            <a href="https://instagram.com/dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">Instagram @dicadajumoreira</a><br>
            <a href="https://youtube.com/@dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">YouTube @dicadajumoreira</a>
          </p>
        </div>
      </td></tr>
      ${DRAFT_FOOTER_HTML}
    </table>
  </td></tr>
</table>`;

// Rascunho de últimas horas — pra disparar nas horas finais antes do
// encerramento das inscrições. Tem 2 CTAs: 'Quero saber mais sobre o
// MBA' (abre o PDF de apresentação) e 'Quero me inscrever' (vai pra
// /mba/).
const MBA_LAST_HOURS_SUBJECT = 'Faltam poucas horas: bolsa integral do MBA Executivo IBMEC encerra hoje.';
const MBA_LAST_HOURS_HTML = `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;letter-spacing:-.01em">Bastidores da Sindicatura</p>
        <p style="margin:6px 0 0;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#B89579;font-weight:600">por Juliana Moreira</p>
      </td></tr>
      <tr><td style="padding:40px">
        <p style="margin:0 0 6px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#d97757;font-weight:700">Últimas horas · Inscrições encerram hoje</p>
        <h1 style="font-family:'Bodoni Moda',Georgia,serif;font-weight:400;font-size:34px;line-height:1.05;margin:0 0 18px;color:#1A1C29">{{nome}}, o tempo tá <em>acabando.</em></h1>
        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          Faltam <strong>poucas horas</strong> pro encerramento das inscrições do sorteio da <strong>bolsa integral do MBA Executivo em Gestão Condominial</strong>, com certificação <strong>IBMEC</strong> e patrocínio da <strong>Condo Academy</strong>.
        </p>
        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          360 horas de formação. 12 meses. 6 módulos. Uma certificação que abre porta.
        </p>
        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:22px 0;background:#FBF8F2;border-left:3px solid #d97757">
          <tr><td style="padding:18px 22px">
            <p style="margin:0 0 8px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#d97757;font-weight:700">Encerramento das inscrições</p>
            <p style="margin:0 0 16px;font-family:'Bodoni Moda',Georgia,serif;font-size:22px;color:#1A1C29">Hoje · 12 de junho · 23h59</p>
            <p style="margin:0 0 8px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">Sorteio · ao vivo</p>
            <p style="margin:0 0 4px;font-family:'Bodoni Moda',Georgia,serif;font-size:22px;color:#1A1C29">Sábado, 13 de junho · 12h</p>
            <p style="margin:0;font-size:13px;color:#1A1C29">No Instagram <a href="https://instagram.com/dicadajumoreira" style="color:#B89579;font-weight:600;text-decoration:none">@dicadajumoreira</a></p>
          </td></tr>
        </table>

        <p style="text-align:center;margin:0 0 12px">
          <a href="https://bastidoresdasindicatura.com.br/mba/" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:16px 28px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">Quero me inscrever</a>
        </p>
        <p style="text-align:center;margin:0 0 12px">
          <a href="https://bastidoresdasindicatura.com.br/mba/material.pdf" style="display:inline-block;background:transparent;color:#1A1C29;border:1px solid #1A1C29;padding:15px 27px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">Quero saber mais sobre o MBA</a>
        </p>
        <p style="text-align:center;font-size:11px;line-height:1.5;color:#8a8881;margin:0 0 28px">
          Ao se inscrever você aceita o <a href="https://bastidoresdasindicatura.com.br/regulamento-mba/" style="color:#B89579">regulamento do sorteio</a> e a <a href="https://bastidoresdasindicatura.com.br/politica-de-privacidade/" style="color:#B89579">política de privacidade</a>.
        </p>

        <p style="font-size:14px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          O material em PDF mostra a grade completa, os 6 módulos, o corpo docente, a comunidade e o investimento. Pra você decidir com clareza.
        </p>

        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:18px;color:#d97757;margin:24px 0 0;text-align:center">
          Depois das 23h59 de hoje, fica pra próxima turma.
        </p>

        <div style="margin-top:32px;padding-top:24px;border-top:1px solid #E8E2D8">
          <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29">Juliana Moreira</p>
          <p style="margin:6px 0 0;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#8a8881;font-weight:600">CEO Sindicompany · Condo Academy</p>
          <p style="margin:12px 0 0;font-size:12px;line-height:1.7;color:#8a8881">
            <a href="https://instagram.com/dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">Instagram @dicadajumoreira</a><br>
            <a href="https://youtube.com/@dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">YouTube @dicadajumoreira</a>
          </p>
        </div>
      </td></tr>
      ${DRAFT_FOOTER_HTML}
    </table>
  </td></tr>
</table>`;

// Rascunho 'ÚLTIMA CHANCE' — pra disparar nas horas finais (~19h30 do
// dia 12/06, ~4h antes do encerramento). Tom mais imperativo, urgência
// no relógio, dois CTAs (PDF + inscrição).
const MBA_FINAL_CHANCE_SUBJECT = 'ÚLTIMA CHANCE: o sorteio da bolsa do MBA encerra em poucas horas.';
const MBA_FINAL_CHANCE_HTML = `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;letter-spacing:-.01em">Bastidores da Sindicatura</p>
        <p style="margin:6px 0 0;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#B89579;font-weight:600">por Juliana Moreira</p>
      </td></tr>
      <tr><td style="padding:40px">
        <p style="margin:0 0 6px;font-size:12px;letter-spacing:.28em;text-transform:uppercase;color:#d97757;font-weight:800">Última chance · 23h59</p>
        <h1 style="font-family:'Bodoni Moda',Georgia,serif;font-weight:400;font-size:36px;line-height:1.02;margin:0 0 18px;color:#1A1C29">{{nome}}, é <em>agora</em><br>ou na próxima turma.</h1>

        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          As inscrições do sorteio da <strong>bolsa integral do MBA Executivo em Gestão Condominial</strong> encerram <strong>HOJE às 23h59</strong>. Patrocínio Condo Academy, certificação IBMEC.
        </p>

        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:18px 0 26px;background:#1A1C29;color:#F7F5F2">
          <tr><td style="padding:22px 24px;text-align:center">
            <p style="margin:0 0 6px;font-size:10px;letter-spacing:.32em;text-transform:uppercase;color:#DABDA9;font-weight:700">Restam apenas</p>
            <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-size:30px;line-height:1.1;color:#F7F5F2">Algumas horas</p>
            <p style="margin:8px 0 0;font-size:12px;color:#DABDA9">Inscrições até 23h59 · sorteio amanhã às 12h ao vivo no <a href="https://instagram.com/dicadajumoreira" style="color:#DABDA9;text-decoration:underline">@dicadajumoreira</a></p>
          </td></tr>
        </table>

        <p style="text-align:center;margin:0 0 12px">
          <a href="https://bastidoresdasindicatura.com.br/mba/" style="display:inline-block;background:#d97757;color:#F7F5F2;padding:18px 32px;text-decoration:none;font-size:14px;font-weight:800;letter-spacing:.22em;text-transform:uppercase">INSCREVA-SE JÁ</a>
        </p>
        <p style="text-align:center;margin:0 0 12px">
          <a href="https://bastidoresdasindicatura.com.br/mba/material.pdf" style="display:inline-block;background:transparent;color:#1A1C29;border:1px solid #1A1C29;padding:15px 27px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">Quero saber mais sobre o MBA</a>
        </p>
        <p style="text-align:center;font-size:11px;line-height:1.5;color:#8a8881;margin:0 0 28px">
          Ao se inscrever você aceita o <a href="https://bastidoresdasindicatura.com.br/regulamento-mba/" style="color:#B89579">regulamento do sorteio</a> e a <a href="https://bastidoresdasindicatura.com.br/politica-de-privacidade/" style="color:#B89579">política de privacidade</a>.
        </p>

        <p style="font-size:14px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          A inscrição leva 2 minutos. Quem entrar agora, concorre. Quem deixar pra amanhã, espera a próxima turma.
        </p>

        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:18px;color:#d97757;margin:24px 0 0;text-align:center">
          O relógio não volta.
        </p>

        <div style="margin-top:32px;padding-top:24px;border-top:1px solid #E8E2D8">
          <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29">Juliana Moreira</p>
          <p style="margin:6px 0 0;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#8a8881;font-weight:600">CEO Sindicompany · Condo Academy</p>
          <p style="margin:12px 0 0;font-size:12px;line-height:1.7;color:#8a8881">
            <a href="https://instagram.com/dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">Instagram @dicadajumoreira</a><br>
            <a href="https://youtube.com/@dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">YouTube @dicadajumoreira</a>
          </p>
        </div>
      </td></tr>
      ${DRAFT_FOOTER_HTML}
    </table>
  </td></tr>
</table>`;

// Convite pra Área de Membros — pra disparar pros leads quentes que já
// têm acesso. Apresenta a área, lista os tipos de material e instrui
// como criar a senha.
const MEMBROS_INVITE_SUBJECT = 'Sua biblioteca cresceu · 4 guias novos na Área de Membros (Reforma Tributária, LGPD, Copa e Reputação)';
const MEMBROS_INVITE_HTML = `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;letter-spacing:-.01em">Bastidores da Sindicatura</p>
        <p style="margin:6px 0 0;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#B89579;font-weight:600">Área de Membros · Novidade</p>
      </td></tr>
      <tr><td style="padding:40px">
        <p style="margin:0 0 6px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">Acesso exclusivo</p>
        <h1 style="font-family:'Bodoni Moda',Georgia,serif;font-weight:400;font-size:34px;line-height:1.05;margin:0 0 18px;color:#1A1C29">{{nome}}, sua <em>biblioteca</em> tá pronta.</h1>

        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          A <strong>Área de Membros</strong> do Bastidores acabou de crescer. Chegaram <strong>4 guias novos</strong> — Reforma Tributária (Vol. 23), LGPD (Vol. 22), Copa do Mundo no Condomínio (Vol. 18) e Reputação do Síndico (Vol. 10) — reunidos com toda a biblioteca que já publicamos.
        </p>

        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:22px 0;background:#FBF8F2;border-left:3px solid #B89579">
          <tr><td style="padding:18px 22px">
            <p style="margin:0 0 10px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">O que tem dentro</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Novidades</strong> · Reforma Tributária (Vol. 23), LGPD (Vol. 22), Copa do Mundo no Condomínio (Vol. 18), Reputação do Síndico (Vol. 10)</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Guias editoriais</strong> · Carregadores elétricos, Terceirizados, Saúde Mental, Conflitos, Gestão sob Ataque, NR-1, 50 Frases</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>E-books</strong> · Síndico Profissional, IA em Condomínios</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Manuais e checklists</strong> · WhatsApp do condomínio, Organização de assembleia</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Quiz de arquétipos</strong> · Descubra em 2 minutos que tipo de síndico você é</p>
            <p style="margin:0 0 0;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Série Arquétipos</strong> · Bombeiro, Político, Solitário, Burocrata, Estrategista, Sargento (libera depois do quiz)</p>
          </td></tr>
        </table>

        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 24px">
          São <strong>22 materiais</strong> reunidos num só painel, com filtros por categoria e download direto em PDF.
        </p>

        <p style="text-align:center;margin:0 0 12px">
          <a href="https://bastidoresdasindicatura.com.br/membros/" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:16px 32px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">Acessar minha biblioteca</a>
        </p>
        <p style="text-align:center;font-size:12px;line-height:1.6;color:#8a8881;margin:0 0 28px">
          Use o e-mail <strong>{{email}}</strong> e clique em "Criar minha senha" no primeiro acesso.
        </p>

        <hr style="border:none;border-top:1px dashed #E8E2D8;margin:24px 0">
        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:18px;color:#1A1C29;margin:0 0 8px">Como funciona o primeiro acesso</p>
        <ol style="margin:0 0 16px;padding-left:20px;font-size:14px;line-height:1.7;color:#1A1C29">
          <li>Abre <a href="https://bastidoresdasindicatura.com.br/membros/" style="color:#B89579">bastidoresdasindicatura.com.br/membros/</a></li>
          <li>Clica em "Criar / esqueci minha senha"</li>
          <li>Informa este e-mail e recebe um link de criação na hora</li>
          <li>Escolhe uma senha (mínimo de 6 caracteres)</li>
          <li>Pronto: já está dentro, com tudo no painel</li>
        </ol>

        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:18px;color:#B89579;margin:24px 0 0;text-align:center">
          A biblioteca é sua. Use sem pressa.
        </p>

        <div style="margin-top:32px;padding-top:24px;border-top:1px solid #E8E2D8">
          <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29">Juliana Moreira</p>
          <p style="margin:6px 0 0;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#8a8881;font-weight:600">CEO Sindicompany · Condo Academy</p>
          <p style="margin:12px 0 0;font-size:12px;line-height:1.7;color:#8a8881">
            <a href="https://instagram.com/dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">Instagram @dicadajumoreira</a><br>
            <a href="https://youtube.com/@dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">YouTube @dicadajumoreira</a>
          </p>
        </div>
      </td></tr>
      ${DRAFT_FOOTER_HTML}
    </table>
  </td></tr>
</table>`;

// Rascunho da Mentoria Bastidores da Sindicatura · convite pra APLICACAO
// (nao venda). Este e-mail nao mostra preco nem link Stripe — leva pro
// formulario de aplicacao na home (/#contato). Publico amplo: qualquer
// sindico (morador, profissional, gestor, conselheiro). O filtro
// sugerido exclui apenas quem ja comprou (mentoria-paga).
const MENTORIA_INVITE_SUBJECT = 'Turma 01 · Mentoria Bastidores da Sindicatura · aplicações abertas';
const MENTORIA_INVITE_HTML = `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;letter-spacing:-.01em">Bastidores da Sindicatura</p>
        <p style="margin:6px 0 0;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#B89579;font-weight:600">Mentoria · Turma 01 · 2026</p>
      </td></tr>
      <tr><td style="padding:40px">
        <p style="margin:0 0 6px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">Aplicações abertas</p>
        <h1 style="font-family:'Bodoni Moda',Georgia,serif;font-weight:400;font-size:34px;line-height:1.05;margin:0 0 18px;color:#1A1C29">{{nome}}, quero te ver <em>dentro</em>.</h1>

        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          A <strong>Turma 01 da Mentoria Bastidores da Sindicatura</strong> começa em <strong>setembro de 2026</strong>. Doze encontros ao vivo comigo, uma comunidade pequena que se conhece e um método estruturado pra <em>profissionalizar a gestão de vez</em>.
        </p>

        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          A mentoria é pra <strong>síndicos</strong> — moradores, profissionais, gestores condominiais, conselheiros. Todo mundo que decidiu elevar o próprio nível de trabalho e parar de apagar incêndio como padrão.
        </p>

        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 24px">
          Você já baixou material do Bastidores — isso me diz que o assunto te importa. Agora te convido a fazer sua aplicação.
        </p>

        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:22px 0;background:#FBF8F2;border-left:3px solid #B89579">
          <tr><td style="padding:18px 22px">
            <p style="margin:0 0 10px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">O que você recebe</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>12 aulas ao vivo</strong> no Microsoft Teams, terças às 07h30 (Brasília)</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Todas as aulas gravadas</strong> e disponíveis na sua área de membros</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Materiais exclusivos</strong> por aula (PDFs, planilhas, exercícios)</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Comunidade fechada</strong> de síndicos</p>
            <p style="margin:0 0 0;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Acesso vitalício</strong> ao conteúdo da turma</p>
          </td></tr>
        </table>

        <p style="text-align:center;margin:36px 0 8px">
          <a href="https://bastidoresdasindicatura.com.br/#contato" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:18px 40px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">Fazer minha aplicação</a>
        </p>
        <p style="text-align:center;font-size:12px;line-height:1.6;color:#8a8881;margin:0 0 28px">
          Preencher a aplicação leva ~3 minutos. Depois disso, entramos em contato pra conversar antes de confirmar sua vaga.
        </p>

        <hr style="border:none;border-top:1px dashed #E8E2D8;margin:28px 0">

        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:18px;color:#1A1C29;margin:0 0 8px">Como funciona</p>
        <ol style="margin:0 0 16px;padding-left:20px;font-size:14px;line-height:1.7;color:#1A1C29">
          <li>Você faz a aplicação no formulário</li>
          <li>Nossa equipe entra em contato pra uma conversa rápida</li>
          <li>Confirmada a vaga, você recebe as instruções pra pagamento</li>
          <li>Em setembro de 2026 começamos ao vivo</li>
        </ol>

        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:18px;color:#B89579;margin:32px 0 0;text-align:center;line-height:1.4">
          "A mentoria é onde acontece a<br>transformação real. Quero te ver dentro."
        </p>

        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:32px;padding-top:24px;border-top:1px solid #E8E2D8">
          <tr>
            <td width="90" valign="top" style="padding-right:18px;width:90px">
              <img src="https://bastidoresdasindicatura.com.br/assets/ju-avatar.jpg" width="72" height="72" alt="Juliana Moreira" style="display:block;width:72px;height:72px;border-radius:50%;border:2px solid #B89579" />
            </td>
            <td valign="top">
              <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;line-height:1.2">Juliana Moreira</p>
              <p style="margin:4px 0 0;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#8a8881;font-weight:600">CEO Sindicompany · Condo Academy</p>
              <p style="margin:10px 0 0;font-size:12px;line-height:1.7;color:#8a8881">
                <a href="https://instagram.com/dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">Instagram @dicadajumoreira</a><br>
                <a href="https://youtube.com/@dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">YouTube @dicadajumoreira</a>
              </p>
            </td>
          </tr>
        </table>
      </td></tr>
      ${DRAFT_FOOTER_HTML}
    </table>
  </td></tr>
</table>`;

// Rascunho da Mentoria pra LEADS FRIOS · primeiro contato. Diferente
// do MENTORIA_INVITE_HTML (leads quentes) porque quem esta em base de
// planilha nao conhece a Juliana — o e-mail comeca com apresentacao
// e contextualiza por que a pessoa esta recebendo. Load configura o
// filtro pra pular todos os quentes (onlyCold=true) e opcionalmente
// so pros que nunca receberam (onlyNeverReceivedCold=true).
const MENTORIA_COLD_SUBJECT = 'Mentoria Bastidores da Sindicatura · aplicações abertas pra Turma 01';
const MENTORIA_COLD_HTML = `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;letter-spacing:-.01em">Bastidores da Sindicatura</p>
        <p style="margin:6px 0 0;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#B89579;font-weight:600">Mentoria · Turma 01 · 2026</p>
      </td></tr>
      <tr><td style="padding:40px">
        <p style="margin:0 0 6px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">Aplicações abertas</p>
        <h1 style="font-family:'Bodoni Moda',Georgia,serif;font-weight:400;font-size:34px;line-height:1.05;margin:0 0 18px;color:#1A1C29">Deixa eu me <em>apresentar</em>.</h1>

        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          Sou <strong>Juliana Moreira</strong>, CEO da Sindicompany e da Condo Academy. Trinta anos no mercado condominial, mais de <strong>300 condomínios sob gestão</strong> hoje e <strong>+173 mil</strong> síndicos e gestores acompanham meu conteúdo diário no Instagram <a href="https://instagram.com/dicadajumoreira" style="color:#B89579">@dicadajumoreira</a>.
        </p>

        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 24px">
          Você provavelmente recebeu esse e-mail porque está numa base de contato do setor condominial. Se meu trabalho não te interessa, é só descadastrar no rodapé — sem ressentimento. Se te interessa, continua lendo.
        </p>

        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:22px;color:#1A1C29;margin:32px 0 12px">O que é a Mentoria</p>

        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          A <strong>Turma 01 da Mentoria Bastidores da Sindicatura</strong> começa em <strong>setembro de 2026</strong>. Doze encontros ao vivo comigo, uma comunidade pequena que se conhece e um método estruturado pra <em>profissionalizar a gestão de vez</em>.
        </p>

        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          É pra <strong>síndicos</strong> — moradores, profissionais, gestores condominiais, conselheiros. Todo mundo que decidiu parar de apagar incêndio e trabalhar com método.
        </p>

        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:22px 0;background:#FBF8F2;border-left:3px solid #B89579">
          <tr><td style="padding:18px 22px">
            <p style="margin:0 0 10px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">O que você recebe</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>12 aulas ao vivo</strong> no Microsoft Teams, terças às 07h30 (Brasília)</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Todas as aulas gravadas</strong> e disponíveis na sua área de membros</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Materiais exclusivos</strong> por aula (PDFs, planilhas, exercícios)</p>
            <p style="margin:0 0 6px;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Comunidade fechada</strong> de síndicos</p>
            <p style="margin:0 0 0;font-size:14px;line-height:1.6;color:#1A1C29">• <strong>Acesso vitalício</strong> ao conteúdo da turma</p>
          </td></tr>
        </table>

        <p style="text-align:center;margin:36px 0 8px">
          <a href="https://bastidoresdasindicatura.com.br/#contato" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:18px 40px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">Quero conhecer a mentoria</a>
        </p>
        <p style="text-align:center;font-size:12px;line-height:1.6;color:#8a8881;margin:0 0 28px">
          Preencher a aplicação leva ~3 minutos. Não é venda automática — conversamos antes de qualquer coisa.
        </p>

        <hr style="border:none;border-top:1px dashed #E8E2D8;margin:28px 0">

        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:18px;color:#1A1C29;margin:0 0 8px">Como funciona</p>
        <ol style="margin:0 0 16px;padding-left:20px;font-size:14px;line-height:1.7;color:#1A1C29">
          <li>Você faz a aplicação no formulário</li>
          <li>Nossa equipe entra em contato pra uma conversa rápida</li>
          <li>Confirmada a vaga, você recebe as instruções pra pagamento</li>
          <li>Em setembro de 2026 começamos ao vivo</li>
        </ol>

        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:18px;color:#B89579;margin:32px 0 0;text-align:center;line-height:1.4">
          "Ninguém sai do 'apagando incêndio' sozinho.<br>Método e comunidade fazem a diferença."
        </p>

        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:32px;padding-top:24px;border-top:1px solid #E8E2D8">
          <tr>
            <td width="90" valign="top" style="padding-right:18px;width:90px">
              <img src="https://bastidoresdasindicatura.com.br/assets/ju-avatar.jpg" width="72" height="72" alt="Juliana Moreira" style="display:block;width:72px;height:72px;border-radius:50%;border:2px solid #B89579" />
            </td>
            <td valign="top">
              <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;line-height:1.2">Juliana Moreira</p>
              <p style="margin:4px 0 0;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#8a8881;font-weight:600">CEO Sindicompany · Condo Academy</p>
              <p style="margin:10px 0 0;font-size:12px;line-height:1.7;color:#8a8881">
                <a href="https://instagram.com/dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">Instagram @dicadajumoreira</a><br>
                <a href="https://youtube.com/@dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">YouTube @dicadajumoreira</a>
              </p>
            </td>
          </tr>
        </table>
      </td></tr>
      ${DRAFT_FOOTER_HTML}
    </table>
  </td></tr>
</table>`;

// Rascunho de conteudo/engajamento · avisa sobre nota fiscal em
// condominios (mudanca regulatoria de 01/12/2026) e leva pra um
// reel no Instagram. Formato leve: pergunta > video > convite pra
// seguir. Serve tanto pra hot quanto pra cold. Nao eh venda.
const NOVIDADE_NF_SUBJECT = 'Você já tá sabendo? Condomínios vão emitir nota fiscal a partir de 01/12/2026';
const NOVIDADE_NF_INSTAGRAM_URL = 'https://www.instagram.com/reel/DbjBbF-xQ8d/?igsh=MzFna25ta3Q1YXUw';
const NOVIDADE_NF_HTML = `<table cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#F2EFE9;font-family:Georgia,'Bodoni Moda',serif">
  <tr><td align="center" style="padding:32px 16px">
    <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;background:#F7F5F2">
      <tr><td style="padding:32px 40px 18px;border-bottom:1px solid #E8E2D8">
        <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;letter-spacing:-.01em">Bastidores da Sindicatura</p>
        <p style="margin:6px 0 0;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#B89579;font-weight:600">Novidade regulatória · condomínios</p>
      </td></tr>
      <tr><td style="padding:40px">
        <p style="margin:0 0 6px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#B89579;font-weight:700">A partir de 01/12/2026</p>
        <h1 style="font-family:'Bodoni Moda',Georgia,serif;font-weight:400;font-size:34px;line-height:1.05;margin:0 0 18px;color:#1A1C29">Você já tá <em>sabendo</em>?</h1>

        <p style="font-size:17px;line-height:1.6;color:#1A1C29;margin:0 0 16px">
          A partir de <strong>01 de dezembro de 2026</strong>, condomínios vão precisar <strong>emitir nota fiscal</strong>. Muda a rotina do síndico, da administradora e da gestão como um todo.
        </p>

        <p style="font-size:16px;line-height:1.6;color:#1A1C29;margin:0 0 28px">
          Gravei um vídeo rápido no meu Instagram explicando o que muda, o que você precisa organizar antes e onde a maioria vai se atrapalhar. Vale os 60 segundos.
        </p>

        <p style="text-align:center;margin:32px 0 12px">
          <a href="${NOVIDADE_NF_INSTAGRAM_URL}" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:18px 36px;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase">▶ Assistir no Instagram</a>
        </p>
        <p style="text-align:center;font-size:12px;line-height:1.6;color:#8a8881;margin:0 0 28px">
          Abre direto no seu Instagram · reel de ~1 minuto
        </p>

        <hr style="border:none;border-top:1px dashed #E8E2D8;margin:32px 0">

        <p style="font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;margin:0 0 12px;text-align:center">
          Quer continuar por dentro?
        </p>
        <p style="font-size:15px;line-height:1.6;color:#1A1C29;margin:0 0 22px;text-align:center">
          Publico conteúdo <strong>diário</strong> sobre viver e trabalhar em condomínios — novidades regulatórias, casos reais, checklists, decisões difíceis. Se te interessa, segue lá.
        </p>

        <p style="text-align:center;margin:0 0 8px">
          <a href="https://instagram.com/dicadajumoreira" style="display:inline-block;background:transparent;color:#B89579;padding:14px 28px;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;border:1px solid #B89579">Seguir @dicadajumoreira</a>
        </p>

        <table cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:36px;padding-top:24px;border-top:1px solid #E8E2D8">
          <tr>
            <td width="90" valign="top" style="padding-right:18px;width:90px">
              <img src="https://bastidoresdasindicatura.com.br/assets/ju-avatar.jpg" width="72" height="72" alt="Juliana Moreira" style="display:block;width:72px;height:72px;border-radius:50%;border:2px solid #B89579" />
            </td>
            <td valign="top">
              <p style="margin:0;font-family:'Bodoni Moda',Georgia,serif;font-style:italic;font-size:20px;color:#1A1C29;line-height:1.2">Juliana Moreira</p>
              <p style="margin:4px 0 0;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:#8a8881;font-weight:600">CEO Sindicompany · Condo Academy</p>
              <p style="margin:10px 0 0;font-size:12px;line-height:1.7;color:#8a8881">
                <a href="https://instagram.com/dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">Instagram @dicadajumoreira</a><br>
                <a href="https://youtube.com/@dicadajumoreira" style="color:#B89579;text-decoration:none;font-weight:600">YouTube @dicadajumoreira</a>
              </p>
            </td>
          </tr>
        </table>
      </td></tr>
      ${DRAFT_FOOTER_HTML}
    </table>
  </td></tr>
</table>`;

// Relatorio detalhado por motivo de filtragem. Mostra por categoria
// quantos contatos foram excluidos antes do envio. Util pra auditar
// "por que so X enviados e nao Y".
const BroadcastBreakdown = ({breakdown}) => {
  if (!breakdown) return null;
  const h = breakdown.hot || {};
  const c = breakdown.cold || {};
  const row = (label, n, color, hint) => {
    if (!n) return null;
    return (
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '6px 0', borderBottom: '1px dashed rgba(247,245,242,0.08)', gap: 12}}>
        <span style={{fontSize: 12, color: 'rgba(247,245,242,0.78)'}} title={hint || ''}>{label}{hint && <span style={{color: 'rgba(247,245,242,0.4)', fontStyle: 'italic'}}> · {hint}</span>}</span>
        <strong style={{color, fontFamily: 'monospace', fontSize: 13}}>{n.toLocaleString('pt-BR')}</strong>
      </div>
    );
  };
  const sectionStyle = {
    margin: '12px 0',
    padding: 14,
    background: 'rgba(0,0,0,0.18)',
    border: '1px solid rgba(247,245,242,0.08)',
  };
  return (
    <details style={{marginTop: 14}}>
      <summary style={{cursor: 'pointer', fontSize: 12, color: 'var(--sand)', fontWeight: 700, letterSpacing: '0.10em', textTransform: 'uppercase'}}>
        Ver auditoria · por que cada contato ficou de fora
      </summary>

      <div style={sectionStyle}>
        <p style={{margin: '0 0 8px', fontSize: 11, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--sand)', fontWeight: 700}}>
          Leads quentes — base total: {(h.total || 0).toLocaleString('pt-BR')}
        </p>
        {row('Na lixeira (deletados)', h.deletados, '#d97757')}
        {row('Descadastrados via /sair', h.descadastrados, '#d97757', 'unsubscribed: true')}
        {row('Inativados manualmente no admin', h.inativos, '#d97757', 'ativo: false')}
        {row('Sem e-mail válido', h.semEmail, 'rgba(247,245,242,0.55)')}
        {row('Duplicatas internas (mesmo email em vários cadastros)', h.duplicatasInternas, 'rgba(247,245,242,0.55)', 'só envia 1x por email')}
        {row('Excluídos pelo filtro de origem', h.excluidosPorOrigem, '#B89579')}
        {row('Excluídos pelo filtro de UF', h.excluidosPorEstado, '#B89579')}
        {row('Excluídos pelo filtro de status', h.excluidosPorStatus, '#B89579')}
        {row('Pulados por frequência reduzida', h.freqMenorPulados, '#B89579', 'recebem 1 a cada 4 disparos')}
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '10px 0 0', marginTop: 6, borderTop: '1px solid rgba(247,245,242,0.18)'}}>
          <strong style={{fontSize: 13, color: '#a8d4a8'}}>Elegíveis (quentes)</strong>
          <strong style={{color: '#a8d4a8', fontFamily: 'monospace', fontSize: 14}}>{(h.finalElegiveis || 0).toLocaleString('pt-BR')}</strong>
        </div>
      </div>

      {c.total > 0 && (
        <div style={sectionStyle}>
          <p style={{margin: '0 0 8px', fontSize: 11, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--sand)', fontWeight: 700}}>
            Leads frios — base total: {(c.total || 0).toLocaleString('pt-BR')}
          </p>
          {row('Descadastrados via /sair', c.descadastrados, '#d97757', 'unsubscribed: true OU ativo: false')}
          {row('Bounces (e-mail morto)', c.bounces, '#d97757', 'falharam em disparos anteriores · pulados automaticamente')}
          {row('Já estavam nos leads quentes', c.duplicatasComHot, 'rgba(247,245,242,0.55)', 'dedupe — versão quente prevalece')}
          {row('Já receberam algum disparo', c.jaReceberam, 'rgba(247,245,242,0.55)', 'só quando filtro "nunca recebeu" está marcado')}
          {row('Pulados por frequência reduzida', c.freqMenorPulados, '#B89579', 'recebem 1 a cada 4 disparos')}
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '10px 0 0', marginTop: 6, borderTop: '1px solid rgba(247,245,242,0.18)'}}>
            <strong style={{fontSize: 13, color: '#a8d4a8'}}>Elegíveis (frios)</strong>
            <strong style={{color: '#a8d4a8', fontFamily: 'monospace', fontSize: 14}}>{(c.finalElegiveis || 0).toLocaleString('pt-BR')}</strong>
          </div>
        </div>
      )}
    </details>
  );
};

const BroadcastPanel = ({onLogout, onBackToOverview, leadsAll, leadsLoading, leadsLoadInfo, onReloadLeads}) => {
  const [subject, setSubject] = React.useState(MBA_DEFAULT_SUBJECT);
  const [html, setHtml] = React.useState(MBA_DEFAULT_HTML);
  const [excludeOrigens, setExcludeOrigens] = React.useState(() => new Set(['sorteio-mba']));
  const [statusFilter, setStatusFilter] = React.useState(() => new Set()); // vazio = todos
  const [includeCold, setIncludeCold] = React.useState(false);
  // Sub-opcao: enviar SO pros cold leads que nunca receberam disparo.
  // Util pra mandar boas-vindas pra base recem-importada sem repetir
  // pra quem ja recebeu algo antes.
  const [onlyNeverReceivedCold, setOnlyNeverReceivedCold] = React.useState(false);
  // Sub-opcao: pular todos os leads quentes e enviar SO pros frios.
  // Combina com includeCold. Usado principalmente em campanhas de
  // primeiro contato ("deixa eu me apresentar") que nao fazem sentido
  // pra quem ja preencheu formulario do site.
  const [onlyCold, setOnlyCold] = React.useState(false);
  const [coldCount, setColdCount] = React.useState(null);
  const [testEmail, setTestEmail] = React.useState('contato@dicadajumoreira.com.br');
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [history, setHistory] = React.useState(null);
  const [loadingHistory, setLoadingHistory] = React.useState(false);

  // Carrega o histórico de disparos
  const loadHistory = React.useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await api('/api/broadcast-history');
      setHistory(res.history || []);
    } catch (e) {
      console.error('falha ao carregar histórico:', e);
      setHistory([]);
    } finally { setLoadingHistory(false); }
  }, []);
  React.useEffect(() => { loadHistory(); }, [loadHistory]);

  // Carrega a contagem de leads frios elegíveis (não-descadastrados)
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api('/api/cold-leads?limit=1');
        if (!cancelled) setColdCount(res.totalAll || 0);
      } catch { if (!cancelled) setColdCount(0); }
    })();
    return () => { cancelled = true; };
  }, []);

  // Carrega um rascunho de material no compositor
  const loadDraft = (m) => {
    setSubject(`${m.titulo}`);
    setHtml(buildMaterialHtml(m));
    setExcludeOrigens(new Set([m.origem]));
    setStatusFilter(new Set());
    setResult(null);
    // Sobe a tela pro topo do compositor
    setTimeout(() => window.scrollTo({top: 0, behavior: 'smooth'}), 50);
  };

  // Restaura a campanha do MBA (rascunho original)
  const loadMBADraft = () => {
    setSubject(MBA_DEFAULT_SUBJECT);
    setHtml(MBA_DEFAULT_HTML);
    setExcludeOrigens(new Set(['sorteio-mba']));
    setStatusFilter(new Set());
    setResult(null);
    setTimeout(() => window.scrollTo({top: 0, behavior: 'smooth'}), 50);
  };

  // Rascunho 'Últimas horas': pra disparar nas horas finais antes do
  // encerramento das inscrições. Mesma exclusão (sorteio-mba) pra
  // não enviar pra quem já se inscreveu.
  const loadMBALastHoursDraft = () => {
    setSubject(MBA_LAST_HOURS_SUBJECT);
    setHtml(MBA_LAST_HOURS_HTML);
    setExcludeOrigens(new Set(['sorteio-mba']));
    setStatusFilter(new Set());
    setResult(null);
    setTimeout(() => window.scrollTo({top: 0, behavior: 'smooth'}), 50);
  };

  // Rascunho 'ÚLTIMA CHANCE': pra disparar ~4h antes do encerramento
  // (sugestão da Juliana: 19h30 do dia do encerramento).
  const loadMBAFinalChanceDraft = () => {
    setSubject(MBA_FINAL_CHANCE_SUBJECT);
    setHtml(MBA_FINAL_CHANCE_HTML);
    setExcludeOrigens(new Set(['sorteio-mba']));
    setStatusFilter(new Set());
    setResult(null);
    setTimeout(() => window.scrollTo({top: 0, behavior: 'smooth'}), 50);
  };

  // Convite pra Área de Membros: dispara pra TODOS os leads quentes
  // (qualquer cadastro do site). Sem exclusões. NÃO inclui leads frios
  // — eles não têm acesso à área e o e-mail seria inútil pra eles.
  const loadMembrosInviteDraft = () => {
    setSubject(MEMBROS_INVITE_SUBJECT);
    setHtml(MEMBROS_INVITE_HTML);
    setExcludeOrigens(new Set());
    setStatusFilter(new Set());
    setIncludeCold(false);
    setOnlyNeverReceivedCold(false);
    setOnlyCold(false);
    setResult(null);
    setTimeout(() => window.scrollTo({top: 0, behavior: 'smooth'}), 50);
  };

  // Rascunho da Mentoria — convite pra APLICACAO (nao venda). Publico
  // amplo: todos os tipos de sindico. Vai pra leads QUENTES MENOS quem
  // ja comprou (origem 'mentoria-paga'). NAO inclui leads frios por
  // padrao — mentoria eh oferta cara e a conversao esperada de leads
  // frios eh muito baixa. Se quiser incluir frios, a Juliana marca o
  // checkbox manualmente antes de enviar.
  const loadMentoriaInviteDraft = () => {
    setSubject(MENTORIA_INVITE_SUBJECT);
    setHtml(MENTORIA_INVITE_HTML);
    setExcludeOrigens(new Set(['mentoria-paga']));
    setStatusFilter(new Set());
    setIncludeCold(false);
    setOnlyNeverReceivedCold(false);
    setOnlyCold(false);
    setResult(null);
    setTimeout(() => window.scrollTo({top: 0, behavior: 'smooth'}), 50);
  };

  // Rascunho de conteudo/engajamento — novidade da nota fiscal em
  // condominios com CTA pro Instagram. Filtro pra TODA base (hot + cold),
  // sem exclusoes especificas. Pode desmarcar frios se quiser mandar so
  // pros quentes.
  const loadNovidadeNFDraft = () => {
    setSubject(NOVIDADE_NF_SUBJECT);
    setHtml(NOVIDADE_NF_HTML);
    setExcludeOrigens(new Set());
    setStatusFilter(new Set());
    setIncludeCold(true);
    setOnlyNeverReceivedCold(false);
    setOnlyCold(false);
    setResult(null);
    setTimeout(() => window.scrollTo({top: 0, behavior: 'smooth'}), 50);
  };

  // Rascunho da Mentoria pra LEADS FRIOS (primeiro contato — apresenta a
  // Juliana). Filtro sugerido: SO frios (pula quentes) + so quem nunca
  // recebeu (evita spam pra base repetida). Pode desmarcar manualmente se
  // quiser mandar pra frios que ja receberam antes.
  const loadMentoriaColdInviteDraft = () => {
    setSubject(MENTORIA_COLD_SUBJECT);
    setHtml(MENTORIA_COLD_HTML);
    setExcludeOrigens(new Set());
    setStatusFilter(new Set());
    setIncludeCold(true);
    setOnlyNeverReceivedCold(true);
    setOnlyCold(true);
    setResult(null);
    setTimeout(() => window.scrollTo({top: 0, behavior: 'smooth'}), 50);
  };

  // Cálculo de destinatários no front (mesma lógica do backend) + funil detalhado
  const targets = React.useMemo(() => {
    if (!leadsAll || !leadsAll.length) {
      return {count: 0, list: [], funnel: {totalLeads: 0, activeLeads: 0, withEmail: 0, uniqueEmails: 0, afterExclude: 0, afterStatus: 0}};
    }
    const totalLeads = leadsAll.length;
    let activeLeads = 0;     // não estão na lixeira
    let withEmail = 0;       // têm campo email com @
    const byEmail = new Map();
    for (const l of leadsAll) {
      if (l.deletedAt) continue;
      activeLeads++;
      const email = String(l.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) continue;
      withEmail++;
      if (!byEmail.has(email)) byEmail.set(email, {leads: [], origens: new Set()});
      const e = byEmail.get(email);
      e.leads.push(l);
      e.origens.add(l.origem || 'mentoria');
    }
    const uniqueEmails = byEmail.size;
    let afterExclude = 0;
    let afterStatus = 0;
    const list = [];
    for (const [email, entry] of byEmail) {
      let skip = false;
      for (const o of entry.origens) if (excludeOrigens.has(o)) { skip = true; break; }
      if (skip) continue;
      afterExclude++;
      const rep = entry.leads.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0];
      if (statusFilter.size && !statusFilter.has(rep.status || 'novo')) continue;
      afterStatus++;
      list.push({email, rep, origens: [...entry.origens]});
    }
    return {
      count: list.length,
      list,
      funnel: {totalLeads, activeLeads, withEmail, uniqueEmails, afterExclude, afterStatus},
    };
  }, [leadsAll, excludeOrigens, statusFilter]);

  const toggleOrigem = (o) => setExcludeOrigens((prev) => {
    const next = new Set(prev);
    if (next.has(o)) next.delete(o); else next.add(o);
    return next;
  });
  const toggleStatus = (s) => setStatusFilter((prev) => {
    const next = new Set(prev);
    if (next.has(s)) next.delete(s); else next.add(s);
    return next;
  });

  const sendTest = async () => {
    if (!testEmail || !testEmail.includes('@')) { alert('Informe um e-mail válido pro teste.'); return; }
    setBusy(true); setResult(null);
    try {
      const res = await api('/api/broadcast', {
        method: 'POST',
        body: JSON.stringify({subject, html, test: {email: testEmail}}),
      });
      setResult({type: 'test', ok: true, ...res});
    } catch (e) {
      setResult({type: 'test', ok: false, error: e.message});
    } finally { setBusy(false); }
  };

  const [progress, setProgress] = React.useState(null); // {sent, failed, processed, total}
  const [scheduledFor, setScheduledFor] = React.useState(''); // ISO string "YYYY-MM-DDTHH:mm" do <input type="datetime-local">
  const [scheduledList, setScheduledList] = React.useState(null);
  const [recipientsModal, setRecipientsModal] = React.useState(null); // { broadcastId, subject, recipients, loading }

  const openRecipients = async (h) => {
    setRecipientsModal({broadcastId: h.id, subject: h.subject, recipients: null, loading: true});
    try {
      const res = await api(`/api/broadcast-recipients?broadcastId=${encodeURIComponent(h.id)}`);
      setRecipientsModal((cur) => cur && cur.broadcastId === h.id ? {...cur, recipients: res.recipients || [], loading: false} : cur);
    } catch (e) {
      setRecipientsModal((cur) => cur && cur.broadcastId === h.id ? {...cur, recipients: [], loading: false, error: e.message} : cur);
    }
  };

  // Retoma um disparo que parou no meio (offset = sent + failed do original).
  // Usa o MESMO broadcastId pra continuar acumulando no histórico, mesma
  // ordenação determinística dos destinatários (por email) garante que
  // não vai re-enviar pra quem já recebeu.
  // forceIncludeCold: passa pro backend pra incluir leads frios mesmo
  // quando o filtro salvo não tem essa flag (caso de broadcasts antigos
  // ou com histórico corrompido por tentativas anteriores).
  const resumeBroadcast = async (h, forceIncludeCold = false) => {
    const processed = (h.sent || 0) + (h.failed || 0);
    const knownTotal = Math.max(h.total || 0, processed);
    const remaining = Math.max(0, knownTotal - processed);
    const msg = remaining > 0
      ? `Vai continuar este disparo a partir do destinatário ${processed + 1} (faltam ${remaining}). Mesmo broadcastId, sem duplicar pra quem já recebeu. Continuar?`
      : `Esse disparo tá marcado como concluído (${processed} enviados de ${knownTotal}). Forçar continuação a partir do destinatário ${processed + 1}? Se incluir leads frios, vai tentar mandar pros ~3000 que faltaram.`;
    if (!confirm(msg)) return;
    setBusy(true);
    setResult(null);
    setProgress({sent: h.sent || 0, failed: h.failed || 0, processed, total: knownTotal});

    const LIMIT_PER_CALL = 40;
    let offset = processed;
    let totalSent = h.sent || 0;
    let totalFailed = h.failed || 0;
    let total = knownTotal;
    const errorsAcc = [];
    let failCount = 0;

    try {
      for (let i = 0; i < 600; i++) {
        let res;
        try {
          // resumeFrom: backend lê subject/html/filter/broadcastId direto
          // do registro original. Frontend só passa o id e o offset.
          res = await api('/api/broadcast', {
            method: 'POST',
            body: JSON.stringify({
              resumeFrom: h.id,
              offset, limit: LIMIT_PER_CALL,
              forceIncludeCold: !!forceIncludeCold,
            }),
          });
        } catch (e) {
          failCount++;
          if (failCount >= 3) { errorsAcc.push(`Backend caiu 3x no offset ${offset}: ${e.message}`); break; }
          await new Promise((r) => setTimeout(r, 1500 * failCount));
          continue;
        }
        failCount = 0;
        if (!res.ok) { errorsAcc.push(res.error || 'erro'); break; }
        totalSent += res.sent || 0;
        totalFailed += res.failed || 0;
        total = res.total || total;
        if (res.errors?.length) errorsAcc.push(...res.errors);
        setProgress({sent: totalSent, failed: totalFailed, processed: res.nextOffset, total});
        if (!res.hasMore) break;
        offset = res.nextOffset;
      }
      setResult({type: 'real', ok: errorsAcc.length === 0 || totalSent > (h.sent || 0), sent: totalSent, failed: totalFailed, total, errors: errorsAcc.slice(0, 10)});
      loadHistory();
    } catch (e) {
      setResult({type: 'real', ok: false, error: e.message});
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const resendFailed = async (sourceId, failedCount) => {
    if (!confirm(`Reenviar pros ${failedCount} e-mails que falharam? O sistema vai mandar o MESMO conteúdo do disparo original, apenas pra quem não recebeu.`)) return;
    setRecipientsModal(null);
    setBusy(true);
    setResult(null);
    setProgress({sent: 0, failed: 0, processed: 0, total: 0});

    const broadcastId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const LIMIT_PER_CALL = 40;
    let offset = 0;
    let totalSent = 0;
    let totalFailed = 0;
    let total = 0;
    const errorsAcc = [];
    let failCountApi = 0;

    try {
      for (let i = 0; i < 600; i++) {
        let res;
        try {
          res = await api('/api/broadcast', {
            method: 'POST',
            body: JSON.stringify({
              resendFailedFrom: sourceId,
              offset, limit: LIMIT_PER_CALL, broadcastId,
            }),
          });
        } catch (e) {
          failCountApi++;
          if (failCountApi >= 3) { errorsAcc.push(`Backend caiu 3x no offset ${offset}: ${e.message}`); break; }
          await new Promise((r) => setTimeout(r, 1500 * failCountApi));
          continue;
        }
        failCountApi = 0;
        if (!res.ok) { errorsAcc.push(res.error || 'erro'); break; }
        totalSent += res.sent || 0;
        totalFailed += res.failed || 0;
        total = res.total || total;
        if (res.errors?.length) errorsAcc.push(...res.errors);
        setProgress({sent: totalSent, failed: totalFailed, processed: res.nextOffset, total});
        if (!res.hasMore) break;
        offset = res.nextOffset;
      }
      setResult({type: 'resend', ok: errorsAcc.length === 0 || totalSent > 0, sent: totalSent, failed: totalFailed, total, errors: errorsAcc.slice(0, 10)});
      loadHistory();
    } catch (e) {
      setResult({type: 'resend', ok: false, error: e.message});
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  // Carrega lista de agendamentos pendentes
  const loadScheduled = React.useCallback(async () => {
    try {
      const res = await api('/api/scheduled-broadcasts');
      setScheduledList(res.scheduled || []);
    } catch (e) { console.error('falha ao carregar agendamentos:', e); setScheduledList([]); }
  }, []);
  React.useEffect(() => { loadScheduled(); }, [loadScheduled]);

  const schedule = async () => {
    if (!scheduledFor) { alert('Escolha uma data e hora pro agendamento.'); return; }
    if (includeCold) {
      try {
        const s = await api('/api/cold-leads-summary');
        if (s.status !== 'ready' || !s.exists) {
          if (!confirm(
            'O índice de leads frios não está pronto. O agendamento pode falhar na hora marcada se o índice não estiver disponível.\n\nRecomendo cancelar, ir em "Leads frios" e clicar em "Reconstruir índice" antes de agendar.\n\nContinuar mesmo assim?'
          )) return;
        }
      } catch {}
    }
    setBusy(true); setResult(null);
    try {
      const filter = {
        excludeOrigens: [...excludeOrigens],
        statuses: statusFilter.size ? [...statusFilter] : undefined,
        includeCold: includeCold || undefined,
        onlyNeverReceivedCold: (includeCold && onlyNeverReceivedCold) || undefined,
        onlyCold: (includeCold && onlyCold) || undefined,
      };
      // Trata o valor do datetime-local SEMPRE como horário de Brasília (UTC-3),
      // ignorando o fuso do navegador da pessoa que está agendando.
      const brasiliaIso = brasiliaInputToUtcIso(scheduledFor);
      const res = await api('/api/scheduled-broadcasts', {
        method: 'POST',
        body: JSON.stringify({
          subject, html, filter,
          scheduledFor: brasiliaIso,
          targetCount: targets.count,
        }),
      });
      if (res.ok) {
        setResult({type: 'schedule', ok: true, scheduledFor: res.scheduledFor});
        setScheduledFor('');
        loadScheduled();
      } else {
        setResult({type: 'schedule', ok: false, error: res.error});
      }
    } catch (e) {
      setResult({type: 'schedule', ok: false, error: e.message});
    } finally { setBusy(false); }
  };

  const cancelScheduled = async (id) => {
    if (!confirm('Cancelar esse agendamento? A ação não dá pra desfazer.')) return;
    try {
      await api(`/api/scheduled-broadcasts?id=${encodeURIComponent(id)}`, {method: 'DELETE'});
      loadScheduled();
    } catch (e) { alert('Falha ao cancelar: ' + e.message); }
  };

  const runScheduledNow = async (id) => {
    if (!confirm('Executar esse agendamento agora? O disparo vai começar imediatamente.')) return;
    setBusy(true);
    try {
      const res = await api('/api/run-pending-broadcasts', {
        method: 'POST',
        body: JSON.stringify({id}),
      });
      if (res.ok) {
        const r = res.results?.[0];
        if (r && !r.error) {
          alert(`Disparo concluído: ${r.sent} enviados${r.failed ? `, ${r.failed} falharam` : ''}.`);
        } else if (r && r.error) {
          alert('Erro no disparo: ' + r.error);
        } else {
          alert(res.message || 'Nenhum agendamento foi processado.');
        }
        loadScheduled();
        loadHistory();
      } else {
        alert('Erro: ' + (res.error || 'desconhecido'));
      }
    } catch (e) { alert('Falha: ' + e.message); }
    finally { setBusy(false); }
  };

  // Verifica se o índice de leads frios está pronto antes de chamar o
  // broadcast. Se não está, oferece pra construir.
  const ensureColdSummaryReady = async () => {
    if (!includeCold) return true;
    try {
      const s = await api('/api/cold-leads-summary');
      if (s.status === 'ready' && s.exists) return true;
      if (s.status === 'building') {
        alert(`O índice de leads frios ainda tá sendo construído (${s.progress || 0} de ${s.progressTotal || '?'} processados). Aguarda terminar e tenta de novo.`);
        return false;
      }
      // missing ou error
      if (confirm(
        'O índice de leads frios precisa ser construído antes do disparo (demora ~1-2 min em background).\n\nClica OK pra eu disparar a construção agora. Quando terminar, volta aqui e clica em "Disparar" de novo.'
      )) {
        try { await api('/api/cold-leads-summary', {method: 'POST', body: JSON.stringify({})}); } catch {}
        alert('Construção iniciada. Aguarda ~1-2 min, recarrega a página e tenta o disparo de novo.');
      }
      return false;
    } catch (e) {
      alert('Falha ao verificar índice de leads frios: ' + e.message);
      return false;
    }
  };

  // Dispara o broadcast em modo server-side: chama /api/broadcast-start
  // uma unica vez, e o backend cuida de todo o processamento em background
  // (background function + cron sweeper self-healing). A UI mostra
  // "Disparo iniciado" e faz polling do progresso via broadcast-history
  // — mas o disparo continua rodando mesmo se voce fechar o browser.
  const pollingRef = React.useRef(null);
  const stopPolling = () => {
    if (pollingRef.current) { clearInterval(pollingRef.current); pollingRef.current = null; }
  };
  React.useEffect(() => stopPolling, []); // cleanup on unmount

  const sendReal = async () => {
    setConfirmOpen(false);
    const okCold = await ensureColdSummaryReady();
    if (!okCold) return;
    setBusy(true);
    setResult(null);
    setProgress({sent: 0, failed: 0, processed: 0, total: 0});
    stopPolling();

    const filter = {
      excludeOrigens: [...excludeOrigens],
      statuses: statusFilter.size ? [...statusFilter] : undefined,
      includeCold: includeCold || undefined,
      onlyNeverReceivedCold: (includeCold && onlyNeverReceivedCold) || undefined,
      onlyCold: (includeCold && onlyCold) || undefined,
    };

    try {
      const res = await api('/api/broadcast-start', {
        method: 'POST',
        body: JSON.stringify({subject, html, filter}),
      });
      if (!res.ok || !res.broadcastId) {
        throw new Error(res.error || 'Não conseguimos iniciar o disparo');
      }
      const broadcastId = res.broadcastId;
      setResult({
        type: 'started',
        ok: true,
        broadcastId,
        message: 'Disparo iniciado. Pode fechar essa página — o envio continua no servidor. O progresso atualiza aqui automaticamente.',
      });
      loadHistory();
      setBusy(false);

      // Polling do histórico a cada 10s pra atualizar o progresso visual
      // Para automaticamente quando o job vira completed/cancelled ou
      // apos 30 minutos sem mudanca (o disparo continua rodando no
      // servidor, mas a UI para de perguntar pra economizar chamadas).
      let stableCount = 0;
      let lastSent = 0;
      let pollsCount = 0;
      const POLL_MAX = 300; // 300 * 10s = 50 min de polling
      pollingRef.current = setInterval(async () => {
        pollsCount++;
        if (pollsCount > POLL_MAX) { stopPolling(); return; }
        try {
          const hist = await api('/api/broadcast-history');
          const job = (hist.history || []).find((h) => h.id === broadcastId);
          if (!job) return;
          setProgress({
            sent: job.sent || 0,
            failed: job.failed || 0,
            processed: (job.sent || 0) + (job.failed || 0),
            total: job.total || 0,
          });
          if (job.status === 'completed' || job.completed) {
            stopPolling();
            setResult({
              type: 'real',
              ok: true,
              sent: job.sent || 0,
              failed: job.failed || 0,
              total: job.total || 0,
              breakdown: job.breakdown || null,
              broadcastId,
              serverSideCompleted: true,
            });
            loadHistory();
            return;
          }
          if (job.status === 'cancelled') {
            stopPolling();
            setResult({type: 'real', ok: false, error: 'Disparo cancelado', broadcastId});
            loadHistory();
            return;
          }
          // Se ficar 30 iterações (5 min) sem novo envio, avisa mas nao para
          if ((job.sent || 0) === lastSent) stableCount++;
          else { stableCount = 0; lastSent = job.sent || 0; }
        } catch (e) {
          console.error('[polling]', e.message);
        }
      }, 10_000);
    } catch (e) {
      setResult({type: 'real', ok: false, error: e.message});
      setBusy(false);
      setProgress(null);
      stopPolling();
    }
  };

  // No preview, troca os placeholders por valores de exemplo. O
  // {{unsubscribe_url}} vira um link real pra /sair (sem token, só pra
  // demonstrar a navegacao). Quando o e-mail eh enviado de verdade pelo
  // backend, cada destinatario recebe a URL unica e assinada.
  const previewHtml = html
    .replace(/\{\{nome\}\}/g, 'Maria')
    .replace(/\{\{email\}\}/g, 'maria@exemplo.com')
    .replace(/\{\{material\}\}/g, 'o seu material')
    .replace(/\{\{unsubscribe_url\}\}/g, 'https://bastidoresdasindicatura.com.br/sair');

  // Conta quantos leads ainda não têm cada material (pra mostrar nos rascunhos)
  const countNotHaving = (origem) => {
    if (!leadsAll || !leadsAll.length) return 0;
    const byEmail = new Map();
    for (const l of leadsAll) {
      if (l.deletedAt) continue;
      const email = String(l.email || '').trim().toLowerCase();
      if (!email || !email.includes('@')) continue;
      if (!byEmail.has(email)) byEmail.set(email, new Set());
      byEmail.get(email).add(l.origem || 'mentoria');
    }
    let n = 0;
    for (const origens of byEmail.values()) if (!origens.has(origem)) n++;
    return n;
  };

  // Marca quais rascunhos já foram disparados pelo menos uma vez
  const sentOrigens = React.useMemo(() => {
    const s = new Set();
    if (history) {
      for (const h of history) {
        for (const o of (h.origensExcluded || [])) s.add(o);
      }
    }
    return s;
  }, [history]);

  return (
    <div className="ad-broadcast">
      <header className="ad-broadcast-head">
        <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onBackToOverview}>← Voltar à visão geral</button>
        <h1 className="ad-broadcast-title">Disparo de e-mail</h1>
        <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onLogout}>Sair</button>
      </header>

      {/* Botão sempre visível pra retomar disparo incompleto.
          Garantido pra aparecer mesmo se o histórico ainda não carregou
          ou se a detecção automática falhar. */}
      <div style={{margin: '0 0 18px', padding: 16, background: 'rgba(217, 119, 87, 0.12)', border: '2px solid #d97757', textAlign: 'center'}}>
        <p style={{margin: '0 0 10px', fontSize: 13, color: '#F7F5F2', fontWeight: 600, letterSpacing: '0.05em'}}>
          Tem disparo pra retomar?
        </p>
        <div style={{display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap'}}>
          <button
            className="ad-btn ad-btn-primary ad-btn-lg"
            style={{flex: '1 1 220px', maxWidth: 420}}
            disabled={busy}
            onClick={async () => {
              try {
                const res = await api('/api/broadcast-history');
                const all = (res.history || []).filter((h) => !h.resendOf);
                if (all.length === 0) {
                  alert('Nenhum disparo encontrado no histórico.');
                  return;
                }
                const list = all.slice(0, 10).map((h, i) => {
                  const proc = (h.sent || 0) + (h.failed || 0);
                  return `${i + 1}. ${h.subject.slice(0, 40)} · ${proc} enviados · ${fmtDate(h.sentAt)}`;
                }).join('\n');
                const choice = all.length === 1
                  ? '1'
                  : prompt(`Disparos recentes:\n\n${list}\n\nDigite o número do que quer continuar:`, '1');
                if (!choice) return;
                const idx = parseInt(choice, 10) - 1;
                if (idx < 0 || idx >= all.length) { alert('Opção inválida.'); return; }
                const picked = all[idx];
                const includeCold = confirm(
                  'Esse disparo incluía leads frios da base de planilhas importadas?\n\n' +
                  '• OK = SIM, incluía leads frios\n' +
                  '• Cancelar = NÃO, era só leads quentes\n\n' +
                  'Dica: se o total era maior que ~6500 contatos, provavelmente incluía leads frios.'
                );
                resumeBroadcast(picked, includeCold);
              } catch (e) {
                alert('Falha ao buscar disparos: ' + e.message);
              }
            }}
          >
            ▶ Continuar disparo incompleto
          </button>
          <button
            className="ad-btn ad-btn-lg"
            style={{flex: '1 1 220px', maxWidth: 320, color: '#d97757', borderColor: '#d97757', background: 'transparent'}}
            disabled={busy}
            onClick={async () => {
              try {
                const res = await api('/api/broadcast-history');
                const all = (res.history || []).filter((h) => !h.resendOf);
                if (all.length === 0) {
                  alert('Nenhum disparo encontrado no histórico.');
                  return;
                }
                const list = all.slice(0, 10).map((h, i) => {
                  const proc = (h.sent || 0) + (h.failed || 0);
                  const pendente = h.total && proc < h.total ? ' · ' + (h.total - proc) + ' faltando' : ' · completo';
                  return `${i + 1}. ${h.subject.slice(0, 40)}${pendente} · ${fmtDate(h.sentAt)}`;
                }).join('\n');
                const choice = prompt(`Qual disparo quer EXCLUIR? A ação é definitiva — apaga o histórico, os destinatários enviados e qualquer agendamento.\n\n${list}\n\nDigite o número:`, '');
                if (!choice) return;
                const idx = parseInt(choice, 10) - 1;
                if (idx < 0 || idx >= all.length) { alert('Opção inválida.'); return; }
                const picked = all[idx];
                if (!confirm(`Excluir DEFINITIVAMENTE o disparo "${picked.subject}"?\n\nIsso apaga:\n• O registro do disparo\n• A lista de destinatários\n• Qualquer agendamento pendente\n\nNão dá pra desfazer.`)) return;
                try {
                  await api('/api/broadcast-delete', {method: 'POST', body: JSON.stringify({id: picked.id})});
                  alert('Disparo excluído.');
                  loadHistory && loadHistory();
                } catch (err) { alert('Falha ao excluir: ' + err.message); }
              } catch (e) {
                alert('Falha ao buscar disparos: ' + e.message);
              }
            }}
          >
            ⊘ Excluir disparo
          </button>
        </div>
        <p style={{margin: '10px 0 0', fontSize: 11, color: 'rgba(247, 245, 242, 0.55)'}}>
          Continuar retoma de onde parou. Excluir apaga definitivamente.
        </p>
      </div>

      {/* Disparos incompletos — destaque visível no topo */}
      {history && history.some((h) => {
        const processed = (h.sent || 0) + (h.failed || 0);
        return h.total && processed < h.total && !h.resendOf;
      }) && (
        <section className="ad-widget" style={{
          background: 'rgba(217, 119, 87, 0.10)',
          border: '1px solid rgba(217, 119, 87, 0.45)',
          marginBottom: 18,
        }}>
          <header className="ad-widget-head">
            <span className="ad-widget-eyebrow" style={{color: '#d97757'}}>Atenção</span>
            <h2 className="ad-widget-title">Disparos incompletos</h2>
          </header>
          <p className="ad-bc-drafts-lead" style={{marginBottom: 16}}>
            Estes disparos não terminaram de enviar pra todos os destinatários. Clica em <strong>Continuar</strong> pra retomar de onde parou.
          </p>
          <div className="ad-bc-incomplete-list">
            {history.filter((h) => {
              const processed = (h.sent || 0) + (h.failed || 0);
              return h.total && processed < h.total && !h.resendOf;
            }).map((h) => {
              const processed = (h.sent || 0) + (h.failed || 0);
              const remaining = h.total - processed;
              return (
                <div key={h.id} className="ad-bc-incomplete-card">
                  <div className="ad-bc-incomplete-info">
                    <p className="ad-bc-incomplete-subject">{h.subject}</p>
                    <p className="ad-bc-incomplete-meta">
                      Enviados: <strong>{h.sent}</strong> · Faltam: <strong style={{color: '#d97757'}}>{remaining}</strong> de {h.total}
                    </p>
                    <p className="ad-bc-incomplete-date">{fmtDate(h.sentAt)}</p>
                  </div>
                  <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
                    <button
                      className="ad-btn ad-btn-primary ad-btn-lg ad-bc-incomplete-cta"
                      onClick={() => resumeBroadcast(h)}
                      disabled={busy}
                    >
                      {busy ? 'Enviando…' : `▶ Continuar (${remaining})`}
                    </button>
                    <button
                      className="ad-btn ad-btn-sm"
                      style={{color: '#d97757', borderColor: '#d97757', background: 'transparent'}}
                      disabled={busy}
                      onClick={async () => {
                        if (!confirm(`Excluir DEFINITIVAMENTE o disparo "${h.subject}"?\n\nIsso apaga o registro, a lista de quem ja recebeu e qualquer agendamento pendente. Nao da pra desfazer.`)) return;
                        try {
                          await api('/api/broadcast-delete', {method: 'POST', body: JSON.stringify({id: h.id})});
                          loadHistory();
                        } catch (err) { alert('Falha ao excluir: ' + err.message); }
                      }}
                    >
                      ⊘ Excluir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Rascunhos prontos por material */}
      <section className="ad-widget ad-bc-drafts">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">Rascunhos prontos</span>
          <h2 className="ad-widget-title">Por material publicado</h2>
        </header>
        <p className="ad-bc-drafts-lead">
          Cada material já publicado tem um rascunho pré-formatado. Clica em um deles pra carregar no compositor abaixo. O filtro já vem marcado pra excluir quem <em>já tem</em> o material, ou seja, só vai pros leads que ainda não receberam.
        </p>
        <div className="ad-bc-drafts-grid">
          <button
            type="button"
            className="ad-bc-draft"
            onClick={loadNovidadeNFDraft}
            style={{borderColor: '#d97757', background: 'rgba(217, 119, 87, 0.10)'}}
          >
            <div className="ad-bc-draft-head">
              <span className="ad-bc-draft-eyebrow" style={{color: '#d97757', fontWeight: 800}}>Conteúdo · NOVIDADE REGULATÓRIA</span>
            </div>
            <h3 className="ad-bc-draft-title">Nota fiscal em condomínios · 01/12/2026</h3>
            <p className="ad-bc-draft-meta">
              Convite pra assistir o reel no Instagram + seguir @dicadajumoreira · Pra toda a base (hot + cold)
            </p>
          </button>
          <button
            type="button"
            className="ad-bc-draft"
            onClick={loadMentoriaInviteDraft}
            style={{borderColor: '#B89579', background: 'rgba(184, 149, 121, 0.10)'}}
          >
            <div className="ad-bc-draft-head">
              <span className="ad-bc-draft-eyebrow" style={{color: '#B89579', fontWeight: 800}}>Mentoria · APLICAÇÃO · quentes</span>
            </div>
            <h3 className="ad-bc-draft-title">Turma 01 · Aplicações abertas</h3>
            <p className="ad-bc-draft-meta">
              Pra leads quentes (formulário do site) · Tom próximo "quero te ver dentro" · CTA leva pro formulário na home
            </p>
          </button>
          <button
            type="button"
            className="ad-bc-draft"
            onClick={loadMentoriaColdInviteDraft}
            style={{borderColor: '#7BA8C9', background: 'rgba(123, 168, 201, 0.10)'}}
          >
            <div className="ad-bc-draft-head">
              <span className="ad-bc-draft-eyebrow" style={{color: '#7BA8C9', fontWeight: 800}}>Mentoria · APLICAÇÃO · frios</span>
            </div>
            <h3 className="ad-bc-draft-title">Primeiro contato · Turma 01</h3>
            <p className="ad-bc-draft-meta">
              Pra leads frios que nunca receberam · Começa apresentando a Juliana · Filtro "só frios · nunca receberam" já vem marcado
            </p>
          </button>
          <button
            type="button"
            className="ad-bc-draft"
            onClick={loadMembrosInviteDraft}
            style={{borderColor: '#819470', background: 'rgba(129, 148, 112, 0.08)'}}
          >
            <div className="ad-bc-draft-head">
              <span className="ad-bc-draft-eyebrow" style={{color: '#819470', fontWeight: 800}}>Área de Membros · CONVITE</span>
            </div>
            <h3 className="ad-bc-draft-title">Convite pra entrar na biblioteca</h3>
            <p className="ad-bc-draft-meta">
              {leadsAll ? `Pra todos os ${targets.funnel.uniqueEmails || '...'} leads quentes · CTA: Acessar minha biblioteca` : 'Carregando…'}
            </p>
          </button>
          <button
            type="button"
            className="ad-bc-draft"
            onClick={loadMBAFinalChanceDraft}
            style={{borderColor: '#d97757', background: 'rgba(217, 119, 87, 0.08)'}}
          >
            <div className="ad-bc-draft-head">
              <span className="ad-bc-draft-eyebrow" style={{color: '#d97757', fontWeight: 800}}>Sorteio MBA · ÚLTIMA CHANCE</span>
            </div>
            <h3 className="ad-bc-draft-title">Disparo das 19h30 · encerra em poucas horas</h3>
            <p className="ad-bc-draft-meta">
              {leadsAll ? `${countNotHaving('sorteio-mba')} leads não inscritos · CTAs INSCREVA-SE JÁ + saber mais` : 'Carregando…'}
            </p>
          </button>
          <button
            type="button"
            className="ad-bc-draft"
            onClick={loadMBALastHoursDraft}
            style={{borderColor: '#d97757'}}
          >
            <div className="ad-bc-draft-head">
              <span className="ad-bc-draft-eyebrow" style={{color: '#d97757'}}>Sorteio MBA · ÚLTIMAS HORAS</span>
            </div>
            <h3 className="ad-bc-draft-title">Faltam poucas horas pra encerrar</h3>
            <p className="ad-bc-draft-meta">
              {leadsAll ? `${countNotHaving('sorteio-mba')} leads não inscritos · 2 CTAs (saber mais + inscrever)` : 'Carregando…'}
            </p>
          </button>
          <button
            type="button"
            className={'ad-bc-draft' + (sentOrigens.has('sorteio-mba') ? ' is-sent' : '')}
            onClick={loadMBADraft}
          >
            <div className="ad-bc-draft-head">
              <span className="ad-bc-draft-eyebrow">Sorteio MBA IBMEC</span>
              {sentOrigens.has('sorteio-mba') && <span className="ad-bc-draft-badge">Já enviado</span>}
            </div>
            <h3 className="ad-bc-draft-title">Bolsa integral do MBA Executivo</h3>
            <p className="ad-bc-draft-meta">
              {leadsAll ? `${countNotHaving('sorteio-mba')} leads não inscritos` : 'Carregando…'}
            </p>
          </button>
          {MATERIAL_BROADCASTS.map((m) => (
            <button
              key={m.origem}
              type="button"
              className={'ad-bc-draft' + (sentOrigens.has(m.origem) ? ' is-sent' : '')}
              onClick={() => loadDraft(m)}
            >
              <div className="ad-bc-draft-head">
                <span className="ad-bc-draft-eyebrow">{m.eyebrow}</span>
                {sentOrigens.has(m.origem) && <span className="ad-bc-draft-badge">Já enviado</span>}
              </div>
              <h3 className="ad-bc-draft-title">{m.nome}</h3>
              <p className="ad-bc-draft-meta">
                {leadsAll ? `${countNotHaving(m.origem)} leads sem o material` : 'Carregando…'}
              </p>
            </button>
          ))}
        </div>
      </section>

      <div className="ad-broadcast-grid">
        <div className="ad-broadcast-compose">
          <section className="ad-widget">
            <header className="ad-widget-head">
              <span className="ad-widget-eyebrow">Mensagem</span>
              <h2 className="ad-widget-title">Composição</h2>
            </header>
            <label className="ad-bc-field">
              <span className="ad-bc-label">Assunto</span>
              <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Assunto do e-mail" />
            </label>
            <label className="ad-bc-field">
              <span className="ad-bc-label">Corpo do e-mail (HTML)</span>
              <textarea value={html} onChange={(e) => setHtml(e.target.value)} rows={18} spellCheck={false} />
              <span className="ad-bc-hint">Use <code>{'{{nome}}'}</code> e <code>{'{{material}}'}</code> pra personalizar.</span>
            </label>
          </section>

          <section className="ad-widget">
            <header className="ad-widget-head">
              <span className="ad-widget-eyebrow">Quem recebe</span>
              <h2 className="ad-widget-title">Filtros</h2>
            </header>

            {/* Atalho: marca TODOS os leads quentes (cadastrados em
                qualquer formulário do Bastidores). Limpa exclusões,
                limpa status, desliga leads frios. */}
            <div className="ad-bc-section" style={{
              background: 'rgba(184, 149, 121, 0.10)',
              border: '1px solid rgba(184, 149, 121, 0.35)',
              padding: 14,
              marginBottom: 16,
            }}>
              <button
                type="button"
                className="ad-btn ad-btn-primary"
                style={{width: '100%'}}
                onClick={() => {
                  setExcludeOrigens(new Set());
                  setStatusFilter(new Set());
                  setIncludeCold(false);
                  setOnlyNeverReceivedCold(false);
                  setOnlyCold(false);
                }}
              >
                ▶ Selecionar TODOS os leads cadastrados ({targets.funnel.uniqueEmails || '...'})
              </button>
              <p className="ad-bc-hint" style={{margin: '8px 0 0', textAlign: 'center', fontSize: 11}}>
                Limpa todas as exclusões e seleciona quem já preencheu qualquer formulário do site. Sem leads frios.
              </p>
            </div>

            <div className="ad-bc-section">
              <p className="ad-bc-section-title">Excluir quem já se cadastrou em:</p>
              <div className="ad-bc-checks">
                {ORIGEM_ORDER.map((o) => (
                  <label key={o} className={'ad-bc-check' + (excludeOrigens.has(o) ? ' is-on' : '')}>
                    <input type="checkbox" checked={excludeOrigens.has(o)} onChange={() => toggleOrigem(o)} />
                    <span>{ORIGEM_LABELS[o] || o}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="ad-bc-section">
              <p className="ad-bc-section-title">Status (opcional · vazio = todos):</p>
              <div className="ad-bc-checks">
                {STATUS_ORDER.map((s) => (
                  <label key={s} className={'ad-bc-check' + (statusFilter.has(s) ? ' is-on' : '')}>
                    <input type="checkbox" checked={statusFilter.has(s)} onChange={() => toggleStatus(s)} />
                    <span>{STATUS_LABELS[s] || s}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="ad-bc-section">
              <p className="ad-bc-section-title">Leads frios (base importada de planilhas):</p>
              <label className={'ad-bc-check' + (includeCold ? ' is-on' : '')}>
                <input type="checkbox" checked={includeCold} onChange={(e) => setIncludeCold(e.target.checked)} />
                <span>
                  Incluir leads frios no disparo
                  {coldCount != null && <span style={{color: 'var(--sand)', fontSize: '12px', marginLeft: 8}}>(~{coldCount} contatos com e-mail · descadastrados/bounces ficam de fora · freq. menor recebe 1 a cada 4)</span>}
                </span>
              </label>
              {includeCold && (
                <label className={'ad-bc-check' + (onlyNeverReceivedCold ? ' is-on' : '')} style={{marginLeft: 24, marginTop: 8}}>
                  <input type="checkbox" checked={onlyNeverReceivedCold} onChange={(e) => setOnlyNeverReceivedCold(e.target.checked)} />
                  <span>
                    Só pros que <strong>nunca receberam</strong> e-mail
                    <span style={{color: 'rgba(247,245,242,0.55)', fontSize: '12px', marginLeft: 8, fontStyle: 'italic'}}>
                      (ideal pra disparar pra uma base recém-importada sem repetir pra quem já recebeu)
                    </span>
                  </span>
                </label>
              )}
              {includeCold && (
                <label className={'ad-bc-check' + (onlyCold ? ' is-on' : '')} style={{marginLeft: 24, marginTop: 8}}>
                  <input type="checkbox" checked={onlyCold} onChange={(e) => setOnlyCold(e.target.checked)} />
                  <span>
                    Enviar <strong>SÓ pros leads frios</strong> (pular os quentes)
                    <span style={{color: 'rgba(247,245,242,0.55)', fontSize: '12px', marginLeft: 8, fontStyle: 'italic'}}>
                      (pra campanha de primeiro contato — não faz sentido pra quem já preencheu formulário)
                    </span>
                  </span>
                </label>
              )}
            </div>
            <div className="ad-bc-funnel">
              <p className="ad-bc-funnel-title">
                Funil de destinatários
                <button type="button" className="ad-bc-reload" onClick={onReloadLeads} disabled={leadsLoading}>
                  {leadsLoading ? 'Recarregando…' : '↻ Recarregar leads'}
                </button>
              </p>
              {leadsLoadInfo && !leadsLoadInfo.error && (
                <p className="ad-bc-funnel-info">
                  Carregado: {leadsLoadInfo.loaded} de {leadsLoadInfo.total} leads {leadsLoadInfo.truncated && <span style={{color:'#d97757'}}>· truncado (a base é maior que a carregada — clica em Recarregar)</span>} · {leadsLoadInfo.calls} chamada{leadsLoadInfo.calls === 1 ? '' : 's'}
                </p>
              )}
              <ul className="ad-bc-funnel-list">
                <li>
                  <span className="ad-bc-funnel-n">{targets.funnel.totalLeads}</span>
                  <span className="ad-bc-funnel-lbl">cadastros totais (todos os formulários)</span>
                </li>
                <li>
                  <span className="ad-bc-funnel-n">{targets.funnel.activeLeads}</span>
                  <span className="ad-bc-funnel-lbl">ativos (excluindo lixeira)</span>
                </li>
                <li>
                  <span className="ad-bc-funnel-n">{targets.funnel.withEmail}</span>
                  <span className="ad-bc-funnel-lbl">com e-mail válido</span>
                  {targets.funnel.activeLeads > targets.funnel.withEmail && (
                    <span className="ad-bc-funnel-warn"> · {targets.funnel.activeLeads - targets.funnel.withEmail} sem e-mail</span>
                  )}
                </li>
                <li>
                  <span className="ad-bc-funnel-n">{targets.funnel.uniqueEmails}</span>
                  <span className="ad-bc-funnel-lbl">pessoas únicas (mesmo e-mail = 1 só)</span>
                </li>
                <li>
                  <span className="ad-bc-funnel-n">{targets.funnel.afterExclude}</span>
                  <span className="ad-bc-funnel-lbl">após excluir origens marcadas</span>
                </li>
                {statusFilter.size > 0 && (
                  <li>
                    <span className="ad-bc-funnel-n">{targets.funnel.afterStatus}</span>
                    <span className="ad-bc-funnel-lbl">após filtrar status</span>
                  </li>
                )}
                <li className="ad-bc-funnel-final">
                  <span className="ad-bc-funnel-n">{targets.count}</span>
                  <span className="ad-bc-funnel-lbl">{targets.count === 1 ? 'lead quente' : 'leads quentes'}</span>
                </li>
                {includeCold && coldCount != null && (
                  <li className="ad-bc-funnel-final" style={{color:'#B89579'}}>
                    <span className="ad-bc-funnel-n">+~{coldCount}</span>
                    <span className="ad-bc-funnel-lbl">leads frios da base (dedupe automático com quentes)</span>
                  </li>
                )}
                <li className="ad-bc-funnel-final" style={{borderTop: '1px dashed rgba(247,245,242,0.18)', paddingTop: 8, marginTop: 4}}>
                  <span className="ad-bc-funnel-n">{includeCold && coldCount != null ? `~${targets.count + coldCount}` : targets.count}</span>
                  <span className="ad-bc-funnel-lbl">{(targets.count + (includeCold ? (coldCount || 0) : 0)) === 1 ? 'pessoa vai receber' : 'pessoas vão receber'}{includeCold && coldCount != null ? ' (estimado · dedupe acontece no envio)' : ''}</span>
                </li>
              </ul>
            </div>
          </section>

          <section className="ad-widget">
            <header className="ad-widget-head">
              <span className="ad-widget-eyebrow">Enviar</span>
              <h2 className="ad-widget-title">Disparo</h2>
            </header>
            <div className="ad-bc-test">
              <label className="ad-bc-field">
                <span className="ad-bc-label">Enviar teste pra:</span>
                <input type="email" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="seu@email.com" />
              </label>
              <button className="ad-btn ad-btn-ghost" onClick={sendTest} disabled={busy}>
                {busy && result?.type === 'test' ? 'Enviando teste…' : 'Enviar teste'}
              </button>
            </div>
            <hr className="ad-bc-divider" />
            <div className="ad-bc-schedule">
              <label className="ad-bc-field">
                <span className="ad-bc-label">Agendar pra (horário de Brasília · opcional)</span>
                <input
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                />
              </label>
              {scheduledFor && (
                <p className="ad-bc-hint" style={{color: 'var(--sand)'}}>
                  Vai disparar em: <strong>{fmtDate(brasiliaInputToUtcIso(scheduledFor))}</strong> (Brasília)
                </p>
              )}
              <span className="ad-bc-hint">
                Em branco = disparo imediato. Preenchido = sistema agenda e dispara automaticamente na data/hora marcada (verifica a cada 5 min). O input sempre é interpretado como <strong>horário de Brasília</strong> (UTC-3), independente do fuso do seu dispositivo.
              </span>
            </div>
            {(() => {
              const totalEstimate = targets.count + (includeCold ? (coldCount || 0) : 0);
              const canSend = totalEstimate > 0;
              const countLbl = includeCold && coldCount != null ? `~${totalEstimate}` : String(totalEstimate);
              return scheduledFor ? (
                <button
                  className="ad-btn ad-btn-primary ad-btn-lg"
                  disabled={busy || !canSend}
                  onClick={schedule}
                >
                  {busy ? 'Agendando…' : `Agendar pra ${scheduledFor ? fmtDateShort(brasiliaInputToUtcIso(scheduledFor)) : ''} (Brasília) · ${countLbl} cadastros`}
                </button>
              ) : (
                <>
                  <button
                    className="ad-btn ad-btn-primary ad-btn-lg"
                    disabled={busy || !canSend}
                    onClick={() => setConfirmOpen(true)}
                  >
                    {busy ? 'Iniciando…' : `Disparar agora pros ${countLbl} cadastros${includeCold && coldCount != null ? ' (quentes + frios)' : ''}`}
                  </button>
                  <p style={{margin: '8px 0 0', fontSize: 11, color: 'rgba(247,245,242,0.55)', fontStyle: 'italic', textAlign: 'center'}}>
                    ↺ O disparo roda no servidor — você pode fechar essa página depois de iniciar. Se algo travar, o sistema retoma sozinho em ~1 min.
                  </p>
                </>
              );
            })()}
            {progress && progress.total > 0 && (
              <div className="ad-bc-progress">
                <div className="ad-bc-progress-track">
                  <div className="ad-bc-progress-fill" style={{width: `${Math.round((progress.processed / progress.total) * 100)}%`}}></div>
                </div>
                <p className="ad-bc-progress-label">
                  Enviando <strong>{progress.processed}</strong> de <strong>{progress.total}</strong>
                  {progress.failed > 0 && <span style={{color:'#d97757'}}> · {progress.failed} falharam</span>}
                </p>
              </div>
            )}
            {result && (
              <div className={'ad-bc-result ' + (result.ok ? 'is-ok' : 'is-err')}>
                {result.type === 'schedule' && result.ok && <p>✓ Agendado pra <strong>{fmtDate(result.scheduledFor)}</strong> (horário de Brasília). O sistema vai disparar automaticamente.</p>}
                {result.type === 'test' && result.ok && <p>✓ Teste enviado pra <strong>{testEmail}</strong>. Confere a caixa de entrada (ou spam).</p>}
                {result.type === 'resend' && result.ok && (
                  <>
                    <p>✓ Reenvio concluído: <strong>{result.sent}</strong> e-mails enviados com sucesso.</p>
                    {result.failed > 0 && <p>{result.failed} falharam novamente. Você pode reenviar de novo pelo modal de destinatários do novo registro.</p>}
                  </>
                )}
                {result.type === 'started' && result.ok && (
                  <>
                    <p style={{fontSize: 15, fontWeight: 600, color: '#a8d4a8', margin: '0 0 8px'}}>▶ Disparo iniciado no servidor</p>
                    <p style={{margin: '0 0 8px'}}>{result.message}</p>
                    <p style={{margin: 0, fontSize: 12, color: 'rgba(247,245,242,0.6)', fontStyle: 'italic'}}>
                      ID: <code>{result.broadcastId}</code> — este disparo continua rodando mesmo se você fechar essa página. Pode acompanhar o resultado no histórico embaixo, ou voltar depois.
                    </p>
                  </>
                )}
                {result.type === 'real' && result.ok && (
                  <>
                    <p><strong>{result.sent}</strong> e-mails enviados com sucesso.</p>
                    {result.failed > 0 && <p>{result.failed} falharam.</p>}
                    {result.partial && <p style={{color: '#d97757'}}>Parcial: processados {result.processed} de {result.total}. Repita o disparo (os já-enviados não voltam, mas a função não tem dedupe entre runs — use filtro pra evitar duplicar).</p>}
                    {result.serverSideCompleted && <p style={{fontSize: 12, color: 'rgba(168,212,168,0.85)', fontStyle: 'italic', marginTop: 8}}>✓ Concluído automaticamente pelo servidor.</p>}
                  </>
                )}
                {!result.ok && <p>Erro: {result.error || 'desconhecido'}</p>}
                {result.errors && result.errors.length > 0 && (
                  <details><summary>Primeiros erros</summary><ul>{result.errors.map((e, i) => <li key={i}>{e}</li>)}</ul></details>
                )}
                {result.breakdown && <BroadcastBreakdown breakdown={result.breakdown} />}
              </div>
            )}
          </section>
        </div>

        <div className="ad-broadcast-preview">
          <section className="ad-widget">
            <header className="ad-widget-head">
              <span className="ad-widget-eyebrow">Como vai aparecer</span>
              <h2 className="ad-widget-title">Pré-visualização</h2>
            </header>
            <div className="ad-bc-preview">
              <p className="ad-bc-preview-subject"><strong>Assunto:</strong> {subject.replace(/\{\{nome\}\}/g, 'Maria').replace(/\{\{material\}\}/g, 'o seu material')}</p>
              <p style={{margin: '0 0 10px', fontSize: 11, color: 'rgba(247,245,242,0.55)', fontStyle: 'italic', padding: '8px 12px', background: 'rgba(218,189,169,0.08)', border: '1px dashed rgba(218,189,169,0.3)'}}>
                Aqui é só pré-visualização. Os links de <strong>reduzir frequência</strong> e <strong>descadastrar</strong> só ficam válidos no e-mail enviado de verdade (cada destinatário recebe uma URL única assinada). Pra testar de fato, clica em <strong>"Enviar teste"</strong> mais abaixo e clica no link no e-mail que chegar.
              </p>
              <iframe className="ad-bc-preview-frame" srcDoc={previewHtml} title="Pré-visualização" />
            </div>
          </section>
        </div>
      </div>

      {/* Agendamentos pendentes */}
      {scheduledList !== null && scheduledList.length > 0 && (
        <section className="ad-widget ad-bc-scheduled">
          <header className="ad-widget-head">
            <span className="ad-widget-eyebrow">Agendados</span>
            <h2 className="ad-widget-title">Disparos pendentes</h2>
          </header>
          <table className="ad-bc-history-table">
            <thead>
              <tr>
                <th>Quando</th>
                <th>Assunto</th>
                <th>Filtro</th>
                <th style={{textAlign:'right'}}>Destinatários</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {scheduledList.map((s) => (
                <tr key={s.id}>
                  <td className="ad-bc-history-date" style={{color: 'var(--sand)'}}>{fmtDate(s.scheduledFor)}</td>
                  <td className="ad-bc-history-subject">{s.subject}</td>
                  <td className="ad-bc-history-filter">{s.filterSummary}</td>
                  <td style={{textAlign:'right'}}>{s.targetCount != null ? s.targetCount : '—'}</td>
                  <td style={{textAlign:'right', whiteSpace:'nowrap'}}>
                    <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => runScheduledNow(s.id)} disabled={busy} style={{marginRight: 6}}>Executar agora</button>
                    <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => cancelScheduled(s.id)} disabled={busy}>Cancelar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* Histórico de disparos já feitos */}
      <section className="ad-widget ad-bc-history">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">Histórico</span>
          <h2 className="ad-widget-title">Disparos já feitos</h2>
        </header>
        {loadingHistory ? (
          <p className="ad-bc-empty">Carregando…</p>
        ) : !history || history.length === 0 ? (
          <p className="ad-bc-empty">Nenhum disparo feito ainda.</p>
        ) : (
          <table className="ad-bc-history-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>Assunto</th>
                <th>Filtro</th>
                <th style={{textAlign:'right'}}>Enviados</th>
                <th style={{textAlign:'right'}}>Falharam</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => {
                const processed = (h.sent || 0) + (h.failed || 0);
                const isIncomplete = h.total && processed < h.total && !h.resendOf;
                return (
                <tr key={h.id}>
                  <td className="ad-bc-history-date">{fmtDate(h.sentAt)}</td>
                  <td className="ad-bc-history-subject">{h.subject}</td>
                  <td className="ad-bc-history-filter">{h.filterSummary || 'todos'}</td>
                  <td style={{textAlign:'right'}}>
                    <strong>{h.sent}</strong> / {h.total}
                    {isIncomplete && <div style={{fontSize:10, color:'#d97757', marginTop:2}}>incompleto · {h.total - processed} faltam</div>}
                  </td>
                  <td style={{textAlign:'right'}}>{h.failed > 0 ? <span style={{color:'#d97757'}}>{h.failed}</span> : '—'}</td>
                  <td style={{textAlign:'right', whiteSpace:'nowrap'}}>
                    {isIncomplete && (
                      <button className="ad-btn ad-btn-primary ad-btn-sm" style={{marginRight: 6}} onClick={() => resumeBroadcast(h)}>Continuar</button>
                    )}
                    {h.failed > 0 && (
                      <button
                        className="ad-btn ad-btn-sm"
                        style={{marginRight: 6, background: '#d97757', color: '#F7F5F2', borderColor: '#d97757'}}
                        title={`Reenvia SÓ pros ${h.failed} e-mails que falharam nesse disparo (mesmo assunto e HTML original)`}
                        onClick={() => resendFailed(h.id, h.failed)}
                      >↻ Reenviar {h.failed} falha{h.failed === 1 ? '' : 's'}</button>
                    )}
                    <button className="ad-btn ad-btn-ghost ad-btn-sm" style={{marginRight: 6}} onClick={() => openRecipients(h)}>Ver destinatários</button>
                    <button
                      className="ad-btn ad-btn-sm"
                      style={{color: '#d97757', borderColor: 'transparent', background: 'transparent'}}
                      title="Excluir disparo"
                      onClick={async () => {
                        if (!confirm(`Excluir DEFINITIVAMENTE o disparo "${h.subject}"?\n\nApaga registro, destinatarios e agendamento. Nao da pra desfazer.`)) return;
                        try {
                          await api('/api/broadcast-delete', {method: 'POST', body: JSON.stringify({id: h.id})});
                          loadHistory();
                        } catch (err) { alert('Falha ao excluir: ' + err.message); }
                      }}
                    >⊘</button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {recipientsModal && (
        <div className="ad-modal-bg" onClick={(e) => e.target === e.currentTarget && setRecipientsModal(null)}>
          <div className="ad-modal-card ad-modal-card-wide">
            <header className="ad-rec-head">
              <span className="ad-widget-eyebrow">Destinatários</span>
              <h3>{recipientsModal.subject}</h3>
              {recipientsModal.recipients && recipientsModal.recipients.filter((r) => r.status === 'failed').length > 0 && (
                <button
                  className="ad-btn ad-btn-primary ad-btn-sm"
                  onClick={() => resendFailed(recipientsModal.broadcastId, recipientsModal.recipients.filter((r) => r.status === 'failed').length)}
                >
                  ↻ Reenviar pros que falharam ({recipientsModal.recipients.filter((r) => r.status === 'failed').length})
                </button>
              )}
              <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => setRecipientsModal(null)}>Fechar</button>
            </header>
            {recipientsModal.loading ? (
              <p className="ad-bc-empty">Carregando…</p>
            ) : recipientsModal.error ? (
              <p className="ad-bc-empty" style={{color:'#d97757'}}>Erro: {recipientsModal.error}</p>
            ) : !recipientsModal.recipients || recipientsModal.recipients.length === 0 ? (
              <p className="ad-bc-empty">Sem registro de destinatários para esse disparo.</p>
            ) : (
              <>
                <div className="ad-rec-summary">
                  <span><strong>{recipientsModal.recipients.length}</strong> total</span>
                  <span style={{color:'#819470'}}><strong>{recipientsModal.recipients.filter((r) => r.status === 'sent').length}</strong> entregues</span>
                  <span style={{color:'#d97757'}}><strong>{recipientsModal.recipients.filter((r) => r.status === 'failed').length}</strong> falharam</span>
                </div>
                <div className="ad-rec-table-wrap">
                  <table className="ad-bc-history-table ad-rec-table">
                    <thead>
                      <tr>
                        <th>Status</th>
                        <th>E-mail</th>
                        <th>Nome</th>
                        <th>Horário</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recipientsModal.recipients.map((r, i) => (
                        <tr key={r.email + i}>
                          <td>
                            <span className={'ad-rec-badge ' + (r.status === 'sent' ? 'is-ok' : 'is-err')}>
                              {r.status === 'sent' ? '✓ enviado' : '✗ falhou'}
                            </span>
                          </td>
                          <td className="ad-bc-history-subject">{r.email}</td>
                          <td>{r.nome || <span style={{color:'rgba(247,245,242,0.4)'}}>—</span>}</td>
                          <td className="ad-bc-history-date">{r.sentAt ? fmtDate(r.sentAt) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {confirmOpen && (
        <div className="ad-modal-bg" onClick={(e) => e.target === e.currentTarget && setConfirmOpen(false)}>
          <div className="ad-modal-card">
            <h3>Confirmar disparo</h3>
            <p>
              Você vai enviar este e-mail pra <strong>{targets.count}</strong> {targets.count === 1 ? 'lead quente' : 'leads quentes'}
              {includeCold && coldCount != null && <> + <strong style={{color:'#B89579'}}>~{coldCount}</strong> leads frios da base (dedupe automático no envio)</>}
              .
            </p>
            <p>Total estimado: <strong>{includeCold && coldCount != null ? `~${targets.count + coldCount}` : targets.count}</strong> {(targets.count + (includeCold ? (coldCount || 0) : 0)) === 1 ? 'pessoa' : 'pessoas'}. Essa ação é definitiva e não dá pra desfazer.</p>
            <p>Assunto: <em>{subject}</em></p>
            <div className="ad-modal-actions">
              <button className="ad-btn ad-btn-ghost" onClick={() => setConfirmOpen(false)}>Cancelar</button>
              <button className="ad-btn ad-btn-primary" onClick={sendReal}>Disparar agora</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================
   WHATSAPP PANEL — modulo de disparo via Cloud API oficial da Meta
   Fase 1 / MVP: configuracao + status + (proximos commits) templates,
   contatos, opt-outs, campanhas, webhook, dashboard.
   ============================================================ */

const WA_SUB_VIEWS = [
  {id: 'poli',       label: 'Poli Digital', hint: 'Canal Poli · teste de envio · status'},
  {id: 'dashboard',  label: 'Dashboard',  hint: 'Visao geral · saude · alertas'},
  {id: 'campaigns',  label: 'Campanhas',  hint: 'Disparos planejados e em curso'},
  {id: 'contacts',   label: 'Contatos',   hint: 'Base com opt-in'},
  {id: 'templates',  label: 'Templates',  hint: 'Modelos aprovados pela Meta'},
  {id: 'conversas',  label: 'Conversas',  hint: 'Respostas dos contatos'},
  {id: 'optouts',    label: 'Opt-outs',   hint: 'Quem pediu sair'},
  {id: 'audit',      label: 'Auditoria',  hint: 'Log forense'},
  {id: 'config',     label: 'Configuração', hint: 'API Meta + limites'},
];

// Tela do canal Poli Digital · fase 1 do adapter. Mostra status das
// env vars, faz healthcheck da API Poli, e permite enviar UMA mensagem
// de teste pra um contactId ja existente na Poli.
const WAPoliScreen = () => {
  const [status, setStatus] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [testContact, setTestContact] = React.useState('');
  const [testText, setTestText] = React.useState('Teste de envio pela API — Bastidores da Sindicatura');
  const [busy, setBusy] = React.useState(false);
  const [testResult, setTestResult] = React.useState(null);

  // Busca de contatos
  const [contactQuery, setContactQuery] = React.useState('');
  const [contactSearchBy, setContactSearchBy] = React.useState('name'); // 'name' | 'phone'
  const [contactResults, setContactResults] = React.useState(null);
  const [contactBusy, setContactBusy] = React.useState(false);

  // Templates HSM
  const [templates, setTemplates] = React.useState(null);
  const [templatesLoading, setTemplatesLoading] = React.useState(false);
  const [tplContact, setTplContact] = React.useState('');
  const [tplName, setTplName] = React.useState('');
  const [tplId, setTplId] = React.useState('');
  const [tplLang, setTplLang] = React.useState('pt_BR');
  const [tplParams, setTplParams] = React.useState('');
  const [tplBusy, setTplBusy] = React.useState(false);
  const [tplResult, setTplResult] = React.useState(null);

  const loadStatus = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await api('/api/wa-poli-status');
      setStatus(res);
    } catch (e) { setStatus({error: e.message}); }
    finally { setLoading(false); }
  }, []);
  React.useEffect(() => { loadStatus(); }, [loadStatus]);

  const sendTest = async () => {
    if (!testContact.trim() || !testText.trim()) return;
    setBusy(true); setTestResult(null);
    try {
      const res = await api('/api/wa-poli-send-test', {
        method: 'POST',
        body: JSON.stringify({contactId: testContact.trim(), text: testText}),
      });
      setTestResult({ok: true, ...res});
    } catch (e) {
      setTestResult({ok: false, error: e.message});
    } finally { setBusy(false); }
  };

  const searchContacts = async () => {
    if (!contactQuery.trim()) return;
    setContactBusy(true); setContactResults(null);
    try {
      const qs = new URLSearchParams();
      qs.append(contactSearchBy, contactQuery.trim());
      qs.append('limit', '20');
      const res = await api('/api/wa-poli-contacts-search?' + qs.toString());
      setContactResults(res);
    } catch (e) {
      setContactResults({ok: false, error: e.message});
    } finally { setContactBusy(false); }
  };

  const loadTemplates = async () => {
    setTemplatesLoading(true); setTemplates(null);
    try {
      const res = await api('/api/wa-poli-templates');
      setTemplates(res);
    } catch (e) {
      setTemplates({ok: false, error: e.message});
    } finally { setTemplatesLoading(false); }
  };

  const sendTemplateTest = async () => {
    if (!tplContact.trim() || (!tplName.trim() && !tplId.trim())) return;
    setTplBusy(true); setTplResult(null);
    const bodyParams = tplParams
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const res = await api('/api/wa-poli-send-template', {
        method: 'POST',
        body: JSON.stringify({
          contactId: tplContact.trim(),
          templateName: tplName.trim() || undefined,
          templateId: tplId.trim() || undefined,
          language: tplLang.trim() || 'pt_BR',
          bodyParams: bodyParams.length ? bodyParams : undefined,
        }),
      });
      setTplResult(res);
    } catch (e) {
      setTplResult({ok: false, error: e.message});
    } finally { setTplBusy(false); }
  };

  const env = status?.env || {};
  const ping = status?.ping || {};
  const envOk = env.apiToken && env.customerId && env.channelId && env.userId;
  const dot = (ok, txt) => (
    <span style={{display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12}}>
      <span style={{display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: ok ? '#5b8caf' : '#d97757'}}></span>
      <span>{txt}</span>
    </span>
  );

  return (
    <div>
      <div style={{padding: 14, background: 'rgba(91,140,175,0.08)', border: '1px solid rgba(91,140,175,0.25)', marginBottom: 16}}>
        <p style={{margin: 0, fontSize: 13, color: 'rgba(247,245,242,0.85)'}}>
          <strong style={{color: '#5b8caf'}}>Poli Digital</strong> · BSP intermediário que fala com a Meta Cloud API pela HubStation. Independente do canal "Meta direto" (que também existe aqui).
        </p>
      </div>

      <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16}}>

        {/* Env vars da Poli */}
        <section className="ad-widget">
          <header className="ad-widget-head">
            <span className="ad-widget-eyebrow">1 · Credenciais Poli</span>
            <h2 className="ad-widget-title">Variáveis de ambiente</h2>
          </header>
          <p className="ad-bc-drafts-lead">
            Configuráveis apenas via Netlify (Site settings → Environment variables). O token fica sempre server-side.
          </p>
          <table style={{width: '100%', fontSize: 13, marginTop: 12}}>
            <tbody>
              {[
                ['POLI_API_TOKEN', env.apiToken, env.tokenStartsWith],
                ['POLI_CUSTOMER_ID', env.customerId, env.last4CustomerId],
                ['POLI_CHANNEL_ID', env.channelId, env.channelIdMasked],
                ['POLI_USER_ID', env.userId, env.last4UserId],
              ].map(([name, ok, hint]) => (
                <tr key={name} style={{borderBottom: '1px dashed rgba(247,245,242,0.08)'}}>
                  <td style={{padding: '8px 0', fontFamily: 'monospace', fontSize: 11, color: 'rgba(247,245,242,0.85)'}}>{name}</td>
                  <td style={{padding: '8px 0', textAlign: 'right'}}>
                    {ok
                      ? <span style={{color: '#a8d4a8', fontSize: 11, fontWeight: 700}}>✓ OK{hint ? ' · ' + hint : ''}</span>
                      : <span style={{color: '#d97757', fontSize: 11, fontWeight: 700}}>⊘ FALTANDO</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={loadStatus} disabled={loading} style={{marginTop: 12}}>
            {loading ? 'Atualizando…' : '↻ Verificar credenciais'}
          </button>
        </section>

        {/* Ping/status */}
        <section className="ad-widget">
          <header className="ad-widget-head">
            <span className="ad-widget-eyebrow">2 · Diagnóstico</span>
            <h2 className="ad-widget-title">Conexão com a Poli</h2>
          </header>
          {loading && !status ? <p className="ad-bc-empty">Carregando…</p>
            : !envOk ? <p style={{margin: 0, color: '#d97757', fontSize: 13}}>Configure as env vars primeiro.</p>
            : ping.ok ? (
              <>
                <p style={{margin: '0 0 10px'}}>{dot(true, 'Conectado')}</p>
                <table style={{width: '100%', fontSize: 12}}>
                  <tbody>
                    <tr><td style={{padding: '4px 0', color: 'rgba(247,245,242,0.55)'}}>Latência</td><td style={{textAlign: 'right', fontFamily: 'monospace'}}>{ping.latency}ms</td></tr>
                    <tr><td style={{padding: '4px 0', color: 'rgba(247,245,242,0.55)'}}>Endpoint OK</td><td style={{textAlign: 'right', fontFamily: 'monospace'}}>{ping.via || 'default'}</td></tr>
                    <tr><td style={{padding: '4px 0', color: 'rgba(247,245,242,0.55)'}}>Customer ID</td><td style={{textAlign: 'right', fontFamily: 'monospace'}}>{ping.customerId}</td></tr>
                    <tr><td style={{padding: '4px 0', color: 'rgba(247,245,242,0.55)'}}>Channel ID</td><td style={{textAlign: 'right', fontFamily: 'monospace'}}>{ping.channelId}</td></tr>
                    <tr><td style={{padding: '4px 0', color: 'rgba(247,245,242,0.55)'}}>User ID</td><td style={{textAlign: 'right', fontFamily: 'monospace'}}>{ping.userId}</td></tr>
                  </tbody>
                </table>
                {ping.tried && ping.tried.length > 0 && (
                  <details style={{marginTop: 10}}>
                    <summary style={{cursor: 'pointer', fontSize: 11, color: 'rgba(247,245,242,0.5)'}}>Endpoints que falharam antes ({ping.tried.length})</summary>
                    <pre style={{margin: '6px 0 0', padding: 8, background: 'rgba(0,0,0,0.25)', fontSize: 10, overflow: 'auto', color: 'rgba(217,119,87,0.85)'}}>{JSON.stringify(ping.tried, null, 2)}</pre>
                  </details>
                )}
              </>
            ) : (
              <>
                <p style={{margin: '0 0 10px'}}>{dot(false, 'Sem conexão')}</p>
                <div style={{padding: 10, background: 'rgba(0,0,0,0.25)', fontFamily: 'monospace', fontSize: 11, color: '#d97757'}}>{ping.error || 'erro desconhecido'}</div>
                {ping.tried && ping.tried.length > 0 && (
                  <details style={{marginTop: 10}} open>
                    <summary style={{cursor: 'pointer', fontSize: 11, color: 'rgba(247,245,242,0.55)'}}>Todos endpoints testados</summary>
                    <pre style={{margin: '6px 0 0', padding: 8, background: 'rgba(0,0,0,0.25)', fontSize: 10, overflow: 'auto', color: 'rgba(217,119,87,0.85)'}}>{JSON.stringify(ping.tried, null, 2)}</pre>
                  </details>
                )}
              </>
            )}
        </section>

        {/* Envio de teste */}
        <section className="ad-widget" style={{gridColumn: '1 / -1'}}>
          <header className="ad-widget-head">
            <span className="ad-widget-eyebrow">3 · Teste</span>
            <h2 className="ad-widget-title">Enviar mensagem de teste</h2>
          </header>
          <p className="ad-bc-drafts-lead">
            Envia uma mensagem de texto pra <strong>UM contato que já existe no seu painel Poli</strong>. Use pra validar credenciais e canal antes de escalar.
          </p>
          <div style={{padding: 12, background: 'rgba(217,119,87,0.08)', border: '1px dashed rgba(217,119,87,0.35)', marginTop: 12, marginBottom: 16, fontSize: 12, color: '#d97757'}}>
            ⚠ Este endpoint envia <strong>texto livre</strong>, que a Meta só aceita dentro da janela de 24h após a última mensagem do contato. Pra iniciar conversa fria (business-initiated), a Poli precisa expor <strong>endpoint de template</strong> — ainda não tenho essa parte da doc. Enquanto isso, esse teste só funciona pra contatos que já falaram com você recentemente.
          </div>
          {/* Busca de contato — descobre o ID sem sair do admin */}
          <div style={{padding: 12, background: 'rgba(91,140,175,0.06)', border: '1px solid rgba(91,140,175,0.25)', marginBottom: 14}}>
            <p style={{margin: '0 0 10px', fontSize: 12, fontWeight: 700, color: '#5b8caf', textTransform: 'uppercase', letterSpacing: '0.1em'}}>Buscar Contact ID</p>
            <div style={{display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap'}}>
              <select value={contactSearchBy} onChange={(e) => setContactSearchBy(e.target.value)} style={{padding: '8px 10px', fontSize: 12, background: 'transparent', border: '1px solid rgba(247,245,242,0.2)', color: 'rgba(247,245,242,0.85)'}}>
                <option value="name">por nome</option>
                <option value="phone">por telefone</option>
              </select>
              <input type="text" value={contactQuery} onChange={(e) => setContactQuery(e.target.value)}
                placeholder={contactSearchBy === 'name' ? 'ex: Juliana' : 'ex: 11988411181'}
                style={{flex: 1, minWidth: 180, padding: '8px 10px', fontSize: 13, background: 'transparent', border: '1px solid rgba(247,245,242,0.2)', color: 'rgba(247,245,242,0.9)'}}
                onKeyDown={(e) => e.key === 'Enter' && searchContacts()} />
              <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={searchContacts} disabled={contactBusy || !envOk || !contactQuery.trim()}>
                {contactBusy ? 'Buscando…' : '🔍 Buscar'}
              </button>
            </div>
            {contactResults && (
              <div style={{marginTop: 10}}>
                {contactResults.ok ? (
                  contactResults.count > 0 ? (
                    <table style={{width: '100%', fontSize: 12, marginTop: 6}}>
                      <thead>
                        <tr style={{borderBottom: '1px solid rgba(247,245,242,0.12)'}}>
                          <th style={{textAlign: 'left', padding: '6px 4px', color: 'rgba(247,245,242,0.55)', fontWeight: 500}}>Nome</th>
                          <th style={{textAlign: 'left', padding: '6px 4px', color: 'rgba(247,245,242,0.55)', fontWeight: 500}}>Telefone</th>
                          <th style={{textAlign: 'left', padding: '6px 4px', color: 'rgba(247,245,242,0.55)', fontWeight: 500}}>Contact ID</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {contactResults.contacts.map((c) => (
                          <tr key={c.contactId} style={{borderBottom: '1px dashed rgba(247,245,242,0.06)'}}>
                            <td style={{padding: '6px 4px'}}>{c.name || <em style={{color: 'rgba(247,245,242,0.35)'}}>sem nome</em>}</td>
                            <td style={{padding: '6px 4px', fontFamily: 'monospace', fontSize: 11}}>{c.phone || '—'}</td>
                            <td style={{padding: '6px 4px', fontFamily: 'monospace', color: '#5b8caf'}}>{c.contactId}</td>
                            <td style={{padding: '6px 4px', textAlign: 'right'}}>
                              <button className="ad-btn ad-btn-ghost ad-btn-sm" style={{fontSize: 10, padding: '4px 8px'}}
                                onClick={() => { setTestContact(String(c.contactId)); setTplContact(String(c.contactId)); }}>
                                usar
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p style={{margin: '6px 0 0', fontSize: 12, color: 'rgba(247,245,242,0.5)'}}>Nenhum contato encontrado. Se o contato ainda não existir na Poli, mande um "oi" pelo WhatsApp pra criar automaticamente.</p>
                  )
                ) : (
                  <>
                    <p style={{margin: '6px 0 0', fontSize: 12, color: '#d97757'}}>⊘ {contactResults.error}</p>
                    {contactResults.tried && contactResults.tried.length > 0 && (
                      <details style={{marginTop: 6}}>
                        <summary style={{cursor: 'pointer', fontSize: 11, color: 'rgba(247,245,242,0.55)'}}>Rotas testadas ({contactResults.tried.length})</summary>
                        <pre style={{margin: '4px 0 0', padding: 6, background: 'rgba(0,0,0,0.25)', fontSize: 10, overflow: 'auto', maxHeight: 200, color: 'rgba(217,119,87,0.85)'}}>{JSON.stringify(contactResults.tried, null, 2)}</pre>
                      </details>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <label className="ad-bc-field">
            <span className="ad-bc-label">Contact ID na Poli</span>
            <input type="text" value={testContact} onChange={(e) => setTestContact(e.target.value)} placeholder="ex: 123456" style={{fontFamily: 'monospace'}} />
            <span className="ad-bc-hint">Use a busca acima ou digite direto se já souber.</span>
          </label>
          <label className="ad-bc-field">
            <span className="ad-bc-label">Mensagem</span>
            <textarea rows={3} value={testText} onChange={(e) => setTestText(e.target.value)} />
          </label>
          <button className="ad-btn ad-btn-primary ad-btn-lg" onClick={sendTest} disabled={busy || !envOk || !testContact.trim() || !testText.trim()}>
            {busy ? 'Enviando…' : '▶ Enviar teste'}
          </button>
          {testResult && (
            <div style={{marginTop: 14, padding: 12, background: testResult.ok ? 'rgba(168,212,168,0.12)' : 'rgba(217,119,87,0.12)', border: `1px solid ${testResult.ok ? '#a8d4a8' : '#d97757'}`, fontSize: 13}}>
              {testResult.ok
                ? <p style={{margin: 0, color: '#a8d4a8'}}>✓ Enviado. A Poli aceitou o request.</p>
                : <p style={{margin: 0, color: '#d97757'}}>⊘ Falhou: {testResult.error}</p>}
              <details style={{marginTop: 8}}>
                <summary style={{cursor: 'pointer', fontSize: 11, color: 'rgba(247,245,242,0.55)'}}>Resposta completa</summary>
                <pre style={{margin: '8px 0 0', padding: 8, background: 'rgba(0,0,0,0.25)', fontSize: 11, overflow: 'auto', maxHeight: 300}}>{JSON.stringify(testResult, null, 2)}</pre>
              </details>
            </div>
          )}
        </section>

        {/* Enviar TEMPLATE (HSM) — pra iniciar conversa fora da janela 24h */}
        <section className="ad-widget" style={{gridColumn: '1 / -1'}}>
          <header className="ad-widget-head">
            <span className="ad-widget-eyebrow">4 · Template (HSM)</span>
            <h2 className="ad-widget-title">Enviar template aprovado</h2>
          </header>
          <p className="ad-bc-drafts-lead">
            Templates são obrigatórios pra iniciar conversa fora da janela 24h. Este teste envia UM template pra 1 contato Poli. Se der certo, a gente escala pra broadcast.
          </p>
          <div style={{padding: 12, background: 'rgba(91,140,175,0.08)', border: '1px dashed rgba(91,140,175,0.35)', marginTop: 12, marginBottom: 16, fontSize: 12, color: 'rgba(247,245,242,0.75)'}}>
            Como a doc da Poli não deixa claro qual é o endpoint oficial de template, este chamador <strong>tenta várias rotas</strong> (send_notification, send_template, send_hsm) e vários formatos de body. A resposta mostra qual funcionou e o que foi enviado — se falhar, dá pra ajustar aqui na hora.
          </div>

          {/* Botao pra listar templates */}
          <div style={{marginBottom: 14}}>
            <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={loadTemplates} disabled={templatesLoading || !envOk}>
              {templatesLoading ? 'Buscando…' : '↻ Listar templates aprovados'}
            </button>
            {templates && (
              <details style={{marginTop: 10}} open>
                <summary style={{cursor: 'pointer', fontSize: 12, color: 'rgba(247,245,242,0.7)'}}>
                  {templates.ok ? `✓ ${templates.via} respondeu` : `⊘ ${templates.error || 'falhou'}`}
                </summary>
                <pre style={{margin: '8px 0 0', padding: 10, background: 'rgba(0,0,0,0.25)', fontSize: 11, overflow: 'auto', maxHeight: 260}}>{JSON.stringify(templates, null, 2)}</pre>
              </details>
            )}
          </div>

          <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12}}>
            <label className="ad-bc-field">
              <span className="ad-bc-label">Contact ID na Poli</span>
              <input type="text" value={tplContact} onChange={(e) => setTplContact(e.target.value)} placeholder="ex: 123456" style={{fontFamily: 'monospace'}} />
            </label>
            <label className="ad-bc-field">
              <span className="ad-bc-label">Nome do template</span>
              <input type="text" value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="ex: boas_vindas" style={{fontFamily: 'monospace'}} />
              <span className="ad-bc-hint">Igual está no painel Poli</span>
            </label>
            <label className="ad-bc-field">
              <span className="ad-bc-label">ID do template (opcional)</span>
              <input type="text" value={tplId} onChange={(e) => setTplId(e.target.value)} placeholder="numérico" style={{fontFamily: 'monospace'}} />
              <span className="ad-bc-hint">Se o nome não bater, usa o ID</span>
            </label>
            <label className="ad-bc-field">
              <span className="ad-bc-label">Idioma</span>
              <input type="text" value={tplLang} onChange={(e) => setTplLang(e.target.value)} placeholder="pt_BR" style={{fontFamily: 'monospace'}} />
            </label>
          </div>
          <label className="ad-bc-field" style={{marginTop: 12}}>
            <span className="ad-bc-label">Parâmetros do corpo (separados por |)</span>
            <input type="text" value={tplParams} onChange={(e) => setTplParams(e.target.value)} placeholder="ex: Juliana|Bastidores da Sindicatura" />
            <span className="ad-bc-hint">Se o template tem {"{{1}} {{2}}"}, coloca "valor1|valor2". Deixa vazio se o template não tem variáveis.</span>
          </label>
          <button className="ad-btn ad-btn-primary ad-btn-lg" onClick={sendTemplateTest} disabled={tplBusy || !envOk || !tplContact.trim() || (!tplName.trim() && !tplId.trim())} style={{marginTop: 12}}>
            {tplBusy ? 'Enviando template…' : '▶ Enviar template de teste'}
          </button>

          {tplResult && (
            <div style={{marginTop: 14, padding: 12, background: tplResult.ok ? 'rgba(168,212,168,0.12)' : 'rgba(217,119,87,0.12)', border: `1px solid ${tplResult.ok ? '#a8d4a8' : '#d97757'}`, fontSize: 13}}>
              {tplResult.ok
                ? <p style={{margin: 0, color: '#a8d4a8'}}>✓ Enviado via <code>{tplResult.via}</code>. A Poli aceitou o request. Confira no seu WhatsApp.</p>
                : <p style={{margin: 0, color: '#d97757'}}>⊘ Falhou: {tplResult.error}</p>}
              {tplResult.bodySent && (
                <details style={{marginTop: 8}}>
                  <summary style={{cursor: 'pointer', fontSize: 11, color: 'rgba(247,245,242,0.6)'}}>Body enviado</summary>
                  <pre style={{margin: '6px 0 0', padding: 8, background: 'rgba(0,0,0,0.25)', fontSize: 10, overflow: 'auto'}}>{JSON.stringify(tplResult.bodySent, null, 2)}</pre>
                </details>
              )}
              {tplResult.tried && tplResult.tried.length > 0 && (
                <details style={{marginTop: 8}} open={!tplResult.ok}>
                  <summary style={{cursor: 'pointer', fontSize: 11, color: 'rgba(247,245,242,0.6)'}}>Endpoints testados ({tplResult.tried.length})</summary>
                  <pre style={{margin: '6px 0 0', padding: 8, background: 'rgba(0,0,0,0.25)', fontSize: 10, overflow: 'auto', maxHeight: 260}}>{JSON.stringify(tplResult.tried, null, 2)}</pre>
                </details>
              )}
              <details style={{marginTop: 8}}>
                <summary style={{cursor: 'pointer', fontSize: 11, color: 'rgba(247,245,242,0.55)'}}>Resposta completa</summary>
                <pre style={{margin: '8px 0 0', padding: 8, background: 'rgba(0,0,0,0.25)', fontSize: 11, overflow: 'auto', maxHeight: 300}}>{JSON.stringify(tplResult, null, 2)}</pre>
              </details>
            </div>
          )}
        </section>

        {/* Gaps na doc */}
        <section className="ad-widget" style={{gridColumn: '1 / -1', borderColor: 'rgba(217,119,87,0.4)'}}>
          <header className="ad-widget-head">
            <span className="ad-widget-eyebrow" style={{color: '#d97757'}}>5 · Pendências</span>
            <h2 className="ad-widget-title">O que falta pra broadcast em massa</h2>
          </header>
          <p className="ad-bc-drafts-lead">
            Com o que já tem, dá pra enviar mensagem pra contatos JÁ EXISTENTES na Poli (texto na janela 24h + template testado acima). Pra campanha em massa cold, ainda faltam:
          </p>
          <ol style={{margin: '12px 0', paddingLeft: 20, fontSize: 13, lineHeight: 1.7, color: 'rgba(247,245,242,0.82)'}}>
            <li><strong>Endpoint pra CRIAR contato via API</strong> (por telefone E.164) — pra sincronizar nossos leads que ainda não estão no painel Poli</li>
            <li><strong>Confirmar qual endpoint de template funciona</strong> (o teste acima descobre isso — se passar, essa pendência sai)</li>
            <li><strong>Formato do webhook da Poli</strong> (URL a configurar + payload de delivery/read/reply/opt-out) — pra receber status dos envios</li>
          </ol>
          <p className="ad-bc-hint" style={{fontSize: 12, color: 'rgba(247,245,242,0.5)'}}>
            Quando o teste de template acima passar + você me passar os endpoints de criar contato e webhook, eu completo o adapter em 1-2 horas: sincronização de contatos, campanhas em massa, dashboard e recebimento de eventos.
          </p>
        </section>

      </div>
    </div>
  );
};

// Tela Templates (Meta direto): sincroniza os modelos aprovados pela Meta
// e permite enviar UM template de teste pra UM numero. E o primeiro envio
// real depois de conectar o numero.
const WA_TPL_STATUS = {
  APPROVED: {label: 'Aprovado', color: '#a8d4a8'},
  PENDING: {label: 'Em análise', color: '#e0c070'},
  REJECTED: {label: 'Rejeitado', color: '#d97757'},
  PAUSED: {label: 'Pausado', color: '#d97757'},
  DISABLED: {label: 'Desativado', color: '#d97757'},
};

const waTplBody = (t) => {
  const body = (t.components || []).find((c) => c.type === 'BODY');
  return body?.text || '';
};

const WATemplatesScreen = ({onSent}) => {
  const [templates, setTemplates] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [syncing, setSyncing] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [syncMsg, setSyncMsg] = React.useState('');

  const [tplKey, setTplKey] = React.useState('');
  const [to, setTo] = React.useState('');
  const [params, setParams] = React.useState([]);
  const [confirmOptIn, setConfirmOptIn] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [result, setResult] = React.useState(null);

  const load = React.useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const res = await api('/api/wa-templates');
      setTemplates(res.templates || []);
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  }, []);
  React.useEffect(() => { load(); }, [load]);

  const sync = async () => {
    setSyncing(true); setErr(''); setSyncMsg('');
    try {
      const res = await api('/api/wa-templates', {method: 'POST'});
      setTemplates(res.templates || []);
      setSyncMsg(`Sincronizado: ${res.saved} template(s) na Meta${res.removed ? `, ${res.removed} removido(s) daqui` : ''}.`);
    } catch (e) { setErr(e.message); }
    finally { setSyncing(false); }
  };

  const approved = (templates || []).filter((t) => t.status === 'APPROVED');
  const selected = approved.find((t) => `${t.name}__${t.language}` === tplKey) || null;
  const selectedBody = selected ? waTplBody(selected) : '';
  // Quantas variaveis {{1}}, {{2}}... o corpo do template pede
  const paramCount = React.useMemo(() => {
    const found = selectedBody.match(/\{\{\s*(\d+)\s*\}\}/g) || [];
    return found.reduce((max, m) => Math.max(max, parseInt(m.replace(/\D/g, ''), 10) || 0), 0);
  }, [selectedBody]);
  React.useEffect(() => { setParams(Array.from({length: paramCount}, () => '')); }, [tplKey, paramCount]);

  const canSend = selected && to.trim() && !sending && params.every((p) => p.trim());

  const send = async () => {
    if (!canSend) return;
    setSending(true); setResult(null);
    try {
      const res = await api('/api/wa-send-test', {
        method: 'POST',
        body: JSON.stringify({
          to: to.trim(),
          templateName: selected.name,
          language: selected.language,
          bodyParams: params,
          confirmOptIn,
        }),
      });
      setResult({ok: true, ...res});
      if (onSent) onSent();
    } catch (e) {
      setResult({ok: false, error: e.message});
    } finally { setSending(false); }
  };

  return (
    <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16}}>
      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">1 · Modelos</span>
          <h2 className="ad-widget-title">Templates da Meta</h2>
        </header>
        <p className="ad-bc-drafts-lead">
          Os templates são criados e aprovados no WhatsApp Manager da Meta. Aqui a gente só puxa a lista. Sincronize sempre que criar ou alterar um modelo lá.
        </p>
        <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={sync} disabled={syncing} style={{marginTop: 10}}>
          {syncing ? 'Sincronizando…' : '↻ Sincronizar com a Meta'}
        </button>
        {syncMsg && <p className="ad-bc-result is-ok" style={{marginTop: 10}}>{syncMsg}</p>}
        {err && <p className="ad-bc-result is-err" style={{marginTop: 10}}>Erro: {err}</p>}
        {loading && !templates && <p className="ad-bc-empty">Carregando…</p>}
        {templates && templates.length === 0 && (
          <p className="ad-bc-empty" style={{marginTop: 12}}>Nenhum template por aqui ainda. Clique em sincronizar.</p>
        )}
        <div style={{display: 'grid', gap: 10, marginTop: 14}}>
          {(templates || []).map((t) => {
            const st = WA_TPL_STATUS[t.status] || {label: t.status || 'Desconhecido', color: 'rgba(247,245,242,0.6)'};
            return (
              <div key={`${t.name}__${t.language}`} style={{padding: 12, background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(247,245,242,0.08)'}}>
                <div style={{display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'baseline'}}>
                  <strong style={{fontFamily: 'monospace', fontSize: 12, wordBreak: 'break-all'}}>{t.name}</strong>
                  <span style={{fontSize: 11, fontWeight: 700, color: st.color}}>{st.label}</span>
                </div>
                <div style={{fontSize: 11, color: 'rgba(247,245,242,0.55)', marginTop: 4}}>
                  Idioma: {t.language || '—'} · Categoria: {t.category || '—'}
                  {t.statusReason && t.statusReason !== 'NONE' ? ` · Motivo: ${t.statusReason}` : ''}
                </div>
                {waTplBody(t) && (
                  <p style={{margin: '8px 0 0', fontSize: 12, color: 'rgba(247,245,242,0.8)', whiteSpace: 'pre-wrap'}}>{waTplBody(t)}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">2 · Teste</span>
          <h2 className="ad-widget-title">Enviar template de teste</h2>
        </header>
        <p className="ad-bc-drafts-lead">
          Manda um template aprovado pra um número só. Use o seu próprio WhatsApp pra conferir como a mensagem chega. Cada número recebe no máximo uma mensagem por dia.
        </p>
        {approved.length === 0 ? (
          <p className="ad-bc-empty" style={{marginTop: 12}}>Ainda não há template aprovado. Sincronize ou aguarde a aprovação da Meta.</p>
        ) : (
          <>
            <label className="ad-bc-field">
              <span className="ad-bc-label">Template</span>
              <select value={tplKey} onChange={(e) => setTplKey(e.target.value)}>
                <option value="">Escolha…</option>
                {approved.map((t) => (
                  <option key={`${t.name}__${t.language}`} value={`${t.name}__${t.language}`}>{t.name} ({t.language})</option>
                ))}
              </select>
            </label>
            {selected && selectedBody && (
              <p style={{margin: '0 0 12px', padding: 10, fontSize: 12, background: 'rgba(0,0,0,0.2)', whiteSpace: 'pre-wrap', color: 'rgba(247,245,242,0.8)'}}>{selectedBody}</p>
            )}
            {params.map((p, i) => (
              <label className="ad-bc-field" key={i}>
                <span className="ad-bc-label">{`Variável {{${i + 1}}}`}</span>
                <input type="text" value={p} onChange={(e) => setParams(params.map((x, j) => (j === i ? e.target.value : x)))} />
              </label>
            ))}
            <label className="ad-bc-field">
              <span className="ad-bc-label">Número de destino</span>
              <input type="tel" value={to} onChange={(e) => setTo(e.target.value)} placeholder="11 99999-1234" />
              <span className="ad-bc-hint">DDD + número. O 55 do Brasil entra sozinho.</span>
            </label>
            <label style={{display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, color: 'rgba(247,245,242,0.8)', margin: '4px 0 14px'}}>
              <input type="checkbox" checked={confirmOptIn} onChange={(e) => setConfirmOptIn(e.target.checked)} style={{marginTop: 2}} />
              <span>O dono desse número autorizou receber mensagens do Bastidores por WhatsApp. A confirmação fica registrada.</span>
            </label>
            <button className="ad-btn ad-btn-sm" onClick={send} disabled={!canSend}>
              {sending ? 'Enviando…' : 'Enviar teste'}
            </button>
            {result && result.ok && (
              <p className="ad-bc-result is-ok" style={{marginTop: 12}}>Enviado pra {result.phone}. Confira o WhatsApp.</p>
            )}
            {result && !result.ok && (
              <p className="ad-bc-result is-err" style={{marginTop: 12}}>{result.error}</p>
            )}
          </>
        )}
      </section>
    </div>
  );
};

const WhatsAppPanel = ({onLogout, onBackToOverview}) => {
  const [subView, setSubView] = React.useState('config'); // comeca em config porque a env vars precisam ser setadas primeiro
  const [status, setStatus] = React.useState(null);
  const [loadingStatus, setLoadingStatus] = React.useState(false);

  const loadStatus = React.useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await api('/api/wa-status');
      setStatus(res);
    } catch (e) {
      setStatus({error: e.message});
    } finally { setLoadingStatus(false); }
  }, []);

  React.useEffect(() => { loadStatus(); }, [loadStatus]);

  // Faltam env vars? Bloqueia tudo menos a aba Configuracao e a Poli
  // (que tem env vars proprias e roda independente da Meta direct).
  const envReady = status && status.env && status.env.accessToken && status.env.phoneNumberId && status.env.wabaId;
  // Sub-views que NAO dependem das env vars da Meta direct
  const ALLOWED_WITHOUT_META = new Set(['config', 'poli']);

  return (
    <div className="ad-broadcast">
      <header className="ad-broadcast-head">
        <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onBackToOverview}>← Voltar à visão geral</button>
        <h1 className="ad-broadcast-title">WhatsApp · Cloud API oficial</h1>
        <div style={{display: 'flex', gap: 8}}>
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={loadStatus} disabled={loadingStatus}>
            {loadingStatus ? 'Atualizando…' : '↻ Atualizar status'}
          </button>
          <button className="ad-btn ad-btn-ghost ad-btn-sm" onClick={onLogout}>Sair</button>
        </div>
      </header>

      {/* Card de saúde rapida no topo */}
      <WAStatusCard status={status} loading={loadingStatus} />

      {/* Sub-nav */}
      <nav style={{display: 'flex', gap: 4, flexWrap: 'wrap', margin: '14px 0 22px', borderBottom: '1px solid rgba(247,245,242,0.1)', paddingBottom: 4}}>
        {WA_SUB_VIEWS.map((v) => {
          const disabled = !envReady && !ALLOWED_WITHOUT_META.has(v.id);
          const isOn = subView === v.id;
          const isPoli = v.id === 'poli';
          const activeColor = isPoli ? '#5b8caf' : '#25d366';
          return (
            <button key={v.id} type="button"
              onClick={() => !disabled && setSubView(v.id)}
              disabled={disabled}
              title={disabled ? 'Configure a API Meta antes' : v.hint}
              style={{
                padding: '10px 16px',
                fontSize: 12, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase',
                background: isOn ? activeColor : 'transparent',
                color: isOn ? '#0F1116' : (disabled ? 'rgba(247,245,242,0.25)' : (isPoli ? '#5b8caf' : 'rgba(247,245,242,0.7)')),
                border: 'none',
                borderBottom: isOn ? `3px solid ${activeColor}` : '3px solid transparent',
                cursor: disabled ? 'not-allowed' : 'pointer',
              }}>{v.label}</button>
          );
        })}
      </nav>

      {subView === 'config' && <WAConfigScreen status={status} onReload={loadStatus} />}
      {subView === 'poli' && <WAPoliScreen />}
      {subView !== 'config' && subView !== 'poli' && !envReady && (
        <p className="ad-bc-empty">
          Configure a API Meta primeiro (aba <strong>Configuração</strong>) pra liberar essa seção · OU use o canal <strong>Poli Digital</strong> (aba azul, tem env vars próprias).
        </p>
      )}
      {subView === 'templates' && envReady && <WATemplatesScreen onSent={loadStatus} />}
      {subView !== 'config' && subView !== 'poli' && subView !== 'templates' && envReady && (
        <div className="ad-bc-empty" style={{padding: 32, textAlign: 'center', border: '1px dashed rgba(247,245,242,0.15)'}}>
          <p style={{margin: 0, fontSize: 14, color: 'rgba(247,245,242,0.7)'}}>
            Tela <strong style={{color: '#25d366'}}>{WA_SUB_VIEWS.find((v) => v.id === subView)?.label}</strong> chega nos próximos commits da Fase 1.
          </p>
          <p style={{margin: '8px 0 0', fontSize: 12, color: 'rgba(247,245,242,0.45)', fontStyle: 'italic'}}>
            Já funcionam: Configuração e Templates (com envio de teste). Próximo: Contatos (importar com opt-in) e Campanhas.
          </p>
        </div>
      )}
    </div>
  );
};

// Card compacto de saude do numero — aparece em todas as sub-views
const WAStatusCard = ({status, loading}) => {
  if (loading && !status) return <p className="ad-bc-empty">Carregando status…</p>;
  if (!status) return null;
  if (status.error) return <p className="ad-bc-result is-err">Erro: {status.error}</p>;
  const env = status.env || {};
  const ping = status.metaPing || {};
  const daily = status.daily || {};
  const envOk = env.accessToken && env.phoneNumberId && env.wabaId && env.appSecret && env.webhookVerifyToken;
  const metaOk = ping.ok;
  const dot = (ok, txt) => (
    <span style={{display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12}}>
      <span style={{display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: ok ? '#25d366' : '#d97757'}}></span>
      <span>{txt}</span>
    </span>
  );
  return (
    <div style={{
      display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12,
      padding: 14, background: 'rgba(37,211,102,0.05)', border: '1px solid rgba(37,211,102,0.18)',
    }}>
      <div>
        <span style={{fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'rgba(247,245,242,0.55)', fontWeight: 700}}>Env vars</span>
        <div style={{marginTop: 6}}>{dot(envOk, envOk ? 'Configuradas' : 'Faltando')}</div>
      </div>
      <div>
        <span style={{fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'rgba(247,245,242,0.55)', fontWeight: 700}}>Cloud API</span>
        <div style={{marginTop: 6}}>{dot(metaOk, metaOk ? 'Conectada' : (ping.error || 'Sem conexão'))}</div>
      </div>
      <div>
        <span style={{fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'rgba(247,245,242,0.55)', fontWeight: 700}}>Qualidade</span>
        <div style={{marginTop: 6, fontSize: 13, fontWeight: 700, color: '#a8d4a8'}}>
          {ping.data?.quality_rating || '—'}
        </div>
      </div>
      <div>
        <span style={{fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'rgba(247,245,242,0.55)', fontWeight: 700}}>Enviado hoje</span>
        <div style={{marginTop: 6, fontSize: 13, fontWeight: 700}}>
          {daily.sent || 0} <span style={{opacity: 0.5, fontWeight: 400}}>/ {daily.cap || 0}</span>
        </div>
      </div>
      <div>
        <span style={{fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: 'rgba(247,245,242,0.55)', fontWeight: 700}}>Disponível</span>
        <div style={{marginTop: 6, fontSize: 13, fontWeight: 700, color: (daily.remaining > 0 ? '#a8d4a8' : '#d97757')}}>
          {daily.remaining || 0}
        </div>
      </div>
    </div>
  );
};

const WAConfigScreen = ({status, onReload}) => {
  const [cfg, setCfg] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  const [err, setErr] = React.useState('');
  const [newKeyword, setNewKeyword] = React.useState('');

  const loadCfg = React.useCallback(async () => {
    try {
      const res = await api('/api/wa-config');
      setCfg(res.config);
    } catch (e) { setErr(e.message); }
  }, []);
  React.useEffect(() => { loadCfg(); }, [loadCfg]);

  const save = async () => {
    if (!cfg) return;
    setBusy(true); setMsg(''); setErr('');
    try {
      const res = await api('/api/wa-config', {method: 'POST', body: JSON.stringify(cfg)});
      setCfg(res.config);
      setMsg('Configuração salva.');
      onReload && onReload();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const addKeyword = () => {
    const k = newKeyword.trim().toLowerCase();
    if (!k) return;
    if (cfg.optOutKeywords.includes(k)) { setNewKeyword(''); return; }
    setCfg({...cfg, optOutKeywords: [...cfg.optOutKeywords, k]});
    setNewKeyword('');
  };
  const removeKeyword = (k) => setCfg({...cfg, optOutKeywords: cfg.optOutKeywords.filter((x) => x !== k)});

  if (!cfg) return <p className="ad-bc-empty">Carregando configuração…</p>;

  const env = status?.env || {};

  return (
    <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 18}}>
      {/* Env vars (read-only, vem do Netlify) */}
      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">1 · Conexão Meta</span>
          <h2 className="ad-widget-title">Variáveis de ambiente</h2>
        </header>
        <p className="ad-bc-drafts-lead">
          Tokens e IDs sensíveis ficam SÓ no Netlify (Site settings → Environment variables). Esse painel é read-only — pra alterar, vai no Netlify e roda um redeploy.
        </p>
        <table style={{width: '100%', fontSize: 13, marginTop: 12}}>
          <tbody>
            {[
              ['WHATSAPP_ACCESS_TOKEN', env.accessToken, env.tokenStartsWith],
              ['WHATSAPP_PHONE_NUMBER_ID', env.phoneNumberId, env.last4PhoneId],
              ['WHATSAPP_WABA_ID', env.wabaId, env.last4Waba],
              ['WHATSAPP_APP_SECRET', env.appSecret, null],
              ['WHATSAPP_WEBHOOK_VERIFY_TOKEN', env.webhookVerifyToken, null],
            ].map(([name, ok, hint]) => (
              <tr key={name} style={{borderBottom: '1px dashed rgba(247,245,242,0.08)'}}>
                <td style={{padding: '8px 0', fontFamily: 'monospace', fontSize: 11, color: 'rgba(247,245,242,0.85)'}}>{name}</td>
                <td style={{padding: '8px 0', textAlign: 'right'}}>
                  {ok ? (
                    <span style={{color: '#a8d4a8', fontSize: 11, fontWeight: 700, letterSpacing: '0.12em'}}>
                      ✓ OK{hint ? ` · ${hint}` : ''}
                    </span>
                  ) : (
                    <span style={{color: '#d97757', fontSize: 11, fontWeight: 700, letterSpacing: '0.12em'}}>⊘ FALTANDO</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="ad-bc-hint" style={{marginTop: 14, fontSize: 11, color: 'rgba(247,245,242,0.5)'}}>
          Quando adicionar/alterar no Netlify, clica em <strong>"↻ Atualizar status"</strong> no topo.
        </p>
      </section>

      {/* Status da API */}
      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">2 · Diagnóstico</span>
          <h2 className="ad-widget-title">Conexão com a Meta</h2>
        </header>
        {status?.metaPing?.ok ? (
          <>
            <p style={{margin: '0 0 10px', color: '#a8d4a8', fontSize: 13, fontWeight: 600}}>
              ✓ Conectado à Cloud API
            </p>
            <table style={{width: '100%', fontSize: 12, marginTop: 8}}>
              <tbody>
                <tr><td style={{padding: '6px 0', color: 'rgba(247,245,242,0.55)'}}>Número</td><td style={{textAlign: 'right'}}>{status.metaPing.data?.display_phone_number || '—'}</td></tr>
                <tr><td style={{padding: '6px 0', color: 'rgba(247,245,242,0.55)'}}>Nome verificado</td><td style={{textAlign: 'right'}}>{status.metaPing.data?.verified_name || '—'}</td></tr>
                <tr><td style={{padding: '6px 0', color: 'rgba(247,245,242,0.55)'}}>Qualidade</td><td style={{textAlign: 'right', color: '#a8d4a8'}}>{status.metaPing.data?.quality_rating || '—'}</td></tr>
                <tr><td style={{padding: '6px 0', color: 'rgba(247,245,242,0.55)'}}>Tier de limite</td><td style={{textAlign: 'right'}}>{status.metaPing.data?.messaging_limit_tier || '—'}</td></tr>
                <tr><td style={{padding: '6px 0', color: 'rgba(247,245,242,0.55)'}}>Status</td><td style={{textAlign: 'right'}}>{status.metaPing.data?.name_status || '—'}</td></tr>
              </tbody>
            </table>
          </>
        ) : (
          <>
            <p style={{margin: '0 0 10px', color: '#d97757', fontSize: 13, fontWeight: 600}}>
              ⊘ Sem conexão com a Cloud API
            </p>
            {status?.metaPing?.error && (
              <p style={{margin: 0, fontSize: 11, fontFamily: 'monospace', color: 'rgba(217,119,87,0.85)', padding: 10, background: 'rgba(0,0,0,0.2)'}}>
                {status.metaPing.error}
              </p>
            )}
            <p className="ad-bc-hint" style={{marginTop: 12, fontSize: 11, color: 'rgba(247,245,242,0.5)'}}>
              Comum: env vars faltando OU token expirado OU phone_number_id errado. Confere no Meta Business Manager → WhatsApp Manager.
            </p>
          </>
        )}
      </section>

      {/* Webhook URL */}
      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">3 · Webhook</span>
          <h2 className="ad-widget-title">URL pra colar na Meta</h2>
        </header>
        <p className="ad-bc-drafts-lead">
          No Meta Dashboard → WhatsApp → Configuração → Webhooks, cole essa URL como <strong>Callback URL</strong>:
        </p>
        <div style={{padding: 12, background: 'rgba(0,0,0,0.25)', fontFamily: 'monospace', fontSize: 12, color: 'var(--sand)', marginTop: 10, wordBreak: 'break-all'}}>
          https://bastidoresdasindicatura.com.br/api/wa-webhook
        </div>
        <p className="ad-bc-hint" style={{marginTop: 12, fontSize: 11, color: 'rgba(247,245,242,0.5)'}}>
          Campos a assinar: <strong>messages</strong>, <strong>message_template_status_update</strong>, <strong>account_update</strong>, <strong>account_review_update</strong>. O <em>Verify Token</em> é o valor de <code>WHATSAPP_WEBHOOK_VERIFY_TOKEN</code> que você definiu.
        </p>
      </section>

      {/* Keywords de opt-out */}
      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">4 · Compliance</span>
          <h2 className="ad-widget-title">Palavras-chave de opt-out</h2>
        </header>
        <p className="ad-bc-drafts-lead">
          Quando o contato responde com qualquer uma dessas palavras, o sistema marca <strong>opt-out automático</strong> e nunca mais envia. Adicione/remova conforme política da empresa.
        </p>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: 6, margin: '14px 0'}}>
          {cfg.optOutKeywords.map((k) => (
            <span key={k} style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '6px 10px', background: 'rgba(217,119,87,0.18)', color: '#d97757',
              fontSize: 12, fontWeight: 600, letterSpacing: '0.06em',
            }}>
              {k}
              <button type="button" onClick={() => removeKeyword(k)} style={{background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: 14, padding: 0, lineHeight: 1}}>×</button>
            </span>
          ))}
        </div>
        <div style={{display: 'flex', gap: 6}}>
          <input type="text" value={newKeyword} onChange={(e) => setNewKeyword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addKeyword())} placeholder="ex.: descadastrar" style={{flex: 1, padding: '8px 10px'}} />
          <button type="button" className="ad-btn ad-btn-ghost ad-btn-sm" onClick={addKeyword}>+ Adicionar</button>
        </div>
      </section>

      {/* Limites */}
      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">5 · Limites</span>
          <h2 className="ad-widget-title">Cap diário e por hora</h2>
        </header>
        <p className="ad-bc-drafts-lead">
          Limites globais. O sistema NUNCA passa disso, independente da campanha. Meta ainda aplica o tier do messaging_limit em paralelo.
        </p>
        <label className="ad-bc-field">
          <span className="ad-bc-label">Cap diário (mensagens únicas/dia)</span>
          <input type="number" min="1" max="100000" value={cfg.dailyCap} onChange={(e) => setCfg({...cfg, dailyCap: parseInt(e.target.value, 10) || 0})} />
          <span className="ad-bc-hint">Meta sugere começar em 500 e crescer com qualidade boa.</span>
        </label>
        <label className="ad-bc-field">
          <span className="ad-bc-label">Cap por hora</span>
          <input type="number" min="1" max="10000" value={cfg.hourlyCap} onChange={(e) => setCfg({...cfg, hourlyCap: parseInt(e.target.value, 10) || 0})} />
          <span className="ad-bc-hint">Distribui o disparo na hora pra parecer humano. ~80/h ocupa 100% da fila.</span>
        </label>
        <label className="ad-bc-field">
          <span className="ad-bc-label">Janela de envio (Brasília)</span>
          <div style={{display: 'flex', gap: 8, alignItems: 'center'}}>
            <input type="time" value={cfg.sendWindow.start} onChange={(e) => setCfg({...cfg, sendWindow: {...cfg.sendWindow, start: e.target.value}})} style={{flex: 1}} />
            <span style={{color: 'rgba(247,245,242,0.5)'}}>até</span>
            <input type="time" value={cfg.sendWindow.end} onChange={(e) => setCfg({...cfg, sendWindow: {...cfg.sendWindow, end: e.target.value}})} style={{flex: 1}} />
          </div>
          <label style={{display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 12, color: 'rgba(247,245,242,0.7)'}}>
            <input type="checkbox" checked={cfg.sendWindow.weekendsAllowed} onChange={(e) => setCfg({...cfg, sendWindow: {...cfg.sendWindow, weekendsAllowed: e.target.checked}})} />
            Permitir envios nos fins de semana
          </label>
        </label>
      </section>

      {/* Warmup */}
      <section className="ad-widget">
        <header className="ad-widget-head">
          <span className="ad-widget-eyebrow">6 · Aquecimento</span>
          <h2 className="ad-widget-title">Rampa progressiva</h2>
        </header>
        <p className="ad-bc-drafts-lead">
          Crescimento controlado pra Meta confiar no número e manter qualidade alta. Quando ligado, o cap diário sobe sozinho conforme os dias passam:
        </p>
        <table style={{width: '100%', fontSize: 12, marginTop: 8}}>
          <tbody>
            {cfg.warmupTiers.map((t, i) => (
              <tr key={i} style={{borderBottom: '1px dashed rgba(247,245,242,0.08)'}}>
                <td style={{padding: '6px 0', color: 'rgba(247,245,242,0.7)'}}>{i === 0 ? 'Dias 1-' : `Dias ${cfg.warmupTiers[i-1].days+1}-`}{t.days === 9999 ? '∞' : t.days}</td>
                <td style={{padding: '6px 0', textAlign: 'right', fontWeight: 700, color: '#a8d4a8', fontFamily: 'monospace'}}>{t.cap}/dia</td>
              </tr>
            ))}
          </tbody>
        </table>
        <label className="ad-bc-field" style={{marginTop: 14}}>
          <span className="ad-bc-label">Status do aquecimento</span>
          {cfg.warmupStartedAt ? (
            <div style={{display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap'}}>
              <span style={{padding: '8px 12px', background: 'rgba(168,212,168,0.15)', color: '#a8d4a8', fontSize: 12, fontWeight: 700}}>
                ✓ Ativo desde {new Date(cfg.warmupStartedAt).toLocaleDateString('pt-BR')}
              </span>
              <button type="button" className="ad-btn ad-btn-ghost ad-btn-sm" onClick={() => { if (window.confirm('Desligar aquecimento? Cap volta pro valor diário cheio.')) setCfg({...cfg, warmupStartedAt: null}); }}>
                Desligar
              </button>
            </div>
          ) : (
            <button type="button" className="ad-btn ad-btn-primary ad-btn-sm" onClick={() => setCfg({...cfg, warmupStartedAt: new Date().toISOString()})}>
              ▶ Iniciar aquecimento hoje
            </button>
          )}
          <span className="ad-bc-hint">Cap atual depois das regras: <strong>{status?.warmup?.currentCap || cfg.dailyCap}/dia</strong></span>
        </label>
      </section>

      {/* Botao salvar (full-width) */}
      <section className="ad-widget" style={{gridColumn: '1 / -1'}}>
        <div style={{display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap'}}>
          <button className="ad-btn ad-btn-primary ad-btn-lg" onClick={save} disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar configuração'}
          </button>
          {msg && <span style={{color: '#a8d4a8', fontSize: 13}}>{msg}</span>}
          {err && <span style={{color: '#d97757', fontSize: 13}}>{err}</span>}
        </div>
      </section>
    </div>
  );
};

/* ============================================================
   APP
   ============================================================ */
const App = () => {
  const [authed, setAuthed] = React.useState(!!sessionStorage.getItem(TOKEN_KEY));
  // view: 'overview' (dashboard) | 'leads' (lista) | 'broadcast' (disparo de email)
  const [view, setView] = React.useState('overview');
  // Cache de leads compartilhado (usado pelo broadcast pra computar destinatários)
  const [leadsAll, setLeadsAll] = React.useState(null);
  const [leadsLoading, setLeadsLoading] = React.useState(false);
  const [leadsLoadInfo, setLeadsLoadInfo] = React.useState(null);

  const reloadLeads = React.useCallback(async () => {
    setLeadsLoading(true);
    setLeadsLoadInfo(null);
    try {
      // Loop até pegar todos os leads (até 20 chamadas, max ~minutos)
      let merged = [];
      let total = 0;
      let calls = 0;
      let truncated = false;
      for (let i = 0; i < 20; i++) {
        calls++;
        const res = await api('/api/leads');
        if (!res.leads) break;
        merged = res.leads;
        total = res.total || merged.length;
        truncated = !!res.truncated;
        if (merged.length >= total) break;
        if (!truncated) break;
        await new Promise((r) => setTimeout(r, 400));
      }
      setLeadsAll(merged);
      setLeadsLoadInfo({loaded: merged.length, total, truncated, calls});
    } catch (e) {
      console.error('falha ao carregar leads pro disparo:', e);
      setLeadsAll([]);
      setLeadsLoadInfo({error: e.message});
    } finally {
      setLeadsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!authed || view !== 'broadcast' || leadsAll) return;
    reloadLeads();
  }, [authed, view, leadsAll, reloadLeads]);

  if (!authed) return <Login onSuccess={() => { setAuthed(true); setView('overview'); }} />;
  if (view === 'overview') {
    return <Overview
      onLogout={() => setAuthed(false)}
      onOpenLeads={() => setView('leads')}
      onOpenBroadcast={() => setView('broadcast')}
      onOpenColdLeads={() => setView('cold')}
      onOpenSorteio={() => setView('sorteio')}
      onOpenMentoria={() => setView('mentoria')}
      onOpenWhatsApp={() => setView('whatsapp')}
    />;
  }
  if (view === 'broadcast') {
    return <BroadcastPanel
      onLogout={() => setAuthed(false)}
      onBackToOverview={() => setView('overview')}
      leadsAll={leadsAll}
      leadsLoading={leadsLoading}
      leadsLoadInfo={leadsLoadInfo}
      onReloadLeads={reloadLeads}
    />;
  }
  if (view === 'cold') {
    return <ColdLeadsPanel
      onLogout={() => setAuthed(false)}
      onBackToOverview={() => setView('overview')}
    />;
  }
  if (view === 'sorteio') {
    return <SorteioPanel
      onLogout={() => setAuthed(false)}
      onBackToOverview={() => setView('overview')}
    />;
  }
  if (view === 'mentoria') {
    return <MentoriaPanel
      onLogout={() => setAuthed(false)}
      onBackToOverview={() => setView('overview')}
      leadsAll={leadsAll}
      leadsLoading={leadsLoading}
      onReloadLeads={reloadLeads}
    />;
  }
  if (view === 'whatsapp') {
    return <WhatsAppPanel
      onLogout={() => setAuthed(false)}
      onBackToOverview={() => setView('overview')}
    />;
  }
  return <LeadsPanel onLogout={() => setAuthed(false)} onBackToOverview={() => setView('overview')} />;
};

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
