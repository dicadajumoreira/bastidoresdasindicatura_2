// Bastidores · PRATELEIRA DE GUIAS
// Todo guia gratuito entra aqui (mais novo primeiro). Guia de época e guia
// que é só da Biblioteca ficam de fora. A capa leva pra página do guia, onde ele é gratuito.

const GUIAS = [
  ['reputacao-sindico', 'V21', 'Tudo o que pode destruir a reputação de um síndico'],
  ['reforma-tributaria', 'V20', 'Reforma Tributária nos Condomínios'],
  ['lgpd', 'V19', 'LGPD em Condomínios'],
  ['carregadores', 'V18', 'Carregadores elétricos em condomínios'],
  ['terceirizados', 'V17', 'Terceirizados em Condomínios'],
  ['gestao-sob-ataque', 'V09', 'Gestão sob Ataque'],
  ['saude-mental', 'V08', 'Saúde Mental do Síndico'],
  ['conflitos', 'V07', 'Conflitos absurdos em condomínio'],
  ['nr1', 'V06', 'NR-1 nos Condomínios'],
  ['50-frases', 'V05', '50 Frases pra responder sem perder a cabeça'],
  ['sobrevivencia-whatsapp', 'V04', 'Sobrevivência ao WhatsApp do Condomínio'],
  ['sindico-profissional', 'V03', 'Síndico Profissional'],
  ['ebook-ia', 'V02', 'Inteligência Artificial em Condomínios'],
  ['checklist', 'V01', 'Como organizar uma assembleia'],
];

const Seta = ({volta}) => (
  <svg width="18" height="12" viewBox="0 0 18 12" fill="none" aria-hidden="true" style={volta ? {transform: 'scaleX(-1)'} : undefined}>
    <path d="M1 6h15M11 1l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

const BsGuias = () => (
  <section className="bs-guias" id="guias" data-screen-label="07 Guias">
    <div className="bs-guias-topo">
      <div>
        <span className="bs-eyebrow" style={{color: 'var(--sand)'}}>Capítulo VI · Guias</span>
        <h2 className="bs-guias-title">
          Comece pelo guia<br/>
          <em>que aperta hoje.</em>
        </h2>
      </div>
      <div className="bs-guias-texto">
        <p>
          São {GUIAS.length} guias que eu escrevi pro dia a dia do síndico. Escolhe a capa,
          preenche o formulário e o guia abre na hora, de graça.
          Se quiser todos juntos, a Biblioteca abre a coleção
          inteira por 1 ano.
        </p>
        <a href="/premium/" className="bs-cta-ghost">Conhecer a Biblioteca</a>
      </div>
    </div>

    <ul className="bs-prat" data-prateleira>
      {GUIAS.map(([slug, vol, nome]) => (
        <li key={slug}>
          <a href={'/' + slug + '/'}>
            <img src={'/vault/thumbs/' + slug + '.jpg'} width="400" height="566" loading="lazy" alt="" draggable="false" />
            <span className="bs-prat-vol">{vol} · Grátis</span>
            <span className="bs-prat-nome">{nome}</span>
          </a>
        </li>
      ))}
    </ul>

    <div className="bs-prat-setas">
      <button type="button" data-prat-ir="-1" aria-label="Ver guias anteriores"><Seta volta /></button>
      <button type="button" data-prat-ir="1" aria-label="Ver mais guias"><Seta /></button>
    </div>
  </section>
);

window.BsGuias = BsGuias;
