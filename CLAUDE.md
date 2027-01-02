# CLAUDE.md — Bastidores da Sindicatura

Contexto e regras pra qualquer sessão futura do Claude trabalhar neste repositório.

## O projeto

Site institucional + sistema de captura de leads do **Bastidores da Sindicatura**, projeto editorial da Juliana Moreira (CEO Sindicompany / Condo Academy). Stack:

- **Static site** em `site/` (é o que a gente edita). A cada publicação a Netlify roda `node scripts/montar-site.mjs`, que monta a versão rápida em `dist/` e publica ela: JSX já traduzido, React de produção, estilos juntos e, nas páginas de `PRONTAS`, o texto já escrito no HTML. O `/admin/` fica de fora e continua com Babel no navegador. `dist/` não vai pro repositório.
- **Netlify Functions v2** (`export default async (req) => Response`) em `netlify/functions/`
- **Netlify Blobs** como armazenamento (stores: `leads`, `leads-backup`, `cold-leads`, `cold-leads-summary`, `broadcasts`, `broadcast-recipients`, `broadcast-schedules`)
- **Resend** pra envio de e-mails (transacionais + disparo em massa)
- **Edge function** `serve-html` (`netlify/edge-functions/serve-html.ts`) intercepta pretty URLs

## Branch e deploy

- Trabalhe na branch da sessão (ex.: `claude/<slug>`).
- O Netlify deploya da branch **`main`**. Pra mudanças chegarem em produção, faça **fast-forward merge** da branch da sessão pra `main` e dê push em ambas. Sem PR (a usuária é não-técnica).
- Rode `npm ci && node scripts/montar-site.mjs` antes de dar push. Se ele falhar, a publicação falha e o site antigo continua no ar.
- Sempre que mexer em `site/admin/admin.jsx` ou `admin.css`, bumpe a query string `?v=...` em `site/admin/index.html` pra invalidar cache do browser dela.

## Regras invioláveis

### 1. Política de privacidade em TODO formulário de captura

**Toda página com formulário que captura dados pessoais DEVE ter, logo abaixo do botão de envio**, o consentimento (o modelo no ar é o da janela de compra, em `site/bs-loja.jsx`):

> Ao comprar você aceita a [política de privacidade](/politica-de-privacidade/).

Em formulário de inscrição, "Ao se inscrever você aceita a...".

Padrão de markup:

```jsx
<p className="bs-caixa-micro">
  Ao comprar você aceita a <a href="/politica-de-privacidade/">política de privacidade</a>.
</p>
```

Página sem captura de dados não precisa. Página de sorteio usa variação estendida com o regulamento (foi assim no do MBA):

> Ao se inscrever você aceita o [regulamento do sorteio](/regulamento-mba/) e a [política de privacidade](/politica-de-privacidade/).

### 2. Não renomear identificadores internos de origem

Cada material tem um **`origem`** salvo no banco (ex.: `'sorteio-mba'`, `'checklist'`, `'bombeiro'`). **Nunca renomeie** esses identificadores ao mudar uma URL pública. Mantém a continuidade dos cadastros e do histórico de disparos.

Exemplo: a URL `/sorteio-mba/` foi renomeada pra `/mba/` e depois encerrada, mas o `origem: 'sorteio-mba'` continua o mesmo em `submit.mjs`, `admin.jsx` etc., porque os inscritos seguem no banco.

### 3. Leads frios e quentes ficam separados

Stores diferentes (`leads` vs `cold-leads`), com lógica de merge **apenas dos frios**. Nunca aplicar merge nos quentes — instrução explícita da Juliana.

### 4. Horário sempre em Brasília (UTC-3)

Agendamento de disparos, formatação de datas pra UI, qualquer coisa visível. O fuso do navegador do operador é irrelevante. Helpers em `admin.jsx`: `fmtDate`, `brasiliaInputToUtcIso`.

### 5. Rate limit do Resend

Marketing Pro permite ~5 req/s. Disparos em massa usam **envio sequencial** com 250ms entre cada (~4 req/s constantes) pra evitar rajadas que tropeçam o limit. Não alterar sem motivo.

### 6. Página `/admin` é sensível a cache

Bug histórico: cache antigo do browser segurou versão quebrada do admin.jsx e travou tudo. Já tem `no-cache` em `netlify.toml` e query string `?v=...`. Toda mudança no admin precisa do bump da query string.

### 7. Controladora dos dados

**HubStation · CNPJ 32.932.966/0001-53** é a controladora dos dados pessoais coletados. Sempre que mencionar a empresa na política de privacidade, regulamentos, ou termos legais, use esse nome e CNPJ.

### 8. Menu, estilo e movimento em TODA página pública

A `/membros/` é a área restrita pra leads quentes (quem se cadastrou em qualquer formulário do site). **Toda página pública (atual e futura) DEVE incluir**, logo antes de `</head>` e depois do `<style>` da página:

```html
  <link rel="stylesheet" href="/bs-visual.css" />
</head>
```

e logo antes de `</body>`:

```html
  <script src="/bs-members-link.js" defer></script>
  <script src="/bs-motion.js" defer></script>
</body>
```

