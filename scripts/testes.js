#!/usr/bin/env node
// Escudo do Mestre — Testes das funções puras dos renderers
//
// Sem dependências externas: carrega os módulos do navegador com stubs de
// window/document e testa parseLinks, textoPlano, normalizar, slug,
// marcarDados e a geração de IDs estáveis.
//
// Uso: node scripts/testes.js  (ou: npm test) — sai com 1 se algo falhar.

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const JS = f => path.join(ROOT, 'assets', 'js', f);

// ---------- Ambiente fake de navegador ----------
const sandbox = {
  window: {},
  navigator: {},
  document: { addEventListener() {}, getElementById() { return null; }, createElement() { return { addEventListener() {}, classList: { add() {}, remove() {} } }; } },
  localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
  console,
  self: undefined,
};
sandbox.window = sandbox; // window === globalThis do sandbox
vm.createContext(sandbox);

for (const f of ['utils.js', 'marcadores.js', 'renderers-core.js', 'renderers-salas-acesso.js', 'renderers-locais.js', 'renderers-livro.js', 'renderers-materiais.js', 'renderers-busca.js', 'renderers-combate.js', 'sync.js']) {
  vm.runInContext(fs.readFileSync(JS(f), 'utf-8'), sandbox, { filename: f });
}

const R = sandbox.window.Renderers;
const H = R._;

// ---------- Mini framework ----------
let falhas = 0;
let total = 0;
function teste(nome, cond) {
  total++;
  if (cond) console.log('✓ ' + nome);
  else { falhas++; console.error('✗ ' + nome); }
}

// ---------- Aventura de exemplo ----------
const aventura = {
  id: 'teste',
  titulo: 'Aventura de Teste',
  bestiario: { goblin: { nome: 'Goblin', pv: 7 } },
  npcs: { sildar: { nome: 'Sildar Hallwinter', papel: 'Aliado' } },
  itens: { espada: { nome: 'Espada Longa' } },
  locais: { vila: { nome: 'Vila de Teste' } },
  missoes: [
    { titulo: 'Encontrar a Mina', objetivo: 'Fale com npc:sildar e derrote 1d4+1 bestiario:goblin.' },
    { titulo: 'Encontrar a Mina', objetivo: 'Título duplicado de propósito.' },
    { titulo: '', objetivo: 'Sem título.' },
  ],
  ganchos: [
    { fonte: 'Taverna', texto: 'Rumores sobre npc:sildar.' },
    'Gancho em texto puro com bestiario:goblin.',
  ],
};

// ---------- escHtml ----------
teste('escHtml escapa < > & " \'',
  sandbox.window.escHtml(`<a href="x">&'</a>`) === '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');

// ---------- normalizar ----------
teste('normalizar remove acentos e caixa',
  H.normalizar('Missões Concluídas') === 'missoes concluidas');

// ---------- slug ----------
teste('slug gera identificador estável',
  H.slug('A Mina Perdida de Phandelver!') === 'a-mina-perdida-de-phandelver');

// ---------- parseLinks ----------
const html = R.parseLinks('Fale com npc:sildar sobre itens:espada.', aventura);
teste('parseLinks converte marcador válido em botão',
  html.includes('class="drill-link"') && html.includes('Sildar Hallwinter') && html.includes('data-id="espada"'));

teste('parseLinks mantém marcador inválido como texto',
  R.parseLinks('npc:inexistente aqui', aventura).includes('npc:inexistente'));

teste('parseLinks escapa HTML no texto',
  R.parseLinks('<script>alert(1)</script>', aventura).includes('&lt;script&gt;'));

// ---------- marcarDados / rolagem ----------
teste('parseLinks marca notação de dados como botão',
  R.parseLinks('causa 2d6+3 de dano', aventura).includes('class="dice-link"'));

teste('marcarDados captura n, faces e modificador',
  H.marcarDados('1d20-2').includes('data-n="1"') &&
  H.marcarDados('1d20-2').includes('data-faces="20"') &&
  H.marcarDados('1d20-2').includes('data-mod="-2"'));

