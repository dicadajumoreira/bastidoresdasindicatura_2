// Bastidores · COMPRA DA BIBLIOTECA NAS PÁGINAS DOS GUIAS
// Toda página de guia usa os dois: BsBibliotecaLink (faixa abaixo do menu) e
// BsBiblioteca (depois do formulário). /premium/?plano=basico|plus já abre a compra.
// Mudou o preço na Stripe, muda aqui também.

const BIBLIOTECA_PRECO = {basico: 'R$ 97', plus: 'R$ 197'};
const BIBLIOTECA_CAPAS = ['terceirizados', 'reforma-tributaria', 'conflitos', 'ia-na-vida-real-chatgpt', 'lgpd', 'ia-na-vida-real-gemini'];

const BibliotecaSeta = () => (
  <svg width="18" height="12" viewBox="0 0 18 12" fill="none" aria-hidden="true">
    <path d="M1 6h15M11 1l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

// Quem está com a conta aberta compra por dentro da Área de Membros, que já
// sabe o que a pessoa tem. Só depois de montar, porque o HTML vem pronto.
const useMembro = () => {
  const [membro, setMembro] = React.useState(false);
  React.useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem('bs-membros-token') || 'null');
      setMembro(!!(s && s.email && s.exp && Date.now() < s.exp));
    } catch {}
  }, []);
  return membro;
};

const BsBibliotecaLink = () => {
  const membro = useMembro();
  return (
    <a className="bs-bib-link" href={membro ? '/membros/?ir=planos' : '/premium/?plano=basico'}>
      <span>Prefere levar tudo?</span>
      <b>Comprar a Biblioteca inteira por {BIBLIOTECA_PRECO.basico}</b>
      <BibliotecaSeta />
    </a>
  );
};

const BsBiblioteca = ({atual}) => {
  const membro = useMembro();
  const capas = BIBLIOTECA_CAPAS.filter((c) => c !== atual).slice(-5);
  return (
    <section className="bs-bib" id="biblioteca">
      <div className="bs-bib-leque" aria-hidden="true">
        {capas.map((c, i) => (
          <img key={c} src={'/vault/thumbs/' + c + '.jpg'} width="400" height="566" alt="" loading="lazy" style={{'--p': i - (capas.length - 1) / 2}} />
        ))}
      </div>
      <div className="bs-bib-texto">
        <span className="bs-eyebrow">Biblioteca Premium · 1 ano de acesso</span>
        <h2 className="bs-bib-titulo">Leve a Biblioteca <em>inteira.</em></h2>
        <p className="bs-bib-lead">
          Todos os guias dos Bastidores num lugar só, sem preencher formulário
          a cada um. Os próximos saem só por lá, e o que eu lançar durante o seu
          ano entra na sua conta.
        </p>
        <div className="bs-bib-acoes">
          {membro ? (
            <a className="bs-bib-bt is-cheio" href="/membros/?ir=planos"><span>Ver na minha conta</span><BibliotecaSeta /></a>
          ) : (
            <>
              <a className="bs-bib-bt is-cheio" href="/premium/?plano=basico"><span>Comprar por {BIBLIOTECA_PRECO.basico}</span><BibliotecaSeta /></a>
              <a className="bs-bib-bt" href="/premium/?plano=plus">Com 12 encontros on-line, {BIBLIOTECA_PRECO.plus}</a>
            </>
          )}
        </div>
        <p className="bs-bib-nota">
          Pagamento único, sem cobrança automática. Garantia de 7 dias.{' '}
          <a href="/premium/">Ver tudo o que vem</a>
        </p>
      </div>
    </section>
  );
};

window.BsBibliotecaLink = BsBibliotecaLink;
window.BsBiblioteca = BsBiblioteca;
