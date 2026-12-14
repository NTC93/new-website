"""Verify retry and fail-closed behavior for the public club schedule."""
from unittest.mock import patch, Mock
import requests
from matchcenter import fetch_club_fixtures

def response(html):
    r=Mock()
    r.content=html.encode()
    return r

invalid=response('<html><body>Temporarily unavailable</body></html>')
valid=response('<table><tr><th>Heimmannschaft</th><th>Gastmannschaft</th><th>Matchpunkte</th></tr><tr><td>07.12.2026</td><td>10:00</td><td>Halle</td><td>H30 BK</td><td><a>Neuenhagener TC 93</a></td><td><a>TC Test</a></td><td>4:2</td><td>8:4</td><td>48:24</td><td></td></tr></table>')
with patch('matchcenter.requests.get',side_effect=[requests.Timeout(),invalid,valid]) as get, patch('matchcenter.time.sleep') as sleep:
    rows=fetch_club_fixtures()
    assert len(rows)==1 and rows[0]['score']==[4,2]
    assert get.call_count==3 and sleep.call_count==2
with patch('matchcenter.requests.get',return_value=invalid) as get, patch('matchcenter.time.sleep'):
    try:
        fetch_club_fixtures()
    except ValueError:
        assert get.call_count==3
    else:
        raise AssertionError('Invalid schedule must not be published')
print('Club schedule retry and fail-closed behavior verified.')

# Only the confirmed home fixture is postponed; official replacement dates win.
from schedule_overrides import hall_work_postponement
fixture={'date':'2026-12-19','time':'10:00','team':'U12 II','home':True,'opponent':'NTC "Die Känguruhs"','score':None}
assert hall_work_postponement(fixture) and fixture['status']=='postponed' and not fixture.get('rescheduled_date')
for change in ({'time':'16:00'},{'date':'2027-01-09'},{'score':[4,2]},{'rescheduled_date':'2027-01-09'},{'home':False},{'team':'U15 männlich'}):
    row={**fixture,**change}
    assert not hall_work_postponement(row)
group={'date':'2026-12-19','time':'10:00','home':'Neuenhagener Tennisclub 93 II','away':'NTC "Die Känguruhs"','score':None}
assert hall_work_postponement(group,group=True)
