"""Explicit youth routes and conservative proofreading of legacy editorial text."""
import re

YOUTH_TITLES = {
    '/jugend/':'Jugend', '/trainingskonzept/':'Trainingskonzept',
    '/teamsporttraining/':'Teamsporttraining', '/breitensporttraining/':'Breitensporttraining',
    '/minitennis/':'Minitennis', '/service/':'Jugendteams', '/jugend-angebote/':'Jugendangebote',
    '/juniorinnen/':'Juniorinnen 15–18', '/junioren/':'Junioren 15–18',
    '/mixed-teams-10-12/':'Mixed-Teams 10–12', '/feriencamps/':'Feriencamps',
    '/turniere/':'Turniere', '/konditionstraining/':'Konditionstraining',
    '/workshops/':'Workshops', '/matchpraxis/':'Matchpraxis',
    '/jugend-trainiert-fuer-olympia/':'Jugend trainiert für Olympia',
    '/interne-rangliste/':'Interne Rangliste', '/foerderungskonzept/':'Förderungskonzept',
}

def fix_funding_spelling(value):
    return re.sub(r'[Ff]örderngskonzept', lambda m: ('F' if m[0][0]=='F' else 'f')+'örderungskonzept', value)

CORRECTIONS = [
    (r'\blizensierten\b','lizenzierten'),
    (r'\bunterstürzt\b','unterstützt'),
    (r'\bAktivitäten unsere jungen Mitglieder\b','Aktivitäten unserer jungen Mitglieder'),
    (r'\bE\s+inzel-','Einzel-'),
    (r'\bi\s+nterne Rangliste','interne Rangliste'),
    (r'\bTraining für Alle\b','Training für alle'),
    (r'\bEinige ausgewählte Verbandsspiele, wie z\.?\s*B\.?\s*ein Aufstiegsspiel wird\b','Einige ausgewählte Verbandsspiele, wie z. B. ein Aufstiegsspiel, werden'),
    (r'\bmit aufnehmen\b','aufnehmen'),
    (r'\borangenen Bällen\b','orangefarbenen Bällen'),
    (r'\balle Kinder und Jugendliche\b','alle Kinder und Jugendlichen'),
    (r'\bunsere Kinder und Jugendliche\b','unsere Kinder und Jugendlichen'),
    (r'Leistungsspieler\.:innen\s*','Leistungsspielerinnen und Leistungsspieler. '),
    (r'\bNichtclubmitglieder\b','Nichtmitglieder'),
    (r'\bNicht-Mitglieder\b','Nichtmitglieder'),
    (r'\b150\s*m vom Strand\b','150 m vom Strand'),
    (r'\bBeachtennis Turnier\b','Beachtennis-Turnier'),
    (r'\bTurniere an denen\b','Turniere, an denen'),
    (r'\bab 13 Jahre\b','ab 13 Jahren'),
    (r'\bAthletik und Fitness sind ein wichtiger Baustein\b','Athletik und Fitness sind wichtige Bausteine'),
    (r'\bdie Folgenden Schwerpunkte\b','die folgenden Schwerpunkte'),
    (r'\bNTC Talente\b','NTC-Talente'),
    (r'\bAufschlagsworkshop\b','Aufschlagworkshop'),
    (r'\bunserer Internen App\b','unserer internen App'),
    (r'\bunter Matchsituation\b','in Wettkampfsituationen'),
    (r'\bermöglichen so Punkte zu sammeln\b','ermöglichen es, Punkte zu sammeln'),
    (r'\bJugend Trainiert für Olympia\b','Jugend trainiert für Olympia'),
    (r'\bMixed TEams\b','Mixed-Teams'),
    (r'\bTop Spieler:innen\b','Topspieler:innen'),
    (r'\bzwei Mal jährlich\b','zweimal jährlich'),
    (r'\b4\s*Std\s*/\s*Woche\b','vier Stunden pro Woche'),
    (r'\bsowie der Einschätzungen\b','sowie den Einschätzungen'),
    (r'\binfo@ntc93(?![\w.])','info@ntc93.de'),
    (r'(?<=\d)-(?=\d+\s*(?:Kinder|Stunden|Matchpraxen|Kids|Jahre))','–'),
    (r'(?<=\d)\s*%(?!\w)',' %'),
    (r'\bTeamoutfit\b','Team-Outfit'),
    (r'\bJugend-Angebote\b','Jugendangebote'),
]

def proofread_text(value):
    value = fix_funding_spelling(value)
    for pattern, replacement in CORRECTIONS:
        value = re.sub(pattern,replacement,value)
    return value

def proofread_youth(clean):
    for span in list(clean.find_all('span')):
        if span.name and not span.get('id'):
            span.unwrap()
    clean.smooth()
    for node in list(clean.find_all(string=True)):
        if node.parent.name in ('script','style'): continue
        corrected = proofread_text(str(node))
        if corrected != str(node): node.replace_with(corrected)
    for a in clean.find_all('a',href=True):
        if a['href']=='mailto:info@ntc93': a['href']='mailto:info@ntc93.de'
    for im in clean.find_all('img',alt=True):
        im['alt']=proofread_text(im['alt'])
    return clean


