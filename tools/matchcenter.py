"""Read the public nuLiga club meeting table, without accessing member data."""
import re, json, time
from datetime import datetime,timedelta
from zoneinfo import ZoneInfo
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from bs4 import BeautifulSoup
import requests
from match_reports import enrich, schedule_status, schedule_status_text
from schedule_overrides import hall_work_postponement, wespen_provisional_result

URL = 'https://tvbb.liga.nu/cgi-bin/WebObjects/nuLigaTENDE.woa/wa/clubMeetings?club=36381'
TEAM = re.compile(r'^Neuenhagener (?:Tennisclub|TC) 93(?:\s+(I{1,3}|IV|V|VI{0,3}|IX|X))?$', re.I)
def norm(s): return ' '.join(s.split())
def team_label(league, suffix):
    m=re.match(r'^(U\d+\s*[mw]?|[HD](?:\d+)?)\b', league, re.I)
    key=m.group(1).replace(' ','') if m else league
    if key.startswith('U'):
        key=key.replace('m',' männlich').replace('w',' weiblich')
    elif key.startswith('H'): key='Herren'+(' '+key[1:] if key[1:] else '')
    elif key.startswith('D'): key='Damen'+(' '+key[1:] if key[1:] else '')
    return key+(' '+suffix if suffix else '')
def parse(soup):
    rows=[]; seen=set()
    for table in soup.find_all('table'):
        heading=norm(table.get_text(' ',strip=True))
        if not all(x in heading for x in ('Heimmannschaft','Gastmannschaft','Matchpunkte')): continue
        last_date=None; last_time=None
        for tr in table.find_all('tr'):
            cells=tr.find_all('td',recursive=False)
            if len(cells)<7: continue
            txt=[norm(c.get_text(' ',strip=True)) for c in cells]
            matches=[]
            for i,c in enumerate(cells):
                for a in c.find_all('a'):
                    m=TEAM.fullmatch(norm(a.get_text(' ',strip=True)))
                    if m: matches.append((i,m.group(1) or '')); break
            if not matches: continue
            idx,suffix=matches[0]
            # Team cells are adjacent; league is immediately before home.
            # The match result, sets, games and report follow the guest.
            home_index=len(cells)-6
            away_index=home_index+1
            if idx not in (home_index,away_index): continue
            if home_index<2: continue
            is_home=idx==home_index
            leading=' '.join(txt[:home_index-2])
            d=re.search(r'\b(\d{2}\.\d{2}\.\d{4})\b',leading)
            t=re.search(r'\b(\d{1,2}:\d{2})\b',leading)
            if d:
                try: last_date=datetime.strptime(d.group(1),'%d.%m.%Y').date().isoformat()
                except ValueError: last_date=None
                last_time=None
            if t: last_time=t.group(1).zfill(5)
            if not last_date: continue
            league=txt[home_index-1]; venue=txt[home_index-2]
            opponent_cell=cells[away_index if is_home else home_index]
            opponent_link=opponent_cell.find('a')
            opponent=norm(opponent_link.get_text(' ',strip=True) if opponent_link else opponent_cell.get_text(' ',strip=True))
            if not opponent or not league: continue
            score=re.fullmatch(r'(\d+)\s*:\s*(\d+)',txt[away_index+1])
            result=None
            if score and tuple(map(int,score.groups()))!=(0,0):
                a,b=map(int,score.groups())
                result=[a,b] if is_home else [b,a]
            report=cells[-1].find('a',href=True)
            href=urljoin(URL,report['href']) if report else ''
            if urlsplit(href).hostname!='tvbb.liga.nu': href=''
            team=team_label(league,suffix)
            key=(last_date,last_time,team,opponent,is_home)
            if key in seen: continue
            seen.add(key)
            status=schedule_status(schedule_status_text(tr),last_date,last_time)
            row=dict(date=last_date,time=last_time,team=team,league=league,opponent=opponent,home=is_home,venue=venue,score=result,report=href,**status)
            if status.get('status')=='interrupted':
                if score:row['interim_score']=list(map(int,score.groups())) if is_home else list(reversed(list(map(int,score.groups()))))
                row['interim_sets']=txt[away_index+2] if is_home else ':'.join(reversed(txt[away_index+2].split(':')))
                row['interim_games']=txt[away_index+3] if is_home else ':'.join(reversed(txt[away_index+3].split(':')))
                row['score']=None
            rows.append(row)
    if not rows: raise ValueError('No matching nuLiga rows found; do not overwrite existing data')
    return sorted(rows,key=lambda x:(x['date'],x['time'] or '',x['team']))
