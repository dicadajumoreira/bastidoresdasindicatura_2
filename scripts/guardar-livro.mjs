// Cifra o PDF de um livro pra dentro de netlify/livros/. O repositório é
// público, então o PDF aberto nunca entra aqui.
//
//   node scripts/guardar-livro.mjs <arquivo.pdf> <codigo-do-livro> <arquivo-da-chave>
//
// A chave é criada se o arquivo dela não existir. Ele fica FORA do
// repositório, e o conteúdo vai na variável LIVRO_CHAVE da Netlify. Chave nova
// só vale depois de publicar.

import fs from 'node:fs';
import {createCipheriv, randomBytes} from 'node:crypto';

const [pdf, codigo, arquivoDaChave] = process.argv.slice(2);
if (!arquivoDaChave || !/^[a-z0-9-]+$/.test(codigo)) throw new Error('uso: guardar-livro.mjs <arquivo.pdf> <codigo-do-livro> <arquivo-da-chave>');
const aberto = fs.readFileSync(pdf);
if (aberto.subarray(0, 5).toString() !== '%PDF-') throw new Error(`${pdf} não é um PDF`);

if (!fs.existsSync(arquivoDaChave)) fs.writeFileSync(arquivoDaChave, randomBytes(32).toString('hex'), {mode: 0o600});
const chave = Buffer.from(fs.readFileSync(arquivoDaChave, 'utf8').trim(), 'hex');

const inicio = randomBytes(12);
const cifra = createCipheriv('aes-256-gcm', chave, inicio);
const corpo = Buffer.concat([cifra.update(aberto), cifra.final()]);
const destino = new URL(`../netlify/livros/${codigo}.bin`, import.meta.url);
fs.mkdirSync(new URL('.', destino), {recursive: true});
fs.writeFileSync(destino, Buffer.concat([inicio, cifra.getAuthTag(), corpo]));
console.log(`${codigo}: ${aberto.length} bytes guardados`);
