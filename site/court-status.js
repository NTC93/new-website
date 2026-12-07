(()=>{
 const root=document.querySelector('#platzstatus');if(!root)return;
 const groups=root.querySelector('[data-court-groups]'),notice=root.querySelector('[data-court-notice]'),updated=root.querySelector('[data-court-updated]');
 const labels={open:'Bespielbar',limited:'Eingeschränkt',closed:'Gesperrt',unknown:'Nicht gemeldet'};
 const fmt=new Intl.DateTimeFormat('de-DE',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Berlin'});
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n};
 function date(v){const d=new Date(v);return Number.isFinite(d.getTime())?fmt.format(d):''}
 function render(data){
  if(data.version!==1||!Array.isArray(data.courts)||data.courts.length!==9)throw Error('invalid court data');
  const rendered=[];
  const hour=Number(new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Europe/Berlin'}).format(new Date()));
  const hallClosed=hour<6||hour>=22;
  for(const [group,title] of [['outdoor','Außenplätze'],['indoor','Tennishalle']]){
   const courts=data.courts.filter(c=>c.group===group);
   if(courts.length!==(group==='outdoor'?7:2))throw Error('incomplete court data');
   const section=groups.querySelector('[data-court-group="'+group+'"] [data-court-content]'),head=el('div','court-group-head');if(!section)throw Error('missing court group');
   head.append(el('h3','',title),el('span','court-count',courts.filter(c=>c.status==='open'&&!(group==='indoor'&&hallClosed)).length+' / '+courts.length+(group==='indoor'&&hallClosed?' buchbar (06–22 Uhr)':' ohne Sperrmeldung')));
   const list=el('div','court-list');
   for(const c of courts){
    const outsideHours=group==='indoor'&&hallClosed;
    const status=outsideHours?'closed':Object.hasOwn(labels,c.status)?c.status:'unknown';
    const item=el('div','court-tile court-'+status),line=el('div','court-tile-line');
    const mark=el('span','court-dot');mark.setAttribute('aria-hidden','true');
    line.append(mark,el('strong','',c.label));item.append(line,el('span','court-state',outsideHours?'Geschlossen (06–22 Uhr)':c.source==='ebusy'&&status==='open'?'Keine eBuSy-Sperre':labels[status]));
    if(c.source==='ebusy'||c.source==='both')item.append(el('small','court-until',c.source==='both'?'eBuSy + manuell':'eBuSy'));if(c.note)item.append(el('small','court-reason',c.note));
    if(c.valid_until)item.append(el('small','court-until','Bis '+date(c.valid_until)+' Uhr'));
    list.append(item);
   }
   rendered.push([section,head,list]);
  }
  for(const [section,head,list] of rendered)section.replaceChildren(head,list);
  notice.hidden=!data.notice?.text;notice.replaceChildren();
  if(!notice.hidden){notice.append(el('strong','','Anlagenhinweis'),el('span','',data.notice.text));if(data.notice.valid_until)notice.append(el('small','','Gültig bis '+date(data.notice.valid_until)+' Uhr'))}
  updated.textContent=(data.updated_at?'Stand: '+date(data.updated_at)+' Uhr. ':'Noch keine Statusmeldung. ')+(data.ebusy?.status==='ok'?'eBuSy: '+date(data.ebusy.fetched_at)+' Uhr. ':'eBuSy derzeit nicht verfügbar. ')+'Keine Buchungsübersicht oder automatische Platzfreigabe.';
 }
 let running=false;
 async function refresh(){
  if(running)return;running=true;
  try{const r=await fetch('/admin/?public=court-status',{cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('unavailable');render(await r.json())}
  catch{notice.hidden=true;notice.replaceChildren();for(const [group,title] of [['outdoor','Außenplätze'],['indoor','Tennishalle']]){const section=groups.querySelector('[data-court-group="'+group+'"] [data-court-content]');if(section)section.replaceChildren(el('h3','',title),el('p','court-unavailable','Platzstatus derzeit nicht abrufbar.'));}updated.textContent='Keine aktuelle Statusauskunft.'}
  finally{running=false}
 }
 refresh();setInterval(()=>{if(!document.hidden)refresh()},60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
})();