- `bs-members-link.js` monta o menu do topo (links, Área de Membros, "Comprar", tela cheia no celular), o rodapé "Powered By" e o aviso de saída dos guias. Pula `/admin/` e `/membros/` e troca o rótulo quando o membro está logado.
- `bs-visual.css` tem o desenho do menu, as entradas ao rolar e as cores que dão leitura em fundo claro. Reserva o espaço do menu no topo: página não precisa de cabeçalho próprio.
- `bs-motion.js` anima. Só mexe em aparência (`data-mv` e variáveis de estilo), **nunca** em texto que o React controla. `bs-home.css` é só da página inicial.
- **Ritmo calmo** (pedido da Juliana): entrada leva de 1,6 a 2 segundos com `--calma`; `--suave` é só pra resposta a clique e mouse. Movimento contínuo anda por tempo, nunca por quadro. **Nada se movendo entre a abertura e o Capítulo I** da página inicial.
- Quem pede menos movimento no aparelho recebe tudo parado, e sem JavaScript a página continua legível. Manter assim em qualquer efeito novo.
- Letra mínima: 11px. Areia e lavanda como texto em fundo claro usam `--areia-tinta` e `--lavanda-tinta`.
- Página que depende de data ou de dado salvo no navegador só mostra isso dentro de `useEffect` (o HTML vem pronto da publicação).

**Quem é membro:** apenas leads quentes ativos (store `leads`, com `unsubscribed: false` e `ativo !== false`). Leads frios NÃO viram membros automaticamente — só depois que preencherem qualquer formulário do site.

**Login:** e-mail + senha (senha hasheada em scrypt na store `member-passwords`). Primeiro acesso passa por magic link de "Criar senha".

**Índice de e-mails:** a função background `members-email-index-build-background.mjs` constrói o blob `members-email-index/index` com mapeamento email → {id, nome}. Submit.mjs atualiza incrementalmente.

### 9. Novo material = atualizar Área de Membros E rascunhos de e-mail

**Nenhum guia sai de graça** (decisão da Juliana, 27/dez/2026). Os formulários que entregavam PDF foram encerrados. As 14 páginas continuam no ar, só com a compra da Biblioteca, e guia novo sai direto na Biblioteca, sem página própria. Não escrever "grátis", "gratuito" nem "baixe" em página, e-mail ou imagem de compartilhamento.

**Quem já tinha pedido um guia continua com ele aberto** na Área de Membros. Quem diz isso é a `origem` do cadastro antigo combinada com o `landing` do item em `MATERIAIS`: não apagar nenhum dos dois, nem o PDF em `/vault/`.

**Toda página de guia oferece a compra da Biblioteca inteira:** `<BsBibliotecaLink />` como primeira coisa dentro de `.ck-root` (faixa abaixo do menu), `<BsCompraGuia atual="<slug>" />` ao lado do título (cartão com a capa), `<BsDentro ... />` logo depois da abertura (o que tem dentro) e `<BsBiblioteca atual="<slug>" />` fechando. Os quatro vêm de `site/bs-biblioteca.jsx` (preços na tela em `BIBLIOTECA_PRECO`). O botão leva a `/premium/?plano=basico` ou `?plano=plus`, que já chega com a compra aberta. Quem está com a conta aberta vai pra aba Planos.

**O que aparece em "O que tem dentro" sai do sumário do PDF**, com o mesmo nome e a mesma ordem, e fica escrito na página do próprio guia (`titulo`, `texto`, `pronto`, `quem`, `itens`). Trocou o PDF, conferir a lista. Não listar ali nada que o PDF não tenha.

**Regra invioável:** toda vez que um guia novo for publicado, OBRIGATORIAMENTE atualizar estes QUATRO lugares:

1. **Array `MATERIAIS`** em `site/membros/index.html` — adicionar entry no topo (mais recentes primeiro) com `{volume, eyebrow, titulo, desc, pdf, landing, tags}`. É a fonte da verdade do painel da Área de Membros.

2. **`MATERIAL_BROADCASTS`** em `site/admin/admin.jsx` — adicionar o rascunho de e-mail. Ver "Como escrever um rascunho", na parte de disparo. Todo material publicado precisa ter rascunho pronto.

3. **Convite da Área de Membros** — a lista de guias dele se monta sozinha a partir do rascunho: preencher `tema` e `curto`, pôr `novo: true` no lançamento e tirar o `novo` dos que já não são novidade.

4. **Vitrines do site** — `CATALOGO` em `site/premium/index.html` e capa em `site/vault/thumbs/<slug>.jpg` (400x566). A prateleira da página inicial (`GUIAS` em `site/bs-guias.jsx`) é só dos guias que têm página própria.

**Como cadastrar:** o modelo é a série **IA na Vida Real**: ChatGPT, Volume 01 (`IA01`, `/vault/ia-na-vida-real-chatgpt.pdf`), Claude, Volume 02 (`IA02`, `/vault/ia-na-vida-real-claude.pdf`), e Gemini, Volume 03 (`IA03`, `/vault/ia-na-vida-real-gemini.pdf`). A série tem numeração própria (`IA01`, `IA02`...), separada dos volumes dos Bastidores, e o texto da etiqueta na capa vai em `selo`. O item em `MATERIAIS` fica **sem `landing`** (só abre pra quem tem o Premium), não entra em `sitemap.xml`, `PRONTAS` nem em `GUIAS`, e o rascunho de e-mail já aponta pra `/premium/`. Continua obrigatório: `MATERIAIS`, `CATALOGO`, capa, rascunho e convite.

**Nunca escrever quantos guias existem** (pedido da Juliana): em página, e-mail, painel do membro ou checkout é "os guias", "todos os guias", sem número. Assim nada fica desatualizado a cada lançamento. Conferir com `grep -rnE "[0-9]+ (guias|materiais|PDFs)|Todos os [0-9]+" site netlify` e olhar também a descrição dos produtos na Stripe, que aparece na tela de pagamento.

**Antes de publicar um PDF novo:** comparar com o texto original. No do ChatGPT a montagem tinha engolido os itens dos checklists, as alternativas do teste e as referências. No do Claude, os quadradinhos vinham dobrados, as fichas esticadas e os botões de acesso rápido sem link. No do Gemini, os mesmos três, mais dois títulos sozinhos no pé da página e um separador trocado no sumário. Conferir também a última página (costuma vir em branco), título sozinho no pé da página e texto escondido (`pdftotext` mostra).

