"""Regression test based on the public nuLiga singles/doubles table structure."""
from bs4 import BeautifulSoup
from match_reports import parse_report, fetch_one, report_url, schedule_status, classify_score, schedule_status_text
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
assert h[0]['games'][0]['ntc']=='Beispiel, Anna (LK 12,3)'
assert h[0]['games'][0]['opponent']=='Test, Eva (LK 13,0)'
assert h[0]['games'][0]['sets']==['6:4','6:7','10:8']
assert h[1]['games'][0]['ntc']=='Beispiel, Anna / Beispiel, Bea'
assert a[0]['games'][0]['point']==[0,1]
assert a[0]['games'][0]['sets']==['4:6','7:6','8:10']
assert a[1]['games'][0]['ntc']=='Test, Eva / Test, Fiona'
# Reproduce the actual common-table row widths reported by the production
# importer: 1, 8, 10, 10, 10, 10, 4, 1, 8, 12, 12, 4.
single='<tr><td>1</td><td>Beispiel, Anna</td><td>1</td><td>Test, Eva</td><td>6:4</td><td>6:2</td><td></td><td>1:0</td><td>2:0</td><td>12:6</td></tr>'
double='<tr><td>1</td><td>Beispiel, Anna</td><td>Beispiel, Bea</td><td>1</td><td>Test, Eva</td><td>Test, Fiona</td><td>6:4</td><td>4:6</td><td>10:8</td><td>1:0</td><td>2:1</td><td>11:10</td></tr>'
header='<tr><th>Heim</th><th>Gast</th><th>1.Satz</th><th>2.Satz</th><th>3.Satz</th><th>Matchpunkte</th><th>Sätze</th><th>Spiele</th></tr>'
combined='<table><tr><th colspan="10">Einzel</th></tr>'+header+single*4+'<tr><td colspan="7">Einzel</td><td>4:0</td><td>8:0</td><td>48:24</td></tr><tr><th colspan="12">Doppel</th></tr>'+header+double*2+'<tr><td colspan="9">Doppel</td><td>2:0</td><td>4:2</td><td>22:20</td></tr></table>'
groups=parse_report(BeautifulSoup(combined,'html.parser'),True)
assert [(g['kind'],len(g['games'])) for g in groups]==[('Einzel',4),('Doppel',2)]
assert groups[1]['games'][0]['ntc']=='Beispiel, Anna / Beispiel, Bea'
assert groups[1]['games'][0]['opponent']=='Test, Eva / Test, Fiona'
assert groups[1]['games'][0]['sets']==['6:4','4:6','10:8']
assert sum(g['point'][0] for sec in groups for g in sec['games'])==6
# Awarded matches may have no publicly displayed names or sets.
unnamed='<tr><td>1</td><td></td><td>1</td><td></td><td></td><td></td><td></td><td>0:1</td><td></td><td></td></tr>'
anonymous=parse_report(BeautifulSoup('<table><tr><th colspan="10">Einzel</th></tr>'+header+unnamed+'</table>','html.parser'),True)
assert anonymous[0]['games'][0]=={'ntc':'–','opponent':'–','sets':[],'point':[0,1]}
assert parse_report(BeautifulSoup('<table><tr><th colspan="10">Einzel</th></tr>'+header+unnamed.replace('0:1','0:0')+'</table>','html.parser'),True)==[]
from match_reports import players
assert players(BeautifulSoup('<td>Beispiel, Anna<br>LK 12,3<br>Test, Eva (2, LK13,0)</td>','html.parser').td)=='Beispiel, Anna (LK 12,3) / Test, Eva (LK 13,0)'
# Source label observed in nuLiga club meeting lists: current date is the continuation.
interrupted=schedule_status('unterbrochen am 14.05. 09:00','2026-09-12','09:00')
assert interrupted=={'status':'interrupted','original_date':'2026-05-14','original_time':'09:00','rescheduled_date':'2026-09-12','rescheduled_time':'09:00'},interrupted
postponed=schedule_status('ursprünglich am 28.06. 14:30','2026-08-23','13:00')
assert postponed['status']=='postponed' and postponed['original_date']=='2026-06-28' and postponed['rescheduled_date']=='2026-08-23'
assert schedule_status('(unterbrochen und verschoben auf 30.08.2026 09:00)','')['rescheduled_date']=='2026-08-30'
unfinished=single.replace('6:2','2:1').replace('<td>1:0</td>','<td></td>')
partial=parse_report(BeautifulSoup('<table><tr><th colspan="10">Einzel</th></tr>'+header+unfinished+'</table>','html.parser'),True)
assert partial[0]['games'][0]['sets']==['6:4','2:1']
assert partial[0]['games'][0]['point']==[0,0]
# A nonzero subtotal is not a team result.
for points,expected in (([3,2],6),([2,3],6),([3,0],6),([0,2],3),([4,2],9)):
    meeting={'score':points,'expected_points':expected,'result_first_seen':'old'}
    classify_score(meeting)
    assert meeting['score'] is None and meeting['interim_score']==points and meeting['status']=='partial',meeting
    assert 'result_first_seen' not in meeting
for points,expected in (([4,2],6),([3,3],6),([2,1],3),([5,4],9)):
    meeting={'score':points,'expected_points':expected}
    classify_score(meeting)
    assert meeting['score']==points and meeting['status']=='completed',meeting
# An explicit abandonment marker may be attached to a date cell or icon.
row=BeautifulSoup('<tr><td>28.11.2026</td><td><img alt="abgebrochen am 28.11.2026" src="status.gif"></td><td>3:2</td></tr>','html.parser').tr
assert schedule_status(schedule_status_text(row),'2026-11-28','10:00')['status']=='interrupted'
print('Match report parser regression tests passed, including common-table layout.')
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
