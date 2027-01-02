// Lib compartilhada · o que todos os checkouts têm em comum.

// A conta da Stripe é da Condo Academy. A página de pagamento e a fatura do
// cartão levam o nome do Bastidores, pra quem compra reconhecer.
const SITE = 'https://bastidoresdasindicatura.com.br';
const MARCA = {
  display_name: 'Bastidores da Sindicatura',
  logo: {type: 'url', url: `${SITE}/assets/logo-pagamento.png`},
  icon: {type: 'url', url: `${SITE}/favicon-512.png`},
  background_color: '#F7F5F2',
  button_color: '#1A1C29',
};
const NOME_NA_FATURA = 'BASTIDORES';

const VALIDADE = 5 * 60 * 1000;
let guardado = null; // {em, formas}

// O que a conta da Stripe já pode receber. Pergunta pra ela em vez de deixar
// fixo: quando ela aprovar, o aviso de "em breve" some e o Pix aparece no site
// sozinhos. Se a Stripe não responder, as vendas continuam abertas.
export async function formasAtivas(stripe) {
  if (guardado && Date.now() - guardado.em < VALIDADE) return guardado.formas;
  let formas;
  try {
    const {capabilities = {}} = await stripe.accounts.retrieve();
    formas = {vendas: capabilities.card_payments === 'active', pix: capabilities.pix_payments === 'active'};
  } catch (err) {
    console.error('[stripe-checkout] nao consegui conferir a conta:', err.message);
    return {vendas: true, pix: false};
  }
  guardado = {em: Date.now(), formas};
  return formas;
}

// Cria a sessão de pagamento único. `pagador` é {email, customer?}.
// Sempre guarda o cliente na Stripe: sem isso o portal de pagamento da Área
// de Membros não acha ninguém.
export async function criarSessao(stripe, metodo, pagador, params) {
  const formas = await formasAtivas(stripe);
  if (!formas.vendas) throw Object.assign(new Error('conta ainda nao liberada'), {semVendas: true});
  if (metodo === 'pix' && !formas.pix) throw Object.assign(new Error('pix inativo'), {semPix: true});

  const base = {
    mode: 'payment',
    locale: 'pt-BR',
    branding_settings: MARCA,
    ...params,
    payment_method_types: [metodo],
  };
  if (metodo === 'card') {
    base.payment_intent_data = {...params.payment_intent_data, statement_descriptor_suffix: NOME_NA_FATURA};
  }
  const novoCliente = {customer_email: pagador.email, customer_creation: 'always'};
  let cliente = pagador.customer ? {customer: pagador.customer} : novoCliente;
  let parcelas = metodo === 'card' ? {payment_method_options: {card: {installments: {enabled: true}}}} : {};

  for (;;) {
    try {
      return await stripe.checkout.sessions.create({...base, ...cliente, ...parcelas});
    } catch (err) {
      const onde = `${err.param} ${err.message}`;
      if (parcelas.payment_method_options && /installments/i.test(onde)) {
        // Conta sem parcelamento: abre o cartão à vista em vez de barrar.
        console.error('[stripe-checkout] sem parcelamento:', err.message);
        parcelas = {};
      } else if (cliente.customer && /customer/i.test(onde)) {
        // Cliente apagado ou de outra conta da Stripe: começa um novo.
        console.error('[stripe-checkout] cliente nao encontrado:', err.message);
        cliente = novoCliente;
      } else {
        throw err;
      }
    }
  }
}

// Resposta pro visitante quando o pagamento não abre.
export function erroDoCheckout(err) {
  if (err.semVendas) return {status: 409, error: 'As vendas abrem em breve. Falta só liberar o pagamento on-line.'};
  if (err.semPix) return {status: 409, error: 'O Pix ainda não está disponível. Escolha cartão pra continuar.'};
  return {status: 500, error: 'Não consegui abrir o pagamento agora. Tente de novo em um minuto ou escreva pra contato@dicadajumoreira.com.br.'};
}
