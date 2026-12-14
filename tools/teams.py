"""Public nuLiga team groups, standings and club fixtures. No player/private contacts."""
import json,re,hashlib,copy,time as clock
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from urllib.parse import urljoin,urlsplit,parse_qs,urlencode
from concurrent.futures import ThreadPoolExecutor
from bs4 import BeautifulSoup
import requests
from match_reports import enrich,report_url,schedule_status, schedule_status_text
from schedule_overrides import hall_work_postponement

BASE='https://tvbb.liga.nu/cgi-bin/WebObjects/nuLigaTENDE.woa/wa/'
CLUB=BASE+'clubTeams?club=36381'
HOST='tvbb.liga.nu'
TZ=ZoneInfo('Europe/Berlin')
def text(node):return ' '.join(node.get_text(' ',strip=True).split()) if node else ''
def href(a):
    if not a:return ''
    u=urljoin(BASE,a.get('href',''))
    return u if urlsplit(u).scheme=='https' and urlsplit(u).hostname==HOST else ''
def param(url,key):return parse_qs(urlsplit(url).query).get(key,[''])[0]
def group_link(url):
    championship=param(url,'championship');group=param(url,'group')
    return BASE+'groupPage?'+urlencode({'championship':championship,'group':group}) if championship and group else url
def is_placement(name):
    return bool(re.search(r'platzierung|\bum\s+(?:den\s+)?platz\b|\bspiel\s+um\b|\bplatz\s+\d+\b|play[\s-]?off|endrunde|zwischenrunde|finalrunde|halbfinale|viertelfinale',name,re.I))
def fetch(url):
    r=requests.get(url,timeout=(8,35),headers={'User-Agent':'NTC93 club website / public team standings'})
    r.raise_for_status()
    if urlsplit(r.url).hostname!=HOST:raise ValueError('unexpected host')
    return BeautifulSoup(r.content,'html.parser')
def cells(tr):return tr.find_all(['td','th'],recursive=False)
def canonical(s):return re.sub(r'[^a-z0-9äöüß]','',s.casefold())
def category(name,season):
    n=name.casefold()
    if 'mixed' in n or 'doppel' in n or 'mixed/doppel' in season.casefold():return 'Mixed & Doppel'
    if re.match(r'^(u\s*\d|midcourt|kleinfeld)',n):return 'Jugend'
    if n.startswith('damen'):return 'Seniorinnen' if re.match(r'^damen\s+\d',n) else 'Damen'
    if n.startswith('herren'):return 'Senioren' if re.match(r'^herren\s+\d',n) else 'Herren'
    return 'Weitere Teams'
def season_label(s):
    if 'mixed/doppel' in s.casefold():return s.replace('TVBB ','')
    return re.sub(r'^(?:TVBB|DTB|NO)\s+','',s)
def season_sort(s):
    years=re.findall(r'20\d\d',s)
    return ((int(years[0]) if years else 0),2 if 'winter' in s.casefold() else 1 if 'sommer' in s.casefold() else 0)
def club_rows(soup):
    found={}
    for table in soup.find_all('table'):
        for tr in table.find_all('tr'):
            cs=cells(tr)
            links=[link for cell in cs for link in cell.select('a[href]') if link.find_parent('tr') is tr]
            team_links={href(x):x for x in links if param(href(x),'team') and text(x)}
            group_links={group_link(href(x)):x for x in links if param(href(x),'group') and urlsplit(href(x)).path.endswith('/groupPage')}
            if len(team_links)!=1 or len(group_links)!=1:continue
            a=next(iter(team_links.values()))
            g=next(iter(group_links.values()))
            if not a or not g:continue
            team_url,group_url=href(a),group_link(href(g))
            season=param(group_url,'championship') or param(team_url,'championship')
            tid=param(team_url,'team')
            if not season or not tid:continue
            identity=hashlib.sha256((season+'|'+tid).encode()).hexdigest()[:16]
            name=text(a)
            if not name:continue
            found[(identity,param(group_url,'group'))]={'id':identity,'team_id':tid,'name':name,'season':season_label(season),'championship':season,'category':category(name,season),'group':text(g),'group_url':group_url,'source':team_url,'rank':None,'points':'','table':[],'matches':[],'group_matches':None,'status':'pending','placement':is_placement(text(g)),'rounds':[]}
    if not found:raise ValueError('No grouped club teams found')
    return list(found.values())
