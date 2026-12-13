import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {initialState,projectFile,readProject} from '../src/files.js';
import {seek,setKey,motionAt} from '../src/studio.js';
import {dimensions,sexes,builds,sets,outfit} from '../src/wardrobe.js';
import {createRig,newDoll,preset} from '../src/rig.js';

test('all 18 proportions are distinct and preserve the pose',()=>{
  const seen=new Set();
  for(const sex in sexes)for(const build in builds){
    const item=newDoll(1);
    Object.assign(item,{sex,build,shape:dimensions(sex,build)});
    seen.add(JSON.stringify(item.shape));
    const rig=createRig(item);
    assert.equal(Object.keys(rig.nodes).length,52);
    assert.ok(new T.Box3().setFromObject(rig.root,true).max.y>100);
    assert.deepEqual(item.angles,preset('run'));rig.dispose();
  }
  assert.equal(seen.size,18);
});
for(const key in sets)test('outfit stays attached when sitting or running / '+key,()=>{
  const item=newDoll(1,'stand');item.outfit=outfit(key);
  const rig=createRig(item);
  for(const pose of ['stand','sit','run','wave']){
    item.angles=preset(pose);rig.sync();
    for(const part of rig.parts){
      assert.ok(part.parent);
      if(!part.frustumCulled){
        assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
        assert.ok(part.geometry.attributes.normal.array.every(Number.isFinite));
      }
    }
    const floor=rig.soles.map(o=>new T.Box3().setFromObject(o,true).min.y);
    assert.ok(Math.abs(Math.min(...floor))<1e-5);
  }
  rig.dispose();
});
test('keys capture independent characters and camera and allow updates',()=>{
  const state=initialState(),a=state.items[0],b=newDoll(2);
  state.items.push(b);
  a.angles.head[0]=0;a.face.mouth=0;state.view.yaw=170;setKey(state);
  state.studio.frame=48;
  a.angles.head[0]=20;a.face.mouth=80;state.view.yaw=-170;b.pos[1]=30;
  setKey(state);setKey(state);
  assert.equal(state.studio.keys.length,2);
  seek(state,24);
  assert.equal(a.angles.head[0],10);assert.equal(a.face.mouth,40);assert.equal(b.pos[1],15);
  assert.equal(Math.abs(state.view.yaw),180);
  seek(state,72);assert.equal(a.face.mouth,80);
  seek(state,0);assert.equal(b.pos[1],0);
  assert.ok(motionAt({...state.studio,frame:30}).blink>.95);
});
test('project v2 embeds built-in settings without copying meshes',async()=>{
  const state=initialState();state.studio.enabled=true;
  const o=state.items[0];o.outfit=outfit('uniform');o.face.enabled=true;o.sex='female';
  state.items.push({id:2,type:'set',layout:'classroom',name:'学校の教室',size:1,visible:true,pos:[0,0,0],rot:[0,0,0]});
  setKey(state);const p=await projectFile(state,new Map());
  assert.equal(p.sources.length,0);
  assert.deepEqual((await readProject(new Blob([JSON.stringify(p)]))).state,state);
  p.state.studio.keys[0].actors[0].angles.head=[5];
  await assert.rejects(readProject(new Blob([JSON.stringify(p)])));
});
test('v1 scene loads as uncostumed mannequin with timeline off',async()=>{
  const state=initialState();delete state.studio;
  for(const k of ['sex','build','outfit','face'])delete state.items[0][k];
  const legacy=JSON.stringify({state,sources:[],version:1,format:'D3-PoseStudio'});
  const result=await readProject(new Blob([legacy]));
  assert.deepEqual(result.state,initialState());
});
