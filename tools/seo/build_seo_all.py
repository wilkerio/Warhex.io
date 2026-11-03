# Builds the guide pages in 3 languages: PT-BR at /<slug>/, English at /en/<slug>/, Spanish at /es/<slug>/.
import html
import json
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

# the Portuguese pages live in the first builder; run it without writing anything
src = open(os.path.join(HERE, "build_seo.py"), encoding="utf8").read()
src = src.rsplit("\nmain()", 1)[0]
ns = {}
exec(compile(src, "build_seo.py", "exec"), ns)
PT_PAGES = ns["PAGES"]
hex_svg = ns["hex_svg"]
ROOT, SITE, DATE, GAME, DISCORD, YOUTUBE, OG = (ns[k] for k in ("ROOT", "SITE", "DATE", "GAME", "DISCORD", "YOUTUBE", "OG"))

from seo_i18n_en import EN
from seo_i18n_es import ES

E = html.escape
LANGS = ["pt", "en", "es"]
HREFLANG = {"pt": "pt-BR", "en": "en", "es": "es"}
OGLOC = {"pt": "pt_BR", "en": "en_US", "es": "es_ES"}
PREFIX = {"pt": "", "en": "/en", "es": "/es"}

UI = {
    "pt": dict(
        play="Jogar", discord="Entrar no Discord", next_h="Pronto para jogar?",
        next_p="Abra o jogo no navegador, sem baixar nada. A primeira partida leva menos de um minuto para começar.",
        related="Outros guias", g_guides="Guias", g_comm="Comunidade", g_news="Novidades do jogo", g_en="Em inglês",
        g_legal="Legal", privacy="Privacidade", terms="Termos de uso",
        fine="Warhex.io é um jogo independente, sem afiliação com o bloble.io ou com qualquer outro jogo citado. Contato: contact@warhex.io",
        home_aria="Warhex.io, página inicial do jogo", nav_aria="Guias", lang_aria="Idioma",
        faq_h="Respostas rápidas", faq_more_h="Quer saber mais?",
        faq_more='Leia o guia <a href="__LINK_como-jogar__">Como jogar</a> ou entre no <a href="__DISCORD__" rel="noopener">Discord</a> e fale com a gente.',
        nav=[("como-jogar", "Como jogar"), ("chefes-do-mundo", "Chefes"), ("clas-e-traicao", "Clãs"), ("skins-e-temporadas", "Skins"), ("sequencia-diaria", "Sequência"), ("perguntas-frequentes", "FAQ")],
        short={"o-que-e-warhex": "O que é Warhex.io", "como-jogar": "Como jogar", "chefes-do-mundo": "Chefes do mundo", "clas-e-traicao": "Clãs e traição",
               "skins-e-temporadas": "Skins e temporadas", "sequencia-diaria": "Sequência diária", "alternativa-ao-bloble-io": "Alternativa ao bloble.io",
               "perguntas-frequentes": "Perguntas frequentes"},
    ),
    "en": dict(
        play="Play", discord="Join Discord", next_h="Ready to play?",
        next_p="Open the game in your browser, nothing to download. Your first match takes less than a minute to start.",
        related="More guides", g_guides="Guides", g_comm="Community", g_news="Game updates", g_en="More in English",
        g_legal="Legal", privacy="Privacy", terms="Terms of use",
        fine="Warhex.io is an independent game, not affiliated with bloble.io or any other game mentioned. Contact: contact@warhex.io",
        home_aria="Warhex.io, game home page", nav_aria="Guides", lang_aria="Language",
        faq_h="Quick answers", faq_more_h="Want to know more?",
        faq_more='Read the <a href="__LINK_como-jogar__">How to play</a> guide or join our <a href="__DISCORD__" rel="noopener">Discord</a> and talk to us.',
        nav=[("como-jogar", "How to play"), ("chefes-do-mundo", "Bosses"), ("clas-e-traicao", "Clans"), ("skins-e-temporadas", "Skins"), ("sequencia-diaria", "Streak"), ("perguntas-frequentes", "FAQ")],
        short={"o-que-e-warhex": "What is Warhex.io", "como-jogar": "How to play", "chefes-do-mundo": "World bosses", "clas-e-traicao": "Clans and betrayal",
               "skins-e-temporadas": "Skins and seasons", "sequencia-diaria": "Daily streak", "alternativa-ao-bloble-io": "bloble.io alternative",
               "perguntas-frequentes": "FAQ"},
    ),
    "es": dict(
        play="Jugar", discord="Entrar en Discord", next_h="¿Listo para jugar?",
        next_p="Abre el juego en el navegador, sin descargar nada. Tu primera partida tarda menos de un minuto en empezar.",
        related="Otras guías", g_guides="Guías", g_comm="Comunidad", g_news="Novedades del juego", g_en="Más en inglés",
        g_legal="Legal", privacy="Privacidad", terms="Términos de uso",
        fine="Warhex.io es un juego independiente, sin afiliación con bloble.io ni con ningún otro juego citado. Contacto: contact@warhex.io",
        home_aria="Warhex.io, página de inicio del juego", nav_aria="Guías", lang_aria="Idioma",
        faq_h="Respuestas rápidas", faq_more_h="¿Quieres saber más?",
        faq_more='Lee la guía <a href="__LINK_como-jogar__">Cómo jugar</a> o entra en nuestro <a href="__DISCORD__" rel="noopener">Discord</a> y habla con nosotros.',
        nav=[("como-jogar", "Cómo jugar"), ("chefes-do-mundo", "Jefes"), ("clas-e-traicao", "Clanes"), ("skins-e-temporadas", "Skins"), ("sequencia-diaria", "Racha"), ("perguntas-frequentes", "FAQ")],
        short={"o-que-e-warhex": "Qué es Warhex.io", "como-jogar": "Cómo jugar", "chefes-do-mundo": "Jefes del mundo", "clas-e-traicao": "Clanes y traición",
               "skins-e-temporadas": "Skins y temporadas", "sequencia-diaria": "Racha diaria", "alternativa-ao-bloble-io": "Alternativa a bloble.io",
               "perguntas-frequentes": "Preguntas frecuentes"},
    ),
}