def headers(table):
    for tr in table.find_all('tr'):
        cs=cells(tr)
        labels=[canonical(text(c)) for c in cs]
        if 'mannschaft' in labels and 'rang' in labels:return 'standings',labels
        if 'heimmannschaft' in labels and 'gastmannschaft' in labels:return 'schedule',labels
    return '',[]
def index(labels,*choices):
    for c in choices:
        if c in labels:return labels.index(c)
    return None
def team_id(cell):
    for a in cell.select('a[href]'):
        p=param(href(a),'team')
        if p:return p
    return ''
def club_name(name):
    return bool(re.match(r'^Neuenhagener (?:Tennisclub|TC) 93(?:\s+(?:I{1,3}|IV|V|VI{0,3}|IX|X))?$',name,re.I))
def suffix(name):
    n=re.sub(r'\s*\(\d+er\)\s*$','',name).strip()
    m=re.search(r'\s+(I{1,3}|IV|V|VI{0,3}|IX|X)$',n)
    return m.group(1) if m else 'I'
def own(team,name,tid):
    if tid:return tid==team['team_id']
    return club_name(name) and suffix(name)==suffix(team['name'])
def score(value):
    m=re.fullmatch(r'(\d+)\s*:\s*(\d+)',value)
    return [int(m[1]),int(m[2])] if m else None
