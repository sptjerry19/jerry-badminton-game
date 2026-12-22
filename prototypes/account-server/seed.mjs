import {mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes,randomUUID} from 'node:crypto';
import {openStore,migrate,token,digest,secretHash} from './store.mjs';

/** Call from the test driver; never print fixture credentials. */
export async function seed(){
 const dir=await mkdtemp(join(tmpdir(),'jerry-d02-')), path=join(dir,'synthetic.sqlite');
 const db=openStore(path);migrate(db,1);
 const accounts=['a','b'].map((side,i)=>{
  const id=randomUUID(),login='fixture-'+side,password=token(),salt=randomBytes(16).toString('hex'),name=i?'GuestTesterB':'GuestTesterA';
  db.prepare('INSERT INTO profile VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,login,secretHash(password,salt).toString('hex'),salt,name,name.toLowerCase(),'default',i?2:7,0,i?1200:1300);
  return {id,login,password};
 });
 const [a,b]=accounts;
 for(const [owner,sku] of [[a.id,'legacy-a-white'],[a.id,'legacy-a-blue'],[b.id,'legacy-b-red']])db.prepare('INSERT INTO owned VALUES (?,?)').run(owner,sku);
 db.prepare('INSERT INTO match_result VALUES (?,?,?,?)').run('old-local-01',b.id,11,7);
 db.close();
 return {dir,path,a,b,claim:token(),requestKey:token()};
}
export function seedClaim(db,claim){
 db.prepare('INSERT INTO guest_claim VALUES (?,?,?,?)').run(digest(claim),1,2,'gift-shirt');
}