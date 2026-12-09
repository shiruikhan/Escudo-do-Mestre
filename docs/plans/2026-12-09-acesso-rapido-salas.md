# Acesso rápido a salas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O Mestre acha qualquer sala em poucos toques (busca com ranking e filtros) e volta a salas recentes ou fixadas em 1 toque.

**Architecture:** A busca existente (`construirIndice`/`resultadosBusca` em `renderers-busca.js`) ganha pontuação por relevância e chips de filtro por tipo. Um módulo novo, `renderers-salas-acesso.js`, guarda fixadas/recentes em `localStorage` e renderiza a faixa. O `app.js` só liga eventos e registra a sala aberta.

**Tech Stack:** JS vanilla (IIFE, `window.Renderers`), testes Node com `vm` em `scripts/testes.js`, CSS puro em `assets/css/styles.css`. Sem build novo.

**Spec:** `docs/specs/2026-12-09-acesso-rapido-salas-design.md`

## Global Constraints

- Tudo em PT-BR; HTML/CSS/JS vanilla, sem framework; mobile-first.
- Estado só no aparelho: chave `escudo_salas_<idAventura>` em `localStorage`, **sem** sincronizar na nuvem.
- Recentes: no máximo **8**, sem repetição. Fixadas e recentes aparecem só em aventuras com salas.
- A busca não pode mudar *o que* acha, só a ordem e a apresentação.
- Todo texto dinâmico em HTML passa por `escHtml`.
- Faixa visível apenas na aba Locais e na busca vazia (foco no campo), não em todas as telas.
- Antes de commitar: `npm run gerar-sw` (arquivo novo entra no cache), depois `npm run validar-dados && npm test`.

## Review Focus

- Fixada/recente cujo id não existe mais nos dados (aventura editada): ignorada, sem erro e sem item morto.
- `localStorage` indisponível ou com JSON corrompido: tratado como vazio, nunca lança exceção.
- Busca por código em minúscula ("k7"), com acento/maiúscula no nome e termo de uma letra só: acha e ordena sem quebrar.
- Filtro de tipo ativo ("Salas") e nova busca sem nenhuma sala: o filtro é tratado como "Todos", sem tela vazia presa.
- Mesma sala aberta várias vezes, ou fixada e também recente: aparece uma vez só; recentes respeitam o limite de 8.

---

### Task 1: Ranking da busca

**Files:**
- Modify: `assets/js/renderers-busca.js` (`construirIndice`, `resultadosBusca`)
- Test: `scripts/testes.js`

**Interfaces:**
- Produces: cada entrada de `construirIndice` ganha `nomeN` (`normalizar(nome)`) e `codigoN` (`normalizar(area.codigo)` para salas, `''` nos demais tipos).
- Produces: `pontuar(entrada, q): number` interna, exposta em `window.Renderers._.pontuarBusca`. `q` já normalizado. Retorna 4 = `nomeN === q` ou `codigoN === q`; 3 = `nomeN` ou `codigoN` começa com `q`, ou alguma palavra de `nomeN` começa com `q`; 2 = `nomeN` contém `q`; 1 = algum `campos` contém `q`; 0 = nenhum.
- Produces: `resultadosBusca(aventura, indice, query)` mantém assinatura e passa a ordenar por pontuação decrescente, mantendo a ordem original no empate (sort estável); o conjunto de resultados é o mesmo de antes.

- [ ] **Step 1: Write the failing tests** em `scripts/testes.js`, num bloco novo "Ranking da busca" usando uma aventura de teste com dois locais e salas (`K7 — Cripta do Goblin`, `K8 — Salão` cujo texto cita "goblin", e um NPC "Goblina"):
  - `pontuar: código exato vale mais que nome contendo` — `K7` com `q='k7'` pontua 4; sala com `k7` só no texto pontua 1.
  - `busca 'goblin' ordena nome antes de texto` — o primeiro resultado renderizado é a sala cujo nome contém "goblin", e a sala que só cita no texto vem depois.
  - `busca 'k7' em minúscula acha a sala pelo código` — o HTML contém `data-id` da sala K7.
  - `ranking não muda o conjunto de resultados` — o número de `<li>` é o mesmo que o filtro simples `campos.some(c => c.includes(q))` produziria.
  - `termo de uma letra não quebra` — `resultadosBusca(av, idx, 'g')` retorna string sem lançar.