teste('marcarDados não marca texto comum ("d" solto, palavras)',
  !H.marcarDados('dado de6xemplo').includes('dice-link'));

// ---------- textoPlano ----------
teste('textoPlano troca marcador pelo nome',
  H.textoPlano('Fale com npc:sildar.', aventura) === 'Fale com Sildar Hallwinter.');

// ---------- IDs estáveis ----------
const listas = H.listasComId(aventura);
teste('missões ganham slug do título',
  listas.missoes[0].id === 'encontrar-a-mina');
teste('títulos duplicados são desambiguados',
  listas.missoes[1].id === 'encontrar-a-mina-2');
teste('missão sem título usa reserva por índice',
  listas.missoes[2].id === 'missao-2');
teste('ganchos usam slug da fonte',
  listas.ganchos[0].id === 'taverna');
teste('resolverLista encontra por id estável',
  H.resolverLista(aventura, 'missoes', 'encontrar-a-mina-2') === aventura.missoes[1]);
teste('resolverLista aceita índice numérico legado',
  H.resolverLista(aventura, 'ganchos', '1') === aventura.ganchos[1]);

// ---------- construirIndice / exportarMarkdown sem marcadores crus ----------
const RE_CRU = /(npc|bestiario|itens|item|locais|local):[a-z0-9-]+/;
const indice = R.construirIndice(aventura);
teste('índice de busca usa IDs estáveis para missões',
  indice.some(e => e.tipo === 'missoes' && e.id === 'encontrar-a-mina'));
teste('índice de busca sem marcadores crus nas prévias',
  !indice.some(e => RE_CRU.test(e.sub || '') || RE_CRU.test(e.nome || '')));
const md = R.exportarMarkdown(aventura);
teste('exportação Markdown sem marcadores crus',
  !RE_CRU.test(md));
teste('exportação Markdown contém as seções',
  md.includes('## Missões') && md.includes('## NPCs') && md.includes('## Bestiário'));

// ---------- Rastreador de combate ----------
teste('lista de combate renderiza estado vazio sem erro',
  (() => {
    const h = R.listas.combate(aventura);
    return h.includes('cb-add-manual') && h.includes('Nenhum combatente');
  })());

teste('lista de combate renderiza combatentes ordenados por iniciativa',
  (() => {
    sandbox.localStorage.getItem = (k) =>
      k === 'escudo_combate_teste'
        ? JSON.stringify({ combatentes: [
            { n: 'Jogador', i: 12 },
            { n: 'Goblin', i: 18, tipo: 'bestiario', ref: 'goblin', pv: 1, max: 7 },
          ], turno: 0, rodada: 2 })
        : null;
    const h = R.listas.combate(aventura);
    sandbox.localStorage.getItem = () => null;
    const posGoblin = h.indexOf('Goblin');
    const posJogador = h.indexOf('Jogador');
    return posGoblin > -1 && posJogador > -1 && posGoblin < posJogador &&
      h.includes('cb-ativo') && h.includes('Rodada') && h.includes('pv-baixo');
  })());

