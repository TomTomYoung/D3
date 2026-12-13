import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {applyFacePreset,facePresets,featureControls,featureDefaults,validFeatures,noseDefaults} from '../src/features.js';
import {newDoll,createRig} from '../src/rig.js';
import {setModel} from '../src/manga.js';
import {sculptFace} from '../src/sculpt.js';
import {expression} from '../src/portrait.js';
import {keypoints} from '../src/export.js';
import {initialState,projectFile,readProject} from '../src/files.js';
import {seek,setKey} from '../src/studio.js';

const actor=(style='anime')=>{
  const o=newDoll(1,'stand');setModel(o,style);return o;
};
const saveLoad=async st=>readProject(new Blob([JSON.stringify(await projectFile(st,new Map()))]));
const finite=g=>{
  for(const key of ['position','normal'])assert.ok(g.attributes[key].array.every(Number.isFinite),key);
  assert.ok(Number.isFinite(g.boundingSphere.radius));
};
const v=(mesh,i)=>new Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i);

test('jaw, cheek, socket, brow and lip controls actually sculpt the same head and reset exactly',()=>{
  const o=actor(),f=sculptFace(o),p=f.geometry.attributes.position;
  const start=p.array.slice(),atlas=f.geometry.attributes.uv.array.slice();
  const groups={
    jaw:['length','width','depth','angle','round'],cheek:['width','height','fullness'],
    eye:['width','height','gap','level','tilt','depth'],brow:['width','gap','level','tilt','arch'],
    mouth:['width','level','depth','curve','thickness']
  };
  for(const [group,keys] of Object.entries(groups))for(const name of keys){
    const [,min,max]=featureControls[group][name];
    for(const value of [min,max]){
      o.features[group][name]=value;assert.ok(f.sync());
      assert.ok(p.array.some((x,i)=>Math.abs(x-start[i])>.001),group+'.'+name);
    }
    o.features=featureDefaults();assert.ok(f.sync());
  }
  assert.deepEqual(p.array,start);assert.deepEqual(f.geometry.attributes.uv.array,atlas);
  assert.equal(f.sync(),false);f.geometry.dispose();
});

test('ear mesh has mirrored cartilage and all seven adjustments affect geometry',()=>{
  const o=actor('manga'),r=createRig(o);
  const [right,left]=['R','L'].map(side=>r.parts.find(m=>m.userData.ear===side));
  const initial=left.geometry.attributes.position.array.slice();
  for(const [name,[,min,max,normal]] of Object.entries(featureControls.ear)){
    for(const value of [min,max]){
      o.features.ear[name]=value;r.sync();
      assert.ok(initial.some((x,i)=>Math.abs(x-left.geometry.attributes.position.array[i])>.001),name);
      for(let i=0;i<left.geometry.attributes.position.count;i+=13){
        const point=v(right,i);point.x*=-1;
        assert.ok(point.distanceTo(v(left,i))<1e-5,name);
      }
    }
    o.features.ear[name]=normal;
  }
  r.sync();assert.deepEqual(left.geometry.attributes.position.array,initial);
  const version=left.geometry.attributes.position.version;
  Object.assign(o.face,expression('angry'));r.sync({blink:.3,talk:.45});
  assert.equal(left.geometry.attributes.position.version,version);
  let disposed=0;
  for(const m of [left,right])m.geometry.addEventListener('dispose',()=>disposed++);
  r.dispose();assert.equal(disposed,2);
});

test('eye and ear keypoints track head space positions and ear bases follow cheek width',()=>{
  const o=actor();o.angles.head=[-13,21,30];o.size=1.51;o.pos=[8,20,-12];
  const r=createRig(o),head=r.nodes.head;
  const local=()=>Object.fromEntries(Object.entries(keypoints(r)).filter(([id])=>/eye|ear|nose/.test(id))
    .map(([id,point])=>[id,head.worldToLocal(point)]));
  const a=local();
  Object.assign(o.features.eye,{gap:90,level:-85});o.features.cheek.width=110;r.sync();
  const b=local();
  assert.ok(b.Leye.x>a.Leye.x+.36&&b.Reye.x<a.Reye.x-.36);
  assert.ok(b.Leye.y<a.Leye.y-.6&&b.Lear.x>a.Lear.x+.35);
  Object.assign(o.features.ear,{height:70,depth:-55});r.sync();
  const c=local();
  assert.ok(c.Rear.z<b.Rear.z-.8&&c.Lear.y>b.Lear.y+.7);
  for(const id of ['Reye','Leye','Rear','Lear','nose'])assert.ok(c[id].distanceTo(r.facePoints[id])<1e-5);
  assert.ok(b.Leye.distanceTo(c.Leye)<1e-6);
  assert.equal(Object.keys(keypoints(r)).length,67);r.dispose();
});

