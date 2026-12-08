"""Repara buracos da arte v2 da Torre (Robin e Alicent).

O recorte de fundo do livro v2 (p-02-t.png, p-03-t.png) apagou areas claras dentro da figura
(parte do rosto, brilhos da armadura): sobre o fundo escuro do app viravam manchas pretas.
Este script reconstroi so esses buracos internos com inpainting mascarado no ComfyUI
(Flux 2 Klein + ReferenceLatent da propria imagem, para manter o traco) e grava
<arquivo>-r.png ao lado do original, que fica intocado. livro_torre.py usa os -r.png.

uso: python reparar_torre.py [seed ...]     (gera uma versao por seed em raw/_torre/ para escolher)
     python reparar_torre.py --aplicar p-02=<seed> p-03=<seed>
"""
import os, sys, json, uuid, time, urllib.request, urllib.parse
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen

V2 = os.path.normpath(os.path.join(gen.HERE, "..", "..", "assets", "img", "torre-nas-brumas-v2"))
TMP = os.path.join(gen.RAW, "_torre")
PAPEL = (236, 229, 214)
GW, GH = 1024, 1536  # 2:3, multiplo de 16
ESTILO = ("Ink and watercolor fantasy illustration, crisp black ink linework with fine crosshatching, "
          "muted desaturated washes, tabletop RPG book art, same style as the reference image. ")
ALVOS = {
    "p-02": {  # Robin, a Necromante
        "prompt": ESTILO + "A young pale half-elf necromancer with short dark green-black hair and a crown of bone spikes, "
                  "pointed elf ears, a complete calm serious face with small nose and closed lips, greyish pale skin, "
                  "tattered pale green robes with a necklace of fangs, riding a skeletal horse.",
        "excluir": [],
    },
    "p-03": {  # Alicent
        "prompt": ESTILO + "A young half-elf paladin woman with curly red hair, a grey headband and two long red braids "
                  "flying in the wind, pointed elf ears, a complete freckled face with small nose and soft pink closed lips, "
                  "fair skin, riveted grey plate armor with black fishnet mail at the joints.",
        "excluir": [(670, 638)],  # vao entre o braco e a cintura: fundo de verdade
    },
}
MAX_BURACO = 20000  # acima disso e vao entre as pernas: fundo de verdade
LIMIAR = 250  # alfa abaixo disso conta como buraco (pega tambem a borda semitransparente)


CANAL = 5  # buracos ligados ao fundo externo por fios mais finos que 2*CANAL px contam como internos


def buracos(alpha, excluir):
    # fundo externo de verdade: regiao transparente ligada a borda depois de cortar os canais finos
    vazio = alpha < 128
    nucleo = ndimage.binary_erosion(vazio, iterations=CANAL)
    lab, _ = ndimage.label(nucleo)
    ids = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    externo = np.isin(lab, ids[ids > 0])
    externo = ndimage.binary_dilation(externo, iterations=CANAL + 3) & (alpha < LIMIAR)
    t = (alpha < LIMIAR) & ~externo
    lab, n = ndimage.label(t)
    tam = ndimage.sum(t, lab, range(1, n + 1))
    fora = {lab[y, x] for x, y in excluir if t[y, x]}
    m = np.zeros_like(t)
    for i in range(1, n + 1):
        if i in fora or tam[i - 1] > MAX_BURACO:
            continue
        m |= lab == i
    return m


def preparar(nome):
    im = Image.open(os.path.join(V2, nome + "-t.png")).convert("RGBA")
    a = np.array(im)
    mask = buracos(a[..., 3], ALVOS[nome]["excluir"])
    # fundo de papel, como no livro; buracos pre-preenchidos com a media borrada da vizinhanca
    rgb = a[..., :3].astype(float)
    op = (a[..., 3] / 255.0)[..., None]
    rgb = rgb * op + np.array(PAPEL) * (1 - op)
    known = ~mask
    acc = np.zeros_like(rgb); w = np.zeros(mask.shape)
    for r in (4, 10, 24, 48):
        k = Image.fromarray(known.astype(np.uint8) * 255).filter(ImageFilter.BoxBlur(r))
        kv = np.array(k) / 255.0
        c = np.stack([np.array(Image.fromarray((rgb[..., i] * known).astype(np.uint8)).filter(ImageFilter.BoxBlur(r)))
                      for i in range(3)], -1)
        sel = (w == 0) & (kv > 0.05) & mask
        acc[sel] = c[sel] / kv[sel][..., None]; w[sel] = 1
    rgb[mask] = acc[mask]
    alpha = np.where(ndimage.binary_dilation(mask, iterations=3), 0, 255).astype(np.uint8)
    # cor e alfa redimensionados em separado: o resize de RGBA pre-multiplica e zeraria a cor dos buracos
    cor = Image.fromarray(rgb.clip(0, 255).astype(np.uint8)).resize((GW, GH), Image.LANCZOS)
    alf = Image.fromarray(alpha).resize((GW, GH), Image.NEAREST)
    up = cor.convert("RGBA"); up.putalpha(alf)
    return im, mask, up


