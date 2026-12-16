import { readFile, writeFile } from 'node:fs/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {build} from 'esbuild';
const js = await build({ entryPoints:['src/entry.js'], bundle:true, minify:true, write:false, target:'es2020', legalComments:'inline' });
const get = path=>readFile(path,'utf8');
const licenses = await Promise.all(['three/LICENSE','lucide/LICENSE','webm-muxer/LICENSE'].map(file=>get('node_modules/'+file)));
const css=await get("src/style.css");
const template=await get('src/template.html');
const page=template.replace('/*CSS*/',()=>css).replace('/*JS*/',()=>js.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
await writeFile('index.html',page+'\n<!--\n'+licenses.join('\n')+'\n-->\n');
// Keep the first D3 implementation available for preserved Ponkotsu 1 scenes.
await build({entryPoints:['src/alchan.js'],bundle:true,minify:true,format:'esm',
  outfile:'alchan-model.js',target:'es2020',legalComments:'inline'});

// The new original presenter has its own studio and API. The standalone
// page embeds the actual rigged model, its textures, and the reference.
const original='src/originalAlchan/';
const modelPath='assets/alchan-original-presenter.glb';
const gzipPath=modelPath+'.gz';
let model;
try{
  const original=await readFile(modelPath);
  model=gzipSync(original,{level:9});
  await writeFile(gzipPath,model);
}catch(error){
  if(error.code!=='ENOENT')throw error;
  model=await readFile(gzipPath);
}
const decoded=gunzipSync(model);
if(decoded.length<12||decoded.toString('ascii',0,4)!=='glTF'||decoded.readUInt32LE(4)!==2||decoded.readUInt32LE(8)!==decoded.length){
  throw Error('The compressed Alchan asset must contain a complete GLB 2 model.');
}
const [reference,studioTemplate]=await Promise.all([
  readFile('assets/alchan-standard-left.webp'),
  get(original+'studio.template.html'),
]);
const studio=await build({entryPoints:[original+'studio.js'],bundle:true,minify:true,
  format:'iife',write:false,target:'es2022',legalComments:'inline'});
let originalPage=studioTemplate;
for(const [token,value] of Object.entries({
  '__MODEL_BASE64__':model.toString('base64'),
  '__REFERENCE_DATA_URI__':'data:image/webp;base64,'+reference.toString('base64'),
  '__APP_BUNDLE__':studio.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'),
})){
  if(originalPage.split(token).length!==2)throw Error('Expected one studio token: '+token);
  originalPage=originalPage.replace(token,()=>value);
}
await writeFile('alchan-original.html',originalPage+'\n<!-- Three.js\n'+licenses[0]+'\n-->\n');
await build({entryPoints:[original+'runtime.js'],bundle:true,minify:true,format:'esm',
  outfile:'alchan-original-model.js',target:'es2022',legalComments:'inline',
  footer:{js:'/* Three.js\n'+licenses[0]+'\n*/'},
});
console.log('Built D3, preserved Ponkotsu 1 API, and the original Alchan studio/API.');
