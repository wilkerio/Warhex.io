"""Empacota uma peça em ZIP para baixar pelo painel.

Uso: python ferramentas/painel/baixar.py <pasta-da-peca> <jpg|png> <saida.zip>
Inclui slides (png/ ou PNGs da pasta), capas, MP4 e publicacao.md.
Em JPEG, transparência vira fundo branco.
"""
import io
import sys
import zipfile
from pathlib import Path

from PIL import Image


def para_jpeg(caminho: Path) -> bytes:
    img = Image.open(caminho)
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        fundo = Image.new("RGB", img.size, (255, 255, 255))
        fundo.paste(img, mask=img.split()[-1])
        img = fundo
    else:
        img = img.convert("RGB")
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=95, optimize=True, progressive=True)
    return buf.getvalue()


def main() -> None:
    pasta, formato, saida = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
    slides = sorted((pasta / "png").glob("*.png")) or sorted(
        p for p in pasta.glob("*.png") if not p.name.startswith("capa")
    )
    capas = sorted(pasta.glob("capa*.png"))
    videos = sorted(pasta.glob("*.mp4"))
    if videos:  # em reel, png/ guarda só quadros de revisão
        slides = []

    with zipfile.ZipFile(saida, "w", zipfile.ZIP_DEFLATED) as z:
        for grupo, destino in ((slides, "slides"), (capas, "capa")):
            for p in grupo:
                if formato == "jpg":
                    z.writestr(f"{destino}/{p.stem}.jpg", para_jpeg(p))
                else:
                    z.write(p, f"{destino}/{p.name}")
        for v in videos:
            z.write(v, v.name, compress_type=zipfile.ZIP_STORED)
        pub = pasta / "publicacao.md"
        if pub.exists():
            z.write(pub, "publicacao.md")


if __name__ == "__main__":
    main()
