import { readFile, writeFile } from 'node:fs/promises';
import {build} from 'esbuild';
const js = await build({ entryPoints:['src/entry.js'], bundle:true, minify:true, write:false, target:'es2020', legalComments:'inline' });
const get = path=>readFile(path,'utf8');
const licenses = await Promise.all(['three/LICENSE','lucide/LICENSE','webm-muxer/LICENSE'].map(file=>get('node_modules/'+file)));
const css=await get("src/style.css");
const template=await get('src/template.html');
const page=template.replace('/*CSS*/',()=>css).replace('/*JS*/',()=>js.outputFiles[0].text.replace(/<\/script/gi,'<\\/script'));
await writeFile('index.html',page+'\n<!--\n'+licenses.join('\n')+'\n-->\n');
// The video presenter and editor import the same character implementation.
await build({entryPoints:['src/alchan.js'],bundle:true,minify:true,format:'esm',
  outfile:'alchan-model.js',target:'es2020',legalComments:'inline'});