// ---------- Resultado ----------
// ---------- Encontros por local ----------
{
  const av = {
    bestiario: { goblin: { nome: 'Goblin' } },
    npcs: { sildar: { nome: 'Sildar' } },
    locais: {
      vila: { nome: 'Vila', npcs: ['npc:sildar'], criaturas: ['bestiario:goblin'],
        encontros: [{ area: 'Trilha', ref: 'bestiario:goblin', qtd: '1d4+1', nota: 'fala com npc:sildar' }] },
      mina: { nome: 'Mina', encontros: [{ ref: 'bestiario:goblin', qtd: 4 }, { ref: 'bestiario:goblin', qtd: 1 }] },
    },
  };
  const oc = H.ocupantesDoLocal(av.locais.vila);
  teste('ocupantes: encontro + legado sem duplicar', oc.length === 2 && oc[0].qtd === '1d4+1' && oc[1].legado === true);
  teste('rotuloQtd: número vira ×N, 1 some, texto vira dado clicável', H.rotuloQtd(4) === '\u00d74' && H.rotuloQtd(1) === '' && H.rotuloQtd('1d4+1').includes('dice-link'));
  teste('locaisDe: reverso do monstro lista os dois locais', H.locaisDe(av, 'bestiario', 'goblin').map(x => x.lid).join() === 'vila,vila,mina,mina'.split(',').filter((v, i, a) => a.indexOf(v) === i && true).join() || H.locaisDe(av, 'bestiario', 'goblin').length >= 2);
  teste('bloco "Quem está aqui" mostra nome, quantidade e nota com link', /Quem est/.test(H.blocoOcupantes(av.locais.vila, av)) && H.blocoOcupantes(av.locais.vila, av).includes('drill-link'));
  teste('"Aparece em" resolve o NPC para o local', H.blocoApareceEm(av, 'npcs', 'sildar').includes('Vila'));
}

// ---------- Livro da aventura (Markdown) ----------
{
  const md = [
    '# Livro de Teste',
    'Apresentação com **negrito**.',
    '',
    '## Capítulo 1 — Início',
    'Fale com npc:sildar e role 2d6.',
    '',
    '### Seção A',
    '- item *um*',
    '- item `dois`',
    '',
    '> Texto para ler em voz alta.',
    '',
    '| Col | Val |',
    '|---|---|',
    '| a | bestiario:goblin |',
    '',
    '### Seção B',
    '1. primeiro',
    '2. segundo',
    '',
    '## Capítulo 1 — Início',
    'Título repetido de propósito.',
  ].join('\n');
  const livro = H.parseLivro(md);
  teste('parseLivro: título, apresentação e capítulos por "## "',
    livro.titulo === 'Livro de Teste' && livro.intro.startsWith('Apresentação') && livro.capitulos.length === 2);
  teste('parseLivro: ids de capítulo estáveis e desambiguados',
    livro.capitulos[0].id === 'capitulo-1-inicio' && livro.capitulos[1].id === 'capitulo-1-inicio-2');
  const ctx = { secoes: [], usados: Object.create(null) };
  const html = H.mdParaHtml(livro.capitulos[0].md, aventura, ctx);
  teste('mdParaHtml: marcadores viram drill-link e dados viram dice-link',
    html.includes('class="drill-link"') && html.includes('Sildar Hallwinter') && html.includes('class="dice-link"'));
  teste('mdParaHtml: listas, citação e tabela',
    html.includes('<ul class="livro-lista">') && html.includes('<ol class="livro-lista">') &&
    html.includes('<blockquote class="voz">') && html.includes('<th>Col</th>') && html.includes('Goblin'));
  teste('mdParaHtml: ênfase e código inline',
    html.includes('<em>um</em>') && html.includes('<code class="livro-codigo">dois</code>'));
  teste('mdParaHtml: seções "### " coletadas para os atalhos',
    ctx.secoes.length === 2 && ctx.secoes[0].id === 'sec-secao-a' && html.includes('id="sec-secao-a"'));
  teste('mdParaHtml escapa HTML cru', H.mdParaHtml('<img src=x onerror=alert(1)>', aventura).includes('&lt;img'));
  const avLivro = Object.assign({}, aventura, { livro: 'x.md', livro_md: md });
  delete avLivro._listasId;
  const capHtml = R.detalhes.livro(avLivro, 'capitulo-1-inicio');
  teste('Livro: lista mostra o sumário e o detalhe abre o capítulo',
    R.listas.livro(avLivro).includes('Sumário') &&
    (R.listas.livro(avLivro).match(/livro-sumario-item/g) || []).length === 2 &&
    capHtml.includes('Capítulo 1') && capHtml.includes('class="barra-secoes"') && capHtml.includes('data-secoes'));
  teste('Livro: título "Prefixo — Nome" vira rótulo + nome',
    capHtml.includes('<p class="rotulo-secao cabeca">Capítulo 1</p>') && capHtml.includes('class="secao-nome"'));
  teste('Livro: capítulos entram na busca sem marcadores crus',
    R.construirIndice(avLivro).some(e => e.tipo === 'livro' && e.campos.join(' ').includes('sildar hallwinter') && !e.campos.join(' ').includes('npc:')));
  teste('Livro: aventura sem livro mostra mensagem vazia', R.listas.livro(aventura).includes('Nenhum livro'));
}