Se um material for publicado sem essas 4 atualizações: a Área de Membros vai mostrar biblioteca desatualizada, o painel de broadcast vai estar incompleto e o e-mail que convida pra biblioteca vai mentir sobre o que tem lá dentro. Tudo isso **quebra a promessa da marca** — nunca esquecer.

## Convenções

- **Português coloquial** em mensagens UI e nos commits (a Juliana lê tudo).
- **Sem emojis** em arquivos do código.
- **Cache-bust de assets do admin**: bumpe `?v=20260612X` (incrementa letra) em `site/admin/index.html` ao mudar `admin.jsx` ou `admin.css`.
- **Validar antes de pushar**: `node scripts/montar-site.mjs` traduz e desenha as páginas públicas e para no primeiro erro. O admin fica de fora dele, então valida separado:
  ```
  npx esbuild site/admin/admin.jsx --loader:.jsx=jsx --outfile=/dev/null
  ```
- **Funções Netlify de longa duração**: usar suffix `-background` no nome do arquivo pra ganhar 15min de runtime (ex.: `cold-leads-summary-build-background.mjs`).
- **Pre-bilt indices**: pra evitar timeout em loops sobre Netlify Blobs grandes (~14k cold leads), construir índice resumo num blob único via background function. Ver `cold-leads-summary-build-background.mjs` como referência.

## Disparo em massa (broadcast)

- **Execução server-side (novo — jun/2026):** a UI chama `/api/broadcast-start` uma vez, que salva o job em `broadcasts` blob (`status: 'queued'`) e dispara `/api/broadcast-run-background` (Netlify Background Function, 15min). A background function faz o loop chamando `/api/broadcast` internamente com paginação (mesma lógica). Se aproximar do timeout, salva estado e re-dispara ela mesma pro próximo chunk (auto-encadeamento).
- **Cron sweeper (self-healing):** `broadcast-sweeper-background.mjs` roda a cada 1 min via `schedule: '* * * * *'`. Detecta jobs presos (`status: 'queued'` OU `status: 'sending'` com `lastBatchAt > 3 min atrás`) e re-dispara a background function pra retomar de onde parou. Isso cobre falhas: browser fechou antes do trigger, background crashou/timeoutou, network caiu.
- **`broadcast.mjs`** continua sendo o worker que processa 1 batch de 40 e-mails por chamada. Não mudou — só ganhou um campo `status` no histórico ('sending' ou 'completed') pra facilitar detecção pelo sweeper.
- **UI:** botão "Disparar" agora mostra "Disparo iniciado — pode fechar essa página" e faz polling do histórico a cada 10s pra atualizar progresso. O disparo continua no servidor mesmo se fechar.
- Botão **Continuar** no histórico ainda existe como plano C manual, mas raramente é necessário — o sweeper já resolve automaticamente.
- Frontend antigo (loop no browser) foi removido de `sendReal`. Persiste apenas em `resumeBroadcast` (que ainda funciona pra retomar disparos legados).
- Pra incluir leads frios, **`cold-leads-summary`** precisa estar construído. Existe botão "Reconstruir índice" no painel de leads frios.
- **Rodapé obrigatório nos rascunhos**: todo rascunho passa por `emailBase`, que fecha com `DRAFT_FOOTER_HTML` (por que a pessoa recebe, link de descadastro e política de privacidade). Não criar rodapé próprio. O servidor só cola o rodapé automático (`netlify/lib/broadcast-footer.mjs`) em e-mail que não traz `{{unsubscribe_url}}`, então cada e-mail sai com um link de descadastro só.
- **Saudação:** `{{nome}}` vem de `primeiroNome`. Quem está sem nome na lista recebe "Oi." em vez de "Oi, Maria.".

### Como escrever um rascunho

Cada guia é uma entrada em `MATERIAL_BROADCASTS`, e o desenho é um só (`buildMaterialHtml`): faixa escura com a capa, texto, "O que tem dentro", oferta, um botão, assinatura e rodapé.

- `assunto` e `previa` são o que a pessoa lê antes de abrir. Assunto curto, com uma cena ou uma frase de morador. Não repetir o nome do guia nem usar tom de anúncio.
- `olho` e `titulo` vão na faixa. `texto` é um parágrafo por item: abre com uma situação do próprio guia, depois diz o que ele resolve.
- `dentro` leva 2 a 4 itens, com os nomes do sumário do PDF. Não prometer o que o PDF não tem.
- `pagina` é o endereço da página do guia. Sem ela, o botão leva pra `/premium/`.
- `aviso` aparece só no cartão do painel, pra lembrar de algo antes do envio.
- A oferta da Biblioteca fica em `EMAIL_OFERTA_BIBLIOTECA`, com o preço. Mudou na Stripe, muda ali.
- A frase da Mentoria (`EMAIL_PS_MENTORIA`) some sozinha quando a turma começa. Os dois convites da Mentoria levam direto pra compra (`/#vagas`) e precisam ser refeitos pra cada turma. O preço deles fica em `EMAIL_PRECO_MENTORIA`.
- **Nota fiscal:** a regra já mudou mais de uma vez. Conferir a norma em vigor antes de cada envio. O PDF da Reforma Tributária tem data de corte de agosto de 2026 e está desatualizado nesse ponto.

## Formulários de captura existentes

| Página | Origem | Endpoint |
|--|--|--|
| Home (os cinco produtos, janela de compra) | a do produto comprado | stripe-webhook.mjs |
| `/premium/` | `biblioteca-premium` | stripe-webhook.mjs (produto: premium-biblioteca) |
| `/livro/` | `livro` | stripe-webhook.mjs (produto: livro) |

