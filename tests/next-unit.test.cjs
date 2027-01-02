const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx={window:{},Date};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../hub-next.js'),'utf8'),ctx);
const api=ctx.window.HubNext;
const json=v=>JSON.parse(JSON.stringify(v));
const old={id:'old',title:'Mønster Hunter',platform:'PC / Steam',source:'manual',hours:42,notes:'private',rating:5,progress:75,collection:'library',status:'playing',steamId:'123'};
test('CSV supports semicolon, quoted names and German decimal',()=>{
 const r=api.parseImport('title;hours;externalId\n"Game; One";12,5;123\nOther;3;456','steam','PC / Steam');
 assert.equal(r.rows[0].title,'Game; One');assert.equal(r.rows[0].hours,12.5);assert.equal(r.rows[0].steamId,'123');assert.equal(r.rows.length,2);
});
test('Steam API format turns minutes into decimal hours, duplicates and invalid rows skipped',()=>{
 const r=api.parseImport(JSON.stringify({response:{games:[{appid:123,name:'Game',playtime_forever:75},{appid:123,name:'Game duplicate',playtime_forever:60},{appid:456,name:'Other',playtime_forever:-1}]}}),'steam','PC / Steam');
 assert.equal(r.rows.length,1);assert.equal(r.rows[0].hours,1.3);assert.equal(r.ignored,2);
});
test('merge keeps notes, hours, rating, progress and avoids duplicate ID',()=>{
 const rows=api.parseImport('title;hours;externalId\nMønster Hunter;60;123','steam','PC / Steam').rows;
 const r=api.merge([old],rows,{makeId:()=> 'new'});
 assert.equal(r.updated,1);assert.equal(r.added,0);assert.equal(r.games[0].hours,42);assert.equal(r.games[0].notes,'private');assert.equal(r.games[0].rating,5);assert.equal(r.games[0].progress,75);assert.equal(r.games[0].source,'steam');
 assert.equal(api.merge([old],rows,{updateHours:true}).games[0].hours,60);
});
test('different platforms remain separate; wishlist converts into owned preserving notes',()=>{
 const r=api.parseImport('title;hours\nMønster Hunter;0','psn','PlayStation 5').rows;
 const merged=api.merge([old],r,{makeId:()=> 'new'});assert.equal(merged.games.length,2);
 const wish={...old,id:'wish',collection:'wishlist',platform:'PlayStation 5',hours:0};
 assert.equal(api.merge([wish],r,{makeId:()=> 'new'}).games[0].collection,'library');
 assert.equal(api.merge([wish],r,{makeId:()=> 'new'}).games[0].notes,'private');
});
test('console imports cannot assign a Steam app id; invalid data rejected',()=>{
 const a=api.parseImport('[{"title":"Game","id":"1234","hours":10}]','nintendo','Nintendo Switch 2');
 assert.equal(a.rows[0].steamId,'');assert.equal(a.rows[0].cover,'');assert.throws(()=>api.parseImport('title;hours\nA;NaN','xbox','Xbox One'));
});
test('stats exclude wishlists, year only counts logged hours and explicit completion',()=>{
 const rows=[{...old,hours:1000,favorite:true,achievementUnlocked:7,achievementTotal:10,completedOn:'2027-01-01',created:new Date(2027,0,1).getTime(),history:[{date:'2027-01-01',hours:3},{date:'2026-01-01',hours:100}]},{...old,id:'want',collection:'wishlist',hours:100,completedOn:'2027-01-01'}];
 const r=api.summarize(rows,2027);assert.equal(r.owned,1);assert.equal(r.wanted,1);assert.equal(r.hours,1000);assert.equal(r.yearHours,3);assert.equal(r.yearAdded,1);assert.equal(r.yearCompleted,1);assert.equal(r.unlocked,7);assert.equal(r.achievements,10);
 assert.deepEqual(json(api.metadata({achievementTotal:5,achievementUnlocked:80,favorite:true,history:[]})),{hoursPrecision:'exact',favorite:true,achievementTotal:5,achievementUnlocked:5,completedOn:'',history:[]});
});
