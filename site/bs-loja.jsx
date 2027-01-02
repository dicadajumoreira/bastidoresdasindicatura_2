// Bastidores · LOJA DA PÁGINA INICIAL
// Tudo que está à venda fica em PRODUTOS. Usam esta lista: BsLoja (vitrine
// abaixo da abertura), BsVagas (os dois formatos da Mentoria), BsFecho (fim da
// página) e BsCompra (a janela de pagamento).
//
// O botão é sempre o BsComprar. Ele abre a BsCompra na própria página, e o
// link /?comprar=<produto> faz o mesmo de fora (e-mail, outra página, volta
// da Stripe). Quem está com a conta aberta vai comprar na Área de Membros.
//
// O valor cobrado vem da Stripe. Mudou lá, muda aqui e nos outros lugares
// listados no CLAUDE.md.

const LOJA_RECEBE = '/api/formas-pagamento';

const PRODUTOS = {
  livro: {
    familia: 'O livro', nome: 'O Condomínio Mais Feliz da Terra', curto: 'O livro',
    resumo: 'Digital, em PDF. Fica na sua conta, sem prazo.',
    card: 39.9, pix: 39.9,
    api: '/api/livro', corpo: {},
    leva: [
      '157 páginas pra ler no celular, no tablet ou no computador',
      'Prólogo, 23 capítulos e epílogo',
      'Sem prazo: o livro continua seu',
    ],
  },
  basico: {
    familia: 'Biblioteca', nome: 'Biblioteca Básico', curto: 'Básico',
    resumo: 'Todos os guias por 1 ano.',
    card: 97, pix: 87.3,
    api: '/api/create-premium-checkout', corpo: {tier: 'basico'},
    leva: [
      '1 ano de acesso a todos os guias',
      'Os guias que eu lançar nesse período',
      'Tudo na sua conta, no computador e no celular',
    ],
  },
  plus: {
    familia: 'Biblioteca', nome: 'Biblioteca Plus', curto: 'Plus',
    resumo: 'Os guias e 12 encontros on-line comigo.',
    card: 197, pix: 177.3,
    api: '/api/create-premium-checkout', corpo: {tier: 'plus'},
    leva: [
      'Tudo do Básico',
      '12 encontros on-line e ao vivo, um por mês, comigo e convidados',
      'Gravação e material de apoio em até 72 horas',
      'Grupo VIP no WhatsApp',
    ],
  },
  experience: {
    familia: 'Mentoria', nome: 'Mentoria Experience', curto: 'Experience',
    resumo: 'Em grupo. São 25 lugares.',
    card: 4997, pix: 4497.3,
    api: '/api/stripe-checkout-session', corpo: {modalidade: 'experience'},
    leva: [
      '12 encontros on-line e ao vivo, toda terça, das 7h30 às 9h',
      'Hot seats, estudos de caso, modelos prontos e gravações',
      'Certificado Condo Academy',
      '1 ano da Biblioteca Plus',
    ],
  },
  executive: {
    familia: 'Mentoria', nome: 'Mentoria Executive', curto: 'Executive',
    resumo: 'Em grupo e com 2 conselhos só nossos. São 5 lugares.',
    card: 8997, pix: 8097.3,
    api: '/api/stripe-checkout-session', corpo: {modalidade: 'executive'},
    leva: [
      'Tudo da Experience',
      '2 conselhos individuais comigo, de 1h30 cada',
      'Acompanhamento mais próximo',
      'Prioridade nas próximas turmas',
    ],
  },
};

// Terças da Turma 01, as mesmas da Sala da Mentoria.
const TERCAS = ['2 mar', '9 mar', '16 mar', '23 mar', '30 mar', '6 abr', '13 abr', '20 abr', '27 abr', '4 mai', '11 mai', '18 mai'];
const LOJA_LEQUE = ['conflitos', 'lgpd', 'reputacao-sindico', 'ia-na-vida-real-chatgpt', 'saude-mental'];
const LOJA_CONTATO = 'contato@dicadajumoreira.com.br';

const real = (v) => 'R$\u00a0' + v.toLocaleString('pt-BR', {minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2});

// "on-line" nunca quebra no meio da linha.
const inteiro = (t) => t.split(/(on-line)/).map((x, i) => (i % 2 ? <span key={i} style={{whiteSpace: 'nowrap'}}>{x}</span> : x));

