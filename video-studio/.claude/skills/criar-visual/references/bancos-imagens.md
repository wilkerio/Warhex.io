# Bancos de imagens para uso comercial em redes sociais (app com busca automática) — out/2026

Conferido em docs oficiais em out/2026 onde há URL. "(inferência)" = sem fonte verificada; revalidar termos antes de produção. Não é aconselhamento jurídico.

## 1. APIs de fotos

| Fonte | Chave | Limite | Licença / atribuição |
|---|---|---|---|
| Unsplash — https://unsplash.com/documentation | Sim (Access Key) | Demo 50 req/h; produção 1.000 req/h após aprovação; downloads de images.unsplash.com não contam | Licença Unsplash (uso comercial ok); API Guidelines exigem crédito ao fotógrafo e Unsplash e disparar o endpoint de download (inferência: guidelines em unsplash.com/api-terms) |
| Pexels — https://www.pexels.com/api/documentation/ | Sim (grátis, instantânea) | 200 req/h e 20.000/mês; aumentável | Licença Pexels (comercial ok). API exige link visível para Pexels; crédito ao fotógrafo "quando possível" |
| Pixabay — https://pixabay.com/api/docs/ | Sim | 100 req/60 s; cachear respostas 24 h; sem mineração em massa | Licença Pixabay (comercial ok, sem atribuição obrigatória; mostrar origem nos resultados da busca). Proibido hotlink permanente: baixar a imagem para o servidor |
| Openverse — https://docs.openverse.org/ | Opcional; registro dá limites maiores | Fontes divergem (anônimo ~100/dia e 5/h em docs de terceiros); sem chave, ≤20 resultados/página (https://make.wordpress.org/openverse/2022/06/17/mitigating-out-of-terms-api-usage/) | Agregador de licenças mistas: filtrar por CC0/PDM/CC BY. CC BY exige atribuição. Evitar NC/ND/SA no app |
| Wikimedia Commons — https://commons.wikimedia.org/w/api.php | Não (enviar User-Agent identificável) | Cortês; sem limite fixo (inferência) | Licenças mistas por arquivo: ler `extmetadata` (LicenseShortName, Artist). Aceitar só CC0/PD/CC BY; CC BY-SA só com cautela |
| Smithsonian Open Access — https://edan.si.edu/openaccess/apidocs/ | Sim (chave api.data.gov, grátis) | Limite da api.data.gov (~1.000/h, inferência) | CC0 apenas itens marcados CC0 (filtrar). Sem atribuição obrigatória (crédito recomendado) |
| The Met Open Access — https://metmuseum.github.io/ | Não | 80 req/s | CC0 em itens com `isPublicDomain=true`. Atenção: `/v1/search` descontinuado em 01/10/2026, usar `/public/collection/v1.1/search` |
| Rawpixel domínio público — https://www.rawpixel.com/public-domain | Sem API pública conhecida (inferência) | n/a | CC0 em coleção PD, mas site mistura itens premium: usar só se tiver a marca "Public Domain". Não raspar |
| Art Institute of Chicago — https://api.artic.edu/docs/ | Não | 60 req/min (inferência) | CC0 para itens `is_public_domain`; imagens via IIIF |
| Cleveland Museum of Art — https://openaccess-api.clevelandart.org/ | Não | n/a | CC0 em itens open access (inferência) |
| NASA Images — https://images.nasa.gov/docs/images.nasa.gov_api_docs.pdf | Não | n/a | Geral sem direitos autorais, mas sem uso que sugira endosso da NASA; pessoas identificáveis têm restrição |

Curl de exemplo:
```
# Unsplash
curl -H "Authorization: Client-ID $UNSPLASH_KEY" "https://api.unsplash.com/search/photos?query=architecture&orientation=portrait&per_page=10"
# Pexels
curl -H "Authorization: $PEXELS_KEY" "https://api.pexels.com/v1/search?query=architecture&orientation=portrait&per_page=15"
# Pixabay
curl "https://pixabay.com/api/?key=$PIXABAY_KEY&q=architecture&orientation=vertical&image_type=photo&per_page=20"
# Openverse (filtro licença, nomes de parâmetro a confirmar nos docs)
curl "https://api.openverse.org/v1/images/?q=architecture&license=cc0,pdm,by&page_size=20"
# Met (CC0, só domínio público + com imagem)
curl "https://collectionapi.metmuseum.org/public/collection/v1.1/search?q=sunflowers&hasImages=true&isPublicDomain=true"
# Wikimedia Commons
curl -A "app/1.0 (contato@dominio)" "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=filetype:bitmap+architecture&gsrnamespace=6&prop=imageinfo&iiprop=url|extmetadata&format=json"
# Smithsonian (CC0)
curl "https://api.si.edu/openaccess/api/v1.0/search?q=bridge+AND+online_media_type:Images&api_key=$SI_KEY"
```

