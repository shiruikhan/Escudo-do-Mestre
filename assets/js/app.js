// Escudo do Mestre — Gerenciador de Estado Global, Roteador SPA e Histórico de Navegação
//
// Carrega o JSON da aventura (id vindo da query string), monta a barra de
// abas e gerencia a navegação reativa drill-down / drill-up.
//
// Roteamento por hash: o fragmento da URL é a fonte de verdade da navegação.
//   #bestiario            → aba
//   #npcs/sildar          → detalhe (tipo/id)
//   #livro/capitulo-1     → capítulo do livro da aventura
// Cada navegação vira uma entrada real no histórico do navegador, então o
// botão físico "voltar" do celular funciona, e uma ficha específica pode ser
// favoritada ou compartilhada (aventura.html?id=x#npcs/sildar).
//
// Estado de sessão (tudo em localStorage, por aventura):
//   escudo_missao_{id}   → overrides de status de missão
//   escudo_local_{id}    → locais marcados como explorados ({ local: true })
//   escudo_pv_{id}       → PV atual de monstros
//   escudo_combate_{id}  → rastreador de iniciativa (aba ⚔️)
//   escudo_notas_{id}    → anotações livres do Mestre (botão 📝)
// Com a sincronização ligada (sync.js), cada alteração também sobe para a
// nuvem e libera criaturas na Forja dos Sonhos (campo libera_forja).