def upload(img, nome):
    import io
    b = io.BytesIO(); img.save(b, "PNG")
    bound = uuid.uuid4().hex
    body = (f"--{bound}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"{nome}\"\r\n"
            f"Content-Type: image/png\r\n\r\n").encode() + b.getvalue() + \
           f"\r\n--{bound}\r\nContent-Disposition: form-data; name=\"overwrite\"\r\n\r\ntrue\r\n--{bound}--\r\n".encode()
    r = urllib.request.Request(gen.HOST + "/upload/image", body, {"Content-Type": f"multipart/form-data; boundary={bound}"})
    return json.load(urllib.request.urlopen(r, timeout=60))["name"]


def wf(img_name, prompt, seed):
    return {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": "flux-2-klein-4b-fp8.safetensors", "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen_3_4b.safetensors", "type": "flux2"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": "flux2-vae.safetensors"}},
        "4": {"class_type": "LoadImage", "inputs": {"image": img_name}},
        "5": {"class_type": "VAEEncode", "inputs": {"pixels": ["4", 0], "vae": ["3", 0]}},
        "6": {"class_type": "SetLatentNoiseMask", "inputs": {"samples": ["5", 0], "mask": ["4", 1]}},
        "7": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["2", 0], "text": prompt}},
        "8": {"class_type": "ReferenceLatent", "inputs": {"conditioning": ["7", 0], "latent": ["5", 0]}},
        "9": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["7", 0]}},
        "10": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["8", 0], "negative": ["9", 0],
                                                    "latent_image": ["6", 0], "seed": seed, "steps": 8, "cfg": 1.0,
                                                    "sampler_name": "euler", "scheduler": "simple", "denoise": 0.9}},
        "11": {"class_type": "VAEDecode", "inputs": {"samples": ["10", 0], "vae": ["3", 0]}},
        "12": {"class_type": "SaveImage", "inputs": {"images": ["11", 0], "filename_prefix": "torre-reparo"}},
    }


def rodar(workflow, dst):
    pid = gen.post("/prompt", {"prompt": workflow, "client_id": str(uuid.uuid4())})["prompt_id"]
    for _ in range(1200):
        time.sleep(1.5)
        h = json.load(urllib.request.urlopen(f"{gen.HOST}/history/{pid}", timeout=30))
        if pid in h:
            if h[pid]["status"].get("status_str") == "error":
                raise RuntimeError(json.dumps(h[pid]["status"])[-600:])
            for n in h[pid]["outputs"].values():
                for im in n.get("images", []):
                    q = urllib.parse.urlencode({"filename": im["filename"], "subfolder": im["subfolder"], "type": im["type"]})
                    open(dst, "wb").write(urllib.request.urlopen(f"{gen.HOST}/view?{q}", timeout=120).read())
                    return dst
    raise TimeoutError(dst)


def compor(nome, gerada):
    im, mask, _ = preparar(nome)
    g = Image.open(gerada).convert("RGB").resize(im.size, Image.LANCZOS)
    a = np.array(im)
    area = ndimage.binary_dilation(mask, iterations=2)
    a[area, :3] = np.array(g)[area]
    a[area, 3] = 255
    return Image.fromarray(a, "RGBA")


def main():
    args = sys.argv[1:]
    os.makedirs(TMP, exist_ok=True)
    if args and args[0] == "--aplicar":
        for par in args[1:]:
            nome, seed = par.split("=")
            out = os.path.join(V2, nome + "-r.png")
            compor(nome, os.path.join(TMP, f"{nome}-{seed}.png")).save(out, optimize=True)
            print("gravado", out)
        return
    seeds = [int(s) for s in args] or [11, 22, 33]
    for nome, cfg in ALVOS.items():
        _, mask, up = preparar(nome)
        print(nome, "buracos a reparar:", int(mask.sum()), "px", flush=True)
        up_name = upload(up, f"torre-{nome}-buracos.png")
        for s in seeds:
            dst = os.path.join(TMP, f"{nome}-{s}.png")
            rodar(wf(up_name, cfg["prompt"], s), dst)
            compor(nome, dst).save(os.path.join(TMP, f"{nome}-{s}-composta.png"))
            print("ok", nome, s, flush=True)


if __name__ == "__main__":
    main()
