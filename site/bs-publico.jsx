// Bastidores · PÚBLICO + TRANSFORMAÇÃO
// Para quem é a mentoria. O antes vira o depois na frente da pessoa: a troca
// acontece sozinha uma vez, e os botões deixam ir e voltar.

const VIRADA = [
  ['Sobrecarga', 'Liderança estratégica'],
  ['Insegurança', 'Comunicação mais forte'],
  ['Pressão', 'Clareza nas decisões'],
  ['Sensação de estar sozinho', 'Posicionamento profissional'],
  ['Apagando incêndios', 'Gestão emocional'],
  ['Desgaste emocional', 'Crescimento profissional'],
];

const BsVirada = () => {
  const [depois, setDepois] = React.useState(false);
  const caixa = React.useRef(null);
  const mexeu = React.useRef(false);

  React.useEffect(() => {
    if (!('IntersectionObserver' in window)) { setDepois(true); return; }
    let espera;
    const olho = new IntersectionObserver((v) => {
      if (!v[0].isIntersecting) return;
      olho.disconnect();
      espera = setTimeout(() => { if (!mexeu.current) setDepois(true); }, 2800);
    }, {threshold: 0.55});
    olho.observe(caixa.current);
    return () => { olho.disconnect(); clearTimeout(espera); };
  }, []);

  const ir = (v) => { mexeu.current = true; setDepois(v); };

  return (
    <div ref={caixa} className={'bs-virada' + (depois ? ' is-depois' : '')}>
      <div className="bs-virada-chave" role="group" aria-label="Antes e depois da mentoria">
        <button type="button" aria-pressed={!depois} onClick={() => ir(false)}>Antes</button>
        <button type="button" aria-pressed={depois} onClick={() => ir(true)}>Depois</button>
      </div>
      <ul>
        {VIRADA.map(([a, d], i) => (
          <li key={a} style={{'--i': i}}>
            <span className="bs-virada-antes" aria-hidden={depois}>{a}</span>
            <span className="bs-virada-depois" aria-hidden={!depois}>{d}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

const BsPublico = () => (
  <section className="bs-publico" data-screen-label="05 Para quem">
    <div className="bs-publico-inner">
      <div className="bs-publico-head">
        <span className="bs-eyebrow" style={{color: 'var(--lavender-light)'}}>Capítulo IV · Pra quem é a Mentoria</span>
        <h2 className="bs-publico-title">
          Pensada para quem{' '}<br/>
          já está <em>dentro do jogo.</em>
        </h2>
      </div>

      <div className="bs-publico-grid">
        <div className="bs-publico-perfil">
          <span className="bs-eyebrow bs-eyebrow-dark">Perfil</span>
          <ul>
            <li>Síndicos profissionais em atuação</li>
            <li>Síndicos em fase de crescimento</li>
            <li>Gestores condominiais</li>
            <li>Profissionais do mercado condominial</li>
            <li>Síndicos emocionalmente sobrecarregados</li>
            <li>Profissionais que querem crescer no mercado</li>
          </ul>
        </div>

        <BsVirada />
      </div>
    </div>
  </section>
);

window.BsPublico = BsPublico;
