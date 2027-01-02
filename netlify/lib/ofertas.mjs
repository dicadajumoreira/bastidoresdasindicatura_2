// Lib compartilhada · o que cada membro pode comprar dentro da Área de Membros.
//
// Uma regra só, usada pela tela (pra mostrar) e pelo checkout (pra aceitar):
//   - Sem plano, vencido ou nos últimos 30 dias: Básico e Plus, preço cheio.
//   - Básico valendo: upgrade pro Plus pagando a diferença entre os dois.
//   - Plus valendo: nada da Biblioteca.
//   - Mentoria: Experience ou Executive. Quem é Experience passa pra
//     Executive pagando a diferença.
//   - Livro: vendido avulso pra qualquer pessoa que ainda não tem.

import { LIVRO } from './livros.mjs';

const JANELA_RENOVACAO = 30 * 24 * 60 * 60 * 1000;

const PRECOS = {
  basico: {card: 'STRIPE_PRICE_PREMIUM_BASICO_CARD', pix: 'STRIPE_PRICE_PREMIUM_BASICO_PIX'},
  plus: {card: 'STRIPE_PRICE_PREMIUM_PLUS_CARD', pix: 'STRIPE_PRICE_PREMIUM_PLUS_PIX'},
  experience: {card: 'STRIPE_PRICE_EXP_CARD', pix: 'STRIPE_PRICE_EXP_PIX'},
  executive: {card: 'STRIPE_PRICE_EXEC_CARD', pix: 'STRIPE_PRICE_EXEC_PIX'},
  // Mesmo valor no cartão e no Pix.
  livro: {card: 'STRIPE_PRICE_LIVRO', pix: 'STRIPE_PRICE_LIVRO'},
};

// `metadata` é o que o stripe-webhook lê pra liberar o acesso.
const PRODUTOS = {
  basico: {metadata: {produto: 'premium-biblioteca', tier: 'basico'}},
  plus: {metadata: {produto: 'premium-biblioteca', tier: 'plus'}},
  'upgrade-plus': {
    de: 'basico', para: 'plus', nome: 'Upgrade do Premium Básico para o Plus',
    metadata: {produto: 'premium-biblioteca', tier: 'plus', upgrade: '1'},
  },
  experience: {metadata: {modalidade: 'experience', origem: 'mentoria-paga'}},
  executive: {metadata: {modalidade: 'executive', origem: 'mentoria-paga'}},
  'upgrade-executive': {
    de: 'experience', para: 'executive', nome: 'Upgrade da Mentoria Experience para a Executive',
    metadata: {modalidade: 'executive', origem: 'mentoria-paga', upgrade: '1'},
  },
  livro: {metadata: {produto: 'livro', livro: LIVRO}},
};

// `lead` precisa vir de findLeadByEmail, que já devolve o que vale hoje.
export function ofertas(lead, agora = Date.now()) {
  const plus = lead.premiumTier === 'plus';
  const vence = Date.parse((plus ? lead.plusExpiresAt : lead.premiumExpiresAt) || '');
  const valendo = lead.premium && vence - agora > JANELA_RENOVACAO;

  const lista = !valendo ? ['basico', 'plus'] : plus ? [] : ['upgrade-plus'];
  if (!lead.mentoria) lista.push('experience', 'executive');
  else if (lead.mentoriaModalidade !== 'executive') lista.push('upgrade-executive');
  if (!(lead.livros || []).includes(LIVRO)) lista.push('livro');
  return lista;
}

export const metadataDe = (produto) => PRODUTOS[produto].metadata;

// Linha do checkout. O valor sempre sai dos preços da Stripe: no upgrade, é a
// conta do plano maior menos o menor, no mesmo meio de pagamento.
export async function itemDoCheckout(stripe, produto, metodo) {
  const {de, para, nome} = PRODUTOS[produto];
  if (!para) return {price: idDoPreco(produto, metodo), quantity: 1};

  const [menor, maior] = await Promise.all([de, para].map((p) => stripe.prices.retrieve(idDoPreco(p, metodo))));
  const diferenca = maior.unit_amount - menor.unit_amount;
  if (!(diferenca > 0) || maior.currency !== menor.currency) throw new Error(`diferenca invalida em ${produto}`);
  return {
    price_data: {currency: maior.currency, unit_amount: diferenca, product_data: {name: nome}},
    quantity: 1,
  };
}

function idDoPreco(produto, metodo) {
  const variavel = PRECOS[produto][metodo];
  const id = process.env[variavel];
  if (!id) throw new Error(`Variavel ${variavel} nao configurada no Netlify`);
  return id;
}
