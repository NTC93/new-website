from bs4 import BeautifulSoup
from youth_editorial import flatten_youth_wrappers, repair_training_sequence
# Faithfully reproduce the relevant ordering of the source, including nested trophy markup.
clean=BeautifulSoup('''<div><p>Unser Angebot</p><p>Der NTC setzt im Bereich der Jugendarbeit Maßstäbe.</p><h4><a href="/trainer/">Unsere Trainer</a></h4></div><div><p>Der Neuenhagener Tennisclub 93 e.V. möchte seine Verantwortung wahrnehmen.</p><h4><a href="/kodex.pdf">Verhaltenskodex</a></h4></div><div><a href="/trophy.jpg"><img src="/trophy.jpg"></a><table><tr><td><h4>Bruckmann-Pokal</h4><p>Der Bruckmann-Pokal wird jährlich vergeben.</p></td></tr></table></div><h4>Teamkleidung</h4><p>Team-Outfit</p>''','html.parser')
flatten_youth_wrappers(clean)
repair_training_sequence(clean)
headings=[h.get_text(strip=True) for h in clean.find_all('h2')]
assert headings==['Unsere Trainer','Verhaltenskodex','Bruckmann-Pokal'], headings
assert clean.find('a',href='/trainer/').parent.name=='h2'
assert clean.find('a',href='/kodex.pdf').parent.name=='h2'
assert clean.find('img').find_previous('h2').get_text(strip=True)=='Bruckmann-Pokal'
assert clean.find(string='Der Bruckmann-Pokal wird jährlich vergeben.').find_previous('h2').get_text(strip=True)=='Bruckmann-Pokal'
print('Training concept section ownership test passed')
