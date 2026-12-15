import {chromium} from 'playwright-core';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';

const folder=await mkdtemp(join(tmpdir(),'d3-alchan-'));
const module=await readFile('alchan-model.js');
const html=`<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#eef5f7}canvas{display:block}</style>
<script type="module">
import {THREE as T,createAlchanModel,updateAlchanPose} from './alchan-model.js';
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
renderer.setSize(800,800);renderer.setPixelRatio(1);renderer.outputColorSpace=T.SRGBColorSpace;
document.body.append(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color('#eef5f7');
scene.add(new T.HemisphereLight('#ffffff','#75899c',2.5));
const key=new T.DirectionalLight('#ffffff',2);key.position.set(-100,230,230);scene.add(key);
const model=createAlchanModel();scene.add(model.root);
const camera=new T.OrthographicCamera(-25,25,25,-25,.1,1000);
const target=model.nodes.head.localToWorld(new T.Vector3(0,8,0));
function draw(angle=0,t=0,controls={gesture:'idle',speech:0,blink:0}){
 updateAlchanPose(model,t,controls);
 const a=angle*Math.PI/180;camera.position.set(target.x+Math.sin(a)*300,target.y,target.z+Math.cos(a)*300);
 camera.lookAt(target);camera.updateProjectionMatrix();renderer.render(scene,camera);
}
draw();window.demo={model,camera,renderer,scene,draw,updateAlchanPose};
</script>`;
const server=createServer((req,res)=>{
 if(req.url==='/alchan-model.js'){res.setHeader('Content-Type','application/javascript');res.end(module);}
 else {res.setHeader('Content-Type','text/html');res.end(html);}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
 channel:process.env.CHROME_PATH?undefined:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:800,height:800},deviceScaleFactor:1,acceptDownloads:true});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
try{
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await page.waitForFunction(()=>window.demo);
 await mkdir('docs',{recursive:true});
 await page.locator('canvas').screenshot({path:'docs/alchan-portrait.png'});
 const result=await page.evaluate(()=>{
  const {model,draw}=demo;
  const white=model.root.getObjectByName('alchan-eye--1');
  const mouth=model.root.getObjectByName('alchan-mouth-cavity');
  const minmax=mesh=>{
   const a=mesh.geometry.attributes.position;let lo=Infinity,hi=-Infinity;
   for(let i=0;i<a.count;i++){lo=Math.min(lo,a.getY(i));hi=Math.max(hi,a.getY(i));}
   return hi-lo;
  };
  draw(0,0,{gesture:'idle',speech:0,blink:0});const closed=minmax(mouth),hand=model.nodes.Rhand.matrixWorld.elements.slice(12,15);
  draw(0,0,{gesture:'point',speech:.8,blink:0});const open=minmax(mouth),point=model.nodes.Rhand.matrixWorld.elements.slice(12,15);
  draw(0,0,{gesture:'explain',speech:.8,blink:1});const hidden=!white.visible;
  draw(0,0,{gesture:'explain',speech:.8,blink:0});const visible=white.visible;
  let finite=true;for(const p of model.parts)for(const x of p.geometry.attributes.position.array)finite&&=Number.isFinite(x);
  const start=performance.now();for(let i=0;i<24;i++)model.update(i/24,{gesture:'explain',speech:.4});
  return {closed,open,hand,point,hidden,visible,finite,updateMilliseconds:(performance.now()-start)/24};
 });
 assert.ok(result.open>result.closed+.7);assert.ok(Math.hypot(...result.point.map((v,i)=>v-result.hand[i]))>15);
 assert.ok(result.hidden&&result.visible&&result.finite);console.log('OK: curved facial animation and articulated presenter',result);
 await page.evaluate(()=>demo.draw(35,2,{gesture:'explain',speech:.7,blink:0}));
 await page.locator('canvas').screenshot({path:'docs/alchan-speaking.png'});
 await page.goto(pathToFileURL(resolve('index.html')).href+'?example=alchan');
 await page.setViewportSize({width:1280,height:900});
 const click=id=>page.locator('[data-do="'+id+'"]').first().click();
 await page.locator('[data-do="addAlchan"]').waitFor();
 await click('addAlchan');
 await click('expression:smile');
 const [download]=await Promise.all([page.waitForEvent('download'),click('save')]);
 const file=join(folder,'alchan.d3.json');await download.saveAs(file);
 const saved=JSON.parse(await readFile(file,'utf8'));
 assert.equal(saved.state.items.length,2);assert.equal(saved.state.items[1].model,'alchan');
 assert.equal(saved.state.items[1].outfit.top,'highneck');
 await page.setInputFiles('#open',file);
 await page.locator('[data-do="addAlchan"]').waitFor();
 await click('tab:body');
 assert.equal(await page.locator('[data-do="model:alchan"].active').count(),1);
 await click('tab:face');await click('faceView:0');await click('expression:wink');
 await click('export');await page.selectOption('#format','ink');await page.selectOption('#resolution','1024');
 const [inkDownload]=await Promise.all([page.waitForEvent('download'),page.click('dialog .primary')]);
 const inkFile=join(folder,'ink.png');await inkDownload.saveAs(inkFile);
 const ink=await readFile(inkFile);assert.ok(ink.length>8000);assert.equal(ink.toString('hex',0,8),'89504e470d0a1a0a');
 await page.setViewportSize({width:390,height:844});
 assert.ok(await page.locator('[data-do="left"]').isVisible());
 assert.deepEqual(errors,[]);
 console.log('OK: Alchan editor addition, expression, project save/reload, contour PNG and mobile layout');
}finally{
 await browser.close();server.close();await rm(folder,{recursive:true,force:true});
}