def parse_group(soup,placement=False):
    standings=[];matches=[]
    for table in soup.find_all('table'):
        kind,labels=headers(table)
        if not kind:continue
        if kind=='standings':
            fields={'rank':index(labels,'rang'),'name':index(labels,'mannschaft'),'played':index(labels,'begegnungen','spieleanzahl'),'wins':index(labels,'s'),'draws':index(labels,'u'),'losses':index(labels,'n'),'points':index(labels,'tabpunkte','punkte','tabellenpunkte'),'match_points':index(labels,'matchpunkte'),'sets':index(labels,'sätze','satze'),'games':index(labels,'spiele')}
            for tr in table.find_all('tr'):
                cs=tr.find_all('td',recursive=False)
                if len(cs)!=len(labels):continue
                def get(k):
                    i=fields[k];return text(cs[i]) if i is not None else ''
                name=get('name');rank=get('rank')
                if not name or not re.fullmatch(r'\d+\.?',rank):continue
                r={k:get(k) for k in fields}
                r['rank']=int(rank.rstrip('.'));r['team_id']=team_id(cs[fields['name']])
                # nuLiga uses a dedicated icon cell (alt/title="Aufsteiger").
                # Read only status icons/labels, never infer promotion from rank.
                marks=[]
                for marker in tr.select('img[alt],img[title],span[title],abbr[title]'):
                    marks.extend(str(marker.get(a,'')) for a in ('alt','title'))
                if fields['rank'] is not None:
                    for cell in cs[:fields['rank']]:
                        marks.append(text(cell))
                r['promotion']=any(re.search(r'\bAufsteiger\b|\bAufstiegsplatz\b',m,re.I) for m in marks)
                r['relegation']=any(re.search(r'\bAbsteiger\b|\bAbstiegsplatz\b',m,re.I) for m in marks)
                standings.append(r)
        else:
            hi=index(labels,'heimmannschaft');ai=index(labels,'gastmannschaft')
            mi=index(labels,'matchpunkte');si=index(labels,'sätze','satze');gi=index(labels,'spiele');ri=index(labels,'spielbericht')
            date='';time=''
            for tr in table.find_all('tr'):
                cs=tr.find_all('td',recursive=False)
                if len(cs)<5:continue
                # nuLiga includes separate weekday, date/time and marker cells;
                # determine columns from the trailing result cells if headers span them.
                if len(cs)==len(labels):h,a=hi,ai
                else:
                    h=len(cs)-6;a=h+1
                if h is None or a is None or h<1 or a>=len(cs):continue
                lead=' '.join(text(c) for c in cs[:h])
                m=re.search(r'\b(\d{1,2}\.\d{1,2}\.20\d{2})\b',lead)
                t=re.search(r'\b(\d{1,2}:\d{2})\b',lead)
                if m:
                    try:date=datetime.strptime(m[1],'%d.%m.%Y').date().isoformat()
                    except ValueError:date=''
                    time=''
                if t:time=t[1].zfill(5)
                home,away=text(cs[h]),text(cs[a])
                if (not date and not placement) or not home or not away:continue
                def after(offset):
                    pos=a+offset
                    return text(cs[pos]) if pos<len(cs) else ''
                report=next((report_url(href(x)) for x in tr.select('a[href]') if report_url(href(x))), '')
                round_label=''
                if placement:
                    round_label=next((text(c) for c in cs[:h] if re.search(r'platz|finale|runde',text(c),re.I)), '')
                    if not round_label:
                        number=next((text(c) for c in reversed(cs[:h]) if re.fullmatch(r'\d{1,2}',text(c))), '')
                        if number:round_label='Spiel '+number
                status=schedule_status(schedule_status_text(tr),date,time)
                result=score(after(1))
                row={'round_label':round_label,'date':date,'time':time,'home':home,'away':away,'home_id':team_id(cs[h]),'away_id':team_id(cs[a]),'score':result,'sets':after(2),'games':after(3),'report':report,**status}
                if status.get('status')=='interrupted':
                    row['interim_score']=result
                    row['score']=None
                hall_work_postponement(row,group=True)
                matches.append(row)
    # A legitimate empty schedule can precede the season; never fabricate ranks.
    if not standings and not (placement and matches):raise ValueError('No ranking rows found in group' if not placement else 'No placement matches found')
    return standings,matches
def get_group(task):
    url,placement=task
    err=''
    for attempt in range(3):
        try:return url,parse_group(fetch(url),placement),None
        except Exception as exc:
            err=type(exc).__name__+': '+str(exc)[:160]
            if attempt<2:clock.sleep(1.5*(attempt+1))
    return url,None,err
def public_group_matches(team,fixtures,mine):
    """Keep the original home/away order; the separate NTC matches stay NTC-oriented."""
    rows=[];seen=set()
    for f in fixtures:
        home=own(team,f['home'],f['home_id']);away=own(team,f['away'],f['away_id'])
        if not home and not away and len(mine)==1:
            home=f['home']==mine[0]['name'];away=f['away']==mine[0]['name']
        m={k:f[k] for k in ('round_label','date','time','home','away','score','report','status','original_date','original_time','rescheduled_date','rescheduled_time','interim_score') if k in f}
        m['own_home']=home;m['own_away']=away
        if m.get('score')==[0,0]:m['score']=None
        if m.get('status') in ('interrupted','postponed','partial','in_progress','cancelled'):
            if m.get('score') is not None and m['status'] in ('interrupted','partial','in_progress'):m.setdefault('interim_score',m['score'])
            m['score']=None
        key=(m.get('date'),m.get('time'),m['home'],m['away'],m.get('round_label'),m.get('report'))
        if key in seen:continue
        seen.add(key);rows.append(m)
    return sorted(rows,key=lambda m:(m.get('rescheduled_date') or m.get('date') or '9999',m.get('rescheduled_time') or m.get('time') or '',m['home'],m['away']))
