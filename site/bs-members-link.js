// Menu do topo de TODAS as páginas públicas. O desenho dele está no
// bs-visual.css. Some quando a pessoa desce a página e volta quando sobe.
// No celular vira um menu de tela cheia.
//
// Os links de seção (Manifesto, Juliana, Estrutura, Vagas, Guias) são
// âncoras da home; nas outras páginas viram '/#manifesto' etc.
//
// Pra adicionar em nova página, inclua no final do <body>:
//   <script src="/bs-members-link.js" defer></script>
//
// Skip automático em /admin/ e /membros/.

(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // Service Worker DESATIVADO temporariamente (dez/2026) enquanto
  // investigo um relato de que a Area de Membros nao carrega em
  // alguns browsers. Em vez de REGISTRAR o SW, forcamos o unregister
  // de qualquer SW previo que possa estar servindo cache quebrado.
  const path = window.location.pathname || '';
  const isAdmin = path.startsWith('/admin');
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister().catch(() => {}));
    }).catch(() => {});
  }

  // Rodape HubStation. A home renderiza o dela no BsFooter (React monta
  // depois deste script, entao nao da pra detectar pelo DOM).
  const isHome = path === '/' || path === '/index.html';
  if (!isAdmin && !isHome && !document.querySelector('a[href*="hubstation.com.br"]')) {
    const powered = document.createElement('div');
    powered.id = 'bs-powered';
    powered.style.cssText = "padding:18px 20px 22px;text-align:center;font:12px/1.5 -apple-system,'Segoe UI',sans-serif;letter-spacing:0.04em;background:#121420;color:rgba(247,245,242,0.6);";
    powered.innerHTML = 'Powered By <a href="https://hubstation.com.br/" target="_blank" rel="noreferrer" style="color:#DABDA9;text-decoration:underline">@Hubstation</a>';
    document.body.appendChild(powered);
  }

  if (path.startsWith('/admin') || path.startsWith('/membros')) return;

  function inject() {
    if (document.getElementById('bs-nav')) return;

    // Página que não carregou o bs-visual.css pelo HTML carrega por aqui.
    if (getComputedStyle(document.documentElement).getPropertyValue('--bs-visual').trim() !== '1') {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = '/bs-visual.css';
      document.head.appendChild(css);
    }

    let membro = false;
    try {
      const data = JSON.parse(localStorage.getItem('bs-membros-token') || 'null');
      membro = !!(data && data.email && data.exp && Date.now() < data.exp);
    } catch {}
    const rotuloMembro = membro ? 'Minha biblioteca' : 'Área de Membros';

    const secao = (id) => (isHome ? '#' : '/#') + id;
    const itens = [
      ['Manifesto', secao('manifesto')],
      ['Juliana', secao('sobre')],
      ['Estrutura', secao('estrutura')],
      ['Vagas', secao('vagas')],
      ['Guias', secao('guias')],
      ['Biblioteca', '/premium/'],
      ['Livro', '/livro/'],
    ];
    const aqui = (href) => (href === path ? ' class="is-aqui" aria-current="page"' : '');

    const nav = document.createElement('header');
    nav.id = 'bs-nav';
    nav.className = 'bs-nav';
    nav.innerHTML =
      '<a class="bs-nav-marca" href="/" aria-label="Bastidores da Sindicatura, página inicial"><b>Bastidores</b><small>da Sindicatura</small></a>' +
      '<nav class="bs-nav-links" aria-label="Navegação principal">' + itens.map(([t, h]) => `<a href="${h}"${aqui(h)}>${t}</a>`).join('') + '</nav>' +
      '<div class="bs-nav-acoes">' +
        `<a class="bs-nav-bt bs-nav-membros" href="/membros/">${rotuloMembro}</a>` +
        `<a class="bs-nav-bt is-cheio" href="${secao('contato')}">Reservar vaga</a>` +
        '<button type="button" class="bs-nav-abre" aria-expanded="false" aria-controls="bs-menu"><span>Menu</span><i aria-hidden="true"></i></button>' +
      '</div>' +
      '<span class="bs-nav-linha" aria-hidden="true"></span>';

    const menu = document.createElement('div');
    menu.id = 'bs-menu';
    menu.className = 'bs-menu';
    menu.innerHTML =
      '<ul>' + itens.map(([t, h], i) => `<li><a style="--i:${i}" href="${h}">${t}</a></li>`).join('') + '</ul>' +
      '<div class="bs-menu-pe">' +
        `<a class="bs-nav-bt is-cheio" href="${secao('contato')}">Reservar vaga na mentoria</a>` +
        `<a class="bs-nav-bt" href="/membros/">${rotuloMembro}</a>` +
      '</div>';

    document.body.prepend(nav, menu);

    const html = document.documentElement;
    const botao = nav.querySelector('.bs-nav-abre');
    const abrir = (sim) => {
      html.classList.toggle('bs-menu-aberto', sim);
      botao.setAttribute('aria-expanded', String(sim));
      botao.firstElementChild.textContent = sim ? 'Fechar' : 'Menu';
    };
    botao.addEventListener('click', () => abrir(!html.classList.contains('bs-menu-aberto')));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) abrir(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && html.classList.contains('bs-menu-aberto')) { abrir(false); botao.focus(); }
    });
    window.matchMedia('(min-width: 1121px)').addEventListener('change', (e) => { if (e.matches) abrir(false); });

    // Some descendo, volta subindo. E mostra o quanto da página já passou.
    const secoes = isHome ? itens.filter(([, h]) => h[0] === '#').map(([, h]) => h.slice(1)) : [];
    const links = [...nav.querySelectorAll('.bs-nav-links a')];
    let ultimo = window.scrollY;
    let pedido = false;
    const rolou = () => {
      pedido = false;
      const y = window.scrollY;
      const total = html.scrollHeight - window.innerHeight;
      nav.style.setProperty('--lido', total > 400 ? Math.min(1, y / total).toFixed(4) : 0);
      if (Math.abs(y - ultimo) > 6) {
        nav.classList.toggle('is-fora', y > ultimo && y > 160 && !html.classList.contains('bs-menu-aberto'));
        ultimo = y;
      }
      if (secoes.length) {
        let atual = '';
        secoes.forEach((id) => {
          const el = document.getElementById(id);
          if (el && el.getBoundingClientRect().top < window.innerHeight * 0.4 && el.getBoundingClientRect().bottom > window.innerHeight * 0.2) atual = id;
        });
        links.forEach((a) => a.classList.toggle('is-aqui', a.getAttribute('href') === '#' + atual));
      }
    };
    window.addEventListener('scroll', () => { if (!pedido) { pedido = true; requestAnimationFrame(rolou); } }, {passive: true});
    rolou();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject);
  } else {
    inject();
  }

  // ===========================================================
  // Pop-up de saida (exit intent): mostra 1x por sessao em
  // landings de material, sugerindo o Premium.
  // Nao mostra em /premium/, /premium/obrigado/, /livro/, /politica-de-privacidade/,
  // /regulamento-mba/ e pra quem ja esta logado como membro.
  // ===========================================================
  const EXIT_SKIP = ['/premium', '/livro', '/comprar-', '/politica-de-privacidade', '/regulamento-mba', '/mba', '/'];
  const isLandingWithExitPopup = () => {
    if (path === '/' || path === '/index.html') return false; // home nao
    return !EXIT_SKIP.some((p) => path === p || path.startsWith(p + '/'));
  };
  const alreadyMember = () => {
    try {
      const saved = localStorage.getItem('bs-membros-token');
      if (!saved) return false;
      const data = JSON.parse(saved);
      return !!(data && data.email && data.exp && Date.now() < data.exp);
    } catch { return false; }
  };
  const EXIT_SEEN_KEY = 'bs-exit-popup-seen-v1';
  const SESSION_EXIT_KEY = 'bs-exit-popup-session';

  function showExitPopup() {
    if (document.getElementById('bs-exit-popup')) return;
    try {
      if (sessionStorage.getItem(SESSION_EXIT_KEY)) return;
      sessionStorage.setItem(SESSION_EXIT_KEY, '1');
      localStorage.setItem(EXIT_SEEN_KEY, Date.now().toString());
    } catch {}

    const bd = document.createElement('div');
    bd.id = 'bs-exit-popup';
    bd.style.cssText = 'position:fixed;inset:0;background:rgba(10,11,16,0.86);z-index:999999;display:flex;align-items:center;justify-content:center;padding:20px;animation:bsExitFade 180ms ease;';
    bd.innerHTML = `
      <style>
        @keyframes bsExitFade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes bsExitUp { from { transform: translateY(16px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      </style>
      <div style="background:#FBF8F2;color:#1A1C29;max-width:460px;width:100%;padding:38px 32px;border-radius:2px;position:relative;font-family:-apple-system,'Segoe UI',sans-serif;animation:bsExitUp 220ms ease;box-shadow:0 20px 60px rgba(0,0,0,0.5);">
        <button type="button" aria-label="Fechar" id="bs-exit-popup-close" style="position:absolute;top:10px;right:12px;background:transparent;border:0;font-size:28px;color:#8a8881;cursor:pointer;line-height:1;padding:4px 10px;">&times;</button>
        <p style="margin:0 0 8px;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;font-weight:800;color:#B89579;">Antes de ir</p>
        <h3 style="margin:0 0 14px;font-family:'Bodoni Moda',Georgia,serif;font-size:28px;font-weight:500;line-height:1.15;letter-spacing:-0.01em;">
          Que tal <em style="color:#B89579;font-style:italic;">todos os guias</em> de uma vez?
        </h3>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:rgba(26,28,41,0.72);">
          A Biblioteca Premium reúne toda a coleção dos Bastidores por R$ 97 (pagamento único). É 1 ano de acesso, com todo guia novo que eu lançar nesse período. Sem cobrança automática.
        </p>
        <a href="/premium/?plano=basico" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:14px 26px;text-decoration:none;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;font-weight:800;">Comprar a Biblioteca</a>
        <button type="button" id="bs-exit-popup-later" style="background:transparent;border:0;color:rgba(26,28,41,0.5);font-size:12px;margin-left:12px;cursor:pointer;text-decoration:underline;">Fica pra depois</button>
      </div>
    `;
    document.body.appendChild(bd);
    const close = () => { try { document.body.removeChild(bd); } catch {} };
    bd.querySelector('#bs-exit-popup-close').addEventListener('click', close);
    bd.querySelector('#bs-exit-popup-later').addEventListener('click', close);
    bd.addEventListener('click', (e) => { if (e.target === bd) close(); });
  }

  function armExitIntent() {
    if (!isLandingWithExitPopup()) return;
    if (alreadyMember()) return;
    let armed = false;
    setTimeout(() => { armed = true; }, 8000); // da 8s de leitura antes

    // Desktop: mouse sai pra cima
    document.addEventListener('mouseout', (e) => {
      if (!armed) return;
      if (e.clientY > 0) return;
      if (e.relatedTarget || e.toElement) return;
      showExitPopup();
    });

    // Mobile: scroll pra cima rapido depois de rolar razoavelmente
    let lastY = window.scrollY || 0;
    let scrolledEnough = false;
    document.addEventListener('scroll', () => {
      const y = window.scrollY || 0;
      if (y > 600) scrolledEnough = true;
      if (!armed || !scrolledEnough) { lastY = y; return; }
      if (y < lastY - 150) showExitPopup();
      lastY = y;
    }, {passive: true});
  }
  armExitIntent();
})();
