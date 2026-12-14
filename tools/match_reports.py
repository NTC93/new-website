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
def schedule_status_text(row):
    # Status can be in a separate date cell, tooltip or status icon, not just the report column.
    marks=[norm(row)]
    for node in [row,*row.select('[title],[alt],[aria-label]')]:
        for attr in ('title','alt','aria-label'):
            if node.get(attr):marks.append(str(node[attr]))
    return ' '.join(marks)

def schedule_status(value,date,time=None):
    """Recognize explicit nuLiga status labels, not arbitrary player remarks."""
    v=' '.join(str(value or '').split())
    if re.search(r'\b(?:unterbrochen|abgebrochen|spielabbruch)\b',v,re.I):status='interrupted'
    elif re.search(r'\babgesagt\b|\bannulliert\b',v,re.I):status='cancelled'
    elif re.search(r'\bverschoben\b|\bverlegt\b|\bursprünglich am\b',v,re.I):status='postponed'
    else:return {}
    result={'status':status}
    original=re.search(r'(?:unterbrochen|abgebrochen|ursprünglich)\s+am\s+(\d{1,2})\.(\d{1,2})\.(?:(20\d{2})\b)?(?:\s+(\d{1,2}:\d{2}))?',v,re.I)
    if original:
        try:
            current=datetime.fromisoformat(date)
            year=int(original[3]) if original[3] else current.year
            old=datetime(year,int(original[2]),int(original[1]))
            if not original[3] and old.date()>current.date():old=old.replace(year=year-1)
            result['original_date']=old.date().isoformat()
            if original[4]:result['original_time']=original[4].zfill(5)
        except (ValueError,TypeError):pass
    new=re.search(r'(?:verschoben|verlegt)\s+auf\s+(\d{1,2}\.\d{1,2}\.20\d{2})(?:\s+(\d{1,2}:\d{2}))?',v,re.I)
    if new:
        try:result['rescheduled_date']=datetime.strptime(new[1],'%d.%m.%Y').date().isoformat()
        except ValueError:pass
        if new[2]:result['rescheduled_time']=new[2].zfill(5)
    elif result.get('original_date') and date and (result['original_date']!=date or result.get('original_time')!=time):
        result['rescheduled_date']=date
        if time:result['rescheduled_time']=time
    return result
def expanded(cells):
    out=[]
    for c in cells:
        try:n=min(20,max(1,int(c.get('colspan',1))))
        except (ValueError,TypeError):n=1
        out.extend([c]*n)
    return out
REPORT_VERSION=2
LK_PATTERN=re.compile(r'\bLK\s*[:=]?\s*(\d{1,2}(?:[.,]\d{1,2})?)(?![\d.,])',re.I)
def lk_value(value):
    m=LK_PATTERN.search(value)
    if not m:return ''
    value=m[1].replace('.',',')
    return value if 1<=float(value.replace(',','.'))<=25 else ''