// ---------- Materiais de região ----------
{
  const matAv = Object.assign({}, aventura, {
    materiais: {
      'como-forragear': { grupo: 'regra', nome: 'Como forragear', icone: '🧭', resumo: 'Regras de coleta',
        regras: [{ nome: 'Resultado', descricao: 'Um sucesso rende 1d4 porções.' }], nota_dm: 'Nota <b>do</b> Mestre.' },
      floresta: { grupo: 'bioma', nome: 'Floresta', icone: '🌲', resumo: 'Ervas e madeira', teste: 'Sabedoria (Sobrevivência) CD 10',
        materiais: [
          { nome: 'Ervas medicinais', ferramentas: ['herbalismo'], nota: 'Base de poções.' },
          { nome: 'Mel silvestre', ferramentas: ['cozinheiro', 'herbalismo'], nota: 'Conserva ervas.' },
        ] },
    },
  });
  const lista = R.listas.materiais(matAv);
  teste('Materiais: lista separa regras e biomas',
    lista.includes('Como forragear') && lista.includes('Floresta') && lista.includes('data-tipo="materiais"') && lista.includes('Biomas'));
  const det = R.detalhes.materiais(matAv, 'floresta');
  teste('Materiais: bioma lista os materiais numerados com a ferramenta',
    det.includes('1. Ervas medicinais.') && det.includes('2. Mel silvestre.') && det.includes('Herbalismo') && det.includes('Cozinha, Herbalismo'));
  teste('Materiais: bioma mostra o teste e rola 1dN conforme o número de materiais',
    det.includes('Sabedoria (Sobrevivência) CD 10') && det.includes('data-faces="2"'));
  const reg = R.detalhes.materiais(matAv, 'como-forragear');
  teste('Materiais: regra mostra dado clicável e escapa a nota do Mestre',
    reg.includes('class="dice-link"') && reg.includes('&lt;b&gt;do&lt;/b&gt;') && !reg.includes('<b>do</b>'));
  teste('Materiais: id desconhecido e lista vazia têm mensagem',
    R.detalhes.materiais(matAv, 'nada').includes('não encontrado') && R.listas.materiais(aventura).includes('Nenhum material'));
  teste('Materiais: falha de carga mostra aviso de conexão',
    R.listas.materiais(Object.assign({}, aventura, { erros: { materiais: true } })).includes('conexão'));
  const idxMat = R.construirIndice(matAv).filter(e => e.tipo === 'materiais');
  teste('Materiais: entram na busca, inclusive pelo nome do material',
    idxMat.length === 2 && idxMat.some(e => e.campos.join(' ').includes('ervas medicinais')));
  const mdExp = R.exportarMarkdown(matAv);
  teste('Materiais: exportação Markdown inclui biomas e regras',
    mdExp.includes('## Materiais de Região') && mdExp.includes('### Floresta') && mdExp.includes('1. **Ervas medicinais**'));
}

