// Lib compartilhada · deteccao de pedido de saida (opt-out) na resposta
// do contato.
//
// Regra: a mensagem inteira precisa SER a palavra-chave, ou ser uma frase
// curta (ate 4 palavras) que contenha a palavra-chave inteira. Isso evita
// descadastrar quem escreve "nao quero perder essa aula", mas pega
// "quero sair", "parar por favor", "SAIR!!".

export function normalizeText(input) {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Devolve a palavra-chave que casou, ou null.
export function matchOptOutKeyword(text, keywords) {
  const msg = normalizeText(text);
  if (!msg) return null;
  const words = msg.split(' ');
  for (const raw of (keywords || [])) {
    const kw = normalizeText(raw);
    if (!kw) continue;
    if (msg === kw) return raw;
    if (words.length <= 4 && (' ' + msg + ' ').includes(' ' + kw + ' ')) return raw;
  }
  return null;
}
