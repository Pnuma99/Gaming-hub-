/* Nintendo activity import: user-provided text/images only; no account credentials. */
(() => {
'use strict';
const normalize=s=>String(s||'').replace(/\u00a0/g,' ').trim();
const number=(s,english=false)=>{const v=String(s);return Number(english?v.replace(/,(?=\d{3}(?:\D|$))/g,''):v.replace(/[.](?=\d{3}(?:\D|$))/g,'').replace(',','.'));};
const hoursUnit='(?:stunden?|std\\.?|hours?|hrs?\\.?|h)';
const minuteUnit='(?:minuten?|min\\.?|minutes?|mins?\\.?|m)';
const timeRx=new RegExp('(?:[0-9][0-9.,]*\\s*'+hoursUnit+'(?=\\s|$|[.,;:)])+|[0-9][0-9.,]*\\s*'+minuteUnit+'(?=\\s|$|[.,;:)])+)','i');
const hoursRx=new RegExp('([0-9][0-9.,]*)\\s*'+hoursUnit+'(?=\\s|$|[.,;:)])','i');
const minsRx=new RegExp('([0-9][0-9.,]*)\\s*'+minuteUnit+'(?=\\s|$|[.,;:)])','i');
const lower=/\b(?:mindestens|oder länger|oder mehr|mehr als|at least|or more|or longer|more than|über)\b|\d\s*\+/i;
const upper=/\b(?:weniger als|unter|less than|under|höchstens|bis zu|up to)\b/i;
const durationStart=/^(?:[\s:–—-]*(?:insgesamt|gesamtspielzeit|gesamte? spielzeit|spieldauer|spielzeit|gespielt(?: für| seit)?|total time played|total play time|total playtime|play time|playtime|played(?: for)?|mindestens|mehr als|at least|more than|unter|weniger als|less than|under|ungefähr|etwa|ca\.|about|approximately)[\s:–—-]*)*/i;
function duration(text){
 const t=normalize(text).replace(/(\d)\s*\+\s*(?=stunden|std\b|hours|hrs\b|h\b)/gi,'$1 + ');
 if(/\b(?:first played|zuerst gespielt|erstmals gespielt|zum ersten mal gespielt|zuletzt gespielt|last played)\b/i.test(t)&&!/(?:gesamtspielzeit|total time played|total playtime)/i.test(t))return null;
 if(/\b(?:weniger als eine stunde|unter einer stunde|less than an hour|under an hour|ein wenig gespielt|kurz gespielt|played for a little while)\b/i.test(t))return {hours:null,precision:'unknown'};
 const cleaned=t.replace(/(\d)\s*\+\s*(?=stunden|std\b|hours|hrs\b|h\b)/gi,'$1 ');const h=cleaned.match(hoursRx),m=cleaned.match(minsRx);
 if(!h&&!m)return null;// never infer from dates or clock timestamps alone
 if(upper.test(t))return {hours:null,precision:'unknown'};
 const english=/\b(?:hours?|hrs?|minutes?|mins)\b/i.test(t);const n=(h?number(h[1],english):0)+(m?number(m[1],english)/60:0);
 if(!Number.isFinite(n)||n<0||n>1000000)return null;
 return {hours:Math.round(n*10)/10,precision:lower.test(t)?'minimum':/(?:\b(?:ungefähr|etwa|about|approximately)\b|\bca\.)/i.test(t)?'estimated':'exact'};
}
function platformOf(line){
 const t=normalize(line).toLowerCase();
 if(/^(?:nintendo\s*)?switch\s*2(?:\s*edition)?$/.test(t))return 'Nintendo Switch 2';
 if(/^(?:nintendo\s*)?switch$/.test(t))return 'Nintendo Switch';
 if(/^(?:new\s*)?(?:nintendo\s*)?(?:2ds|3ds)(?:\s*xl)?$/.test(t))return 'Nintendo 3DS';
 if(/^(?:nintendo\s*)?wii\s*u$/.test(t))return 'Wii U';
 return '';
}
function ignored(line){
 const t=normalize(line);
 return !t||/^(?:[\d:.,\s]+|[\-—–]+)$/.test(t)||/^(?:\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/.test(t)
 ||/^(?:spielaktivitäten?|spielaktivität|play activity|all activity|alle aktivitäten|gesamt(?:e)? spielzeit|gesamte? spieldauer|total time played|total playtime|total play time|spieldauer|spielzeit|play time|playtime|zuletzt gespielt|zuletzt gespielte spiele|last played|recently played|erste spielaktivität|erstmals gespielt|zuerst gespielt|zum ersten mal gespielt|first played|sortieren|filter|view more|mehr anzeigen|alle spiele|all games|nutzerseite|user page|home|spiele|nintendo store|nintendo switch-app|today|yesterday|heute|gestern)(?:\s*[:–—-].*|\s*\d.*)?$/i.test(t)
 ||/^\s*(?:vor|ago)\s+\d+\s+(?:tag|tagen|days?|wochen?|weeks?|monate?|months?)/i.test(t)
 ||/^\s*\d{1,2}\.\s*(?:jan|feb|mär|apr|mai|jun|jul|aug|sep|okt|nov|dez|january|february|march|april|may|june|july|august|september|october|november|december)/i.test(t);
}
function parse(text,defaultPlatform='Nintendo Switch 2'){
 const output=[],lines=String(text||'').slice(0,100000).split(/\r?\n/).map(normalize).filter(Boolean);
 let pending=[],system='',explicitSystem=false;
 for(let i=0;i<lines.length;i++){
  const line=lines[i],plat=platformOf(line);if(plat){system=plat;explicitSystem=true;continue;}
  const value=duration(line);
  if(value){
   const match=line.match(timeRx);let prefix=match?line.slice(0,match.index).trim().replace(/[\s:;|–—-]+$/,''):'';
   // If the duration follows the title on the same line, remove trailing duration descriptors.
   prefix=prefix.replace(/(?:\s*[;|–—-]\s*)?(?:gesamtspielzeit|gesamte? spielzeit|spieldauer|spielzeit|gespielt(?: für)?|total time played|total playtime|total play time|played(?: for)?|mindestens|mehr als|at least|more than|unter|weniger als|less than|under|ungefähr|etwa|ca\.|about|approximately)\s*[:–—-]?\s*$/i,'').trim();
   if(prefix&&durationStart.test(prefix)&&prefix.replace(durationStart,'').trim()==='')prefix='';
   const title=(prefix&&!ignored(prefix)?[...pending.slice(-2),prefix].join(' '):pending.slice(-3).join(' ')).trim().slice(0,160);
   if(title&&!ignored(title)){
    const row={title,platform:system||defaultPlatform,hours:value.hours,precision:value.precision,platformConfirmed:explicitSystem};
    // A platform badge immediately after the duration belongs to this title.
    const next=platformOf(lines[i+1]);if(next){row.platform=next;row.platformConfirmed=true;i++;}
    output.push(row);
   }
   pending=[];system='';explicitSystem=false;continue;
  }
  if(ignored(line)){if(/^(?:spielaktiv|play activity|all activity|alle aktivitäten)/i.test(line))pending=[];continue;}
  // Relative first-play statements and full date rows are not titles.
  if(/(?:vor \d+ tag|\d+ days? ago|first played|zuerst gespielt|erstmals gespielt)/i.test(line))continue;
  pending.push(line);if(pending.length>3)pending.shift();
 }
 return output.slice(0,300);
}
function dedupe(rows){
 const map=new Map();
 for(const r of rows){const key=String(r.title).normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()+'|'+r.platform;
  if(!map.has(key)){map.set(key,{...r});continue;}
  const prev=map.get(key);
  // Overlapping screenshots: retain the larger observed total; never add totals.
  if(r.hours!==null&&(prev.hours===null||r.hours>prev.hours||(r.hours===prev.hours&&r.precision==='exact'&&prev.precision!=='exact')))map.set(key,{...r});
 }
 return [...map.values()];
}
let frame=null,active=null;
function recognize(files,onProgress){
 if(active)return Promise.reject(Error('Eine Texterkennung läuft bereits.'));
 if(!Array.isArray(files)||!files.length||files.length>5||files.some(f=>!/^image\/(?:png|jpeg|webp|bmp)$/i.test(f.type)||f.size>12*1024*1024))return Promise.reject(Error('Wähle bis zu fünf PNG-, JPG- oder WebP-Bilder (max. 12 MB pro Bild).'));
 return new Promise((resolve,reject)=>{
  const channel=crypto.randomUUID(),origin=location.origin;
  const iframe=document.createElement('iframe');iframe.hidden=true;iframe.title='Lokale Texterkennung';iframe.setAttribute('sandbox','allow-scripts');iframe.referrerPolicy='no-referrer';iframe.src='nintendo-ocr.html?v=0.2.1';frame=iframe;
  let timer;
  const finish=(error,data)=>{clearTimeout(timer);window.removeEventListener('message',listen);iframe.remove();frame=null;active=null;error?reject(Error(error)):resolve(data);};
  const listen=event=>{if(event.source!==iframe.contentWindow||event.origin!=='null'||event.data?.channel!==channel)return;
   if(event.data.type==='progress')onProgress(event.data.text);
   if(event.data.type==='result')finish(null,event.data.texts);
   if(event.data.type==='error')finish(event.data.message||'Texterkennung konnte nicht abgeschlossen werden.');
  };
  window.addEventListener('message',listen);timer=setTimeout(()=>finish('Texterkennung hat zu lange gedauert. Versuche ein kleineres Bild oder nutze Live Text.'),180000);
  iframe.onload=()=>iframe.contentWindow.postMessage({type:'recognize',channel,origin,files},'*');
  iframe.onerror=()=>finish('Texterkennung konnte nicht geladen werden.');
  active=()=>finish('Texterkennung abgebrochen.');document.body.append(iframe);
 });
}
function cancel(){if(active)active();}
window.HubNintendo={parse,dedupe,duration,platformOf,recognize,cancel};
})();
