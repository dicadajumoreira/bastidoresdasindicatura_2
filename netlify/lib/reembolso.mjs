// Lib compartilhada · dinheiro devolvido na Stripe tira o acesso.
//
// Só a devolução do valor inteiro mexe no acesso. Devolução de parte fica
// anotada no pagamento, e a pessoa continua com o que comprou.
//
// O que cai é o que aquela compra deu. Outra compra e o que foi liberado no
// painel continuam (a conta está em refazerAcesso, de premium-access.mjs):
//   - devolveu o upgrade: volta pro Básico, ou pra Experience;
//   - devolveu a Mentoria: sai da Mentoria e do Plus que vinha com ela;
//   - devolveu o livro: fecha o livro, e só ele.
//
// Pode rodar de novo com a mesma cobrança: o resultado é o mesmo.

import { getStore } from '@netlify/blobs';
import { refazerAcesso, daMentoria } from './premium-access.mjs';
import { acessoDe, cadastrosDe, chaveDe, gravarAcesso, lista, principal } from './acesso-do-membro.mjs';

export const vendaDaqui = (meta) => ['premium-biblioteca', 'livro'].includes(meta.produto) || meta.origem === 'mentoria-paga';

export async function registrarReembolso(stripe, chargeId) {
  const cobranca = await stripe.charges.retrieve(chargeId);
  if (!cobranca.amount_refunded || !cobranca.payment_intent) return;

  const {data: [sessao]} = await stripe.checkout.sessions.list({payment_intent: cobranca.payment_intent, limit: 1});
  const meta = (sessao && sessao.metadata) || {};
  // A conta da Stripe pode receber outras vendas.
  if (!vendaDaqui(meta)) return;

  const store = getStore({name: 'leads', consistency: 'strong'});
  const venda = await store.get(`stripe:${sessao.id}`, {type: 'json'});
  // A compra ainda não entrou aqui (a Stripe não garante a ordem dos avisos).
  // O erro faz ela mandar este aviso de novo mais tarde.
  if (!venda) throw new Error(`reembolso de compra ainda sem registro: ${sessao.id}`);
  const dono = await store.get(venda.leadId, {type: 'json'});
  if (!dono) return; // cadastro apagado de vez no painel

  const now = new Date().toISOString();
  const marcar = (p) => (p.sessionId !== sessao.id ? p : {
    ...p,
    refundedAmount: cobranca.amount_refunded,
    refunded: !!cobranca.refunded,
    refundedAt: p.refundedAmount === cobranca.amount_refunded ? p.refundedAt : now,
  });

  const email = chaveDe(dono.email);
  const regs = await cadastrosDe(email);
  const vivos = regs.filter((l) => !l.deletedAt);
  const pagamentos = regs.flatMap((l) => lista(l.stripePayments)).map(marcar);
  const devolvido = pagamentos.find((p) => p.sessionId === sessao.id);
  if (!devolvido) throw new Error(`pagamento fora do cadastro: ${sessao.id}`);

  const atual = acessoDe(vivos);
  const livro = devolvido.produto === 'livro' ? devolvido.livro : null;
  const {mentoria, mentoriaAt, ...campos} = devolvido.refunded && !livro
    ? refazerAcesso(atual, pagamentos, regs.flatMap((l) => lista(l.acessoHistorico)))
    : atual;

  // Comprou o mesmo livro duas vezes e devolveu uma: continua com ele.
  const perdeLivro = livro && devolvido.refunded && !pagamentos.some((p) => p.livro === livro && !p.refunded);
  // Devolveu a Executive e ficou outra inscrição paga: volta pra Experience.
  const perdeExecutive = devolvido.refunded && daMentoria(devolvido) && devolvido.modalidade === 'executive'
    && !pagamentos.some((p) => daMentoria(p) && !p.refunded && p.modalidade === 'executive');

  await gravarAcesso(email, regs, principal(vivos.length ? vivos : regs), campos, (l) => ({
    ...(lista(l.stripePayments).some((p) => p.sessionId === sessao.id) ? {stripePayments: l.stripePayments.map(marcar)} : null),
    ...(perdeLivro && lista(l.livros).includes(livro) ? {livros: l.livros.filter((x) => x !== livro)} : null),
    ...(!l.mentoria || !devolvido.refunded || livro ? null
      : !mentoria ? {mentoria: false, mentoriaAt: null, mentoriaModalidade: null}
        : {mentoriaAt, ...(perdeExecutive ? {mentoriaModalidade: 'experience'} : null)}),
  }));
  console.log('[reembolso]', sessao.id, devolvido.refunded ? 'total, acesso refeito' : 'parcial, acesso igual');
}