# id (Portuguese slug) -> language -> data
DATA = {}
for p in PT_PAGES:
    DATA[p["slug"]] = {"pt": dict(slug=p["slug"], title=p["title"], desc=p["desc"], h1=p["h1"], lead=p["lead"], eyebrow=p["eyebrow"],
                                  cta=p["cta"], body=p["body"], faq=p["faq"]),
                       "accent": p["accent"], "glyph": p["glyph"]}
for pid, d in EN.items():
    DATA[pid]["en"] = d
for pid, d in ES.items():
    DATA[pid]["es"] = d
IDS = [p["slug"] for p in PT_PAGES]


def url_of(lang, pid, absolute=False):
    path = f"{PREFIX[lang]}/{DATA[pid][lang]['slug']}/"
    return SITE + path if absolute else path


def fill(text, lang):
    text = text.replace("__DISCORD__", DISCORD)
    return re.sub(r"__LINK_([a-z\-]+)__", lambda m: url_of(lang, m.group(1)), text)


def render(lang, pid):
    d = DATA[pid][lang]
    ui = UI[lang]
    accent, glyph = DATA[pid]["accent"], DATA[pid]["glyph"]
    url = url_of(lang, pid, True)
    if d["body"] == "__FAQ__":
        body = f"<h2>{E(ui['faq_h'])}</h2>\n" + "\n".join(
            f"<details><summary>{E(q)}</summary><p>{E(a)}</p></details>" for q, a in d["faq"]
        ) + f"\n<h2>{E(ui['faq_more_h'])}</h2>\n<p>{ui['faq_more']}</p>\n"
    else:
        body = d["body"]
    body = fill(body, lang)
    nav = "".join(f'<a href="{url_of(lang, s)}">{E(t)}</a>' for s, t in ui["nav"])
    related = "".join(f'<li><a href="{url_of(lang, s)}">{E(ui["short"][s])}</a></li>' for s in IDS if s != pid)
    footer_links = "".join(f'<li><a href="{url_of(lang, s)}">{E(ui["short"][s])}</a></li>' for s in IDS)
    switch = "".join(
        f'<a href="{url_of(l, pid)}" hreflang="{HREFLANG[l]}" lang="{HREFLANG[l]}"{" aria-current=\"page\"" if l == lang else ""}>{l.upper()}</a>' for l in LANGS
    )
    alternates = "\n".join(f'<link rel="alternate" hreflang="{HREFLANG[l]}" href="{url_of(l, pid, True)}">' for l in LANGS)
    alternates += f'\n<link rel="alternate" hreflang="x-default" href="{url_of("en", pid, True)}">'
    og_alt = "\n".join(f'<meta property="og:locale:alternate" content="{OGLOC[l]}">' for l in LANGS if l != lang)
    crumbs_ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Warhex.io", "item": SITE + "/"},
        {"@type": "ListItem", "position": 2, "name": d["h1"], "item": url}]}
    article_ld = {"@context": "https://schema.org", "@type": "Article", "headline": d["title"], "description": d["desc"],
                  "inLanguage": HREFLANG[lang], "datePublished": DATE, "dateModified": DATE, "mainEntityOfPage": url, "image": OG,
                  "author": {"@type": "Organization", "name": "Warhex.io"},
                  "publisher": {"@type": "Organization", "name": "Warhex.io", "logo": {"@type": "ImageObject", "url": SITE + "/assets/android-chrome-512x512.png"}},
                  "about": {"@type": "VideoGame", "name": "Warhex.io", "url": GAME, "genre": ["Strategy", ".io Game"], "gamePlatform": "Web Browser", "inLanguage": ["pt-BR", "en", "es"]}}
    lds = [crumbs_ld, article_ld]
    if pid == "perguntas-frequentes":
        lds.append({"@context": "https://schema.org", "@type": "FAQPage", "inLanguage": HREFLANG[lang],
                    "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in d["faq"]]})
    ld_html = "\n".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in lds)
    en_links = (
        '<li><a href="/warhex-vs-bloble-io/">Warhex.io vs bloble.io</a></li>'
        '<li><a href="/games-like-bloble-io/">Games like bloble.io</a></li>'
        '<li><a href="/best-io-strategy-games/">Best .io strategy games</a></li>'
    )
    return f"""<!DOCTYPE html>
<html lang="{HREFLANG[lang]}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{E(d['title'])}</title>
<meta name="description" content="{E(d['desc'])}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{url}">
{alternates}
<meta name="theme-color" content="#0b0820">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<meta property="og:type" content="article">
<meta property="og:locale" content="{OGLOC[lang]}">
{og_alt}
<meta property="og:site_name" content="Warhex.io">
<meta property="og:title" content="{E(d['title'])}">
<meta property="og:description" content="{E(d['desc'])}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{OG}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{E(d['title'])}">
<meta name="twitter:description" content="{E(d['desc'])}">
<meta name="twitter:image" content="{OG}">
<link rel="stylesheet" href="/seo.css">
{ld_html}
</head>
<body style="--accent:{accent}">
<header class="bar">
  <div class="wrap">
    <a class="brand" href="/" aria-label="{E(ui['home_aria'])}"><img src="/assets/favicon.svg" alt="" width="30" height="30"><span>Warhex<b>.io</b></span></a>
    <nav aria-label="{E(ui['nav_aria'])}">{nav}</nav>
    <div class="lang" role="group" aria-label="{E(ui['lang_aria'])}">{switch}</div>
    <a class="btn" href="/">{E(ui['play'])}</a>
  </div>
</header>
<main>
  <section class="hero">
    <div class="wrap">
      <div>
        <p class="crumbs"><a href="/">Warhex.io</a> › {E(d['h1'])}</p>
        <span class="eyebrow">{E(d['eyebrow'])}</span>
        <h1>{E(d['h1'])}</h1>
        <p class="lead">{E(d['lead'])}</p>
        <div class="cta">
          <a class="btn" href="/">{E(d['cta'])}</a>
          <a class="btn ghost" href="{DISCORD}" rel="noopener">{E(ui['discord'])}</a>
        </div>
      </div>
      {hex_svg(glyph, accent)}
    </div>
  </section>
  <div class="wrap">
    <article class="content">
      <div class="wx-ad" data-ad="guideTop"></div>
{body}
      <div class="wx-ad" data-ad="guideEnd"></div>
      <aside class="next">
        <h2>{E(ui['next_h'])}</h2>
        <p>{E(ui['next_p'])}</p>
        <a class="btn" href="/">{E(d['cta'])}</a>
        <ul class="related" aria-label="{E(ui['related'])}">{related}</ul>
      </aside>
    </article>
  </div>
</main>
<footer>
  <div class="wrap">
    <div class="cols">
      <div><h2>{E(ui['g_guides'])}</h2><ul>{footer_links}</ul></div>
      <div><h2>{E(ui['g_comm'])}</h2><ul>
        <li><a href="{DISCORD}" rel="noopener">Discord</a></li>
        <li><a href="{YOUTUBE}" rel="noopener">YouTube</a></li>
        <li><a href="/changelog/">{E(ui['g_news'])}</a></li></ul></div>
      <div><h2>{E(ui['g_en'])}</h2><ul>{en_links}</ul></div>
      <div><h2>{E(ui['g_legal'])}</h2><ul>
        <li><a href="/privacy/">{E(ui['privacy'])}</a></li>
        <li><a href="/terms/">{E(ui['terms'])}</a></li></ul></div>
    </div>
    <p class="fine">{E(ui['fine'])}</p>
  </div>
</footer>
<script src="/ads.js" defer></script>
</body>
</html>
"""


def main():
    written = []
    for pid in IDS:
        for lang in LANGS:
            d = DATA[pid][lang]
            assert len(d["title"]) <= 62, (lang, pid, len(d["title"]))
            assert 100 <= len(d["desc"]) <= 185, (lang, pid, len(d["desc"]))
            out = os.path.join(ROOT, PREFIX[lang].strip("/"), d["slug"]) if PREFIX[lang] else os.path.join(ROOT, d["slug"])
            os.makedirs(out, exist_ok=True)
            with open(os.path.join(out, "index.html"), "w", encoding="utf8", newline="\n") as f:
                f.write(render(lang, pid))
            written.append(url_of(lang, pid, True))

    # sitemap: drop any previous entries of these pages, then add all of them with language alternates
    sm = os.path.join(ROOT, "sitemap.xml")
    s = open(sm, encoding="utf8", newline="").read()
    nl = "\r\n" if "\r\n" in s else "\n"
    if "xmlns:xhtml" not in s:
        s = s.replace('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">')
    for loc in written:
        s = re.sub(r"\s*<url>\s*<loc>" + re.escape(loc) + r"</loc>.*?</url>", "", s, flags=re.S)
    add = ""
    for pid in IDS:
        for lang in LANGS:
            alts = "".join(
                f'    <xhtml:link rel="alternate" hreflang="{HREFLANG[l]}" href="{url_of(l, pid, True)}"/>{nl}' for l in LANGS
            ) + f'    <xhtml:link rel="alternate" hreflang="x-default" href="{url_of("en", pid, True)}"/>{nl}'
            add += f"  <url>{nl}    <loc>{url_of(lang, pid, True)}</loc>{nl}    <lastmod>{DATE}</lastmod>{nl}    <changefreq>weekly</changefreq>{nl}    <priority>0.8</priority>{nl}{alts}  </url>{nl}"
    s = s.replace("</urlset>", add + "</urlset>")
    open(sm, "w", encoding="utf8", newline="").write(s)
    print("pages written:", len(written))


main()
