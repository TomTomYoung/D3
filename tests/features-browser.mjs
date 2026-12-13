import {chromium} from 'playwright-core';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {featureControls,featureDefaults} from '../src/features.js';

const folder=await mkdtemp(join(tmpdir(),'d3-faces-'));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
  channel:process.env.CHROME_PATH?undefined:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1200,height:820},deviceScaleFactor:.65,acceptDownloads:true});
page.setDefaultTimeout(60000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const click=key=>page.locator('[data-do="'+key+'"]').first().click();
const field=key=>page.locator('[type=number][data-key="'+key+'"]');
const change=async(key,value)=>{
  await field(key).fill(String(value));await field(key).blur();
  assert.equal(+await field(key).inputValue(),value);
};
const save=async name=>{
  const [d]=await Promise.all([page.waitForEvent('download'),click('save')]);
  const path=join(folder,name+'.d3.json');await d.saveAs(path);
  return {path,state:JSON.parse(await readFile(path,'utf8')).state};
};
const image=async()=>{
  await page.mouse.move(8,8);
  return page.locator('#viewport').screenshot();
};
try{
  await page.goto(pathToFileURL(resolve('index.html')).href);
  await page.setInputFiles('#open','examples/portrait.d3.json');
  await click('faceView:0');await click('toggle:hideHair');
  await page.locator('[data-do="toggle:hideHair"].active').waitFor();
  assert.equal(await page.locator('.feature-picker [data-do^="feature:"]').count(),7);
  // Change only one field per region. The canvas must change, too.
  const edits={jaw:['length',132],cheek:['fullness',78],ear:['size',138],
    eye:['gap',68],brow:['weight',204],mouth:['width',138]};
  for(const [group,[key,value]] of Object.entries(edits)){
    await click('feature:'+group);
    assert.equal(await page.locator('.features input[type=range]').count(),Object.keys(featureControls[group]).length);
    if(group==='cheek')await click('faceView:-45');
    if(group==='ear')await click('faceView:-90');
    if(group==='eye')await click('faceView:0');
    const before=await image();
    await change('features.'+group+'.'+key,value);
    assert.ok(!before.equals(await image()),group+' deformation was not rendered');
  }
  console.log('OK: all six new regions visibly change the face in the standalone editor');
  await click('feature:ear');await click('toggle:tucked');
  await click('expression:wink');await click('key');await click('seek:36');await click('begin');
  const saved=await save('custom');
  const o=saved.state.items[0];
  for(const [group,[key,value]] of Object.entries(edits))assert.equal(o.features[group][key],value);
  assert.equal(o.face.hideHair,false);assert.equal(o.face.tucked,true);
  assert.equal(o.face.eyeR,0);assert.equal(o.face.eyeL,92);
  await click('resetFeature:ear');
  assert.equal(+await field('features.ear.size').inputValue(),100);
  await click('undo');assert.equal(+await field('features.ear.size').inputValue(),138);
  await click('facePreset:soft');await click('facePreset:sharp');await click('facePreset:bold');
  await click('facePreset:normal');
  const reset=(await save('reset')).state.items[0];
  assert.deepEqual(reset.features,featureDefaults());
  assert.deepEqual(reset.face,o.face);
  await page.setInputFiles('#open',saved.path);
  await page.waitForFunction(()=>document.querySelector('[type=number][data-key="features.ear.size"]')?.value==='138');
  assert.deepEqual((await save('reload')).state.items[0],o);
  await page.setViewportSize({width:390,height:780});
  await click('right');await click('feature:eye');await change('features.eye.tilt',11);
  assert.ok(await page.locator('#properties').evaluate(p=>p.scrollWidth<=p.clientWidth+1));
  assert.deepEqual(errors,[]);
  console.log('OK: tucked hair, wink keys, per-part reset, undo, presets, reload and phone layout');
}finally{
  await browser.close();await rm(folder,{recursive:true,force:true});
}
