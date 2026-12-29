// Lib compartilhada · CPF e CNPJ.
//
// Os dois últimos números são calculados a partir dos outros, então dá pra
// saber se o documento foi digitado errado. Desde julho de 2026 o CNPJ novo
// pode ter letras nas 12 primeiras posições: a conta é a mesma, com o valor
// de cada letra tirado da tabela ASCII menos 48.
//
// A tela de cadastro (site/membros/index.html) faz a mesma conta enquanto a
// pessoa digita. Mudou aqui, muda lá.

export const limparDocumento = (v) => String(v == null ? '' : v).toUpperCase().replace(/[^0-9A-Z]/g, '');

// Peso 2 no último caractere, 3 no anterior e assim por diante. No CNPJ, depois
// do 9 volta pro 2.
function digito(base, maiorPeso) {
  let peso = 2;
  let soma = 0;
  for (let i = base.length - 1; i >= 0; i--) {
    soma += (base.charCodeAt(i) - 48) * peso;
    peso = peso === maiorPeso ? 2 : peso + 1;
  }
  return soma % 11 < 2 ? 0 : 11 - (soma % 11);
}

// Devolve 'cpf', 'cnpj' ou '' se o número não existe.
export function tipoDoDocumento(v) {
  const d = limparDocumento(v);
  if (/^(.)\1*$/.test(d)) return ''; // 111.111.111-11 passa na conta, mas não existe
  const [tamanho, maiorPeso, tipo] = /^\d{11}$/.test(d) ? [9, 11, 'cpf'] : /^[0-9A-Z]{12}\d{2}$/.test(d) ? [12, 9, 'cnpj'] : [];
  if (!tipo) return '';
  const base = d.slice(0, tamanho);
  const um = digito(base, maiorPeso);
  return d === `${base}${um}${digito(base + um, maiorPeso)}` ? tipo : '';
}
