"""Import only public sporting details of nuLiga meeting reports."""
import re
import json
from pathlib import Path
from datetime import datetime,timedelta
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit,parse_qs,urlencode
from zoneinfo import ZoneInfo
from bs4 import BeautifulSoup
import requests

BASE='https://tvbb.liga.nu/cgi-bin/WebObjects/nuLigaTENDE.woa/wa/meetingReport'
ZONE=ZoneInfo('Europe/Berlin')
def report_url(raw):
    u=urlsplit(raw or '')
    q=parse_qs(u.query)
    meeting=q.get('meeting',[''])[0];championship=q.get('championship',[''])[0]
    if u.scheme!='https' or u.hostname!='tvbb.liga.nu' or not u.path.endswith('/meetingReport') or not re.fullmatch(r'\d{1,12}',meeting) or len(championship)>150:return ''
    return BASE+'?'+urlencode({**({'championship':championship} if championship else {}),'federation':'TVBB','meeting':meeting})
def norm(node):
    return ' '.join(node.get_text(' ',strip=True).split()) if node else ''
def pair(value):
    m=re.fullmatch(r'\s*(\d+)\s*:\s*(\d+)\s*',value)
    return [int(m[1]),int(m[2])] if m else None
def expanded(cells):
    out=[]
    for c in cells:
        try:n=min(20,max(1,int(c.get('colspan',1))))
        except (ValueError,TypeError):n=1
        out.extend([c]*n)
    return out
def players(cell):
    # nuLiga publishes surname, given name and optional lineup/LK in a cell.
    # Preserve the sporting name and w.o. indication, not player IDs or LK.
    parts=[]
    for line in cell.get_text('\n',strip=True).splitlines():
        v=' '.join(line.split())
        v=re.sub(r'\(\s*\d+(?:\s*,\s*LK\s*[\d.,]+)?\s*\)','',v,flags=re.I).strip()
        if not v or re.fullmatch(r'[\d\s.,()/+-]+',v) or re.fullmatch(r'LK\s*[\d,.]+',v,re.I):continue
        if re.fullmatch(r'\(?w\.?o\.?\)?',v,re.I):
            if parts:parts[-1]+=' (w.o.)'
            continue
        if re.search(r'[@]|https?://',v,re.I):continue
        # A player cell may contain "surname, given name" or a full name
        # without comma. Standalone rank and LK columns are excluded above.
        if (',' in v or len(v.split())>=2) and re.search(r'[^\W\d_]',v,re.UNICODE) and not re.search(r'\d|^(?:LK|Rang|Position|Summe|Matchpunkte|Heim|Gast)\b',v,re.I):
            parts.append(v)
        elif not parts and re.fullmatch(r'(?:nicht angetreten|n\.a\.|n\.n\.|N\. N\.|–|-)',v,re.I):parts.append(v)
    return ' / '.join(parts)[:300]
def table_rows(table):
    return [tr for tr in table.find_all('tr') if tr.find_parent('table') is table]
def row_cells(tr):
    return tr.find_all(['td','th'],recursive=False)
def canonical(v):
    return re.sub(r'[^a-z0-9äöüß]','',v.casefold())
def score_text(v):
    v=' '.join(v.split())
    return v if re.fullmatch(r'[\d\s:()¹²³⁴⁵⁶⁷⁸⁹⁰+\-\[\]]{1,40}',v) and ':' in v else ''
def reverse_score(v):
    left,right=v.split(':',1)
    return right.strip()+':'+left.strip()
def parse_report(soup,home):
    # nuLiga may put both sections in one table, with a colspan title row
    # and a repeated 8-cell header. Body rows have 10 (singles) or 12
    # (doubles) physical cells; the six result cells are at the end.
    result=[]
    for table in soup.find_all('table'):
        active=False;kind=None;games={'Einzel':[],'Doppel':[]}
        for tr in table_rows(table):
            raw=row_cells(tr)
            if not raw:continue
            labels=[canonical(norm(c)) for c in raw]
            if len(raw)==1:
                if 'einzel' in labels[0]:kind='Einzel';active=False
                elif 'doppel' in labels[0]:kind='Doppel';active=False
                else:active=False
                continue
            if any('1satz' in v or v=='satz1' for v in labels) and any('matchpunkte' in v for v in labels):
                active=True
                continue
            if not active:continue
            if len(raw)<=4 or labels[0] in ('einzel','einzelsumme','doppel','doppelsumme','gesamt','gesamtergebnis'):
                active=False
                continue
            for cs in (raw,expanded(raw)):
                prefix=cs[:-6]
                if len(prefix) not in (2,4,6,8):continue
                points=pair(norm(cs[-3]))
                if points not in ([1,0],[0,1],[0,0]):continue
                row_kind='Einzel' if len(raw)==10 else 'Doppel' if len(raw)==12 else kind
                if row_kind not in games:continue
                def side(cols):
                    names=[]
                    for c in cols:
                        v=players(c)
                        if v and v not in names:names.append(v)
                    return ' / '.join(names)
                split=len(prefix)//2
                h=side(prefix[:split]);a=side(prefix[split:])
                if not h and not a:continue
                sets=[v for c in cs[-6:-3] if (v:=score_text(norm(c)))]
                if not home:
                    points=points[::-1];sets=[reverse_score(v) for v in sets]
                games[row_kind].append({'ntc':(h if home else a) or '–','opponent':(a if home else h) or '–','sets':sets,'point':points})
                break
        for k,rows in games.items():
            if rows:result.append({'kind':k,'games':rows})
    return result
