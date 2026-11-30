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