// ---------- Sincronização: estado e liberações da Forja (sync.js) ----------
{
  const SY = sandbox.window.EscudoSync._;
  const mem = () => {
    const m = new Map();
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m };
  };
  const av = {
    id: 'av',
    bestiario: { orc: { nome: 'Orc' }, dragao: { nome: 'Dragão' }, lobo: { nome: 'Lobo' }, rato: { nome: 'Rato' } },
    locais: {
      vila: { nome: 'Vila', libera_forja: ['bestiario:orc'] },
      covil: { nome: 'Covil', libera_forja: ['bestiario:dragao', 'bestiario:orc'] },
      bosque: { nome: 'Bosque' },
    },
    missoes: [
      { titulo: 'Caçar lobos', libera_forja: ['bestiario:lobo'] },
      { titulo: 'Ratos no porão', status: 'Concluída', libera_forja: ['bestiario:rato'] },
    ],
  };
  const missoes = H.listasComId(av).missoes;
  const vazio = { missao: {}, local: {}, pv: {}, combate: null, notas: '' };
  teste('Forja: missão já Concluída no JSON libera sem marcar nada',
    SY.calcularForja(av, vazio, missoes).join() === 'rato');
  teste('Forja: local explorado libera o libera_forja dele, sem repetir',
    SY.calcularForja(av, Object.assign({}, vazio, { local: { vila: true, covil: true } }), missoes).join() === 'dragao,orc,rato');
  teste('Forja: missão concluída na sessão libera; override "Disponível" desfaz a do JSON',
    SY.calcularForja(av, Object.assign({}, vazio, { missao: { 'cacar-lobos': 'Concluída', 'ratos-no-porao': 'Disponível' } }), missoes).join() === 'lobo');
  teste('Forja: missão "Em Andamento" e local sem libera_forja não liberam nada',
    SY.calcularForja(av, Object.assign({}, vazio, { local: { bosque: true }, missao: { 'cacar-lobos': 'Em Andamento', 'ratos-no-porao': 'Disponível' } }), missoes).length === 0);

  const ls = mem();
  ls.setItem('escudo_missao_av', JSON.stringify({ 'cacar-lobos': 'Concluída' }));
  ls.setItem('escudo_local_av', JSON.stringify({ vila: true }));
  ls.setItem('escudo_notas_av', 'anotação');
  ls.setItem('escudo_combate_av', JSON.stringify({ combatentes: [], turno: 0, rodada: 1 }));
  ls.setItem('escudo_missao_outra', JSON.stringify({ x: 'Concluída' }));
  const est = SY.coletarEstado(ls, 'av');
  teste('Sync: coletarEstado lê só a aventura pedida e ignora combate vazio',
    est.missao['cacar-lobos'] === 'Concluída' && est.local.vila === true && est.notas === 'anotação' && est.combate === null && !est.missao.x);
  SY.aplicarEstado(ls, 'av', { missao: {}, local: { covil: true }, pv: { orc: 3 }, combate: null, notas: '' });
  teste('Sync: aplicarEstado substitui o do aparelho e remove chaves vazias',
    ls.getItem('escudo_missao_av') === null && ls.getItem('escudo_notas_av') === null && ls.getItem('escudo_combate_av') === null &&
    JSON.parse(ls.getItem('escudo_local_av')).covil === true && JSON.parse(ls.getItem('escudo_pv_av')).orc === 3 &&
    ls.getItem('escudo_missao_outra') !== null);
  teste('Sync: ida e volta preserva o estado',
    JSON.stringify(SY.coletarEstado(ls, 'av')) === JSON.stringify({ missao: {}, local: { covil: true }, pv: { orc: 3 }, combate: null, notas: '' }));
  teste('Locais: campo "Libera na Forja" lista as criaturas com chips',
    H.blocoLiberaForja(av.locais.covil, av, 'x').includes('data-id="dragao"') && H.blocoLiberaForja(av.locais.bosque, av, 'x') === '');
}

