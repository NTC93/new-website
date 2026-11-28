"""Regression tests for the actual result timestamp migration."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from matchcenter import stamp_results

zone=ZoneInfo('Europe/Berlin')
now=datetime(2026,11,28,16,53,tzinfo=zone)
def match(date='2026-11-28',score=None,**extra):
    return dict(date=date,time='10:00',start_at=date+'T10:00:00+01:00',team='Herren 30 II',opponent='FVT Klingsor Berlin II',home=True,score=score,**extra)
current=match(score=[4,2])
stamp_results([current],now,[match(score=[4,2],result_first_seen=None)])
assert current['result_first_seen']=='2026-11-28T10:00:00+01:00'
stamp_results([current],now+timedelta(hours=1),[dict(current)])
assert current['result_first_seen']=='2026-11-28T10:00:00+01:00'
new=match(score=[4,2])
stamp_results([new],now,[match(score=None)])
assert new['result_first_seen']==now.isoformat(timespec='seconds')
later=match(score=[5,1])
stamp_results([later],now+timedelta(hours=3),[new])
assert later['result_first_seen']==new['result_first_seen']
old=match(date='2026-11-21',score=[4,2])
stamp_results([old],now,[match(date='2026-11-21',score=[4,2])])
assert now-datetime.fromisoformat(old['result_first_seen'])>timedelta(hours=48)
print('Result timestamp migration, persistence, corrections and historical expiry verified.')
