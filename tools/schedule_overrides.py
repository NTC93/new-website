"""Temporary club-confirmed schedule correction until nuLiga supplies the new date."""
import re

def key(value):
    return re.sub(r'[^a-z0-9äöüß]','',str(value or '').casefold())

def hall_work_postponement(row,group=False):
    # Exact original slot and opponent only. A new date/time or a result from
    # nuLiga takes precedence, so the override expires automatically.
    if row.get('date')!='2026-12-19' or row.get('time')!='10:00':
        return False
    if row.get('score') not in (None,[0,0]) or row.get('status') in ('cancelled','interrupted','partial','completed') or row.get('rescheduled_date'):
        return False
    opponent='ntcdiekänguruhs'
    if group:
        matches=key(row.get('home'))=='neuenhagenertennisclub93ii' and key(row.get('away'))==opponent
    else:
        matches=row.get('home') is True and key(row.get('team'))=='u12ii' and key(row.get('opponent'))==opponent
    if not matches:return False
    row.update(status='postponed',original_date='2026-12-19',original_time='10:00',score=None)
    row.pop('start_at',None)
    return True


def wespen_provisional_result(row):
    """Matchcenter-only aggregate from the club's paper report; nuLiga wins."""
    if (row.get('date'),row.get('time'),row.get('home'))!=('2026-12-12','18:00',False):
        return False
    if key(row.get('team')) not in ('u18weiblich','u18weiblichi') or key(row.get('opponent'))!='svzehlendorferwespenii':
        return False
    if row.get('score') is not None or row.get('interim_score') is not None or row.get('status') not in (None,'scheduled') or row.get('rescheduled_date') or row.get('details'):
        return False
    row['provisional_score']=[0,6]
    return True
