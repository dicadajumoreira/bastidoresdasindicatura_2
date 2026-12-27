// Lib compartilhada · o que os dois checkouts (Premium e Mentoria) têm em comum.

const VALIDADE = 5 * 60 * 1000;
let guardado = null; // {em, pix}

// O Pix só funciona depois que a Stripe aprova a conta. Pergunta pra ela em
// vez de deixar fixo: quando aprovar, o Pix aparece no site sozinho.
export async function pixAtivo(stripe) {
  if (guardado && Date.now() - guardado.em < VALIDADE) return guardado.pix;
  let pix = false;
  try {
    const conta = await stripe.accounts.retrieve();
    pix = conta.capabilities?.pix_payments === 'active';
  } catch (err) {
    console.error('[stripe-checkout] nao consegui conferir o Pix:', err.message);
    return false;
  }
  guardado = {em: Date.now(), pix};
  return pix;
}

// Cria a sessão de pagamento. Se a conta não aceitar parcelamento, abre o
// cartão à vista em vez de barrar a compra.
export async function criarSessao(stripe, params) {
  try {
    return await stripe.checkout.sessions.create(params);
  } catch (err) {
    if (!params.payment_method_options?.card?.installments || !/installments/i.test(`${err.param} ${err.message}`)) throw err;
    console.error('[stripe-checkout] sem parcelamento:', err.message);
    const {payment_method_options, ...semParcelas} = params;
    return stripe.checkout.sessions.create(semParcelas);
  }
}
