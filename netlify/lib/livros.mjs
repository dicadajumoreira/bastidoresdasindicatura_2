// Lib compartilhada · livros vendidos avulsos, fora dos planos.
//
// Quem compra um livro fica com ele, sem prazo. O Básico, o Plus e a Mentoria
// não incluem livro, e livro não abre guia.
//
// No cadastro e no índice de membros, `livros` é a lista dos que a pessoa tem.
//
// O PDF mora em netlify/livros/, cifrado, porque o repositório é público. A
// chave fica na variável LIVRO_CHAVE da Netlify. Pra trocar o arquivo, rodar
// scripts/guardar-livro.mjs.

import { createDecipheriv } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { sign, authSecret } from './auth-token.mjs';

export const LIVRO = 'condominio-mais-feliz';
export const LIVROS = {
  [LIVRO]: {
    titulo: 'O Condomínio Mais Feliz da Terra',
    arquivo: 'O Condominio Mais Feliz da Terra - Juliana Moreira.pdf',
  },
};

// A mesma pessoa pode ter vários cadastros: soma os livros de todos.
export const juntarLivros = (...registros) => [...new Set(registros.flatMap((r) => (r && Array.isArray(r.livros) ? r.livros : [])))];

// Endereço de leitura, feito pra quem está com a conta aberta. Vale 12 horas,
// e quem entrega confere de novo se a pessoa tem o livro.
const VALIDADE = 12 * 60 * 60 * 1000;
export function enderecosDosLivros(email, livros) {
  return Object.fromEntries(juntarLivros({livros}).filter((l) => LIVROS[l]).map((livro) => [
    livro, `/api/livro?t=${encodeURIComponent(sign({type: 'livro', email, livro, exp: Date.now() + VALIDADE}, authSecret()))}`,
  ]));
}

// Devolve o PDF aberto. Arquivo ou chave errados dão erro, nunca um PDF ruim.
export async function abrirLivro(livro) {
  const chave = Buffer.from(process.env.LIVRO_CHAVE || '', 'hex');
  if (chave.length !== 32) throw new Error('Variavel LIVRO_CHAVE nao configurada no Netlify');
  const caminho = path.join('netlify', 'livros', `${livro}.bin`);
  let cifrado;
  for (const raiz of [process.cwd(), process.env.LAMBDA_TASK_ROOT].filter(Boolean)) {
    cifrado = await readFile(path.join(raiz, caminho)).catch(() => null);
    if (cifrado) break;
  }
  if (!cifrado) throw new Error(`nao achei o arquivo do livro ${livro}`);
  const decifra = createDecipheriv('aes-256-gcm', chave, cifrado.subarray(0, 12)).setAuthTag(cifrado.subarray(12, 28));
  return Buffer.concat([decifra.update(cifrado.subarray(28)), decifra.final()]);
}
