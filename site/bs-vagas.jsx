// Bastidores · VAGAS (Experience + Executive)
// Duas categorias lado a lado. Experience à esquerda, Executive destacado à
// direita. O botão abre a compra (bs-loja.jsx) e avisa quando a turma enche.

// Dias até a primeira aula. Some sozinha quando a turma começa. O número entra
// depois que a página abre, mas o lugar dele já fica guardado.
const BsContagem = () => {
  const [dias, setDias] = React.useState(null);
  React.useEffect(() => {
    const hoje = new Date(new Date().toLocaleDateString('en-CA', {timeZone: 'America/Sao_Paulo'}) + 'T00:00:00-03:00');
    setDias(Math.round((Date.parse('2027-03-02T00:00:00-03:00') - hoje) / 864e5));
  }, []);
  if (dias !== null && dias <= 0) return null;
  return (
    <p className="bs-conta">
      <strong>{dias === null ? '\u00a0' : dias}</strong>
      <span>{dias === 1 ? 'dia' : 'dias'} até a primeira aula,<br/>terça, 2 de março de 2027</span>
    </p>
  );
};

const BsVagas = () => (
  <section className="bs-vagas" id="vagas" data-screen-label="06 Vagas">
    <div className="bs-vagas-inner">
      <div className="bs-vagas-head">
        <div>
          <span className="bs-eyebrow" style={{color: 'var(--sand)'}}>Capítulo V · Vagas da Mentoria</span>
          <h2 className="bs-vagas-title">
            Dois modos<br/>
            de entrar nos<br/>
            <em>bastidores.</em>
          </h2>
        </div>
        <div>
          <BsContagem />
          <p className="bs-vagas-lead">
            São trinta lugares ao todo. Vinte e cinco no formato em
            grupo, cinco com conselhos individuais comigo. A escolha
            depende do quanto de proximidade você precisa nesse
            momento da sua carreira.
          </p>
        </div>
      </div>

      <div className="bs-vagas-grid">
        {/* EXPERIENCE */}
        <article className="bs-tier bs-tier-experience">
          <header className="bs-tier-head">
            <span className="bs-tier-tag">Categoria I</span>
            <h3 className="bs-tier-name">Experience</h3>
            <p className="bs-tier-sub">A experiência coletiva dos Bastidores.</p>
          </header>

          <div className="bs-tier-vagas">
            <span className="bs-tier-vagas-n">25</span>
            <span className="bs-tier-vagas-lbl">vagas</span>
          </div>

          <ul className="bs-tier-list">
            <li>Encontros on-line e ao vivo</li>
            <li>Grupo fechado</li>
            <li>Estudos de caso reais</li>
            <li>Hot Seats</li>
            <li>Materiais complementares</li>
            <li>Templates</li>
            <li>Gravações</li>
            <li>Certificado Condo Academy</li>
          </ul>

          <footer className="bs-tier-foot">
            <span className="bs-tier-price-k">Investimento</span>
            <span className="bs-tier-price-badge">1º lote · 30% OFF</span>
            <span className="bs-tier-price-from">De <s>R$ 7.140</s> por</span>
            <span className="bs-tier-price-v">R$ 4.997<window.BsNoPix id="experience" className="bs-tier-pix" /></span>
            <window.BsComprar id="experience" className="bs-tier-cta">
              <span>Garantir minha vaga</span>
              <svg width="14" height="10" viewBox="0 0 18 12" fill="none">
                <path d="M1 6h15M11 1l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </window.BsComprar>
          </footer>
        </article>

        {/* EXECUTIVE */}
        <article className="bs-tier bs-tier-executive">
          <div className="bs-tier-ribbon">Apenas 5 lugares</div>
          <header className="bs-tier-head">
            <span className="bs-tier-tag">Categoria II</span>
            <h3 className="bs-tier-name">Executive</h3>
            <p className="bs-tier-sub">
              Pra quem quer proximidade. Estratégia e plano sob
              medida pra aprofundar decisão, posicionamento e
              crescimento.
            </p>
          </header>

          <div className="bs-tier-vagas">
            <span className="bs-tier-vagas-n">05</span>
            <span className="bs-tier-vagas-lbl">vagas</span>
          </div>

          <ul className="bs-tier-list">
            <li><strong>Tudo o que está incluso na Experience</strong></li>
            <li>2 Conselhos Executivos individuais com Juliana Moreira</li>
            <li>Acompanhamento mais próximo</li>
            <li>Acesso prioritário a próximas turmas</li>
          </ul>

          <div className="bs-tier-detail">
            <span className="bs-eyebrow" style={{color: 'var(--lavender-deep)'}}>O que é o Conselho Executivo</span>
            <p>
              Dois encontros privados comigo de 1:30hr. Falaremos
              sobre posicionamento, crescimento, conflito, expansão,
              decisão difícil. É onde a mentoria vira sob medida.
            </p>
          </div>

          <footer className="bs-tier-foot">
            <span className="bs-tier-price-k">Investimento</span>
            <span className="bs-tier-price-badge">1º lote · 30% OFF</span>
            <span className="bs-tier-price-from">De <s>R$ 12.860</s> por</span>
            <span className="bs-tier-price-v">R$ 8.997<window.BsNoPix id="executive" className="bs-tier-pix" /></span>
            <window.BsComprar id="executive" className="bs-tier-cta bs-tier-cta-light">
              <span>Garantir minha vaga</span>
              <svg width="14" height="10" viewBox="0 0 18 12" fill="none">
                <path d="M1 6h15M11 1l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </window.BsComprar>
          </footer>
        </article>
      </div>

      <p className="bs-vagas-note">
        Pagou, a vaga é sua. O acesso à Sala da Mentoria chega no seu
        e-mail assim que o pagamento é aprovado.
      </p>
    </div>
  </section>
);

window.BsVagas = BsVagas;
