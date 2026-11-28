"""Regression test based on the public nuLiga singles/doubles table structure."""
from bs4 import BeautifulSoup
from match_reports import parse_report, fetch_one, report_url
import sys
HTML="""
<h2>Einzelspiele</h2><table>
<tr><th colspan="2">Heim</th><th colspan="2">Gast</th><th>1.Satz</th><th>2.Satz</th><th>3.Satz</th><th>Matchpunkte</th><th>Sätze</th><th>Spiele</th></tr>
<tr><td>1</td><td>Beispiel, Anna (2, LK12,3)</td><td>1</td><td>Test, Eva (3, LK13,0)</td><td>6:4</td><td>6:7</td><td>10:8</td><td>1:0</td><td>2:1</td><td>13:12</td></tr>
<tr><td colspan="7">Einzel</td><td>1:0</td><td>2:1</td><td>13:12</td></tr></table>
<h2>Doppelspiele</h2><table>
<tr><th colspan="3">Heim</th><th colspan="3">Gast</th><th>1. Satz</th><th>2. Satz</th><th>3. Satz</th><th>Matchpunkte</th><th>Sätze</th><th>Spiele</th></tr>
<tr><td>1<br>2</td><td>3</td><td>Beispiel, Anna (2)<br>Beispiel, Bea (3)</td><td>1<br>2</td><td>3</td><td>Test, Eva (3)<br>Test, Fiona (4)</td><td>2:6</td><td>3:6</td><td></td><td>0:1</td><td>0:2</td><td>5:12</td></tr>
<tr><td colspan="9">Doppel</td><td>0:1</td><td>0:2</td><td>5:12</td></tr>
<tr><td colspan="9">Gesamt</td><td>1:1</td><td>2:3</td><td>18:24</td></tr></table>
"""
soup=BeautifulSoup(HTML,'html.parser')
h=parse_report(soup,True);a=parse_report(soup,False)
assert [s['kind'] for s in h]==['Einzel','Doppel']
assert h[0]['games'][0]['ntc']=='Beispiel, Anna'
assert h[0]['games'][0]['sets']==['6:4','6:7','10:8']
assert h[1]['games'][0]['ntc']=='Beispiel, Anna / Beispiel, Bea'
assert a[0]['games'][0]['point']==[0,1]
assert a[0]['games'][0]['sets']==['4:6','7:6','8:10']
assert a[1]['games'][0]['ntc']=='Test, Eva / Test, Fiona'
print('Match report parser regression tests passed.')
if '--live' in sys.argv:
    # Known public NTC report, 17 October 2026: 4 singles + 2 doubles, 4:2.
    url=report_url('https://tvbb.liga.nu/cgi-bin/WebObjects/nuLigaTENDE.woa/wa/meetingReport?championship=TVBB+Winter+2026%2F2027&federation=TVBB&meeting=13006055')
    _,details,error=fetch_one((url,True))
    if error or not details:
        print('::warning::Live match report test unavailable:',error)
        sys.exit(1)
    groups=details['sections']
    counts={s['kind']:len(s['games']) for s in groups}
    totals=[sum(g['point'][i] for s in groups for g in s['games']) for i in (0,1)]
    assert counts=={'Einzel':4,'Doppel':2},counts
    assert totals==[4,2],totals
    print('Live NTC report 13006055 verified: 4 singles, 2 doubles, 4:2')
