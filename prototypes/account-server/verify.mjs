import assert from 'node:assert/strict';
import {mkdir,writeFile,rm,realpath,copyFile} from 'node:fs/promises';
import {dirname,basename,join} from 'node:path';
import {tmpdir} from 'node:os';
import {createServer as createVite} from 'vite';
import {chromium} from 'file:///C:/Users/Admin/lemo-opuscar/node_modules/playwright-core/index.mjs';
import {openStore,migrate,makeBackup,authenticate,getAccount,digest} from './store.mjs';
import {seed,seedClaim} from './seed.mjs';
import {createAccount,createGateway,listen,close} from './server.mjs';

const proof='production/qa/evidence/D02';
await mkdir(proof,{recursive:true});
const fixture=await seed(),db=openStore(fixture.path);
let account,gateway,vite,browser;
const evidence={scope:'synthetic accounts, 2 isolated Chrome contexts on one Windows machine, localhost only'};
const ownRows=db=>({
 profiles:db.prepare('SELECT id,level,rating FROM profile ORDER BY id').all(),
 owned:db.prepare('SELECT owner,sku FROM owned ORDER BY owner,sku').all(),
 matches:db.prepare('SELECT id,owner,score_for,score_against FROM match_result ORDER BY id').all(),
});
function guardRegistry(db){
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 assert.equal(db.prepare('PRAGMA user_version').get().user_version,2);
}
try {
 const before=ownRows(db), backupPath=join(fixture.dir,'previous.sqlite');
 assert.equal(before.profiles.length,2);assert.equal(before.owned.length,3);assert.equal(before.matches.length,1);
 await makeBackup(db,backupPath);migrate(db);migrate(db);assert.deepEqual(ownRows(db),before);guardRegistry(db);
 const restoredPath=join(fixture.dir,'restored-copy.sqlite');await copyFile(backupPath,restoredPath); const restored=openStore(restoredPath);
 try{assert.equal(restored.prepare('PRAGMA user_version').get().user_version,1);
  migrate(restored);guardRegistry(restored);assert.deepEqual(ownRows(restored),before);
  for(const {id,login,password} of [fixture.a,fixture.b]){
   assert.equal(authenticate(restored,login,password),id);
   const p=getAccount(restored,id);
   assert.deepEqual(p.items,before.owned.filter(x=>x.owner===id).map(x=>x.sku));
   assert.deepEqual(p.matches.map(m=>m.id),before.matches.filter(m=>m.owner===id).map(m=>m.id));
  }
  evidence.D02_05={counts:[2,3,1],sameIdsAndOwners:true,restoredVersion:2,restoredCredentialsBoth:true,orphanRows:0};
 }finally{restored.close();}
 seedClaim(db,fixture.claim);
 const runGame=process.env.D02_GAME!=='0';
 vite=await createVite({configFile:false,server:{host:'127.0.0.1',port:5190,strictPort:true,watch:null}});
 await vite.listen();
 let accountOrigin='';
 gateway=createGateway({getAccountOrigin:()=>accountOrigin,getGameOrigin:()=> 'http://127.0.0.1:5190'});
 const home=await listen(gateway);
 const launchAccount=async()=>{account=createAccount(db,{origin:home});accountOrigin=await listen(account);};
 await launchAccount();
 browser=await chromium.launch({channel:'chrome',headless:process.env.D02_VISIBLE!=='1',args:['--enable-unsafe-swiftshader']});
 const ca=await browser.newContext(),cb=await browser.newContext(),a=await ca.newPage(),b=await cb.newPage();
 const onLogin=async(page,who)=>{
  await page.locator('input[name=login]').fill(who.login);await page.locator('input[name=password]').fill(who.password);
  await page.locator('#login button').click();
  await page.locator('#member').waitFor({state:'visible'});
 };
 const view=page=>page.locator('#view').textContent().then(s=>JSON.parse(s));
 const post=(page,route,method='GET',value)=>page.evaluate(async({route,method,value})=>{
  const r=await fetch('/api/'+route,{method,cache:'no-store',headers:value!==undefined?{'Content-Type':'application/json'}:{},body:value!==undefined?JSON.stringify(value):undefined});
  return {status:r.status,body:await r.json()};
 },{route,method,value});
 const restoredBrowserDb=openStore(restoredPath);
 const restoreWorker=createAccount(restoredBrowserDb,{origin:home});
 const oldOrigin=accountOrigin;
 try{
  accountOrigin=await listen(restoreWorker);
  const pair=await Promise.all([fixture.a,fixture.b].map(async who=>{
   const isolated=await browser.newContext();const page=await isolated.newPage();
   try{
    await page.goto(home);await onLogin(page,who);const restoredAccount=await view(page);
    assert.equal(restoredAccount.id,who.id);
    assert.deepEqual(restoredAccount.items,before.owned.filter(x=>x.owner===who.id).map(x=>x.sku));
    assert.deepEqual(restoredAccount.matches.map(m=>m.id),before.matches.filter(m=>m.owner===who.id).map(m=>m.id));
    return {level:restoredAccount.level,itemCount:restoredAccount.items.length,matchCount:restoredAccount.matches.length};
   }finally{await isolated.close();}
  }));
  evidence.D02_05.browserLogins=pair;
 }finally{accountOrigin=oldOrigin;await close(restoreWorker);restoredBrowserDb.close();}
 await Promise.all([a.goto(home),b.goto(home)]);
 await onLogin(a,fixture.a); await a.locator('#profile input[name=name]').fill('LacViet07');
 await a.locator('#profile select').selectOption('kai');await a.locator('#profile input[name=hidden]').check();
 await a.locator('#profile button').click();await a.waitForFunction(()=>document.querySelector('#status').textContent==='Đã lưu');
 await onLogin(b,fixture.a);
 const mirrored=await view(b);
 assert.equal(mirrored.name,'LacViet07');assert.equal(mirrored.avatar,'kai');assert.equal(mirrored.level,7);assert.equal(mirrored.hidden,true);
 await b.screenshot({path:proof+'/D02-01-synced.png'});
 const bCookie=(await cb.cookies()).find(c=>c.name==='d02_session');
 assert.equal(bCookie?.httpOnly,true);assert.equal(bCookie?.sameSite,'Strict');
 await b.locator('#logout').click();await b.locator('#member').waitFor({state:'hidden'});assert.equal((await cb.cookies()).some(c=>c.name==='d02_session'),false);
 assert.equal(db.prepare('SELECT 1 FROM session WHERE digest=?').get(digest(bCookie.value)),undefined);
 await b.reload();assert.equal((await post(b,'me')).status,401);assert.equal(await b.locator('#view').textContent(),'');assert.equal((await post(a,'me')).status,200);
 evidence.D02_01={mirrored:{name:mirrored.name,avatar:mirrored.avatar,level:mirrored.level,hidden:mirrored.hidden},signedOutStatus:401,sessionRevoked:true,otherDeviceStillSignedIn:true};
 await onLogin(b,fixture.b);
 const simultaneous=await Promise.all([a,b].map(p=>post(p,'profile','PATCH',{name:'JerryQ123'})));
 const winner=simultaneous.findIndex(x=>x.status===200),loser=simultaneous.findIndex(x=>x.status===409);
 assert.deepEqual(simultaneous.map(x=>x.status).sort(),[200,409]);
 assert.equal(simultaneous[loser].body.error,'Tên đã tồn tại');
 assert.equal((await post([a,b][loser],'profile','PATCH',{name:'JerryQ124'})).status,200);
 const [q123,q124]=await Promise.all(['JerryQ123','JerryQ124'].map(n=>post(a,'profile/lookup?name='+n)));
 assert.equal(q123.body.results.length,1);assert.equal(q124.body.results.length,1);
 assert.equal(q123.body.results[0].id,[fixture.a,fixture.b][winner].id);
 assert.equal(q124.body.results[0].id,[fixture.a,fixture.b][loser].id);
 evidence.D02_02={responses:simultaneous.map(x=>x.status),retryStatus:200,distinctOwners:true,sameWinnerName:true};
 const baseB=getAccount(db,fixture.b.id),guestBefore=db.prepare('SELECT * FROM guest_claim').all();
 const preview=async()=>{await b.locator('input[name=claim]').fill(fixture.claim);await b.locator('#preview button').click();await b.locator('#preview-view').waitFor({state:'visible'});};
 await preview();const quoted=JSON.parse(await b.locator('#preview-view').textContent());
 assert.deepEqual(quoted,{number:1,stars:2,sku:'gift-shirt'});
 await b.locator('#cancel').click();await b.locator('#preview-view').waitFor({state:'hidden'});
 assert.deepEqual(getAccount(db,fixture.b.id),baseB);assert.deepEqual(db.prepare('SELECT * FROM guest_claim').all(),guestBefore);
 await preview();await b.screenshot({path:proof+'/D02-03-preview.png'});
 let first;
 const pattern='**/api/guest/merge';
 const lost=async route=>{const req=route.request(),reqData=req.postDataJSON();first=reqData.requestKey;const applied=await route.fetch();assert.equal(applied.status(),200);await route.abort();};
 await b.route(pattern,lost,{times:1});
 await b.locator('#confirm').click();
 await b.waitForFunction(()=>/Failed to fetch|NetworkError/.test(document.querySelector('#status').textContent));
 assert.ok(first);const retried=b.waitForRequest(r=>r.url().endsWith('/api/guest/merge'));
 await b.locator('#confirm').click();const second=await retried;assert.equal(second.postDataJSON().requestKey,first);
 await b.waitForFunction(()=>document.querySelector('#status').textContent==='Đã ghép');
 const merged=await view(b);assert.equal(merged.items.filter(s=>s==='gift-shirt').length,1);assert.deepEqual(merged.lessons,[{number:1,stars:2}]);
 assert.equal(db.prepare('SELECT count(*) n FROM merge_receipt WHERE owner=?').get(fixture.b.id).n,1);
 evidence.D02_03={quoted,cancelPreserved:true,firstResponseDiscarded:true,retriedSameKey:true,lessonStars:2,shirts:1,receipts:1};
 if(runGame){
  const baseRating=merged.rating;await close(account);await b.reload();
  await b.waitForFunction(()=>document.querySelector('#status').textContent.includes('Online không khả dụng'));
  await b.screenshot({path:proof+'/D02-04-offline-lobby.png'});
  await b.getByRole('link',{name:'Chơi khách · Đấu bot'}).click();
  await b.waitForFunction(()=>window.__dev?.state().ready,undefined,{timeout:30000});
  await b.getByLabel('Điểm thắng').selectOption('11');
  assert.equal(await b.getByLabel('Điểm thắng').inputValue(),'11');
  await b.getByRole('button',{name:'Đấu với máy',exact:true}).click();
  await b.waitForFunction(()=>window.__dev.state().view==='play');
  const finished=await b.evaluate(()=>{
   const d=window.__dev; d.forceRun(true);d.autoplayer(true);
   for(let i=0;i<40&&d.state().view!=='result';i++)d.runSimulation(10);
   const s=d.state();return {view:s.view,score:s.score,gameOver:d.events().some(e=>e.type==='gameOver')};
  });
  assert.equal(finished.view,'result');assert.equal(finished.gameOver,true);
  assert.ok(Math.max(finished.score.near,finished.score.far)>=11&&Math.max(finished.score.near,finished.score.far)<=15);
  await b.screenshot({path:proof+'/D02-04-bot-result.png'});
  await launchAccount();await b.goto(home);await b.waitForFunction(()=>document.querySelector('#status').textContent==='Online khả dụng');
  await b.locator('#logout').click();await b.locator('#member').waitFor({state:'hidden'});
  await onLogin(b,fixture.b);assert.equal((await view(b)).rating,baseRating);
  evidence.D02_04={onlineUnavailable:true,guestMode:true,selectedPoints:11,bot:finished,ratingBefore:baseRating,ratingAfter:baseRating,loginRestored:true,automation:'Full real game simulation, both inputs controlled by existing dev autoplayer; no injected score'};
 }
}finally{
 await writeFile(proof+'/D02-results.json',JSON.stringify(evidence,null,2));
 await browser?.close();await close(account);await close(gateway);await vite?.close();db.close();
 const actual=await realpath(fixture.dir),tmp=await realpath(tmpdir());
 if(dirname(actual)===tmp&&basename(actual).startsWith('jerry-d02-'))await rm(actual,{recursive:true,force:true});
}
console.log(JSON.stringify(evidence));