**A aplicação da Mentoria acabou em jan/2027** (pedido da Juliana: com a compra direta ela não fazia mais sentido). O formulário saiu da home e o `submit.mjs` responde 410. Quem se inscreveu continua no painel, com a origem `mentoria`. Não escrever "aplicação", "lista prioritária" nem "conversa antes de confirmar" em página ou e-mail.

As 14 páginas de guia (`/checklist/`, `/ebook-ia/`, `/sindico-profissional/`, `/sobrevivencia-whatsapp/`, `/50-frases/`, `/nr1/`, `/conflitos/`, `/saude-mental/`, `/gestao-sob-ataque/`, `/terceirizados/`, `/carregadores/`, `/lgpd/`, `/reforma-tributaria/`, `/reputacao-sindico/`) tinham formulário até 27/dez/2026. A origem de cada uma é o próprio nome do endereço e continua no banco, no painel e nos filtros de disparo, mas o `submit.mjs` responde 410 pra cadastro novo.

A Série Arquétipos (bombeiro / político / solitário / burocrata / estrategista / sargento) e o quiz foram **descontinuados em dez/2026**. As landings e o quiz foram removidos; cada URL antiga redireciona 301 pra `/premium/`. As origens continuam no `ORIGEM_ORDER` do admin pro histórico de leads antigos continuar legível, mas o `submit.mjs` não aceita mais essas origens em novos cadastros.

O sorteio do MBA (`/mba/`, origem `sorteio-mba`) foi **encerrado em dez/2026**. A página e os rascunhos de e-mail saíram; `/mba/` e `/sorteio-mba/` redirecionam 301 pra página inicial, que é a da Mentoria. Os inscritos, a origem no painel e a Roleta continuam. O `/regulamento-mba/` fica no ar pra consulta.

O guia da Copa (`/copa-condominio/`, Volume 22) foi **encerrado em dez/2026**. Página, PDF, card na Área de Membros e rascunho saíram; o endereço da página e o do PDF redirecionam 301 pra `/premium/`. A origem `copa-condominio` continua no painel pro histórico, mas o `submit.mjs` não aceita mais.

Lista completa de origens válidas em `netlify/functions/submit.mjs` — `VALID_ORIGENS`.

## Página inicial: tudo à venda, compra na hora (jan/2027)

Logo abaixo da abertura fica a loja (`#loja`), com o livro, os dois planos da Biblioteca e os dois formatos da Mentoria. Tudo está em `site/bs-loja.jsx`, e a lista é a constante `PRODUTOS`: produto novo entra ali.

- **Botão de compra é sempre o `BsComprar`.** Ele abre a janela de pagamento (`BsCompra`) na própria página: nome, e-mail, WhatsApp, Pix ou cartão. Usado na loja, nas vagas da Mentoria (`bs-vagas.jsx`) e no fim da página (`BsFecho`).
- **Link que já abre a compra:** `/?comprar=livro`, `basico`, `plus`, `experience` ou `executive`. Serve pra e-mail, anúncio e Instagram. `/comprar-experience/` e `/comprar-executive/` redirecionam pra ele, e quem desiste na Stripe também volta por ele.
- **Quem está com a conta aberta** vai pra `/membros/?comprar=<produto>`, que abre a compra certa (o upgrade, se já tiver o plano menor).
- **A loja não tem animação nenhuma**, nem de entrada: ela fica entre a abertura e o Capítulo I (regra 8).
- **Limite de vagas:** `netlify/lib/vagas-da-mentoria.mjs` conta quem está marcado como Mentoria no índice de membros (25 na Experience, 5 na Executive). Encheu, o botão passa a "Turma completa. Quero a próxima" e nenhum checkout abre. Reembolso ou ajuste no painel devolve a vaga. Duas pessoas pagando a última vaga ao mesmo tempo podem passar do limite em um. Pra abrir outra turma: mudar a conta pra olhar só quem entrou nela, e as datas em `TERCAS` (`bs-loja.jsx`), `bs-vagas.jsx` e `mentoria-config.mjs`.
- **Onde o preço aparece na tela:** `PRODUTOS` (`bs-loja.jsx`), `bs-vagas.jsx` e os dados do `<head>` da home, `/premium/`, `/livro/`, `bs-biblioteca.jsx`, `bs-guias.jsx`, `COMPRAS` (`site/membros/index.html`) e os rascunhos do painel. O valor cobrado vem sempre da Stripe.

## Biblioteca Premium (produto intermediário)

Produto de entrada, antes da Mentoria (R$ 4.997+). **Página de venda:** `/premium/` · **Entrega:** 1 ano de acesso a todos os guias na Área de Membros + todo guia novo lançado nesse período.

**Dois tiers (desde dez/2026):**
- **Básico** — R$ 97 cartão ou R$ 87,30 Pix (10% off) — biblioteca + atualizações + certificado futuro.
- **Plus** — R$ 197 cartão ou R$ 177,30 Pix (10% off) — tudo do Básico + 12 encontros mensais coletivos on-line, ao vivo, com a Ju Moreira e convidados, toda primeira quinta-feira do mês, às 8h de Brasília, com tema específico (60 min, Microsoft Teams) + grupo WhatsApp VIP + encontros gravados no acervo.

**Não prometer parcelamento** ("12x", "sem juros") em página, e-mail ou material enquanto a Stripe não confirmar que parcela pra conta brasileira. Hoje os textos dizem "pagamento único".

Upgrade de Básico → Plus é permitido (webhook detecta tier maior e nunca faz downgrade).

**Arquivos:**
- `site/premium/index.html` · landing standalone (React inline)
- `site/premium/obrigado/index.html` · success page
- `netlify/functions/create-premium-checkout.mjs` · cria sessão Stripe (produto: `premium-biblioteca`)
- `netlify/functions/stripe-webhook.mjs` · rota `processPremiumCheckout()` (detecta `metadata.produto === 'premium-biblioteca'`) + e-mail de boas-vindas específico

