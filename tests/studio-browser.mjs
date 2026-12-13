import {chromium} from 'playwright-core';
import {readFile,mkdtemp,rm,copyFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const folder=await mkdtemp(join(tmpdir(),'d3-studio-'));
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
  channel:process.env.CHROME_PATH?undefined:'chrome',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:.6,acceptDownloads:true});
page.setDefaultTimeout(45000);
const errors=[];
page.on('pageerror',e=>{console.error(e);errors.push(e.message);});
const click=k=>page.locator('[data-do="'+k+'"]').first().click();
const save=async(k,name)=>{
  const [d]=await Promise.all([page.waitForEvent('download',{timeout:240000}),click(k)]);
  const path=join(folder,name);await d.saveAs(path);return path;
};
const frame=async n=>page.locator('#scrub').evaluate((el,n)=>{
  el.value=n;
  for(const name of ['input','change'])el.dispatchEvent(new Event(name,{bubbles:true}));
},n);
try{
  await page.goto(pathToFileURL(resolve('index.html')).href);
  await click('preset:stand');await click('tab:body');await click('sex:female');
  await click('build:slender');await click('set:classroom');
  await click('tab:wear');await click('wear:uniform');
  await click('studio');await click('expression:smile');
  await page.fill('#duration','2');await page.locator('#duration').blur();
  await click('key');await frame(48);await click('expression:wink');
  const pad=await page.locator('[data-pad=head]').boundingBox();
  await page.mouse.click(pad.x+pad.width*.7,pad.y+pad.height*.45);
  await click('key');assert.equal(await page.locator('.mark').count(),2);
  await frame(24);assert.equal(await page.inputValue('[type=number][data-key="face.eyeR"]'),'39');
  console.log('OK: body, wardrobe, classroom, expressions, head pad, two timed keys, interpolation');
  const file=await save('save','studio.d3.json');
  const saved=JSON.parse(await readFile(file,'utf8'));
  assert.equal(saved.state.items[0].sex,'female');
  assert.equal(saved.state.items[0].build,'slender');
  assert.equal(saved.state.items[0].outfit.bottom,'skirt');
  assert.equal(saved.state.items[1].layout,'classroom');
  assert.equal(saved.state.studio.keys.length,2);
  await click('set:room');await page.getByText('部屋',{exact:true}).last().waitFor();
  await page.setInputFiles('#open',file);
  await page.locator('.layer').getByText('学校の教室',{exact:true}).waitFor();
  await frame(0);await click('play');await page.waitForFunction(()=>+document.querySelector('#scrub').value>0);
  await click('play');
  console.log('OK: room, saved scene, playback and pause');
  const webm=await save('record','test.webm');
  const bytes=await readFile(webm);
  assert.equal(bytes.readUInt32BE(),0x1a45dfa3);assert.ok(bytes.length>1024);
  if(process.env.WEBM_TEST_FILE)await copyFile(webm,process.env.WEBM_TEST_FILE);
  const duration=await page.evaluate(async data=>{
    const video=document.createElement('video');
    video.src='data:video/webm;base64,'+data;video.muted=true;
    await video.play();
    await new Promise((ok,bad)=>{video.onended=ok;video.onerror=bad;});
    return video.duration;
  },bytes.toString('base64'));
  assert.ok(Math.abs(duration-2)<.09,'decoded duration '+duration);
  await page.locator('body:not(.recording)').waitFor();
  await click('begin');await click('unkey');assert.equal(await page.locator('.mark').count(),1);
  await click('undo');assert.equal(await page.locator('.mark').count(),2);
  assert.deepEqual(errors,[]);
  console.log('OK: WebM recording ('+bytes.length+' bytes), delete and restore key');
}finally{await browser.close();await rm(folder,{recursive:true,force:true});}
