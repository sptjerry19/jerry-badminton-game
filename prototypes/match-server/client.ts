const status=document.querySelector('#status')!;
const debug=document.querySelector('#debug')!;
const canvas=document.querySelector('canvas')!;
const ctx=canvas.getContext('2d')!;
const query=new URLSearchParams(location.search);
const requestedDelay=Number(query.get('delay')??0), delay=[0,50,100].includes(requestedDelay)?requestedDelay:0;
const ackTimes=new Map<number,number>(), ackLag:number[]=[];
let side='near', seq=0, aimX=0, aimZ=-3, ready=false;
const keys=new Set<string>(), held=new Set<number>();
const hot=import.meta.hot!;
function command(intent:Record<string,unknown>,targetTick?:number){
 const commandSeq=++seq;ackTimes.set(commandSeq,performance.now());if(ackTimes.size>240)ackTimes.delete(ackTimes.keys().next().value!);
 const payload={seq:commandSeq,targetTick,intent:{moveX:+keys.has('d')-+keys.has('a'),moveY:+keys.has('w')-+keys.has('s'),
  aimX,aimZ,facingYaw:side==='near'?0:Math.PI,powerHeld:held.has(0),softHeld:held.has(2),...intent}};
 if(delay)setTimeout(()=>hot.send('d01:input',payload),delay);else hot.send('d01:input',payload);
 return seq;
}
function draw(s:any) {
 status.textContent='Khách '+(side==='near'?'A':'B')+'  |  '+s.score.near+'–'+s.score.far+'  |  '+(s.server==='near'?'A':'B')+' giao';
 debug.textContent='Pha '+s.seq+' · Tick '+s.tick+' · '+s.phase;
 ctx.clearRect(0,0,600,360);ctx.strokeStyle='#fff';ctx.strokeRect(30,30,540,300);
 ctx.beginPath();ctx.moveTo(300,30);ctx.lineTo(300,330);ctx.stroke();
 for(const [p,color] of [[s.near,'#50ddfe'],[s.far,'#ffbf72'],[s.cork,'#fff']] as const){
  if(!p)continue;ctx.fillStyle=color;ctx.beginPath();ctx.arc(300+p[2]*40,180+p[0]*48,p===s.cork?5:10,0,Math.PI*2);ctx.fill();
 }
 (window as any).d01State=s;
}
hot.on('d01:join',(s:any)=>{ready=true;side=s.side;(window as any).d01Side=side;aimZ=side==='near'?-3:3;draw(s);});
hot.on('d01:snapshot',draw);hot.on('d01:report',m=>{(window as any).d01Report=m;});
hot.on('d01:full',()=>{status.textContent='Máy chủ hoặc phòng đã đầy';});
hot.on('d01:ack',m=>{(window as any).d01Ack=m;const start=ackTimes.get(m.seq);if(start!==undefined){ackTimes.delete(m.seq);ackLag.push(performance.now()-start);if(ackLag.length>1024)ackLag.shift();}});
(window as any).d01AckStats=()=>({delay,samples:ackLag.length,p95Ms:[...ackLag].sort((a,b)=>a-b)[Math.max(0,Math.ceil(.95*ackLag.length)-1)]??0});
hot.send('d01:join',{token:query.get('token'),room:query.get('room')??'local'});
(window as any).d01Command=command;
let heartbeat=query.get("manual")!=="1";(window as any).d01Heartbeat=()=>{heartbeat=true;};
window.addEventListener('keydown',e=>keys.add(e.key.toLowerCase()));
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointermove',e=>{const r=canvas.getBoundingClientRect();aimX=((e.clientY-r.top)/r.height-.5)*7.5;aimZ=((e.clientX-r.left)/r.width-.5)*15;});
canvas.addEventListener('pointerdown',e=>{if(!ready)return;held.add(e.button);command(e.button===2?{softPressed:true}:{powerPressed:true});});
window.addEventListener('pointerup',e=>{if(!held.delete(e.button))return;command(e.button===2?{softReleased:true}:{powerReleased:true});});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
setInterval(()=>{if(ready&&heartbeat)command({});},1000/60);
