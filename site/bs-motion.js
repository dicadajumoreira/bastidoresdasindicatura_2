// Movimento das páginas públicas. Só mexe em aparência: marca elementos com
// data-mv e variáveis de estilo, nunca muda texto que o React controla.
// O desenho de cada efeito está no bs-visual.css e no bs-home.css.
(function () {
  const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const todos = (s, raiz) => [...(raiz || document).querySelectorAll(s)];
  const entre = (v, a, b) => Math.min(b, Math.max(a, v));

  // O React monta depois deste arquivo quando a página não veio pronta.
  function quandoPronto(fazer) {
    const root = document.getElementById('root');
    const montou = () => !root || (root.firstElementChild && Object.keys(root.firstElementChild).some((k) => k.startsWith('__react')));
    let voltas = 0;
    (function ver() {
      if (montou() || voltas++ > 600) fazer();
      else requestAnimationFrame(ver);
    })();
  }

  // ---------- Rolagem: um ouvinte só pra tudo ----------
  const naRolagem = [];
  let pedido = false;
  const rodar = () => { pedido = false; const y = window.scrollY; const h = window.innerHeight; naRolagem.forEach((f) => f(y, h)); };
  const pedir = () => { if (!pedido) { pedido = true; requestAnimationFrame(rodar); } };
  window.addEventListener('scroll', pedir, {passive: true});
  window.addEventListener('resize', pedir);

  // ---------- Entrada ao rolar ----------
  const TITULOS = '.bs-root h2, .lv-titulo, .ck-section-title, .pr-section-title, .pr-catalog-title, .ck-mba-grade-title';
  const FOTOS = '.bs-sobre-media';
  const BLOCOS = [
    '.bs-manifesto-quote', '.bs-manifest-col:first-child', '.bs-sobre-lead', '.bs-sobre-body p', '.bs-sobre-signature', '.bs-num-item',
    '.bs-estrutura-lead', '.bs-programa-grid li', '.bs-publico-perfil li', '.bs-virada', '.bs-vagas-lead', '.bs-conta', '.bs-tier', '.bs-vagas-note',
    '.bs-guias-texto', '.bs-depo', '.bs-fecho-lista li', '.bs-fecho-duvida', '.bs-footer-col',
    '.bs-dentro-texto', '.bs-dentro-lista li', '.bs-dentro-lado', '.bs-bib-lead', '.bs-bib-acoes', '.bs-bib-nota', '.ck-footer-block > *', '.ck-mba-grade > *',
    '.pr-catalog-item', '.pr-tier', '.pr-compare-scroll', '.pr-faq-item',
    '.lv-bloco', '.lv-chave', '.lv-leva li', '.lv-caixa', '.lv-duvidas details',
    '.in-card', '.in-steps li', '.cv-empty', '.cv-cta',
  ].join(',');
  // Parado de propósito: nada se move entre a abertura e o Capítulo I.
  const QUIETO = '.bs-loja, dialog';
  function entradas() {
    if (calmo) return;
    // Conta pela posição na tela, e não por IntersectionObserver: o recorte da
    // entrada deixaria o título invisível até pro próprio observador.
    let espera = [];
    const fila = new Map();
    const marcar = (el, tipo) => {
      // O que já está na tela fica quieto: nada pisca ao abrir a página.
      if (el.dataset.mv || el.getBoundingClientRect().top < window.innerHeight) return;
      const n = fila.get(el.parentElement) || 0;
      fila.set(el.parentElement, n + 1);
      if (!tipo) el.style.setProperty('--mvd', n % 8);
      if (tipo) el.dataset.mvt = tipo;
      el.dataset.mv = 'fora';
      espera.push(el);
    };
    todos(TITULOS).forEach((el) => { if (!el.closest(QUIETO)) marcar(el, 'titulo'); });
    todos(FOTOS).forEach((el) => marcar(el, 'foto'));
    todos(BLOCOS).forEach((el) => marcar(el));
    naRolagem.push((y, h) => {
      if (!espera.length) return;
      const agora = espera.filter((el) => el.getBoundingClientRect().top < h * 0.93);
      if (!agora.length) return;
      espera = espera.filter((el) => !agora.includes(el));
      agora.forEach((el) => {
        el.dataset.mv = 'dentro';
        // Terminou de entrar: solta o elemento pra não atrasar o efeito do mouse.
        setTimeout(() => { delete el.dataset.mv; delete el.dataset.mvt; el.style.removeProperty('--mvd'); }, 3200);
      });
    });
    // Imprimir mostra tudo, mesmo o que ainda não foi rolado.
    window.addEventListener('beforeprint', () => { espera.forEach((el) => { delete el.dataset.mv; }); espera = []; });
  }

  // ---------- Fotos que andam mais devagar que a página ----------
  function paralaxe() {
    const els = todos('[data-paralaxe]');
    if (calmo || !els.length) return;
    naRolagem.push((y, h) => els.forEach((el) => {
      const r = el.parentElement.getBoundingClientRect();
      if (r.bottom < -80 || r.top > h + 80) return;
      const meio = (r.top + r.height / 2 - h / 2) / h;
      el.style.setProperty('--y', (meio * -Number(el.dataset.paralaxe)).toFixed(1) + 'px');
    }));
  }

  // ---------- Números que contam até o valor ----------
  function numeros() {
    const els = todos('[data-conta]');
    if (calmo || !els.length || !('IntersectionObserver' in window)) return;
    const olho = new IntersectionObserver((vistos) => vistos.forEach((v) => {
      if (!v.isIntersecting) return;
      olho.unobserve(v.target);
      const el = v.target;
      const fim = Number(el.dataset.conta);
      const casas = (el.dataset.conta.split('.')[1] || '').length;
      const t0 = performance.now();
      (function passo(t) {
        const p = entre((t - t0) / 3000, 0, 1);
        el.firstChild.nodeValue = (fim * (1 - Math.pow(1 - p, 3))).toLocaleString('pt-BR', {minimumFractionDigits: casas, maximumFractionDigits: casas});
        if (p < 1) requestAnimationFrame(passo);
      })(t0);
    }), {threshold: 0.6});
    els.forEach((el) => { if (el.getBoundingClientRect().top > window.innerHeight) olho.observe(el); });
  }

  // ---------- Texto que acende conforme a leitura ----------
  function acender() {
    const listas = todos('[data-foco]');
    const textos = todos('[data-acende]').map((el) => ({el, palavras: todos('span', el)}));
    if (calmo) return;
    listas.forEach((el) => el.classList.add('is-vivo'));
    textos.forEach(({el}) => el.classList.add('is-vivo'));
    naRolagem.push((y, h) => {
      listas.forEach((el) => [...el.children].forEach((li) => {
        const r = li.getBoundingClientRect();
        li.style.setProperty('--f', entre((h * 0.96 - r.top) / (h * 0.42), 0, 1).toFixed(3));
      }));
      textos.forEach(({el, palavras}) => {
        const r = el.getBoundingClientRect();
        if (r.top > h || r.bottom < 0) return;
        const p = entre((h * 0.86 - r.top) / (r.height + h * 0.34), 0, 1);
        const ate = Math.ceil(p * palavras.length);
        palavras.forEach((s, i) => s.classList.toggle('is-lida', i < ate));
      });
    });
  }

  // ---------- As cinco partes do encontro ----------
  function partes() {
    const grade = document.querySelector('[data-partes]');
    if (!grade) return;
    const itens = todos('.bs-parte', grade);
    naRolagem.push((y, h) => {
      const g = grade.getBoundingClientRect();
      if (g.bottom < 0 || g.top > h) return;
      let ativa = 0;
      itens.forEach((li, i) => { if (li.getBoundingClientRect().top < h * 0.55) ativa = i; });
      grade.style.setProperty('--ativa', ativa);
      grade.style.setProperty('--andou', entre((h * 0.55 - g.top) / g.height, 0, 1).toFixed(3));
      itens.forEach((li, i) => li.classList.toggle('is-ativa', i === ativa));
    });
    grade.classList.add('is-vivo');
  }

  // ---------- Luz e inclinação que seguem o mouse ----------
  function ponteiro() {
    if (!mouse || calmo) return;
    todos('.bs-tier, .pr-tier, .bs-depo').forEach((el) => {
      el.classList.add('tem-luz');
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top) + 'px');
      });
    });
    const inclinar = (area, alvo, forca) => {
      if (!area || !alvo) return;
      area.addEventListener('pointermove', (e) => {
        const r = area.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        alvo.style.setProperty('--ty', (x * forca).toFixed(2) + 'deg');
        alvo.style.setProperty('--tx', (-y * forca).toFixed(2) + 'deg');
      });
      area.addEventListener('pointerleave', () => { alvo.style.removeProperty('--ty'); alvo.style.removeProperty('--tx'); });
    };
    inclinar(document.querySelector('.ck-hero'), document.querySelector('.ck-capa'), 34);
    inclinar(document.querySelector('.bs-hero'), document.querySelector('.bs-hero-portrait'), 7);
    inclinar(document.querySelector('.pr-hero'), document.querySelector('.pr-leque'), 16);
    inclinar(document.querySelector('.lv-hero'), document.querySelector('.lv-livro'), 18);
  }

  // ---------- Prateleira de guias ----------
  function prateleira() {
    const faixa = document.querySelector('[data-prateleira]');
    if (!faixa) return;
    const itens = [...faixa.children];
    const girar = () => {
      const r = faixa.getBoundingClientRect();
      const meio = r.left + r.width / 2;
      itens.forEach((li) => {
        const c = li.getBoundingClientRect();
        li.style.setProperty('--k', entre((c.left + c.width / 2 - meio) / (r.width / 2), -1.2, 1.2).toFixed(3));
      });
    };
    let sozinha = !calmo;
    let rumo = 1;
    let visivel = false;
    const parar = () => { sozinha = false; faixa.classList.remove('is-solta'); };
    // Anda por tempo, e não por quadro: igual em tela de 60 e de 120 Hz.
    const passo = (t) => {
      if (!sozinha || !visivel) return;
      const antes = faixa.scrollLeft;
      pos += Math.min(t - (ultimo || t), 50) * 0.014 * rumo;
      ultimo = t;
      faixa.scrollLeft = pos;
      if (Math.abs(faixa.scrollLeft - antes) < 0.01 && Math.abs(pos - faixa.scrollLeft) > 1.5) { rumo *= -1; pos = faixa.scrollLeft; }
      requestAnimationFrame(passo);
    };
    let pos = 0;
    let ultimo = 0;
    faixa.addEventListener('scroll', () => requestAnimationFrame(girar), {passive: true});
    window.addEventListener('resize', girar);
    ['pointerdown', 'wheel', 'touchstart', 'focusin', 'mouseenter'].forEach((ev) => faixa.addEventListener(ev, parar, {passive: true}));
    todos('[data-prat-ir]').forEach((b) => b.addEventListener('click', () => {
      parar();
      faixa.scrollBy({left: Number(b.dataset.pratIr) * Math.max(260, faixa.clientWidth * 0.6), behavior: calmo ? 'auto' : 'smooth'});
    }));
    girar();
    if (sozinha && 'IntersectionObserver' in window) {
      faixa.classList.add('is-solta');
      new IntersectionObserver((v) => {
        visivel = v[0].isIntersecting;
        if (visivel && sozinha) { pos = faixa.scrollLeft; ultimo = 0; requestAnimationFrame(passo); }
      }, {threshold: 0.25}).observe(faixa);
    }
  }

  // ---------- Botão que acompanha no celular (só na página inicial) ----------
  function barraCelular() {
    const hero = document.querySelector('.bs-hero');
    // Onde já tem botão de compra na tela, a barra sai da frente.
    const compras = ['loja', 'vagas', 'contato'].map((id) => document.getElementById(id));
    if (!hero || !compras.every(Boolean)) return;
    const barra = document.createElement('a');
    barra.className = 'bs-barra';
    barra.href = '#loja';
    barra.textContent = 'Ver tudo e comprar';
    document.body.appendChild(barra);
    naRolagem.push((y, h) => {
      const comprando = compras.some((el) => { const r = el.getBoundingClientRect(); return r.top < h * 0.8 && r.bottom > h * 0.3; });
      const mostra = hero.getBoundingClientRect().bottom < h * 0.3 && !comprando && compras[2].getBoundingClientRect().top > 0;
      barra.classList.toggle('is-visivel', mostra);
      barra.tabIndex = mostra ? 0 : -1;
    });
  }

  window.addEventListener('load', () => setTimeout(() => document.documentElement.classList.add('bs-suave'), 400));

  quandoPronto(() => {
    entradas(); paralaxe(); numeros(); acender(); partes(); ponteiro(); prateleira(); barraCelular();
    rodar();
  });
})();
