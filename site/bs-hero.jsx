// Bastidores · HERO
// Hero documental sobre fundo Onix. Frase-marca "Nem tudo vai para a ata."
// Composição: texto à esquerda, retrato Onix à direita, faixa de dados abaixo
// e o letreiro que emenda com o manifesto. O menu vem do bs-members-link.js.

const BASTIDORES = ['a pressão', 'o desgaste', 'os conflitos', 'as crises', 'as mensagens fora de hora', 'as decisões difíceis'];

const BsHero = () => (
  <section className="bs-hero" data-screen-label="01 Hero">
    {/* Coluna texto */}
    <div className="bs-hero-text">
      <div className="bs-hero-eyebrow">
        <span className="bs-rule"></span>
        <span className="bs-eyebrow">Mentoria executiva · Turma 01 · 2027</span>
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
        Tem uma parte da sindicatura que quase ninguém vê. Doze
        semanas de mentoria executiva pra síndicos e profissionais
        do mercado condominial que querem viver essa profissão de
        um jeito mais estratégico, profissional e humano.
      </p>

      <div className="bs-hero-ctas">
        <a href="#contato" className="bs-cta-primary">
          <span>Quero entrar para a lista prioritária</span>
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

    {/* Faixa de dados */}
    <div className="bs-hero-strip">
      <div className="bs-strip-item">
        <span className="bs-strip-k">Duração</span>
        <span className="bs-strip-v">12 semanas</span>
      </div>
      <div className="bs-strip-item">
        <span className="bs-strip-k">Encontros</span>
        <span className="bs-strip-v">Toda terça</span>
      </div>
      <div className="bs-strip-item">
        <span className="bs-strip-k">Horário</span>
        <span className="bs-strip-v">07h30 às 09h</span>
      </div>
      <div className="bs-strip-item">
        <span className="bs-strip-k">Formato</span>
        <span className="bs-strip-v">Ao vivo · Teams</span>
      </div>
      <div className="bs-strip-item">
        <span className="bs-strip-k">Vagas</span>
        <span className="bs-strip-v"><em>30 lugares</em></span>
      </div>
    </div>

    <div className="bs-letreiro" aria-hidden="true">
      <div className="bs-letreiro-fita">
        {[0, 1].map((n) => (
          <div key={n} className="bs-letreiro-volta">
            {BASTIDORES.map((t) => <span key={t}>{t}</span>)}
          </div>
        ))}
      </div>
    </div>
  </section>
);

window.BsHero = BsHero;
