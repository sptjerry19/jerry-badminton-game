import {DatabaseSync,backup} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';

export class HttpError extends Error {
 constructor(status,message){super(message);this.status=status;}
}
export const token=()=>randomBytes(32).toString('base64url');
export const digest=value=>createHash('sha256').update(value).digest('hex');
export const secretHash=(secret,salt)=>scryptSync(secret,Buffer.from(salt,'hex'),32);
const validToken=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{43}$/.test(s);
const avatarOptions=new Set(['default','kai','mai']);
export const publicProfile=r=>r&&({id:r.id,name:r.display_name,avatar:r.avatar,level:r.level,hidden:Boolean(r.hidden),rating:r.rating});
function claimRow(db,value){return validToken(value)?db.prepare('SELECT * FROM guest_claim WHERE digest=?').get(digest(value)):null;}
export function openStore(path){
 const db=new DatabaseSync(path);
 db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=1500');
 return db;
}
export function migrate(db,target=2) {
 for(;;){
  db.exec('BEGIN IMMEDIATE');
  try{
   const v=db.prepare('PRAGMA user_version').get().user_version;
   if(v>target)throw Error('Schema is newer than this executable');
   if(v<target)db.exec(readFileSync(new URL('./schema-v'+(v+1)+'.sql',import.meta.url),'utf8'));
   db.exec('COMMIT');
   if(v===target)return;
  }catch(e){db.exec('ROLLBACK');throw e;}
 }
}
export async function makeBackup(db,path){await backup(db,path);}
const dummySalt=randomBytes(16).toString('hex'), dummyHash=secretHash(token(),dummySalt);
export function authenticate(db,login,password){
 if(typeof login!=='string'||!/^fixture-[ab]$/.test(login)||typeof password!=='string'||password.length<1||password.length>128)return null;
 const r=db.prepare('SELECT * FROM profile WHERE login=?').get(login);
 const guess=secretHash(password,r?.salt??dummySalt);
 return timingSafeEqual(guess,r?Buffer.from(r.password_hash,'hex'):dummyHash)&&r?r.id:null;
}
export function createSession(db,owner,now=Date.now()){
 const key=token();
 db.prepare('DELETE FROM session WHERE expires<=?').run(now);
 db.prepare('INSERT INTO session VALUES (?,?,?)').run(digest(key),owner,now+24*60*60*1000);
 return key;
}
export function sessionOwner(db,key,now=Date.now()){
 if(!validToken(key))return null;
 return db.prepare('SELECT owner FROM session WHERE digest=? AND expires>?').get(digest(key),now)?.owner??null;
}
export function logout(db,key){if(validToken(key))db.prepare('DELETE FROM session WHERE digest=?').run(digest(key));}
export function getAccount(db,owner){
 const r=db.prepare('SELECT * FROM profile WHERE id=?').get(owner);
 if(!r)return null;
 return {...publicProfile(r),items:db.prepare('SELECT sku FROM owned WHERE owner=? ORDER BY sku').all(owner).map(v=>v.sku),
  lessons:db.prepare('SELECT number,stars FROM lesson WHERE owner=? ORDER BY number').all(owner),
  matches:db.prepare('SELECT id,score_for,score_against FROM match_result WHERE owner=? ORDER BY id').all(owner)};
}
export function updateProfile(db,owner,update){
 const r=getAccount(db,owner);
 if(!r)throw new HttpError(401,'Đăng nhập trước');
 const name=update.name??r.name,avatar=update.avatar??r.avatar,hidden=update.hidden??r.hidden;
 if(typeof name!=='string'||!/^[A-Za-z0-9_]{3,24}$/.test(name)||!avatarOptions.has(avatar)||typeof hidden!=='boolean')
  throw new HttpError(400,'Thông tin hồ sơ không hợp lệ');
 let result;try{result=db.prepare('UPDATE profile SET display_name=?,name_key=?,avatar=?,hidden=? WHERE id=?').run(name,name.toLowerCase(),avatar,+hidden,owner);}
 catch(e){if(e.code==='ERR_SQLITE_ERROR'&&e.errcode===2067)throw new HttpError(409,'Tên đã tồn tại');throw e;}
 if(result.changes!==1)throw Error('Profile not updated');
 return getAccount(db,owner);
}
export function lookup(db,name){
 if(typeof name!=='string'||!/^[A-Za-z0-9_]{3,24}$/.test(name))return [];
 return db.prepare('SELECT id,display_name FROM profile WHERE name_key=?').all(name.toLowerCase()).map(r=>({id:r.id,name:r.display_name}));
}
export function previewGuest(db,owner,claim){
 const row=claimRow(db,claim);
 if(!row)throw new HttpError(404,'Không có dữ liệu khách');
 const receipt=db.prepare('SELECT owner FROM merge_receipt WHERE guest_digest=?').get(row.digest);
 if(receipt&&receipt.owner!==owner)throw new HttpError(409,'Khách đã được ghép');
 return {number:row.lesson,stars:row.stars,sku:row.sku};
}
export function mergeGuest(db,owner,claim,requestKey){
 if(!validToken(requestKey))throw new HttpError(400,'Yêu cầu ghép không hợp lệ');
 db.exec('BEGIN IMMEDIATE');
 try{
  const row=claimRow(db,claim);if(!row)throw new HttpError(404,'Không có dữ liệu khách');
  const existing=db.prepare('SELECT * FROM merge_receipt WHERE guest_digest=? OR (owner=? AND request_key=?)').get(row.digest,owner,requestKey);
  if(existing&&(existing.owner!==owner||existing.request_key!==requestKey||existing.guest_digest!==row.digest))throw new HttpError(409,'Yêu cầu ghép xung đột');
  if(!existing){
   db.prepare('INSERT INTO merge_receipt VALUES (?,?,?)').run(row.digest,owner,requestKey);
   db.prepare('INSERT INTO owned(owner,sku) VALUES (?,?) ON CONFLICT(owner,sku) DO NOTHING').run(owner,row.sku);
   db.prepare('INSERT INTO lesson VALUES (?,?,?) ON CONFLICT(owner,number) DO UPDATE SET stars=max(stars,excluded.stars)').run(owner,row.lesson,row.stars);
  }
  db.exec('COMMIT');
  return {merged:true,number:row.lesson,stars:row.stars,sku:row.sku};
 }catch(e){db.exec('ROLLBACK');throw e;}
}