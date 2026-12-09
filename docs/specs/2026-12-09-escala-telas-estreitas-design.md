# Escala para telas estreitas (Galaxy S26) — design (curto)

Data: 2026-12-09 · Projeto: Escudo do Mestre

## Intenção e porquê
No Galaxy S26 do Mestre (base: ~360×780 px CSS, DPR 3; medida de sites de terceiros, a confirmar no aparelho), o app "parece grande demais e preenche demais a tela". Os tamanhos foram pensados para ~375–412px: texto de 17–18px, margens de 16px, itens de lista de 72px. Em 360px de largura isso ocupa uma fatia maior da tela, e menos informação cabe por vez durante a sessão.

## Metas
- Mais conteúdo visível por tela em ≤380px, sem perder leitura nem toque confortável.
- Telas ≥381px (S26+/Ultra, a maioria dos celulares e o desktop) ficam **idênticas** às de hoje.

## Não-metas
- Não mexer na moldura fixa (cabeçalho com busca, abas, barra da trilha): é o caminho B, descartado por ora.
- Sem botão de densidade (caminho C).
- Sem redesenhar telas nem mudar conteúdo; só tamanhos.

## Anti-metas
- Texto ilegível com pouca luz: nenhum texto abaixo de 12px.
- Alvo de toque abaixo de 44px.
- Quebrar o layout de ilustrações de borda a borda ou o das barras fixas.

## Abordagens consideradas
- **A. Encolher a escala só em telas estreitas** (escolhida pelo Mestre).
- B. Enxugar a moldura fixa; C. Botão Compacto/Confortável. Ficam como possíveis passos seguintes.

## Design
1. **Gatilho:** `@media (max-width: 380px)`, que cobre o S26 base (360) e iPhones pequenos (375).
2. **Fontes:** nova variável `--esc-fonte` (1 por padrão; **0.9** em ≤380px). As ~77 declarações de `font-size`/`font:` com **15px ou mais** viram `calc(Npx * var(--esc-fonte))`, também na altura de linha. Tamanhos de 12 a 14px (rótulos, abas, subtítulos) **não escalam**, para manter leitura.
3. **Espaçamento:** em ≤380px, `--space-3` a `--space-6` passam a ~75–85% dos valores de hoje. `--space-1` e `--space-2` ficam.
4. **Margem lateral:** o `<main>` usa a classe `px-4` do Tailwind (16px fixos), mas as ilustrações de borda a borda cancelam esse valor com `--space-4`. Por isso o `<main>` passa a usar `padding-inline: var(--space-4)`, para encolher junto com as ilustrações.
5. **Toque:** `--alvo-toque` permanece 44px; itens de lista encolhem só pelo padding e pela fonte.

## Escolhas minhas (para você conferir)
- O fator 0.9 e os valores dos espaçamentos são ponto de partida; ficam em variáveis para afinar olhando o seu celular.
- O piso de 12px e o corte "só ≥15px escala" são decisões minhas para não prejudicar a leitura.
- A estimativa é de itens de lista de ~72px para ~62–64px (a medir), cerca de 8–9 itens por tela em vez de 7.

## Fica para quem constrói
Aplicar a conversão das fontes (de forma mecânica e conferível), validar a 360×780 e 412×915 no navegador comparando antes e depois, e conferir que a 375/412 nada mudou. Ao final: `npm run gerar-sw`, `npm run validar-dados && npm test`.
