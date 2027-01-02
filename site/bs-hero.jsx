// Bastidores · HERO
// Hero documental sobre fundo Onix. Frase-marca "Nem tudo vai para a ata."
// Composição: texto à esquerda e retrato Onix à direita. Logo abaixo vem a loja.
// O menu vem do bs-members-link.js.

const BsHero = () => (
  <section className="bs-hero" data-screen-label="01 Hero">
    {/* Coluna texto */}
    <div className="bs-hero-text">
      <div className="bs-hero-eyebrow">
        <span className="bs-rule"></span>
        <span className="bs-eyebrow">Livro, guias e mentoria pra síndicos</span>
      </div>

      <h1 className="bs-hero-title">
        <span className="bs-hero-l1">O mercado</span>
        <span className="bs-hero-l2">ensina teoria.</span>
        <span className="bs-hero-l3">A vida real ensina</span>
        <span className="bs-hero-l4">
          <em>sobrevivência.</em>
          <svg className="bs-hero-risco" viewBox="0 0 600 26" preserveAspectRatio="none" aria-hidden="true">
            <path pathLength="1" d="M4 17 C 120 4, 230 6, 330 13 S 520 20, 596 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
          </svg>
        </span>
      </h1>

      <p className="bs-hero-lead">
        Tem uma parte da sindicatura que quase ninguém vê. Eu conto
        essa parte num livro, nos guias do dia a dia e numa mentoria
        de doze semanas. Escolha por onde você quer entrar.
      </p>

      <div className="bs-hero-ctas">
        <a href="#loja" className="bs-cta-primary">
          <span>Ver tudo e comprar</span>
          <svg width="18" height="12" viewBox="0 0 18 12" fill="none">
            <path d="M1 6h15M11 1l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </a>
        <a href="#manifesto" className="bs-cta-ghost">Ler o manifesto</a>
      </div>
    </div>

    {/* Coluna retrato */}
    <div className="bs-hero-portrait">
      <div className="bs-hero-foto">
        <img
          src="/assets/ju-hero-1117.webp"
          srcSet="/assets/ju-hero-700.webp 700w, /assets/ju-hero-1117.webp 1117w"
          sizes="(max-width: 720px) 92vw, 540px"
          width="1117" height="2000" fetchpriority="high" alt="Juliana Moreira"
          data-paralaxe="70"
        />
      </div>
      <div className="bs-portrait-frame"></div>
      <div className="bs-portrait-stamp">
        <span className="bs-stamp-line">JM</span>
        <span className="bs-stamp-sub">Edição 01</span>
      </div>
    </div>
  </section>
);

window.BsHero = BsHero;
