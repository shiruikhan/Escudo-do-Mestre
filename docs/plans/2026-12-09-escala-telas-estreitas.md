# Escala para telas estreitas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Em telas de até 380px de largura (Galaxy S26 base, ~360×780) o Escudo do Mestre mostra mais conteúdo por tela, com fontes e espaçamentos reduzidos; acima de 380px nada muda.

**Architecture:** Uma variável `--esc-fonte` (1 por padrão, 0.9 em ≤380px) multiplica todos os `font-size`/`font` de 15px ou mais em `assets/css/styles.css`. Os tokens `--space-3` a `--space-6` encolhem na mesma media query. O `<main>` passa a usar `--space-4` nas laterais para continuar alinhado às ilustrações de borda a borda.

**Tech Stack:** CSS puro (`assets/css/styles.css`), testes estáticos de CSS em `scripts/testes.js` (Node), verificação no navegador com viewport emulado.

**Spec:** `docs/specs/2026-12-09-escala-telas-estreitas-design.md`

## Global Constraints

- Gatilho: `@media (max-width: 380px)`. Telas ≥381px ficam **idênticas** (mesmos valores computados).
- `--esc-fonte`: `1` no `:root`, `.9` em ≤380px. Só tamanhos de fonte **≥15px** escalam; 12–14px **não** escalam. Nenhum texto abaixo de **12px**.
- Espaçamento em ≤380px: `--space-3: 10px; --space-4: 12px; --space-5: 18px; --space-6: 24px`. `--space-1` e `--space-2` não mudam.
- `--alvo-toque` permanece **44px**. Moldura fixa (cabeçalho, abas, barra da trilha) fora do escopo.
- Tudo em PT-BR; sem framework. Antes de commitar: `npm run gerar-sw`, depois `npm run validar-dados && npm test`.

## Review Focus

- Ilustrações de borda a borda (capa da aventura, pranchas, barra de seções, bloco `.voz`) alinhadas à margem lateral do `<main>` a 360px, sem faixa nem corte nas laterais.
- Larguras ≥381px (412 e desktop) com os mesmos valores computados de antes.
- Textos de 12–14px (abas, rótulos, subtítulos) continuam nos tamanhos de hoje e nenhum cai abaixo de 12px.
- Itens de lista e botões a 360px continuam com altura de toque ≥ 44px.
- Títulos longos (30px→27px) e palavras longas não geram rolagem horizontal a 360px em ficha, sala, livro e busca.

---

### Task 1: Fontes escalam por variável

**Files:**
- Modify: `assets/css/styles.css` (`:root` e todas as declarações de fonte ≥15px)
- Test: `scripts/testes.js`

**Interfaces:**
- Produces: `--esc-fonte` no `:root` (valor `1`). Toda declaração `font-size: Npx` ou `font: <peso> Npx[/Mpx] …` com N ≥ 15 passa a `calc(Npx * var(--esc-fonte))` (e a altura de linha `Mpx` do mesmo bloco, quando em pixels, também). A media query de ≤380px é criada na Task 2.

- [ ] **Step 1: Capturar a linha de base** no navegador a 412×915 e a 360×780 em `aventura.html?id=dragao-espiral-gelo#bestiario`: `fontSize` computado de `.verbete-nome`, `.verbete-sub`, `.titulo-entidade` (abrir uma ficha), `.texto-livro`, `.rotulo-secao`, `.tab-rotulo`, e a altura de `.verbete`. Guardar o JSON no scratchpad e registrar no ledger. A 412 e a 360 os valores devem ser iguais hoje.

- [ ] **Step 2: Write the failing tests** em `scripts/testes.js`, bloco "CSS: escala de fontes" que lê `assets/css/styles.css`:
  - `CSS: nenhum font-size/font >=15px fica fora do calc com --esc-fonte` — regex `font-size:\s*(\d+(?:\.\d+)?)px` e `font:\s*\d+\s+(\d+(?:\.\d+)?)px` não encontram nenhum valor ≥ 15.
  - `CSS: tamanhos de 12 a 14px não são escalados` — nenhum `calc(1[0-4]px * var(--esc-fonte))`.
  - `CSS: --esc-fonte vale 1 no :root`.
  - `CSS: nenhuma fonte fica abaixo de 12px` — todo `font-size`/`font` em px literal é ≥ 12, e todo `calc(Npx * var(--esc-fonte))` tem `N * 0.9 >= 12`.

- [ ] **Step 3: Run** `npm test` — Expected: o 1º e o 3º teste FAIL (ainda há ~50 declarações ≥15px soltas e a variável não existe); os outros dois passam.

