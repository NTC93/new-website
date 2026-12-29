"""Assert native editorial news is correctly integrated in generated pages."""
from pathlib import Path
from bs4 import BeautifulSoup
from PIL import Image
from native_news import ARTICLES

root = Path('site')
for item in ARTICLES:
    slug = item['path']
    archive = BeautifulSoup((root / 'news/index.html').read_text(), 'html.parser')
    links = archive.select('.archive-item')
    matches = [a for a in links if a.get('href') == slug]
    assert len(matches) == 1 and matches[0].select_one('img')['src'] == item['image']
    home = BeautifulSoup((root / 'index.html').read_text(), 'html.parser')
    rows = home.select('.newsrow')
    assert [a['href'] for a in rows] == [a['href'] for a in links[:3]]
    if slug in [a['href'] for a in links[:3]]:
        assert home.select_one(f'.newsrow[href="{slug}"] img')['src'] == item['image']
    article = BeautifulSoup((root / slug.strip('/') / 'index.html').read_text(), 'html.parser')
    assert article.select_one('main h1').get_text(strip=True) == item['title']
    assert article.select_one('.article-date').get_text(strip=True) == item['date']
    assert not article.select('main .post-date, main .post-back'), 'Duplicate date or news back link'
    imgs = article.select('main .article-featured img, main .article-gallery img')
    assert [i['src'] for i in imgs] == [item['image'], *[p[0] for p in item['gallery']]]
    assert all(im.get('alt') for im in imgs)
    for img in imgs:
        with Image.open(root / img['src'].lstrip('/')) as photo:
            photo.verify()
    assert '4:0, 4:0' in article.select_one('.article-content').get_text(' ',strip=True)
print('Native news: homepage, archive, article and photo assets verified.')

# Explicitly reviewed group image belongs to the daily rotation, not a duplicate main slide.
home = BeautifulSoup((root / 'index.html').read_text(), 'html.parser')
pool = home.find('template', attrs={'data-hero-photo-pool': True})
assert pool is not None
slides = pool.find_all('img', class_='slide')
group = [im for im in slides if im.get('src') == ARTICLES[0]['image']]
assert len(group) == 1 and group[0].get('data-link') == ARTICLES[0]['path']
assert len(home.select('.hero .slides > img.slide')) + len(slides) <= 12
print('NK4 group photo verified in the rotating header pool.')
