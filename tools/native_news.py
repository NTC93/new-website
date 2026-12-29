"""Club-authored editorial reports, independent of the legacy WordPress snapshot."""
from html import escape
from bs4 import BeautifulSoup

ARTICLES = [{
    'path': '/nk4-tour-special-2026/',
    'title': 'NK4 Tour Special: Tennis-Jahresabschluss mit Kiwi',
    'date': '29.12.2026',
    'image': '/media/news/nk4-2026-12-29/gruppe.jpg',
    'alt': 'Acht Nachwuchstalente mit Nicolas Kiefer und Sportwart Michael Wiedeck in der NTC-Tennishalle',
    'teaser': 'Acht Nachwuchstalente, zehn Matches und ein besonderer Gast: Nicolas Kiefer beim NK4 Tour Special in Neuenhagen.',
    'body': '''<p>Am 29. Dezember fand in der Tennishalle des Neuenhagener TC 93 e.V. das NK4 Tour Special statt. Acht Nachwuchstalente, sieben Jungen und ein Mädchen, traten in einer gemeinsamen U14-Konkurrenz an.</p>
<p>Gespielt wurde im Fast-4-Format mit kurzen Sätzen bis vier. Wie umkämpft das Turnier war, zeigt die Bilanz: Vier der insgesamt zehn Matches wurden erst im Match-Tiebreak entschieden.</p>
<p>Im Finale setzte sich <strong>Tassilo Herbst</strong> gegen <strong>Lunis Abderrahmane</strong> vom NTC 93 mit 4:0, 4:0 durch und sicherte sich den Turniersieg.</p>
<p>Ein besonderes Highlight war der Besuch des ehemaligen Weltranglistenvierten Nicolas Kiefer, der sich beim Meet &amp; Greet Zeit für den Tennisnachwuchs nahm.</p>
<p>Herzlichen Glückwunsch an die Finalisten und vielen Dank an alle Beteiligten für einen gelungenen sportlichen Jahresabschluss!</p>''',
    'gallery': [
        ('/media/news/nk4-2026-12-29/finalisten.jpg', 'Die Finalisten Lunis Abderrahmane (links) und Sieger Tassilo Herbst (rechts)'),
        ('/media/news/nk4-2026-12-29/nicolas-kiefer.jpg', 'Nicolas Kiefer und Sportwart Michael Wiedeck vor dem NTC-Vereinslogo'),
    ],
}]


def add_native_news(loaded, news, postmeta, postphotos):
    """Merge only new authored articles into the common chronological news list."""
    native = set()
    for article in ARTICLES:
        path = article['path']
        if path in loaded or any(row[0] == path for row in news):
            raise ValueError(f'Native news path already exists: {path}')
        cover = '<img src="' + escape(article['image'], quote=True) + '" alt="' + escape(article['alt'], quote=True) + '">'
        node = BeautifulSoup('<div>' + cover + article['body'] + '</div>', 'html.parser').div
        loaded[path] = (article['title'], node, path, None)
        news.append((path, article['title'], article['date']))
        postmeta[path] = (article['date'], article['image'], article['teaser'])
        postphotos[path] = article['gallery']
        native.add(path)
    return native