- [ ] **Step 2: Run** `npm test` — Expected: os 5 testes novos FAIL (`pontuarBusca` indefinida).

- [ ] **Step 3: Implement** `pontuar` e o campo `nomeN`/`codigoN` em `construirIndice` (um `nomeN` por entrada, `codigoN` só no loop de salas), e trocar o `for` de `resultadosBusca` por: mapear `{e, p: pontuar(e,q)}`, descartar `p === 0`, ordenar por `p` desc (índice original como desempate), renderizar com `resultadoDetalhe`. Exportar `pontuarBusca` em `window.Renderers._`.

- [ ] **Step 4: Run** `npm test` — Expected: todos PASS, inclusive os testes antigos.

- [ ] **Step 5: Commit**

```bash
git add assets/js/renderers-busca.js scripts/testes.js docs/specs/2026-12-09-acesso-rapido-salas-design.md docs/plans/2026-12-09-acesso-rapido-salas.md
git commit -m "feat(busca): ordena resultados por relevância (código/nome antes do texto)"
```

---

### Task 2: Chips de filtro por tipo e placeholder

**Files:**
- Modify: `assets/js/renderers-busca.js` (`resultadosBusca`), `assets/js/app.js` (função `buscar`, handler de clique), `aventura.html` (placeholder), `assets/css/styles.css`
- Test: `scripts/testes.js`

**Interfaces:**
- Consumes: Task 1 (`resultadosBusca` ordenado).
- Produces: `resultadosBusca(aventura, indice, query, filtroTipo?: string|null): string`. Sem filtro ou com `filtroTipo` que não existe entre os resultados, mostra todos. O HTML começa com uma linha de chips (`<div class="chips-filtro">`) quando há 2 ou mais tipos nos resultados: um `<button type="button" class="chip-filtro" data-filtro-tipo="">Todos</button>` e um por tipo presente, rotulado com `label` plural simples do índice e a contagem (ex.: "Salas 12"). O chip ativo tem `aria-pressed="true"`. A contagem do cabeçalho "N resultado(s)" reflete o filtro aplicado.
- Produces: `state.filtroBusca` em `app.js` (`null` por padrão), zerado ao limpar o campo de busca e ao `irParaAba`.

- [ ] **Step 1: Write the failing tests:**
  - `chips: aparecem com 2+ tipos e marcam o ativo` — busca com resultados de sala e de NPC contém `data-filtro-tipo="sala"` e `aria-pressed="true"` no chip "Todos".
  - `chips: filtro 'sala' mostra só salas` — com `filtroTipo='sala'` nenhum `data-tipo="npcs"` no HTML.
  - `chips: filtro inexistente cai em Todos` — com `filtroTipo='sala'` em uma busca sem salas, os resultados aparecem (não vazio).
  - `chips: um único tipo não mostra chips`.

- [ ] **Step 2: Run** `npm test` — Expected: os 4 FAIL.

- [ ] **Step 3: Implement** a linha de chips e o filtro em `resultadosBusca`. Em `app.js`: `buscar()` passa `state.filtroBusca`; delegação no handler de clique existente para `.chip-filtro` (grava `state.filtroBusca = dataset.filtroTipo || null` e chama `buscar()`); zerar `state.filtroBusca` quando o campo é limpo e em `irParaAba`. Trocar o placeholder em `aventura.html` para `Pesquisar salas, locais, NPCs, monstros…`. Em `styles.css`, `.chips-filtro` (flex com `overflow-x: auto`, sem quebra) e `.chip-filtro` seguindo o estilo de `.chip-link` e `.res-tag`, alvo de toque mínimo de 44px de altura.

- [ ] **Step 4: Run** `npm test` — Expected: PASS.