def flip_report(details):
    """Convert a report between NTC-relative and original home/guest order."""
    out=copy.deepcopy(details)
    for sec in out.get('sections',[]):
        for g in sec.get('games',[]):
            g['ntc'],g['opponent']=g.get('opponent','–'),g.get('ntc','–')
            g['point']=g['point'][::-1]
            g['sets']=[':'.join(v.split(':')[::-1]) for v in g.get('sets',[])]
    return out
def report_id(m):
    return param(report_url(m.get('report','')),'meeting')
def group_adapters(records):
    for t in records:
        for group in [t,*t.get('rounds',[])]:
            for m in group.get('group_matches') or []:
                a={**m,'home':True,'team':t['name'],'league':group['group'],'championship':t['championship']}
                yield m,a
def enrich_group_reports(teams,previous,own_results):
    # Reuse reports already downloaded for the club, reversing away matches.
    own_by_id={}
    for m in own_results:
        mid=report_id(m)
        if mid and m.get('details',{}).get('sections'):own_by_id[mid]=m
    old=[a for _,a in group_adapters(previous)]
    pending=[];pairs=list(group_adapters(teams))
    for row,a in pairs:
        m=own_by_id.get(report_id(a))
        if m:
            same_score=(m.get('score') if m['home'] or m.get('score') is None else m['score'][::-1])==a.get('score')
            own_interim=m.get('interim_score')
            if not m['home'] and isinstance(own_interim,list):own_interim=own_interim[::-1]
            if same_score and (a.get('score') is not None or own_interim==a.get('interim_score')):
                a['details']=m['details'] if m['home'] else flip_report(m['details'])
                for k in ('status','expected_points','details_status'):
                    if k in m:a[k]=m[k]
                if own_interim is not None:a['interim_score']=own_interim
                continue
        pending.append(a)
    enrich(pending,previous=old,contexts={id(a):{'scope':'group','home_team':row.get('home'),'away_team':row.get('away')} for row,a in pairs})
    for row,a in pairs:
        for k in ('score','interim_score','status','expected_points','details','details_status','original_date','original_time','rescheduled_date','rescheduled_time'):
            if k in a:row[k]=a[k]
    print('Group reports available:',sum(bool(r.get('details',{}).get('sections')) for r,_ in pairs),'of',sum(isinstance(r.get('score'),list) for r,_ in pairs),'scored group fixtures',flush=True)
def previous_data():
    try:return json.loads(Path('site/teams-previous.json').read_text(encoding='utf-8'))
    except (OSError,ValueError):return {}
def old_group_key(t):
    return (t.get('championship'),t.get('team_id'),param(t.get('group_url',''),'group'))
def merge_rounds(teams):
    main=[t for t in teams if not t['placement']]
    for extra in [t for t in teams if t['placement']]:
        candidates=[t for t in main if t['championship']==extra['championship'] and t['team_id']==extra['team_id']]
        if len(candidates)!=1:
            candidates=[t for t in main if t['championship']==extra['championship'] and canonical(t['name'])==canonical(extra['name'])]
        if len(candidates)!=1:
            print('::warning::Placement round could not be uniquely assigned:',extra['name'],extra['group'])
            main.append(extra);continue
        parent=candidates[0]
        if parent['id']!=extra['id']:
            parent.setdefault('aliases',[]).append(extra['id'])
        parent['rounds'].append({k:extra[k] for k in ('group','group_url','table','matches','status','placement','group_matches')})
        parent['rounds'][-1].update(team_id=extra['team_id'],championship=extra['championship'],data_updated=extra.get('data_updated',''))
        print('Placement round assigned:',extra['name'],extra['group'],'->',parent['group'],flush=True)
    return main
