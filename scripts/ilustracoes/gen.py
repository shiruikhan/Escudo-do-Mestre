"""Gera as ilustracoes das aventuras no ComfyUI (Flux 2 Klein) e grava WebP leves no projeto.

uso: python gen.py [aventura ...]                       gera o que falta (sem args = todas em prompts/)
     python gen.py --so-converter [aventura ...]        reconverte os PNG de raw/ para WebP
     AV=<aventura> python gen.py --regerar <arq.json> <salt>
                                                        regera {"tipo/id": prompt} com outra seed
Ver README.md.
"""
import sys, os, json, time, uuid, glob, zlib, urllib.request, urllib.parse
from PIL import Image

HOST = "http://192.168.2.159:8188"
HERE = os.path.dirname(os.path.abspath(__file__))
PROMPTS = os.path.join(HERE, "prompts")
RAW = os.path.join(HERE, "raw")
PROJ = os.path.normpath(os.path.join(HERE, "..", "..", "assets", "img", "aventuras"))

STYLE = ("Painterly dark fantasy illustration, digital oil painting, visible brushwork, rich textures, "
         "dramatic chiaroscuro lighting, muted earthy palette with warm gold accents, highly detailed, "
         "tabletop RPG book art. ")
SUFIXO = {
    "npcs": " Character portrait, head and shoulders, centered, face clearly visible.",
    "bestiario": " Creature illustration, full figure visible, centered.",
    "itens": " Single object centered on a dark plain background, still life.",
    "locais": " Wide cinematic establishing shot.",
}
# tamanho de geracao / tamanho final (WebP)
GER = {"npcs": (768, 1024), "bestiario": (768, 1024), "itens": (832, 832), "locais": (1216, 688)}
FINAL = {"npcs": (420, 560), "bestiario": (420, 560), "itens": (420, 420), "locais": (880, 498)}
MINI = 112
AV = os.environ.get("AV", "dragao-espiral-gelo")
QUAL = 68


def wf_klein(prompt, size, seed, prefix):
    return {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": "flux-2-klein-4b-fp8.safetensors", "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen_3_4b.safetensors", "type": "flux2"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": "flux2-vae.safetensors"}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["2", 0], "text": prompt}},
        "6": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["5", 0]}},
        "7": {"class_type": "EmptyFlux2LatentImage", "inputs": {"width": size[0], "height": size[1], "batch_size": 1}},
        "8": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["5", 0], "negative": ["6", 0], "latent_image": ["7", 0],
                                                   "seed": seed, "steps": 4, "cfg": 1.0, "sampler_name": "euler", "scheduler": "simple", "denoise": 1.0}},
        "9": {"class_type": "VAEDecode", "inputs": {"samples": ["8", 0], "vae": ["3", 0]}},
        "10": {"class_type": "SaveImage", "inputs": {"images": ["9", 0], "filename_prefix": prefix}},
    }


def post(path, data):
    r = urllib.request.Request(HOST + path, json.dumps(data).encode(), {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(r, timeout=60))


def gerar(prompt, size, seed, dst):
    pid = post("/prompt", {"prompt": wf_klein(prompt, size, seed, "escudo"), "client_id": str(uuid.uuid4())})["prompt_id"]
    for _ in range(600):
        time.sleep(1.5)
        hist = json.load(urllib.request.urlopen(f"{HOST}/history/{pid}", timeout=30))
        if pid in hist:
            st = hist[pid]["status"]
            if st.get("status_str") == "error":
                raise RuntimeError(json.dumps(st)[-400:])
            for n in hist[pid]["outputs"].values():
                for im in n.get("images", []):
                    q = urllib.parse.urlencode({"filename": im["filename"], "subfolder": im["subfolder"], "type": im["type"]})
                    data = urllib.request.urlopen(f"{HOST}/view?{q}", timeout=120).read()
                    os.makedirs(os.path.dirname(dst), exist_ok=True)
                    open(dst, "wb").write(data)
                    return dst
            raise RuntimeError("sem imagem")
    raise TimeoutError(dst)


def converter(png, tipo, out_base):
    im = Image.open(png).convert("RGB")
    w, h = im.size
    m = 0.06
    im = im.crop((int(w * m), int(h * m), int(w * (1 - m)), int(h * (1 - m))))
    os.makedirs(os.path.dirname(out_base), exist_ok=True)
    im.resize(FINAL[tipo], Image.LANCZOS).save(out_base + ".webp", "WEBP", quality=QUAL, method=6)
    # miniatura quadrada: retratos recortam pelo terco de cima (rosto)
    w, h = im.size
    s = min(w, h)
    left = (w - s) // 2
    top = 0 if tipo in ("npcs", "bestiario") and h > w else (h - s) // 2
    if tipo in ("npcs", "bestiario") and h > w:
        top = int((h - s) * 0.15)
    im.crop((left, top, left + s, top + s)).resize((MINI, MINI), Image.LANCZOS).save(out_base + "-mini.webp", "WEBP", quality=QUAL, method=6)


def itens(avs):
    for f in sorted(glob.glob(os.path.join(PROMPTS, "*.json"))):
        av = os.path.splitext(os.path.basename(f))[0]
        if avs and av not in avs:
            continue
        d = json.load(open(f, encoding="utf-8"))
        for tipo in ("npcs", "bestiario", "locais", "itens"):
            for id_, p in d.get(tipo, {}).items():
                yield av, tipo, id_, p


def regerar(fixes, salt):
    for chave, p in fixes.items():
        tipo, id_ = chave.split("/")
        av = AV
        png = os.path.join(RAW, av, tipo, id_ + ".png")
        seed = zlib.crc32(f"{av}/{tipo}/{id_}/{salt}".encode()) & 0x7FFFFFFF
        t = time.time()
        gerar(STYLE + p.strip() + SUFIXO[tipo], GER[tipo], seed, png)
        converter(png, tipo, os.path.join(PROJ, av, tipo, id_))
        print(f"regerado {chave} {time.time()-t:.0f}s", flush=True)


def main():
    args = sys.argv[1:]
    if args and args[0] == "--regerar":
        regerar(json.load(open(args[1], encoding="utf-8")), args[2] if len(args) > 2 else "v2")
        return
    so_conv = "--so-converter" in args
    avs = [a for a in args if not a.startswith("--")]
    todos = list(itens(avs))
    print(f"{len(todos)} imagens", flush=True)
    for k, (av, tipo, id_, p) in enumerate(todos, 1):
        png = os.path.join(RAW, av, tipo, id_ + ".png")
        out = os.path.join(PROJ, av, tipo, id_)
        t = time.time()
        try:
            if not os.path.exists(png):
                if so_conv:
                    continue
                seed = zlib.crc32(f"{av}/{tipo}/{id_}".encode()) & 0x7FFFFFFF
                gerar(STYLE + p.strip() + SUFIXO[tipo], GER[tipo], seed, png)
            if so_conv or not os.path.exists(out + ".webp"):
                converter(png, tipo, out)
            print(f"[{k}/{len(todos)}] {av}/{tipo}/{id_} {time.time()-t:.0f}s", flush=True)
        except Exception as e:
            print(f"[{k}/{len(todos)}] ERRO {av}/{tipo}/{id_}: {e}", flush=True)
    print("FIM", flush=True)


if __name__ == "__main__":
    main()