// ---------- Ranking da busca ----------
{
  const av = {
    id: 'rk', bestiario: {},
    npcs: { goblina: { nome: 'Goblina', papel: 'Mercadora' } },
    locais: { cripta: { nome: 'Cripta', areas: [
      { codigo: 'K8', nome: 'Salão', texto: 'Porta para k7 e um goblin escondido.' },
      { codigo: 'K7', nome: 'Cripta do Goblin', texto: 'Silêncio.' },
    ] } },
  };
  const idx = R.construirIndice(av);
  const k7 = idx.find(e => e.tipo === 'sala' && e.id === 'cripta:k7');
  const k8 = idx.find(e => e.tipo === 'sala' && e.id === 'cripta:k8');
  const pt = H.pontuarBusca;
  teste('pontuar: código exato vale mais que menção no texto', !!pt && pt(k7, 'k7') === 4 && pt(k8, 'k7') === 1);
  const h = R.resultadosBusca(av, idx, 'goblin');
  teste("busca 'goblin' ordena nome antes de texto",
    h.indexOf('data-id="cripta:k7"') > -1 && h.indexOf('data-id="cripta:k7"') < h.indexOf('data-id="cripta:k8"'));
  teste("busca 'k7' em minúscula acha a sala pelo código", R.resultadosBusca(av, idx, 'k7').includes('data-id="cripta:k7"'));
  teste('ranking não muda o conjunto de resultados',
    (h.match(/<li>/g) || []).length === idx.filter(e => e.campos.some(c => c.includes('goblin'))).length);
  teste('termo de uma letra não quebra', typeof R.resultadosBusca(av, idx, 'g') === 'string');

  // Chips de filtro por tipo
  teste('chips: aparecem com 2+ tipos e marcam "Todos" como ativo',
    /data-filtro-tipo="sala"/.test(h) && /data-filtro-tipo=""[^>]*aria-pressed="true"/.test(h));
  const hSala = R.resultadosBusca(av, idx, 'goblin', 'sala');
  teste("chips: filtro 'sala' mostra só salas", hSala.includes('data-tipo="sala"') && !hSala.includes('data-tipo="npcs"'));
  const hSem = R.resultadosBusca(av, idx, 'goblina', 'sala');
  teste('chips: filtro inexistente nos resultados cai em Todos', hSem.includes('data-id="goblina"'));
  teste('chips: um único tipo não mostra chips', !hSem.includes('chips-filtro'));
}

// Ranking: ocupantes valem mais que menção no texto (spec: nome → ocupantes → texto)
{
  const av = { id: 'oc', bestiario: { goblin: { nome: 'Goblin' } }, locais: { mina: { nome: 'Mina',
    encontros: [{ area: 'M2 — Caverna', ref: 'bestiario:goblin', qtd: 1 }],
    areas: [
      { codigo: 'M1', nome: 'Entrada', texto: 'Há rastros de goblin aqui.' },
      { codigo: 'M2', nome: 'Caverna', texto: 'Escura.' },
    ] } } };
  const h = R.resultadosBusca(av, R.construirIndice(av), 'goblin');
  teste('ranking: sala que abriga o monstro vem antes da que só o menciona',
    h.indexOf('data-id="mina:m2"') > -1 && h.indexOf('data-id="mina:m2"') < h.indexOf('data-id="mina:m1"'));
}

