"""Converte as ilustracoes do livro v2 da Torre para o formato do app (WebP leve)."""
import os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import gen
SRC = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "img", "torre-nas-brumas-v2"))
OUT = os.path.join(gen.PROJ, "torre-nas-brumas")
FUNDO = (26, 27, 30)
MAPA = {
    "npcs": {"vessaly": "p-01-t.png", "robin": "p-02-r.png", "alicent": "p-03-r.png",
             "porteiro-sem-rosto": "p-04-t.png", "bibliotecario": "p-05-t.png"},
    "bestiario": {"esquecido": "s-01-t.png", "eco": "s-02-t.png", "cao-da-bruma": "s-03-t.png",
                  "convidado-de-cera": "s-04-t.png", "reflexo": "s-05-t.png", "enxame-de-tracas": "s-06-t.png",
                  "morto-de-robin": "s-07-t.png", "cavalo-esqueleto-de-robin": "i-07-t.png",
                  "bibliotecario": "p-05-t.png", "robin-necromante": "p-02-r.png",
                  "alicent-esvaziada": "a-08-t.png", "vessaly-arquimaga": "o-01-t.png"},
    "itens": {"carta-tarokka": "h-01.jpg"},
    "locais": {"phandalin-sitiada": "i-08-t.png", "torre-nas-brumas": "i-10-t.png"},
}

def chapar(im):
    im = im.convert("RGBA")
    bbox = im.getchannel("A").getbbox() or (0, 0) + im.size
    im = im.crop(bbox)
    bg = Image.new("RGBA", im.size, FUNDO + (255,))
    bg.alpha_composite(im)
    return bg.convert("RGB")

def caber(im, tam, preencher):
    W, H = tam
    if preencher:  # cobre o quadro (cenas): recorte central
        s = max(W / im.width, H / im.height)
        r = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        l, t = (r.width - W) // 2, (r.height - H) // 2
        return r.crop((l, t, l + W, t + H))
    s = min(W * 0.94 / im.width, H * 0.94 / im.height)
    r = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    c = Image.new("RGB", tam, FUNDO)
    c.paste(r, ((W - r.width) // 2, (H - r.height) // 2))
    return c

for tipo, m in MAPA.items():
    os.makedirs(os.path.join(OUT, tipo), exist_ok=True)
    for id_, f in m.items():
        im = chapar(Image.open(os.path.join(SRC, f)))
        cena = tipo == "locais" or f.startswith(("a-", "i-", "o-", "h-"))
        base = os.path.join(OUT, tipo, id_)
        caber(im, gen.FINAL[tipo], cena).save(base + ".webp", "WEBP", quality=gen.QUAL, method=6)
        # miniatura: personagem isolado -> quadrado do topo (rosto); cena -> centro
        s = min(im.width, im.height)
        if cena:
            q = im.crop(((im.width - s) // 2, (im.height - s) // 2, (im.width + s) // 2, (im.height + s) // 2))
        else:
            q = im.crop(((im.width - s) // 2, 0, (im.width + s) // 2, s))
        q.resize((gen.MINI, gen.MINI), Image.LANCZOS).save(base + "-mini.webp", "WEBP", quality=gen.QUAL, method=6)
        print(tipo, id_, os.path.getsize(base + ".webp") // 1024, "KB")
