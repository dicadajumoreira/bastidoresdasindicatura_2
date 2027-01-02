// Bastidores · DEPOIMENTOS + FOOTER

const BsDepoimentos = () => {
  const depos = [
    {
      texto: 'Sua palestra uniu conteúdo de alto nível, carisma e uma abordagem prática que tocou diretamente a realidade dos síndicos brasileiros. Foi uma verdadeira aula de liderança, propósito e inovação na gestão condominial.',
      autor: 'Ana Clara Moraes',
      papel: 'Síndica profissional',
    },
    {
      texto: 'Mais do que compartilhar conhecimento técnico, ela inspirou síndicos e profissionais do setor a repensarem suas práticas e acreditarem no poder de uma gestão humana, estratégica e transformadora.',
      autor: 'Rafael Arruda',
      papel: 'Síndico profissional',
    },
    {
      texto: 'Me emocionei com a história do condomínio de Barueri. Essa 1 hora de palestra me fez repensar a maneira com que estou cuidando dos condomínios. Certamente deixarei de ser no "modo automático".',
      autor: 'Thiago Mendes',
      papel: 'Síndico profissional',
    },
  ];

  return (
    <section className="bs-depos" data-screen-label="07 Depoimentos">
      <div className="bs-depos-inner">
        <div className="bs-depos-head">
          <span className="bs-eyebrow" style={{color: 'var(--lavender)'}}>Capítulo VII · O que dizem</span>
          <h2 className="bs-depos-title">
            A voz de quem<br/>
            já esteve <em>na sala.</em>
          </h2>
        </div>

        <div className="bs-depos-grid">
          {depos.map((d, i) => (
            <figure key={i} className="bs-depo">
              <span className="bs-depo-no">{String(i + 1).padStart(2, '0')}</span>
              <blockquote>{d.texto}</blockquote>
              <figcaption>
                <span className="bs-depo-autor">{d.autor}</span>
                <span className="bs-depo-papel">{d.papel}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
};

const BsFooter = () => (
  <footer className="bs-footer">
    <div className="bs-footer-inner">
      <div className="bs-footer-brand-block">
        <div className="bs-brand bs-brand-footer">
          <span className="bs-brand-line1">Bastidores</span>
          <span className="bs-brand-line2">da Sindicatura</span>
        </div>
        <span className="bs-footer-byline">por Juliana Moreira · 2027</span>
      </div>

      <div className="bs-footer-cols">
        <div className="bs-footer-col">
          <span className="bs-eyebrow" style={{color: 'var(--sand)'}}>Comprar</span>
          <a href="/livro/">O livro</a>
          <a href="/premium/">Biblioteca</a>
          <a href="#vagas">Mentoria</a>
        </div>
        <div className="bs-footer-col">
          <span className="bs-eyebrow" style={{color: 'var(--sand)'}}>Conhecer</span>
          <a href="#manifesto">Manifesto</a>
          <a href="#estrutura">A Mentoria por dentro</a>
          <a href="#guias">Guias</a>
          <a href="/membros/">Área de Membros</a>
        </div>
        <div className="bs-footer-col">
          <span className="bs-eyebrow" style={{color: 'var(--sand)'}}>Juliana</span>
          <a href="https://instagram.com/dicadajumoreira" target="_blank" rel="noreferrer">Instagram</a>
          <a href="https://youtube.com/@dicadajumoreira" target="_blank" rel="noreferrer">YouTube</a>
          <a href="mailto:contato@dicadajumoreira.com.br">contato@<wbr/>dicadajumoreira.com.br</a>
        </div>
        <div className="bs-footer-col">
          <span className="bs-eyebrow" style={{color: 'var(--sand)'}}>Empresas</span>
          <span className="bs-footer-static">Sindicompany</span>
          <span className="bs-footer-static">Condo Academy</span>
        </div>
      </div>
    </div>

    <div className="bs-footer-base">
      <span>
        © 2027 · Bastidores da Sindicatura · Todos os direitos reservados ·{' '}
        <a href="/politica-de-privacidade/" style={{color: 'inherit', textDecoration: 'underline'}}>Política de Privacidade</a>
      </span>
      <span className="bs-footer-quote">A vida real ensina sobrevivência.</span>
    </div>

    <div className="bs-footer-powered">
      <span>Powered By{' '}
        <a href="https://hubstation.com.br/" target="_blank" rel="noreferrer" style={{color: 'var(--sand)', textDecoration: 'underline'}}>@Hubstation</a>
      </span>
    </div>
  </footer>
);

window.BsDepoimentos = BsDepoimentos;
window.BsFooter = BsFooter;