const SetaLoja = () => (
  <svg width="18" height="12" viewBox="0 0 18 12" fill="none" aria-hidden="true">
    <path d="M1 6h15M11 1l5 5-5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

// O que a conta da Stripe recebe hoje e quais turmas já encheram. Uma
// pergunta só por página, mesmo com vários botões.
let formasDaLoja = null;
const useFormas = () => {
  const [formas, setFormas] = React.useState({vendas: true, pix: false, esgotadas: []});
  React.useEffect(() => {
    formasDaLoja = formasDaLoja || fetch(LOJA_RECEBE).then((r) => r.json()).catch(() => ({}));
    formasDaLoja.then((d) => setFormas({vendas: d.vendas !== false, pix: d.pix === true, esgotadas: d.esgotadas || []}));
  }, []);
  return formas;
};

const contaAberta = () => {
  try {
    const s = JSON.parse(localStorage.getItem('bs-membros-token') || 'null');
    return !!(s && s.email && s.exp && Date.now() < s.exp);
  } catch { return false; }
};

// Turma cheia: o botão passa a pedir aviso da próxima. `cheia` troca o texto.
const BsComprar = ({id, className, cheia, children}) => {
  const {esgotadas} = useFormas();
  if (esgotadas.includes(id)) {
    return (
      <a className={className + ' is-esgotado'} href={`mailto:${LOJA_CONTATO}?subject=${encodeURIComponent('Próxima turma: ' + PRODUTOS[id].nome)}`}>
        {cheia || 'Turma completa. Quero a próxima'}
      </a>
    );
  }
  const abrir = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    window.dispatchEvent(new CustomEvent('bs-comprar', {detail: id}));
  };
  return <a className={className} href={'/?comprar=' + id} onClick={abrir}>{children}</a>;
};

// O lugar do preço no Pix já fica guardado, pra página não pular quando ele entra.
const NoPix = ({id, className}) => {
  const {pix} = useFormas();
  const p = PRODUTOS[id];
  const texto = p.pix < p.card ? `${real(p.pix)} no Pix` : 'no Pix ou no cartão';
  return <small className={className} style={pix ? undefined : {visibility: 'hidden'}}>{texto}</small>;
};

const LojaOferta = ({id}) => {
  const p = PRODUTOS[id];
  return (
    <div className="bs-oferta">
      <div className="bs-oferta-o-que">
        <h4>{p.curto}</h4>
        <p>{inteiro(p.resumo)}</p>
      </div>
      <p className="bs-oferta-preco"><b>{real(p.card)}</b><NoPix id={id} /></p>
      <BsComprar id={id} className="bs-oferta-bt">Comprar agora</BsComprar>
    </div>
  );
};

const BsLoja = () => {
  const {vendas} = useFormas();
  return (
    <section className="bs-loja" id="loja" data-screen-label="02 Loja">
      <div className="bs-loja-topo">
        <h2 className="bs-loja-titulo">Por onde você <em>quer começar?</em></h2>
        <p>
          Você escolhe e paga aqui mesmo. O livro e a Biblioteca abrem na hora,
          e a vaga na Mentoria fica garantida.
        </p>
      </div>

      {!vendas && <p className="bs-loja-aviso" role="status">As vendas abrem em breve. Falta só liberar o pagamento on-line.</p>}

      <div className="bs-loja-grade">
        <article className="bs-porta is-livro">
          <a className="bs-porta-cena" href="/livro/" tabIndex="-1" aria-hidden="true">
            <img src="/assets/livro/capa-400.jpg" width="400" height="640" alt="" />
          </a>
          <div className="bs-porta-texto">
            <h3>O Condomínio Mais Feliz da Terra</h3>
            <p>O que trinta viagens a Orlando me ensinaram sobre gente, prédios e o ofício de cuidar.</p>
            <a href="/livro/#trecho">Ler um trecho</a>
          </div>
          <LojaOferta id="livro" />
        </article>

        <article className="bs-porta is-biblioteca">
          <a className="bs-porta-cena" href="/premium/" tabIndex="-1" aria-hidden="true">
            {LOJA_LEQUE.map((slug, i) => (
              <img key={slug} src={'/vault/thumbs/' + slug + '.jpg'} width="400" height="566" alt="" style={{'--p': i - (LOJA_LEQUE.length - 1) / 2}} />
            ))}
          </a>
          <div className="bs-porta-texto">
            <h3>A Biblioteca</h3>
            <p>Os guias que eu escrevi pro dia a dia do síndico, da assembleia ao WhatsApp do prédio.</p>
            <a href="/premium/">Ver os guias</a>
          </div>
          <LojaOferta id="basico" />
          <LojaOferta id="plus" />
        </article>

        <article className="bs-porta is-mentoria">
          <div className="bs-porta-cena">
            <p className="bs-tercas-k">Terças, 7h30</p>
            <ol className="bs-tercas" aria-label="Datas dos encontros da Turma 01">
              {TERCAS.map((d) => { const [dia, mes] = d.split(' '); return <li key={d}><b>{dia}</b> <span>{mes}</span></li>; })}
            </ol>
          </div>
          <div className="bs-porta-texto">
            <h3>A Mentoria</h3>
            <p>Doze semanas on-line e ao vivo comigo, com caso real na mesa. A primeira turma começa em 2&nbsp;de&nbsp;março.</p>
            <a href="#estrutura">Ver como funciona</a>
          </div>
          <LojaOferta id="experience" />
          <LojaOferta id="executive" />
        </article>
      </div>
    </section>
  );
};

