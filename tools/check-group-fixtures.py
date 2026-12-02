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
