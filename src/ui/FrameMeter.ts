const BUCKETS=2000,PER_MS=10,WARM_UP_MS=1000;
export interface FrameReport{frames:number;p95:number;under34:number;under17:number}
/** Frame-interval histogram in 0.1 ms steps, so ten minutes of play costs no more to read than one second. */
export class FrameMeter{
 private readonly counts=new Uint32Array(BUCKETS+1);
 private warmUp=WARM_UP_MS;
 /** Start over; the first second is ignored while shaders and textures settle. */
 reset():void{this.counts.fill(0);this.warmUp=WARM_UP_MS;}
 /** Record the time since the previous rendered frame. */
 add(ms:number):void{
  if(this.warmUp>0){this.warmUp-=ms;return;}
  this.counts[Math.min(BUCKETS,Math.floor(ms*PER_MS))]++;
 }
 /** Shares are 0–1; p95 is the upper edge of its 0.1 ms bucket and tops out at 200 ms. */
 report():FrameReport{
  const total=this.counts.reduce((a,b)=>a+b,0),share=(ms:number)=>total?this.counts.subarray(0,ms*PER_MS).reduce((a,b)=>a+b,0)/total:0;
  let seen=0,p95=0;
  while(total&&seen<total*.95)seen+=this.counts[p95++];
  return {frames:total,p95:Math.min(p95,BUCKETS)/PER_MS,under34:share(34),under17:share(17)};
 }
}
const percent=(share:number)=>(share*100).toFixed(1)+'%';
/** On-screen numbers for a phone without a keyboard or developer tools. Turned on in the settings. */
export class PerfPanel{
 readonly el=document.createElement('pre');
 readonly meter=new FrameMeter();
 private wait=0;
 constructor(parent:HTMLElement){this.el.className='jb-perf';this.el.hidden=true;parent.append(this.el);}
 /** Record one rendered frame and refresh the text once a second. */
 frame(ms:number,info:{calls:number;triangles:number},detail:string):void{
  this.meter.add(ms);
  if(this.el.hidden||(this.wait-=ms)>0)return;
  this.wait=1000;
  const r=this.meter.report(),glb=performance.getEntriesByType('resource').filter(e=>e.name.includes('.glb'));
  const memory=(performance as {memory?:{usedJSHeapSize:number}}).memory;
  this.el.textContent=[detail,`${r.frames} khung · p95 ${r.p95.toFixed(1)} ms`,`<34 ms ${percent(r.under34)} · <17 ms ${percent(r.under17)}`,
   `${info.calls} lần vẽ · ${info.triangles} tam giác`,
   `GLB ${glb.length} tệp · lâu nhất ${Math.round(Math.max(0,...glb.map(e=>e.duration)))} ms`,
   `Bộ nhớ JS ${memory?Math.round(memory.usedJSHeapSize/1048576)+' MB':'không đo được'}`].join('\n');
 }
}