**Fluxo:**
1. Visitante escolhe tier (Básico/Plus), preenche nome/email/whatsapp + Pix ou cartão em `/premium/`
2. Backend cria sessão Stripe com `metadata.tier`, usuário paga no Stripe Checkout
3. Webhook recebe `checkout.session.completed`:
   - Cria/atualiza lead com `premium: true`, `premiumAt`, `premiumMetodo`, `premiumTier` ('basico'|'plus')
   - **Nunca faz downgrade**: lead que já era Plus e compra Básico continua Plus
   - **Preserva `origem` original** se já era lead (não sobrescreve — ex.: um lead de `checklist` que vira Premium continua com `origem: 'checklist'`)
   - Marca `origem: 'biblioteca-premium'` apenas se é lead novo
   - Atualiza `members-email-index` pra liberar na hora (inclui `premiumTier`)
   - Manda e-mail de boas-vindas diferenciado por tier (Plus menciona encontro mensal e grupo VIP)

**Área de Membros:**
- Abas: Início, Encontros, Mentoria, Planos e Conta. Todas aparecem pra todo mundo; quem não tem acesso vê o conteúdo com cadeado e a oferta certa pro momento dela. No celular viram barra fixa embaixo.
- Badge "Premium" ou "Plus" no header quando `member.premium === true`
- **Compra e upgrade acontecem aqui dentro.** `membros-checkout.mjs` cria a sessão da Stripe com o nome e e-mail da conta. O que cada pessoa pode comprar é decidido em `netlify/lib/ofertas.mjs` e chega na tela em `member.ofertas`; a tela nunca decide sozinha. Upgrade (Básico → Plus, Experience → Executive) cobra só a diferença, calculada dos preços da Stripe. Nos últimos 30 dias do Básico o que aparece é renovação ou Plus cheio.
- **Preços na tela:** constante `COMPRAS` em `site/membros/index.html`. O valor cobrado vem da Stripe; mudou lá, muda aqui.
- **Volta do pagamento:** `/membros/?compra=ok` espera o webhook e libera sozinha; `?compra=cancelada` avisa que nada foi cobrado. `?ir=planos|encontros|mentoria` abre direto numa aba (serve pra e-mail) e `?comprar=<produto>` abre a compra.
- **A Mentoria inclui o Plus por 1 ano**, a contar da inscrição (`mentoriaAt`). Conta feita em `premium-access.mjs`.
- **Sessão:** fica no `localStorage` por 7 dias (`bs-membros-token`) e confere o acesso com o servidor ao abrir e ao voltar pra aba. Não existe botão de atualizar.
- **Progresso** (abertos, lidos, minha lista): `membros-progresso.mjs`, store `member-progress`, igual em todos os aparelhos.
- Guia de época leva `sazonal: true` no `MATERIAIS` e não vira destaque.
- Backend (`membros-login`, `membros-validate`, `membros-get-profile`) devolve `premium` + `premiumAt`
- Aba **Meu cadastro** permite editar nome, endereço (CEP, rua, número, complemento, bairro, cidade, UF, país), documento (CPF/CNPJ), WhatsApp, Instagram/LinkedIn/Facebook/site, bio, atuação, condomínio onde atua, data de nascimento. Endpoints: `membros-get-profile` + `membros-update-profile`.
- **Cadastro automático:** CPF, CNPJ, CEP e WhatsApp ganham pontuação sozinhos enquanto a pessoa digita. O campo é um só pra CPF e CNPJ, descobre o tipo e confere os dígitos na hora (o CNPJ novo, com letras, vale). A conta está em `netlify/lib/documento.mjs` e repetida na tela, em `site/membros/index.html`: mudou uma, muda a outra. O CEP completo busca o endereço em `/api/cep` (`cep.mjs`, BrasilAPI e depois ViaCEP, só o CEP sai do servidor); se não responder, a pessoa preenche à mão. No banco fica tudo sem pontuação, e o WhatsApp em `+55...`.
- Botão **"Abrir portal de pagamento"** (só aparece pra quem tem `premium` ou `mentoria`) chama `/api/membros-stripe-portal`, que cria uma sessão do Stripe Customer Portal e redireciona. Lá o membro troca cartão, vê faturas e baixa recibos.
- O portal já está configurado na Stripe (dez/2026): o membro muda nome, endereço, telefone, documento e cartão. O e-mail não muda por lá, porque é o login. O endpoint usa a configuração padrão do painel da Stripe ou, se não houver, a primeira ativa.
- O `stripeCustomerId` é guardado no lead a partir do `checkout.session.completed` e usado pelo portal. Pra compras antigas sem esse campo, o endpoint faz fallback buscando o customer por e-mail na API da Stripe e salva pra próximas chamadas.

**Env vars obrigatórias no Netlify (criar 4 price IDs no Stripe Dashboard primeiro):**
- `STRIPE_PRICE_PREMIUM_BASICO_CARD` · price ID Básico cartão (R$ 97)
- `STRIPE_PRICE_PREMIUM_BASICO_PIX` · price ID Básico Pix (R$ 87,30 à vista)
- `STRIPE_PRICE_PREMIUM_PLUS_CARD` · price ID Plus cartão (R$ 197)
- `STRIPE_PRICE_PREMIUM_PLUS_PIX` · price ID Plus Pix (R$ 177,30 à vista)

Reaproveita a `STRIPE_SECRET_KEY` já configurada.