def compact(value):
    return re.sub(r'[^a-z0-9äöüß]','',str(value or '').casefold())
def team_group_label(name):
    name=re.sub(r'\s*\(\d+er\)\s*$','',name).strip()
    return re.sub(r'^(Herren|Damen)\s+0+(?=\s|$)',r'\1',name)
def merge_team_fixtures(rows):
    path=Path('site/teams.json')
    if not path.is_file():return rows
    data=json.loads(path.read_text(encoding='utf-8'))
    today=datetime.now(ZoneInfo('Europe/Berlin')).date()
    start=(today-timedelta(days=35)).isoformat()
    end=(today+timedelta(days=180)).isoformat()
    def key(m):
        return (m.get('date'),compact(m.get('opponent')),bool(m.get('home')))
    existing={}
    for m in rows:existing.setdefault(key(m),[]).append(m)
    added=0
    for team in data.get('teams',[]):
        for group in [team,*team.get('rounds',[])]:
            for f in group.get('matches',[]):
                if not start<=str(f.get('date') or '')<=end:continue
                if not f.get('opponent'):continue
                name=team_group_label(team['name'])
                m=dict(date=f['date'],time=f.get('time') or None,team=name,league=group['group'],opponent=f['opponent'],home=f['home'],venue='',score=f.get('score'),report=f.get('report') or '')
                for k in ('status','original_date','original_time','rescheduled_date','rescheduled_time','interim_score','interim_sets','interim_games'):
                    if k in f:m[k]=f[k]
                if m['score']==[0,0] or m.get('status') in ('interrupted','postponed','in_progress','partial'):m['score']=None
                candidates=existing.get(key(m),[])
                direct=[x for x in candidates if compact(x['team'])==compact(name)]
                # Match by meeting ID if both sources provide it.
                from urllib.parse import parse_qs
                mid=parse_qs(urlsplit(m['report']).query).get('meeting')
                same=[x for x in rows if mid and parse_qs(urlsplit(x.get('report','')).query).get('meeting')==mid and compact(x['team'])==compact(name)]
                if not same and mid:
                    same=[x for x in rows if parse_qs(urlsplit(x.get('report','')).query).get('meeting')==mid and x.get('home')==m['home']]
                if not same and m.get('original_date'):
                    same=[x for x in rows if x.get('date')==m['original_date'] and compact(x['team'])==compact(name) and compact(x['opponent'])==compact(m['opponent']) and x.get('home')==m['home']]
                hit=same or direct
                if len(hit)==1:
                    target=hit[0]
                    if m.get('status') in ('interrupted','postponed') and target.get('score') is None and m.get('rescheduled_date') and not target.get('rescheduled_date'):
                        target['date']=m['rescheduled_date'];target['time']=m.get('rescheduled_time') or m['time']
                    if not target.get('time') and m['time']:target['time']=m['time']
                    if target.get('score') is None and m['score'] is not None and target.get('status') not in ('interrupted','postponed','in_progress','partial'):target['score']=m['score']
                    if target.get('score') is None:
                        for k in ('status','original_date','original_time','rescheduled_date','rescheduled_time','interim_score','interim_sets','interim_games'):
                            if k in m and k not in target:target[k]=m[k]
                    if not target.get('report'):target['report']=m['report']
                    continue
                if len(hit)>1:continue
                # A unique same-time opponent and matching age class may use
                # different short names in the club and group reports.
                def age(n):
                    return re.search(r'\d+',n or '')
                similar=[x for x in candidates if x.get('time')==m['time'] and compact(x['team']).startswith(compact(name.split()[0])) and (age(x['team']).group() if age(x['team']) else '')==(age(name).group() if age(name) else '')]
                if len(similar)==1:continue
                rows.append(m);existing.setdefault(key(m),[]).append(m);added+=1
    print('Additional matchcenter fixtures from team groups:',added,flush=True)
    return rows
def recorded_result(m):
    score=m.get('score')
    return m.get('status') not in ('interrupted','postponed','in_progress','partial','cancelled') and isinstance(score,list) and len(score)==2 and all(isinstance(v,int) and v>=0 for v in score) and any(score)
