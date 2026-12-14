import {featureDefaults,validFeatures,noseControls,noseDefaults} from './features.js';
import {models} from './manga.js';
import {handDefaults} from './hands.js';
import {studioDefaults,fps} from './studio.js';
import {faceDefaults,faceChannels} from './portrait.js';
import {sexes,builds,tops,bottoms,outfit} from './wardrobe.js';
import {sets3D} from './interiors.js';
import * as T from 'three';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {MTLLoader} from 'three/addons/loaders/MTLLoader.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {joints,newDoll} from './rig.js';
import {defaultView} from './viewport.js';

export const initialState=()=>({studio:studioDefaults(),name:'無題のシーン',items:[newDoll(1)],selected:1,view:defaultView(),limit:true,shadow:true,light:-38,grid:true,points:false,thirds:false});
export function download(blob,name){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=name;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
export const saveJson=(obj,name)=>download(new Blob([JSON.stringify(obj)],{type:'application/json'}),name+'.json');
function data(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(file);
  });
}
const base=path=>decodeURIComponent(path).split(/[\\/]/).pop().toLowerCase();
export async function loadAsset(files){
  const main=files.filter(f=>/\.(obj|glb|gltf)$/i.test(f.name));
  if(main.length!==1)throw Error('GLB、glTF、OBJ のいずれか1点と、その関連ファイルを一緒に選択してください。');
  const source=main[0],obj=/\.obj$/i.test(source.name);
  const manager=new T.LoadingManager(),urls=new Map(),used=new Set([source]);
  const map=new Map(files.map(f=>[f.name.toLowerCase(),f]));
  let missing='';
  manager.setURLModifier(url=>{
    if(/^(blob:|data:)/i.test(url))return url;
    const file=map.get(base(url));
    if(!file){
      missing=base(url);throw Error('関連ファイルがありません。'+missing);
    }
    if(!urls.has(file))urls.set(file,URL.createObjectURL(file));
    used.add(file);return urls.get(file);
  });
  try{
    let model;
    if(obj){
      const loader=new OBJLoader(manager),mtl=files.find(f=>/\.mtl$/i.test(f.name));
      if(mtl){
        used.add(mtl);
        const materials=new MTLLoader(manager).parse(await mtl.text(),'');
        let finished;
        const loaded=new Promise(resolve=>{finished=resolve;});
        let pending=false;
        manager.onStart=()=>{pending=true;};manager.onLoad=finished;
        manager.onError=()=>{missing='画像の読み込みに失敗しました';};
        materials.preload();loader.setMaterials(materials);
        model=loader.parse(await source.text());
        if(pending)await loaded;
      }else model=loader.parse(await source.text());
    }else{
      const gltf=await new GLTFLoader(manager).parseAsync(await source.arrayBuffer(),'');
      model=gltf.scene;
    }
    if(missing)throw Error('画像または関連ファイルを確認してください。'+missing);
    const bounds=new T.Box3().setFromObject(model,true),center=bounds.getCenter(new T.Vector3());
    const max=bounds.getSize(new T.Vector3()).length();
    if(!Number.isFinite(max)||max<1e-8)throw Error('有効な形状が見つかりません。');
    // Keep the source intact. Place the floor at zero and scale the import
    // to a useful initial size independent of the author's source units.
    const anchor=new T.Group(),container=new T.Group();
    model.position.sub(new T.Vector3(center.x,bounds.min.y,center.z));
    anchor.add(model);anchor.scale.setScalar(390/max);container.add(anchor);
    container.traverse(node=>{if(node.isLight)node.visible=false;});
    return {model:container,name:source.name,files:[...used]};
  }finally{
    urls.forEach(u=>URL.revokeObjectURL(u));
  }
}
export async function projectFile(state,assets){
  const referenced=new Set(state.items.filter(o=>o.type==='background').map(o=>o.asset));
  const sources=[];
  for(const id of referenced){
    const files=[];
    for(const file of assets.get(id).files)files.push({name:file.name,data:await data(file)});
    sources.push({id,files});
  }
  return {format:'D3-PoseStudio',version:2,state,sources};
}
function upgrade(st){
  st.studio??=studioDefaults();
  // Projects saved before the panel lock used a crop of the entire viewport.
  if(st.view && typeof st.view==='object' && st.view.lockFrame===undefined)
    st.view.lockFrame=st.view.frame==='free';
  for(const item of st.items)if(item.type==='doll'){
    item.nose??=noseDefaults();item.features??=featureDefaults();
    item.model??='classic';item.hands??=handDefaults();item.hands.digits??=handDefaults().digits;item.handOnly??=null;
    item.face??=faceDefaults();item.face.hideHair??=false;item.face.tucked??=false;
    item.sex??='neutral';item.build??='regular';item.outfit??=outfit();
  }
}
function validate(st){
  const num=Number.isFinite,triple=a=>Array.isArray(a)&&a.length===3&&a.every(num);
  const string=v=>typeof v==='string';
  if(!st||!string(st.name)||!Array.isArray(st.items)||!st.view||!triple(st.view.target))return false;
  const v=st.view;
  if(typeof v.lockFrame!=='boolean'||!['free','1:1','4:3','16:9','128:91','3:4','9:16','91:128'].includes(v.frame)||
    ![st.light,v.span,v.fov,v.yaw,v.pitch,v.roll].every(num)||v.span<=0||v.fov<=0||v.fov>=180)return false;
  const ids=new Set();
  for(const o of st.items){
    if(!Number.isSafeInteger(o.id)||ids.has(o.id)||!string(o.name)||!triple(o.pos)||!num(o.size)||o.size<=0)return false;
    ids.add(o.id);
    if(o.type==='doll'){
      if(!/^#[0-9a-f]{6}$/i.test(o.color)||!o.shape||!o.angles)return false;
      if(!Object.keys(newDoll(0).shape).every(k=>num(o.shape[k])&&o.shape[k]>0))return false;
      if(!Object.keys(joints).every(k=>triple(o.angles[k]))||Object.keys(o.angles).length!==Object.keys(joints).length)return false;
      const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
      const f=o.face,d=o.outfit;
      if(!validFeatures(o.features)||typeof f.hideHair!=='boolean'||typeof f.tucked!=='boolean')return false;
      if(!Object.entries(noseControls).every(([k,[,lo,hi]])=>num(o.nose[k])&&o.nose[k]>=lo&&o.nose[k]<=hi))return false;
      if(!Object.hasOwn(models,o.model)||![null,'R','L'].includes(o.handOnly))return false;
      if(!['size','length','width','girth'].every(k=>num(o.hands[k])&&o.hands[k]>.1&&o.hands[k]<5)||
        !num(o.hands.nail)||o.hands.nail<0||o.hands.nail>1.5)return false;
      if(typeof o.hands.detail!=='boolean'||typeof o.hands.creases!=='boolean'||o.handOnly&&!o.hands.detail)return false;
      if(!Array.isArray(o.hands.digits)||o.hands.digits.length!==5||
        !o.hands.digits.every(d=>['length','girth'].every(k=>num(d?.[k])&&d[k]>=.75&&d[k]<=1.25)))return false;
      if(o.normalLook&&!color(o.normalLook.color))return false;
      if(!Object.hasOwn(sexes,o.sex)||!Object.hasOwn(builds,o.build)||!Object.hasOwn(tops,d.top)||!Object.hasOwn(bottoms,d.bottom)||
        !['none','short','bob','long'].includes(f.hair)||![d.fabric,d.trousers,d.leather,d.accent,f.hairColor,f.iris].every(color)||
        !Object.keys(faceChannels).every(k=>num(f[k])))return false;
    }else if(o.type==='set'){
      if(!Object.hasOwn(sets3D,o.layout)||!triple(o.rot))return false;
    }else if(o.type!=='background'||!triple(o.rot)||!string(o.asset))return false;
  }
  if(v.hand){
    const o=st.items.find(o=>o.id===v.hand.id);
    if(!o?.angles||o.id!==st.selected||!['R','L'].includes(v.hand.side)||o.handOnly&&o.handOnly!==v.hand.side)return false;
  }
  const t=st.studio;
  if(!num(t.frame)||!Number.isInteger(t.seconds)||t.seconds<1||t.seconds>60||!Array.isArray(t.keys)||t.frame<0||t.frame>fps*t.seconds)return false;
  let last=-1;
  for(const key of t.keys){
    if(!Number.isInteger(key.at)||key.at<=last||key.at>fps*t.seconds||!Array.isArray(key.actors))return false;
    last=key.at;
    if(!triple(key.view?.target)||!['yaw','pitch','roll','fov','span'].every(k=>num(key.view[k]))||key.view.span<=0)return false;
    for(const a of key.actors){
      if(!Number.isSafeInteger(a.id)||!num(a.size)||a.size<=0||!triple(a.pos)||!Object.keys(joints).every(k=>triple(a.angles?.[k]))||
        !Object.keys(faceChannels).every(k=>num(a.face?.[k])))return false;
    }
  }
  return !ids.size||ids.has(st.selected);
}
export async function readProject(file){
  const p=JSON.parse(await file.text());
  if(p.state&&Array.isArray(p.state.items))upgrade(p.state);
  if(p.format!=='D3-PoseStudio'||![1,2].includes(p.version)||!validate(p.state)||!Array.isArray(p.sources))throw Error('D3 の編集用プロジェクトを選択してください。');
  const assets=new Map();
  for(const {id,files} of p.sources){
    const raw=files.map(f=>{
      const parts=/^data:([\w.+/-]*);base64,([\w+/=]*)$/.exec(f.data);
      if(!parts)throw Error('背景のデータが破損しています。');
      return new File([Uint8Array.from(atob(parts[2]),c=>c.charCodeAt(0))],f.name,{type:parts[1]});
    });
    assets.set(id,await loadAsset(raw));
  }
  if(p.state.items.some(o=>o.type==='background'&&!assets.has(o.asset)))throw Error('背景が含まれていません。');
  return {state:p.state,assets};
}
export function disposeAsset(asset){
  const seen=new Set();
  asset.model.traverse(obj=>{
    if(obj.geometry)obj.geometry.dispose();
    for(const mat of [obj.material].flat()){
      if(!mat||seen.has(mat))continue;
      seen.add(mat);
      for(const param of Object.values(mat))if(param?.isTexture)param.dispose();
      mat.dispose();
    }
  });
}
