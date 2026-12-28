// Bastidores · COMPRA DA BIBLIOTECA NAS PÁGINAS DOS GUIAS
// Toda página de guia usa os quatro: BsBibliotecaLink (faixa abaixo do menu),
// BsCompraGuia (cartão da abertura, com a capa), BsDentro (o que tem no guia,
// com os capítulos do sumário do PDF) e BsBiblioteca (bloco escuro).
// O guia não sai mais de graça: /premium/?plano=basico|plus já abre a compra.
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
      <span>Este guia vem na Biblioteca.</span>
      <b>{membro ? 'Ver os planos na minha conta' : 'Comprar a Biblioteca inteira por ' + BIBLIOTECA_PRECO.basico}</b>
      <BibliotecaSeta />
    </a>
  );
};

// Quem já tinha pedido o guia continua com ele aberto na Área de Membros.
const BsCompraGuia = ({atual}) => {
  const membro = useMembro();
  return (
    <div className="bs-compra">
      <img className="ck-capa" src={'/vault/thumbs/' + atual + '.jpg'} width="400" height="566" alt="" />
      <div className="bs-compra-topo">
        <span className="bs-compra-tag">Biblioteca Premium</span>
        <h2 className="bs-compra-titulo">Este guia abre com a Biblioteca.</h2>
      </div>
      <p className="bs-compra-texto">
        {membro
          ? 'Você está com a conta aberta. Se este guia já é seu, ele está na sua biblioteca.'
          : 'Você compra uma vez e lê todos os guias por 1\u00a0ano, este e os que eu lançar no caminho.'}
      </p>
      <div className="bs-compra-planos">
        {membro ? (
          <>
            <a className="bs-compra-bt is-cheio" href="/membros/"><b>Abrir minha biblioteca</b><BibliotecaSeta /></a>
            <a className="bs-compra-bt" href="/membros/?ir=planos"><b>Ver os planos</b><BibliotecaSeta /></a>
          </>
        ) : (
          <>
            <a className="bs-compra-bt is-cheio" href="/premium/?plano=basico">
              <span><b>Comprar por {BIBLIOTECA_PRECO.basico}</b><small>Todos os guias por 1 ano</small></span><BibliotecaSeta />
            </a>
            <a className="bs-compra-bt" href="/premium/?plano=plus">
              <span><b>Plus por {BIBLIOTECA_PRECO.plus}</b><small>Os guias e 12 encontros <i>on-line</i> comigo</small></span><BibliotecaSeta />
            </a>
          </>
        )}
      </div>
      <p className="bs-compra-nota">Pagamento único, sem cobrança automática. Garantia de 7 dias.</p>
      {!membro && (
        <p className="bs-compra-volta">
          Já tinha pedido este guia? Ele continua na sua conta. <a href="/membros/">Entrar na Área de Membros</a>
        </p>
      )}
    </div>
  );
};

// itens: [número, título, nota]. Linha sem número é introdução, bônus ou
// conclusão. Tudo vem do sumário do PDF: mudou o PDF, muda na página.
const BsDentro = ({titulo, texto, pronto, quem, itens}) => {
  // No celular a lista comprida abre pela metade. Só depois de montar: sem
  // JavaScript ela aparece inteira.
  const [curta, setCurta] = React.useState(false);
  const lista = React.useRef(null);
  React.useEffect(() => {
    if (itens.length > 10 && window.matchMedia('(max-width: 720px)').matches) setCurta(true);
  }, []);
  const abrir = () => {
    setCurta(false);
    // Leva o foco pra primeira linha que apareceu.
    requestAnimationFrame(() => {
      const li = lista.current && lista.current.children[8];
      if (li) li.focus({preventScroll: true});
    });
  };
  return (
    <section className="bs-dentro" id="conteudo">
      <div className="bs-dentro-topo">
        <span className="bs-eyebrow">O que tem dentro</span>
        <h2 className="bs-dentro-titulo">{titulo[0]} <em>{titulo[1]}</em></h2>
        <p className="bs-dentro-texto">{texto}</p>
      </div>
      <div className="bs-dentro-indice">
        <ol ref={lista} className={'bs-dentro-lista' + (itens.length > 14 ? ' is-dupla' : '') + (curta ? ' is-curta' : '')}>
          {itens.map(([n, t, nota]) => (
            <li key={n + t} tabIndex={-1}>
              <span className="bs-dentro-n">{n}</span>
              <span className="bs-dentro-t">{t}{nota && <small>{nota}</small>}</span>
            </li>
          ))}
        </ol>
        {curta && <button type="button" className="bs-dentro-mais" onClick={abrir}>Ver a lista inteira</button>}
      </div>
      <div className="bs-dentro-lado">
        <h3>Já vem pronto pra usar</h3>
        <ul>{pronto.map((p) => <li key={p}>{p}</li>)}</ul>
        <h3>Pra quem é</h3>
        <p>{quem}</p>
      </div>
    </section>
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
          Todos os guias dos Bastidores num lugar só, no computador ou no
          celular. O que eu lançar durante o seu ano entra na sua conta, sem
          pagar de novo.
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
window.BsCompraGuia = BsCompraGuia;
window.BsDentro = BsDentro;
window.BsBiblioteca = BsBiblioteca;