def discover_teams(previous):
    for attempt in range(3):
        try:
            return club_rows(fetch(CLUB))
        except (requests.RequestException, ValueError) as error:
            print('::warning::Club team index unavailable:', str(error)[:150], flush=True)
            if attempt < 2:
                clock.sleep(2 ** attempt)
    # Reuse only known group identities. Standings and fixtures are fetched again.
    teams = []
    for parent in previous.get('teams', []):
        for group in [parent, *parent.get('rounds', [])]:
            url = group.get('group_url', '')
            parts = urlsplit(url)
            championship = param(url, 'championship')
            tid = str(group.get('team_id') or parent['team_id'])
            if (parts.scheme != 'https' or parts.netloc != HOST or
                    not parts.path.endswith('/groupPage') or not param(url, 'group').isdigit() or
                    championship != parent['championship'] or not tid.isdigit()):
                raise ValueError('Invalid saved group identity')
            identity = hashlib.sha256((championship+'|'+tid).encode()).hexdigest()[:16]
            team = {key: parent[key] for key in ('name','category','season','championship','source')}
            team.update(id=identity, team_id=tid, group=group['group'], group_url=group_link(url),
                        placement=group.get('placement',False), rank=None, points='', table=[],
                        matches=[], group_matches=None, rounds=[], status='pending')
            teams.append(team)
    if not teams:
        raise ValueError('No valid club index or previous group list')
    print('Refreshing known nuLiga groups from previous index:', len(teams), flush=True)
    return teams

def promotion_certainty(table, fixtures):
    """Prove a direct promotion place by worst-case table-point differences.

    Only use a complete balanced round-robin schedule and standings that
    reconcile with played fixtures. Equality is deliberately not a proof:
    match/set/game tiebreakers could still change the order.
    """
    from collections import Counter
    from itertools import combinations
    names=[r.get('name') for r in table]
    places=sum(bool(r.get('promotion')) for r in table)
    if len(names)<2 or len(set(names))!=len(names) or not places or places>=len(names):
        return set()
    if sorted(r['rank'] for r in table if r.get('promotion'))!=list(range(1,places+1)):
        return set()
    pairs=Counter(); played=Counter(); remaining=Counter(); won=Counter(); lost=Counter()
    for f in fixtures:
        h,a=f.get('home'),f.get('away')
        if h not in names or a not in names or h==a:return set()
        pairs[tuple(sorted((h,a)))]+=1
        score=f.get('score')
        if f.get('status') in ('cancelled','interrupted','postponed','partial','in_progress') or not isinstance(score,list) or len(score)!=2 or sum(score) not in (3,6,9):
            remaining[h]+=1;remaining[a]+=1
            continue
        played[h]+=1;played[a]+=1
        points=2 if score[0]>score[1] else 0 if score[0]<score[1] else 1
        won[h]+=points;lost[h]+=2-points;won[a]+=2-points;lost[a]+=points
    # Avoid false guarantees if a group schedule has missing or duplicate rows.
    expected=[pairs[tuple(sorted(pair))] for pair in combinations(names,2)]
    if not expected or min(expected)<1 or len(set(expected))!=1:return set()
    limits={}
    for row in table:
        name=row['name']
        points=re.fullmatch(r'\s*(\d+)\s*:\s*(\d+)\s*',str(row.get('points','')))
        try: count=int(row.get('played',''))
        except (TypeError,ValueError):return set()
        if not points or count!=played[name]:return set()
        positive,negative=map(int,points.groups())
        if (positive,negative)!=(won[name],lost[name]):return set()
        diff=positive-negative
        limits[name]=(diff-2*remaining[name],diff+2*remaining[name])
    return {r['name'] for r in table if r.get('promotion') and
            sum(limits[n][1]>=limits[r['name']][0] for n in names if n!=r['name'])<places}

def ntc_report_contexts(teams):
    return {id(m):{'scope':'NTC','season':t['season'],'team':t['name'],'league':group.get('group','')}
            for t in teams for group in [t,*t.get('rounds',[])] for m in group.get('matches',[])}

