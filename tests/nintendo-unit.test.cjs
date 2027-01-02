const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx={window:{}};for(const f of ['hub-nintendo.js','hub-next.js','hub-gallery.js'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../'+f),'utf8'),ctx);
const n=ctx.window.HubNintendo,h=ctx.window.HubNext,g=ctx.window.HubGallery;
const json=v=>JSON.parse(JSON.stringify(v));
test('German and English duration units, minimum and unknown times',()=>{
 for(const [text,hours,precision] of [['Gesamtspielzeit: 42 Stunden 30 Minuten',42.5,'exact'],['15 Stunden oder länger',15,'minimum'],['Played for 5 hours or more',5,'minimum'],['50+ Stunden',50,'minimum'],['Less than an hour',null,'unknown'],['Unter einer Stunde',null,'unknown'],['10 minutes',0.2,'exact'],['1.200 Std. 15 Min.',1200.3,'exact'],['ca. 10 Stunden',10,'estimated']])assert.deepEqual(json(n.duration(text)),{hours,precision},text);
 for(const text of ['2026-03-01','Vor 3 Tagen zuerst gespielt','First played 5 hours ago','16:37'])assert.equal(n.duration(text),null,text);
});
test('Nintendo activity text extracts titles and per-game platform, ignores navigation',()=>{
 const rows=n.parse('Spielaktivitäten\nAlle Aktivitäten\nXenoblade Chronicles 3\nNintendo Switch\nGesamtspielzeit: 142 Stunden 30 Minuten\nMonster Hunter Rise\n15 Stunden oder länger\nMario Kart World\nNintendo Switch 2\nUnter einer Stunde\n','Nintendo Switch 2');
 assert.equal(rows.length,3);assert.equal(rows[0].title,'Xenoblade Chronicles 3');assert.equal(rows[0].platform,'Nintendo Switch');assert.equal(rows[0].hours,142.5);assert.equal(rows[1].precision,'minimum');assert.equal(rows[2].hours,null);
});
test('multi screenshot overlap never adds cumulative playtime',()=>{
 const rows=n.dedupe([...n.parse('Game A\n10 Stunden'),...n.parse('Game A\n12 Stunden'),...n.parse('Game B\n5 Stunden')]);
 assert.equal(rows.length,2);assert.equal(rows[0].hours,12);
});
test('minimum values do not lower or weaken precise existing playtime',()=>{
 const old={id:'a',title:'Game A',platform:'Nintendo Switch 2',hours:42.5,hoursPrecision:'exact',notes:'private',collection:'library',source:'manual'};
 let rows=h.parseImport(JSON.stringify(n.parse('Game A\n40 Stunden oder länger')),'nintendo','Nintendo Switch 2').rows;
 let merged=h.merge([old],rows,{updateHours:true});
 assert.equal(merged.games[0].hours,42.5);assert.equal(merged.games[0].hoursPrecision,'exact');assert.equal(merged.games[0].notes,'private');
 rows=h.parseImport(JSON.stringify(n.parse('Game A\n50 Stunden oder länger')),'nintendo','Nintendo Switch 2').rows;
 merged=h.merge([old],rows,{updateHours:true});assert.equal(merged.games[0].hours,50);assert.equal(merged.games[0].hoursPrecision,'minimum');
});
test('unknown hours remain unknown and not published as zero',()=>{
 const rows=h.parseImport(JSON.stringify(n.parse('Game A\nUnter einer Stunde')),'nintendo','Nintendo Switch 2').rows;
 const merged=h.merge([],rows,{makeId:()=> 'a'}).games;
 assert.equal(merged[0].hoursPrecision,'unknown');assert.equal(g.publicGames(merged,true,true)[0].hours,null);
 assert.equal(h.summarize(merged,2027).imprecise,true);
});
test('public gallery preserves precision only when user shares stats',()=>{
 const row={title:'Test',collection:'library',hours:15,hoursPrecision:'minimum'};
 assert.equal(g.publicGames([row],true,true)[0].hoursPrecision,'minimum');assert.equal(g.publicGames([row],false,true)[0].hoursPrecision,'exact');assert.equal(g.publicGames([row],false,true)[0].hours,null);
});
