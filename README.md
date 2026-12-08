# 🛡️ Escudo do Mestre

**[GitHub](https://github.com/shiruikhan/Escudo-do-Mestre)** · [Abrir no GitHub Pages](https://shiruikhan.github.io/Escudo-do-Mestre/)

Painel do Narrador para D&D 5.5e (2024) — ferramenta web estática, mobile-first, hospedada via **GitHub Pages**.

> Feita para rodar no celular durante a sessão. Zero backend, zero instalação.

## O que é

O **Escudo do Mestre** substitui o escudo físico e os PDFs pesados durante a mesa. O Mestre abre o site no smartphone, escolhe a campanha e tem acesso imediato a:

- Fichas de monstros (bloco de estatísticas D&D 2024)
- Fichas rápidas de NPCs (localização, motivação, segredos)
- Itens mágicos e itens de missão
- Materiais de região (aba "Mais"): regras de forrageio e tabela d6 de materiais por bioma (floresta, montanha e mina, região fria, pântano e caverna), usados no crafting da mesa
- Ganchos de aventura e rumores
- Rastreador de missões (Disponível / Em Andamento / Concluída) — status alterável na tela, salvo no aparelho
- Rastreador de combate (aba ⚔️): ordem de iniciativa, turnos, rodadas e PV por combatente
- Rolagem de dados: toda notação (2d6, 1d8+3…) nos textos é clicável e rola na hora
- PV dos monstros ajustável na própria ficha durante a sessão
- Anotações do Mestre (📝) por aventura, incluídas na exportação Markdown
- Livro da aventura (aba Livro): documento completo da história em Markdown, dividido em capítulos, com atalhos por seção — usado nas aventuras autorais no lugar do PDF do módulo
- Busca global na página inicial (monstros, NPCs, itens e locais de todas as aventuras)
- Trilha sonora (🎵): barra fixa que troca o clima da mesa — Ambiente, Combate, Tensa, Chefe e Taberna — controlando o Spotify no dispositivo que você já usa (Alexa, celular, PC)
- Backup/restauração do estado de sessão (exporta/importa um JSON na página inicial)
- Sincronização na nuvem (Mais → Sincronização): o estado da sessão abre igual no celular e no PC, protegido pela senha do Mestre
- Locais exploráveis: cada local tem a marca *Explorado*; ao marcar um local ou concluir uma missão, as criaturas do campo `libera_forja` são liberadas para os jogadores na [Forja dos Sonhos](https://github.com/shiruikhan/forja-dos-sonhos)

A navegação é reativa: nomes de NPCs, monstros e itens aparecem como links clicáveis dentro dos textos de missões e ganchos (drill-down), com botão de retorno ao contexto anterior (drill-up).

## Acesso rápido

**[▶ Abrir no GitHub Pages](https://shiruikhan.github.io/Escudo-do-Mestre/)**

## Aventuras incluídas

| Aventura | Status |
|---|---|
| Dragão da Espiral de Gelo | Disponível |
| A Mina Perdida de Phandelver | Disponível |
| A Maldição de Strahd | Disponível |
| A Torre nas Brumas (autoral, título provisório) | Em desenvolvimento |

## Estrutura do projeto

```
escudo-do-mestre/
├── index.html              # Shell da aplicação (SPA)
├── callback.html           # Retorno do OAuth do Spotify (PKCE)
├── manifest.json           # Manifest PWA (instalação na tela inicial)
├── sw.js                   # Service Worker (cache offline-first)
├── tailwind.config.js      # Configuração do build local do Tailwind
├── package.json            # Scripts de build (build:css, validar-dados, gerar-sw)
├── scripts/
│   ├── validar-dados.js    # Valida sintaxe JSON e marcadores de drill-down
│   ├── gerar-sw.js         # Regenera CORE_ASSETS do sw.js e sobe a versão do cache
│   └── testes.js           # Testes unitários das funções puras (npm test)
├── assets/
│   ├── css/
│   │   ├── tailwind-src.css  # Entrada do build (@tailwind base/components/utilities)
│   │   ├── tailwind.css      # CSS gerado e commitado — servido em runtime
│   │   └── styles.css        # Estilos customizados (complementam o Tailwind)
│   └── js/
│       ├── app.js                        # Lógica principal (roteamento por hash, estado, sessão)
│       ├── marcadores.js                 # Mapa de marcadores (compartilhado com o validador)
│       ├── renderers-core.js             # Helpers de renderização compartilhados
│       ├── renderers-combate.js          # Rastreador de combate/iniciativa
│       ├── renderers-bestiario.js        # Bestiário
│       ├── renderers-npcs-itens.js       # NPCs e Itens
│       ├── renderers-ganchos-missoes.js  # Ganchos e Missões
│       ├── renderers-locais.js           # Locais
│       ├── renderers-livro.js            # Livro da aventura (Markdown → capítulos)
│       ├── renderers-condicoes-eventos.js # Condições e Eventos de Estrada
│       ├── renderers-materiais.js        # Materiais de Região (forrageio e biomas)
│       ├── renderers-busca.js            # Índice de busca e exportação Markdown
│       ├── spotify.js                    # Cliente da Spotify Web API (PKCE, sem backend)
│       └── trilha.js                     # Barra fixa de trilha sonora
├── data/
│   ├── aventuras.json      # Índice de aventuras disponíveis
│   ├── materiais-regiao.json # Materiais de região por bioma + regras de forrageio (global)
│   ├── trilha.json         # Catálogo de climas da trilha sonora
│   └── aventuras/
│       ├── dragao-espiral-gelo.json   # Dados completos da aventura
│       ├── mina-perdida-phandelver.json
│       ├── maldicao-de-strahd.json
│       └── torre-nas-brumas.json
│   └── livros/
│       └── torre-nas-brumas.md   # Livro completo da aventura autoral (aba Livro)
├── templates/
│   ├── aventura.schema.json  # JSON Schema comentado (uma description por campo)
│   └── aventura.exemplo.json # Aventura mínima e válida para copiar
└── docs/
    ├── specs/              # Especificações do produto e técnica
    ├── assets/             # Referências (PDFs — ignorados pelo git)
    └── guia-criar-aventura.md # Passo a passo + regras de marcadores + prompt de IA
```

## Como adicionar uma aventura

1. Copie `templates/aventura.exemplo.json` para `data/aventuras/nome-da-aventura.json` e preencha seguindo `templates/aventura.schema.json`.
2. Adicione a entrada correspondente em `data/aventuras.json`.
3. Rode `npm run gerar-sw` — reescreve o `CORE_ASSETS` do `sw.js` e incrementa a versão do cache (sem isso a aventura nova não fica disponível offline).
4. Rode `npm run validar-dados` (veja abaixo).

Guia completo, com a tabela de quais campos aceitam marcador de drill-down e um prompt pronto para gerar o JSON com IA a partir de um módulo: **[docs/guia-criar-aventura.md](docs/guia-criar-aventura.md)**.

## Desenvolvimento (build do CSS)

O Tailwind é gerado **uma vez, localmente, e o CSS resultante é commitado** — não há CDN nem etapa de build em runtime; o site continua sendo servido como HTML/CSS/JS puros. Isso só é necessário se você adicionar/alterar classes Tailwind no HTML ou nos `.js`:

```bash
npm install
npm run build:css   # gera assets/css/tailwind.css a partir das classes usadas
```

## Validar os dados

Antes de commitar uma aventura nova ou editada, valide a sintaxe dos JSONs e os marcadores de drill-down (`npc:`, `bestiario:`, `itens:`, `item:`) usados nos textos:

```bash
npm run validar-dados
```

O script (`scripts/validar-dados.js`, sem dependências externas) verifica se todo `data/*.json` tem sintaxe válida, se `data/aventuras.json` aponta para arquivos existentes, se todo marcador de drill-down corresponde a uma chave real na respectiva seção (`npcs`, `bestiario` ou `itens`), se os arquivos globais (`condicoes.json`, `eventos-estrada.json`) não usam marcadores (eles não têm seções próprias para resolvê-los) e se `sw.js` lista todo `.js`/dado necessário para o app funcionar offline. Sai com código 1 em caso de erro — pode ser plugado em CI.

## Estado de sessão

Status de missões, PV de monstros, combate e anotações ficam em `localStorage` — por aparelho. Para trocar de celular sem perder a sessão, use **Exportar sessão / Importar sessão** no rodapé da página inicial.

## Sincronização e Forja dos Sonhos

Com a sincronização ligada, missões, locais explorados, PV, combate e anotações sobem para o Worker da
Forja dos Sonhos (`forja-dos-sonhos/worker`), que grava `escudo/<aventura>.json` num repositório privado.
O `localStorage` continua sendo a cópia de trabalho: sem rede, o app funciona e sobe tudo quando a conexão volta.
Se o mesmo estado mudou em dois aparelhos, o app pergunta qual versão manter.

**Ligar:** configure `SENHA_MESTRE` no Worker (veja o README do worker) e, numa aventura, toque em
**Mais → Sincronização → Conectar à nuvem**. A senha fica só no aparelho e não entra no backup de sessão.

**O que vai para a Forja:** os campos opcionais `libera_forja` (locais e missões, só `bestiario:`) dizem quais
criaturas os jogadores passam a coletar quando o local é marcado como explorado ou a missão fica *Concluída*.
Deixe de fora quem ainda é segredo: no Dragão da Espiral de Gelo, Cryovain só é liberado na Fortaleza.
As telas de local e missão mostram a lista em **Libera na Forja**.

## Trilha sonora (Spotify)

A barra 🎵 no rodapé é um **controle remoto**: o áudio sai de um dispositivo que já esteja
ligado à sua conta Spotify (Echo/Alexa, celular, PC). Nada toca dentro do navegador.

**Requisitos:** conta **Spotify Premium** (a API de controle de playback não funciona na conta
gratuita) e um app próprio no [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).

**Configuração (uma vez, no botão ⚙ da barra):**

1. No Dashboard, crie um app e marque **apenas `Web API`**.
2. Cadastre os Redirect URIs:
   - `https://shiruikhan.github.io/Escudo-do-Mestre/callback.html` (produção)
   - `http://127.0.0.1:3000/callback.html` (desenvolvimento — o Spotify **recusa** `localhost`,
     use o IP)
3. Copie o **Client ID** e cole no campo do painel ⚙. Nenhum Client ID é versionado neste
   repositório, e o **Client Secret não é usado** — o login usa PKCE, que dispensa segredo.
4. Cole o link de uma playlist em cada clima e toque em **Conectar ao Spotify**.

As 5 playlists já vêm preenchidas em `data/trilha.json` — o passo 4 só é necessário se você
quiser trocá-las. A precedência é **aventura → configuração no ⚙ → padrão do `trilha.json`**.

Uma aventura pode ter trilha própria: o campo opcional `trilha` no JSON da aventura sobrescreve
os climas daquela campanha (veja `templates/aventura.schema.json`).

> **Ao editar `data/trilha.json` depois de publicado:** o service worker é cache-first e a
> versão do cache só sobe quando a *lista* de assets muda, não o conteúdo de um arquivo. Quem
> já tiver o site em cache continua vendo as playlists antigas por **uma** visita. Para trocar
> playlist sem esperar, use o painel ⚙ — a configuração local vence o `trilha.json`.

**Se a Alexa não aparecer na lista de dispositivos:** ela só é listada quando está ativa no
Spotify Connect. Diga "Alexa, tocar Spotify" uma vez e toque em ⟳ para atualizar a lista.

Detalhes de arquitetura, limitações e decisões: [docs/specs/plano-trilha-spotify.md](docs/specs/plano-trilha-spotify.md).

## CI

O workflow em `.github/workflows/ci.yml` roda em todo push/PR na `main`:

```bash
npm run validar-dados   # sintaxe, marcadores e cobertura do sw.js
npm test                # testes unitários dos renderers (scripts/testes.js)
npm run check-sw        # falha se o CORE_ASSETS do sw.js estiver desatualizado
```

Se o `check-sw` falhar, rode `npm run gerar-sw` localmente e commite o `sw.js` atualizado.

## Configurar GitHub Pages

1. Faça push do repositório para o GitHub.
2. Vá em **Settings → Pages**.
3. Em **Source**, selecione `Deploy from a branch` → branch `main` → pasta `/ (root)`.
4. Aguarde o deploy e acesse a URL gerada.

## Tecnologias

- HTML5 + JavaScript vanilla (sem framework)
- [Tailwind CSS](https://tailwindcss.com/) — build local commitado (sem CDN em runtime, veja "Desenvolvimento" abaixo)
- Dados em JSON estático
- GitHub Pages para hospedagem

## Docs

- [Guia — Criar uma Aventura Nova](docs/guia-criar-aventura.md) (com templates prontos para IA)
- [Especificação do Produto](docs/specs/product_spec.md)
- [Especificação Técnica](docs/specs/tech_spec.md)
- [Plano — Trilha Sonora (Spotify)](docs/specs/plano-trilha-spotify.md)
- [System Prompt / Prompt de Desenvolvimento](docs/specs/system_prompt.md)

## Aviso legal e conteúdo

Este é um **projeto pessoal**, mas qualquer pessoa é livre para usar, adaptar e reutilizar. 🙂

O conteúdo das aventuras aqui reunidas (bestiário, NPCs, locais, ganchos, missões e itens) é derivado do **Livro do Jogador** e dos módulos de aventura de **Dungeons & Dragons (edição 2024)** — *Dragão da Espiral de Gelo*, *A Mina Perdida de Phandelver* e *A Maldição de Strahd*. Esse conteúdo provavelmente pertence à **Wizards of the Coast** — eu apenas o reorganizei e adaptei para consulta rápida em mesa. Este projeto **não é oficial** e não é afiliado nem endossado pela Wizards of the Coast, e **não tem fins comerciais**.

*Dungeons & Dragons*, *D&D* e os nomes relacionados são marcas da Wizards of the Coast. Se você detém os direitos e deseja a remoção de algo, basta abrir uma *issue* neste repositório.

As regras genéricas (condições, blocos de estatística de monstros comuns etc.) baseiam-se no **System Reference Document 5.2** ("SRD 5.2"), da Wizards of the Coast LLC, disponível em <https://www.dndbeyond.com/srd> e licenciado sob **Creative Commons Attribution 4.0 International** (<https://creativecommons.org/licenses/by/4.0/legalcode>). Este projeto inclui material do SRD 5.2 nos termos dessa licença. O restante do conteúdo dos módulos de aventura **não** está coberto pelo SRD nem por esta atribuição.

O **código** deste site (HTML/CSS/JS) é open-source sob a licença **MIT** (veja o arquivo [`LICENSE`](LICENSE)) — fique à vontade para copiar, adaptar e reutilizar. _A licença MIT cobre apenas o código, **não** o conteúdo das aventuras._