// ---------- Janela de pagamento ----------
const BsCompra = () => {
  const janela = React.useRef(null);
  const {vendas, pix, esgotadas} = useFormas();
  const [id, setId] = React.useState(null);
  const [data, setData] = React.useState({nome: '', email: '', whatsapp: ''});
  const [metodo, setMetodo] = React.useState(null); // null: ainda não escolheu
  const [busy, setBusy] = React.useState(false);
  const [erro, setErro] = React.useState('');

  React.useEffect(() => {
    const abrir = (qual) => {
      if (!PRODUTOS[qual]) return;
      if (contaAberta()) { window.location.href = '/membros/?comprar=' + qual; return; }
      try {
        const salvo = JSON.parse(localStorage.getItem('bs-lead') || '{}');
        setData((d) => ({nome: d.nome || salvo.nome || '', email: d.email || salvo.email || '', whatsapp: d.whatsapp || salvo.whatsapp || ''}));
      } catch {}
      setErro('');
      setBusy(false);
      setId(qual);
    };
    const ouvir = (e) => abrir(e.detail);
    // Voltou da Stripe pelo botão do navegador: libera o botão de novo.
    const voltou = (e) => { if (e.persisted) setBusy(false); };
    window.addEventListener('bs-comprar', ouvir);
    window.addEventListener('pageshow', voltou);
    // /?comprar=plus chega com a compra aberta, depois de saber se tem Pix.
    const url = new URL(window.location.href);
    const pedido = url.searchParams.get('comprar');
    if (pedido) {
      url.searchParams.delete('comprar');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      formasDaLoja.then(() => abrir(pedido));
    }
    return () => { window.removeEventListener('bs-comprar', ouvir); window.removeEventListener('pageshow', voltou); };
  }, []);

  React.useEffect(() => {
    if (!id || !janela.current || janela.current.open) return;
    janela.current.showModal();
    // O foco vai pro título, e não pro primeiro botão. No celular o teclado não sobe sozinho.
    document.getElementById('bs-caixa-nome').focus();
  }, [id]);

  if (!id) return null;
  const p = PRODUTOS[id];
  const irmaos = Object.keys(PRODUTOS).filter((k) => PRODUTOS[k].familia === p.familia);
  const pago = pix ? metodo || 'pix' : 'card';
  const total = p[pago];
  const fechar = () => { if (!busy) janela.current.close(); };

  const comprar = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setErro('');
    try {
      const antes = JSON.parse(localStorage.getItem('bs-lead') || '{}');
      localStorage.setItem('bs-lead', JSON.stringify({...antes, ...data}));
    } catch {}
    try {
      const res = await fetch(p.api, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({...data, ...p.corpo, metodo: pago, de: 'inicio'}),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.url) throw new Error(body.error || 'Não consegui abrir o pagamento. Tente de novo em um minuto.');
      if (typeof window.fbq === 'function') window.fbq('track', 'InitiateCheckout', {content_name: p.nome, content_category: p.familia, value: total, currency: 'BRL'});
      window.location.href = body.url;
    } catch (err) {
      setErro(err instanceof TypeError ? 'Sem conexão. Confira sua internet e tente de novo.' : err.message);
      setBusy(false);
    }
  };

  const campo = (nome, rotulo, extra) => (
    <label className="bs-caixa-campo">
      <span>{rotulo}</span>
      <input required name={nome} value={data[nome]} onChange={(e) => { const v = e.target.value; setData((d) => ({...d, [nome]: v})); }} {...extra} />
    </label>
  );
  const meio = (qual, rotulo, nota) => (
    <label className={'bs-caixa-meio' + (pago === qual ? ' is-on' : '')}>
      <input type="radio" name="metodo" value={qual} checked={pago === qual} onChange={() => setMetodo(qual)} />
      <b>{rotulo}</b>
      <span>{real(p[qual])}</span>
      {nota && <small>{nota}</small>}
    </label>
  );

  return (
    <dialog
      ref={janela} className="bs-caixa" aria-labelledby="bs-caixa-nome"
      onClose={() => setId(null)}
      onCancel={(e) => { if (busy) e.preventDefault(); }}
      onMouseDown={(e) => { if (e.target === janela.current) fechar(); }}
    >
      <div className="bs-caixa-dentro">
        <div className="bs-caixa-lado">
          {irmaos.length > 1 && (
            <div className="bs-caixa-troca" role="group" aria-label={p.familia}>
              {irmaos.map((k) => <button key={k} type="button" aria-pressed={k === id} disabled={busy} onClick={() => { setErro(''); setId(k); }}>{PRODUTOS[k].curto}</button>)}
            </div>
          )}
          <h2 id="bs-caixa-nome" tabIndex="-1">{p.nome}</h2>
          <ul>{p.leva.map((t) => <li key={t}>{inteiro(t)}</li>)}</ul>
          {p.familia === 'Mentoria' && <p className="bs-caixa-nota">A Turma 01 começa em 2 de março de 2027, terça, às 7h30.</p>}
          {p.familia === 'Biblioteca' && (
            <p className="bs-caixa-nota">
              {Date.now() < Date.parse('2027-03-04T00:00:00-03:00')
                ? 'Você entra hoje, e o seu ano só começa a contar em 4 de março de 2027.'
                : 'O seu ano começa a contar hoje.'}
            </p>
          )}
        </div>

        <div className="bs-caixa-pagar">
          <button type="button" className="bs-caixa-fecha" aria-label="Fechar" onClick={fechar}>×</button>
          {!vendas ? (
            <p className="bs-loja-aviso" role="status">As vendas abrem em breve. Falta só liberar o pagamento on-line. Assim que abrir, você compra por aqui mesmo.</p>
          ) : esgotadas.includes(id) ? (
            <p className="bs-loja-aviso" role="status">
              Essa turma encheu. Escreva pra <a href={`mailto:${LOJA_CONTATO}`}>{LOJA_CONTATO}</a> e eu te aviso da próxima.
            </p>
          ) : (
            <form onSubmit={comprar}>
              {campo('nome', 'Nome completo', {type: 'text', autoComplete: 'name'})}
              {campo('email', 'E-mail', {type: 'email', autoComplete: 'email', placeholder: 'O acesso chega por aqui'})}
              {campo('whatsapp', 'WhatsApp', {type: 'tel', autoComplete: 'tel', placeholder: '(11) 99999-9999'})}
              <fieldset className="bs-caixa-meios">
                <legend>Como você quer pagar</legend>
                {pix && meio('pix', 'Pix', p.pix < p.card ? '10% de desconto' : null)}
                {meio('card', 'Cartão', pix && p.pix === p.card ? null : 'pagamento único')}
              </fieldset>
              <button type="submit" className="bs-caixa-bt" disabled={busy}>
                <span>{busy ? 'Abrindo o pagamento...' : `Pagar ${real(total)}`}</span>
                {!busy && <SetaLoja />}
              </button>
              {erro && <p className="bs-caixa-erro" role="alert">{erro}</p>}
              <p className="bs-caixa-micro">
                Ao comprar você aceita a <a href="/politica-de-privacidade/">política de privacidade</a>.
                O pagamento é único, na página segura da Stripe. Se mudar de ideia em até 7 dias, eu devolvo tudo.
              </p>
              <p className="bs-caixa-micro">Já tem conta? <a href={'/membros/?comprar=' + id}>Compre por lá</a>, sem preencher nada.</p>
            </form>
          )}
        </div>
      </div>
    </dialog>
  );
};

