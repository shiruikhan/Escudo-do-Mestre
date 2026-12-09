# Acesso rápido a salas — design (curto)

Data: 2026-12-09 · Projeto: Escudo do Mestre

## Intenção e porquê
Os jogadores se movem de forma não linear. O Mestre, no celular, precisa abrir uma sala específica e hoje desce Locais → local → lista de salas → sala, voltando pelo mesmo caminho para ir a outra. Só o Dragão da Espiral de Gelo (228 áreas em 15 locais) e a Torre nas Brumas (9) têm salas cadastradas.

Descoberta da conversa: a busca dentro da aventura (`#busca`, `construirIndice` em `renderers-busca.js`) **já indexa salas**, mas o Mestre nunca a usou. Motivos prováveis: o placeholder não cita salas, o resultado é uma lista única sem prioridade (sala que só *menciona* o termo no texto vale o mesmo que a sala com aquele nome) e tudo vem misturado.

## Metas
- Chegar a qualquer sala em no máximo 2 toques após digitar poucas letras.
- Voltar a uma sala usada há pouco em 1 toque, sem passar por Locais → local.

## Não-metas
- Nenhum dado novo (mapas, saídas/conexões entre salas).
- Nenhuma busca nova: melhora-se a existente.
- Sem sincronização na nuvem dos recentes/fixadas.

## Anti-metas
- Não poluir a tela do celular nem deixar a abertura da aventura mais lenta.
- Não mudar o que a busca acha hoje, só a ordem e a apresentação.

## Abordagens consideradas
- **A. Busca dentro da aventura.** Já existe; falta ranking e visibilidade. Escolhida (melhorar).
- **B. Índice plano de salas.** Rolar 228 itens continua lento. Descartada.
- **C. Recentes e fixadas.** Cobre o vai-e-volta entre poucos lugares. Escolhida.
- Escolha do Mestre: A + C.

## Design
1. **Ranking da busca.** Ordenar por: código/nome exato ou começando com o termo → nome contendo o termo → ocupantes → texto. Incluir o código da sala (ex.: "K7") nos campos buscáveis. Sem mudar o conjunto de resultados.
2. **Filtro por tipo.** Chips acima dos resultados (Todos · Salas · Locais · NPCs · Monstros…), só com os tipos que aparecem.
3. **Placeholder** passa a citar salas: "Pesquisar salas, locais, NPCs, monstros…".
4. **Recentes e fixadas.** Botão ☆ no cabeçalho da sala fixa/desafixa. Abrir uma sala a registra nos recentes (últimas 8, sem repetir). Estado em `localStorage` (`escudo_salas_<idAventura>`), só no aparelho.
5. **Onde aparece.** (a) Faixa "Fixadas / Recentes" no topo da aba Locais; (b) ao focar a busca vazia, no lugar de "Acesso rápido". Cada item mostra `código · nome` e o local. Só aparece em aventuras com salas.

## Escolhas minhas (para você conferir)
- Faixa só na aba Locais e na busca vazia, não em todas as telas, para não ocupar a tela pequena.
- Fixadas e recentes não sincronizam entre aparelhos.
- Chips de filtro são parte do pacote; se parecerem demais, saem sem afetar o resto.

## Fica para quem constrói
Detalhes visuais seguindo o design system do projeto (`docs/specs/design_system.md`). Testes em `scripts/testes.js` para o ranking. Ao final: `npm run gerar-sw`, `npm run validar-dados && npm test`.
