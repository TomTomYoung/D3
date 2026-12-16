import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mkdir,readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';

// Integration check: offline page, lossless distribution, and GLB download.
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const expectedSHA='5851b842aa03f5fad3318f618f615329fc1669976c0d876f63c8a1c00485b529';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const packed=await readFile(resolve(root,'assets/alchan-original-presenter.glb.gz'));
assert.equal(hash(gunzipSync(packed)),expectedSHA);
const browser=await chromium.launch({
  executablePath:process.env.CHROME_PATH,
  channel:process.env.CHROME_PATH?undefined:'chrome',
  headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader'],
});
const errors=[],external=[];
try{
  const context=await browser.newContext({viewport:{width:1280,height:1000},deviceScaleFactor:1,offline:true,acceptDownloads:true});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/i.test(request.url()))external.push(request.url());});
  await page.goto(pathToFileURL(resolve(root,'index.html')).href,{waitUntil:'domcontentloaded'});
  const link=page.locator('a[href="alchan-original.html"]');
  await link.waitFor({state:'visible',timeout:30000});
  await link.click();
  assert.equal(page.url(),pathToFileURL(resolve(root,'alchan-original.html')).href);
  await page.waitForFunction(()=>window.alchanOriginalStudio?.getStatus().ready,{},{timeout:60000});
  const status=await page.evaluate(()=>window.alchanOriginalStudio.getStatus());
  assert.equal(status.ready,true);
  assert.equal(status.bones,41);
  assert.ok(await page.locator('#stage').isVisible());
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#glb').click()]);
  assert.equal(download.suggestedFilename(),'alchan-original-presenter.glb');
  const downloaded=await readFile(await download.path());
  assert.equal(hash(downloaded),expectedSHA);
  assert.equal(downloaded.length,13293632);
  const apiSource=await readFile(resolve(root,'alchan-original-model.js'),'utf8');
  const urlChecks=await page.evaluate(async apiSource=>{
    const urls=[];
    const blobURL=(data,type)=>{const url=URL.createObjectURL(new Blob([data],{type}));urls.push(url);return url;};
    try{
      const api=await import(blobURL(apiSource,'text/javascript'));
      const packed=Uint8Array.from(atob(document.querySelector('#model-data').textContent.trim()),c=>c.charCodeAt(0));
      const decoded=await api.decodeOriginalAlchanBytes(blobURL(packed,'application/gzip'));
      const plain=await api.decodeOriginalAlchanBytes(blobURL(decoded,'model/gltf-binary'));
      const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      return {gzipURL:await digest(decoded),ordinaryURL:await digest(plain)};
    }finally{for(const url of urls)URL.revokeObjectURL(url);}
  },apiSource);
  assert.equal(urlChecks.gzipURL,expectedSHA);assert.equal(urlChecks.ordinaryURL,expectedSHA);
  if(process.env.ALCHAN_SCREENSHOT){
    const path=resolve(root,process.env.ALCHAN_SCREENSHOT);
    await mkdir(dirname(path),{recursive:true});await page.screenshot({path});
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  console.log(JSON.stringify({result:'passed',offline:true,link:'index.html -> alchan-original.html',status,
    downloadedGLB:{bytes:downloaded.length,sha256:hash(downloaded)},urlChecks,
    externalRequests:external,pageErrors:errors},null,2));
}finally{await browser.close();}