test('extreme combinations and all presets keep finite, symmetric meshes in each illustrated style',()=>{
  for(const style of ['anime','manga','mini']){
    const o=actor(style);o.face.enabled=false;
    const r=createRig(o),sculpt=r.parts.find(m=>m.userData.sculpt);
    const verify=()=>{
      r.sync();finite(sculpt.geometry);
      for(const m of r.parts.filter(m=>m.userData.ear||m.geometry.type==='TubeGeometry')){
        if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere();finite(m.geometry);
      }
      const {Reye,Leye,Rear,Lear}=r.facePoints;
      for(const [a,b] of [[Reye,Leye],[Rear,Lear]])assert.ok(a.x===-b.x&&a.y===b.y&&a.z===b.z);
    };
    for(const key of Object.keys(facePresets)){applyFacePreset(o,key);verify();}
    for(const k of [1,2]){
      for(const [group,defs] of Object.entries(featureControls)){
        for(const [name,spec] of Object.entries(defs))o.features[group][name]=spec[k];
      }
      verify();
    }
    r.dispose();
  }
});

test('studio expression keys, classic style, file round trip and independent copies preserve identity',async()=>{
  const st=initialState(),o=actor('mini');st.items=[o];o.face.tucked=true;
  Object.assign(o.face,expression('wink'));setKey(st);
  st.studio.frame=24;Object.assign(o.face,expression('smile'));setKey(st);
  const original=structuredClone(o.face);
  applyFacePreset(o,'sharp');assert.deepEqual(o.face,original);
  const shape=structuredClone(o.features);setModel(o,'classic');setModel(o,'mini');
  assert.deepEqual(o.features,shape);
  const second=structuredClone(o);second.id=2;st.items.push(second);applyFacePreset(second,'normal');
  assert.deepEqual(second.features,featureDefaults());assert.deepEqual(second.nose,noseDefaults());
  const {state}=await saveLoad(st);
  for(const frame of [0,12,24]){
    seek(state,frame);
    assert.deepEqual(state.items[0].features,shape);
    assert.equal(state.items[0].face.tucked,true);
    assert.equal(state.items[0].face.eyeR,78*frame/24);
    assert.deepEqual(state.items[1].features,featureDefaults());
  }
});

test('prior projects receive defaults, missing and out-of-range fields are rejected',async()=>{
  const st=initialState(),o=st.items[0];setModel(o,'anime');
  delete o.features;delete o.face.hideHair;delete o.face.tucked;
  const fresh=(await saveLoad(st)).state.items[0];
  assert.deepEqual(fresh.features,featureDefaults());assert.equal(fresh.face.hideHair,false);assert.equal(fresh.face.tucked,false);
  for(const [group,defs] of Object.entries(featureControls))for(const [name,[,min,max]] of Object.entries(defs)){
    const shape=featureDefaults();
    for(const bad of [NaN,null,undefined,max+1,min-1,'40']){
      shape[group][name]=bad;assert.equal(validFeatures(shape),false);
    }
  }
  o.features={};await assert.rejects(()=>saveLoad(st));
  o.features=featureDefaults();o.face.tucked=1;await assert.rejects(()=>saveLoad(st));
});

test('the comparison project animates the same expression on four distinct designs',async()=>{
  const {readFile}=await import('node:fs/promises');
  const bytes=await readFile(new URL('../examples/faces.d3.json',import.meta.url));
  const {state}=await readProject(new Blob([bytes]));
  assert.equal(state.items.length,4);
  const before=state.items.map(o=>JSON.stringify(o.features));
  assert.equal(new Set(before).size,4);
  for(const [at,key] of [[0,'normal'],[48,'smile'],[96,'wink'],[144,'angry'],[192,'normal']]){
    seek(state,at);
    for(const [i,o] of state.items.entries()){
      assert.equal(JSON.stringify(o.features),before[i]);
      for(const [property,value] of Object.entries(expression(key)))assert.equal(o.face[property],value);
    }
  }
});
