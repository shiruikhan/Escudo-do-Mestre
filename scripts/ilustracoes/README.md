# Ilustrações das aventuras

Imagens de NPCs, monstros, itens e locais exibidas no app (miniatura nas listas e
ilustração no topo da ficha). Só aparecem nas aventuras com `"ilustracoes": true`
no JSON; o caminho é por convenção:

    assets/img/aventuras/<aventura>/<tipo>/<id>.webp        (ficha)
    assets/img/aventuras/<aventura>/<tipo>/<id>-mini.webp   (lista, 112 px)

`<tipo>` é `npcs`, `bestiario`, `itens` ou `locais`; `<id>` é a chave da entidade no JSON.

## Como foram geradas

- **Modelo:** Flux 2 Klein 4B (fp8) no ComfyUI (`http://192.168.2.159:8188`), 4 passos,
  encoder `qwen_3_4b`, VAE `flux2-vae`. ~5 s por imagem numa RTX 4060.
- **Prompts:** `prompts/<aventura>.json` (`{"tipo": {"id": "prompt em inglês"}}`), escritos a
  partir das descrições do JSON. O `gen.py` acrescenta o estilo comum (`STYLE`) e um sufixo por tipo.
- **Seed:** determinística (`crc32("aventura/tipo/id")`): rodar de novo com o mesmo prompt
  reproduz a mesma imagem.
- **Conversão:** recorte de 6% nas bordas (remove assinaturas/logos falsos que o Flux inventa
  nos cantos), WebP qualidade 68: retratos 420×560, itens 420×420, locais 880×498, miniatura 112×112.
  Total das 4 aventuras: ~11 MB.
- **Torre nas Brumas:** usa a arte do livro v2 (`assets/img/torre-nas-brumas-v2/`), convertida
  por `livro_torre.py` sobre o fundo escuro do app; só *Tratado das Brumas* e *Carta de Alicent*
  são geradas. Os prompts completos (não usados) estão em `prompts/_referencia/`.

## Uso

```
python gen.py dragao-espiral-gelo            # gera só o que falta (PNG em raw/ + WebP)
python gen.py --so-converter                 # refaz os WebP a partir de raw/ (ex.: mudou o tamanho)
AV=maldicao-de-strahd python gen.py --regerar correcoes/arquivo.json v4
python folha.py maldicao-de-strahd npcs      # folhas de contato em folhas/ para curadoria
python livro_torre.py                        # reconverte a arte do livro da Torre
```

`--regerar` recebe `{"tipo/id": "prompt completo"}` e usa outra seed (o `salt`).
`correcoes/` guarda os prompts usados na curadoria.

`raw/` (PNGs originais, ~470 MB) e `folhas/` ficam fora do git.

## Lições da curadoria

O Flux 2 Klein, neste estilo:
- põe **orelhas de elfo** em humanos e anões. Comece o prompt com
  `A HUMAN (not an elf): small round human ears, no pointed ears.`;
- **acrescenta pessoas** em cenas de criaturas e paisagens. Use "no people", "only the X";
- dá **rosto ou corpo a criaturas amorfas** (gosmas, fogo-fátuo, enxames). Use "formless, no face" ou "top-down view of a puddle";
- confunde **alaúde** com violão/violino. Descreva o fundo abaulado em gomos e o cravelhal dobrado a 90°;
- erra **centauros** (cabeça de cavalo, cavaleiro montado). Reaproveite um prompt que funcionou e gere variantes;
- às vezes escreve **títulos falsos** no topo. Use "plain dark background, no title, no lettering";
- tende a **roupas modernas**. Use "medieval".
