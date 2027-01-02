// Monta o site pra publicação: site/ (o que a gente edita) -> dist/ (o que
// vai pro ar). A Netlify roda este arquivo sozinha a cada publicação.
//
// O que faz em cada página, menos no /admin/:
//   1. Traduz o JSX antes de publicar, em vez de no navegador do visitante.
//   2. Junta os estilos e scripts em arquivos com nome próprio por versão,
//      então mudança nova nunca fica presa no cache.
//   3. Nas páginas de PRONTAS, já deixa o texto escrito no HTML. Ele aparece
//      na hora e o React assume por cima.
//
// Qualquer erro aqui interrompe a publicação e o site no ar continua como
// estava. Rodar local: node scripts/montar-site.mjs

process.env.NODE_ENV = 'production';

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {transformSync} from 'esbuild';

const require = createRequire(import.meta.url);
const React = require('react');
const {renderToString} = require('react-dom/server');

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(RAIZ, 'site');
const DIST = path.join(RAIZ, 'dist');

// Páginas que não dependem de login nem do horário pra mostrar o começo.
const PRONTAS = new Set([
  '/', '/premium/', '/livro/',
  '/checklist/', '/ebook-ia/', '/sindico-profissional/', '/sobrevivencia-whatsapp/',
  '/50-frases/', '/nr1/', '/conflitos/', '/saude-mental/', '/gestao-sob-ataque/',
  '/terceirizados/', '/carregadores/', '/lgpd/', '/reforma-tributaria/',
  '/reputacao-sindico/',
]);