- [ ] **Step 4: Implement** a conversão com um script descartável no scratchpad (não commitar): percorrer cada bloco `{...}` sem aninhamento; se o bloco tem `font-size: Npx` ou `font: … Npx` com N ≥ 15, reescrever esse tamanho **e** a altura de linha em px do **mesmo** bloco (`line-height: Mpx` ou o `/Mpx` do shorthand) como `calc(Xpx * var(--esc-fonte))`; blocos com tamanho < 15px ficam intactos, mesmo que tenham `line-height` em px. Adicionar `--esc-fonte: 1;` ao `:root`. Imprimir quantas declarações mudaram e conferir o `git diff --stat`: só `styles.css` muda.

- [ ] **Step 5: Run** `npm test` — Expected: todos PASS.

- [ ] **Step 6: Verify no navegador** a 412×915: recomputar a linha de base do Step 1; Expected: valores **idênticos** (`--esc-fonte` vale 1 em toda parte).

- [ ] **Step 7: Commit** `git add assets/css/styles.css scripts/testes.js && git commit -m "refactor(css): fontes de 15px ou mais passam por --esc-fonte"`

---

### Task 2: Espaçamento, margem lateral e media query

**Files:**
- Modify: `assets/css/styles.css` (fim do arquivo + regra de `main`)
- Test: `scripts/testes.js`

**Interfaces:**
- Consumes: Task 1 (`--esc-fonte` no `:root`).
- Produces: bloco `@media (max-width: 380px) { :root { … } }` com `--esc-fonte: .9`, `--space-3: 10px`, `--space-4: 12px`, `--space-5: 18px`, `--space-6: 24px`. Regra `#conteudo, main.flex-1 { padding-inline: var(--space-4); }` (especificidade maior que a classe `.px-4` do Tailwind, que fixa 16px).

- [ ] **Step 1: Write the failing tests** no mesmo bloco de CSS:
  - `CSS: em <=380px --esc-fonte vale .9`.
  - `CSS: em <=380px --space-3 a --space-6 encolhem e --space-1/2 e --alvo-toque não são tocados` — o texto do bloco `@media (max-width: 380px)` contém `--space-3: 10px`, `--space-4: 12px`, `--space-5: 18px`, `--space-6: 24px` e não contém `--space-1`, `--space-2` nem `--alvo-toque`.
  - `CSS: o <main> usa --space-4 nas laterais` — existe regra com `#conteudo` e `padding-inline: var(--space-4)`.

- [ ] **Step 2: Run** `npm test` — Expected: os 3 FAIL.

- [ ] **Step 3: Implement** o bloco da media query no fim de `styles.css` e a regra de `padding-inline` perto das regras de layout do `<main>`. Não alterar `aventura.html` nem `index.html`.

- [ ] **Step 4: Run** `npm test` — Expected: todos PASS.

- [ ] **Step 5: Commit** `git add assets/css/styles.css scripts/testes.js && git commit -m "feat(css): escala de fonte e espaçamento para telas de até 380px"`

---

### Task 3: Verificação visual, cache offline e fechamento

**Files:**
- Modify: `sw.js` (gerado)

- [ ] **Step 1: Run** `npm run gerar-sw && npm run validar-dados && npm test` — Expected: sem erros; `sw.js` com cache v22.

- [ ] **Step 2: Verify a 360×780** (preview `escudo`, desregistrando o service worker e limpando caches da aba de teste): comparar com a linha de base — `.texto-livro` e `.verbete-nome` ~10% menores, `.verbete` mais baixo (anotar a nova altura e quantos itens cabem), `.tab-rotulo` igual. Abrir uma ficha de monstro, uma sala, o Livro, a aba Combate e a busca com resultados; em cada uma conferir `document.documentElement.scrollWidth <= innerWidth` (sem rolagem lateral) e que a altura de todo item clicável ≥ 44px. Capturar screenshots da lista e de uma ficha.

- [ ] **Step 3: Verify a 412×915 e 375×812:** a 412 os valores computados do Step 1 da Task 1 continuam idênticos; a 375 a escala nova aparece (375 ≤ 380).

- [ ] **Step 4: Verify as ilustrações de borda a borda** a 360: a capa da aventura e as pranchas da ficha encostam nas duas bordas, sem faixa; `.voz` e a barra de seções idem.

- [ ] **Step 5: Commit** `git add sw.js && git commit -m "chore: regenera o service worker (cache v22)"`

---

## Self-review

- **Cobertura da spec:** gatilho ≤380px (T2), fontes com `--esc-fonte` e regra "só ≥15px" (T1), piso de 12px (T1 teste), espaçamento (T2), margem lateral do `<main>` (T2), toque 44px (Global Constraints + T3 Step 2), telas largas idênticas (T1 Step 6, T3 Step 3), moldura fixa fora (Global Constraints), `gerar-sw` e validação (T3).
- **Consistência de nomes:** `--esc-fonte`, `--space-3..6`, `#conteudo, main.flex-1` iguais em todas as tarefas.
- **Review Focus:** borda a borda (T3 Step 4), ≥381px idêntico (T1 Step 6 e T3 Step 3), 12–14px e piso (T1 testes), toque ≥44px e rolagem lateral (T3 Step 2).
