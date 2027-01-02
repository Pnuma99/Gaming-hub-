/* Gaming Hub 0.2 — social graph, explicit friend-only updates, groups. */
(() => {
'use strict';
const e=(tag,cls,label)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(label!==undefined)a.textContent=label;return a;};
const b=(label,fn,cls='')=>{const a=e('button',cls,label);a.type='button';a.onclick=fn;return a;};
const row=(...children)=>{const x=e('div','nx-row');x.append(...children);return x;};
const box=(heading,...children)=>{const x=e('section','nx-panel');x.append(e('h2','',heading),...children);return x;};
const empty=text=>e('div','plus-empty',text);
const norm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const avatar=name=>e('div','nx-avatar',String(name||'G').slice(0,1).toUpperCase());
const result=async promise=>{const r=await promise;if(r.error)throw Error(r.error.message);return r.data;};
function create(ctx){
 let root=null,state='idle',user=null,me=null,people=[],friendships=[],activities=[],groups=[],memberships=[],message='',busy=false,request=0,search='',tab='friends';
 const current=()=>ctx.active()==='network', uid=()=>user?.id;
 const name=id=>people.find(p=>p.user_id===id)?.display_name||(id===uid()?me?.display_name:'Spieler');
 const relationship=id=>friendships.find(f=>f.requester_id===id||f.recipient_id===id);
 const other=f=>f.requester_id===uid()?f.recipient_id:f.requester_id;
 const blocked=id=>ctx.blocked().has(id);
 function invalidate(){request++;state='idle';root=null;user=null;me=null;people=[];friendships=[];activities=[];groups=[];memberships=[];message='';busy=false;}
 async function load(){
  const q=++request;state='loading';render();
  try{
   const c=await ctx.client();const auth=await c.auth.getUser();if(q!==request)return;
   if(auth.error&&!auth.data?.user){user=null;me=null;state='ready';render();return;}
   user=auth.data.user;if(!user){state='ready';render();return;}
   const id=user.id;
   const [profile,friends,posts,gs,ms,ps]=await Promise.all([
    result(c.from('gaming_profiles').select('user_id,display_name,platform,bio').eq('user_id',id).maybeSingle()),
    result(c.from('gaming_friendships').select('requester_id,recipient_id,status,created_at').order('created_at',{ascending:false}).limit(150)),
    result(c.from('gaming_activity').select('id,user_id,game,body,created_at').order('created_at',{ascending:false}).limit(80)),
    result(c.from('gaming_groups').select('id,owner_id,name,game,description,created_at').order('created_at',{ascending:false}).limit(100)),
    result(c.from('gaming_group_members').select('group_id,user_id').eq('user_id',id).limit(150)),
    result(c.from('gaming_profiles').select('user_id,display_name,platform,bio').order('display_name').limit(100))
   ]);
   if(q!==request)return;
   me=profile;friendships=friends||[];activities=posts||[];groups=gs||[];memberships=ms||[];people=ps||[];
   const needed=[...new Set([...friendships.map(other),...activities.map(p=>p.user_id),...groups.map(g=>g.owner_id)])].filter(x=>!people.some(p=>p.user_id===x));
   if(needed.length){const extra=await result(c.from('gaming_profiles').select('user_id,display_name,platform,bio').in('user_id',needed));if(q!==request)return;people.push(...extra);}
   state='ready';
  }catch(err){if(q!==request)return;state='error';message=err.message||'Online-Bereich momentan nicht verfügbar.';}
  render();
 }
 async function mutate(fn,success){
  if(busy||!uid())return;busy=true;message='';render();const expected=uid();
  try{const c=await ctx.client();const auth=await c.auth.getUser();if(auth.error||auth.data.user?.id!==expected)throw Error('Bitte erneut anmelden.');await fn(c,expected);message=success;ctx.flash(success);}catch(err){message=err.message||'Aktion fehlgeschlagen.';}finally{busy=false;await load();}
 }
 function removeFriend(f){if(!confirm(f.status==='accepted'?'Freundschaft entfernen?':'Anfrage entfernen?'))return;mutate(c=>result(c.from('gaming_friendships').delete().eq('requester_id',f.requester_id).eq('recipient_id',f.recipient_id)), 'Eintrag entfernt.');}
 function friendActions(id){
  const f=relationship(id);
  if(!f)return [b('Anfragen',()=>mutate((c,own)=>result(c.from('gaming_friendships').insert({requester_id:own,recipient_id:id})),'Freundschaft angefragt.'),'primary')];
  if(f.status==='accepted')return [e('span','nx-tag','Befreundet'),b('Entfernen',()=>removeFriend(f),'ghost')];
  if(f.recipient_id===uid())return [b('Annehmen',()=>mutate(c=>result(c.from('gaming_friendships').update({status:'accepted'}).eq('requester_id',f.requester_id).eq('recipient_id',f.recipient_id)),'Freundschaft angenommen.'),'primary'),b('Ablehnen',()=>removeFriend(f),'ghost')];
  return [e('span','nx-tag','Anfrage gesendet'),b('Zurückziehen',()=>removeFriend(f),'ghost')];
 }
 function person(p){
  const item=e('article','nx-person'),copy=e('div');copy.append(e('strong','',p.display_name||'Spieler'),e('small','',p.platform||''));
  if(p.bio)copy.append(e('p','plus-muted',p.bio));item.append(avatar(p.display_name),copy,row(...friendActions(p.user_id)));
  const f=relationship(p.user_id);if(f?.status==='accepted'){const a=e('a','btn ghost','Galerie öffnen');const url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('gallery',p.user_id);a.href=url.href;item.append(a);}
  return item;
 }
 async function findPeople(q){search=q.trim();try{const c=await ctx.client();const matches=await result(c.from('gaming_profiles').select('user_id,display_name,platform,bio').ilike('display_name','%'+search.replace(/[%_]/g,'').slice(0,40)+'%').limit(50));for(const p of matches||[])if(!people.some(x=>x.user_id===p.user_id))people.push(p);render();}catch(err){message=err.message;render();}}
 function friendsView(page){
 const list=e('div','nx-network-list');const accepted=friendships.filter(f=>f.status==='accepted'&&!blocked(other(f))),pending=friendships.filter(f=>f.status==='pending'&&!blocked(other(f)));
 const myFriends=box('Meine Freunde ('+accepted.length+')');if(!accepted.length)myFriends.append(empty('Du hast noch keine angenommenen Freunde.'));else for(const f of accepted)myFriends.append(person(people.find(p=>p.user_id===other(f))||{user_id:other(f),display_name:'Spieler'}));
 const requests=box('Offene Anfragen ('+pending.length+')');if(!pending.length)requests.append(empty('Keine offenen Anfragen.'));else for(const f of pending)requests.append(person(people.find(p=>p.user_id===other(f))||{user_id:other(f),display_name:'Spieler'}));
 const input=e('input');input.placeholder='Nickname suchen';input.value=search;input.setAttribute('aria-label','Spieler suchen');const form=e('form','nx-row');const go=e('button','primary','Suchen');go.type='submit';form.append(input,go);form.onsubmit=ev=>{ev.preventDefault();findPeople(input.value);};
 const available=people.filter(p=>p.user_id!==uid()&&!blocked(p.user_id)&&!relationship(p.user_id)&&(!search||norm(p.display_name).includes(norm(search)))).slice(0,50);if(!available.length)list.append(empty('Keine passenden Spielerprofile.'));else available.forEach(p=>list.append(person(p)));
 page.append(myFriends,requests,box('Spieler entdecken',form,list));
 }
 function feedView(page){
 const body=e('textarea');body.maxLength=280;body.rows=3;body.required=true;body.placeholder='Was spielst du gerade?';body.setAttribute('aria-label','Aktivitätsbeitrag');
 const game=e('input');game.maxLength=160;game.placeholder='Spiel (optional)';game.setAttribute('aria-label','Spiel zum Beitrag');const form=e('form','nx-network-form'),submit=e('button','primary','Mit Freunden teilen');submit.type='submit';form.append(game,body,submit);form.onsubmit=ev=>{ev.preventDefault();if(!body.value.trim())return;mutate((c,id)=>result(c.from('gaming_activity').insert({user_id:id,game:game.value.trim(),body:body.value.trim()})),'Aktivität geteilt.');};
 const feed=e('div','nx-network-list');for(const post of activities.filter(x=>!blocked(x.user_id))){const copy=e('div');copy.append(e('strong','',name(post.user_id)||'Spieler'),e('small','',new Date(post.created_at).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'})));if(post.game)copy.append(e('p','nx-tag',post.game));copy.append(e('p','',post.body));const item=e('article','nx-person');item.append(avatar(name(post.user_id)),copy);if(post.user_id===uid())item.append(b('Löschen',()=>{if(confirm('Beitrag löschen?'))mutate(c=>result(c.from('gaming_activity').delete().eq('id',post.id)),'Beitrag gelöscht.');},'ghost danger'));feed.append(item);}
 if(!feed.children.length)feed.append(empty('Noch keine Aktivitäten von dir oder deinen Freunden.'));
 page.append(box('Aktivität teilen',e('p','plus-muted','Nur du und angenommene Freunde sehen deine Beiträge. Deine Bibliothek, Spielzeit und Notizen werden nicht automatisch gepostet.'),form),box('Aktivitätsfeed',feed));
 }
 async function groupMembers(g){
  try{const c=await ctx.client(),rs=await result(c.from('gaming_group_members').select('user_id').eq('group_id',g.id).limit(100));const ids=[...new Set([g.owner_id,...rs.map(x=>x.user_id)])].filter(x=>!blocked(x));const data=ids.length?await result(c.from('gaming_profiles').select('user_id,display_name').in('user_id',ids)):[];
   const dlg=e('dialog','small-modal'),head=e('header','modal-head'),content=e('div','modal-body');head.append(e('h2','',g.name),b('×',()=>dlg.close(),'ghost'));for(const p of data){const line=e('div','nx-person');line.append(avatar(p.display_name),e('strong','',p.display_name+(p.user_id===g.owner_id?' · Leitung':'')));if(g.owner_id===uid()&&p.user_id!==uid())line.append(b('Entfernen',()=>{dlg.close();mutate(client=>result(client.from('gaming_group_members').delete().eq('group_id',g.id).eq('user_id',p.user_id)),'Mitglied entfernt.');},'ghost'));content.append(line);}
   dlg.append(head,content);document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove(),{once:true});dlg.showModal();
  }catch(err){message=err.message;render();}
 }
 function groupView(page){
  const form=e('form','nx-network-form'),n=e('input'),game=e('input'),desc=e('textarea');n.required=true;n.minLength=2;n.maxLength=60;n.placeholder='Gruppenname';n.setAttribute('aria-label','Gruppenname');game.maxLength=160;game.placeholder='Spiel (optional)';game.setAttribute('aria-label','Gruppenspiel');desc.rows=2;desc.maxLength=300;desc.placeholder='Beschreibung / Ziel';desc.setAttribute('aria-label','Gruppenbeschreibung');const submit=e('button','primary','Gruppe erstellen');submit.type='submit';form.append(n,game,desc,submit);
  form.onsubmit=ev=>{ev.preventDefault();mutate((c,id)=>result(c.from('gaming_groups').insert({owner_id:id,name:n.value.trim(),game:game.value.trim(),description:desc.value.trim()})),'Gruppe erstellt.');};
  const cards=e('div','nx-network-list');for(const g of groups.filter(x=>!blocked(x.owner_id))){const mine=g.owner_id===uid(),member=memberships.some(m=>m.group_id===g.id);const copy=e('div');copy.append(e('strong','',g.name),e('small','',g.game||'Gaming-Gruppe'),e('p','',g.description||'Keine Beschreibung'),e('small','','Leitung: '+(name(g.owner_id)||'Spieler')));const item=e('article','nx-person');item.append(avatar(g.name),copy);const controls=row(b('Mitglieder',()=>groupMembers(g),'ghost'));if(mine)controls.append(b('Gruppe löschen',()=>{if(confirm('Gruppe und Mitgliedschaften löschen?'))mutate(c=>result(c.from('gaming_groups').delete().eq('id',g.id)),'Gruppe gelöscht.');},'danger ghost'));else if(member)controls.append(b('Verlassen',()=>mutate((c,id)=>result(c.from('gaming_group_members').delete().eq('group_id',g.id).eq('user_id',id)),'Gruppe verlassen.'),'ghost'));else controls.append(b('Beitreten',()=>{if(confirm('Dein Spielerprofil wird als Gruppenmitglied für angemeldete Hub-Nutzer sichtbar. Beitreten?'))mutate((c,id)=>result(c.from('gaming_group_members').insert({group_id:g.id,user_id:id})),'Gruppe beigetreten.');},'primary'));item.append(controls);cards.append(item);}
  if(!cards.children.length)cards.append(empty('Noch keine Gruppen. Erstelle eine eigene!'));page.append(box('Gruppe erstellen',e('p','plus-muted','Gruppen und Mitgliedschaften sind für angemeldete Hub-Nutzer sichtbar.'),form),box('Gaming-Gruppen',cards));
 }
 function render(){
  if(!root||!current())return;root.replaceChildren();
  if(state==='idle'||state==='loading'){root.append(empty('Community wird geladen …'));return;}
  if(message){const m=e('p','nx-message',message);m.setAttribute('role','status');root.append(m);}
  if(state==='error'){root.append(b('Erneut versuchen',()=>load(),'primary'));return;}
  if(!uid()){root.append(ctx.loginBox());return;}
  if(!me){root.append(box('Spielerprofil anlegen',e('p','plus-muted','Für Freunde, Aktivitäten und Gruppen benötigst du ein freiwilliges Spielerprofil.'),b('Spielerprofil einrichten',()=>ctx.to('social'),'primary')));return;}
  const nav=e('div','nx-row');for(const [id,title] of [['friends','Freunde'],['feed','Aktivitäten'],['groups','Gruppen']])nav.append(b(title,()=>{tab=id;render();},tab===id?'primary':'ghost'));nav.append(b('Aktualisieren',()=>load(),'ghost'),b('Abmelden',async()=>{try{const c=await ctx.client();const r=await c.auth.signOut();if(r.error)throw r.error;const node=root||ctx.root();invalidate();root=node;load();}catch(err){message=err.message;render();}},'ghost'));root.append(nav);
  if(tab==='friends')friendsView(root);else if(tab==='feed')feedView(root);else groupView(root);
  if(busy)root.querySelectorAll('button,input,textarea').forEach(x=>x.disabled=true);
 }
 return {mount(node){root=node;render();if(state==='idle')load();},invalidate(){invalidate();if(current()&&ctx.root())this.mount(ctx.root());}};
}
window.HubNetwork={create};
})();