// Não é traduzido na publicação.
const FORA = [/^admin\//, /^checklist\/material\.html$/, /^assets\//];

fs.rmSync(DIST, {recursive: true, force: true});
fs.cpSync(SITE, DIST, {recursive: true});
// O checklist em página inteira serve só pra gerar o PDF: não vai pro ar.
fs.rmSync(path.join(DIST, 'checklist/material.html'));
fs.mkdirSync(path.join(DIST, 'app'), {recursive: true});

const gravados = new Map();
const gravar = (nome, ext, texto) => {
  const h = createHash('sha256').update(texto).digest('hex').slice(0, 10);
  const url = `/app/${nome}-${h}.${ext}`;
  if (!gravados.has(url)) {
    fs.writeFileSync(path.join(DIST, url), texto);
    gravados.set(url, texto.length);
  }
  return url;
};

// React de produção. Quando o HTML já veio escrito, o React aproveita o que
// está na tela; se a pessoa tem dados salvos de um formulário anterior, monta
// do zero pra preencher os campos direito e volta pro ponto do link (/#guias).
const umd = (p) => fs.readFileSync(path.join(path.dirname(require.resolve(p + '/package.json')), 'umd', p + '.production.min.js'), 'utf8');
const LIGAR = `(function(){var criar=ReactDOM.createRoot;ReactDOM.createRoot=function(el){
var salvo=null;try{salvo=localStorage.getItem('bs-lead')}catch(e){}
if(el.hasAttribute('data-pronto')&&!salvo)return{render:function(x){ReactDOM.hydrateRoot(el,x)}};
if(!el.hasAttribute('data-pronto'))return criar(el);
document.documentElement.classList.add('bs-direto');
var raiz=criar(el);
return{render:function(x){
ReactDOM.flushSync(function(){raiz.render(x)});
var id=location.hash.slice(1);
var ir=function(){var alvo=id&&document.getElementById(id);if(alvo)alvo.scrollIntoView({behavior:'instant'})};
ir();if(id&&document.readyState!=='complete')addEventListener('load',ir,{once:true});
}}}})();`;
const REACT = gravar('react', 'js', [umd('react'), umd('react-dom'), transformSync(LIGAR, {minify: true}).code].join('\n;'));

// Acha o arquivo local de um href/src. Endereço de fora devolve null.
const local = (ref, pagina) => {
  if (/^(https?:)?\/\//.test(ref)) return null;
  const limpo = ref.split(/[?#]/)[0];
  const alvo = limpo.startsWith('/') ? path.join(SITE, limpo) : path.join(SITE, path.dirname(pagina), limpo);
  if (!fs.existsSync(alvo)) throw new Error(`${pagina}: não achei ${ref}`);
  return alvo;
};

const traduzir = (codigo, nome) => transformSync(codigo, {
  loader: 'jsx', jsx: 'transform', target: 'es2019', format: 'iife', minify: true, charset: 'utf8', sourcefile: nome,
}).code;

const escrever = (codigo, pagina) => {
  let elemento = null;
  const nada = () => {};
  const caixa = {
    React, console, URLSearchParams, URL, Date, Intl, JSON, Math,
    setTimeout: nada, clearTimeout: nada, setInterval: nada, clearInterval: nada,
    ReactDOM: {createRoot: () => ({render: (x) => { elemento = x; }})},
    document: {getElementById: () => ({}), querySelector: () => null},
  };
  caixa.window = caixa;
  vm.runInNewContext(codigo, caixa, {filename: pagina});
  if (!elemento) throw new Error(`${pagina}: nada foi desenhado`);
  return renderToString(elemento);
};

const paginas = [];
(function andar(dir) {
  for (const e of fs.readdirSync(path.join(SITE, dir), {withFileTypes: true})) {
    const p = path.posix.join(dir, e.name);
    if (e.isDirectory()) andar(p);
    else if (p.endsWith('.html') && !FORA.some((re) => re.test(p))) paginas.push(p);
  }
})('');

const relatorio = [];
for (const pagina of paginas) {
  let html = fs.readFileSync(path.join(SITE, pagina), 'utf8');
  const url = '/' + pagina.replace(/index\.html$/, '');
  const slug = url.replace(/^\/|\/$/g, '').replace(/\W+/g, '-') || 'home';

  // Estilos: um arquivo só por conjunto, no lugar do primeiro. O que vem depois
  // do <style> da página (bs-visual.css) fica à parte, pra continuar valendo
  // por cima dele.
  const corte = html.lastIndexOf('</style>', html.indexOf('</head>'));
  const juntar = (trecho) => {
    const css = [];
    const novo = trecho.replace(/[ \t]*<link rel="stylesheet" href="([^"]+)"\s*\/?>\n?/g, (tag, href) => {
      const arq = local(href, pagina);
      if (!arq) return tag;
      css.push(fs.readFileSync(arq, 'utf8'));
      return css.length === 1 ? '@@CSS@@' : '';
    });
    if (!css.length) return novo;
    const texto = transformSync(css.join('\n'), {loader: 'css', minify: true, charset: 'utf8'}).code;
    return novo.replace('@@CSS@@', () => `  <link rel="stylesheet" href="${gravar('estilo', 'css', texto)}" />\n`);
  };
  html = corte < 0 ? juntar(html) : juntar(html.slice(0, corte)) + juntar(html.slice(corte));
  const letras = ['bodoni-moda', 'epilogue'].map((f) => `  <link rel="preload" as="font" type="font/woff2" href="/assets/fonts/${f}.woff2" crossorigin />\n`).join('');
  html = html.replace(/[ \t]*<link rel="stylesheet"/, (m) => letras + m);

  // Scripts JSX: um arquivo por página, na ordem em que aparecem.
  const partes = [];
  let dados = '';
  html = html.replace(/[ \t]*<script\b([^>]*\btype="text\/babel"[^>]*)>([\s\S]*?)<\/script>\n?/g, (_, atributos, dentro) => {
    const src = /\bsrc="([^"]+)"/.exec(atributos)?.[1];
    dados += (atributos.match(/\sdata-[\w-]+="[^"]*"/g) || []).join('');
    partes.push(traduzir(src ? fs.readFileSync(local(src, pagina), 'utf8') : dentro, src || pagina));
    return partes.length === 1 ? '@@JSX@@' : '';
  });
  if (partes.length) {
    const codigo = partes.join('\n');
    html = html.replace(/[ \t]*<script[^>]*src="https:\/\/unpkg\.com\/(?:react|react-dom|@babel\/standalone)@[^>]*><\/script>\n?/g, '');
    html = html.replace('@@JSX@@', () => `  <script defer src="${REACT}"></script>\n  <script defer src="${gravar(slug, 'js', codigo)}"${dados}></script>\n`);
    if (PRONTAS.has(url)) {
      if (!html.includes('<div id="root"></div>')) throw new Error(`${pagina}: não achei onde escrever`);
      html = html.replace('<div id="root"></div>', () => `<div id="root" data-pronto>${escrever(codigo, pagina)}</div>`);
    }
  }

  // Scripts comuns do site (menu, movimento), também com nome por versão.
  html = html.replace(/<script\b([^>]*?)\bsrc="(\/[^"/][^"]*\.js)(?:\?[^"]*)?"/g, (tag, antes, src) => {
    if (src.startsWith('/app/')) return tag;
    const texto = fs.readFileSync(local(src, pagina), 'utf8');
    return `<script${antes}src="${gravar(path.basename(src, '.js'), 'js', transformSync(texto, {minify: true, target: 'es2019', charset: 'utf8'}).code)}"`;
  });

  for (const resto of ['text/babel', 'unpkg.com', '@@']) {
    if (html.includes(resto)) throw new Error(`${pagina}: sobrou ${resto}`);
  }
  fs.writeFileSync(path.join(DIST, pagina), html);
  relatorio.push(`${url} ${Math.round(html.length / 1024)}KB${PRONTAS.has(url) ? ' pronta' : ''}`);
}

for (const url of PRONTAS) {
  if (!fs.readFileSync(path.join(DIST, url, 'index.html'), 'utf8').includes('data-pronto')) throw new Error(`${url}: não ficou pronta`);
}
console.log(`${paginas.length} páginas, ${gravados.size} arquivos em /app\n` + relatorio.join('\n'));
