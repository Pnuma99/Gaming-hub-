/* Gaming Hub 0.2 — private collection dashboard and safe provider imports. */
(() => {
'use strict';
const platforms={steam:['PC / Steam'],psn:['PlayStation 5','PlayStation 4'],xbox:['Xbox Series X|S','Xbox One'],nintendo:['Nintendo Switch 2','Nintendo Switch','Nintendo 3DS','Wii U']};
const names={steam:'Steam',psn:'PlayStation',xbox:'Xbox',nintendo:'Nintendo'};
const norm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const number=(n,max=1000000)=>Number.isFinite(Number(n))?Math.max(0,Math.min(max,Number(n))):0;
const keyPlatform=s=>{const n=norm(s);return /^(pc|steam)\b/.test(n)?'pc':/^(ps5|playstation 5)$/.test(n)?'ps5':/^(ps4|playstation 4)$/.test(n)?'ps4':/switch 2/.test(n)?'switch2':/switch/.test(n)?'switch':/xbox series/.test(n)?'xboxseries':/xbox one/.test(n)?'xboxone':n;};
const str=(v,max=160)=>typeof v==='string'?v.trim().slice(0,max):'';
const dateString=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))?v:'';
function metadata(g){
 const total=Math.round(number(g.achievementTotal,100000)), unlocked=Math.min(total,Math.round(number(g.achievementUnlocked,100000)));
 return {hoursPrecision:['minimum','estimated','unknown'].includes(g.hoursPrecision)?g.hoursPrecision:'exact',favorite:g.favorite===true,achievementTotal:total,achievementUnlocked:unlocked,completedOn:dateString(g.completedOn),history:Array.isArray(g.history)?g.history.filter(x=>x&&dateString(x.date)&&Number(x.hours)>0&&Number.isFinite(Number(x.hours))).slice(-365).map(x=>({date:dateString(x.date),hours:number(x.hours)})):[]};
}
function parseCSV(input){
 const lines=[];let row=[],cell='',quoted=false;
 const first=input.split(/\r?\n/,1)[0];const sep=first.includes(';')?';':',';
 for(let i=0;i<input.length;i++){const c=input[i];if(c==='"'){if(quoted&&input[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(!quoted&&c===sep){row.push(cell);cell='';}else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&input[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))lines.push(row);row=[];cell='';}else cell+=c;}
 if(quoted)throw Error('CSV enthält nicht geschlossene Anführungszeichen.');row.push(cell);if(row.some(x=>x.trim()))lines.push(row);
 const headers=(lines.shift()||[]).map(h=>h.replace(/^\uFEFF/,'').trim().toLowerCase());if(!headers.some(h=>['title','titel','name'].includes(h)))throw Error('CSV benötigt die Spalte title (oder Titel).');
 return lines.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]||''])));
}
function parseImport(text,provider,platform){
 if(!Object.hasOwn(platforms,provider)||!platforms[provider].includes(platform))throw Error('Plattform fehlt.');
 if(text.length>5000000)throw Error('Datei ist zu groß (maximal 5 MB).');
 const clean=text.replace(/^\uFEFF/,'').trim();let rows;
 if(/^[\[{]/.test(clean)){const data=JSON.parse(clean);rows=Array.isArray(data)?data:data?.response?.games||data?.games;}else rows=parseCSV(clean);
 if(!Array.isArray(rows)||!rows.length)throw Error('Keine Spiele in der Datei gefunden.');
 if(rows.length>1500)throw Error('Bitte maximal 1.500 Spiele je Datei importieren.');
 const out=[],seen=new Set();let ignored=0;
 for(const r of rows){
   const title=str(r?.title||r?.titel||r?.name);if(!title){ignored++;continue;}
   const externalId=str(String(r.externalId||r.externalid||r.appid||r.id||''),120);
   const hoursInput=r.playtime_forever!=null?Number(r.playtime_forever)/60:r.hours??r.stunden??r.playtime_hours;
   const hours=hoursInput==null||hoursInput===''?null:Number(String(hoursInput).replace(',','.'));
   if(hours!==null&&(!Number.isFinite(hours)||hours<0||hours>1000000)){ignored++;continue;}
   const gamePlatform=platforms[provider].find(p=>keyPlatform(p)===keyPlatform(r.platform||r.plattform))||platform;
   const sid=provider==='steam'&&/^\d{1,12}$/.test(externalId)?externalId:'';
   const key=externalId?provider+':'+externalId+':'+keyPlatform(gamePlatform):norm(title)+':'+keyPlatform(gamePlatform);if(seen.has(key)){ignored++;continue;}seen.add(key);
   out.push({title,platform:gamePlatform,hours:hours===null?null:Math.round(hours*10)/10,source:provider,externalId,steamId:sid,cover:sid?'https://cdn.cloudflare.steamstatic.com/steam/apps/'+sid+'/library_600x900.jpg':'',favorite:false,hoursPrecision:hours===null?'unknown':(provider==='nintendo'&&['minimum','estimated'].includes(r.precision)?r.precision:'exact')});
 }
 if(!out.length)throw Error('Keine gültigen Spiele gefunden.');return {rows:out,ignored};
}
function compare(existing,incoming){
 const exact=existing.find(g=>g.source===incoming.source&&incoming.externalId&&g.externalId===incoming.externalId&&keyPlatform(g.platform)===keyPlatform(incoming.platform))
  ||existing.find(g=>incoming.steamId&&keyPlatform(g.platform)==='pc'&&g.steamId===incoming.steamId);
 if(exact)return exact;
 const candidates=existing.filter(g=>norm(g.title)===norm(incoming.title)&&keyPlatform(g.platform)===keyPlatform(incoming.platform));
 // Never silently merge distinct known provider IDs or ambiguous same-title copies.
 const eligible=candidates.filter(g=>!(g.source===incoming.source&&g.externalId&&incoming.externalId&&g.externalId!==incoming.externalId));
 return eligible.length===1?eligible[0]:null;
}
function merge(existing,incoming,{updateHours=false,makeId=()=>crypto.randomUUID(),now=Date.now()}={}){
 const result=existing.map(g=>({...g}));let added=0,updated=0;
 for(const r of incoming){
  const found=compare(result,r);
  if(found){const g=result.find(x=>x.id===found.id);const wanted=g.collection==='wishlist';const useHours=(updateHours||wanted)&&r.hours!==null&&!(r.hoursPrecision==='minimum'&&!wanted&&r.hours<=g.hours);Object.assign(g,{collection:'library',source:r.source,externalId:r.externalId||g.externalId,steamId:r.steamId||g.steamId,cover:g.cover||r.cover,status:wanted?(r.hours>0?'playing':'backlog'):g.status,hours:useHours?r.hours:g.hours,hoursPrecision:useHours?(r.hoursPrecision||'exact'):(g.hoursPrecision||'exact')});updated++;}
  else{result.push({...r,id:makeId(),hours:r.hours??0,collection:'library',status:r.hours>0?'playing':'backlog',format:r.source==='steam'?'digital':'unknown',created:now,genres:[],rating:0});added++;}
 }
 return {games:result,added,updated};
}
function summarize(rows,year){
 const owned=rows.filter(g=>g.collection!=='wishlist'),byStatus={},byPlatform={},byGenre={};
 for(const g of owned){byStatus[g.status]=(byStatus[g.status]||0)+1;const p=g.platform||'Unbekannt';byPlatform[p]=(byPlatform[p]||0)+1;for(const genre of g.genres||[])byGenre[genre]=(byGenre[genre]||0)+1;}
 return {imprecise:owned.some(g=>['minimum','estimated','unknown'].includes(g.hoursPrecision)),owned:owned.length,wanted:rows.length-owned.length,hours:owned.reduce((n,g)=>n+number(g.hours),0),finished:byStatus.completed||0,backlog:byStatus.backlog||0,playing:byStatus.playing||0,unlocked:owned.reduce((n,g)=>n+metadata(g).achievementUnlocked,0),achievements:owned.reduce((n,g)=>n+metadata(g).achievementTotal,0),byStatus,byPlatform,byGenre,yearAdded:owned.filter(g=>new Date(g.created).getFullYear()===year).length,yearCompleted:owned.filter(g=>g.completedOn?.startsWith(String(year)+'-')).length,yearHours:owned.reduce((sum,g)=>sum+metadata(g).history.filter(x=>x.date.startsWith(String(year)+'-')).reduce((n,x)=>n+x.hours,0),0)};
}
const e=(tag,cls,label)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(label!==undefined)a.textContent=label;return a;};
const b=(label,fn,cls='')=>{const a=e('button',cls,label);a.type='button';a.onclick=fn;return a;};
const section=(heading,...children)=>{const x=e('section','nx-panel');x.append(e('h2','',heading),...children);return x;};
const metric=(value,label)=>{const x=e('div','nx-metric');x.append(e('span','',label),e('strong','',value));return x;};
const format=n=>new Intl.NumberFormat('de-DE',{maximumFractionDigits:1}).format(n);
const empty=text=>e('div','plus-empty',text);
const row=(...children)=>{const x=e('div','nx-row');x.append(...children);return x;};
function cover(g,edit){const x=b('',()=>edit(g.id),'nx-cover');x.setAttribute('aria-label',g.title+' bearbeiten');const art=e('div','nx-art',g.title);if(g.cover){const img=e('img');img.alt='';img.loading='lazy';img.src=g.cover;img.onerror=()=>img.remove();art.append(img);}x.append(art,e('strong','',g.title),e('small','',g.platform||'Plattform offen'));if(g.favorite)x.append(e('span','nx-star','★'));return x;}
function cardStrip(title,items,edit,emptyText){const p=section(title);if(!items.length)p.append(empty(emptyText));else{const list=e('div','nx-shelf');items.slice(0,8).forEach(g=>list.append(cover(g,edit)));p.append(list);}return p;}
function bars(title,counts){const x=section(title),rank=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,10),max=Math.max(1,...rank.map(a=>a[1]));if(!rank.length)x.append(empty('Noch keine Daten.'));for(const [label,n] of rank){const line=e('div','nx-bar');line.append(row(e('span','',label),e('strong','',String(n))));const track=e('div','nx-track'),fill=e('div','nx-fill');fill.style.width=n/max*100+'%';track.append(fill);line.append(track);x.append(line);}return x;}
function create(ctx){
 const initialNintendo=new URLSearchParams(location.search).get('import')==='nintendo';let importState={provider:initialNintendo?'nintendo':'steam',platform:initialNintendo?'Nintendo Switch 2':'PC / Steam',rows:[],ignored:0,message:'',busy:false,replace:false,selected:new Set(),steamId:'',nintendoText:'',nintendoReview:false,reviewConfirmed:false,ocrStatus:''};
 let statYear=new Date().getFullYear();
 const owned=()=>ctx.games().filter(g=>g.collection==='library');
 function home(root){const rows=ctx.games(),stats=summarize(rows,statYear),inProgress=owned().filter(g=>g.status==='playing').sort((a,b)=>b.hours-a.hours);
 const hero=e('section','nx-hero');const copy=e('div','nx-hero-copy');copy.append(e('div','nx-kicker','DEIN GAMING HUB'),e('h2','','Alles, was du spielst.'),e('p','','Deine Sammlung, dein Fortschritt und deine Community.'),row(b('Spiel hinzufügen',()=>{ctx.to('library');ctx.edit();},'primary'),b('Spiele importieren',()=>ctx.to('import'),'ghost')));
 hero.append(copy);const featured=inProgress[0]||owned().sort((a,b)=>b.hours-a.hours)[0];if(featured?.cover){const img=e('img','nx-hero-img');img.src=featured.cover;img.alt='';img.onerror=()=>img.remove();hero.append(img);}
 const m=e('div','nx-metrics');m.append(metric(stats.owned,'Spiele'),metric((stats.imprecise?'≈ ':'')+format(stats.hours)+' h','Erfasste Spielzeit'),metric(stats.finished,'Abgeschlossen'),metric(stats.backlog,'Backlog'));root.append(hero,m);
 root.append(cardStrip('Weiterspielen',inProgress,ctx.edit,'Markiere ein Spiel als „Aktuell am Spielen“.'));
 root.append(cardStrip('Favoriten',owned().filter(g=>g.favorite).sort((a,b)=>b.rating-a.rating),ctx.edit,'Markiere deine Lieblingsspiele im Spiel-Editor.'));
 root.append(cardStrip('Zuletzt hinzugefügt',owned().sort((a,b)=>b.created-a.created),ctx.edit,'Importiere deine Sammlung oder füge ein Spiel hinzu.'));
 const actions=e('div','nx-shortcuts');for(const [label,desc,to] of [['Statistik','Spielzeiten und Jahresrückblick','stats'],['Community','Freunde und Gruppen','network'],['Entdecken','Neue Spiele für dich','discover'],['Galerien','Sammlungen vergleichen','gallery']]){const card=b('',()=>ctx.to(to),'nx-shortcut');card.append(e('strong','',label),e('small','',desc),e('span','nx-arrow','↗'));actions.append(card);}root.append(actions);
 }
 function statsView(root){
 const rows=ctx.games(),s=summarize(rows,statYear),m=e('div','nx-metrics');m.append(metric((s.imprecise?'≈ ':'')+format(s.hours)+' h','Erfasste Spielzeit'),metric(s.owned,'Spiele im Besitz'),metric(s.finished,'Durchgespielt'),metric(s.achievements?s.unlocked+' / '+s.achievements:'–','Erfolge (manuell)'));root.append(m);
 const grid=e('div','nx-split');grid.append(bars('Plattformen',s.byPlatform),bars('Spielstatus',Object.fromEntries(Object.entries(s.byStatus).map(([k,v])=>[ctx.labels[k]||k,v]))),bars('Genres',s.byGenre),bars('Persönliche Top-Spiele (Stunden)',Object.fromEntries(owned().sort((a,b)=>b.hours-a.hours).slice(0,8).map(x=>[x.title+' · '+x.platform,Math.round(x.hours*10)/10]))));root.append(grid);
 const year=e('select');year.setAttribute('aria-label','Jahr für Rückblick');for(let y=new Date().getFullYear();y>=new Date().getFullYear()-15;y--)year.append(new Option(y,y));year.value=String(statYear);year.onchange=()=>{statYear=Number(year.value);root.replaceChildren();statsView(root);};
 const yr=e('div','nx-metrics');yr.append(metric(s.yearAdded,'Hinzugefügt'),metric(s.yearCompleted,'Mit Abschlussdatum'),metric(format(s.yearHours)+' h','Manuell addierte Stunden'));root.append(section('Jahresrückblick',year,yr,e('p','plus-muted','Jahresstunden enthalten nur ausdrücklich addierte Spielzeit seit dem Update. Gesamtstunden aus Importen werden keinem Jahr zugerechnet.')));
 root.append(cardStrip('Bestbewertete Spiele',owned().filter(g=>g.rating>0).sort((a,b)=>b.rating-a.rating),ctx.edit,'Bewerte Spiele, um deine persönliche Rangliste aufzubauen.'));
 root.append(cardStrip('Backlog',owned().filter(g=>g.status==='backlog'),ctx.edit,'Derzeit keine ungespielten Spiele im Backlog.'));
 }
 function importView(root){
  const s=importState,rerender=()=>{if(ctx.active()==='import'){root.replaceChildren();importView(root);}};
  const selectors=e('div','nx-providers');for(const [id,name] of Object.entries(names)){const box=b('',()=>{s.provider=id;s.platform=platforms[id][0];s.rows=[];s.selected.clear();s.message='';s.nintendoReview=false;s.reviewConfirmed=false;rerender();},'nx-provider'+(s.provider===id?' is-selected':''));box.disabled=s.busy;box.append(e('span','nx-provider-icon',({steam:'ST',psn:'PS',xbox:'XB',nintendo:'N'})[id]),e('strong','',name),e('small','',id==='steam'?'API + Datei':id==='nintendo'?'Screenshot + Datei':'Datei / manuell'));selectors.append(box);}root.append(selectors);
  const p=e('select');p.setAttribute('aria-label','Import-Plattform');for(const pl of platforms[s.provider])p.append(new Option(pl,pl));p.value=s.platform;p.disabled=s.busy;p.onchange=()=>{s.platform=p.value;s.rows=[];s.selected.clear();s.nintendoReview=false;s.reviewConfirmed=false;rerender();};
  const upload=e('input');upload.type='file';upload.accept='.csv,.json,text/csv,application/json';upload.setAttribute('aria-label','Spieldatei auswählen');upload.disabled=s.busy;
  const preview=text=>{s.nintendoReview=false;s.reviewConfirmed=false;try{const parsed=parseImport(text,s.provider,s.platform);s.rows=parsed.rows;s.ignored=parsed.ignored;s.selected=new Set(s.rows.map((_,i)=>i));s.message='';}catch(err){s.rows=[];s.selected.clear();s.message=err.message;}rerender();};
  upload.onchange=async()=>{const f=upload.files[0];if(!f)return;s.busy=true;rerender();const provider=s.provider,platform=s.platform;try{if(f.size>5000000)throw Error('Datei ist zu groß (maximal 5 MB).');const text=await f.text();s.busy=false;if(provider===s.provider&&platform===s.platform)preview(text);}catch(err){s.busy=false;s.message=err.message;rerender();}};
  const bulk=e('textarea');bulk.rows=5;bulk.placeholder='title;hours\nSpieltitel;12,5';bulk.setAttribute('aria-label','CSV oder JSON einfügen');
  const template=b('CSV-Vorlage herunterladen',()=>{const url=URL.createObjectURL(new Blob(['title;hours;externalId\n'],{type:'text/csv'}));const a=e('a');a.href=url;a.download='gaming-hub-import.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);},'ghost');
  if(s.provider==='nintendo'){
   const ntext=e('textarea');ntext.rows=7;ntext.placeholder='Spieltitel\nGesamtspielzeit: 42 Stunden 30 Minuten\nNächstes Spiel\n10 Stunden oder länger';ntext.value=s.nintendoText;ntext.setAttribute('aria-label','Nintendo-Spielaktivität als Text');ntext.disabled=s.busy;ntext.oninput=()=>{s.nintendoText=ntext.value;};
   const makePreview=texts=>{try{const rows=HubNintendo.dedupe(texts.flatMap(text=>HubNintendo.parse(text,s.platform)));if(!rows.length)throw Error('Keine eindeutigen Spieltitel mit Spielzeit gefunden. Kopiere Titel und Gesamtspielzeit zusammen oder verwende die CSV-Vorlage.');const parsed=parseImport(JSON.stringify(rows), 'nintendo', s.platform);s.rows=parsed.rows;s.ignored=parsed.ignored;s.selected=new Set(s.rows.map((_,i)=>i));s.nintendoReview=true;s.reviewConfirmed=false;s.replace=false;s.message='';}catch(err){s.rows=[];s.selected.clear();s.message=err.message;s.nintendoReview=false;}rerender();};
   const pics=e('input');pics.type='file';pics.accept='image/png,image/jpeg,image/webp';pics.multiple=true;pics.disabled=s.busy;pics.setAttribute('aria-label','Nintendo-Screenshots auswählen');
   pics.onchange=async()=>{const files=Array.from(pics.files||[]);if(!files.length)return;s.busy=true;s.ocrStatus='Screenshots werden vorbereitet …';s.message='';rerender();try{const texts=await HubNintendo.recognize(files,text=>{s.ocrStatus=text;const el=document.querySelector('[data-ocr-progress]');if(el)el.textContent=text;});s.busy=false;s.ocrStatus='';s.nintendoText=texts.join('\n\n');makePreview(texts);}catch(err){s.busy=false;s.ocrStatus='';s.message=err.message;rerender();}};
   const guide=e('a','btn ghost','Nintendo Store-App öffnen');guide.href='https://www.nintendo.com/de-de/Spiele/Spiele-fur-Smart-Geraete/Nintendo-Store-2952966.html';guide.target='_blank';guide.rel='noopener noreferrer';
   const steps=e('ol','nx-nintendo-steps');for(const t of ['Öffne die Nintendo Store-App und melde dich dort mit deinem Nintendo-Account an.','Gehe auf deine Nutzerseite → Spielaktivitäten → Alle Aktivitäten. Wähle möglichst eine Konsole und die Gesamtspielzeit, nicht Tageszeiten.','Fotografiere oder kopiere die Liste; importiere hier die Titel und Gesamtstunden.'])steps.append(e('li','',t));
   const progress=e('p','plus-muted',s.ocrStatus);progress.dataset.ocrProgress='';progress.setAttribute('role','status');
   const controls=row(b('Text erkennen / Vorschau',()=>makePreview([ntext.value]),'primary'),guide);controls.firstChild.disabled=s.busy;
   const panel=section('Nintendo-Spielaktivität importieren',e('p','plus-muted','Keine direkte Kontoverknüpfung verfügbar. Nintendo-Zugangsdaten werden hier nicht benötigt.'),steps,p,e('strong','','Screenshots auswählen'),e('p','plus-muted','Die Texterkennung lädt Sprachmodelle aus dem Internet. Die ausgewählten Bilder werden nur im Browser verarbeitet, nicht an den Gaming-Hub-Server gesendet.'),pics,progress,ntext,controls);
   if(s.busy)panel.append(b('Texterkennung abbrechen',()=>HubNintendo.cancel(),'ghost'));
   root.append(panel);
  }
  root.append(section(names[s.provider]+' · Dateiimport',...(s.provider==='nintendo'?[]:[p]),e('p','plus-muted','CSV mit title, hours und optional externalId oder JSON-Spieleliste. Bei Konsolen kannst du deine selbst erfassten Spielzeiten einfügen; es besteht keine direkte Kontoverbindung.'),upload,bulk,row(b('Vorschau erstellen',()=>preview(bulk.value),'primary'),template)));
  if(s.provider==='steam'){
   const id=e('input');id.placeholder='SteamID64 (17 Ziffern)';id.value=s.steamId;id.inputMode='numeric';id.setAttribute('aria-label','SteamID64');id.oninput=()=>s.steamId=id.value;id.disabled=s.busy;
   const fetchButton=b(s.busy?'Wird geladen …':'Steam-Bibliothek abrufen',async()=>{if(s.busy)return;const value=id.value.trim();if(!/^\d{17}$/.test(value)){s.message='Bitte eine gültige SteamID64 mit 17 Ziffern eingeben.';rerender();return;}s.busy=true;s.message='';rerender();try{const c=await ctx.client();const auth=await c.auth.getUser();if(!auth.data?.user)throw Error('Bitte melde dich zuerst im Community-Bereich an.');const response=await c.functions.invoke('steam-library',{body:{steamId:value}});if(response.error){let detail='Steam-Abruf fehlgeschlagen.';try{detail=(await response.error.context.json()).error||detail;}catch{}throw Error(detail);}s.busy=false;preview(JSON.stringify(response.data.games));}catch(err){s.message=err.message;s.busy=false;rerender();}},'primary');
   fetchButton.disabled=s.busy;root.append(section('Steam · Bibliotheksabruf',e('p','plus-muted','Erfordert Anmeldung im Hub, öffentlich sichtbare Steam-Spieldetails und einen serverseitig eingerichteten Steam-Web-API-Schlüssel. Kein Steam-Passwort, keine automatische Kontoverknüpfung.'),row(id,fetchButton)));
  }
  if(s.message){const msg=e('p','nx-message',s.message);msg.setAttribute('role','status');root.append(msg);}
  if(s.rows.length){
   const selected=s.rows.filter((_,i)=>s.selected.has(i)),existing=ctx.games(),updates=selected.filter(g=>compare(existing,g)).length;
   const list=e('div','nx-import-list'),head=row(e('strong','',s.selected.size+' von '+s.rows.length+' ausgewählt'),b('Alle',()=>{s.selected=new Set(s.rows.map((_,i)=>i));s.reviewConfirmed=false;rerender();},'ghost'),b('Keine',()=>{s.selected.clear();s.reviewConfirmed=false;rerender();},'ghost'));
   for(let i=0;i<s.rows.length;i++){const g=s.rows[i],line=e(s.nintendoReview?'div':'label','nx-import-item'+(s.nintendoReview?' nx-edit-import':'')),check=e('input');check.type='checkbox';check.checked=s.selected.has(i);check.setAttribute('aria-label',g.title+' importieren');check.onchange=()=>{check.checked?s.selected.add(i):s.selected.delete(i);s.reviewConfirmed=false;rerender();};const copy=e('span');
    if(s.nintendoReview){
     const title=e('input');title.value=g.title;title.maxLength=160;title.setAttribute('aria-label','Spieltitel '+(i+1));const pl=e('select');pl.setAttribute('aria-label','Konsole '+(i+1));for(const option of platforms.nintendo)pl.append(new Option(option,option));pl.value=g.platform;
     const hrs=e('input');hrs.type='number';hrs.min=0;hrs.max=1000000;hrs.step='0.1';hrs.placeholder='Unbekannt';hrs.value=g.hours??'';hrs.setAttribute('aria-label','Spielzeit '+(i+1)+' in Stunden');
     const precision=e('select');precision.setAttribute('aria-label','Genauigkeit '+(i+1));for(const [v,label] of [['exact','Genau / gerundet'],['minimum','Mindestens'],['estimated','Geschätzt'],['unknown','Unbekannt']])precision.append(new Option(label,v));precision.value=g.hoursPrecision||'exact';
     const edit=()=>{g.title=title.value.trim();g.platform=pl.value;const value=hrs.value===''?null:Number(hrs.value);g.hours=value!==null&&Number.isFinite(value)&&value>=0&&value<=1000000?Math.round(value*10)/10:null;g.hoursPrecision=g.hours===null?'unknown':precision.value==='unknown'?'exact':precision.value;precision.value=g.hoursPrecision;const tag=line.querySelector('.nx-tag');if(tag)tag.textContent=compare(ctx.games(),g)?'Vorhanden':'Neu';s.reviewConfirmed=false;const consent=root.querySelector('[data-nintendo-confirm]');if(consent)consent.checked=false;const apply=root.querySelector('[data-import-commit]');if(apply)apply.disabled=true;};
     [title,pl,hrs].forEach(field=>field.addEventListener('change',edit));precision.addEventListener('change',()=>{if(precision.value==='unknown')hrs.value='';edit();});copy.append(title,row(pl,hrs,precision));
    }else copy.append(e('strong','',g.title),e('small','',g.platform+' · '+(g.hours===null?'Keine Spielzeit':format(g.hours)+' h')));
    line.append(check,copy,e('span','nx-tag',compare(existing,g)?'Vorhanden':'Neu'));list.append(line);
   }
   const label=e('label','nx-check'),chk=e('input');chk.type='checkbox';chk.checked=s.replace;chk.onchange=()=>s.replace=chk.checked;label.append(chk,document.createTextNode('Spielzeiten vorhandener Spiele mit Importwerten aktualisieren'));
   const commit=b('Auswahl importieren',()=>{if(s.nintendoReview&&!s.reviewConfirmed)return;const chosen=s.rows.filter((_,i)=>s.selected.has(i));if(chosen.some(x=>!x.title.trim())){s.message='Bitte für alle ausgewählten Spiele einen Titel angeben.';rerender();return;}const result=merge(ctx.games(),chosen,{updateHours:s.replace,makeId:ctx.makeId});if(ctx.replace(result.games)){s.message=result.added+' neue Spiele, '+result.updated+' zusammengeführt. Deine vorhandenen Notizen und Bewertungen wurden beibehalten.';s.rows=[];s.selected.clear();s.nintendoReview=false;s.reviewConfirmed=false;s.nintendoText='';ctx.flash('Import gespeichert.');}else s.message='Import konnte nicht gespeichert werden. Sammlung bleibt unverändert (maximal 1.500 Spiele).';rerender();},'primary');commit.dataset.importCommit='';commit.disabled=!selected.length||s.busy||(s.nintendoReview&&!s.reviewConfirmed);
   const confirmLabel=e('label','nx-check'),confirmBox=e('input');if(s.nintendoReview){confirmBox.type='checkbox';confirmBox.checked=s.reviewConfirmed;confirmBox.dataset.nintendoConfirm='';confirmBox.onchange=()=>{s.reviewConfirmed=confirmBox.checked;commit.disabled=!s.selected.size||s.busy||!s.reviewConfirmed;};confirmLabel.append(confirmBox,document.createTextNode('Ich habe Titel, Konsole, Gesamtstunden, Genauigkeit und Besitz geprüft.'));}
   root.append(section('Importvorschau',head,e('p','plus-muted',s.nintendoReview?'Erkannte Werte sind Vorschläge. Bitte korrigiere sie bei Bedarf. Unbekannte Zeiten werden nicht erfunden; Mindestwerte senken keine vorhandene höhere Spielzeit.':' '+updates+' vorhanden, '+(selected.length-updates)+' neu · '+s.ignored+' ungültige/doppelte Zeilen ignoriert.'),list,label,...(s.nintendoReview?[confirmLabel]:[]),commit));
  }
 }
 return {home,stats:statsView,import:importView};
}
window.HubNext={create,metadata,parseImport,parseCSV,compare,merge,summarize,keyPlatform};
})();
