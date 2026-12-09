// Escudo do Mestre — Índice de busca, resultados, sugestões e exportação Markdown
(function () {
  'use strict';

  const { normalizar, resultadoDetalhe, textoPlano, listasComId, ocupantesDoLocal, resolverRef, locaisDe, salasDoLocal, ocupantesDaSala } = window.Renderers._;

  function construirIndice(aventura) {
    // Campos de texto livre podem conter marcadores de drill-down (npc:*, etc.);
    // tp() troca cada marcador pelo nome da entidade para busca e prévia.
    const tp = s => textoPlano(s, aventura);
    const idx = [];
    for (const [id, b] of Object.entries(aventura.bestiario || {}))
      idx.push({ tipo: 'bestiario', id, label: 'Monstro', nome: b.nome, sub: b.tipo_alinhamento,
        campos: [normalizar(b.nome), normalizar(b.tipo_alinhamento)] });
    for (const [id, n] of Object.entries(aventura.npcs || {}))
      idx.push({ tipo: 'npcs', id, label: 'NPC', nome: n.nome, sub: tp(n.papel || n.local),        campos: [normalizar(n.nome), normalizar(tp(n.papel)), normalizar(tp(n.local))] });
    for (const [id, i] of Object.entries(aventura.itens || {}))
      idx.push({ tipo: 'itens', id, label: 'Item', nome: i.nome, sub: i.tipo,
        campos: [normalizar(i.nome), normalizar(i.tipo), normalizar(tp(i.efeito))] });
    for (const [id, l] of Object.entries(aventura.locais || {})) {
      // quem está no local (nome + área), para achar "onde fica o goblin?"
      const ocupN = normalizar(ocupantesDoLocal(l).map(o => { const r = resolverRef(o.ref, aventura); return (r ? r.obj.nome : '') + ' ' + o.area; }).join(' '));
      idx.push({ tipo: 'locais', id, label: 'Local', nome: l.nome, sub: l.tipo, ocupN,
        campos: [normalizar(l.nome), normalizar(l.tipo), normalizar(tp(l.resumo)), ocupN] });
    }
    for (const lid of Object.keys(aventura.locais || {})) {
      const l = aventura.locais[lid];
      salasDoLocal(aventura, lid).forEach(({ id, area, rotulo }) => {
        const ocup = ocupantesDaSala(l, rotulo).map(e => { const r = resolverRef(e.ref, aventura); return r ? r.obj.nome : ''; }).join(' ');
        idx.push({ tipo: 'sala', id, label: 'Sala', nome: rotulo || 'Área', sub: l.nome, codigoN: normalizar(area.codigo || ''), ocupN: normalizar(ocup),
          campos: [normalizar(rotulo), normalizar(tp(area.texto)), normalizar(tp(area.tesouro)), normalizar(tp(area.armadilha)), normalizar(ocup)] });
      });
    }
    listasComId(aventura).missoes.forEach(({ id, obj: m }) =>
      idx.push({ tipo: 'missoes', id, label: 'Missão', nome: m.titulo, sub: tp(m.localizacao),
        campos: [normalizar(m.titulo), normalizar(tp(m.objetivo)), normalizar(tp(m.localizacao))] }));
    listasComId(aventura).ganchos.forEach(({ id, obj: g }) => {
      const texto = tp(typeof g === 'object' ? g.texto : g);
      const fonte = tp(typeof g === 'object' ? g.fonte : '');
      idx.push({ tipo: 'ganchos', id, label: 'Gancho', nome: fonte || 'Gancho',
        sub: (texto || '').slice(0, 70), campos: [normalizar(texto), normalizar(fonte)] });
    });
    (aventura.guia || []).forEach(g =>
      idx.push({ tipo: 'guia', id: g.id, label: 'Guia', nome: g.titulo, sub: tp(g.resumo),
        campos: [normalizar(g.titulo), normalizar(tp(g.resumo)), normalizar(tp(Array.isArray(g.texto) ? g.texto.join(' ') : g.texto))] }));
    // Capítulos do livro da aventura (renderers-livro.js é opcional aqui —
    // os testes carregam a busca sem ele).
    const livroDe = window.Renderers._.livroDe;
    const livro = livroDe ? livroDe(aventura) : null;
    if (livro) {
      const mdTxt = window.Renderers._.mdParaTexto;
      livro.capitulos.forEach(c =>
        idx.push({ tipo: 'livro', id: c.id, label: 'Livro', nome: c.titulo, sub: livro.titulo,
          campos: [normalizar(c.titulo), normalizar(mdTxt(c.md, aventura))] }));
    }
    for (const [id, c] of Object.entries(aventura.condicoes || {}))
      idx.push({ tipo: 'condicoes', id, label: 'Condição', nome: c.nome, sub: c.resumo,
        campos: [normalizar(c.nome), normalizar(c.resumo)] });
    for (const [id, e] of Object.entries(aventura.eventos || {}))
      idx.push({ tipo: 'eventos', id, label: 'Evento', nome: e.nome, sub: e.narrativa,
        campos: [normalizar(e.nome), normalizar(e.narrativa)] });
    for (const [id, m] of Object.entries(aventura.materiais || {})) {
      const lista = (m.materiais || []).map(x => x.nome).join(' ');
      idx.push({ tipo: 'materiais', id, label: 'Materiais de região', nome: m.nome, sub: m.resumo,
        campos: [normalizar(m.nome), normalizar(m.resumo), normalizar(lista)] });
    }
    // Campos usados só no ranking: nome e código normalizados.
    idx.forEach(e => { e.nomeN = normalizar(e.nome || ''); if (e.codigoN == null) e.codigoN = ''; });
    return idx;
  }

  // Relevância de uma entrada para a consulta q (já normalizada):
  // 4 nome/código exato · 3 começa com (ou palavra do nome começa com) · 2 nome contém · 1.5 ocupantes · 1 outros campos · 0 nada.
  function pontuar(e, q) {
    if (!q) return 0;
    const nome = e.nomeN || '', cod = e.codigoN || '';
    if (nome === q || (cod && cod === q)) return 4;
    if (nome.startsWith(q) || (cod && cod.startsWith(q)) || nome.split(/[^a-z0-9]+/).some(w => w.startsWith(q))) return 3;
    if (nome.includes(q)) return 2;
    if (e.ocupN && e.ocupN.includes(q)) return 1.5;
    return e.campos.some(c => c.includes(q)) ? 1 : 0;
  }

  function sugestoesFoco(aventura) {
    // Salas fixadas/recentes têm prioridade sobre o acesso rápido genérico.
    const faixa = window.Renderers._.faixaSalas ? window.Renderers._.faixaSalas(aventura) : '';
    if (faixa) return faixa;
    const grupos = [
      { chave: 'bestiario', tipo: 'bestiario', label: 'Monstro', getSub: b => b.tipo_alinhamento },
      { chave: 'npcs',      tipo: 'npcs',      label: 'NPC',     getSub: n => n.papel || n.local },
      { chave: 'locais',    tipo: 'locais',    label: 'Local',   getSub: l => l.tipo },
    ];
    const res = [];
    for (const g of grupos)
      for (const [id, obj] of Object.entries(aventura[g.chave] || {}).slice(0, 3))
        res.push(resultadoDetalhe(g.tipo, id, obj.nome, g.label, g.getSub(obj)));
    if (!res.length) return '';
    return `<p class="rotulo-secao mb-2">Acesso rápido</p>
      <ul class="lista-verbetes fade-in">${res.join('')}</ul>`;
  }

  const PLURAL = { Sala: 'Salas', Local: 'Locais', NPC: 'NPCs', Monstro: 'Monstros', Item: 'Itens', 'Missão': 'Missões',
    Gancho: 'Ganchos', Guia: 'Guias', 'Condição': 'Condições', Evento: 'Eventos', 'Materiais de região': 'Materiais' };

  // Chips de filtro por tipo: só com 2+ tipos nos resultados.
  function chipsFiltro(pontuados, ativo) {
    const por = new Map();
    for (const { e } of pontuados) {
      const g = por.get(e.tipo) || { label: e.label, n: 0 };
      g.n++; por.set(e.tipo, g);
    }
    if (por.size < 2) return '';
    const chip = (tipo, rotulo, ativoAgora) =>
      `<button type="button" class="chip-filtro" data-filtro-tipo="${window.escHtml(tipo)}" aria-pressed="${ativoAgora}">${window.escHtml(rotulo)}</button>`;
    return `<div class="chips-filtro">${chip('', 'Todos ' + pontuados.length, !ativo)}${
      [...por].map(([tipo, g]) => chip(tipo, (PLURAL[g.label] || g.label) + ' ' + g.n, ativo === tipo)).join('')}</div>`;
  }

  // filtroTipo (opcional): mostra só esse tipo; se ele não existe nos resultados, mostra todos.
  function resultadosBusca(aventura, indice, query, filtroTipo) {
    const q = normalizar(query);
    if (!q) return '';
    const pontuados = indice
      .map((e, i) => ({ e, i, p: pontuar(e, q) }))
      .filter(x => x.p > 0)
      .sort((a, b) => b.p - a.p || a.i - b.i);
    if (!pontuados.length) {
      return `<div class="text-center text-zinc-600 mt-16">
        <div class="text-4xl mb-3">🔍</div>
        <p class="text-sm">Nada encontrado para "${window.escHtml(query)}".</p>
      </div>`;
    }
    const ativo = filtroTipo && pontuados.some(x => x.e.tipo === filtroTipo) ? filtroTipo : null;
    const mostrados = ativo ? pontuados.filter(x => x.e.tipo === ativo) : pontuados;
    const res = mostrados.map(({ e }) => resultadoDetalhe(e.tipo, e.id, e.nome, e.label, e.sub));
    return `${chipsFiltro(pontuados, ativo)}<p class="rotulo-secao mb-2">${res.length} resultado(s)</p>
      <ul class="lista-verbetes fade-in">${res.join('')}</ul>`;
  }

  function exportarMarkdown(aventura) {
    const md = [];
    const sep = () => md.push('');
    // Sem tp(), o .md exportado sairia com marcadores crus (ex.: "npc:sildar").
    const tp = s => textoPlano(s, aventura);

    md.push(`# ${aventura.titulo || 'Aventura'}`);
    if (aventura.nivel_recomendado) md.push(`**Níveis:** ${aventura.nivel_recomendado}`);
    if (aventura.cenario) md.push(`**Cenário:** ${aventura.cenario}`);
    sep();

    const ganchos = aventura.ganchos || [];
    if (ganchos.length) {
      md.push('## Ganchos');
      ganchos.forEach(g => {
        const fonte = tp(typeof g === 'object' ? g.fonte : null);
        const texto = tp(typeof g === 'object' ? g.texto : g);
        if (fonte) md.push(`**${fonte}**`);
        md.push(texto || ''); sep();
      });
    }

    if ((aventura.missoes || []).length) {
      md.push('## Missões');
      aventura.missoes.forEach(m => {
        md.push(`### ${m.titulo} [${m.status || '—'}]`);
        if (m.localizacao) md.push(`*${tp(m.localizacao)}*`);
        if (m.objetivo) { sep(); md.push(tp(m.objetivo)); }
        if (m.recompensa) md.push(`**Recompensa:** ${tp(m.recompensa)}`);
        if (m.notas_dm) md.push(`> 🗒 ${tp(m.notas_dm)}`);
        sep();
      });
    }

    if ((aventura.guia || []).length) {
      md.push('## Guia');
      aventura.guia.forEach(g => {
        md.push(`### ${g.titulo}`);
        md.push(tp(Array.isArray(g.texto) ? g.texto.join('\n\n') : g.texto));
        sep();
      });
    }

    const locais = Object.values(aventura.locais || {});
    if (locais.length) {
      md.push('## Locais');
      locais.forEach(l => {
        md.push(`### ${l.nome}`);
        if (l.tipo) md.push(`*${l.tipo}*`);
        if (l.resumo) { sep(); md.push(tp(l.resumo)); }
        const ocup = ocupantesDoLocal(l).map(o => {
          const r = resolverRef(o.ref, aventura);
          if (!r) return null;
          const q = o.qtd == null || o.qtd === '' ? '' : ` ×${o.qtd}`;
          return `- ${o.area ? o.area + ': ' : ''}${r.obj.nome}${q}${o.nota ? ' — ' + o.nota : ''}`;
        }).filter(Boolean);
        if (ocup.length) { sep(); md.push('**Quem está aqui:**'); md.push(...ocup); sep(); }
        if ((l.areas || []).length) {
          sep(); md.push('**Áreas:**');
          l.areas.forEach(a => {
            md.push(`- **${[a.codigo, a.nome].filter(Boolean).join(' — ')}:** ${tp(a.texto || '')}${a.armadilha ? ' *Armadilha:* ' + tp(a.armadilha) : ''}${a.tesouro ? ' *Tesouro:* ' + tp(a.tesouro) : ''}`);
          });
          sep();
        }
        if (l.perigos) md.push(`**Perigos:** ${tp(l.perigos)}`);
        if (l.tesouro) md.push(`**Tesouro:** ${tp(l.tesouro)}`);
        if (l.conexoes) md.push(`**Conexões:** ${tp(l.conexoes)}`);
        sep();
      });
    }

    const npcs = Object.values(aventura.npcs || {});
    if (npcs.length) {
      md.push('## NPCs');
      npcs.forEach(n => {
        md.push(`### ${n.nome}`);
        if (n.papel) md.push(`*${tp(n.papel)}*`);
        if (n.local) md.push(`**Local:** ${tp(n.local)}`);
        if (n.descricao) { sep(); md.push(tp(n.descricao)); }
        if (n.motivacao) md.push(`**Motivação:** ${tp(n.motivacao)}`);
        if (n.segredos) md.push(`**Segredos:** ${tp(n.segredos)}`);
        if (n.interacao) md.push(`**Interação:** ${tp(n.interacao)}`);
        sep();
      });
    }

    const bestiario = Object.values(aventura.bestiario || {});
    if (bestiario.length) {
      md.push('## Bestiário');
      bestiario.forEach(b => {
        md.push(`### ${b.nome}`);
        md.push(`*${b.tipo_alinhamento || ''}*`);
        const stats = [];
        if (b.ca != null) stats.push(`CA ${b.ca}`);
        if (b.pv != null) stats.push(`PV ${b.pv}`);
        if (b.nd != null) stats.push(`ND ${b.nd}`);
        if (stats.length) md.push(stats.join(' · '));
        sep();
      });
    }

    const itens = Object.values(aventura.itens || {});
    if (itens.length) {
      md.push('## Itens');
      itens.forEach(i => {
        md.push(`### ${i.nome}`);
        if (i.tipo) md.push(`*${i.tipo}*`);
        if (i.efeito) { sep(); md.push(tp(i.efeito)); }
        sep();
      });
    }

    const eventos = Object.values(aventura.eventos || {});
    if (eventos.length) {
      md.push('## Eventos de Estrada');
      eventos.forEach(e => {
        md.push(`### ${e.nome}`);
        if (e.narrativa) { sep(); md.push(e.narrativa); }
        if (e.teste) md.push(`**Teste:** ${e.teste}`);
        if (e.recompensa) md.push(`**Recompensa:** ${e.recompensa}`);
        if (e.risco) md.push(`**Risco:** ${e.risco}`);
        if (e.nota_dm) md.push(`> 🗒 ${e.nota_dm}`);
        sep();
      });
    }

    const materiais = Object.values(aventura.materiais || {});
    if (materiais.length) {
      md.push('## Materiais de Região');
      materiais.forEach(m => {
        md.push(`### ${m.nome}`);
        if (m.resumo) { sep(); md.push(m.resumo); }
        if (m.teste) md.push(`**Teste de forrageio:** ${m.teste}`);
        (m.regras || []).forEach(r => md.push(`- **${r.nome}.** ${r.descricao}`));
        (m.materiais || []).forEach((x, i) => md.push(`${i + 1}. **${x.nome}** (${(x.ferramentas || []).join(', ')}): ${x.nota || ''}`));
        if (m.nota_dm) md.push(`> 🗒 ${m.nota_dm}`);
        sep();
      });
    }

    return md.join('\n');
  }

  window.Renderers._.pontuarBusca = pontuar;
  window.Renderers.construirIndice = construirIndice;
  window.Renderers.resultadosBusca = resultadosBusca;
  window.Renderers.sugestoesFoco = sugestoesFoco;
  window.Renderers.exportarMarkdown = exportarMarkdown;
})();
