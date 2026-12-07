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