def flatten_youth_wrappers(clean):
    """Keep reading order and meaningful containers; unwrap presentation-only markup."""
    for wrapper in list(clean.find_all(['div','section','article'])):
        if wrapper.name and not wrapper.get('id') and not wrapper.find_parent(['li','figure','table','blockquote','details','a','p']):
            wrapper.unwrap()

def repair_training_sequence(clean):
    """The source uses trailing linked titles for two sections and a leading trophy
    image for the following one. Assign these based on the actual source text.
    Keep the links and images; do not infer facts or substitute editorial content.
    """
    from bs4 import Tag
    def top(node):
        while node.parent is not clean:
            if node.parent is None: raise ValueError('Detached training concept element')
            node=node.parent
        return node
    def exact(label):
        matches=[n for n in clean.find_all(['h2','h3','h4','h5','h6','p','a','strong','th','td','b','div','section'])
                 if n.get_text(' ',strip=True).casefold()==label.casefold()]
        if not matches: raise RuntimeError('Missing training heading: '+label)
        # Prefer the enclosing heading (which can carry a link) over its link/strong.
        return next((n for n in matches if n.name in ('h2','h3','h4','h5','h6')),matches[0])
    def paragraph(prefix):
        for n in clean.find_all(['p','div','section']):
            if n.get_text(' ',strip=True).startswith(prefix):
                return top(n)
        raise RuntimeError('Missing training section: '+prefix)
    trainer_text=paragraph('Der NTC setzt im Bereich der Jugendarbeit')
    conduct_text=paragraph('Der Neuenhagener Tennisclub 93 e.V. möchte seine Verantwortung')
    trainer=exact('Unsere Trainer')
    conduct=exact('Verhaltenskodex')
    # The original linked titles come AFTER their respective paragraphs.
    def place_title(heading,before):
        outer=top(heading)
        if outer is before:
            # A nested link/title belongs to its own content; promote a copy of the
            # linked title and remove only the original title, not its parent.
            heading.extract()
        else:
            if outer is heading or outer.get_text(' ',strip=True)==heading.get_text(' ',strip=True) and not outer.find('img'):
                heading.extract()
                if outer is not heading:outer.decompose()
            else:heading.extract()
        if heading.name not in ('h2','h3','h4','h5','h6'):
            h=clean.new_tag('h2')
            if heading.name=='a':h.append(heading)
            else:
                for child in list(heading.contents):h.append(child.extract())
            heading=h
        heading.name='h2'
        before.insert_before(heading)
    place_title(trainer,trainer_text)
    place_title(conduct,conduct_text)
    # The trophy image precedes its original heading (often inside a table).
    # Insert the section heading at the beginning of that contiguous content,
    # leaving tables and images intact.
    trophy=exact('Bruckmann-Pokal')
    trophy_outer=top(trophy)
    first=trophy_outer
    for previous in trophy_outer.previous_siblings:
        if not isinstance(previous,Tag):continue
        if previous is conduct_text:break
        if previous.name=='img' or previous.name=='figure' or (previous.find('img') and not previous.get_text(strip=True)):
            first=previous;continue
        break
    if trophy_outer is trophy and first is not trophy:
        trophy.extract();trophy.name='h2';first.insert_before(trophy)
    elif trophy_outer is trophy:
        trophy.name='h2'
    else:
        h=clean.new_tag('h2');h.string='Bruckmann-Pokal';first.insert_before(h)
        # A table heading is retained, preserving table semantics.
        if trophy.name in ('h2','h3','h4','h5','h6') and not trophy.find('a'):trophy.decompose()
    return clean

def verify_training_sections(doc):
    stories=doc.select('.youth-stories > .youth-story')
    sections={}
    for story in stories:
        heading=story.select_one(':scope > h2, :scope > .youth-section-copy > h2')
        if heading:sections[heading.get_text(' ',strip=True)]=story
    checks={
        'Unsere Trainer':('Der NTC setzt im Bereich der Jugendarbeit','hervorragend ausgebildeten Trainerstab'),
        'Verhaltenskodex':('möchte seine Verantwortung','Verhaltensregeln eingeführt'),
        'Bruckmann-Pokal':('Der Bruckmann-Pokal wird jährlich','beste Nachwuchsarbeit'),
        'Teamkleidung':('einheitliches Team','Förderverein'),
    }
    for title,fragments in checks.items():
        assert title in sections,'Missing training section: '+title
        content=sections[title].get_text(' ',strip=True)
        assert all(fragment in content for fragment in fragments),'Misplaced training content: '+title
    assert 'Bruckmann-Pokal' not in sections['Verhaltenskodex'].get_text(' ',strip=True)
    assert 'Verhaltensregeln' not in sections['Unsere Trainer'].get_text(' ',strip=True)
    assert sections['Bruckmann-Pokal'].find('img'),'Trophy photo missing from trophy section'
    assert sections['Unsere Trainer'].select_one('h2 a[href]'),'Trainer link missing'
