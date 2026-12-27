// Widget flutuante fixo no canto superior direito de TODAS as páginas
// públicas. 6 botões:
//   Manifesto · Juliana · Estrutura · Vagas · Reservar Mentoria · Área de Membros
//
// Os links de navegação (Manifesto, Juliana, Estrutura, Vagas) são
// anchors da home; em landings viram '/#manifesto' etc (volta pra
// home + scroll automático).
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
    if (document.getElementById('bs-floating-nav')) return;

    let membersLabel = 'Área de Membros';
    try {
      const saved = sessionStorage.getItem('bs-membros-token');
      if (saved) {
        const data = JSON.parse(saved);
        if (data && data.email && data.exp && Date.now() < data.exp) {
          membersLabel = 'Minha biblioteca';
        }
      }
    } catch {}

    // Prefixa anchors com '/' quando NÃO está na home (vira /#contato etc)
    const onHome = path === '/' || path === '/index.html';
    const href = (anchor) => onHome ? anchor : '/' + anchor;

    const wrap = document.createElement('nav');
    wrap.id = 'bs-floating-nav';
    wrap.setAttribute('aria-label', 'Navegação principal');
    wrap.style.cssText = [
      'position:fixed',
      'top:14px',
      'right:14px',
      'z-index:9999',
      'display:flex',
      'gap:4px',
      'align-items:center',
      'background:rgba(26,28,41,0.85)',
      'backdrop-filter:blur(8px)',
      '-webkit-backdrop-filter:blur(8px)',
      'border:1px solid rgba(218,189,169,0.30)',
      'padding:6px',
      'box-shadow:0 4px 18px rgba(0,0,0,0.35)',
    ].join(';');

    const linkBase = [
      'display:inline-flex',
      'align-items:center',
      'justify-content:center',
      'padding:8px 14px',
      'font-family:Georgia,"Bodoni Moda",serif',
      'font-size:10px',
      'font-weight:700',
      'letter-spacing:0.20em',
      'text-transform:uppercase',
      'text-decoration:none',
      'border:1px solid transparent',
      'transition:all 140ms ease',
      'cursor:pointer',
      'white-space:nowrap',
      'color:rgba(247,245,242,0.78)',
      'background:transparent',
    ].join(';');

    const linkHoverEnter = (el) => {
      el.style.color = '#F7F5F2';
      el.style.background = 'rgba(218,189,169,0.10)';
    };
    const linkHoverLeave = (el) => {
      el.style.color = 'rgba(247,245,242,0.78)';
      el.style.background = 'transparent';
    };

    const navItems = [
      {label: 'Manifesto', href: href('#manifesto')},
      {label: 'Juliana', href: href('#sobre')},
      {label: 'Estrutura', href: href('#estrutura')},
      {label: 'Vagas', href: href('#vagas')},
    ];

    const navEls = navItems.map((item) => {
      const a = document.createElement('a');
      a.href = item.href;
      a.textContent = item.label;
      a.style.cssText = linkBase;
      a.addEventListener('mouseenter', () => linkHoverEnter(a));
      a.addEventListener('mouseleave', () => linkHoverLeave(a));
      return a;
    });

    // Separador visual antes dos CTAs
    const sep = document.createElement('span');
    sep.style.cssText = 'display:inline-block;width:1px;height:22px;background:rgba(247,245,242,0.18);margin:0 4px';

    const ctaBase = [
      'display:inline-flex',
      'align-items:center',
      'justify-content:center',
      'padding:9px 16px',
      'font-family:Georgia,"Bodoni Moda",serif',
      'font-size:10px',
      'font-weight:700',
      'letter-spacing:0.20em',
      'text-transform:uppercase',
      'text-decoration:none',
      'border:1px solid rgba(218,189,169,0.55)',
      'transition:all 140ms ease',
      'cursor:pointer',
      'white-space:nowrap',
    ].join(';');

    const reservar = document.createElement('a');
    reservar.href = href('#contato');
    reservar.textContent = 'Reservar Mentoria';
    reservar.setAttribute('aria-label', 'Reservar minha aplicação para a Mentoria');
    reservar.style.cssText = ctaBase + ';background:rgba(218,189,169,0.95);color:#1A1C29';
    reservar.addEventListener('mouseenter', () => { reservar.style.background = '#F7F5F2'; });
    reservar.addEventListener('mouseleave', () => { reservar.style.background = 'rgba(218,189,169,0.95)'; });

    const membros = document.createElement('a');
    membros.href = '/membros/';
    membros.textContent = membersLabel;
    membros.setAttribute('aria-label', 'Acessar a Área de Membros');
    membros.style.cssText = ctaBase + ';background:transparent;color:#F7F5F2';
    membros.addEventListener('mouseenter', () => {
      membros.style.background = 'rgba(218,189,169,0.18)';
    });
    membros.addEventListener('mouseleave', () => {
      membros.style.background = 'transparent';
    });

    navEls.forEach((el) => wrap.appendChild(el));
    wrap.appendChild(sep);
    wrap.appendChild(reservar);
    wrap.appendChild(membros);

    // Mobile: esconde os links de nav (Manifesto/Juliana/Estrutura/Vagas)
    // e mantém só os 2 CTAs, com layout mais compacto
    const mq = window.matchMedia('(max-width: 880px)');
    const applyMobile = (matches) => {
      if (matches) {
        navEls.forEach((el) => { el.style.display = 'none'; });
        sep.style.display = 'none';
        wrap.style.padding = '4px';
        wrap.style.gap = '4px';
        wrap.style.top = '10px';
        wrap.style.right = '10px';
        reservar.textContent = 'Mentoria';
        membros.textContent = membersLabel === 'Minha biblioteca' ? 'Biblioteca' : 'Membros';
        reservar.style.cssText = ctaBase + ';padding:8px 12px;font-size:9px;letter-spacing:0.16em;background:rgba(218,189,169,0.95);color:#1A1C29';
        membros.style.cssText = ctaBase + ';padding:8px 12px;font-size:9px;letter-spacing:0.16em;background:transparent;color:#F7F5F2';
      } else {
        navEls.forEach((el) => { el.style.display = 'inline-flex'; });
        sep.style.display = 'inline-block';
        wrap.style.padding = '6px';
        wrap.style.gap = '4px';
        wrap.style.top = '14px';
        wrap.style.right = '14px';
        reservar.textContent = 'Reservar Mentoria';
        membros.textContent = membersLabel;
        reservar.style.cssText = ctaBase + ';background:rgba(218,189,169,0.95);color:#1A1C29';
        membros.style.cssText = ctaBase + ';background:transparent;color:#F7F5F2';
      }
    };
    applyMobile(mq.matches);
    mq.addEventListener('change', (e) => applyMobile(e.matches));

    document.body.appendChild(wrap);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject);
  } else {
    inject();
  }

  // ===========================================================
  // Pop-up de saida (exit intent): mostra 1x por sessao em
  // landings de material, sugerindo o Premium.
  // Nao mostra em /premium/, /premium/obrigado/, /politica-de-privacidade/,
  // /regulamento-mba/ e pra quem ja esta logado como membro.
  // ===========================================================
  const EXIT_SKIP = ['/premium', '/comprar-', '/politica-de-privacidade', '/regulamento-mba', '/mba', '/'];
  const isLandingWithExitPopup = () => {
    if (path === '/' || path === '/index.html') return false; // home nao
    return !EXIT_SKIP.some((p) => path === p || path.startsWith(p + '/'));
  };
  const alreadyMember = () => {
    try {
      const saved = sessionStorage.getItem('bs-membros-token');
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
          Que tal os <em style="color:#B89579;font-style:italic;">14 guias</em> de uma vez?
        </h3>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:rgba(26,28,41,0.72);">
          A Biblioteca Premium reúne toda a coleção dos Bastidores por R$ 97 (pagamento único). É 1 ano de acesso, com todo guia novo que eu lançar nesse período. Sem cobrança automática.
        </p>
        <a href="/premium/" style="display:inline-block;background:#1A1C29;color:#F7F5F2;padding:14px 26px;text-decoration:none;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;font-weight:800;">Conhecer o Premium</a>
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
