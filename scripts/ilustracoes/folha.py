import os, sys, json
from PIL import Image, ImageDraw, ImageFont
av, tipo = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(HERE, "..", "..", "assets", "img", "aventuras", av, tipo)
ids = list(json.load(open(os.path.join(HERE, "prompts", f"{av}.json"), encoding="utf-8"))[tipo])
font = ImageFont.truetype("arial.ttf", 14)
cols = 4 if tipo == "locais" else 7
W = 440 if tipo == "locais" else 256
per = cols * 3
for b in range(0, len(ids), per):
    ims = []
    for i in ids[b:b + per]:
        im = Image.open(f"{P}/{i}.webp"); ims.append((i, im.resize((W, int(im.height * W / im.width)))))
    h = max(im.height for _, im in ims) + 20
    rows = (len(ims) + cols - 1) // cols
    c = Image.new("RGB", (cols * W, rows * h), "white"); d = ImageDraw.Draw(c)
    for k, (i, im) in enumerate(ims):
        x, y = (k % cols) * W, (k // cols) * h
        c.paste(im, (x, y + 20)); d.text((x + 2, y + 3), f"{b+k+1}.{i}"[:34], fill="black", font=font)
    os.makedirs(os.path.join(HERE, "folhas"), exist_ok=True)
    c.save(os.path.join(HERE, "folhas") + f"/{av}-{tipo}-{b//per+1}.jpg", quality=80)
    print(f"folhas/{av}-{tipo}-{b//per+1}.jpg")
