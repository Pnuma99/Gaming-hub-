/* Run against a local static server: BASE_URL=http://127.0.0.1:8765 node tests/gallery.test.cjs */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const URL_BASE=process.env.BASE_URL||'http://127.0.0.1:8765/';
const ID='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER={id:ID};
const ownEntry={id:'owned1',title:'Monster Hunter Wilds',platform:'PC / Steam',collection:'library',hours:42.5,progress:65,status:'playing',notes:'PRIVATE_NOTE_TEST',purchase:'2026-12-01',cover:'https://example.com/private.png',steamId:'2246340',format:'digital',created:Date.now()};
const wantEntry={id:'wanted1',title:'Xenoblade Chronicles 3',platform:'Nintendo Switch',collection:'wishlist',priority:'high',notes:'PRIVATE_WISH_TEST',targetPrice:30,created:Date.now()};
(async()=>{
  const browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),headless:true,args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const failures=[];page.on('pageerror',err=>failures.push(err.message));
  page.on('dialog',d=>d.accept());
  await page.route('**/*',async r=>{
    if(r.request().url().startsWith(URL_BASE))return r.continue();
    if(r.request().url().includes('hub-data.json'))return r.fulfill({json:{news:[],deals:[],giveaways:[]}});
    return r.abort();
  });
  await page.addInitScript(({data,user})=>{
    if(!localStorage.getItem('mein-gaming-hub-v1'))localStorage.setItem('mein-gaming-hub-v1',JSON.stringify(data));
    const db=window.__testDB={gaming_public_galleries:[],gaming_library_backups:[],gaming_profiles:[],gaming_lfg:[]};
    let auth={user};const listeners=[];
    const api={auth:{getSession:async()=>({data:{session:auth}}),getUser:async()=>({data:{user:auth?.user}}),onAuthStateChange:fn=>{listeners.push(fn);return{};},signOut:async()=>{auth=null;listeners.forEach(fn=>fn('SIGNED_OUT',null));return{};},signInWithPassword:async()=>{auth={user};listeners.forEach(fn=>fn('SIGNED_IN',auth));return{};}},from(table){
      let type='select',body,cols='*',filters=[],single=false,strict=false,lim=Infinity;
      const matches=row=>filters.every(fn=>fn(row));
      const q={
        select(c){cols=c||'*';return q;},insert(v){type='insert';body=v;return q;},upsert(v){type='upsert';body=v;return q;},update(v){type='update';body=v;return q;},delete(){type='delete';return q;},
        eq(k,v){filters.push(row=>row[k]===v);return q;},ilike(k,v){filters.push(row=>String(row[k]||'').toLowerCase().includes(v.replace(/%/g,'').toLowerCase()));return q;},order(){return q;},limit(n){lim=n;return q;},maybeSingle(){single=true;return q;},single(){single=true;strict=true;return q;},
        then(ok,err){return Promise.resolve().then(()=>{
          let rows=db[table];let found=rows.filter(matches);
          if(type==='insert'){if(rows.some(r=>r.user_id===body.user_id))return{error:{message:'duplicate'}};rows.push(structuredClone(body));found=[body];}
          if(type==='upsert'){const i=rows.findIndex(r=>r.user_id===body.user_id);if(i<0)rows.push(structuredClone(body));else rows[i]={...rows[i],...structuredClone(body)};found=[body];}
          if(type==='update'){found.forEach(r=>Object.assign(r,structuredClone(body)));}
          if(type==='delete'){db[table]=rows.filter(r=>!matches(r));}
          const result=found.slice(0,lim).map(r=>cols==='*'?structuredClone(r):Object.fromEntries(cols.split(',').map(k=>[k,r[k]])));
          if(strict&&result.length!==1)return{error:{message:'missing row'}};
          return{data:single?result[0]??null:result,error:null};
        }).then(ok,err);}
      };return q;
    }};
    window.supabase={createClient:()=>api};
  },{data:[ownEntry,wantEntry],user:USER});
  await page.goto(URL_BASE);
  assert.equal(await page.locator('#statOwned').textContent(),'1');
  assert.equal(await page.locator('#statWanted').textContent(),'1');
  assert.equal(await page.locator('#gameGrid progress').getAttribute('value'),'65');
  await page.getByRole('button',{name:'Monster Hunter Wilds bearbeiten',exact:true}).first().click();
  assert.equal(await page.locator('#progress').inputValue(),'65');
  await page.locator('#progress').fill('71');
  await page.locator('#gameForm button[type=submit]').click();
  assert.equal(await page.locator('#gameGrid progress').getAttribute('value'),'71');
  await page.getByRole('button',{name:'Galerien',exact:true}).click();
  await page.getByText('Meine Gaming-Galerie',{exact:true}).waitFor();
  await page.getByRole('button',{name:'In Cloud speichern',exact:true}).click();
  await page.getByText('Cloud-Backup gespeichert.',{exact:true}).first().waitFor();
  let db=await page.evaluate(()=>window.__testDB);
  assert.equal(db.gaming_library_backups[0].games[0].notes,'PRIVATE_NOTE_TEST');
  await page.getByLabel('Öffentlicher Nickname (kein Klarname erforderlich)').fill('Testgamer');
  await page.getByLabel('Spielzeiten und Fortschritt anzeigen').check();
  await page.getByLabel('Wunschliste anzeigen').check();
  await page.getByRole('button',{name:'Galerie veröffentlichen',exact:true}).click();
  await page.getByRole('button',{name:'Galerie aktualisieren',exact:true}).waitFor();
  db=await page.evaluate(()=>window.__testDB);
  const gallery=db.gaming_public_galleries[0];
  assert.equal(gallery.display_name,'Testgamer');
  assert.equal(gallery.games[0].progress,71);
  for(const key of ['notes','purchase','cover','targetPrice','externalId','id'])assert.equal(Object.hasOwn(gallery.games[0],key),false);
  assert.equal(JSON.stringify(gallery).includes('PRIVATE_'),false);
  await page.getByRole('button',{name:'Ansehen',exact:true}).click();
  await page.getByText('Testgamer',{exact:true}).waitFor();
  assert.equal(await page.locator('.gh-grid .gh-game').count(),2);
  assert.ok(await page.getByText('1 gemeinsames Spiel',{exact:true}).isVisible());
  await page.screenshot({path:'/tmp/gaming-gallery-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'/tmp/gaming-gallery-mobile.png',fullPage:true});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'mobile horizontal overflow');
  await page.getByRole('button',{name:'← Alle Galerien',exact:true}).click();
  await page.getByRole('button',{name:'Galerie aktualisieren',exact:true}).waitFor();
  await page.getByLabel('Spielzeiten und Fortschritt anzeigen').uncheck();
  await page.getByLabel('Wunschliste anzeigen').uncheck();
  await page.getByRole('button',{name:'Galerie aktualisieren',exact:true}).click();
  await page.getByRole('button',{name:'Galerie aktualisieren',exact:true}).waitFor();
  db=await page.evaluate(()=>window.__testDB);
  assert.equal(db.gaming_public_galleries[0].games.length,1);
  assert.equal(db.gaming_public_galleries[0].games[0].hours,null);
  assert.equal(db.gaming_public_galleries[0].games[0].progress,null);
  await page.getByRole('button',{name:'Nicht mehr öffentlich',exact:true}).click();
  await page.getByRole('button',{name:'Galerie veröffentlichen',exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.__testDB.gaming_public_galleries.length),0);
  await page.getByRole('button',{name:'Cloud laden',exact:true}).click();
  await page.getByText('Sammlung aus der Cloud geladen.',{exact:true}).first().waitFor();
  await page.getByRole('button',{name:'Abmelden',exact:true}).click();
  await page.getByRole('button',{name:'Anmelden',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'In Cloud speichern',exact:true}).count(),0);
  assert.deepEqual(failures,[]);
  console.log('PASS: existing local data, manual progress editing, private backup, privacy allowlist, publishing, public details, matching, mobile layout, unpublish, restore, sign-out.');
  await browser.close();
})().catch(err=>{console.error(err);process.exit(1)});