def players(cell):
    # Keep explicitly published LK with the corresponding sporting name.
    # Do not publish player IDs, infer LK from lineup ranks or invent names.
    parts=[]
    for line in cell.get_text('\n',strip=True).splitlines():
        v=' '.join(line.split())
        lk=lk_value(v)
        v=re.sub(r'\(\s*\d+(?:\s*,\s*LK\s*[:=]?\s*[\d.,]+)?\s*\)','',v,flags=re.I).strip()
        v=re.sub(r'\(?\s*\bLK\s*[:=]?\s*\d{1,2}(?:[.,]\d{1,2})?\s*\)?','',v,flags=re.I).strip()
        if not v or re.fullmatch(r'[\d\s.,()/+-]+',v):
            if lk and parts and '(LK ' not in parts[-1]:parts[-1]+=' (LK '+lk+')'
            continue
        if re.fullmatch(r'\(?w\.?o\.?\)?',v,re.I):
            if parts:parts[-1]+=' (w.o.)'
            continue
        if re.search(r'[@]|https?://',v,re.I):continue
        if (',' in v or len(v.split())>=2) and re.search(r'[^\W\d_]',v,re.UNICODE) and not re.search(r'\d|^(?:LK|Rang|Position|Summe|Matchpunkte|Heim|Gast)\b',v,re.I):
            parts.append(v+(' (LK '+lk+')' if lk else ''))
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
                sets=[v for c in cs[-6:-3] if (v:=score_text(norm(c)))]
                if points not in ([1,0],[0,1],[0,0]) and not (points is None and sets):continue
                row_kind='Einzel' if len(raw)==10 else 'Doppel' if len(raw)==12 else kind
                if row_kind not in games:continue
                def side(cols):
                    names=[]
                    for c in cols:
                        v=players(c)
                        if v and v not in names:names.append(v)
                        elif not v and names:
                            lk=lk_value(norm(c))
                            if lk and ' / ' not in names[-1] and '(LK ' not in names[-1]:
                                names[-1]+=' (LK '+lk+')'
                    return ' / '.join(names)
                split=len(prefix)//2
                h=side(prefix[:split]);a=side(prefix[split:])
                # A confirmed sporting row can be awarded without public player
                # names or set scores. Retain the actual points, never guess names.
                if not h and not a:
                    if len(raw) not in (10,12) or points not in ([1,0],[0,1]):continue
                if points is None:points=[0,0]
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
            headings=' '.join(norm(h) for h in soup.select('h1,h2,h3'))
            status=schedule_status(headings,'')
            if not groups and not status:raise ValueError('no recognizable sporting rows; structure='+report_diagnostic(soup))
            return task,{'sections':groups,'version':REPORT_VERSION,'updated':datetime.now(ZONE).isoformat(timespec='seconds'),**status},None
        except Exception as exc:error=type(exc).__name__+': '+str(exc)[:650]
    return task,None,error
def expected_points(m,details=None):
    """Use explicit competition format first, then completed match report structure."""
    explicit=m.get('expected_points')
    if explicit in (3,6,9):return explicit
    championship=parse_qs(urlsplit(m.get('report') or '').query).get('championship',[''])[0]
    label=' '.join(str(m.get(k) or '') for k in ('league','team','championship'))+' '+championship
    if re.search(r'\b2\s*er\b',label,re.I):return 3
    if re.search(r'\b4\s*er\b|\bwinter\b',label,re.I):return 6
    if re.search(r'\b6\s*er\b',label,re.I):return 9
    sections=(details or m.get('details') or {}).get('sections',[])
    singles=sum(len(sec.get('games',[])) for sec in sections if sec.get('kind')=='Einzel')
    doubles=sum(len(sec.get('games',[])) for sec in sections if sec.get('kind')=='Doppel')
    if singles in (2,4,6) and doubles==singles//2:return singles+doubles
    # Totals 1, 2, 4, 5, 7, 8 cannot be complete in 3/6/9-point tennis formats.
    return None

def classify_score(m,details=None):
    score=m.get('score')
    if not isinstance(score,list) or len(score)!=2:return
    expected=expected_points(m,details)
    if expected:m['expected_points']=expected
    total=sum(score)
    # Do not infer completion from a nonzero score or merely matching report totals.
    if m.get('status') in ('interrupted','postponed','in_progress','partial') or (expected is not None and 0<total<expected) or total in (1,2,4,5,7,8):
        if m.get('status') not in ('interrupted','postponed'):m['status']='partial'
        m['interim_score']=score
        m['score']=None
        m.pop('result_first_seen',None)
    elif m.get('status')!='cancelled' and total in (3,6,9):
        m['status']='completed'

def report_log_context(m,context=None):
    """Public sporting metadata only; never log player or contact details."""
    result={k:m[k] for k in ('team','opponent','date','time','league','home','score') if k in m}
    result.update(context or {})
    result['report']=report_url(m.get('report','')) or None
    return json.dumps(result,ensure_ascii=False)