def missing_ntc_reports(teams):
    """Only scored NTC fixtures without published sporting details."""
    contexts=ntc_report_contexts(teams)
    missing=[]
    for t in teams:
        for group in [t,*t.get('rounds',[])]:
            for m in group.get('matches',[]):
                score=m.get('score')
                if not isinstance(score,list) or not any(score) or m.get('details',{}).get('sections'):continue
                missing.append({**contexts[id(m)],'date':m.get('date'),'time':m.get('time'),
                                'opponent':m.get('opponent'),'home':m.get('home'),'score':score,
                                'report':report_url(m.get('report','')) or None,
                                'reason':'details unavailable' if report_url(m.get('report','')) else 'no report link'})
    return sorted(missing,key=lambda m:(m['season'],m['date'] or '',m['team'],m['opponent'] or ''))

def main():
    previous=previous_data()
    teams=discover_teams(previous)
    urls=sorted({t['group_url']:t['placement'] for t in teams}.items())
    old={}
    for t in previous.get('teams',[]):
        if not isinstance(t,dict):continue
        if t.get('table') or t.get('matches'):old[old_group_key(t)]=t
        for extra in t.get('rounds',[]):
            if not isinstance(extra,dict) or not (extra.get('table') or extra.get('matches')):continue
            extra=dict(extra,championship=extra.get('championship') or t.get('championship'),team_id=extra.get('team_id') or t.get('team_id'))
            old[old_group_key(extra)]=extra
    with ThreadPoolExecutor(max_workers=2) as pool:
        groups={u:(data,err) for u,data,err in pool.map(get_group,urls)}
    ok=0
    for team in teams:
        result,err=groups[team['group_url']]
        if not result:
            saved=old.get(old_group_key(team))
            if saved:
                for k in ('rank','points','table','matches','group_matches','promotion_status','relegation_status'):
                    if k in saved:team[k]=saved[k]
                team['status']='cached'
                team['data_updated']=saved.get('data_updated') or previous.get('updated','')
                # Cached groups retain their timestamp and do not count as a fresh import.
                print('::warning::Group refresh failed, last valid data retained:',team['name'],team['group'],err)
            else:
                team['status']='unavailable'
                print('::warning::Group unavailable:',team['name'],team['group'],err)
            continue
        ranks,fixtures=result
        table=[]
        for r in ranks:
            item={k:v for k,v in r.items() if k!='team_id'}
            item['own']=own(team,r['name'],r['team_id'])
            item['club']=club_name(r['name'])
            table.append(item)
        mine=[r for r in table if r['own']]
        if len(mine)!=1:
            # Fallback only when exact team name/suffix identifies a unique row.
            fallback=[r for r in table if club_name(r['name']) and suffix(r['name'])==suffix(team['name'])]
            if len(fallback)==1:
                for r in table:r['own']=r is fallback[0]
                mine=fallback
        if len(mine)==1:team['rank']=mine[0]['rank'];team['points']=mine[0]['points'];team['status']='ok';ok+=1
        elif team['placement'] and not table:team['status']='ok'
        else:team['status']='unmatched';print('::warning::Team identity not uniquely identified:',team['name'],team['season'])
        # A current promotion position is not yet a confirmed season result.
        # Only mark a completed competition as promoted when its entire schedule
        # has been played, not simply when the team occupies first place.
        complete=bool(fixtures) and all(isinstance(f.get('score'),list) and sum(f['score']) in (3,6,9) and f.get('status') not in ('cancelled','interrupted','postponed','partial','in_progress') for f in fixtures)
        secured=promotion_certainty(table,fixtures) if not team.get('placement') and not complete else set()
        for row in table:
            row['promotion_status']=('promoted' if complete else 'secured' if row['name'] in secured else 'position') if row.get('promotion') else ''
        if secured:print('Mathematically secured promotion:',team['group'],', '.join(sorted(secured)),flush=True)
        for row in table:
            row['relegation_status']=('relegated' if complete else 'position') if row.get('relegation') else ''
        team['promotion_status']=mine[0]['promotion_status'] if len(mine)==1 else ''
        team['relegation_status']=mine[0]['relegation_status'] if len(mine)==1 else ''
        team['table']=table
        team['group_matches']=public_group_matches(team,fixtures,mine)
        for f in fixtures:
            home=own(team,f['home'],f['home_id']);away=own(team,f['away'],f['away_id'])
            if not home and not away:
                # The same exact names are used on standings and fixtures.
                if len(mine)==1:
                    home=f['home']==mine[0]['name'];away=f['away']==mine[0]['name']
            if home==away:continue
            item={'round_label':f.get('round_label',''),'date':f['date'],'time':f['time'],'home':home,'opponent':f['away'] if home else f['home'],'score':f['score'] if home or f['score'] is None else list(reversed(f['score'])),'report':f['report']}
            for k in ('status','original_date','original_time','rescheduled_date','rescheduled_time'):
                if k in f:item[k]=f[k]
            if f.get('status')=='interrupted':
                if f.get('interim_score') is not None:item['interim_score']=f['interim_score'] if home else f['interim_score'][::-1]
                for src,dst in (('sets','interim_sets'),('games','interim_games')):
                    if f.get(src):item[dst]=f[src] if home else ':'.join(reversed(f[src].split(':')))
            team['matches'].append(item)
        team['matches'].sort(key=lambda m:(m['date'] or '9999',m['time']))
        if team['placement']:
            if not team['matches']:
                saved=old.get(old_group_key(team))
                if saved and saved.get('matches'):
                    team['matches']=saved['matches']
                    if saved.get('group_matches') is not None:team['group_matches']=saved['group_matches']
                    team['status']='cached'
                    team['data_updated']=saved.get('data_updated') or previous.get('updated','')
                else:team['status']='unavailable'
            print('Placement fixtures imported:',team['name'],team['group'],len(team['matches']),flush=True)
    if not ok:raise ValueError('No teams with matched standings; keep previous file')
    teams=merge_rounds(teams)
    # All listed seasons, including separate placement rounds. Keep the
    # historical reports cached across refreshes and validate score totals.
    def meetings(records):
        return [m for t in records for group in [t,*t.get('rounds',[])] for m in group.get('matches',[]) if isinstance(m.get('score'),list) and any(m['score'])]
    all_results=meetings(teams)
    enrich(all_results,previous=meetings(previous.get('teams',[])),contexts=ntc_report_contexts(teams))
    enrich_group_reports(teams,previous.get('teams',[]),all_results)
    for season in sorted({t['season'] for t in teams}):
        rows=meetings([t for t in teams if t['season']==season])
        print('Team report coverage:',season,sum(bool(m.get('details',{}).get('sections')) for m in rows),'of',len(rows),'results',flush=True)
    missing=missing_ntc_reports(teams)
    print('Missing NTC match reports:',len(missing),flush=True)
    for m in missing:
        print('::warning::Missing NTC match report: '+json.dumps(m,ensure_ascii=False),flush=True)
    # Audit the exact serialized placement data, not just the group import count.
    for team in teams:
        for extra in team.get('rounds',[]):
            print('Published placement:',team['id'],team['season'],team['name'],extra['group'],json.dumps([{'date':m['date'],'opponent':m['opponent'],'score':m['score']} for m in extra['matches']],ensure_ascii=False),flush=True)
    seasons=sorted({t['season'] for t in teams},key=season_sort,reverse=True)
    teams.sort(key=lambda t:(t['category'],t['name'],t['id']))
    data={'updated':datetime.now(TZ).isoformat(timespec='seconds'),'source':CLUB,'seasons':seasons,'teams':teams}
    out=Path('site/teams.json');tmp=out.with_suffix('.tmp');tmp.write_text(json.dumps(data,ensure_ascii=False),encoding='utf-8');tmp.replace(out)
    print(f'nuLiga teams: {len(teams)}, groups: {len(urls)}, matched standings: {ok}, seasons: {seasons}',flush=True)

if __name__=='__main__':main()
