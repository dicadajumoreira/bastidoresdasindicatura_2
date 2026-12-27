// Bastidores · MANIFESTO
// Texto oficial do briefing. O que "quase ninguém vê" começa fora de foco e
// fica nítido conforme a pessoa desce (data-foco e data-acende, bs-motion.js).

// Quebra o texto em palavras pra acenderem uma a uma. Entre ** ** fica forte.
const Acende = ({texto, className}) => (
  <p className={className} data-acende>
    {texto.split('**').map((trecho, i) => trecho.split(/(?<=\s)/).map((p, j) => (
      <span key={i + '-' + j} className={i % 2 ? 'is-forte' : undefined}>{p}</span>
    )))}
  </p>
);

const BsManifesto = () => (
  <section className="bs-manifesto" id="manifesto" data-screen-label="02 Manifesto">
    <div className="bs-manifesto-inner">
      <div className="bs-manifesto-head">
        <span className="bs-eyebrow bs-eyebrow-dark">Capítulo I · Manifesto</span>
        <h2 className="bs-manifesto-title">
          Existe uma parte<br/>
          da sindicatura<br/>
          <em>que quase ninguém vê.</em>
        </h2>
      </div>

      <div className="bs-manifesto-body">
        <div className="bs-manifest-pair">
          <div className="bs-manifest-col">
            <span className="bs-manifest-k">As pessoas enxergam</span>
            <ul className="bs-manifest-list">
              <li>a assembleia,</li>
              <li>o comunicado,</li>
              <li>a advertência,</li>
              <li>a decisão final.</li>
            </ul>
          </div>

          <div className="bs-manifest-col bs-manifest-col-shadow">
            <span className="bs-manifest-k">Mas quase ninguém vê</span>
            <ul className="bs-manifest-list bs-manifest-list-shadow" data-foco>
              <li>a pressão,</li>
              <li>o desgaste,</li>
              <li>os conflitos,</li>
              <li>as crises,</li>
              <li>as mensagens fora de hora,</li>
              <li>as madrugadas pensando em decisões difíceis,</li>
              <li>e o peso emocional de quem precisa manter o equilíbrio enquanto todo mundo perde o controle.</li>
            </ul>
          </div>
        </div>

        <figure className="bs-manifesto-quote">
          <span className="bs-quote-mark">"</span>
          <blockquote>
            O mercado ensina teoria.<br/>
            A vida real ensina <em>sobrevivência.</em>
          </blockquote>
        </figure>

        <Acende
          className="bs-manifest-closing"
          texto="Foi pra dar nome a essa parte invisível que nasceu a **Bastidores da Sindicatura.** Aqui a gente não fica em administração. A gente fala de liderança, crise, conflito, comunicação, pressão, posicionamento, crescimento, decisão difícil. A vida real de quem está na cadeira do síndico."
        />
      </div>
    </div>
  </section>
);

window.BsManifesto = BsManifesto;
