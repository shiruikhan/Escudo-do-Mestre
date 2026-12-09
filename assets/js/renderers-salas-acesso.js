// Escudo do Mestre — Salas: fixadas e recentes (acesso rápido)
//
// Estado só no aparelho (localStorage `escudo_salas_<idAventura>`), sem
// sincronização na nuvem. Qualquer falha de leitura/gravação vira "vazio".
(function () {
  'use strict';

  const MAX_RECENTES = 8;
  const chave = aventuraId => 'escudo_salas_' + aventuraId;
  const soTextos = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string') : []);

  function lerSalasAcesso(aventuraId) {
    try {
      const o = JSON.parse(localStorage.getItem(chave(aventuraId)));
      return { recentes: soTextos(o && o.recentes), fixadas: soTextos(o && o.fixadas) };
    } catch (_) { return { recentes: [], fixadas: [] }; }
  }

  function gravar(aventuraId, estado) {
    try { localStorage.setItem(chave(aventuraId), JSON.stringify(estado)); } catch (_) { /* sem armazenamento: segue sem salvar */ }
  }

  function registrarSalaRecente(aventuraId, salaId) {
    const est = lerSalasAcesso(aventuraId);
    est.recentes = [salaId].concat(est.recentes.filter(id => id !== salaId)).slice(0, MAX_RECENTES);
    gravar(aventuraId, est);
  }

  // Fixa ou desafixa; devolve true quando a sala ficou fixada.
  function alternarSalaFixada(aventuraId, salaId) {
    const est = lerSalasAcesso(aventuraId);
    const fixada = !est.fixadas.includes(salaId);
    est.fixadas = fixada ? est.fixadas.concat(salaId) : est.fixadas.filter(id => id !== salaId);
    gravar(aventuraId, est);
    return fixada;
  }

  function faixaSalas(aventura) {
    const { resolverSala } = window.Renderers._;
    const esc = window.escHtml;
    const est = lerSalasAcesso(aventura.id || '');
    const grupo = ids => ids.map(id => resolverSala(aventura, id)).filter(Boolean).map(r => {
      const l = aventura.locais[r.sala.lid];
      return `<li>
        <button type="button" class="open-detail verbete" data-tipo="sala" data-id="${esc(r.sala.id)}">
          <span class="verbete-corpo">
            <span class="verbete-nome">${esc(r.sala.rotulo || 'Área')}</span>
            <span class="verbete-sub">${esc(l ? l.nome : '')}</span>
          </span>
          <span class="verbete-seta" aria-hidden="true"></span>
        </button>
      </li>`;
    }).join('');
    const fixadas = grupo(est.fixadas);
    const recentes = grupo(est.recentes.filter(id => !est.fixadas.includes(id)));
    if (!fixadas && !recentes) return '';
    const bloco = (titulo, itens) => itens
      ? `<p class="rotulo-secao mb-2">${titulo}</p><ul class="lista-verbetes fade-in">${itens}</ul>` : '';
    return `<section class="faixa-salas">${bloco('Fixadas', fixadas)}${bloco('Recentes', recentes)}</section>`;
  }

  Object.assign(window.Renderers._, { lerSalasAcesso, registrarSalaRecente, alternarSalaFixada, faixaSalas });
})();
