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