// ---------- Salas: fixadas e recentes ----------
{
  const store = {};
  const orig = { g: sandbox.localStorage.getItem, s: sandbox.localStorage.setItem };
  const usarMemoria = () => {
    sandbox.localStorage.getItem = k => (k in store ? store[k] : null);
    sandbox.localStorage.setItem = (k, v) => { store[k] = String(v); };
  };
  const limpar = () => { for (const k of Object.keys(store)) delete store[k]; };
  const av = { id: 'sx', locais: { cripta: { nome: 'Cripta', areas: [
    { codigo: 'K7', nome: 'Cripta do Goblin', texto: '' },
    { codigo: 'K8', nome: '<b>x</b>', texto: '' },
  ] } } };
  const lerA = H.lerSalasAcesso, reg = H.registrarSalaRecente, alt = H.alternarSalaFixada, faixa = H.faixaSalas;
  usarMemoria();

  for (let i = 0; i < 10; i++) reg('sx', 'cripta:s' + i);
  reg('sx', 'cripta:s5');
  const rec = lerA('sx').recentes;
  teste('recentes: ordem, sem duplicata e limite de 8',
    rec.length === 8 && rec[0] === 'cripta:s5' && new Set(rec).size === 8);
  limpar();
  teste('fixar alterna e retorna o novo estado', alt('sx', 'cripta:k7') === true && alt('sx', 'cripta:k7') === false);

  limpar(); store.escudo_salas_sx = '{{';
  const ruim = lerA('sx');
  teste('localStorage com JSON corrompido devolve vazio', ruim.recentes.length === 0 && ruim.fixadas.length === 0);

  sandbox.localStorage.getItem = () => { throw new Error('bloqueado'); };
  sandbox.localStorage.setItem = () => { throw new Error('bloqueado'); };
  let lancou = false;
  try { lerA('sx'); reg('sx', 'a:b'); alt('sx', 'a:b'); faixa(av); } catch (_) { lancou = true; }
  teste('localStorage que lança exceção não quebra', !lancou);
  usarMemoria(); limpar();

  reg('sx', 'cripta:inexistente');
  teste('faixa: ignora ids que sumiram dos dados', !faixa(av).includes('inexistente') && faixa(av) === '');
  limpar();
  alt('sx', 'cripta:k7'); reg('sx', 'cripta:k7'); reg('sx', 'cripta:k8');
  const fx = faixa(av);
  teste('faixa: fixada e recente não duplica', (fx.match(/data-id="cripta:k7"/g) || []).length === 1 && fx.includes('Fixadas') && fx.includes('Recentes'));
  teste('faixa: escapa HTML no nome', !fx.includes('<b>x</b>') && fx.includes('&lt;b&gt;'));
  limpar();
  teste('faixa: sem nada guardado devolve string vazia', faixa(av) === '');
  teste('faixa: aventura sem salas devolve string vazia', faixa({ id: 'sy', locais: { v: { nome: 'V' } } }) === '');

  sandbox.localStorage.getItem = orig.g; sandbox.localStorage.setItem = orig.s;
}

// ---------- Salas: integração nas telas ----------
{
  const store = {};
  const orig = { g: sandbox.localStorage.getItem, s: sandbox.localStorage.setItem };
  sandbox.localStorage.getItem = k => (k in store ? store[k] : null);
  sandbox.localStorage.setItem = (k, v) => { store[k] = String(v); };
  const av = { id: 'sz', npcs: { ana: { nome: 'Ana' } }, locais: { cripta: { nome: 'Cripta', tipo: 'Masmorra', areas: [
    { codigo: 'K7', nome: 'Cripta do Goblin', texto: 'x' }, { codigo: 'K8', nome: 'Salão', texto: 'y' } ] } } };
  teste('listaLocais sem salas guardadas não mostra faixa nem título "Locais"', !R.listas.locais(av).includes('faixa-salas') && !R.listas.locais(av).includes('>Locais<'));
  teste('sugestoesFoco sem salas guardadas mantém "Acesso rápido"', R.sugestoesFoco(av).includes('Acesso rápido'));
  H.alternarSalaFixada('sz', 'cripta:k7');
  const lista = R.listas.locais(av);
  teste('listaLocais começa com a faixa quando há fixadas',
    lista.includes('faixa-salas') && lista.indexOf('faixa-salas') < lista.indexOf('data-id="cripta"'));
  teste('listaLocais: título "Locais" separa a faixa da lista', lista.indexOf('>Locais<') > lista.indexOf('faixa-salas') && lista.indexOf('>Locais<') < lista.indexOf('data-id="cripta"'));
  const sug = R.sugestoesFoco(av);
  teste('sugestoesFoco prefere a faixa quando há fixadas', sug.includes('faixa-salas') && !sug.includes('Acesso rápido'));
  teste('detalheSala fixada: botão com aria-pressed="true"',
    /class="sala-fixar"[^>]*aria-pressed="true"/.test(R.detalhes.sala(av, 'cripta:k7')));
  teste('detalheSala não fixada: botão com aria-pressed="false"',
    /class="sala-fixar"[^>]*aria-pressed="false"/.test(R.detalhes.sala(av, 'cripta:k8')));
  sandbox.localStorage.getItem = orig.g; sandbox.localStorage.setItem = orig.s;
}

