import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {authenticate,createSession,sessionOwner,logout,getAccount,updateProfile,lookup,previewGuest,mergeGuest,HttpError} from './store.mjs';

const COOKIE='d02_session', limit=8192;
const write=(res,status,data,extra={})=>{
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...extra});
 res.end(JSON.stringify(data));
};
function cookie(req){
 const found=(req.headers.cookie??'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+'='));
 return found.length===1?found[0].slice(COOKIE.length+1):'';
}
function setCookie(session,maxAge=86400){
 return [COOKIE+'='+session,'Path=/','HttpOnly','SameSite=Strict','Max-Age='+maxAge].join('; ');
}
async function readJson(req){
 if(!String(req.headers['content-type']??'').toLowerCase().startsWith('application/json'))throw new HttpError(415,'Chỉ nhận JSON');
 let raw='';
 for await(const chunk of req){raw+=chunk;if(Buffer.byteLength(raw)>limit)throw new HttpError(413,'Yêu cầu quá lớn');}
 try{const value=JSON.parse(raw);if(!value||typeof value!=='object'||Array.isArray(value))throw Error('object required');return value;}
 catch{throw new HttpError(400,'JSON không hợp lệ');}
}
function loopbackOnly(url) {
 const parsed=new URL(url);
 if(parsed.protocol!=='http:'||parsed.hostname!=='127.0.0.1'||parsed.username||parsed.password)throw Error('Loopback HTTP required');
 return parsed;
}
export function createAccount(db,{origin}) {
 const expected=loopbackOnly(origin).origin;
 let epoch=Date.now(),attempts=0;
 const server=createServer(async(req,res)=>{
  try{
   if(req.headers.host!=='127.0.0.1:'+server.address()?.port)throw new HttpError(403,'Chỉ localhost');
   const url=new URL(req.url,'http://127.0.0.1'), m=req.method;
   if(m!=='GET'&&req.headers.origin!==expected)throw new HttpError(403,'Nguồn yêu cầu không hợp lệ');
   if(url.pathname==='/api/status'&&m==='GET')return write(res,200,{online:true});
   if(url.pathname==='/api/login'&&m==='POST'){
    if(Date.now()-epoch>=60000){epoch=Date.now();attempts=0;}
    if(++attempts>16)throw new HttpError(429,'Thử lại sau');
    const {login,password}=await readJson(req),owner=authenticate(db,login,password);
    if(!owner)throw new HttpError(401,'Thông tin đăng nhập không đúng');
    logout(db,cookie(req));const session=createSession(db,owner);
    return write(res,200,{profile:getAccount(db,owner)},{'Set-Cookie':setCookie(session)});
   }
   if(url.pathname==='/api/logout'&&m==='POST'){logout(db,cookie(req));return write(res,200,{profile:null},{'Set-Cookie':setCookie('',0)});}
   const owner=sessionOwner(db,cookie(req));
   if(!owner)throw new HttpError(401,'Đăng nhập trước');
   if(url.pathname==='/api/me'&&m==='GET')return write(res,200,{profile:getAccount(db,owner)});
   if(url.pathname==='/api/profile'&&m==='PATCH')return write(res,200,{profile:updateProfile(db,owner,await readJson(req))});
   if(url.pathname==='/api/profile/lookup'&&m==='GET')return write(res,200,{results:lookup(db,url.searchParams.get('name'))});
   if(url.pathname==='/api/guest/preview'&&m==='POST'){
    const {claim}=await readJson(req);return write(res,200,{preview:previewGuest(db,owner,claim)});
   }
   if(url.pathname==='/api/guest/merge'&&m==='POST'){
    const {claim,requestKey}=await readJson(req);return write(res,200,{result:mergeGuest(db,owner,claim,requestKey)});
   }
   throw new HttpError(404,'Không tìm thấy');
  }catch(e){
   if(!res.headersSent)write(res,e instanceof HttpError?e.status:500,{error:e instanceof HttpError?e.message:'Lỗi dịch vụ thử'});
  }
 });
 return server;
}
const allowed=new Set(['/api/status','/api/login','/api/logout','/api/me','/api/profile','/api/profile/lookup','/api/guest/preview','/api/guest/merge']);
export function createGateway({getAccountOrigin,getGameOrigin}){
 const server=createServer(async(req,res)=>{
  try{
   if(req.headers.host!=='127.0.0.1:'+server.address()?.port)throw new HttpError(403,'Chỉ localhost');
   const url=new URL(req.url,'http://127.0.0.1');
   if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/client.js')){
    const html=url.pathname==='/';
    const file=await readFile(new URL(html?'./index.html':'./client.js',import.meta.url));
    res.writeHead(200,{'Content-Type':html?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store',
     'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
    return res.end(file);
   }
   if(req.method==='GET'&&url.pathname==='/guest-game'){
    const game=loopbackOnly(getGameOrigin());res.writeHead(302,{Location:game.origin+'/', 'Cache-Control':'no-store'});return res.end();
   }
   if(!allowed.has(url.pathname))throw new HttpError(404,'Không tìm thấy');
   const target=new URL(url.pathname+url.search,loopbackOnly(getAccountOrigin()));
   const headers={};
   for(const k of ['cookie','origin','content-type'])if(req.headers[k])headers[k]=req.headers[k];
   let body;
   if(req.method!=='GET'){
    let n=0;const records=[];for await(const chunk of req){n+=chunk.length;if(n>limit)throw new HttpError(413,'Yêu cầu quá lớn');records.push(chunk);}
    body=Buffer.concat(records);
   }
   let upstream;try{upstream=await fetch(target,{method:req.method,headers,body,redirect:'error',signal:AbortSignal.timeout(2500)});}
   catch{throw new HttpError(503,'Online không khả dụng');}
   const out={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
   const set=upstream.headers.get('set-cookie');if(set)out['Set-Cookie']=set;
   res.writeHead(upstream.status,out);res.end(await upstream.text());
  }catch(e){if(!res.headersSent)write(res,e instanceof HttpError?e.status:500,{error:e instanceof HttpError?e.message:'Lỗi sảnh thử'});}
 });
 return server;
}
export async function listen(server,port=0){
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 return 'http://127.0.0.1:'+server.address().port;
}
export async function close(server){
 if(!server?.listening)return;
 await new Promise((resolve,reject)=>{server.close(e=>e?reject(e):resolve());server.closeAllConnections();});
}
