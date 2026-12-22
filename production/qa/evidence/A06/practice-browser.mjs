import {chromium} from 'file:///C:/Users/Admin/lemo-opuscar/node_modules/playwright-core/index.mjs';
import {createServer} from '../../../../node_modules/vite/dist/node/index.js';
import {writeFile} from 'node:fs/promises';
const candidate=process.argv.includes('--candidate');
const plugin={name:'a06-02-isolated-clock',enforce:'pre',transform(code,id){
 if(!id.replaceAll('\\','/').endsWith('/src/training/TrainingManager.ts'))return;
 const old='this.elapsed>=config.training.feedInterval';
 if(!code.includes(old))throw new Error('Original comparison absent');
 return code.replace(old,'this.elapsed + 1e-9 >= config.training.feedInterval');
}};
const v=await createServer({plugins:candidate?[plugin]:[],server:{host:'127.0.0.1',port:5198,strictPort:true}});await v.listen();let b;
try{
b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});const p=await b.newPage();
await p.goto('http://127.0.0.1:5198');await p.waitForFunction(()=>window.__dev?.state().ready);
await p.evaluate(async()=>{const {Feeder}=await import('/src/training/Feeder.ts');const f=Feeder.prototype.feed;window.feeds=[];Feeder.prototype.feed=function(...a){window.feeds.push(a[0]);return f.apply(this,a);};});
await p.getByRole('button',{name:'Tập luyện',exact:true}).click();
await p.waitForFunction(()=>window.__dev.state().view==='play');
const check=await p.evaluate(()=>{
 const d=window.__dev;d.forceRun(true);const out=[];
 const k=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
 const n=()=>window.feeds.length;
 for(const digit of [1,2,3]){
   k('Digit'+digit);const i=n();d.runSimulation(2.9);const before=n()-i;d.runSimulation(.1);const due=n()-i;d.runSimulation(1/120);const next=n()-i;k('KeyT');
   out.push({digit,before,due,next,feeds:window.feeds.slice(i)});
 }
 for(const digit of [4,5]){k('Digit'+digit);const i=n();d.runSimulation(4);const auto=n()-i;k('KeyT');out.push({digit,auto,manual:n()-i});}
 k('Digit1');k('KeyB');k('KeyR');const i=n();d.runSimulation(4);const disabled=n()-i;k('KeyB');d.runSimulation(3);const enabledDue=n()-i;d.runSimulation(1/120);out.push({disabled,enabledDue,enabledNext:n()-i});
 return out;
});
console.log(JSON.stringify(check));await writeFile(new URL(candidate?'browser-candidate.json':'browser.json',import.meta.url),JSON.stringify(check,null,2));
}finally{await b?.close();await v.close();}