def enrich(rows,previous=None,contexts=None):
    contexts=contexts or {}
    if previous is None:
        try:previous=json.loads(Path('site/matches-previous.json').read_text(encoding='utf-8')).get('matches',[])
        except (OSError,ValueError,AttributeError):previous=[]
    old={(parse_qs(urlsplit(report_url(m.get('report',''))).query).get('meeting',[''])[0],m.get('home')):m for m in previous if isinstance(m,dict) and isinstance(m.get('details'),dict) and m['details'].get('sections')}
    tasks={}
    # Refresh legacy cached reports in bounded batches to recover published LK
    # without exceeding the recurring job's runtime or hammering nuLiga.
    legacy_refresh_budget=60
    today=datetime.now(ZONE).date()
    for m in rows:
        url=report_url(m.get('report',''))
        if not url:
            classify_score(m)
            continue
        try:day=datetime.fromisoformat(m['date']).date()
        except (ValueError,TypeError):day=None
        active=m.get('status') in ('interrupted','postponed') or bool(day and today-timedelta(days=2)<=day<=today)
        if not isinstance(m.get('score'),list) and not active:continue
        m['report']=url
        key=(url,m['home']);prev=old.get((parse_qs(urlsplit(url).query).get('meeting',[''])[0],m['home']))
        try:recent=datetime.fromisoformat(m['date']).date()>=today-timedelta(days=14)
        except (ValueError,TypeError):recent=True
        if prev and prev.get('score')==m.get('score') and not active:
            m['details']=prev['details']
            if not recent:
                if prev['details'].get('version',0)>=REPORT_VERSION or legacy_refresh_budget<=0:
                    classify_score(m,m['details'])
                    continue
                legacy_refresh_budget-=1
        tasks.setdefault(key,[]).append(m)
    with ThreadPoolExecutor(max_workers=2) as pool:
        for key,details,error in pool.map(fetch_one,tasks):
            for m in tasks[key]:
                if details:
                    totals=[sum(g['point'][i] for sec in details['sections'] for g in sec['games']) for i in (0,1)]
                    if details.get('status') in ('interrupted','postponed','cancelled'):
                        for k in ('status','original_date','original_time','rescheduled_date','rescheduled_time'):
                            if details.get(k):m[k]=details[k]
                    classify_score(m,details)
                    if m.get('status') in ('interrupted','postponed','in_progress','partial') or not isinstance(m.get('score'),list):
                        if details.get('sections'):
                            m['details']=details
                            if any(totals) or any(g.get('sets') for sec in details['sections'] for g in sec['games']):
                                if 'interim_score' not in m or sum(totals)>=sum(m['interim_score']):m['interim_score']=totals
                                if m.get('status') not in ('interrupted','postponed'):m['status']='partial'
                        if m.get('status')=='interrupted' and isinstance(m.get('score'),list):m['interim_score']=m['score']
                    elif totals==m['score']:
                        m['details']=details
                        m.pop('details_status',None)
                    else:
                        print('::warning::Meeting detail totals mismatch:',parse_qs(urlsplit(key[0]).query).get('meeting'),'imported',totals,'expected',m['score'],report_log_context(m,contexts.get(id(m))),flush=True)
                        if not m.get('details'):m['details_status']='unavailable'
                else:
                    classify_score(m,m.get('details'))
                    if not m.get('details'):m['details_status']='unavailable'
                if error:print('::warning::Meeting detail unavailable:',parse_qs(urlsplit(key[0]).query).get('meeting'),report_log_context(m,contexts.get(id(m))),error,flush=True)
    print('Public meeting details:',sum(bool(m.get('details',{}).get('sections')) for m in rows),'of',sum(isinstance(m.get('score'),list) for m in rows),'scored matches',flush=True)
