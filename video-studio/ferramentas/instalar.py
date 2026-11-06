"""Verifica e instala tudo que o sistema de conteúdo precisa.

Uso: python ferramentas/instalar.py          (verifica e instala o que faltar)
     python ferramentas/instalar.py --checar (só verifica)
"""
import shutil
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
SO_CHECAR = "--checar" in sys.argv
problemas = []


def rodar(cmd, **kw):
    return subprocess.run(cmd, cwd=RAIZ, shell=isinstance(cmd, str), capture_output=True, text=True, **kw)


def item(nome, ok, dica=""):
    print(f"  [{'ok' if ok else '!!'}] {nome}" + ("" if ok else f" -> {dica}"))
    if not ok:
        problemas.append(nome)


print("Sistema de conteúdo — verificação\n")

# Node + npm
node = shutil.which("node")
item("Node.js", bool(node), "instale o Node 20+ em https://nodejs.org (ou: winget install OpenJS.NodeJS.LTS)")

# dependências npm + Chromium do Playwright
if node:
    tem_pw = (RAIZ / "node_modules" / "playwright").exists()
    if not tem_pw and not SO_CHECAR:
        print("  ... npm install")
        rodar("npm install")
        tem_pw = (RAIZ / "node_modules" / "playwright").exists()
    item("Playwright (npm)", tem_pw, "rode: npm install")
    if tem_pw:
        # install é idempotente: rápido quando já existe
        if SO_CHECAR:
            import os
            base = Path(os.environ.get("PLAYWRIGHT_BROWSERS_PATH") or Path(os.environ.get("LOCALAPPDATA", Path.home())) / "ms-playwright")
            instalado = any(base.glob("chromium*"))
        else:
            instalado = rodar("npx playwright install chromium").returncode == 0
        item("Chromium do Playwright", instalado, "rode: npx playwright install chromium")

# Python + pacotes
item(f"Python {sys.version.split()[0]}", sys.version_info >= (3, 10), "instale Python 3.10+")
faltando = []
for mod in ("edge_tts", "numpy", "PIL"):
    try:
        __import__(mod)
    except ImportError:
        faltando.append(mod)
if faltando and not SO_CHECAR:
    print("  ... pip install -r requirements.txt")
    rodar([sys.executable, "-m", "pip", "install", "-r", "requirements.txt"])
    faltando = [m for m in faltando if rodar([sys.executable, "-c", f"import {m}"]).returncode != 0]
item("Pacotes Python (edge-tts, numpy, pillow)", not faltando, "rode: pip install -r requirements.txt")

# ffmpeg
item("ffmpeg", bool(shutil.which("ffmpeg")), "instale: winget install Gyan.FFmpeg  (depois reabra o terminal)")

# chaves opcionais
env = RAIZ / ".env"
texto = env.read_text(encoding="utf-8") if env.exists() else ""
tem_chave = any(l.split("=", 1)[1].strip() for l in texto.splitlines() if l.startswith(("PEXELS_API_KEY=", "UNSPLASH_ACCESS_KEY=")) and "=" in l)
print(f"  [{'ok' if tem_chave else '--'}] Chaves de banco de imagem (opcional)" + ("" if tem_chave else " -> sem chave usa só Openverse; veja .env.example"))

# empresas cadastradas
empresas = sorted(p.parent.name for p in (RAIZ / "marcas").glob("*/briefing.md"))
print(f"\nEmpresas cadastradas: {', '.join(empresas) if empresas else 'nenhuma — use /cadastrar-empresa'}")
print("\nTudo pronto." if not problemas else f"\nPendente: {', '.join(problemas)}")
sys.exit(1 if problemas else 0)
