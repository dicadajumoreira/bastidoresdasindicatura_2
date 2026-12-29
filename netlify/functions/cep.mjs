// Netlify Function v2 · GET /api/cep?cep=01310100
// Devolve o endereço de um CEP, pra preencher o cadastro sozinho.
//
// Consulta a BrasilAPI e, se ela não responder, o ViaCEP. A consulta sai do
// servidor e leva só o CEP: nenhum dado do membro vai junto.
//
// Resposta: { ok, endereco, bairro, cidade, estado } ou { error }. CEP de
// cidade pequena vem sem rua e sem bairro.

export const config = {
  path: ['/api/cep', '/.netlify/functions/cep'],
};

const FONTES = [
  {
    url: (cep) => `https://brasilapi.com.br/api/cep/v1/${cep}`,
    le: (r) => r.city && {endereco: r.street, bairro: r.neighborhood, cidade: r.city, estado: r.state},
  },
  {
    url: (cep) => `https://viacep.com.br/ws/${cep}/json/`,
    le: (r) => !r.erro && r.localidade && {endereco: r.logradouro, bairro: r.bairro, cidade: r.localidade, estado: r.uf},
  },
];

export default async (req) => {
  if (req.method !== 'GET') return json({error: 'Method not allowed'}, 405);
  const cep = String(new URL(req.url).searchParams.get('cep') || '').replace(/\D/g, '');
  if (cep.length !== 8) return json({error: 'CEP precisa ter 8 números.'}, 400);

  let respondeu = false;
  for (const fonte of FONTES) {
    try {
      const res = await fetch(fonte.url(cep), {signal: AbortSignal.timeout(4000)});
      if (res.status >= 500 || res.status === 429) continue;
      respondeu = true;
      if (!res.ok) continue;
      const achou = fonte.le(await res.json());
      if (!achou) continue;
      const texto = (v) => String(v || '').trim().slice(0, 200);
      return json({
        ok: true,
        endereco: texto(achou.endereco),
        bairro: texto(achou.bairro),
        cidade: texto(achou.cidade),
        estado: texto(achou.estado).toUpperCase().slice(0, 2),
      }, 200, 'public, max-age=86400');
    } catch (err) {
      console.warn('[cep]', err.message);
    }
  }
  return respondeu
    ? json({error: 'Não achei esse CEP.'}, 404)
    : json({error: 'A busca de CEP não respondeu.'}, 502);
};

function json(obj, status = 200, cache = 'no-store') {
  return new Response(JSON.stringify(obj), {
    status, headers: {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache},
  });
}
