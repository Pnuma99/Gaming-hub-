/* node --test tests/gallery-unit.test.cjs – no external services or browser needed */
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ctx={window:{},URL,location:{href:'https://example.org/hub/?secret=1#token'}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../hub-gallery.js'),'utf8'),ctx);
const api=ctx.window.HubGallery;
const data=[
  {id:'1',title:'Game',platform:'PC / Steam',collection:'library',hours:42.5,progress:61,status:'playing',notes:'private',purchase:'2026-01-01',cover:'https://unknown.example/private.png',steamId:'1234',source:'steam',externalId:'secret'},
  {id:'2',title:'Other',platform:'Switch 2',collection:'wishlist',priority:'high',notes:'secret2',targetPrice:50,cover:'data:image/png;base64,abc'},
];
test('publication allowlist excludes private or sensitive fields',()=>{
  const result=api.publicGames(data,true,true);
  assert.equal(result.length,2);
  assert.equal(result[0].hours,42.5);
  assert.equal(result[0].progress,61);
  assert.equal(result[0].steamId,'1234');
  for(const key of ['notes','purchase','cover','externalId','source','id','targetPrice'])assert.equal(Object.hasOwn(result[0],key),false);
  assert.equal(JSON.stringify(result).includes('secret'),false);
  assert.equal(result[1].priority,'high');
});
test('visibility choices hide wishlist and stats',()=>{
  const result=api.publicGames(data,false,false);
  assert.equal(result.length,1);
  assert.equal(result[0].hours,null);
  assert.equal(result[0].progress,null);
  const reopened=api.publicGames(result,true,true);
  assert.equal(reopened[0].hours,null);
  assert.equal(reopened[0].progress,null);
});
test('malformed public entries do not break renderer; numbers bounded',()=>{
  const r=api.publicGames([null,6,{title:'  '},{title:'A',hours:-1,progress:999,status:'constructor',steamId:'javascript:alert(1)'}],true,true);
  assert.equal(r.length,1);assert.equal(r[0].hours,0);assert.equal(r[0].progress,100);assert.equal(r[0].status,'backlog');assert.equal(r[0].steamId,'');
});
test('compare owned games across platforms but ignore duplicated and wishlist-only entries',()=>{
  assert.equal(api.commonTitles([...data,{...data[0],id:'3'}],[{title:'gáme',collection:'library'},{title:'OTHER',collection:'library'},{title:'Game',collection:'library'}]),1);
});
test('share links omit original query and tokens',()=>{
  assert.equal(api.shareUrl('abc'),'https://example.org/hub/?gallery=abc');
});
test('platform normalization',()=>{
  assert.equal(api.platformKey('PC / Steam'),'pc');assert.equal(api.platformKey('Nintendo Switch 2'),'switch 2');assert.equal(api.platformKey('PlayStation 5'),'ps5');
});
