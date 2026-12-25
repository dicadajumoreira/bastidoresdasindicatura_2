# Dicadajumoreira — Site Ju Moreira

Site institucional de luxo da **Juliana Moreira** (Ju Moreira) — CEO da Sindicompany e da
Condo Academy, um dos principais nomes do mercado condominial brasileiro.

> **Sindicatura & Lifestyle** · @DicaDaJuMoreira

## Stack

Site estático, sem build step, mais um painel de WhatsApp com funções no Netlify.

```
dicadajumoreira/
  netlify.toml        # publish = "public", functions = "netlify/functions"
  package.json        # dependência das funções (@netlify/blobs)
  public/             # SÓ esta pasta vai ao ar
    index.html        # página única (one-page)
    styles.css        # sistema visual de luxo
    assets/           # fotografias
    admin/            # painel de WhatsApp (login por senha)
  netlify/
    lib/              # código compartilhado das funções
    functions/        # funções do servidor (/api/...)
```

Nunca mova `netlify/` nem `package.json` pra dentro de `public/`: tudo que está na pasta
publicada vira arquivo público.

## Deploy

Projeto Netlify `dicadajumoreira`, domínio `dicadajumoreira.com.br`. O Netlify publica a
branch `claude/dicadajumoreira-website-edjrh5` do repositório `bastidoresdasindicatura_2`,
usando esta pasta como base.

## Rodar localmente

Só o site: abra `public/index.html` no navegador, ou sirva a pasta:

```
npx serve dicadajumoreira/public
```

## Painel de WhatsApp (`/admin/`)

Envio pelo WhatsApp oficial (Cloud API da Meta), com o número e a marca @dicadajumoreira.
Separado do Bastidores da Sindicatura: armazenamento, senha e chaves são só deste site.

O que funciona hoje:

- **Conexão**: mostra se as chaves estão no Netlify, se a Meta responde e o endereço do webhook
- **Templates**: puxa os modelos da Meta e envia um modelo aprovado de teste pra um número
- **Limites**: palavras que descadastram, máximo por dia e por hora, horário de envio

Ainda não existe: importação de contatos e disparo em massa (campanhas).

Variáveis de ambiente no Netlify (projeto `dicadajumoreira`):

| Variável | Pra que serve |
|--|--|
| `ADMIN_PASSWORD` | senha do painel |
| `AUTH_SECRET` | texto longo e aleatório (16+ caracteres) que assina o login |
| `WHATSAPP_ACCESS_TOKEN` | token permanente do System User |
| `WHATSAPP_PHONE_NUMBER_ID` | ID do número |
| `WHATSAPP_WABA_ID` | ID da conta WhatsApp Business |
| `WHATSAPP_APP_SECRET` | confere a assinatura dos avisos da Meta |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | texto que você define e repete na Meta |

Webhook pra cadastrar na Meta: `https://dicadajumoreira.com.br/api/wa-webhook`, com os
campos `messages`, `message_template_status_update`, `account_update` e
`account_review_update`.

Regras que o servidor aplica em todo envio, inclusive no teste:

- número que pediu pra sair nunca mais recebe
- sem autorização registrada do dono do número, não envia
- só template aprovado pela Meta
- limite diário e no máximo uma mensagem por número por dia
- toda ação fica registrada (`wa-audit-logs`)

## Seções

Hero · Sobre · Números (engajamento) · Na mídia · Palestras · Depoimentos · Público ·
Parcerias · Em cena (galeria) · Contato.

## Paleta

Ônix / espresso, dourado champagne e tons cream — design editorial de luxo.
Tipografia: Cormorant Garamond (display), Pinyon Script (assinatura), Jost (texto).

## Contato

contato@dicadajumoreira.com.br