**Prazo de acesso (regra única, dez/2026):** cada compra dá **1 ano**. Não existe acesso vitalício na Biblioteca. Toda a conta fica em `netlify/lib/premium-access.mjs`; nenhum outro arquivo calcula data.
- Quem compra antes de 4/3/2027 entra na hora, mas o ano só conta a partir desse dia.
- Quem renova antes de vencer soma 1 ano ao fim do atual. No Plus, o prazo sempre comporta 12 encontros.
- No lead e no índice ficam `premiumExpiresAt` (biblioteca) e `plusExpiresAt` (encontros). O índice guarda as datas cruas e `findLeadByEmail` devolve o que está valendo hoje (`premium`, `premiumTier`, `premiumExpired`). Endpoint novo deve ler dali, nunca do campo cru.
- Vencido: a conta continua, só com os guias que a pessoa tinha pedido quando havia formulário.
- Pagamento único, sem cobrança automática. `premium-aviso-renovacao-background.mjs` (agendada, 9h de Brasília) avisa por e-mail 30 dias antes, uma vez por vencimento (store `premium-avisos`).
- Campos de acesso, pagamento e status só são escritos pelo sistema. O `submit.mjs` ignora esses nomes se vierem num formulário (`CAMPOS_DO_SISTEMA`): campo novo desse tipo entra na lista.

**Aviso de "em breve" e Pix:** as páginas de compra perguntam em `/api/formas-pagamento` o que a conta da Stripe já pode receber (`formasAtivas`, em `netlify/lib/stripe-checkout.mjs`, resposta guardada por 5 minutos). Enquanto o cartão não está liberado, `/premium/` e a Área de Membros mostram "As vendas abrem em breve" no lugar do pagamento, e nenhum checkout abre. O Pix só aparece quando estiver ativo. A mesma resposta traz as turmas da Mentoria que já encheram, e fica guardada por 1 minuto na Netlify. Quando a Stripe aprovar, os dois mudam sozinhos. Se ela não responder, as vendas seguem abertas.

### Aba Assinaturas do painel

`/admin` → Assinaturas (`AssinaturasPanel` em `admin.jsx`, `netlify/functions/assinaturas.mjs`). Uma linha por pessoa que comprou, tem plano liberado ou é da Mentoria: plano, situação, até quando vale, de onde vem o direito e pagamentos. Filtros, busca e planilha.

- **Liberar, mudar prazo e tirar acesso** gravam no cadastro e no índice de membros ao mesmo tempo, com as contas de `premium-access.mjs`. Sem data escolhida, soma 1 ano como uma compra. Cada mudança fica em `acessoHistorico`, no cadastro.
- **Tirar acesso não devolve dinheiro.** Pra devolver, basta fazer o reembolso na Stripe, que o acesso sai junto (ver "Reembolso", na parte da Stripe). Quem é da Mentoria continua com o Plus dela: pra tirar, desmarcar na tela Mentoria.
- **Enviar link de acesso** manda o e-mail com "Criar minha senha" ou "Entrar" (`netlify/lib/link-de-acesso.mjs`, o mesmo da compra).

### Encontros mensais on-line (plano Plus)

Coletivos, on-line pelo Microsoft Teams, toda primeira quinta-feira do mês, às 8h de Brasília (60 min), com a Ju Moreira e convidados. O primeiro é em 4 de março de 2027, depois do Carnaval. Cada compra do Plus dá direito a 12 encontros ao vivo, e o prazo do acesso é calculado pra caber os 12. Gravação e material de apoio entram na Área de Membros em até 72 horas.

- **Painel:** `/admin` → Encontros (`EncontrosPanel` em `admin.jsx`). Link do Teams único + lista de encontros (data, tema, convidados, gravação, materiais). O botão "Adicionar encontro" já sugere a próxima primeira quinta-feira.
- **Membro:** aba "Encontros" em `/membros/` (`EncontrosView`). Quem não é Plus vê as datas e os temas com cadeado; link e gravação nem saem do servidor.
- **Backend:** `encontros-config.mjs` (admin), `membros-encontros.mjs` (membro Plus), `netlify/lib/encontros-config.mjs`. Store: `encontros-config`, chave `config`.
- **Lembrete da véspera:** `encontro-lembrete-background.mjs` (agendada, 10h, 14h e 18h de Brasília) procura encontro com a data de amanhã e manda um e-mail pra quem tem o Plus valendo no dia, inclusive pela Mentoria. Um por pessoa e por encontro (store `encontros-lembretes`, chave `data:email`); as rodadas da tarde só pegam quem comprou depois ou ficou sem por falha. O painel mostra quantos receberam. O horário das 10h é de propósito: às 9h sai o aviso de renovação, e os dois juntos passariam do limite do Resend.
- **O repositório é público:** nunca colocar link do Teams ou de gravação no código. Os links das reuniões já criadas ficam nas variáveis `TEAMS_LINK_ENCONTROS` e `TEAMS_LINK_MENTORIA` da Netlify e valem enquanto o campo do painel estiver em branco. Link salvo no painel tem preferência.
- **Endpoint novo que confere login:** usar `authSecret()` e `verifyAdminRequest(req, authSecret())` de `auth-token.mjs`. Token de membro se confere com `verify` + `type === 'membros-session'`. Função interna chamada por outra função recebe `signAdmin(...)` no `Authorization` e confere com `verifyAdminRequest`.

### Vault (PDFs na pasta /vault/) + redirect dos links antigos (dez/2026)

A partir de dez/2026, os PDFs que a Biblioteca Premium vende vivem em `site/vault/<slug>.pdf`. Os links antigos `/{slug}/material.pdf` dos 14 foram redirecionados pra `/premium/` (302) em `netlify.toml`. Isso fecha a torneira do link público: quem não é lead/membro cai na venda.

**Quem abre os PDFs:** só a Área de Membros (`MATERIAIS` em `site/membros/index.html` aponta pra `/vault/<slug>.pdf`). Nenhuma página pública, formulário ou e-mail leva ao arquivo. O `/vault/*` sai com `X-Robots-Tag: noindex`.

