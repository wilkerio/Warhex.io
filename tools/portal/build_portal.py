"""Builds the package for game portals (Poki, CrazyGames): a zip with index.html at the root.

Usage (from the repo root, after `npm run build` in client/):  python tools/portal/build_portal.py
Output: portal-build/warhex-portal.zip  (and the unzipped folder portal-build/site)

What goes in: index.html, style.css, consent.js, ads.js, dist/ and assets/ (without the music, which the portals
do not need and which would eat the 50 MB initial-download limit). Guides, sitemap, robots, src/ and node_modules stay out.
"""
import os
import shutil
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CLIENT = os.path.join(ROOT, "client")
OUT = os.path.join(ROOT, "portal-build")
SITE = os.path.join(OUT, "site")

FILES = ["index.html", "style.css", "consent.js", "ads.js"]
DIRS = ["dist", "assets"]
SKIP_DIRS = {os.path.join("assets", "music")}


def main():
    if not os.path.isfile(os.path.join(CLIENT, "dist", "index.js")):
        sys.exit("client/dist/index.js not found: run `npm run build` in client/ first.")
    shutil.rmtree(OUT, ignore_errors=True)
    os.makedirs(SITE)
    for name in FILES:
        shutil.copy2(os.path.join(CLIENT, name), os.path.join(SITE, name))
    for d in DIRS:
        for folder, subdirs, files in os.walk(os.path.join(CLIENT, d)):
            rel = os.path.relpath(folder, CLIENT)
            subdirs[:] = [s for s in subdirs if os.path.join(rel, s) not in SKIP_DIRS]
            for f in files:
                if f.endswith((".map", ".LICENSE.txt")):
                    continue
                dst = os.path.join(SITE, rel)
                os.makedirs(dst, exist_ok=True)
                shutil.copy2(os.path.join(folder, f), os.path.join(dst, f))

    zip_path = os.path.join(OUT, "warhex-portal.zip")
    count, size = 0, 0
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        for folder, _, files in os.walk(SITE):
            for f in files:
                full = os.path.join(folder, f)
                z.write(full, os.path.relpath(full, SITE).replace(os.sep, "/"))
                count += 1
                size += os.path.getsize(full)
    print(f"{count} files, {size / 1048576:.1f} MB unzipped, zip {os.path.getsize(zip_path) / 1048576:.1f} MB -> {zip_path}")


if __name__ == "__main__":
    main()