(function () {
  'use strict';

  // Abas principais ficam na navegação inferior; as demais entram na folha
  // "Mais". A ordem aqui é a ordem de exibição em cada grupo.
  const ABAS = [
    { id: 'locais',    rotulo: 'Locais',    principal: true },
    { id: 'bestiario', rotulo: 'Bestiário', principal: true },
    { id: 'npcs',      rotulo: 'NPCs',      principal: true },
    { id: 'combate',   rotulo: 'Combate',   principal: true },
    { id: 'livro',     rotulo: 'Livro',     sub: 'História completa da aventura' },
    { id: 'missoes',   rotulo: 'Missões',   sub: 'Status de cada missão' },
    { id: 'ganchos',   rotulo: 'Ganchos',   sub: 'Como os personagens entram na história' },
    { id: 'itens',     rotulo: 'Itens',     sub: 'Tesouros e itens mágicos' },
    { id: 'guia',      rotulo: 'Guia',      sub: 'Regras e referências da aventura' },
    { id: 'condicoes', rotulo: 'Condições', sub: 'Regras das condições 2024' },
    { id: 'eventos',   rotulo: 'Eventos de Estrada', sub: 'Encontros e imprevistos de viagem' },
    { id: 'materiais', rotulo: 'Materiais de Região', sub: 'Forrageio e materiais por bioma' },
  ];

  // Tipos de detalhe que não têm aba própria e pertencem a uma aba existente.
  const ABA_DO_TIPO = { sala: 'locais' };
  const abaDoTipo = tipo => ABA_DO_TIPO[tipo] || (ABAS.some(a => a.id === tipo) ? tipo : null);

  const state = {
    aventura: null,
    indice: [],
    aba: 'bestiario',
    foco: null,
    filtroBusca: null, // tipo escolhido nos chips da busca (null = todos)
    historico: [],   // pilha de hashes anteriores — alimenta o botão "Voltar"
  };

  const el = {};
  let hashAnterior = '';
  let resetPilha = false;
  let telaPronta = false;

  function getParam(nome) {
    return new URLSearchParams(window.location.search).get(nome);
  }

  function debounce(fn, ms) {
    let t;
    return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms); };
  }

  // ---------- Hash ----------
  function hashAtual() {
    return decodeURIComponent((window.location.hash || '').replace(/^#/, ''));
  }

  function parseHash(h) {
    if (!h) return null;
    const barra = h.indexOf('/');
    if (barra > 0) {
      const tipo = h.slice(0, barra);
      const id = h.slice(barra + 1);
      if (id && window.Renderers.detalhes[tipo]) return { foco: { tipo, id } };
      return null;
    }
    if (ABAS.some(a => a.id === h)) return { aba: h };
    return null;
  }

  function hashDoEstado() {
    return state.foco ? state.foco.tipo + '/' + state.foco.id : state.aba;
  }

  function navegar(novoHash) {
    if (hashAtual() === novoHash) {
      if (resetPilha) { state.historico = []; resetPilha = false; }
      render();
      return;
    }
    window.location.hash = novoHash; // dispara hashchange, que aplica e renderiza
  }

  function aplicarHash() {
    fecharMesa();
    const h = hashAtual();
    const alvo = parseHash(h);

    // Pilha do botão "Voltar": se o novo hash é o topo da pilha, foi um
    // retorno (pop); senão, é navegação para frente (push do anterior).
    // Trocar de aba zera a pilha (contexto novo).
    if (resetPilha) {
      state.historico = [];
      resetPilha = false;
    } else if (state.historico.length && state.historico[state.historico.length - 1] === h) {
      state.historico.pop();
    } else if (hashAnterior && hashAnterior !== h) {
      state.historico.push(hashAnterior);
    }
    hashAnterior = h;

    if (alvo && alvo.foco) {
      state.foco = alvo.foco;
      if (abaDoTipo(alvo.foco.tipo)) state.aba = abaDoTipo(alvo.foco.tipo);
    } else if (alvo && alvo.aba) {
      state.aba = alvo.aba;
      state.foco = null;
    } else {
      state.foco = null; // hash vazio/inválido → lista da aba atual
    }
    render();
  }

  // ---------- Posição salva ----------
  function salvarPosicao() {
    const id = getParam('id');
    if (!id) return;
    try { localStorage.setItem('escudo_pos_' + id, JSON.stringify({ aba: state.aba, foco: state.foco })); } catch (_) {}
  }

  function restaurarPosicao() {
    const id = getParam('id');
    if (!id) return;
    try {
      const saved = JSON.parse(localStorage.getItem('escudo_pos_' + id));
      if (saved && saved.aba) { state.aba = saved.aba; state.foco = saved.foco || null; }
    } catch (_) {}
  }

  // ---------- Carga de dados ----------
  async function carregarAventura(id) {
    const idx = await fetch('data/aventuras.json').then(r => {
      if (!r.ok) throw new Error('Manifest não encontrado (HTTP ' + r.status + ')');
      return r.json();
    });
    const meta = idx.find(a => a.id === id);
    if (!meta) throw new Error('Aventura não encontrada no índice: ' + id);
    const dados = await fetch('data/aventuras/' + meta.arquivo).then(r => {
      if (!r.ok) throw new Error('Arquivo da aventura não encontrado: ' + meta.arquivo);
      return r.json();
    });
    // Regras globais compartilhadas entre aventuras (condições, eventos de estrada e materiais de região),
    // buscadas em paralelo. Falha de rede é sinalizada em dados.erros para
    // diferenciar "sem itens" de "não carregou".
    dados.erros = {};
    async function carregarGlobal(url, chave) {
      try {
        const r = await fetch(url);
        dados[chave] = r.ok ? await r.json() : {};
        if (!r.ok) dados.erros[chave] = true;
      } catch (_) {
        dados[chave] = {};
        dados.erros[chave] = true;
      }
    }
    // Livro da aventura (Markdown opcional em data/livros/): texto completo
    // da história, renderizado na aba "Livro" por renderers-livro.js.
    async function carregarLivro() {
      if (!dados.livro) return;
      try {
        const r = await fetch('data/livros/' + dados.livro);
        if (r.ok) dados.livro_md = await r.text();
        else dados.erros.livro = true;
      } catch (_) {
        dados.erros.livro = true;
      }
    }
    await Promise.all([
      carregarGlobal('data/condicoes.json', 'condicoes'),
      carregarGlobal('data/eventos-estrada.json', 'eventos'),
      carregarGlobal('data/materiais-regiao.json', 'materiais'),
      carregarLivro(),
    ]);
    return dados;
  }

  // ---------- Render ----------
  function montarAbas() {
    const botao = (id, rotulo, iconeNome) => `
      <button type="button" class="tab-btn" data-aba="${id}">
        <span class="tab-icone">${window.icone(iconeNome)}</span>
        <span class="tab-rotulo">${rotulo}</span>
      </button>`;
    el.tabs.innerHTML = ABAS.filter(a => a.principal).map(a => botao(a.id, a.rotulo, a.id)).join('') +
      botao('mais', 'Mais', 'mais');
  }

  function abasSecundarias() {
    const temGuia = !!(state.aventura && state.aventura.guia && state.aventura.guia.length);
    const temLivro = !!(state.aventura && state.aventura.livro);
    return ABAS.filter(a => !a.principal &&
      (a.id !== 'guia' || temGuia) && (a.id !== 'livro' || temLivro));
  }

  // Folha inferior com as seções secundárias e as ações da aventura.
  function abrirMais() {
    fecharMais();
    const fundo = document.createElement('div');
    fundo.id = 'folha-mais';
    fundo.className = 'folha-fundo';
    const esc = window.escHtml;
    const itens = abasSecundarias().map(a => `
      <li><button type="button" class="verbete goto-aba" data-aba="${a.id}">
        <span class="verbete-corpo"><span class="verbete-nome">${esc(a.rotulo)}</span>
        <span class="verbete-sub">${esc(a.sub || '')}</span></span>
        <span class="verbete-seta" aria-hidden="true"></span>
      </button></li>`).join('');
    fundo.innerHTML = `
      <div class="folha" role="dialog" aria-modal="true" aria-label="Mais seções">
        <div class="folha-puxador" aria-hidden="true"></div>
        <div class="folha-titulo">
          <p class="rotulo-secao">Mais seções</p>
          <button type="button" class="icone-btn" data-fechar aria-label="Fechar">${window.icone('fechar')}</button>
        </div>
        <ul class="lista-verbetes">${itens}</ul>
        <button type="button" class="btn btn-secundario btn-largo mt-4" data-exportar>
          ${window.icone('exportar')} Exportar como Markdown
        </button>
        ${window.EscudoSync ? '<div class="sync-bloco" data-sync-bloco></div>' : ''}
      </div>`;
    fundo.addEventListener('click', e => {
      if (e.target === fundo || e.target.closest('[data-fechar]')) { fecharMais(); return; }
      const ir = e.target.closest('.goto-aba');
      if (ir) { fecharMais(); irParaAba(ir.dataset.aba); return; }
      if (e.target.closest('[data-exportar]')) { fecharMais(); exportarMarkdown(); return; }
      const acao = e.target.closest('[data-sync-acao]');
      if (acao) {
        const S = window.EscudoSync;
        if (acao.dataset.syncAcao === 'conectar') S.conectar();
        else if (acao.dataset.syncAcao === 'agora') S.puxar();
        else S.desconectar();
        pintarSync();
      }
    });
    document.body.appendChild(fundo);
    pintarSync();
    const primeiro = fundo.querySelector('.goto-aba');
    if (primeiro) primeiro.focus();
  }

  function fecharMais() {
    const f = document.getElementById('folha-mais');
    if (f) f.remove();
  }

  // Bloco "Sincronização" da folha Mais: estado, o que está liberado na
  // Forja e o botão de conectar/desligar. Redesenhado a cada evento escudo:sync.
  function pintarSync() {
    const bloco = document.querySelector('[data-sync-bloco]');
    const S = window.EscudoSync;
    if (!bloco || !S) return;
    const esc = window.escHtml;
    const ligado = S.ligado();
    const ids = S.forjaAtual();
    const nomes = ids.map(id => ((state.aventura.bestiario || {})[id] || {}).nome || id);
    bloco.innerHTML = `
      <p class="rotulo-secao">Sincronização</p>
      <p class="ajuda sync-desc sync-${esc(S.status())}">${esc(S.descricao())}</p>
      <p class="ajuda"><strong>Liberado na Forja (${ids.length}):</strong> ${nomes.length ? esc(nomes.join(', ')) : 'nada ainda — marque locais explorados ou conclua missões.'}</p>
      <div class="sync-botoes">
        ${ligado
          ? `<button type="button" class="btn btn-secundario" data-sync-acao="agora">Sincronizar agora</button>
             <button type="button" class="btn btn-secundario" data-sync-acao="desligar">Desligar</button>`
          : `<button type="button" class="btn btn-secundario btn-largo" data-sync-acao="conectar">Conectar à nuvem</button>`}
      </div>`;
  }
  document.addEventListener('escudo:sync', pintarSync);

  // ---------- Mostrar à mesa ----------
  // A ilustração em tela cheia, sobre preto, para virar o celular para os
  // jogadores. O nome começa oculto (muitos nomes carregam segredos); o
  // Mestre revela com um toque. Tocar na imagem esconde/mostra os controles.
  let mesaOrigem = null;
  function abrirMesa(btn) {
    fecharMesa();
    mesaOrigem = btn;
    const esc = window.escHtml;
    const nome = btn.dataset.nome || '';
    const mesa = document.createElement('div');
    mesa.id = 'mesa';
    mesa.className = 'mesa';
    mesa.setAttribute('role', 'dialog');
    mesa.setAttribute('aria-modal', 'true');
    mesa.setAttribute('aria-label', 'Ilustração para os jogadores');
    mesa.innerHTML = `
      <img class="mesa-img" src="${esc(btn.dataset.mostrar)}" alt="${esc(nome)}">
      <p class="mesa-nome" hidden>${esc(nome)}</p>
      <div class="mesa-controles">
        ${nome ? `<button type="button" class="btn btn-secundario mesa-revelar" aria-pressed="false">Mostrar nome</button>` : ''}
        <button type="button" class="icone-btn mesa-fechar" aria-label="Fechar">${window.icone('fechar')}</button>
      </div>`;
    mesa.addEventListener('click', e => {
      if (e.target.closest('.mesa-fechar')) { fecharMesa(); return; }
      const revelar = e.target.closest('.mesa-revelar');
      if (revelar) {
        const legenda = mesa.querySelector('.mesa-nome');
        legenda.hidden = !legenda.hidden;
        revelar.setAttribute('aria-pressed', String(!legenda.hidden));
        revelar.textContent = legenda.hidden ? 'Mostrar nome' : 'Ocultar nome';
        return;
      }
      if (!e.target.closest('.mesa-controles')) mesa.classList.toggle('mesa-limpa');
    });
    document.body.appendChild(mesa);
    document.body.classList.add('com-mesa');
    mesa.querySelector('.mesa-fechar').focus();
    // Tela cheia de verdade onde o navegador deixa (Android, desktop);
    // no iPhone fica o overlay fixo, que já cobre a tela.
    if (mesa.requestFullscreen) mesa.requestFullscreen().catch(() => {});
  }

  function fecharMesa() {
    const mesa = document.getElementById('mesa');
    if (!mesa) return;
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    mesa.remove();
    document.body.classList.remove('com-mesa');
    if (mesaOrigem && mesaOrigem.isConnected) mesaOrigem.focus();
    mesaOrigem = null;
  }

  // Folha com as seções da página aberta (títulos .secao-ancora lidos do
  // DOM). A seção em leitura vem marcada; no Livro há também o atalho para
  // o sumário.
  function abrirSecoes() {
    fecharMais();
    const titulos = Array.from(el.conteudo.querySelectorAll('.secao-ancora'));
    const atual = secaoAtual();
    const esc = window.escHtml;
    const itens = titulos.map(h => {
      const pre = h.querySelector('.secao-pre');
      const nome = h.querySelector('.secao-nome');
      const eAtual = h === atual;
      return `<li><button type="button" class="verbete secao-link${eAtual ? ' atual' : ''}" data-alvo="${esc(h.id)}"${eAtual ? ' aria-current="location"' : ''}>
        <span class="verbete-corpo">
          ${pre ? `<span class="verbete-sub">${esc(pre.textContent)}</span>` : ''}
          <span class="verbete-nome">${esc((nome || h).textContent)}</span>
        </span>
      </button></li>`;
    }).join('');
    const noLivro = !!(state.foco && state.foco.tipo === 'livro');
    const titulo = noLivro ? 'Neste capítulo' : 'Nesta página';
    const fundo = document.createElement('div');
    fundo.id = 'folha-mais';
    fundo.className = 'folha-fundo';
    fundo.innerHTML = `
      <div class="folha" role="dialog" aria-modal="true" aria-label="${titulo}">
        <div class="folha-puxador" aria-hidden="true"></div>
        <div class="folha-titulo">
          <p class="rotulo-secao">${titulo}</p>
          <button type="button" class="icone-btn" data-fechar aria-label="Fechar">${window.icone('fechar')}</button>
        </div>
        ${itens ? `<ul class="lista-verbetes">${itens}</ul>` : '<p class="vazio">Esta página não tem seções.</p>'}
        ${noLivro ? '<button type="button" class="btn btn-secundario btn-largo mt-4 goto-aba" data-aba="livro">Ir para o sumário</button>' : ''}
      </div>`;
    fundo.addEventListener('click', e => {
      if (e.target === fundo || e.target.closest('[data-fechar]')) { fecharMais(); return; }
      const ancora = e.target.closest('.secao-link');
      if (ancora) {
        fecharMais();
        const alvo = document.getElementById(ancora.dataset.alvo);
        const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (alvo) alvo.scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'start' });
        return;
      }
      const ir = e.target.closest('.goto-aba');
      if (ir) { fecharMais(); irParaAba(ir.dataset.aba); }
    });
    document.body.appendChild(fundo);
    const foco = fundo.querySelector('.secao-link.atual') || fundo.querySelector('.secao-link, .goto-aba');
    if (foco) { foco.focus(); foco.scrollIntoView({ block: 'nearest' }); }
  }

  // Última seção cujo título já passou por baixo da barra fixa.
  function secaoAtual() {
    const barra = el.conteudo.querySelector('.barra-secoes');
    if (!barra) return null;
    const limite = barra.getBoundingClientRect().bottom + 24;
    let atual = null;
    for (const h of el.conteudo.querySelectorAll('.secao-ancora')) {
      if (h.getBoundingClientRect().top <= limite) atual = h;
      else break;
    }
    return atual;
  }

  function atualizarBarraLivro() {
    const barra = el.conteudo.querySelector('.barra-secoes');
    if (!barra) return;
    const h = secaoAtual();
    const nome = h && h.querySelector('.secao-nome');
    const texto = h ? (nome || h).textContent : barra.dataset.repouso;
    const alvo = barra.querySelector('.barra-secoes-atual');
    if (alvo && alvo.textContent !== texto) alvo.textContent = texto;
  }

  function exportarMarkdown() {
    let md = window.Renderers.exportarMarkdown(state.aventura);
    const notas = lerNotas();
    if (notas.trim()) md += '\n## Anotações do Mestre\n\n' + notas + '\n';
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = (state.aventura.titulo || 'aventura').toLowerCase().replace(/\s+/g, '-') + '.md';
    a.click();
    URL.revokeObjectURL(url);
  }

  function render() {
    const principal = ABAS.some(a => a.principal && a.id === state.aba);
    Array.from(el.tabs.querySelectorAll('.tab-btn')).forEach(btn => {
      const ativa = btn.dataset.aba === state.aba || (btn.dataset.aba === 'mais' && !principal);
      btn.classList.toggle('ativa', ativa);
      if (ativa) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    el.voltar.classList.toggle('hidden', state.historico.length === 0);

    const R = window.Renderers;
    let html;

    if (state.foco) {
      const fn = R.detalhes[state.foco.tipo];
      html = fn ? fn(state.aventura, state.foco.id) : '<p class="text-zinc-500">Tipo desconhecido.</p>';
    } else {
      const fn = R.listas[state.aba];
      html = fn ? fn(state.aventura) : '<p class="text-zinc-500">Aba desconhecida.</p>';
    }

    el.conteudo.innerHTML = html;
    el.conteudo.scrollTop = 0;
    window.scrollTo(0, 0);
    salvarPosicao();
    if (state.foco && state.foco.tipo === 'sala') window.Renderers._.registrarSalaRecente(state.aventura.id || '', state.foco.id);
  }

  // ---------- Navegação ----------
  // Esvazia o campo de busca e o filtro de tipo dos chips (o filtro não deve vazar para a próxima busca).
  function limparBusca() {
    if (el.busca) el.busca.value = '';
    state.filtroBusca = null;
  }

  function irParaAba(aba) {
    limparBusca();
    resetPilha = true;
    state.aba = aba;
    navegar(aba);
  }

  function drillDown(tipo, id) {
    navegar(tipo + '/' + id);
  }

  function voltar() {
    if (state.historico.length) window.history.back();
  }

  // Renderiza os resultados da busca (ou sugestões de acesso rápido se vazia).
  function buscar() {
    const q = el.busca.value.trim();
    if (!q) {
      state.filtroBusca = null;
      el.conteudo.innerHTML = window.Renderers.sugestoesFoco(state.aventura);
      el.conteudo.scrollTop = 0;
      window.scrollTo(0, 0);
      return;
    }
    el.conteudo.innerHTML = window.Renderers.resultadosBusca(state.aventura, state.indice, q, state.filtroBusca);
    el.conteudo.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  // ---------- localStorage (mapas por aventura) ----------
  function lerMapa(chave) {
    try { return JSON.parse(localStorage.getItem(chave)) || {}; } catch (_) { return {}; }
  }

  function gravarMapa(chave, mapa) {
    try {
      if (mapa && Object.keys(mapa).length) localStorage.setItem(chave, JSON.stringify(mapa));
      else localStorage.removeItem(chave);
    } catch (_) {}
    syncAlterou();
  }

  function syncAlterou() { if (window.EscudoSync) window.EscudoSync.alterou(); }

  // ---------- Rolagem de dados ----------
  function rolar(n, faces, mod) {
    const rolagens = [];
    for (let i = 0; i < n; i++) rolagens.push(1 + Math.floor(Math.random() * faces));
    return { rolagens, total: rolagens.reduce((a, b) => a + b, 0) + mod };
  }

  function rolarDado(btn) {
    const n = Math.min(parseInt(btn.dataset.n, 10) || 1, 40);
    const faces = parseInt(btn.dataset.faces, 10) || 6;
    const mod = parseInt(btn.dataset.mod || '0', 10) || 0;
    const { rolagens, total } = rolar(n, faces, mod);
    const detalhe = n > 1 ? ` [${rolagens.join(' + ')}]` : '';
    const modTxt = mod ? (mod > 0 ? ` + ${mod}` : ` − ${Math.abs(mod)}`) : '';
    const notacao = `${n}d${faces}${mod ? (mod > 0 ? '+' + mod : mod) : ''}`;
    if (window.mostrarToast) {
      window.mostrarToast(`\u{1F3B2} ${notacao}${detalhe}${modTxt} = <strong>${total}</strong>`, 3500);
    }
  }

  // ---------- Estado de sessão: missões e PV ----------
  const CICLO_STATUS = ['Disponível', 'Em Andamento', 'Concluída'];

  function ciclarStatus(btn) {
    const idMissao = btn.dataset.id;
    const chave = 'escudo_missao_' + (state.aventura.id || '');
    const mapa = lerMapa(chave);
    const m = window.Renderers._.resolverLista(state.aventura, 'missoes', idMissao) || {};
    const atual = mapa[idMissao] || m.status || CICLO_STATUS[0];
    const idxAtual = CICLO_STATUS.findIndex(s =>
      atual.toLowerCase().includes(s.toLowerCase().slice(0, 6)));
    const proximo = CICLO_STATUS[(idxAtual + 1) % CICLO_STATUS.length];
    if (proximo === m.status) delete mapa[idMissao];
    else mapa[idMissao] = proximo;
    gravarMapa(chave, mapa);
    render();
    avisarForja(m, proximo === 'Concluída');
  }

  // Locais: marca/desmarca como explorado (libera criaturas na Forja).
  function alternarLocal(btn) {
    const idLocal = btn.dataset.id;
    const chave = 'escudo_local_' + (state.aventura.id || '');
    const mapa = lerMapa(chave);
    const marcar = !mapa[idLocal];
    if (marcar) mapa[idLocal] = true;
    else delete mapa[idLocal];
    gravarMapa(chave, mapa);
    render();
    avisarForja((state.aventura.locais || {})[idLocal], marcar);
  }

  // Toast ao liberar: lembra o Mestre do que os jogadores passam a ver.
  function avisarForja(obj, liberou) {
    const ids = ((obj && obj.libera_forja) || []).map(r => r.replace(/^bestiario:/, ''));
    if (!liberou || !ids.length || !window.mostrarToast) return;
    const nomes = ids.map(id => ((state.aventura.bestiario || {})[id] || {}).nome || id);
    const destino = window.EscudoSync && window.EscudoSync.ligado() ? 'Forja' : 'Forja quando a sincronização estiver ligada';
    window.mostrarToast(`⚒️ Liberado na ${destino}: ${window.escHtml(nomes.join(', '))}`, 4500);
  }

  function ajustarPv(btn) {
    const wrap = btn.closest('.pv-tracker');
    if (!wrap) return;
    const idMonstro = wrap.dataset.id;
    const max = parseInt(wrap.dataset.max, 10);
    const chave = 'escudo_pv_' + (state.aventura.id || '');
    const mapa = lerMapa(chave);
    let atual = mapa[idMonstro] != null ? mapa[idMonstro] : max;
    if (btn.classList.contains('pv-reset')) atual = max;
    else atual = Math.max(0, Math.min(max, atual + (parseInt(btn.dataset.delta, 10) || 0)));
    if (atual === max) delete mapa[idMonstro];
    else mapa[idMonstro] = atual;
    gravarMapa(chave, mapa);
    const val = wrap.querySelector('.pv-atual');
    if (val) {
      val.textContent = atual;
      val.classList.toggle('pv-baixo', atual <= max / 4);
    }
  }

  // ---------- Rastreador de combate ----------
  function chaveCombate() { return 'escudo_combate_' + (state.aventura.id || ''); }

  function lerCombate() {
    try {
      const c = JSON.parse(localStorage.getItem(chaveCombate()));
      if (c && Array.isArray(c.combatentes)) return c;
    } catch (_) {}
    return { combatentes: [], turno: 0, rodada: 1 };
  }

  function gravarCombate(c) {
    try {
      if (c.combatentes.length) localStorage.setItem(chaveCombate(), JSON.stringify(c));
      else localStorage.removeItem(chaveCombate());
    } catch (_) {}
    syncAlterou();
  }

  // Nome único: "Goblin", "Goblin 2", "Goblin 3"...
  function nomeUnico(c, base) {
    const iguais = c.combatentes.filter(cb => cb.n === base || cb.n.startsWith(base + ' ')).length;
    return iguais ? `${base} ${iguais + 1}` : base;
  }

  function cbAddManual() {
    const inNome = document.getElementById('cb-nome');
    const inInit = document.getElementById('cb-init');
    const nome = (inNome && inNome.value.trim()) || '';
    if (!nome) { if (window.mostrarToast) window.mostrarToast('Informe o nome do combatente.'); return; }
    const init = parseInt(inInit && inInit.value, 10);
    const c = lerCombate();
    c.combatentes.push({ n: nomeUnico(c, nome), i: Number.isFinite(init) ? init : 10 });
    gravarCombate(c);
    render();
  }

  // Adiciona monstro pela ficha: PV máximo do bloco e iniciativa 1d20+mod
  // (mod extraído de b.iniciativa, ex.: "+2 (12)", ou do modificador de DES).
  function cbAddMonstro(btn) {
    const id = btn.dataset.id;
    const b = state.aventura.bestiario && state.aventura.bestiario[id];
    if (!b) return;
    let mod = 0;
    const fonteMod = (b.iniciativa != null ? String(b.iniciativa) : '') ||
                     String((b.modificadores || {}).DES || '');
    const m = /([+-]?\d+)/.exec(fonteMod);
    if (m) mod = parseInt(m[1], 10) || 0;
    const { total } = rolar(1, 20, mod);
    const c = lerCombate();
    const max = parseInt(b.pv, 10);
    const cb = { n: nomeUnico(c, b.nome || id), i: total, tipo: 'bestiario', ref: id };
    if (Number.isFinite(max)) { cb.pv = max; cb.max = max; }
    c.combatentes.push(cb);
    gravarCombate(c);
    if (window.mostrarToast) {
      window.mostrarToast(`⚔️ <strong>${window.escHtml(cb.n)}</strong> entrou no combate — iniciativa <strong>${total}</strong> (1d20${mod ? (mod > 0 ? '+' + mod : mod) : ''})`, 3500);
    }
  }

  function cbTurno(delta) {
    const c = lerCombate();
    const n = c.combatentes.length;
    if (!n) return;
    c.turno += delta;
    if (c.turno >= n) { c.turno = 0; c.rodada++; }
    if (c.turno < 0) { c.turno = n - 1; c.rodada = Math.max(1, c.rodada - 1); }
    gravarCombate(c);
    render();
  }

  function cbMutar(btn, fn) {
    const idx = parseInt(btn.dataset.idx, 10);
    const c = lerCombate();
    if (!c.combatentes[idx]) return;
    fn(c, c.combatentes[idx], idx);
    const n = c.combatentes.length;
    c.turno = n ? ((c.turno % n) + n) % n : 0;
    gravarCombate(c);
    render();
  }

  function cbLimpar() {
    const c = lerCombate();
    if (!c.combatentes.length) return;
    if (!window.confirm('Encerrar o combate e remover todos os combatentes?')) return;
    gravarCombate({ combatentes: [], turno: 0, rodada: 1 });
    render();
  }

  // ---------- Anotações do Mestre ----------
  function chaveNotas() { return 'escudo_notas_' + (state.aventura.id || ''); }

  function lerNotas() {
    try { return localStorage.getItem(chaveNotas()) || ''; } catch (_) { return ''; }
  }

  const salvarNotas = debounce(function (texto) {
    try {
      if (texto.trim()) localStorage.setItem(chaveNotas(), texto);
      else localStorage.removeItem(chaveNotas());
    } catch (_) {}
    syncAlterou();
  }, 400);

  function alternarNotas() {
    let painel = document.getElementById('painel-notas');
    if (painel) { painel.remove(); return; }
    painel = document.createElement('div');
    painel.id = 'painel-notas';
    painel.className = 'painel-notas';
    painel.innerHTML = `
      <div class="painel-notas-topo">
        <span class="painel-notas-titulo">Anotações do Mestre</span>
        <button type="button" id="fechar-notas" class="painel-notas-fechar" aria-label="Fechar anotações">×</button>
      </div>
      <textarea id="texto-notas" class="painel-notas-texto"
                placeholder="Anotações da sessão — salvas automaticamente neste aparelho e incluídas na exportação Markdown."></textarea>`;
    document.body.appendChild(painel);
    const ta = painel.querySelector('#texto-notas');
    ta.value = lerNotas();
    ta.addEventListener('input', () => salvarNotas(ta.value));
    painel.querySelector('#fechar-notas').addEventListener('click', () => painel.remove());
    ta.focus();
  }

  // ---------- Eventos ----------
  function ligarEventos() {
    el.tabs.addEventListener('click', e => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      if (btn.dataset.aba === 'mais') abrirMais();
      else irParaAba(btn.dataset.aba);
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        if (document.getElementById('mesa')) { fecharMesa(); return; }
        fecharMais();
      }
    });

    el.voltar.addEventListener('click', voltar);

    el.conteudo.addEventListener('click', e => {
      const dado = e.target.closest('.dice-link');
      if (dado) { rolarDado(dado); return; }

      // Combate (aba ⚔️)
      const addManual = e.target.closest('.cb-add-manual');
      if (addManual) { cbAddManual(); return; }
      const next = e.target.closest('.cb-next');
      if (next) { cbTurno(1); return; }
      const prev = e.target.closest('.cb-prev');
      if (prev) { cbTurno(-1); return; }
      const limpar = e.target.closest('.cb-limpar');
      if (limpar) { cbLimpar(); return; }
      const cbInit = e.target.closest('.cb-init');
      if (cbInit) { cbMutar(cbInit, (c, cb) => { cb.i = (Number(cb.i) || 0) + (parseInt(cbInit.dataset.delta, 10) || 0); }); return; }
      const cbPv = e.target.closest('.cb-pv');
      if (cbPv) { cbMutar(cbPv, (c, cb) => { cb.pv = Math.max(0, Math.min(cb.max, (cb.pv || 0) + (parseInt(cbPv.dataset.delta, 10) || 0))); }); return; }
      const cbDel = e.target.closest('.cb-del');
      if (cbDel) { cbMutar(cbDel, (c, cb, idx) => { c.combatentes.splice(idx, 1); }); return; }
      const addMonstro = e.target.closest('.cb-add-monstro');
      if (addMonstro) { cbAddMonstro(addMonstro); return; }

      const pvBtn = e.target.closest('.pv-btn');
      if (pvBtn) { ajustarPv(pvBtn); return; }

      const localBtn = e.target.closest('.local-toggle');
      if (localBtn) { alternarLocal(localBtn); return; }

      const badge = e.target.closest('.badge-toggle');
      if (badge) { ciclarStatus(badge); return; }

      const prancha = e.target.closest('[data-mostrar]');
      if (prancha) { abrirMesa(prancha); return; }

      // Barra fixa da página (Livro, fichas, locais) abre a folha de seções.
      if (e.target.closest('[data-secoes]')) { abrirSecoes(); return; }

      const fixar = e.target.closest('.sala-fixar');
      if (fixar) {
        const ficou = window.Renderers._.alternarSalaFixada(state.aventura.id || '', fixar.dataset.id);
        fixar.setAttribute('aria-pressed', String(ficou));
        fixar.textContent = ficou ? '★ Fixada' : '☆ Fixar';
        return;
      }

      const filtro = e.target.closest('.chip-filtro');
      if (filtro) { state.filtroBusca = filtro.dataset.filtroTipo || null; buscar(); return; }

      const irAba = e.target.closest('.goto-aba');
      if (irAba) { irParaAba(irAba.dataset.aba); return; }

      const abrir = e.target.closest('.open-detail');
      if (abrir) { limparBusca(); drillDown(abrir.dataset.tipo, abrir.dataset.id); return; }

      const link = e.target.closest('.drill-link');
      if (link) { drillDown(link.dataset.tipo, link.dataset.id); return; }

      const chip = e.target.closest('.chip-link');
      if (chip) { drillDown(chip.dataset.tipo, chip.dataset.id); return; }
    });

    if (el.busca) {
      el.busca.addEventListener('input', debounce(buscar, 150));
      el.busca.addEventListener('focus', () => {
        if (!el.busca.value.trim()) {
          el.conteudo.innerHTML = window.Renderers.sugestoesFoco(state.aventura);
          el.conteudo.scrollTop = 0;
        }
      });
      el.busca.addEventListener('blur', () => {
        // Pequeno delay para permitir clique nos resultados antes de restaurar
        setTimeout(() => {
          if (!el.busca.value.trim() && !state.foco) render();
        }, 200);
      });
    }

    if (el.notas) el.notas.addEventListener('click', alternarNotas);

    window.addEventListener('hashchange', aplicarHash);
  }

  // ---------- Init ----------
  async function init() {
    el.tabs = document.getElementById('tabs');
    el.conteudo = document.getElementById('conteudo');
    el.voltar = document.getElementById('btn-voltar');
    el.titulo = document.getElementById('titulo-aventura');
    el.sub = document.getElementById('sub-aventura');
    el.busca = document.getElementById('busca');
    el.notas = document.getElementById('btn-notas');

    // Altura do cabeçalho fixo em CSS: a barra de seções gruda logo abaixo dele.
    const cabecalho = document.querySelector('.cabecalho');
    if (cabecalho) {
      const medir = () => document.documentElement.style.setProperty('--cabecalho-alt', cabecalho.offsetHeight + 'px');
      medir();
      if ('ResizeObserver' in window) new ResizeObserver(medir).observe(cabecalho);
    }

    // A barra fixa da página acompanha a seção em leitura.
    let quadro = 0;
    window.addEventListener('scroll', () => {
      if (quadro) return;
      quadro = requestAnimationFrame(() => { quadro = 0; atualizarBarraLivro(); });
    }, { passive: true });

    // Ícones do cabeçalho (SVG inline de utils.js)
    const pinta = (id, nome) => { const n = document.getElementById(id); if (n) n.innerHTML = window.icone(nome); };
    pinta('btn-inicio', 'inicio');
    pinta('btn-voltar', 'voltar');
    pinta('btn-notas', 'notas');
    pinta('icone-busca', 'busca');

    const id = getParam('id');
    if (!id) {
      el.conteudo.innerHTML = '<p class="vazio">Nenhuma aventura selecionada.</p>';
      return;
    }

    el.conteudo.innerHTML = `
      <div class="text-center text-zinc-600 mt-16">
        <div class="spinner mb-3"></div>
        <p class="text-sm">Carregando aventura…</p>
      </div>`;

    try {
      state.aventura = await carregarAventura(id);
      state.indice = window.Renderers.construirIndice(state.aventura);
    } catch (err) {
      el.conteudo.innerHTML =
        `<div class="text-center text-zinc-500 mt-16">
           <div class="text-4xl mb-3">⚠️</div>
           <p class="text-sm">${window.Renderers.escHtml(err.message)}</p>
         </div>`;
      return;
    }

    el.titulo.textContent = state.aventura.titulo || 'Aventura';
    const partes = [];
    if (state.aventura.nivel_recomendado) partes.push('Níveis ' + state.aventura.nivel_recomendado);
    if (state.aventura.cenario) partes.push(state.aventura.cenario);
    el.sub.textContent = partes.join(' · ');
    document.title = (state.aventura.titulo || 'Aventura') + ' — Escudo do Mestre';

    // O campo "trilha" da aventura sobrescreve as playlists por clima.
    if (window.Trilha) window.Trilha.aplicarAventura(state.aventura);

    if (el.notas) el.notas.classList.remove('hidden');
    montarAbas();
    ligarEventos();

    // Estado da nuvem antes da primeira tela (no máximo 2,5 s; se a rede
    // demorar, a tela sai com o estado do aparelho e é redesenhada depois).
    if (window.EscudoSync) {
      await window.EscudoSync.iniciar(state.aventura, () => {
        // Antes da primeira tela não redesenha: render() gravaria a posição
        // padrão por cima da posição salva, que ainda vai ser restaurada.
        if (telaPronta && (!el.busca || !el.busca.value.trim())) render();
        const notas = document.getElementById('texto-notas');
        if (notas && document.activeElement !== notas) notas.value = lerNotas();
      }, 2500);
    }

    // Deep link tem prioridade; sem hash, restaura a última posição salva.
    const alvoInicial = parseHash(hashAtual());
    if (alvoInicial) {
      if (alvoInicial.foco) {
        state.foco = alvoInicial.foco;
        if (abaDoTipo(alvoInicial.foco.tipo)) state.aba = abaDoTipo(alvoInicial.foco.tipo);
      } else {
        state.aba = alvoInicial.aba;
      }
    } else {
      restaurarPosicao();
    }
    window.history.replaceState(null, '', '#' + hashDoEstado());
    hashAnterior = hashAtual();
    render();
    telaPronta = true;
  }

  document.addEventListener('DOMContentLoaded', init);
})();