**Checklist em página inteira:** `site/checklist/material.html` é só o arquivo de origem do PDF. A publicação deixa ele de fora e o endereço redireciona 301 pra `/premium/`.

**Exceções (NÃO redirecionadas, ficam em `/{slug}/material.pdf` normal):**
- `/mba/material.pdf` — apresentação do MBA (link de e-mails já enviados; a página `/mba/` foi encerrada)

**Modelo de segurança:** security by obscurity. Quem souber o path `/vault/<slug>.pdf` pode baixar. Suficiente pra evitar compartilhamento casual e tirar os links do Google/OG previews. Se um dia precisar hardening forte, trocar por function que serve PDF com auth JWT.

**Ao adicionar guia novo:** colocar o PDF em `site/vault/<slug>.pdf` (NÃO em `site/<slug>/material.pdf`) e seguir os quatro lugares da regra 9.

## Livro avulso (jan/2027)

**O Condomínio Mais Feliz da Terra**, livro digital da Juliana, a **R$ 39,90** no cartão e no Pix. É vendido à parte: nenhum plano inclui o livro, e comprar o livro não abre guia nenhum. Quem compra fica com ele **sem prazo**.

- **Onde vende:** página `/livro/` (formulário na própria página, `POST /api/livro`) e dentro da Área de Membros, no Início e em Planos (`OfertaLivro`, compra por `membros-checkout.mjs`). A `/premium/` tem uma seção que leva pra `/livro/`. Quem está com a conta aberta vai de `/livro/` pra `/membros/?comprar=livro`.
- **No cadastro e no índice de membros:** `livros: ['condominio-mais-feliz']`. Pagamento com `produto: 'livro'`. Conta de prazo e de Mentoria ignora esse pagamento (`daMentoria`, em `premium-access.mjs`).
- **Entrega:** só na Área de Membros, por `/api/livro?t=...` (`livro.mjs`). O endereço sai do servidor, vale 12 horas e confere a compra de novo ao abrir. Reembolso na Stripe fecha o livro e só ele.
- **O PDF do livro nunca entra no repositório nem em `site/vault/`**, porque o repositório é público. Ele fica cifrado em `netlify/livros/<codigo>.bin`, e a chave é a variável `LIVRO_CHAVE` da Netlify. Pra trocar o arquivo: `node scripts/guardar-livro.mjs <pdf> <codigo> <arquivo-da-chave>`, com a mesma chave.
- **Preço:** variável `STRIPE_PRICE_LIVRO`. Na tela, o valor está em `COMPRAS.livro` (`site/membros/index.html`), `PRECO` e nos dados do `<head>` (`site/livro/index.html`), na seção da `/premium/` e no rascunho de e-mail (`MATERIAL_BROADCASTS`).
- **Não entra em `MATERIAIS`:** não é guia e não conta como guia. Na Área de Membros é a constante `LIVRO`, código `L01`.
- **Marcas de parque** podem aparecer no texto corrido, nunca em título, capa nova, palavra-chave ou anúncio. O rodapé da página avisa que a obra é independente.
- Livro novo: entrada em `LIVROS` (`netlify/lib/livros.mjs`), arquivo cifrado, preço na Stripe e oferta em `ofertas.mjs`.

## Stripe (pagamento da Mentoria)

**A conta da Stripe é a da Condo Academy LTDA** (desde jan/2027), que também recebe as vendas do condo.academy. Nunca alterar nem apagar o que é de lá: o que é do Bastidores tem `metadata.bastidores` no produto e `lookup_key` começando com `bastidores_` no preço. A página de pagamento leva nome, cores e logo do Bastidores (`MARCA`, em `netlify/lib/stripe-checkout.mjs`, com `site/assets/logo-pagamento.png`), e a fatura do cartão leva `BASTIDORES` depois do prefixo da conta.

Trocar de conta de novo: recriar produtos, preços, aviso e portal, atualizar os nove `STRIPE_PRICE_*` e a `STRIPE_SECRET_KEY` na Netlify e publicar. As variáveis só valem na publicação seguinte.

Pagamento integrado via Stripe Checkout. A compra é na janela da página inicial (`stripe-checkout-session.mjs`) ou na Área de Membros. Formatos:
- Experience · 12 aulas grupo · R$ 4.997 cartão ou R$ 4.497,30 Pix (10% off)
- Executive · 12 grupo + 2 particulares · R$ 8.997 cartão ou R$ 8.097,30 Pix (10% off)

Após pagamento confirmado, `stripe-webhook.mjs`:
1. Cria/atualiza lead com `origem: 'mentoria-paga'`, `mentoria: true`, `mentoriaModalidade`
2. Atualiza cache `members-email-index` (libera Sala da Mentoria na hora)
3. Manda e-mail de boas-vindas com link de criar senha (`/membros/?action=set-password&t=...`)
4. Idempotência via chave `stripe:{sessionId}` no blob de leads (Stripe pode reenviar webhook)

**Variáveis de ambiente obrigatórias no Netlify:**
- `STRIPE_SECRET_KEY` (sk_live_... ou sk_test_...)
- `STRIPE_PRICE_EXP_CARD` · price ID Experience cartão
- `STRIPE_PRICE_EXP_PIX` · price ID Experience Pix
- `STRIPE_PRICE_EXEC_CARD` · price ID Executive cartão
- `STRIPE_PRICE_EXEC_PIX` · price ID Executive Pix

Webhook configurado em Stripe Dashboard → Developers → Webhooks → endpoint:
`https://bastidoresdasindicatura.com.br/api/stripe-webhook`
Eventos: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `payment_intent.payment_failed`, `charge.refunded`. Se a gravação da compra falhar, o webhook responde 500 e a Stripe tenta de novo; cada sessão só conta uma vez.

