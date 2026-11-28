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
        if ',' in v and re.search(r'[^\W\d_]',v,re.UNICODE):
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
    sections=[]
    for table in soup.find_all('table'):
        trs=table_rows(table)
        # Determine the kind from the table's own summary, not from an
        # assumed heading tag or exact HTML layout.
        summary=[]
        for tr in trs:
            cs=row_cells(tr)
            if cs:
                first=canonical(norm(cs[0]))
                if first in ('einzel','einzelsumme','doppel','doppelsumme'):summary.append(first)
        if any(x.startswith('einzel') for x in summary) and not any(x.startswith('doppel') for x in summary):kind='Einzel'
        elif any(x.startswith('doppel') for x in summary) and not any(x.startswith('einzel') for x in summary):kind='Doppel'
        else:
            heading=table.find_previous(['h2','h3','h4','h5','caption'])
            title=norm(heading).casefold()
            kind='Einzel' if 'einzelspiele' in title else 'Doppel' if 'doppelspiele' in title else ''
        if not kind:continue
        # Both published nuLiga tables have six trailing result cells:
        # 1st/2nd/3rd set, match points, sets, games. Singles have four
        # leading cells (position/name per team), doubles six.
        has_header=False
        for tr in trs:
            labels=[canonical(norm(c)) for c in row_cells(tr)]
            if any('1satz' in v or v=='satz1' for v in labels) and any('matchpunkte' in v for v in labels):
                has_header=True;break
        if not has_header:continue
        games=[]
        for tr in trs:
            raw=row_cells(tr)
            if not raw:continue
            if canonical(norm(raw[0])) in ('einzel','einzelsumme','doppel','doppelsumme','gesamt','gesamtergebnis'):continue
            candidates=[raw,expanded(raw)]
            for cs in candidates:
                if len(cs)<8:continue
                prefix=cs[:-6]
                if len(prefix) not in (2,4,6,8):continue
                points=pair(norm(cs[-3]))
                if points not in ([1,0],[0,1],[0,0]):continue
                # Positional columns contain only numbers. Find actual name
                # cells on each side, preserving both players in doubles.
                def side(cols):
                    unique=[]
                    for c in cols:
                        v=players(c)
                        if v and v not in unique:unique.append(v)
                    return ' / '.join(unique)
                split=len(prefix)//2
                h=side(prefix[:split]);a=side(prefix[split:])
                if not h and not a:continue
                sets=[v for c in cs[-6:-3] if (v:=score_text(norm(c)))]
                if not home:
                    points=points[::-1];sets=[reverse_score(v) for v in sets]
                games.append({'ntc':(h if home else a) or '–','opponent':(a if home else h) or '–','sets':sets,'point':points})
                break
        if games:
            sections.append({'kind':kind,'games':games})
    return sections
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
def enrich(rows):
    try:previous=json.loads(Path('site/matches-previous.json').read_text(encoding='utf-8')).get('matches',[])
    except (OSError,ValueError,AttributeError):previous=[]
    old={(report_url(m.get('report','')),m.get('home')):m for m in previous if isinstance(m,dict) and isinstance(m.get('details'),dict) and m['details'].get('sections')}
    tasks={}
    today=datetime.now(ZONE).date()
    for m in rows:
        url=report_url(m.get('report',''))
        if not url or not isinstance(m.get('score'),list):continue
        m['report']=url
        key=(url,m['home']);prev=old.get(key)
        try:recent=datetime.fromisoformat(m['date']).date()>=today-timedelta(days=14)
        except ValueError:recent=True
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
