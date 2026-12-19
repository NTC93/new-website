"""Capture one approved public article and its media for offline builds."""
import ast, copy, hashlib, json, re, tarfile, tempfile, sys
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
from bs4 import BeautifulSoup
import requests
from localize import localize
from PIL import Image

BASE='https://ntc93.com/'
HOSTS={'ntc93.com','www.ntc93.com'}
slug=sys.argv[1]
assert slug in ["wichtige-punkte-fuer-den-ntc-am-wochenende","u10-matchpraxis-mit-spass-und-lerneffekt"]
archive_name='news-20261219-'+slug+'.tar.gz'
url=BASE+slug+'/'
headers={'User-Agent':'NTC93 website migration (public news)','Cache-Control':'no-cache'}
session=requests.Session()
def get(u,**kwargs):
    r=session.get(u,headers=headers,timeout=(10,40),**kwargs)
    r.raise_for_status()
    assert urlsplit(r.url).hostname in HOSTS
    return r
posts=get(BASE+'wp-json/wp/v2/posts',params={'slug':slug,'_embed':1}).json()
assert len(posts)==1 and posts[0]['slug']==slug
post=posts[0]
title=BeautifulSoup(post['title']['rendered'],'html.parser').get_text(' ',strip=True)
assert title and post.get('status')=='publish' and post['date'][:10]>='2026-12-07'
r=get(url)
soup=BeautifulSoup(r.content,'html.parser')
# Reuse exactly the production article extraction and photo selection functions.
tree=ast.parse(Path('tools/import_pages.py').read_text())
names={'route','extract','valid_photo_url','photo_key','actual_image','article_extra_photos','sanitize'}
nodes=[n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name in names or isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='allowed' for t in n.targets)]
exec(compile(ast.Module(body=nodes,type_ignores=[]),'import_pages_helpers','exec'))
node=extract(soup)
assert node is not None and len(node.get_text(' ',strip=True))>100
photos=article_extra_photos(soup,node,r.url)
featured=soup.select_one('main .elementor-widget-theme-post-featured-image img, main img.wp-post-image, article img.wp-post-image, .post-thumbnail img, .featured-image img')
image=actual_image(featured,r.url)
if not image:
    meta=soup.select_one('meta[property="og:image"], meta[name="twitter:image"]')
    image=valid_photo_url(meta.get('content',''),r.url) if meta else ''
if image and re.search(r'logo|favicon|platzhalter|placeholder',urlsplit(image).path,re.I):image=''
if not image and photos:image=photos[0][0]
assert image
clean=BeautifulSoup(sanitize(copy.deepcopy(node),r.url,set()),'html.parser')
for src,_ in photos+[(image,'')]:
    clean.append(clean.new_tag('img',src=src))
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp)
    (root/'article.html').write_text(str(clean))
    report=localize(root)
    assert not report['missing_assets'],report
    media=list((root/'media').rglob('*'))
    files=[p for p in media if p.is_file()]
    assert files,'No article media downloaded'
    for p in files:
        if p.suffix.lower() in ('.jpg','.jpeg','.png','.webp','.gif','.avif'):
            with Image.open(p) as im:im.verify()
    snapshot=Path('.legacy-snapshot')
    key=hashlib.sha256(url.encode()).hexdigest()
    body=snapshot/'pages'/f'{key}.html'
    meta=snapshot/'pages'/f'{key}.json'
    body.write_bytes(r.content)
    meta.write_text(json.dumps({'requested':url,'url':r.url,'sha256':hashlib.sha256(r.content).hexdigest()}))
    archive=snapshot/'archive.json'
    data=json.loads(archive.read_text())
    data['posts']['/'+slug+'/']=[title,post['date'][:10]]
    archive.write_text(json.dumps(data,ensure_ascii=False))
    with tarfile.open(archive_name,'w:gz') as tar:
        for p in (body,meta,archive):tar.add(p,arcname=str(p))
        for p in files:
            dest=Path('site')/p.relative_to(root)
            dest.parent.mkdir(parents=True,exist_ok=True)
            if not dest.exists():dest.write_bytes(p.read_bytes())
            tar.add(dest,arcname=str(dest))
    print('Captured',title,post['date'],len(files),'local media files')