- [ ] **Step 5: Verify no navegador** — `npx http-server -p 3000`, abrir `aventura.html?id=dragao-espiral-gelo` no preview, digitar "goblin": chips aparecem, "Salas" filtra, limpar o campo remove o filtro. Checar console sem erros.

- [ ] **Step 6: Commit** `git add assets/js/renderers-busca.js assets/js/app.js aventura.html assets/css/styles.css scripts/testes.js && git commit -m "feat(busca): chips de filtro por tipo e placeholder com salas"`

---

### Task 3: Módulo de fixadas e recentes

**Files:**
- Create: `assets/js/renderers-salas-acesso.js`
- Modify: `scripts/testes.js` (carregar o arquivo novo na lista do `vm` e testar)
- Test: `scripts/testes.js`

**Interfaces:**
- Produces (em `window.Renderers._`, todas síncronas):
  - `lerSalasAcesso(aventuraId: string): { recentes: string[], fixadas: string[] }` — lê `escudo_salas_<id>`; JSON inválido, ausente ou exceção do `localStorage` → `{ recentes: [], fixadas: [] }`.
  - `registrarSalaRecente(aventuraId: string, salaId: string): void` — põe `salaId` no início, remove duplicata, corta em 8.
  - `alternarSalaFixada(aventuraId: string, salaId: string): boolean` — fixa ou desafixa; retorna `true` se ficou fixada.
  - `faixaSalas(aventura: object): string` — HTML da faixa, ou `''` quando não há nada a mostrar.
- Produces: `faixaSalas` renderiza `<section class="faixa-salas">` com título "Fixadas" (se houver) e "Recentes" (se houver; exclui as já fixadas). Cada item é `<button type="button" class="open-detail verbete" data-tipo="sala" data-id="…">` com `código · nome` (usar `rotulo` de `resolverSala`) e o nome do local como sub. Ids que `resolverSala(aventura, id)` não resolve são ignorados.
- Consumes: `resolverSala`, `escHtml` e `lerSessao`-style de `renderers-core.js`.

- [ ] **Step 1: Write the failing tests** (substituindo `sandbox.localStorage` por um stub em memória durante o bloco, e restaurando depois, como o teste do combate faz):
  - `recentes: ordem, sem duplicata e limite de 8` — registrar 10 ids distintos e depois repetir o mais antigo: `recentes.length === 8`, o repetido vai para a frente, sem duplicata.
  - `fixar alterna e retorna o novo estado` — duas chamadas retornam `true` e `false`.
  - `localStorage com JSON corrompido devolve vazio` — `getItem` retorna `'{{'` → `{recentes:[],fixadas:[]}`.
  - `localStorage que lança exceção não quebra` — `getItem` e `setItem` lançam: nenhuma função lança.
  - `faixa: ignora ids que sumiram dos dados` — id inexistente guardado → HTML não contém esse id.
  - `faixa: fixada e recente não duplica` — sala fixada e recente aparece uma vez só.
  - `faixa: aventura sem salas devolve string vazia`.
  - `faixa: escapa HTML no nome` — sala com nome `<b>x</b>` não gera tag `<b>` crua.

- [ ] **Step 2: Run** `npm test` — Expected: FAIL (funções indefinidas).

- [ ] **Step 3: Implement** o módulo seguindo o padrão IIFE dos outros `renderers-*.js` (ver `renderers-locais.js`), tudo em `try/catch` nos acessos ao `localStorage`.

- [ ] **Step 4: Run** `npm test` — Expected: PASS.

- [ ] **Step 5: Commit** `git add assets/js/renderers-salas-acesso.js scripts/testes.js && git commit -m "feat(salas): módulo de fixadas e recentes com faixa"`

---

### Task 4: Integração na interface, cache offline e verificação

**Files:**
- Modify: `assets/js/renderers-locais.js` (`listaLocais`, `detalheSala`), `assets/js/renderers-busca.js` (`sugestoesFoco`), `assets/js/app.js`, `aventura.html`, `assets/css/styles.css`, `sw.js` (gerado)
- Test: `scripts/testes.js`

