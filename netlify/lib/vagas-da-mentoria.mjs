// Lib compartilhada · quantos lugares a turma da Mentoria tem e o que já encheu.
//
// Conta quem está marcado como Mentoria no índice de membros: quem comprou e
// quem foi liberado no painel. Encheu, o site para de vender aquele formato
// sozinho. Se alguém sai (reembolso ou painel), a vaga volta.
//
// Quando abrir a próxima turma, a conta precisa olhar só pra quem entrou nela.

import { getStore } from '@netlify/blobs';

const LUGARES = {experience: 25, executive: 5};

// Devolve os formatos sem vaga. Se a leitura falhar, as vendas continuam.
export async function turmasCheias() {
  try {
    const indice = await getStore({name: 'members-email-index', consistency: 'strong'}).get('index', {type: 'json'});
    const ocupados = {experience: 0, executive: 0};
    for (const m of Object.values((indice && indice.byEmail) || {})) {
      if (m.mentoria === true) ocupados[m.mentoriaModalidade === 'executive' ? 'executive' : 'experience'] += 1;
    }
    return Object.keys(LUGARES).filter((formato) => ocupados[formato] >= LUGARES[formato]);
  } catch (err) {
    console.error('[vagas-da-mentoria]', err.message);
    return [];
  }
}

export const TURMA_CHEIA = 'Essa turma encheu. Escreva pra contato@dicadajumoreira.com.br e eu te aviso da próxima.';