// ---------- Fim da página ----------
const BsFecho = () => (
  <section className="bs-fecho" id="contato" data-screen-label="09 Comprar">
    <div className="bs-fecho-inner">
      <div className="bs-fecho-topo">
        <span className="bs-eyebrow">Capítulo VIII · Sua vez</span>
        <h2 className="bs-fecho-titulo">A vida real não espera <em>a próxima assembleia.</em></h2>
      </div>
      <ul className="bs-fecho-lista">
        {Object.keys(PRODUTOS).map((id) => (
          <li key={id}>
            <BsComprar id={id} className="bs-fecho-linha" cheia={<><span className="bs-fecho-nome">{PRODUTOS[id].nome}</span><span className="bs-fecho-bt">Turma completa</span></>}>
              <span className="bs-fecho-nome">{PRODUTOS[id].nome}</span>
              <span className="bs-fecho-preco">{real(PRODUTOS[id].card)}</span>
              <span className="bs-fecho-bt">Comprar <SetaLoja /></span>
            </BsComprar>
          </li>
        ))}
      </ul>
      <p className="bs-fecho-duvida">Ficou com alguma dúvida antes de comprar? Escreva pra <a href={`mailto:${LOJA_CONTATO}`}>{LOJA_CONTATO}</a>.</p>
    </div>
  </section>
);

Object.assign(window, {BsComprar, BsNoPix: NoPix, BsLoja, BsCompra, BsFecho});