**Interfaces:**
- Consumes: Task 3 (`faixaSalas`, `registrarSalaRecente`, `alternarSalaFixada`, `lerSalasAcesso`).
- Produces: botão `<button type="button" class="sala-fixar" data-id="<salaId>" aria-pressed="true|false" aria-label="Fixar sala">` no cabeçalho de `detalheSala` (☆ quando solto, ★ quando fixado).

- [ ] **Step 1: Write the failing tests:**
  - `listaLocais começa com a faixa quando há fixadas` — com stub de `localStorage` contendo uma sala fixada, `R.listas.locais(av)` contém `faixa-salas` antes do primeiro card de local.
  - `listaLocais sem salas guardadas não mostra faixa`.
  - `sugestoesFoco prefere a faixa quando há fixadas ou recentes` — contém `faixa-salas`; sem nada guardado, mantém "Acesso rápido".
  - `detalheSala mostra ☆ ou ★ conforme o estado` — `aria-pressed` reflete `fixadas`.

- [ ] **Step 2: Run** `npm test` — Expected: FAIL.

- [ ] **Step 3: Implement:**
  - `listaLocais` retorna `faixaSalas(aventura) + listaVerbetes(cards)`.
  - `sugestoesFoco` retorna `faixaSalas(aventura)` quando não vazia; senão o comportamento atual.
  - `detalheSala` inclui o botão `.sala-fixar` ao lado do chip do local no cabeçalho, com `aria-pressed` vindo de `lerSalasAcesso`.
  - Em `app.js`, ao fim de `render()`: se `state.foco && state.foco.tipo === 'sala'`, chamar `registrarSalaRecente(state.aventura.id, state.foco.id)`. No handler de clique: `.sala-fixar` chama `alternarSalaFixada`, atualiza `aria-pressed` e o símbolo no próprio botão, sem re-renderizar a tela.
  - `aventura.html`: `<script src="assets/js/renderers-salas-acesso.js"></script>` logo depois de `renderers-core.js` (antes de `renderers-locais.js` e `renderers-busca.js`, que a consomem).
  - `styles.css`: `.faixa-salas` (título como `.rotulo-secao`, margem inferior) e `.sala-fixar` (alvo de toque ≥ 44px, cor `--ouro` quando fixado).

- [ ] **Step 4: Run** `npm run gerar-sw && npm run validar-dados && npm test` — Expected: sem erros; `sw.js` lista o arquivo novo.

- [ ] **Step 5: Verify no navegador** (`aventura.html?id=dragao-espiral-gelo`, viewport mobile 375×812): (a) abrir uma sala, voltar para Locais: a faixa "Recentes" mostra a sala; (b) tocar ☆ numa sala, voltar: aparece em "Fixadas" e não em "Recentes"; (c) focar a busca vazia: a faixa aparece no lugar do acesso rápido; (d) abrir `?id=mina-perdida-phandelver` (sem salas): nenhuma faixa, nenhum erro de console; (e) recarregar a página: fixadas persistem. Capturar screenshot da aba Locais com a faixa.

- [ ] **Step 6: Commit** `git add -A assets aventura.html sw.js scripts/testes.js && git commit -m "feat(salas): faixa de fixadas e recentes, botão fixar e cache offline"`

---

## Self-review

- **Cobertura da spec:** ranking (T1), chips (T2), placeholder (T2), código buscável (T1: `codigoN` + teste `k7`), fixadas/recentes e ☆ (T3, T4), faixa na aba Locais e busca vazia (T4), só em aventuras com salas (T3/T4), sem sync (Global Constraints; nenhum arquivo de `sync.js` tocado), `gerar-sw` e testes (T4).
- **Consistência de nomes:** `pontuarBusca`, `filtroTipo`/`state.filtroBusca`, `lerSalasAcesso`, `registrarSalaRecente`, `alternarSalaFixada`, `faixaSalas` iguais em todas as tarefas.
- **Review Focus:** ids sumidos (T3), JSON corrompido/exceção (T3), código minúsculo e termo curto (T1), filtro inexistente (T2), duplicata e limite de 8 (T3).
