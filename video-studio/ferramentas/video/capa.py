"""Gera prévias da capa como aparece em cada lugar.

Uso: python ferramentas/video/capa.py <pasta-do-reel>
Lê   <pasta>/png/slide-01.png (capa 1080x1920 exportada de capa.html)
Gera <pasta>/capa.png          (9:16, para TikTok/Reels/Shorts)
     <pasta>/capa-grid-3x4.png (corte do grid do Instagram)
     <pasta>/capa-feed-4x5.png (corte do feed/LinkedIn)
     <pasta>/capa-previa.png   (as três lado a lado + miniatura no tamanho do grid)
"""
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageDraw

pasta = Path(sys.argv[1])
origem = pasta / "png" / "slide-01.png"
capa = Image.open(origem).convert("RGB")
shutil.copy(origem, pasta / "capa.png")


def corte(alt):
    topo = (1920 - alt) // 2
    return capa.crop((0, topo, 1080, topo + alt))


g34, f45 = corte(1440), corte(1350)
g34.save(pasta / "capa-grid-3x4.png")
f45.save(pasta / "capa-feed-4x5.png")

# prévia: 9:16, 3:4, 4:5 e miniatura do grid (~1/3 da tela do celular)
h = 640
pecas = [capa, g34, f45]
larg = [int(p.width * h / p.height) for p in pecas]
mini = g34.resize((130, 173))
tela = Image.new("RGB", (sum(larg) + 60 * 4 + 200, h + 110), "#C9CFD6")
d = ImageDraw.Draw(tela)
x = 60
for p, w, rot in zip(pecas, larg, ["9:16  TikTok / Reels", "3:4  grid do perfil", "4:5  feed / LinkedIn"]):
    tela.paste(p.resize((w, h)), (x, 60))
    d.text((x, 20), rot, fill="#0F1E33")
    x += w + 60
tela.paste(mini, (x, 60))
d.text((x, 20), "miniatura real", fill="#0F1E33")
tela.save(pasta / "capa-previa.png")
print(f"ok: capa.png, capa-grid-3x4.png, capa-feed-4x5.png, capa-previa.png em {pasta}")
