import {chromium} from 'playwright-core';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const folder=await mkdtemp(join(tmpdir(),'d3-manga-'));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
  channel:process.env.CHROME_PATH?undefined:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1250,height:800},deviceScaleFactor:.65,acceptDownloads:true});
page.setDefaultTimeout(60000);
const errors=[];
page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const click=k=>page.locator('[data-do="'+k+'"]').first().click();
const field=k=>'[type=number][data-key="'+k+'"]';
const change=async(k,v)=>{
  await page.fill(field(k),String(v));await page.locator(field(k)).blur();
};
const download=async(action,name)=>{
  const [d]=await Promise.all([page.waitForEvent('download'),action()]);
  const path=join(folder,name);await d.saveAs(path);return path;
};
const read=async file=>JSON.parse(await readFile(file,'utf8'));
const save=()=>download(()=>click('save'),'scene.d3.json');
const output=async kind=>{
  await click('export');await page.selectOption('#format',kind);await page.selectOption('#resolution','1024');
  return download(()=>page.click('dialog .primary'),kind+(kind==='json'?'.json':'.png'));
};
try{
  await page.goto(pathToFileURL(resolve('index.html')).href);
  await click('addAnime');await click('model:manga');await click('model:mini');await click('model:anime');
  await click('tab:fingers');
  assert.equal(await page.getByRole('switch',{name:'詳細な手モデル'}).getAttribute('aria-checked'),'true');
  await click('handView:palm');await click('toggle:solo');await click('grip:OK');
  const isolated=await read(await output('json'));
  assert.equal(isolated.figures.length,1);
  const [{points,connections}]=isolated.figures;
  assert.equal(Object.keys(points).length,21);assert.equal(connections.length,20);
  assert.ok(points.Rhand&&points.R1tip.inFrame&&!points.Lhand);
  assert.ok(Math.hypot(...points.R1tip.xyz.map((n,i)=>n-points.R0tip.xyz[i]))<.02);
  await click('digit:1');await change('digit.1.2',58);await click('copyHand');await click('hand:L');
  assert.equal(await page.inputValue(field('digit.1.2')),'58');
  await click('backView');await click('tab:face');await click('portrait');
  const ink=await readFile(await output('ink'));
  assert.ok(ink.length>5000);assert.equal(ink.readUInt32BE(0),0x89504e47);
  const saved=(await read(await save())).state;
  assert.equal(saved.items[1].model,'anime');assert.equal(saved.items[1].outfit.top,'hood');
  assert.equal(saved.items[1].angles.L11[2],-58);assert.equal(saved.view.hand,undefined);
  console.log('OK: illustrated models, coordinated hands, isolated points, portrait ink');
  await click('addHand');await click('hand:R');await click('grip:開く');
  assert.equal(await page.locator('.tile img').count(),10);
  const [hand]=(await read(await output('json'))).figures;
  const stage=await page.locator('#viewport').boundingBox();
  const [x,y]=hand.points.R32.xy;
  const ratio=Math.max(stage.width,stage.height)/1024;
  await page.mouse.click(stage.x+x*ratio,stage.y+y*ratio);
  await page.locator('[data-do="digit:3"].active').waitFor();
  await change('digit.2.2',47);await change('fingerSize.length',97);await change('handShape.length',110);
  await change('handShape.nail',70);await click('toggle:creases');
  await click('studio');await click('key');
  await click('hand:L');await click('handView:oblique');
  const project=await save(),st=(await read(project)).state;
  assert.equal(st.items[2].handOnly,'L');assert.equal(st.items[2].hands.creases,false);
  assert.equal(st.items[2].angles.L32[2],-47);assert.equal(st.studio.keys[0].actors[2].angles.L32[2],-47);
  assert.equal(st.items[2].hands.digits[3].length,.97);assert.equal(st.items[2].hands.nail,.7);assert.equal(st.items[2].hands.length,1.1);
  await click('hand:R');await page.setInputFiles('#open',project);
  await page.locator('[data-do="hand:L"].active').waitFor();
  const recovered=await read(await output('json'));
  assert.equal(recovered.figures.length,1);assert.equal(recovered.figures[0].handOnly,'L');
  assert.equal(Object.keys(recovered.figures[0].points).length,21);
  const skeleton=await readFile(await output('skeleton'));
  assert.ok(skeleton.length>4000);
  await click('toggle:solo');
  const cast=await read(await output('json'));
  assert.deepEqual(cast.figures.map(f=>Object.keys(f.points).length),[67,67,21]);
  assert.deepEqual(errors,[]);
  console.log('OK: separate mesh, picking a digit, dimensions, mirrored keys, reload, skeleton and complete cast');
}finally{
  await browser.close();await rm(folder,{recursive:true,force:true});
}