O webhook não usa segredo de assinatura: do aviso ele só aproveita o número da sessão e busca o resto direto na Stripe (`checkout.sessions.retrieve`). Sessão sem `metadata.produto` da Biblioteca ou do livro nem `metadata.origem` da Mentoria é venda de outra coisa e não libera acesso, então todo checkout novo precisa mandar esses campos.

### Reembolso

Reembolso feito na Stripe tira o acesso sozinho (`charge.refunded` → `netlify/lib/reembolso.mjs`).

- Só a devolução do valor inteiro mexe no acesso. Parcial fica anotada no pagamento e a pessoa continua com o que comprou.
- Cai só o que aquela compra deu. A conta é refeita do começo sem ela (`refazerAcesso`, em `premium-access.mjs`): upgrade devolvido volta pro Básico ou pra Experience, renovação devolvida perde só o ano a mais, Mentoria devolvida leva junto o Plus que vinha com ela.
- O que foi liberado no painel continua, menos o ajuste feito enquanto a compra devolvida valia. Mentoria marcada à mão também continua.
- No pagamento ficam `refundedAmount`, `refunded` (valor inteiro) e `refundedAt`. O total do painel já desconta.
- Quem grava acesso (painel e reembolso) usa `gravarAcesso`, de `netlify/lib/acesso-do-membro.mjs`, que muda o cadastro e o índice juntos.
- O grupo VIP do WhatsApp é fora do sistema: tirar a pessoa de lá é à mão.

## WhatsApp Cloud API (Fase 1 / MVP — em construção)

Módulo de disparo via WhatsApp Cloud API oficial da Meta. Vive no `/admin → WhatsApp`. **Isolado do resto** — não compartilha tabelas de leads/broadcasts de e-mail.

**Arquivos:**
- `netlify/lib/wa-meta.mjs` — cliente da Graph API (sendTemplate, listTemplates, ping, verifyWebhookSignature)
- `netlify/lib/wa-phone.mjs` — normalização E.164 (Meta exige sem `+`)
- `netlify/lib/wa-store.mjs` — abstração sobre Netlify Blobs (stores `wa-*`)
- `netlify/functions/wa-config.mjs` — GET/POST config editável (keywords, caps, janela, warmup)
- `netlify/functions/wa-status.mjs` — healthcheck completo (env vars + ping Meta + cap diário)
- Tela: `WhatsAppPanel` no admin.jsx com sub-nav (Dashboard, Campanhas, Contatos, Templates, Conversas, Opt-outs, Auditoria, Configuração)

**Env vars obrigatórias no Netlify (Fase 0 da implantação):**
- `WHATSAPP_ACCESS_TOKEN` — Bearer token permanente (System User)
- `WHATSAPP_PHONE_NUMBER_ID` — ID do número
- `WHATSAPP_WABA_ID` — WhatsApp Business Account ID
- `WHATSAPP_APP_SECRET` — pra validar X-Hub-Signature-256 dos webhooks
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN` — string definida por você que vai no Meta Dashboard

**Stores Netlify Blobs criadas:**
- `wa-config`, `wa-contacts`, `wa-optins`, `wa-optouts`, `wa-templates`, `wa-campaigns`, `wa-messages`, `wa-message-events`, `wa-daily-limits`, `wa-number-health`, `wa-conversations`, `wa-audit-logs`

**Regras invioláveis (compliance):**
- Sem opt-in válido → não envia (impedido no backend)
- Opt-out é absoluto e definitivo (suppression_list)
- Limite global 500/dia, cap reduzido em warmup
- Sem duplicação no mesmo dia (`wa-daily-limits/{date}.locked` lock set)
- Template aprovado obrigatório pra business-initiated
- Janela 24h pra free-form (só dentro)
- Auditoria de toda ação (`wa-audit-logs` append-only)

**Webhook URL:** `https://bastidoresdasindicatura.com.br/api/wa-webhook` (a ser criado no próximo commit).

### Canal alternativo · Poli Digital (BSP)

Além do canal Meta direto, o admin tem uma sub-aba **"Poli Digital"** que fala com a API da Poli (BSP intermediário). Fica em `/admin → WhatsApp → Poli Digital`. Independente das env vars da Meta direct — usa suas próprias.

**Arquivos:**
- `netlify/lib/wa-poli.mjs` — cliente HTTP (sendText, listChats, listMessages, tags, ping, configStatus)
- `netlify/functions/wa-poli-status.mjs` — healthcheck
- `netlify/functions/wa-poli-send-test.mjs` — envio de teste pra 1 contactId
- Tela `WAPoliScreen` no admin.jsx

**Env vars obrigatórias no Netlify:**
- `POLI_API_TOKEN` — Bearer token da API Poli
- `POLI_CUSTOMER_ID` — ID da conta HubStation na Poli
- `POLI_CHANNEL_ID` — ID do canal WhatsApp (ex.: 92994)
- `POLI_USER_ID` — ID do atendente que assina os envios

**Base URL:** `https://app.poli.digital/api/v1`

**Endpoints implementados (com doc atual):**
- GET `/customers/{customer}/chats` — lista chats
- GET `/customers/{customer}/chats/contacts/{contact}/messages` — histórico
- POST `/customers/{customer}/whatsapp/send_text/channels/{channel}/contacts/{contact}/users/{user}` — envio de texto/mídia (SÓ dentro janela 24h)
- Tags: create/list/add/delete

**Ainda faltam documentar pra broadcast em massa funcionar:**
1. Endpoint pra criar contato via API (por telefone E.164)
2. Endpoint pra enviar mensagem de template aprovado
3. Endpoint pra listar templates aprovados
4. Formato do webhook (URL + payload de delivery/read/reply/opt-out)