def meeting_id(m):
    from urllib.parse import parse_qs
    return parse_qs(urlsplit(m.get('report') or '').query).get('meeting',[''])[0]
def result_key(m):
    return (m.get('date'),compact(m.get('team')),compact(m.get('opponent')),bool(m.get('home')))
def stamp_results(rows,now,previous=None):
    if previous is None:
        try:previous=json.loads(Path('site/matches-previous.json').read_text(encoding='utf-8')).get('matches',[])
        except (OSError,ValueError,AttributeError):previous=[]
    by_id={meeting_id(m):m for m in previous if meeting_id(m)}
    by_key={result_key(m):m for m in previous}
    marked=0;recent=[]
    for m in rows:
        if not recorded_result(m):continue
        old=by_id.get(meeting_id(m)) or by_key.get(result_key(m))
        # A previous result with a NULL timestamp predates timestamp support.
        # Backfill conservatively from the match start; never refresh the age
        # of historical results each time the importer runs.
        stamp=None
        if old is not None and recorded_result(old):
            value=old.get('result_first_seen')
            if isinstance(value,str):
                try:
                    parsed=datetime.fromisoformat(value)
                    if parsed.tzinfo is not None and parsed<=now:stamp=parsed
                except ValueError:pass
        elif old is not None:
            stamp=now
        if stamp is None:
            try:started=datetime.fromisoformat(m['start_at'])
            except (ValueError,TypeError,KeyError):
                try:started=datetime.fromisoformat(m['date']).replace(tzinfo=ZoneInfo('Europe/Berlin'))
                except (ValueError,TypeError,KeyError):started=None
            if started and started.tzinfo is not None and started<=now:
                stamp=started
        m['result_first_seen']=stamp.isoformat(timespec='seconds') if stamp else None
        if stamp:
            marked+=1
            if timedelta(0)<=now-stamp<timedelta(hours=48):
                recent.append({'team':m['team'],'date':m['date'],'score':m['score'],'first_seen':m['result_first_seen']})
    print('Result timestamps retained or assigned:',marked,flush=True)
    print('Matchcenter NEW results:',json.dumps(recent,ensure_ascii=False),flush=True)
def fetch_club_fixtures():
    """Retry both transport errors and unusable HTTP 200 responses."""
    for attempt in range(1,4):
        try:
            response=requests.get(URL,timeout=(12,40),headers={'User-Agent':'NTC93 club website / public match schedule','Cache-Control':'no-cache'})
            response.raise_for_status()
            return parse(BeautifulSoup(response.content,'html.parser'))
        except (requests.RequestException, ValueError) as exc:
            print(f'::warning::Club schedule attempt {attempt}/3 failed: {type(exc).__name__}',flush=True)
            if attempt==3:raise
            time.sleep(5 if attempt==1 else 15)

def main():
    rows=fetch_club_fixtures()
    rows=merge_team_fixtures(rows)
    for row in rows:
        if hall_work_postponement(row):print('Club-confirmed postponement: U12 II vs NTC Die Känguruhs, 19.12.2026 10:00; replacement date open',flush=True)
    now=datetime.now(ZoneInfo('Europe/Berlin'))
    for row in rows:
        try:row['start_at']=datetime.fromisoformat(row['date']+'T'+row['time']).replace(tzinfo=ZoneInfo('Europe/Berlin')).isoformat()
        except (ValueError,TypeError):row['start_at']=None
    enrich(rows)
    for row in rows:
        if row.get('status') in ('interrupted','postponed','in_progress','partial') and row.get('score') is not None:
            if row.get('status')!='postponed':row.setdefault('interim_score',row['score'])
            row['score']=None
        wespen_provisional_result(row)
    stamp_results(rows,now)
    today=now.date().isoformat()
    print('Matchcenter today:',json.dumps([{'team':m['team'],'time':m['time'],'opponent':m['opponent'],'score':m['score']} for m in rows if m['date']==today],ensure_ascii=False),flush=True)
    rows.sort(key=lambda m:(m['date'],m.get('time') or '',m['team']))
    data={'updated':datetime.now(ZoneInfo('Europe/Berlin')).isoformat(timespec='seconds'),'source':URL,'matches':rows}
    out=Path('site/matches.json');out.write_text(json.dumps(data,ensure_ascii=False),encoding='utf-8')
    print(f'{len(rows)} public club fixtures imported')
if __name__=='__main__': main()
