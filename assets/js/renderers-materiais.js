// Escudo do Mestre — Renderizadores: Materiais de Região (forrageio e biomas)
(function () {
  'use strict';

  const escHtml = window.escHtml;
  const { paginaDetalhe, cabecalhoDetalhe, tituloSecao, campo, listaVerbetes, dicParaArray, vazio } = window.Renderers._;
  const parseLinks = window.Renderers.parseLinks;

  const NOME_FERRAMENTA = { ferreiro: 'Ferreiro', herbalismo: 'Herbalismo', cozinheiro: 'Cozinha' };
  const ICONE_PADRAO = { regra: '\u{1F9ED}', bioma: '\u{1F33F}' };

  const ferramentasTxt = m => (m.ferramentas || []).map(f => NOME_FERRAMENTA[f] || f).join(', ');

  function cardMaterial(m) {
    const icone = m.icone || ICONE_PADRAO[m.grupo] || ICONE_PADRAO.bioma;
    return `
      <li>
        <button type="button" class="open-detail verbete"
                data-tipo="materiais" data-id="${escHtml(m.id)}">
          <span class="verbete-icone" aria-hidden="true">${escHtml(icone)}</span>
          <span class="verbete-corpo">
            <span class="verbete-nome">${escHtml(m.nome)}</span>
            <span class="verbete-sub sala-resumo">${escHtml(m.resumo || '')}</span>
          </span>
          <span class="verbete-seta" aria-hidden="true"></span>
        </button>
      </li>`;
  }

  function listaMateriais(aventura) {
    const itens = dicParaArray(aventura.materiais);
    if (!itens.length) {
      return vazio(aventura.erros && aventura.erros.materiais
        ? 'Não foi possível carregar os materiais de região. Verifique sua conexão e recarregue a página.'
        : 'Nenhum material de região cadastrado.');
    }
    const regras = itens.filter(m => m.grupo === 'regra');
    const biomas = itens.filter(m => m.grupo !== 'regra');
    return `
      ${regras.length ? `<p class="rotulo-secao mb-2">Regras</p>${listaVerbetes(regras.map(cardMaterial).join(''))}` : ''}
      ${biomas.length ? `<p class="rotulo-secao mb-2 mt-4">Biomas: role 1d6 ou escolha o material</p>${listaVerbetes(biomas.map(cardMaterial).join(''))}` : ''}`;
  }

  function detalheRegra(aventura, m) {
    const regras = (m.regras || []).map(r => `
      <p class="texto-livro"><span class="acao-nome">${escHtml(r.nome)}.</span> ${parseLinks(r.descricao, aventura)}</p>`).join('');
    return `
      ${tituloSecao('Regras', 'sec-regras')}
      ${regras || '<p class="ajuda">Sem regras detalhadas.</p>'}
      ${m.nota_dm ? campo('Nota do Mestre', escHtml(m.nota_dm), 'mestre') : ''}`;
  }

  function detalheBioma(aventura, m) {
    const linhas = (m.materiais || []).map((it, i) => {
      const ferr = ferramentasTxt(it);
      return `
      <p class="texto-livro"><span class="acao-nome">${i + 1}. ${escHtml(it.nome)}.</span>${ferr ? ` <em>${escHtml(ferr)}.</em>` : ''} ${parseLinks(it.nota || '', aventura)}</p>`;
    }).join('');
    return `
      ${m.teste ? campo('Teste de forrageio', escHtml(m.teste), 'arcano') : ''}
      ${tituloSecao('Materiais do bioma', 'sec-materiais')}
      <p class="ajuda">Cada porção abate 5% do custo de matéria-prima. Role ${parseLinks('1d' + (m.materiais || []).length, aventura)} ou escolha.</p>
      ${linhas || '<p class="ajuda">Sem materiais cadastrados.</p>'}
      ${m.nota_dm ? campo('Nota do Mestre', escHtml(m.nota_dm), 'mestre') : ''}`;
  }

  function detalheMaterial(aventura, id) {
    const m = aventura.materiais && aventura.materiais[id];
    if (!m) return vazio('Material de região não encontrado.');
    const icone = m.icone || ICONE_PADRAO[m.grupo] || ICONE_PADRAO.bioma;
    const nome = `<span class="titulo-icone" aria-hidden="true">${escHtml(icone)}</span>${escHtml(m.nome)}`;
    const corpo = m.grupo === 'regra' ? detalheRegra(aventura, m) : detalheBioma(aventura, m);
    return paginaDetalhe(cabecalhoDetalhe(m.grupo === 'regra' ? 'Regra de crafting' : 'Materiais de região', m.nome, m.resumo, nome), corpo);
  }

  window.Renderers.listas.materiais = listaMateriais;
  window.Renderers.detalhes.materiais = detalheMaterial;
})();