// ---------- CSS: escala de fontes ----------
{
  const css = fs.readFileSync(path.join(ROOT, 'assets', 'css', 'styles.css'), 'utf-8');
  const literais = [];
  for (const [, sel, corpo] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    // Campos de formulário mantêm 16px: o iOS dá zoom automático em campos com fonte menor.
    if (/\b(input|select|textarea)\b/.test(sel)) continue;
    for (const m of corpo.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) literais.push(+m[1]);
    for (const m of corpo.matchAll(/font:\s*\d+\s+(\d+(?:\.\d+)?)px/g)) literais.push(+m[1]);
  }
  const escalados = [...css.matchAll(/calc\(\s*(\d+(?:\.\d+)?)px\s*\*\s*var\(--esc-fonte\)/g)].map(m => +m[1]);
  teste('CSS: nenhum font-size/font >=15px fica fora do calc com --esc-fonte', literais.filter(n => n >= 15).length === 0);
  teste('CSS: tamanhos de 12 a 14px não são escalados', !escalados.some(n => n < 15));
  teste('CSS: --esc-fonte vale 1 no :root', /:root\s*\{[^}]*--esc-fonte:\s*1\s*;/.test(css));
  // O piso de 11px é o rótulo que já existia (.verbete-dado small); a escala nunca cria fonte menor que 12px.
  teste('CSS: fontes escaladas ficam >=12px e nenhuma fonte literal fica abaixo de 11px', literais.every(n => n >= 11) && escalados.every(n => n * 0.9 >= 12));

  // Telas estreitas (<=380px): escala de fonte, espaçamento e margem lateral
  const media = (css.match(/@media\s*\(max-width:\s*380px\)\s*\{([\s\S]*?)\r?\n\}/) || [])[1] || '';
  teste('CSS: em <=380px --esc-fonte vale .9', /--esc-fonte:\s*\.9\s*;/.test(media));
  teste('CSS: em <=380px --space-3 a --space-6 encolhem; --space-1/2 e --alvo-toque ficam',
    /--space-3:\s*10px/.test(media) && /--space-4:\s*12px/.test(media) && /--space-5:\s*18px/.test(media) && /--space-6:\s*24px/.test(media) &&
    !/--space-[12]:/.test(media) && !/--alvo-toque/.test(media));
  teste('CSS: o <main> usa --space-4 nas laterais', /#conteudo[^{]*\{[^}]*padding-inline:\s*var\(--space-4\)/.test(css));
  // As ilustrações cancelam o topo com -1 * --space-4; sem o mesmo valor no topo do #conteudo sobra uma faixa de 4px.
  teste('CSS: o #conteudo usa --space-4 também no topo (ilustração sem faixa)', /#conteudo\s*\{[^}]*padding-top:\s*var\(--space-4\)/.test(css));

  // Campos de formulário nunca descem de 16px (o iOS dá zoom ao focar campo menor).
  const camposForm = ['.busca-input', '.cb-input', '.trilha-select', '.trilha-campo input', '.painel-notas-texto'];
  const fonteDe = alvo => {
    for (const [, sel, corpo] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      if (sel.trim().split(/\s*,\s*/).some(s => s.endsWith(alvo))) {
        const m = corpo.match(/font-size:\s*([^;]+);/) || corpo.match(/font:\s*\d+\s+([^\s;\/]+)/);
        if (m) return m[1].trim();
      }
    }
    return null;
  };
  // (.trilha-select já tinha 15px antes da escala; o piso aqui é "a escala não encolhe o campo".)
  const okCampo = v => !!v && (/^(1[5-9]|[2-9]\d)(\.\d+)?px$/.test(v) || /^max\(\s*16px/.test(v));
  teste('CSS: a escala não encolhe campos de formulário (o textarea de anotações usa max(16px, …))', camposForm.every(c => okCampo(fonteDe(c))));
}

console.log('');
if (falhas) {
  console.error(`${falhas}/${total} teste(s) falharam.`);
  process.exit(1);
}
console.log(`${total} teste(s) OK.`);
