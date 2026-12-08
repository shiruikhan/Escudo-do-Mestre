// Escudo do Mestre — Sincronização do estado de sessão com a nuvem
//
// O estado de cada aventura (status de missões, locais explorados, PV,
// combate e anotações) continua no localStorage — o app funciona offline —
// e, quando o Mestre conecta, é espelhado no Worker da Forja dos Sonhos, que
// grava escudo/<aventura>.json no repositório privado de dados. Assim o
// mesmo estado abre no celular e no PC.
//
// A cada gravação vai junto a lista "forja": criaturas liberadas para os
// jogadores na Forja dos Sonhos, somando o campo libera_forja dos locais
// explorados e das missões concluídas. O Worker só mostra aos jogadores o
// que está nessa lista.
//
// Chaves próprias (fora do prefixo escudo_, para a senha não ir para o
// backup de sessão da página inicial):
//   escudoSync_senha         → senha do Mestre
//   escudoSync_meta_{id}     → { sha, sujo } da última sincronização

(function () {
  'use strict';

  const URL_SYNC = 'https://forja-dos-sonhos-sync.shruikan.workers.dev';
  const K_SENHA = 'escudoSync_senha';
  const kMeta = id => 'escudoSync_meta_' + id;
  const CONCLUIDA = 'Concluída';

  // ---------- Funções puras (testadas em scripts/testes.js) ----------

  function lerJson(ls, chave, padrao) {
    try { const v = JSON.parse(ls.getItem(chave)); return v == null ? padrao : v; } catch (_) { return padrao; }
  }

  // Estado da aventura lido do localStorage, no formato que o Worker aceita.
  function coletarEstado(ls, id) {
    const combate = lerJson(ls, 'escudo_combate_' + id, null);
    return {
      missao: lerJson(ls, 'escudo_missao_' + id, {}),
      local: lerJson(ls, 'escudo_local_' + id, {}),
      pv: lerJson(ls, 'escudo_pv_' + id, {}),
      combate: combate && Array.isArray(combate.combatentes) && combate.combatentes.length ? combate : null,
      notas: ls.getItem('escudo_notas_' + id) || '',
    };
  }

  // Grava no localStorage o estado vindo da nuvem (substitui o do aparelho).
  function aplicarEstado(ls, id, estado) {
    const e = estado || {};
    const por = (chave, valor, vazio) => {
      if (vazio) ls.removeItem(chave); else ls.setItem(chave, typeof valor === 'string' ? valor : JSON.stringify(valor));
    };
    const semChaves = o => !o || !Object.keys(o).length;
    por('escudo_missao_' + id, e.missao, semChaves(e.missao));
    por('escudo_local_' + id, e.local, semChaves(e.local));
    por('escudo_pv_' + id, e.pv, semChaves(e.pv));
    por('escudo_combate_' + id, e.combate, !(e.combate && e.combate.combatentes && e.combate.combatentes.length));
    por('escudo_notas_' + id, e.notas || '', !(e.notas && e.notas.trim()));
  }

  const idsDe = lista => (lista || [])
    .filter(r => typeof r === 'string' && r.startsWith('bestiario:'))
    .map(r => r.slice('bestiario:'.length));

  // Criaturas liberadas na Forja: libera_forja dos locais marcados como
  // explorados + das missões com status efetivo "Concluída" (override da
  // sessão ou, sem override, o status do JSON). `missoes` é a lista com ids
  // estáveis de renderers-core (listasComId).
  function calcularForja(aventura, estado, missoes) {
    const out = new Set();
    for (const [lid, l] of Object.entries(aventura.locais || {})) {
      if (estado.local && estado.local[lid] === true) idsDe(l.libera_forja).forEach(x => out.add(x));
    }
    for (const { id, obj: m } of missoes || []) {
      const status = (estado.missao && estado.missao[id]) || m.status || '';
      if (/conclu/i.test(status)) idsDe(m.libera_forja).forEach(x => out.add(x));
    }
    return Array.from(out).sort();
  }

  // ---------- Rede ----------

  const S = {
    aventura: null,
    status: 'desligado',   // desligado | sincronizando | ok | offline | erro
    quando: null,          // Date da última sincronização bem-sucedida
    aoAplicar: null,       // callback do app.js para redesenhar após receber da nuvem
    timer: 0,
  };

  const ls = () => window.localStorage;
  const senha = () => { try { return ls().getItem(K_SENHA) || ''; } catch (_) { return ''; } };
  const meta = () => lerJson(ls(), kMeta(S.aventura.id), { sha: null, sujo: false });
  const gravarMeta = m => { try { ls().setItem(kMeta(S.aventura.id), JSON.stringify(m)); } catch (_) {} };
  const toast = (t, ms) => { if (window.mostrarToast) window.mostrarToast(t, ms); };

  function mudarStatus(st) {
    S.status = st;
    if (st === 'ok') S.quando = new Date();
    document.dispatchEvent(new CustomEvent('escudo:sync', { detail: { status: st } }));
  }

  async function pedir(metodo, corpo) {
    const r = await fetch(URL_SYNC + '/escudo/' + encodeURIComponent(S.aventura.id), {
      method: metodo,
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-Senha': encodeURIComponent(senha()) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    let d = null;
    try { d = await r.json(); } catch (_) {}
    return { st: r.status, d };
  }

  function senhaRecusada() {
    try { ls().removeItem(K_SENHA); } catch (_) {}
    mudarStatus('desligado');
    toast('Senha do Mestre recusada. Conecte de novo em Mais → Sincronização.', 5000);
  }

  function aplicarRemoto(doc, sha) {
    aplicarEstado(ls(), S.aventura.id, doc ? doc.estado : null);
    gravarMeta({ sha, sujo: false });
    mudarStatus('ok');
    if (S.aoAplicar) S.aoAplicar();
  }

  // Conflito: a nuvem mudou desde a última sincronização deste aparelho e
  // este aparelho também tem alterações. Uma das duas versões fica.
  async function resolverConflito(remoto) {
    const manterLocal = window.confirm(
      'O estado desta aventura foi alterado em outro aparelho.\n\n' +
      'OK: manter o deste aparelho (substitui o da nuvem).\n' +
      'Cancelar: usar o da nuvem (descarta as alterações deste aparelho).');
    if (manterLocal) { gravarMeta({ sha: remoto.sha, sujo: true }); return enviar(); }
    aplicarRemoto(remoto.doc, remoto.sha);
  }

  async function enviar() {
    if (!S.aventura || !senha()) return;
    clearTimeout(S.timer);
    mudarStatus('sincronizando');
    const estado = coletarEstado(ls(), S.aventura.id);
    const forja = calcularForja(S.aventura, estado, window.Renderers._.listasComId(S.aventura).missoes);
    const m = meta();
    try {
      const r = await pedir('PUT', { sha: m.sha, estado, forja });
      if (r.st === 200) { gravarMeta({ sha: r.d.sha, sujo: false }); mudarStatus('ok'); return; }
      if (r.st === 401) return senhaRecusada();
      if (r.st === 409) {
        const g = await pedir('GET');
        if (g.st === 200) return resolverConflito(g.d);
      }
      mudarStatus('erro');
    } catch (_) {
      mudarStatus('offline');
    }
  }

  // Busca a versão da nuvem. Sem alterações locais pendentes, ela vence;
  // com alterações, envia se a nuvem não mudou ou pergunta se mudou.
  async function puxar() {
    if (!S.aventura || !senha()) { mudarStatus('desligado'); return; }
    mudarStatus('sincronizando');
    try {
      const g = await pedir('GET');
      if (g.st === 401) return senhaRecusada();
      if (g.st !== 200) { mudarStatus('erro'); return; }
      const m = meta();
      if (!g.d.doc) {
        // Nada na nuvem ainda: o primeiro aparelho a conectar sobe o que tem.
        gravarMeta({ sha: null, sujo: true });
        return enviar();
      }
      if (!m.sujo) {
        if (g.d.sha !== m.sha) aplicarRemoto(g.d.doc, g.d.sha);
        else mudarStatus('ok');
        return;
      }
      if (g.d.sha === m.sha) return enviar();
      return resolverConflito(g.d);
    } catch (_) {
      mudarStatus('offline');
    }
  }

  // ---------- API usada pelo app.js ----------

  // Chamada a cada alteração de estado da sessão (missão, local, PV, combate, notas).
  function alterou() {
    if (!S.aventura) return;
    gravarMeta(Object.assign(meta(), { sujo: true }));
    if (!senha()) return;
    clearTimeout(S.timer);
    S.timer = setTimeout(enviar, 1500);
  }

  // Liga a aventura aberta. Espera a nuvem por no máximo `espera` ms para a
  // primeira tela já sair atualizada; se demorar, segue e redesenha depois.
  function iniciar(aventura, aoAplicar, espera) {
    S.aventura = aventura;
    S.aoAplicar = aoAplicar;
    window.addEventListener('online', () => { if (meta().sujo) enviar(); else puxar(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') puxar();
      else if (meta().sujo && senha()) enviar();
    });
    if (!senha()) { mudarStatus('desligado'); return Promise.resolve(); }
    return Promise.race([puxar(), new Promise(r => setTimeout(r, espera || 3000))]);
  }

  function conectar() {
    const s = window.prompt('Senha do Mestre (a mesma configurada no Worker como SENHA_MESTRE).\nFica salva só neste aparelho.');
    if (!s || !s.trim()) return;
    try { ls().setItem(K_SENHA, s.trim()); } catch (_) {}
    puxar();
  }

  function desconectar() {
    if (!window.confirm('Desligar a sincronização neste aparelho? O estado da sessão continua salvo aqui.')) return;
    try { ls().removeItem(K_SENHA); } catch (_) {}
    mudarStatus('desligado');
  }

  function descricao() {
    const hora = S.quando ? S.quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
    return {
      desligado: 'Desligada: o estado fica só neste aparelho.',
      sincronizando: 'Sincronizando…',
      ok: 'Em dia com a nuvem' + (hora ? ' (' + hora + ')' : '') + '.',
      offline: 'Sem conexão: as alterações sobem quando a rede voltar.',
      erro: 'Erro ao sincronizar; as alterações continuam neste aparelho.',
    }[S.status] || '';
  }

  function forjaAtual() {
    if (!S.aventura) return [];
    return calcularForja(S.aventura, coletarEstado(ls(), S.aventura.id), window.Renderers._.listasComId(S.aventura).missoes);
  }

  window.EscudoSync = {
    iniciar, alterou, conectar, desconectar, puxar, descricao, forjaAtual,
    ligado: () => !!senha(),
    status: () => S.status,
    _: { coletarEstado, aplicarEstado, calcularForja },
  };
})();