## 2. Ilustrações, ícones, texturas

| Recurso | Licença | Observação |
|---|---|---|
| unDraw — https://undraw.co/license | Comercial ok, sem crédito | Proíbe raspagem/busca automatizada/embed sem consentimento e uso para treino de IA: NÃO usar em busca automática do app; só uso manual |
| Open Peeps (openpeeps.com) | CC0 (inferência) | Pessoas desenhadas à mão; estilo marcante |
| Humaaans (humaaans.com) | CC0 (inferência) | Já muito visto: risco de genérico |
| Lucide (https://lucide.dev/license) | ISC (inferência) | Ícones de traço; instalar via npm, não buscar |
| Phosphor (phosphoricons.com) | MIT | Vários pesos; npm |
| Tabler Icons (tabler.io/icons) | MIT | 5.000+ ícones; npm |
| Heroicons (heroicons.com) | MIT | Poucos, estilo Tailwind; genérico |
| Texturas/grain | Poly Haven (polyhaven.com/textures) CC0; Subtle Patterns/Transparent Textures variam | Gerar grain via SVG feTurbulence/PNG próprio: zero licença |
Obs.: ícones de pacote OSS = ok em uso comercial sem atribuição em arte final (MIT/ISC exigem manter aviso só ao redistribuir o código). Evitar ícone decorativo (ver tendencias-visuais.md seção 4).

## 3. Repositórios GitHub

Servem (curadoria, não código para raspar):
- https://github.com/neutraltone/awesome-stock-resources — existe; CC0; ~14,6 mil estrelas; seções por licença (CC0, atribuição, domínio público), ilustração, texturas, ícones.
- https://github.com/Rasfooo/free-image-sources — existe; MIT; só 3 commits e 0 estrelas (projeto novo, baixa confiança); organiza fontes em níveis de licença A (CC0/PD) a D (NC/editorial) e traz script checador. Usar como lista de ideias, validar cada licença na fonte.
- Topic `stock-photos` no GitHub (https://github.com/topics/stock-photos) — apenas descoberta; clientes de API de terceiros, qualidade variável.

NÃO usar comercialmente:
- google-images-download e similares (raspagem de buscador): licença das imagens incerta, viola termos do Google (inferência).
- Datasets de IA/rostos (LAION, CelebA, FFHQ, UTKFace etc.): finalidade de pesquisa, direitos de imagem/pessoas não resolvidos (inferência).
- Qualquer scraper de Pinterest/Instagram/Google Imagens/Behance.

## 4. Regra de licença para o agente (resumo)

1. Só aceitar: CC0, Public Domain Mark, licenças próprias Unsplash/Pexels/Pixabay, CC BY (com crédito).
2. Rejeitar: NC, ND, editorial-only, "uso pessoal", licença desconhecida, imagem sem metadado de licença.
3. SA: evitar (obriga licença igual na obra derivada; incerto para post).
4. Pessoas reconhecíveis/marcas/obras sob copyright em foto CC0: não usar para sugerir endosso nem como depoimento; preferir imagens sem rosto identificável (inferência).
5. Registrar por imagem: fonte, URL da página, autor, licença, data. Gerar linha de crédito automática quando exigida (Unsplash/Pexels pedem na API; CC BY sempre). Pexels exige link visível ao Pexels no app.
6. Baixar e armazenar (Pixabay proíbe hotlink permanente); cachear respostas conforme termos; respeitar rate limit, nunca contornar.
7. Não alterar logos, não colocar imagem como "produto" da marca (Unsplash/Pexels proíbem revenda como está).
8. Dúvida de licença = descartar e buscar outra.
