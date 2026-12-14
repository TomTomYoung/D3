import {chromium} from 'playwright-core';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const folder=await mkdtemp(join(tmpdir(),'d3-test-'));
const browser=await chromium.launch({
  executablePath:process.env.CHROME_PATH,
  channel:process.env.CHROME_PATH?undefined:'chrome',
  args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader']
});
const page=await browser.newPage({viewport:{width:1280,height:768},acceptDownloads:true});
page.setDefaultTimeout(12000);
const errors=[],requests=[];
page.on('pageerror',err=>{console.error(err);errors.push(err.message);});
page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
const click=key=>page.locator('[data-do="'+key+'"]').first().click();
const save=async(fn,name)=>{
  const [download]=await Promise.all([page.waitForEvent('download'),fn()]);
  const path=join(folder,name);await download.saveAs(path);return path;
};
const json=async path=>JSON.parse(await readFile(path,'utf8'));
const exportFile=async format=>{
  await click('export');await page.selectOption('#format',format);await page.selectOption('#resolution','1024');
  return save(()=>page.click('dialog .primary'),format+(format==='json'?'.json':'.png'));
};
const drag=async (x,y,dx,dy,button='left')=>{
  await page.mouse.move(x,y);await page.mouse.down({button});await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up({button});
};
const media=(name,buffer)=>({name,mimeType:'application/octet-stream',buffer:Buffer.from(buffer)});
const bin=Buffer.from(new Float32Array([-1,0,0,1,0,0,0,1,0]).buffer);
function gltf(link){
  return {asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:36,uri:link}],
    bufferViews:[{buffer:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[-1,0,0],max:[1,1,0]}]};
}
function glb(){
  const str=JSON.stringify(gltf()),body=Buffer.from(str.padEnd(Math.ceil(str.length/4)*4));
  const start=Buffer.from(new Uint32Array([0x46546c67,2,body.length+bin.length+28,body.length,0x4e4f534a]).buffer);
  return Buffer.concat([start,body,Buffer.from(new Uint32Array([bin.length,0x004e4942]).buffer),bin]);
}
try{
  await page.goto(pathToFileURL(resolve('index.html')).href);
  await page.waitForSelector('#joint');assert.equal(await page.locator('#joint option').count(),52);
  assert.equal(await page.locator('.tile img').count(),8);
  const points=await json(await exportFile('json'));
  assert.equal(points.figures.length,1);assert.equal(points.width,1024);
  const stage=await page.locator('#viewport').boundingBox();
  const wrist=points.figures[0].points.Rhand.xy;
  await drag(stage.x+stage.width*wrist[0]/points.width,stage.y+stage.height*wrist[1]/points.height,25,-28);
  assert.equal(await page.inputValue('#joint'),'Rhand');
  const moved=await json(await exportFile('json'));
  assert.notDeepEqual(moved.figures[0].points.Relbow.xyz,points.figures[0].points.Relbow.xyz);
  await click('undo');assert.deepEqual((await json(await exportFile('json'))).figures,points.figures);
  console.log('OK: local launch, thumbnails, IK, undo, coordinate export');
  await click('preset:stand');await page.selectOption('#joint','L12');
  const z='input[type=number][data-key="angles.2"]';
  await page.fill(z,'-57');await page.locator(z).blur();
  assert.equal(await page.inputValue(z),'-57');
  await click('mirror');assert.equal(await page.inputValue('#joint'),'R12');assert.equal(await page.inputValue(z),'57');
  await click('undo');await click('redo');await click('hand:L');await click('grip:ピース');
  await click('add');assert.equal(await page.locator('.layer').count(),2);
  await click('visible:2');await click('select:1');await click('tab:body');
  await page.fill('input[type=number][data-key="shape.head"]','110');await page.locator('input[type=number][data-key="shape.head"]').blur();
  await click('tab:camera');await click('projection:o');await page.selectOption('#frame','3:4');await click('toggle:thirds');
  await drag(stage.x+85,stage.y+250,68,-19);await drag(stage.x+100,stage.y+135,12,10,'right');
  console.log('OK: pose presets, finger control, mirror, redo, layers, shape, camera');
  const models=[
    [media('test.obj','mtllib gray.mtl\nv 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl gray\nf 1 2 3\n'),media('gray.mtl','newmtl gray\nKd 0.4 0.4 0.4\n')],
    [media('test.glb',glb())],
    [media('test.gltf',JSON.stringify(gltf('mesh.bin'))),media('mesh.bin',bin)]
  ];
  for(const files of models){
    await page.setInputFiles('#import',files);
    await page.locator('.layer.active').getByText(files[0].name,{exact:true}).waitFor();
  }
  assert.equal(await page.locator('.layer').count(),5);
  const path=await save(()=>click('save'),'pose.d3.json'),project=await json(path);
  assert.equal(project.sources.length,3);assert.equal(project.state.items[0].shape.head,1.1);
  assert.equal(project.state.view.ortho,true);
  await page.reload();await page.setInputFiles('#open',path);
  await page.locator('.layer.active').getByText('test.gltf',{exact:true}).waitFor();
  const savedAgain=await json(await save(()=>click('save'),'reopened.d3.json'));
  assert.deepEqual(savedAgain,project);
  console.log('OK: OBJ + MTL, GLB, glTF + BIN, project round trip');
  for(const format of ['scene','transparent','ink','skeleton']){
    const png=await readFile(await exportFile(format));
    assert.equal(png.readUInt32BE(16),768);assert.equal(png.readUInt32BE(20),1024);
    const [r,g,b,a,ink]=await page.evaluate(async str=>{
      const img=new Image();img.src='data:image/png;base64,'+str;await img.decode();
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
      const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
      const p=ctx.getImageData(0,0,img.width,img.height).data;
      let n=0;
      for(let i=0;i<p.length;i+=4)if(p[i+3]&&p[i]!==p[0])n++;
      return [...p.slice(0,4),n];
    },png.toString('base64'));
    assert.ok(ink>500,format+' has image content');
    if(format==='transparent'||format==='ink')assert.equal(a,0);
    if(format==='skeleton')assert.deepEqual([r,g,b,a],[0,0,0,255]);
  }
  assert.equal((await json(await exportFile('json'))).figures.length,1);
  console.log('OK: cropped PNGs, transparency, skeleton, hidden layer exclusion');
  await page.setViewportSize({width:390,height:844});await click('left');await click('select:1');await click('right');
  await page.waitForSelector('#right.show');await click('tab:camera');
  await page.setViewportSize({width:1280,height:768});
  await page.goto(pathToFileURL(resolve('index.html')).href+'?example=reach&fov=90');
  await page.waitForSelector('#camera-size');
  const metrics=()=>page.locator('#camera-size').innerText();
  assert.match(await metrics(),/高さ 200 cm.*距離 100 cm/);
  assert.equal(await page.inputValue('#frame'),'4:3');
  const shot=await json(await exportFile('json'));
  const points3D=shot.figures[0].points;
  assert.ok(Math.abs(points3D.R20.xyz[2]-points3D.Reye.xyz[2]-50)<.01);
  await click('lens:30');assert.match(await metrics(),/距離 373.2 cm/);
  await click('undo');assert.match(await metrics(),/距離 100 cm/);
  await page.setViewportSize({width:390,height:844});
  await click('right');await page.waitForSelector('#right.show');
  await click('toggle:lockFrame');
  assert.doesNotMatch(await metrics(),/高さ 200 cm/);
  await click('toggle:lockFrame');
  assert.match(await metrics(),/高さ 200 cm.*距離 100 cm/);
  await click('right');
  const phone=await json(await exportFile('json'));
  assert.deepEqual(phone.figures,shot.figures);
  assert.deepEqual(phone.camera.position,shot.camera.position);
  console.log('OK: open study, lens presets, undo, panel lock and identical desktop/mobile keypoint exports');
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log('OK: narrow-screen panels, zero network requests and page errors');
}finally{
  await browser.close();await rm(folder,{recursive:true,force:true});
}