def report_diagnostic(soup):
    # Log only structural information, never names, contact data or remarks.
    tables=[]
    for table in soup.find_all('table'):
        trs=table_rows(table)
        for tr in trs:
            cs=row_cells(tr);labels=[canonical(norm(c)) for c in cs]
            if any('satz' in x for x in labels) and any('matchpunkte' in x for x in labels):
                tables.append({'header_columns':len(cs),'result_headers':[x for x in labels if x in ('1satz','2satz','3satz','satz1','satz2','satz3','matchpunkte','sätze','spiele')],'row_widths':[len(row_cells(t)) for t in trs[:12]]})
                break
    for t in tables:t['format']='common-table'
    # Report the shape of the first sports row, without emitting player names.
    for table in soup.find_all('table'):
        sample=[]
        for tr in table_rows(table):
            cs=row_cells(tr)
            if len(cs) not in (10,12):continue
            prefix=cs[:-6]
            sample.append({'width':len(cs),'name_cells':[bool(players(c)) for c in prefix],
                           'score_cells':[bool(score_text(norm(c))) for c in cs[-6:]],
                           'point':pair(norm(cs[-3]))})
            if len(sample)>=6:break
        if sample:
            tables.append({'sport_rows':sample})
            break
    return json.dumps(tables,ensure_ascii=False)
def fetch_one(task):
    url,home=task
    meeting=parse_qs(urlsplit(url).query).get('meeting',[''])[0]
    simple=BASE+'?'+urlencode({'federation':'TVBB','meeting':meeting})
    error=None
    for candidate in dict.fromkeys((url,simple)):
        try:
            r=requests.get(candidate,timeout=(8,20),headers={'User-Agent':'NTC93 club website / public match results'},allow_redirects=False)
            r.raise_for_status()
            if r.status_code!=200:raise ValueError('unexpected redirect')
            soup=BeautifulSoup(r.content,'html.parser')
            groups=parse_report(soup,home)
            if not groups:raise ValueError('no recognizable sporting rows; structure='+report_diagnostic(soup))
            return task,{'sections':groups,'updated':datetime.now(ZONE).isoformat(timespec='seconds')},None
        except Exception as exc:error=type(exc).__name__+': '+str(exc)[:650]
    return task,None,error
def enrich(rows,previous=None):
    if previous is None:
        try:previous=json.loads(Path('site/matches-previous.json').read_text(encoding='utf-8')).get('matches',[])
        except (OSError,ValueError,AttributeError):previous=[]
    old={(parse_qs(urlsplit(report_url(m.get('report',''))).query).get('meeting',[''])[0],m.get('home')):m for m in previous if isinstance(m,dict) and isinstance(m.get('details'),dict) and m['details'].get('sections')}
    tasks={}
    today=datetime.now(ZONE).date()
    for m in rows:
        url=report_url(m.get('report',''))
        if not url or not isinstance(m.get('score'),list):continue
        m['report']=url
        key=(url,m['home']);prev=old.get((parse_qs(urlsplit(url).query).get('meeting',[''])[0],m['home']))
        try:recent=datetime.fromisoformat(m['date']).date()>=today-timedelta(days=14)
        except (ValueError,TypeError):recent=True
        if prev and prev.get('score')==m['score']:
            m['details']=prev['details']
            if not recent:continue
        tasks.setdefault(key,[]).append(m)
    with ThreadPoolExecutor(max_workers=2) as pool:
        for key,details,error in pool.map(fetch_one,tasks):
            for m in tasks[key]:
                if details:
                    totals=[sum(g['point'][i] for sec in details['sections'] for g in sec['games']) for i in (0,1)]
                    if totals==m['score']:
                        m['details']=details
                    else:
                        print('::warning::Meeting detail totals mismatch:',parse_qs(urlsplit(key[0]).query).get('meeting'),'imported',totals,'expected',m['score'],flush=True)
                        if not m.get('details'):m['details_status']='unavailable'
                elif not m.get('details'):m['details_status']='unavailable'
            if error:print('::warning::Meeting detail unavailable:',parse_qs(urlsplit(key[0]).query).get('meeting'),error,flush=True)
    print('Public meeting details:',sum(bool(m.get('details',{}).get('sections')) for m in rows),'of',sum(isinstance(m.get('score'),list) for m in rows),'scored matches',flush=True)
