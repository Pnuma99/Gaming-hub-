/* Gaming Hub V0.1 – cloud backup and intentionally published gallery. */
(() => {
  'use strict';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const P = ['manual','steam','xbox','psn','nintendo'];
  const statusLabels = {backlog:'Noch nicht gespielt',playing:'Wird gespielt',completed:'Durchgespielt',paused:'Pausiert',dropped:'Abgebrochen'};
  const fmt = new Intl.NumberFormat('de-DE',{maximumFractionDigits:1});
  const txt = (v,max=160) => typeof v==='string' ? v.trim().slice(0,max) : '';
  const count = v=>Number.isFinite(Number(v)) ? Math.max(0, Math.min(1e6, Number(v))) : 0;
  const progress = v=>v==null||v===''||!Number.isFinite(Number(v))?null:Math.round(Math.max(0,Math.min(100,Number(v))));
  const stamp = d=>d && !isNaN(Date.parse(d))?new Date(d).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'}):'–';
  const norm = s=>txt(s,200).normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const platformKey = v=>{const p=norm(v);if(/steam|^pc\b|windows/.test(p))return 'pc';if(/switch 2/.test(p))return 'switch 2';if(/switch/.test(p))return 'switch';if(/ps5|playstation 5/.test(p))return 'ps5';if(/ps4|playstation 4/.test(p))return 'ps4';if(/xbox series/.test(p))return 'xbox series';if(/xbox one/.test(p))return 'xbox one';return p;};
  const steam = v=>/^\d{1,12}$/.test(String(v||''))?String(v):'';
  const steamCover = id=>'https://cdn.cloudflare.steamstatic.com/steam/apps/'+id+'/library_600x900.jpg';
  function publicGames(rows,includeStats,includeWishlist,catalog=[]){
    return (Array.isArray(rows)?rows:[]).filter(g=>g&&typeof g==='object'&&(includeWishlist||g.collection!=='wishlist')).map(g=>{
      const wanted=g.collection==='wishlist',title=txt(g.title);
      const sid=steam(g.steamId)||steam(String(g.cover||'').match(/\/steam\/apps\/(\d+)\//)?.[1])||steam(catalog.find(c=>norm(c.title)===norm(title))?.steam);
      // Public data is deliberately allow-listed. Never copy notes, purchase date, local covers, credentials or arbitrary external URLs.
      return {
        title,platform:txt(g.platform,60),collection:wanted?'wishlist':'library',
        status:wanted?'':Object.hasOwn(statusLabels,g.status)?g.status:'backlog',
        hours:!wanted&&includeStats&&g.hours!=null&&g.hoursPrecision!=='unknown'?count(g.hours):null,hoursPrecision:!wanted&&includeStats&&['minimum','estimated','unknown'].includes(g.hoursPrecision)?g.hoursPrecision:'exact',progress:!wanted&&includeStats?progress(g.progress):null,
        priority:wanted&&['high','normal','low'].includes(g.priority)?g.priority:'normal',steamId:sid,
      };
    }).filter(g=>g.title);
  }
  function commonTitles(ours,theirs){
    const oursSet=new Set(ours.filter(g=>g.collection!=='wishlist').map(g=>norm(g.title)).filter(Boolean));
    return new Set(theirs.filter(g=>g.collection!=='wishlist'&&oursSet.has(norm(g.title))).map(g=>norm(g.title))).size;
  }
  function shareUrl(id,href=location.href){
    const u=new URL(href);
    u.search='';u.hash='';
    u.searchParams.set('gallery',id);
    return u.href;
  }
  function create(ctx){
    const {client,loginBox,localGames,replaceLocal,notify,flash,catalog}=ctx;
    const el=(tag,cls,label)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(label!==undefined)a.textContent=label;return a;};
    const b=(label,fn,cls='')=>{const a=el('button',cls,label);a.type='button';a.onclick=fn;return a;};
    const aLink=(label,url)=>{const a=el('a','btn ghost',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;};
    const group=(...children)=>{const x=el('div','gh-buttons');x.append(...children);return x;};
    const box=(heading,desc)=>{const x=el('section','gh-box');x.append(el('h3','',heading),el('p','',desc));return x;};
    const flag=(t)=>el('span','gh-flag',t);
    const em=(text)=>el('div','plus-empty',text);
    const avatar=name=>el('div','gh-avatar',txt(name,1).toUpperCase()||'G');
    const check=(caption,checked)=>{const l=el('label','gh-check');const i=el('input');i.type='checkbox';i.checked=checked;l.append(i,document.createTextNode(caption));return {l,i};};
    const setErr=(err)=>{message=err?.message||String(err||'Unbekannter Fehler');failed=true;};
    const field=(label,value,max)=>{const l=el('label','field');const i=el('input','control');i.type='text';i.maxLength=max;i.value=value;l.append(el('span','',label),i);return {l,i};};
    let root=null,state='idle',busy=false,request=0,session=null,own=null,backup=null,directory=[],detail=null,details=false,message='',failed=false;
    let query='',nameDraft='',statsDraft=false,wishDraft=false;
    const requested=new URLSearchParams(location.search).get('gallery');
    let target=UUID.test(requested||'')?requested:null;
    const uid=()=>session?.user?.id;
    const stat=(value,label)=>{const x=el('div','gh-stat');x.append(el('strong','',value),el('span','',label));return x;};
    function hero(name,rows,updated=null){
      const x=el('section','gh-hero');const h=el('div','gh-header'),copy=el('div');copy.append(el('h2','',name),el('p','',updated?'Aktualisiert am '+stamp(updated):'Deine Gaming-Sammlung'));h.append(avatar(name),copy);x.append(h);
      const owned=rows.filter(g=>g.collection!=='wishlist'),wants=rows.length-owned.length,hasStats=owned.some(g=>g.hours!=null);
      const stats=el('div','gh-stats');stats.append(stat(fmt.format(owned.length),'Spiele'),stat(hasStats?(owned.some(g=>['minimum','estimated','unknown'].includes(g.hoursPrecision))?'≈ ':'')+fmt.format(owned.reduce((n,g)=>n+count(g.hours),0))+' h':'–','Spielzeit'),stat(fmt.format(wants),'Wünsche'));x.append(stats);return x;
    }
    function gameTile(g,readOnly){
      const c=el('article','gh-game'),cover=el('div','gh-cover',txt(g.title));const id=steam(g.steamId);const src=readOnly?(id?steamCover(id):''):g.cover|| (id?steamCover(id):'');
      if(src){const img=el('img');img.alt='Cover: '+txt(g.title);img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove();img.src=src;cover.append(img);}
      c.append(cover);const body=el('div','gh-game-info');body.append(el('h3','',txt(g.title)),el('div','plus-muted',txt(g.platform,60)||'Plattform offen'));
      if(g.collection==='wishlist'){
        if(g.priority==='high')body.append(el('span','hub-priority','Hohe Priorität'));
        if(readOnly&&platformKey(g.platform)==='pc')body.append(aLink('Im Steam-Shop ansehen',id?'https://store.steampowered.com/app/'+id+'/':'https://store.steampowered.com/search/?term='+encodeURIComponent(g.title)));
      }else{
        body.append(el('span','status '+(Object.hasOwn(statusLabels,g.status)?g.status:''),statusLabels[g.status]||'Status offen'));
        if(g.hours!=null&&g.hoursPrecision!=='unknown')body.append(el('div','plus-muted',(g.hoursPrecision==='minimum'?'mind. ':g.hoursPrecision==='estimated'?'ca. ':'')+fmt.format(count(g.hours))+' Std.'));
        if(progress(g.progress)!==null){const p=el('div','hub-progress');p.append(el('span','plus-muted',progress(g.progress)+' %'));const bar=el('progress');bar.max=100;bar.value=progress(g.progress);bar.setAttribute('aria-label','Spielfortschritt');p.append(bar);body.append(p);}
        if(readOnly&&localGames().some(x=>x.collection!=='wishlist'&&norm(x.title)===norm(g.title)))body.append(flag('Auch in deiner Bibliothek'));
      }c.append(body);return c;
    }
    function addGames(container,rows,heading,readOnly){
      const part=el('section','gh-section'),h=el('div','gh-section-title');h.append(el('h2','',heading),el('span','plus-muted',rows.length+' Spiele'));part.append(h);
      if(!rows.length)part.append(em('Noch keine Einträge.'));
      else {const grid=el('div','gh-grid');rows.forEach(g=>grid.append(gameTile(g,readOnly)));part.append(grid);}
      container.append(part);
    }
    const selectedOwn=()=>own&&uid()&&own.user_id===uid();
    const publicRows=row=>Array.isArray(row?.games)?publicGames(row.games,true,true,[]):[];
    async function readDirectory(c){
      let q=c.from('gaming_public_galleries').select('user_id,display_name,owned_count,wanted_count,updated_at').order('updated_at',{ascending:false}).limit(30);
      if(query.trim())q=q.ilike('display_name','%'+query.trim().slice(0,40)+'%');
      const r=await q;if(r.error)throw r.error;return r.data||[];
    }
    async function load(){
      const n=++request;state='loading';render();
      try{
        const c=await client();const auth=await c.auth.getSession();if(auth.error)throw auth.error;
        const s=auth.data.session;const user=s?.user?.id;
        const ds=await readDirectory(c);
        const [p,back,d]=await Promise.all([
          user?c.from('gaming_public_galleries').select('user_id,display_name,games,include_playtime,include_wishlist,updated_at').eq('user_id',user).maybeSingle():{data:null},
          user?c.from('gaming_library_backups').select('revision,updated_at').eq('user_id',user).maybeSingle():{data:null},
          target?c.from('gaming_public_galleries').select('user_id,display_name,games,updated_at').eq('user_id',target).maybeSingle():{data:null}
        ]);
        if(n!==request)return;
        for(const x of [p,back,d])if(x?.error)throw x.error;
        if(uid()!==user){nameDraft='';statsDraft=false;wishDraft=false;}
        session=s;own=p.data;backup=back.data;directory=ds;detail=d.data;details=!!target;
        if(own&&!nameDraft){nameDraft=own.display_name;statsDraft=own.include_playtime===true;wishDraft=own.include_wishlist===true;}
        state='ready';
      }catch(err){if(n!==request)return;session=null;own=null;backup=null;detail=null;directory=[];state='error';setErr(err);}
      render();
    }
    async function mutate(fn,success){
      if(busy||!uid())return;busy=true;message='';failed=false;render();
      try{const c=await client();const a=await c.auth.getUser();if(a.error||a.data.user?.id!==uid())throw Error('Anmeldung abgelaufen. Melde dich erneut an.');await fn(c,a.data.user.id);message=success;flash(success);}
      catch(err){setErr(err);}
      finally{busy=false;await load();}
    }
    async function saveBackup(){
      const snapshot=JSON.parse(JSON.stringify(localGames()));
      if(snapshot.length>1500||new Blob([JSON.stringify(snapshot)]).size>8*1024*1024){message='Backup zu groß. Exportiere es als JSON-Datei.';failed=true;render();return;}
      if(backup&&!confirm('Cloud-Backup vom '+stamp(backup.updated_at)+' mit dieser lokalen Sammlung ersetzen?'))return;
      const expected=backup?.revision;
      await mutate(async(c,user)=>{
        const body={games:snapshot,updated_at:new Date().toISOString()};
        const r=expected?await c.from('gaming_library_backups').update({...body,revision:expected+1}).eq('user_id',user).eq('revision',expected).select('revision').maybeSingle():await c.from('gaming_library_backups').insert({...body,user_id:user,revision:1}).select('revision').single();
        if(r.error)throw r.error;if(!r.data)throw Error('Das Backup wurde zwischenzeitlich geändert. Bitte aktualisieren und erneut prüfen.');
      },'Cloud-Backup gespeichert.');
    }
    async function restoreBackup(){
      if(!confirm('Das Cloud-Backup ersetzt die aktuelle Sammlung auf diesem Gerät. Exportiere bei Bedarf vorher dein lokales Backup. Fortfahren?'))return;
      await mutate(async(c,user)=>{
        const r=await c.from('gaming_library_backups').select('games,revision').eq('user_id',user).single();if(r.error)throw r.error;
        if(!Array.isArray(r.data?.games))throw Error('Das Backup ist ungültig.');
        if(!replaceLocal(r.data.games))throw Error('Backup konnte nicht lokal gespeichert werden. Die bisherige Sammlung bleibt erhalten.');
      },'Sammlung aus der Cloud geladen.');
    }
    async function deleteBackup(){
      if(!confirm('Cloud-Backup endgültig löschen? Die lokale Sammlung bleibt unverändert.'))return;
      await mutate(async(c,user)=>{const r=await c.from('gaming_library_backups').delete().eq('user_id',user).eq('revision',backup.revision).select('revision').maybeSingle();if(r.error)throw r.error;if(!r.data)throw Error('Das Backup wurde zwischenzeitlich geändert.');},'Cloud-Backup gelöscht.');
    }
    async function publish(){
      const name=nameDraft.trim();if(name.length<2||name.length>40){message='Wähle einen Nickname mit 2 bis 40 Zeichen.';failed=true;render();return;}
      const rows=publicGames(localGames(),statsDraft,wishDraft,catalog);
      if(rows.length>1500){message='Die öffentliche Galerie unterstützt bis zu 1.500 Einträge.';failed=true;render();return;}
      if(!confirm('Galerie öffentlich im Internet veröffentlichen? Nickname, Spiele, ausgewählte Spielzeiten/Fortschritte und Wunschliste sind über den Link sichtbar. Private Notizen und Kaufdaten werden nicht geteilt.'))return;
      await mutate(async(c,user)=>{
        const body={user_id:user,display_name:name,games:rows,include_playtime:statsDraft,include_wishlist:wishDraft,owned_count:rows.filter(g=>g.collection==='library').length,wanted_count:rows.filter(g=>g.collection==='wishlist').length,updated_at:new Date().toISOString()};
        const r=await c.from('gaming_public_galleries').upsert(body,{onConflict:'user_id'});if(r.error)throw r.error;
      },'Galerie veröffentlicht.');
    }
    async function unpublish(){
      if(!confirm('Öffentliche Galerie entfernen? Dein Cloud-Backup und deine lokale Bibliothek bleiben erhalten.'))return;
      await mutate(async(c,user)=>{const r=await c.from('gaming_public_galleries').delete().eq('user_id',user);if(r.error)throw r.error;},'Galerie entfernt.');
    }
    async function signout(){
      if(busy)return;busy=true;render();try{const c=await client();const r=await c.auth.signOut();if(r.error)throw r.error;session=null;own=null;backup=null;message='Abgemeldet.';failed=false;}catch(err){setErr(err);}finally{busy=false;await load();}
    }
    function open(id){
      if(!UUID.test(id))return;target=id;detail=null;details=true;message='';failed=false;load();
    }
    function back(){
      target=null;detail=null;details=false;const u=new URL(location.href);u.searchParams.delete('gallery');history.replaceState(null,'',u);load();
    }
    async function copy(id){
      const url=shareUrl(id);
      try{await navigator.clipboard.writeText(url);flash('Galerie-Link kopiert.');}
      catch{window.prompt('Galerie-Link kopieren:',url);}
    }
    function cloudBox(){
      const p=box('Privates Cloud-Backup','Auf Wunsch speicherst du deine Sammlung im Konto und lädst sie auf einem anderen Gerät. Nur du kannst dieses Backup abrufen.');
      p.append(flag(backup?'Gespeichert: '+stamp(backup.updated_at):'Noch kein Backup'));
      p.append(group(b('In Cloud speichern',saveBackup,'primary'),...(backup?[b('Cloud laden',restoreBackup),b('Löschen',deleteBackup,'ghost danger')]:[])));return p;
    }
    function publishBox(){
      const p=box('Öffentliche Galerie','Du entscheidest, welche Daten geteilt werden. Änderungen an deiner lokalen Sammlung werden erst nach erneutem Veröffentlichen sichtbar.');
      p.append(flag(selectedOwn()?'Öffentlich · '+stamp(own.updated_at):'Privat'));
      const name=field('Öffentlicher Nickname (kein Klarname erforderlich)',nameDraft,40);name.i.oninput=()=>{nameDraft=name.i.value;};
      const stats=check('Spielzeiten und Fortschritt anzeigen',statsDraft);stats.i.onchange=()=>{statsDraft=stats.i.checked;};
      const wants=check('Wunschliste anzeigen',wishDraft);wants.i.onchange=()=>{wishDraft=wants.i.checked;};
      p.append(name.l,stats.l,wants.l,group(b(selectedOwn()?'Galerie aktualisieren':'Galerie veröffentlichen',publish,'primary'),...(selectedOwn()?[b('Link kopieren',()=>copy(uid())),b('Ansehen',()=>open(uid())),b('Nicht mehr öffentlich',unpublish,'danger ghost')]:[])));
      return p;
    }
    function directoryBox(){
      const section=el('section','gh-section'),title=el('div','gh-section-title');title.append(el('h2','','Community-Galerien'),b('Aktualisieren',()=>load(),'ghost'));section.append(title);
      const form=el('form','plus-toolbar'),search=el('input','control');search.type='search';search.placeholder='Nickname suchen …';search.maxLength=40;search.value=query;search.setAttribute('aria-label','Nickname suchen');
      const submit=el('button','primary','Suchen');submit.type='submit';form.append(search,submit);form.onsubmit=ev=>{ev.preventDefault();query=search.value;load();};section.append(form);
      if(!directory.length)section.append(em(query?'Keine passende Galerie.':'Noch keine öffentlichen Galerien. Teile deine eigene Sammlung als Erste.'));
      else{const grid=el('div','gh-directory');directory.forEach(item=>{const card=b('',()=>open(item.user_id),'gh-profile');const label=el('div','gh-profile-text');label.append(el('strong','',txt(item.display_name,40)),el('small','',count(item.owned_count)+' Spiele · '+count(item.wanted_count)+' Wünsche'));card.append(avatar(item.display_name),label);grid.append(card);});section.append(grid);}
      return section;
    }
    function sources(){
      const p=box('Gaming-Konten','Spiele über den Bereich Import hinzufügen. Automatische Kontoverknüpfungen sind noch nicht aktiv.');
      const grid=el('div','gh-platforms');for(const [name,desc] of [['Steam','API-Abruf + Dateiimport'],['PlayStation','Dateiimport'],['Xbox','Dateiimport'],['Nintendo','Screenshot- und Dateiimport']]){const x=el('div','gh-platform');x.append(el('strong','',name),el('small','',desc));grid.append(x);}p.append(grid);return p;
    }
    function render(){
      if(!root||!ctx.isActive())return;
      const page=el('div','gh-gallery');root.replaceChildren(page);
      if(state==='idle'||state==='loading'){page.append(em('Online-Galerien werden geladen …'));return;}
      if(state==='error'){page.append(em(message||'Online-Galerie nicht verfügbar.'),group(b('Erneut versuchen',()=>load(),'primary')));return;}
      if(details){
        page.append(group(b('← Alle Galerien',back,'ghost')));
        if(!detail){page.append(em('Diese Galerie ist nicht öffentlich oder wurde entfernt.'));return;}
        const rows=publicRows(detail);page.append(hero(detail.display_name,rows,detail.updated_at),group(b('Link kopieren',()=>copy(detail.user_id))));
        const n=commonTitles(localGames(),rows);if(n)page.append(flag(n+(n===1?' gemeinsames Spiel':' gemeinsame Spiele')));
        addGames(page,rows.filter(g=>g.collection==='library'),'Spielesammlung',true);
        addGames(page,rows.filter(g=>g.collection==='wishlist'),'Wunschliste',true);return;
      }
      const local=localGames();page.append(hero('Meine Gaming-Galerie',local));
      if(message){const m=el('div','gh-status'+(failed?' is-error':''),message);m.setAttribute('role','status');page.append(m);}
      if(!session){const login=loginBox();page.append(login);}else{
        page.append(group(flag('Angemeldet'),b('Abmelden',signout,'ghost')));
        const split=el('div','gh-split');split.append(cloudBox(),publishBox());page.append(split);
      }
      page.append(directoryBox(),sources());
      if(busy)page.querySelectorAll('button,input,select').forEach(x=>x.disabled=true);
    }
    return {
      mount(node){root=node;render();if(state==='idle')load();},
      refresh(){return load();},
      invalidate(){request++;state='idle';session=null;own=null;backup=null;detail=null;nameDraft='';statsDraft=false;wishDraft=false;if(ctx.isActive())load();},
    };
  }
  window.HubGallery={create,publicGames,commonTitles,shareUrl,platformKey,providers:P};
})();
