"""Versioned migration inputs: public HTML and archive index, never CMS data."""
import os, json, hashlib, time
from pathlib import Path
from urllib.parse import urlsplit
import requests

MODE=os.environ.get('NTC_LEGACY_MODE','offline')
ROOT=Path(os.environ.get('NTC_LEGACY_DIR','.legacy-snapshot'))
HOSTS={'ntc93.com','www.ntc93.com'}
def _key(url):return hashlib.sha256(url.encode()).hexdigest()
def get_page(url,headers,timeout):
    key=_key(url); meta=ROOT/'pages'/f'{key}.json'; body=ROOT/'pages'/f'{key}.html'
    if meta.is_file() and body.is_file():
        record=json.loads(meta.read_text(encoding='utf-8'))
        if record['requested']!=url or hashlib.sha256(body.read_bytes()).hexdigest()!=record['sha256']:
            raise RuntimeError('Corrupt migration source: '+url)
        return body.read_bytes(),record['url']
    if MODE!='record':raise RuntimeError('Public migration source absent from offline snapshot: '+url)
    if urlsplit(url).hostname not in HOSTS:raise ValueError('Not a legacy source')
    error=None
    for attempt in range(3):
        try:
            r=requests.get(url,headers=headers,timeout=timeout)
            r.raise_for_status()
            if urlsplit(r.url).hostname not in HOSTS:raise ValueError('External redirect')
            payload=r.content
            body.parent.mkdir(parents=True,exist_ok=True)
            body.write_bytes(payload)
            meta.write_text(json.dumps({'requested':url,'url':r.url,'sha256':hashlib.sha256(payload).hexdigest()},ensure_ascii=False),encoding='utf-8')
            return payload,r.url
        except requests.RequestException as exc:
            error=exc
            if attempt<2:time.sleep(2**attempt)
    raise error
def get_archive(home,route,existing,discover):
    p=ROOT/'archive.json'
    if p.is_file():
        d=json.loads(p.read_text(encoding='utf-8'))
        return d['posts'],d['report']
    if MODE!='record':raise RuntimeError('Missing offline archive index')
    posts,report=discover(home,route,existing)
    if not posts or (report.get('expected') and len(posts)<report['expected']):
        raise RuntimeError('Archive source incomplete; refusing to freeze')
    ROOT.mkdir(parents=True,exist_ok=True)
    p.write_text(json.dumps({'posts':posts,'report':report},ensure_ascii=False),encoding='utf-8')
    return posts,report
def block_legacy_network():
    """Offline runs must never silently consult the legacy WordPress host."""
    if MODE=='record':return
    send=requests.sessions.Session.send
    def guarded(self,request,**kwargs):
        if urlsplit(request.url).hostname in HOSTS:
            raise RuntimeError('Legacy network access forbidden during offline build: '+request.url)
        return send(self,request,**kwargs)
    requests.sessions.Session.send=guarded
