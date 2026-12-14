from teams import public_group_matches,merge_rounds
team={'team_id':'42','name':'Herren 30'}
def fixture(home,away,hi,ai,score,**kwargs):
    return dict(home=home,away=away,home_id=hi,away_id=ai,score=score,date='2027-01-03',time='10:00',report='',**kwargs)
a=fixture('Neuenhagener TC 93','Gast','42','43',[4,2])
b=fixture('Club A','Club B','44','45',[2,4])
c=fixture('Club C','Neuenhagener TC 93','46','42',[3,2],status='interrupted')
d=fixture('Club D','Club E','47','48',[0,0])
rows=public_group_matches(team,[a,b,c,d,b],[])
assert len(rows)==4
by_home={r['home']:r for r in rows}
assert by_home['Neuenhagener TC 93']['own_home'] and not by_home['Neuenhagener TC 93']['own_away']
assert by_home['Club A']['score']==[2,4] and not by_home['Club A']['own_home']
assert by_home['Club C']['own_away'] and by_home['Club C']['score'] is None and by_home['Club C']['interim_score']==[3,2]
assert by_home['Club D']['score'] is None
assert all('home_id' not in r and 'away_id' not in r for r in rows)
print('Complete group schedule: foreign fixtures, home-away scores, deduplication and interim results verified')

from teams import flip_report
report={'sections':[{'kind':'Einzel','games':[{'ntc':'Gast','opponent':'Heim','point':[0,1],'sets':['4:6','3:6']}]}]}
flipped=flip_report(report)
assert flipped['sections'][0]['games'][0]=={'ntc':'Heim','opponent':'Gast','point':[1,0],'sets':['6:4','6:3']}
assert flip_report(flipped)==report


# Promotion proof: A cannot be caught in a four-team single round robin.
from teams import promotion_certainty
standings=[{'name':n,'rank':i+1,'promotion':i==0,'played':str(b),'points':p} for i,(n,b,p) in enumerate([('A',3,'6:0'),('B',2,'2:2'),('C',2,'2:2'),('D',1,'0:2')])]
fixtures=[{'home':h,'away':a,'score':s} for h,a,s in [('A','B',[4,2]),('A','C',[4,2]),('A','D',[4,2]),('B','C',[3,3]),('B','D',None),('C','D',None)]]
# B/C draw gives 1:3, not 2:2.
standings[1]['points']=standings[2]['points']='1:3'
assert promotion_certainty(standings,fixtures)=={'A'}
assert promotion_certainty(standings,fixtures[:-1])==set()
# Tied maximum points must not be declared safe.
fixtures2=[dict(f) for f in fixtures];fixtures2[3]['score']=[4,2]
standings[1]['points']='2:2';standings[2]['points']='0:4'
assert promotion_certainty(standings,fixtures2)=={'A'}
# A has one remaining match, B could still tie its minimum.
fixtures2[2]['score']=None;standings[0].update(played='2',points='4:0');standings[3].update(played='0',points='0:0')
assert promotion_certainty(standings,fixtures2)==set()
print('Promotion certainty: strict point bounds, complete schedule and tie safeguards verified')

# NTC-only missing-report audit includes regular and placement fixtures, not
# foreign group fixtures, unplayed meetings or already imported reports.
from teams import missing_ntc_reports
link='https://tvbb.liga.nu/cgi-bin/WebObjects/nuLigaTENDE.woa/wa/meetingReport?federation=TVBB&meeting=12345'
base={'date':'2026-06-07','time':'10:00','home':True,'opponent':'Gast','score':[4,2],'report':link}
sample=[{'name':'Herren 30','season':'Sommer 2026','group':'Gruppe A','matches':[base,dict(base,score=None),dict(base,details={'sections':[{'kind':'Einzel'}]})],'group_matches':[base],'rounds':[{'group':'Platzierung','matches':[dict(base,date='2026-08-01',report='')]}]}]
missing=missing_ntc_reports(sample)
assert len(missing)==2 and missing[0]['team']=='Herren 30' and missing[0]['opponent']=='Gast'
assert missing[0]['report'].endswith('meeting=12345') and missing[0]['score']==[4,2]
assert missing[1]['league']=='Platzierung' and missing[1]['reason']=='no report link'
print('Missing NTC match report audit verified')
