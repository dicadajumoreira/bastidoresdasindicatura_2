// Painel · Ju Moreira (WhatsApp)
//
// JS puro, sem build. Toda informacao que vem de fora (texto de template,
// erro da Meta) entra na tela como texto, nunca como HTML.

(function () {
  'use strict';

  var TOKEN_KEY = 'djm-admin-token';
  var WEBHOOK_URL = 'https://dicadajumoreira.com.br/api/wa-webhook';
  var app = document.getElementById('app');

  var state = {
    tab: 'conexao',
    status: null,
    statusError: '',
    loadingStatus: false,
  };

  // ---------- utilitarios ----------

  function h(tag, props) {
    var el = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected') el[k] = !!v;
      else el.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }

  function append(el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(el, c); }); return; }
    el.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
  }

  function token() { return sessionStorage.getItem(TOKEN_KEY) || ''; }

  function api(path, opts) {
    opts = opts || {};
    var headers = {'Content-Type': 'application/json'};
    if (token()) headers.Authorization = 'Bearer ' + token();
    return fetch(path, {method: opts.method || 'GET', headers: headers, body: opts.body ? JSON.stringify(opts.body) : undefined})
      .then(function (res) {
        return res.json().catch(function () { return {error: 'Resposta inválida do servidor'}; }).then(function (body) {
          if (res.status === 401 && path !== '/api/auth') {
            sessionStorage.removeItem(TOKEN_KEY);
            render();
            throw new Error('Sua sessão expirou. Entre de novo.');
          }
          if (!res.ok) throw new Error(body.error || 'Erro ' + res.status);
          return body;
        });
      });
  }

  function msg(kind, text) { return h('p', {class: 'pa-msg ' + (kind ? 'is-' + kind : '')}, text); }

  function field(label, input, hint) {
    return h('label', {class: 'pa-field'}, h('span', {}, label), input, hint ? h('small', {}, hint) : null);
  }

  // ---------- login ----------

  function renderLogin() {
    var input = h('input', {type: 'password', autocomplete: 'current-password', placeholder: 'Senha do painel'});
    var out = h('div', {});
    var btn = h('button', {class: 'pa-btn', type: 'submit'}, 'Entrar');
    var form = h('form', {onsubmit: function (e) {
      e.preventDefault();
      btn.disabled = true; btn.textContent = 'Entrando…'; out.textContent = '';
      api('/api/auth', {method: 'POST', body: {password: input.value}})
        .then(function (res) { sessionStorage.setItem(TOKEN_KEY, res.token); render(); loadStatus(); })
        .catch(function (err) { btn.disabled = false; btn.textContent = 'Entrar'; out.appendChild(msg('bad', err.message)); });
    }}, field('Senha', input), btn, out);
    return h('div', {class: 'pa-login'},
      h('span', {class: 'pa-eyebrow'}, 'Painel'),
      h('h1', {}, 'Ju ', h('em', {}, 'Moreira')),
      h('p', {class: 'pa-muted'}, 'Envio de mensagens pelo WhatsApp oficial.'),
      form);
  }

  // ---------- status ----------

  function loadStatus() {
    state.loadingStatus = true; state.statusError = '';
    render();
    return api('/api/wa-status')
      .then(function (res) { state.status = res; })
      .catch(function (err) { state.statusError = err.message; })
      .then(function () { state.loadingStatus = false; render(); });
  }

  function envAll(env) {
    return !!(env.accessToken && env.phoneNumberId && env.wabaId && env.appSecret && env.webhookVerifyToken);
  }

  function statusStrip() {
    var s = state.status;
    if (!s) return state.statusError ? msg('bad', state.statusError) : h('p', {class: 'pa-muted', style: 'margin-top:18px'}, 'Carregando…');
    var env = s.env || {}, ping = s.metaPing || {}, daily = s.daily || {};
    var cell = function (label, value, cls) {
      return h('div', {}, h('div', {class: 'pa-label'}, label), h('div', {class: 'v ' + (cls || '')}, value));
    };
    return h('div', {class: 'pa-status'},
      cell('Chaves', envAll(env) ? 'Completas' : 'Faltando', envAll(env) ? 'is-ok' : 'is-bad'),
      cell('Meta', ping.ok ? 'Conectada' : 'Sem conexão', ping.ok ? 'is-ok' : 'is-bad'),
      cell('Qualidade', (ping.data && ping.data.quality_rating) || 'Sem dado'),
      cell('Enviado hoje', (daily.sent || 0) + ' de ' + (daily.cap || 0)),
      cell('Disponível hoje', String(daily.remaining || 0), daily.remaining > 0 ? 'is-ok' : 'is-bad'));
  }

  // ---------- aba Conexao ----------

  function tabConexao() {
    var s = state.status || {};
    var env = s.env || {}, ping = s.metaPing || {};
    var vars = [
      ['WHATSAPP_ACCESS_TOKEN', env.accessToken],
      ['WHATSAPP_PHONE_NUMBER_ID', env.phoneNumberId],
      ['WHATSAPP_WABA_ID', env.wabaId],
      ['WHATSAPP_APP_SECRET', env.appSecret],
      ['WHATSAPP_WEBHOOK_VERIFY_TOKEN', env.webhookVerifyToken],
    ];
    var d = ping.data || {};

    var chaves = h('section', {class: 'pa-card'},
      h('span', {class: 'pa-eyebrow'}, '1 · Chaves'),
      h('h2', {}, 'Variáveis no Netlify'),
      h('p', {class: 'pa-muted'}, 'As chaves da Meta ficam guardadas só no Netlify, no projeto dicadajumoreira. Nunca aparecem aqui nem no código.'),
      h('div', {class: 'pa-rows'}, vars.map(function (v) {
        return h('div', {class: 'pa-row'}, h('code', {}, v[0]), h('span', {class: v[1] ? 'is-ok' : 'is-bad'}, v[1] ? 'OK' : 'Faltando'));
      })));

    var numero = h('section', {class: 'pa-card'},
      h('span', {class: 'pa-eyebrow'}, '2 · Número'),
      h('h2', {}, 'Conexão com a Meta'),
      ping.ok
        ? [h('p', {class: 'is-ok'}, 'Número conectado.'),
           h('div', {class: 'pa-rows'},
             h('div', {class: 'pa-row'}, h('span', {}, 'Número'), h('span', {}, d.display_phone_number || 'Sem dado')),
             h('div', {class: 'pa-row'}, h('span', {}, 'Nome exibido'), h('span', {}, d.verified_name || 'Sem dado')),
             h('div', {class: 'pa-row'}, h('span', {}, 'Situação do nome'), h('span', {}, d.name_status || 'Sem dado')),
             h('div', {class: 'pa-row'}, h('span', {}, 'Qualidade'), h('span', {}, d.quality_rating || 'Sem dado')),
             h('div', {class: 'pa-row'}, h('span', {}, 'Faixa de limite'), h('span', {}, d.messaging_limit_tier || 'Sem dado')))]
        : [h('p', {class: 'is-bad'}, 'Ainda sem conexão.'),
           h('p', {class: 'pa-muted'}, ping.error === 'envvars-missing'
             ? 'Faltam chaves no Netlify (cartão ao lado).'
             : 'A Meta respondeu: ' + (ping.error || 'sem detalhe') + '. Costuma ser token vencido ou ID do número errado.')]);

    var copyBtn = h('button', {class: 'pa-btn is-ghost is-small', type: 'button', onclick: function () {
      if (navigator.clipboard) navigator.clipboard.writeText(WEBHOOK_URL).then(function () { copyBtn.textContent = 'Copiado'; });
    }}, 'Copiar endereço');

    var webhook = h('section', {class: 'pa-card'},
      h('span', {class: 'pa-eyebrow'}, '3 · Webhook'),
      h('h2', {}, 'Endereço pra colar na Meta'),
      h('p', {class: 'pa-muted'}, 'É por esse endereço que a Meta avisa quando a mensagem foi entregue, quando alguém responde e quando alguém pede pra sair.'),
      h('div', {class: 'pa-box'}, h('code', {}, WEBHOOK_URL)),
      h('div', {style: 'margin-top:12px'}, copyBtn),
      h('ol', {class: 'pa-steps'},
        h('li', {}, 'No painel de desenvolvedores da Meta, abra o app e vá em ', h('strong', {}, 'WhatsApp → Configuração → Webhook'), '.'),
        h('li', {}, 'Em ', h('strong', {}, 'URL de retorno'), ', cole o endereço acima.'),
        h('li', {}, 'Em ', h('strong', {}, 'Token de verificação'), ', digite o mesmo texto que você salvou em ', h('code', {}, 'WHATSAPP_WEBHOOK_VERIFY_TOKEN'), '.'),
        h('li', {}, 'Assine os campos ', h('strong', {}, 'messages'), ', ', h('strong', {}, 'message_template_status_update'), ', ', h('strong', {}, 'account_update'), ' e ', h('strong', {}, 'account_review_update'), '.')));

    return h('div', {class: 'pa-grid is-two'}, chaves, numero, webhook);
  }

  // ---------- aba Templates ----------

  var TPL_STATUS = {
    APPROVED: ['Aprovado', 'is-ok'],
    PENDING: ['Em análise', 'is-warn'],
    REJECTED: ['Rejeitado', 'is-bad'],
    PAUSED: ['Pausado', 'is-bad'],
    DISABLED: ['Desativado', 'is-bad'],
  };

  function tplBody(t) {
    var b = (t.components || []).filter(function (c) { return c.type === 'BODY'; })[0];
    return (b && b.text) || '';
  }

  function tplKey(t) { return t.name + '__' + t.language; }

  function countParams(text) {
    var found = String(text || '').match(/\{\{\s*(\d+)\s*\}\}/g) || [];
    return found.reduce(function (max, m) { return Math.max(max, parseInt(m.replace(/\D/g, ''), 10) || 0); }, 0);
  }

  function tabTemplates() {
    var listBox = h('div', {});
    var testBox = h('div', {});
    var syncOut = h('div', {});
    var templates = null;

    function drawList() {
      listBox.textContent = '';
      if (!templates) { listBox.appendChild(h('p', {class: 'pa-muted', style: 'margin-top:12px'}, 'Carregando…')); return; }
      if (!templates.length) { listBox.appendChild(h('p', {class: 'pa-muted', style: 'margin-top:12px'}, 'Nenhum template por aqui ainda. Toque em sincronizar.')); return; }
      templates.forEach(function (t) {
        var st = TPL_STATUS[t.status] || [t.status || 'Desconhecido', ''];
        var meta = 'Idioma: ' + (t.language || 'sem dado') + ' · Categoria: ' + (t.category || 'sem dado');
        if (t.statusReason && t.statusReason !== 'NONE') meta += ' · Motivo: ' + t.statusReason;
        listBox.appendChild(h('div', {class: 'pa-tpl'},
          h('div', {class: 'pa-tpl-head'}, h('strong', {}, t.name), h('span', {class: 'pa-tpl-status ' + st[1]}, st[0])),
          h('p', {class: 'pa-muted pa-small'}, meta),
          tplBody(t) ? h('div', {class: 'pa-box'}, tplBody(t)) : null));
      });
    }

    function drawTest() {
      testBox.textContent = '';
      var approved = (templates || []).filter(function (t) { return t.status === 'APPROVED'; });
      if (!approved.length) {
        testBox.appendChild(h('p', {class: 'pa-muted', style: 'margin-top:12px'}, 'Ainda não há template aprovado. Sincronize ou aguarde a aprovação da Meta.'));
        return;
      }
      var select = h('select', {}, h('option', {value: ''}, 'Escolha…'), approved.map(function (t) {
        return h('option', {value: tplKey(t)}, t.name + ' (' + t.language + ')');
      }));
      var preview = h('div', {});
      var paramsBox = h('div', {});
      var paramInputs = [];
      var to = h('input', {type: 'tel', inputmode: 'tel', placeholder: '11 99999-1234'});
      var optin = h('input', {type: 'checkbox'});
      var out = h('div', {});
      var btn = h('button', {class: 'pa-btn', type: 'button'}, 'Enviar teste');

      select.addEventListener('change', function () {
        var t = approved.filter(function (x) { return tplKey(x) === select.value; })[0];
        preview.textContent = ''; paramsBox.textContent = ''; paramInputs = [];
        if (!t) return;
        var body = tplBody(t);
        if (body) preview.appendChild(h('div', {class: 'pa-box'}, body));
        for (var i = 1; i <= countParams(body); i++) {
          var inp = h('input', {type: 'text'});
          paramInputs.push(inp);
          paramsBox.appendChild(field('Variável {{' + i + '}}', inp));
        }
      });

      btn.addEventListener('click', function () {
        var t = approved.filter(function (x) { return tplKey(x) === select.value; })[0];
        out.textContent = '';
        if (!t) { out.appendChild(msg('bad', 'Escolha um template.')); return; }
        if (!to.value.trim()) { out.appendChild(msg('bad', 'Digite o número de destino.')); return; }
        var params = paramInputs.map(function (i) { return i.value.trim(); });
        if (params.some(function (p) { return !p; })) { out.appendChild(msg('bad', 'Preencha todas as variáveis do template.')); return; }
        btn.disabled = true; btn.textContent = 'Enviando…';
        api('/api/wa-send-test', {method: 'POST', body: {
          to: to.value.trim(), templateName: t.name, language: t.language, bodyParams: params, confirmOptIn: optin.checked,
        }}).then(function (res) {
          out.appendChild(msg('ok', 'Enviado pra ' + res.phone + '. Confira o WhatsApp.'));
          loadStatusQuiet();
        }).catch(function (err) {
          out.appendChild(msg('bad', err.message));
        }).then(function () { btn.disabled = false; btn.textContent = 'Enviar teste'; });
      });

      append(testBox, [
        field('Template', select), preview, paramsBox,
        field('Número de destino', to, 'DDD + número. O 55 do Brasil entra sozinho.'),
        h('label', {class: 'pa-check'}, optin, h('span', {}, 'O dono desse número autorizou receber mensagens da Ju Moreira por WhatsApp. A confirmação fica registrada.')),
        btn, out,
      ]);
    }

    function load() {
      api('/api/wa-templates').then(function (res) { templates = res.templates || []; drawList(); drawTest(); })
        .catch(function (err) { listBox.textContent = ''; listBox.appendChild(msg('bad', err.message)); });
    }

    var syncBtn = h('button', {class: 'pa-btn is-ghost is-small', type: 'button', onclick: function () {
      syncBtn.disabled = true; syncBtn.textContent = 'Sincronizando…'; syncOut.textContent = '';
      api('/api/wa-templates', {method: 'POST'}).then(function (res) {
        templates = res.templates || []; drawList(); drawTest();
        syncOut.appendChild(msg('ok', res.saved + ' template(s) encontrados na Meta' + (res.removed ? ', ' + res.removed + ' removido(s) daqui.' : '.')));
      }).catch(function (err) { syncOut.appendChild(msg('bad', err.message)); })
        .then(function () { syncBtn.disabled = false; syncBtn.textContent = 'Sincronizar com a Meta'; });
    }}, 'Sincronizar com a Meta');

    drawList();
    load();

    return h('div', {class: 'pa-grid is-two'},
      h('section', {class: 'pa-card'},
        h('span', {class: 'pa-eyebrow'}, '1 · Modelos'),
        h('h2', {}, 'Templates da Meta'),
        h('p', {class: 'pa-muted'}, 'Os modelos de mensagem são criados e aprovados no WhatsApp Manager. Aqui a gente só puxa a lista. Sincronize sempre que criar ou alterar um modelo lá.'),
        h('div', {style: 'margin-top:14px'}, syncBtn), syncOut, listBox),
      h('section', {class: 'pa-card'},
        h('span', {class: 'pa-eyebrow'}, '2 · Teste'),
        h('h2', {}, 'Enviar template de teste'),
        h('p', {class: 'pa-muted'}, 'Manda um modelo aprovado pra um número só. Use o seu próprio WhatsApp pra conferir como a mensagem chega. Cada número recebe no máximo uma mensagem por dia.'),
        testBox));
  }

  function loadStatusQuiet() {
    api('/api/wa-status').then(function (res) {
      state.status = res;
      var old = document.querySelector('.pa-status');
      if (old) old.replaceWith(statusStrip());
    }).catch(function () {});
  }

  // ---------- aba Limites ----------

  function tabLimites() {
    var box = h('div', {}, h('p', {class: 'pa-muted'}, 'Carregando…'));

    api('/api/wa-config').then(function (res) { draw(res.config); })
      .catch(function (err) { box.textContent = ''; box.appendChild(msg('bad', err.message)); });

    function draw(cfg) {
      var keywords = (cfg.optOutKeywords || []).slice();
      var chips = h('div', {class: 'pa-chips'});
      var kwInput = h('input', {type: 'text', placeholder: 'ex.: descadastrar'});
      var daily = h('input', {type: 'number', min: '1', max: '100000', value: cfg.dailyCap});
      var hourly = h('input', {type: 'number', min: '1', max: '10000', value: cfg.hourlyCap});
      var win = cfg.sendWindow || {};
      var start = h('input', {type: 'time', value: win.start || '08:00'});
      var end = h('input', {type: 'time', value: win.end || '20:00'});
      var weekends = h('input', {type: 'checkbox', checked: !!win.weekendsAllowed});
      var out = h('div', {});

      function drawChips() {
        chips.textContent = '';
        keywords.forEach(function (k) {
          chips.appendChild(h('span', {class: 'pa-chip'}, k, h('button', {type: 'button', 'aria-label': 'Remover ' + k, onclick: function () {
            keywords = keywords.filter(function (x) { return x !== k; }); drawChips();
          }}, '×')));
        });
      }
      function addKw() {
        var k = kwInput.value.trim().toLowerCase();
        if (k && keywords.indexOf(k) === -1) keywords.push(k);
        kwInput.value = ''; drawChips();
      }
      kwInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); addKw(); } });
      drawChips();

      var save = h('button', {class: 'pa-btn', type: 'button', onclick: function () {
        save.disabled = true; save.textContent = 'Salvando…'; out.textContent = '';
        api('/api/wa-config', {method: 'POST', body: {
          optOutKeywords: keywords,
          dailyCap: parseInt(daily.value, 10) || 0,
          hourlyCap: parseInt(hourly.value, 10) || 0,
          sendWindow: {start: start.value, end: end.value, weekendsAllowed: weekends.checked},
        }}).then(function () { out.appendChild(msg('ok', 'Salvo.')); loadStatusQuiet(); })
          .catch(function (err) { out.appendChild(msg('bad', err.message)); })
          .then(function () { save.disabled = false; save.textContent = 'Salvar'; });
      }}, 'Salvar');

      box.textContent = '';
      append(box, [h('div', {class: 'pa-grid is-two'},
        h('section', {class: 'pa-card'},
          h('span', {class: 'pa-eyebrow'}, '1 · Saída'),
          h('h2', {}, 'Palavras que descadastram'),
          h('p', {class: 'pa-muted'}, 'Quando alguém responde só com uma dessas palavras, ou com uma frase curta que contenha uma delas, o número sai da lista na hora e o sistema nunca mais envia pra ele.'),
          chips,
          h('div', {class: 'pa-inline', style: 'margin-top:12px'}, kwInput, h('button', {class: 'pa-btn is-ghost is-small', type: 'button', onclick: addKw}, 'Adicionar'))),
        h('section', {class: 'pa-card'},
          h('span', {class: 'pa-eyebrow'}, '2 · Limites'),
          h('h2', {}, 'Quanto e quando enviar'),
          h('p', {class: 'pa-muted'}, 'O sistema nunca passa desses limites. A Meta ainda aplica o limite dela por cima.'),
          field('Máximo por dia', daily, 'A Meta sugere começar com 500 e crescer conforme a qualidade do número.'),
          field('Máximo por hora', hourly),
          field('Horário de envio (Brasília)', h('div', {class: 'pa-inline'}, start, h('span', {class: 'pa-muted'}, 'até'), end)),
          h('label', {class: 'pa-check'}, weekends, h('span', {}, 'Permitir envio no fim de semana')))),
        h('div', {style: 'margin-top:16px'}, save), out]);
    }

    return box;
  }

  // ---------- montagem ----------

  var TABS = [
    ['conexao', 'Conexão', tabConexao],
    ['templates', 'Templates', tabTemplates],
    ['limites', 'Limites', tabLimites],
  ];

  function render() {
    app.textContent = '';
    if (!token()) { app.appendChild(renderLogin()); return; }
    var current = TABS.filter(function (t) { return t[0] === state.tab; })[0] || TABS[0];
    append(app, [
      h('header', {class: 'pa-head'},
        h('div', {}, h('span', {class: 'pa-eyebrow'}, 'Painel · WhatsApp oficial'), h('h1', {}, 'Ju ', h('em', {}, 'Moreira'))),
        h('div', {class: 'pa-inline'},
          h('button', {class: 'pa-btn is-ghost is-small', type: 'button', disabled: state.loadingStatus, onclick: loadStatus}, state.loadingStatus ? 'Atualizando…' : 'Atualizar'),
          h('button', {class: 'pa-btn is-ghost is-small', type: 'button', onclick: function () { sessionStorage.removeItem(TOKEN_KEY); state.status = null; render(); }}, 'Sair'))),
      statusStrip(),
      h('nav', {class: 'pa-tabs'}, TABS.map(function (t) {
        return h('button', {class: 'pa-tab' + (t[0] === current[0] ? ' is-on' : ''), type: 'button', onclick: function () { state.tab = t[0]; render(); }}, t[1]);
      })),
      current[2](),
    ]);
  }

  render();
  if (token()) loadStatus();
})();
