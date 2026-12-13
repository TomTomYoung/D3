import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {OrthographicCamera,Vector3} from 'three';
import {createRig,newDoll} from '../src/rig.js';
import {setModel} from '../src/manga.js';
import {focusFace,noseControls,noseDefaults,sculptFace} from '../src/sculpt.js';
import {cropRect,defaultView,setCamera} from '../src/viewport.js';
import {initialState,projectFile,readProject} from '../src/files.js';
import {keypoints} from '../src/export.js';
import {seek} from '../src/studio.js';

function actor(model='anime'){
  const o=newDoll(1,'stand');
  setModel(o,model);
  return o;
}
const vertex=(p,i)=>new Vector3().fromBufferAttribute(p,i);
function nearest(p,x,y){
  let index=-1,min=Infinity;
  for(let i=0;i<p.count;i++){
    if(p.getZ(i)<0)continue;
    const score=(p.getX(i)-x)**2+(p.getY(i)-y)**2;
    if(score<min){index=i;min=score;}
  }
  return index;
}

test('the three styles have distinct nose profiles with a real apex on the contiguous face',()=>{
  const depths={};
  for(const style of ['anime','manga','mini']){
    const f=sculptFace(actor(style)),p=f.geometry.attributes.position;
    const index=nearest(p,0,f.tip.y);
    assert.ok(vertex(p,index).distanceTo(f.tip)<1e-5);
    assert.ok(f.geometry.index.array.includes(index));
    assert.ok(f.tip.z>p.getZ(nearest(p,0,3))+.95);
    assert.ok(f.tip.z>p.getZ(nearest(p,1.8,f.tip.y))+1);
    assert.ok(f.tip.z>p.getZ(nearest(p,0,8))+.85);
    assert.ok(f.geometry.attributes.normal.getZ(index)>.98);
    depths[style]=f.tip.z;
    f.geometry.dispose();
  }
  assert.ok(depths.manga>depths.anime&&depths.anime>depths.mini);
});

test('nose controls move the bridge, tip and sides independently and leave expression UVs fixed',()=>{
  const o=actor(),f=sculptFace(o);
  const {position:p,uv}=f.geometry.attributes;
  const before=p.array.slice(),atlas=uv.array.slice(),start=f.tip.clone();
  const side=nearest(p,.81,start.y),bridge=nearest(p,0,start.y+2.4);
  const refresh=changes=>{o.nose={...noseDefaults(),...changes};assert.ok(f.sync());};
  assert.equal(f.sync(),false);
  refresh({height:140});assert.ok(f.tip.z>start.z+.6);
  refresh({width:143});assert.ok(p.getZ(side)>before[3*side+2]+.28);
  refresh({bridge:150});assert.ok(p.getZ(bridge)>before[3*bridge+2]+.1);
  assert.ok(f.tip.distanceTo(start)<1e-5);
  refresh({tip:100});assert.ok(f.tip.y>start.y+.55);
  refresh({tip:-100});assert.ok(f.tip.y<start.y-.55);
  for(const y of [2.5,14]){const i=nearest(p,0,y);assert.equal(p.getZ(i),before[i*3+2]);}
  assert.deepEqual(uv.array,atlas);
  refresh({});assert.deepEqual(p.array,before);
  const version=p.version;assert.equal(f.sync(),false);assert.equal(p.version,version);
  f.geometry.dispose();
});

test('the tip follows a posed head, updates the construction line and stays local to each actor',()=>{
  const item=actor();item.face.enabled=false;item.size=1.27;
  item.angles.head=[-16,39,-24];item.pos=[32,8,-57];
  const r=createRig(item),other=createRig(actor());
  const original=other.noseTip.clone();
  const guide=r.parts.find(m=>m.parent===r.nodes.head&&m.geometry.type==='TubeGeometry');
  const old=guide.geometry;
  let released=false;old.addEventListener('dispose',()=>released=true);
  item.nose.height=149;item.nose.tip=-71;r.sync({breath:.7});
  assert.ok(released);assert.notEqual(guide.geometry,old);
  const points=keypoints(r);
  assert.equal(Object.keys(points).length,67);
  assert.ok(points.nose.distanceTo(r.nodes.head.localToWorld(r.noseTip.clone()))<1e-6);
  assert.ok(r.noseTip.z>other.noseTip.z+.8);assert.deepEqual(other.noseTip,original);
  const p=guide.geometry.attributes.position;
  assert.ok(vertex(p,nearest(p,0,r.noseTip.y)).distanceTo(r.noseTip)<.24);
  r.dispose();other.dispose();
});

test('profile camera is relative to the head, stays level and fits wide and tall crops',()=>{
  const o=actor('mini');o.angles.head=[-18,37,-22];o.angles.root=[10,-27,8];
  const before=structuredClone(o),rig=createRig(o),head=rig.nodes.head;
  const skull=rig.parts.find(m=>m.userData.sculpt).geometry.attributes.position;
  for(const [w,h,frame] of [[1280,720,'9:16'],[430,880,'16:9'],[1200,960,'free']]){
    const rect=cropRect(w,h,frame);
    for(const angle of [-90,-45,0,45,90]){
      const view={...defaultView(),frame};
      focusFace(head,view,angle,w/h);
      const camera=new OrthographicCamera();
      assert.ok(view.ortho);setCamera(camera,view,w/h);
      const project=v=>head.localToWorld(v).project(camera);
      const middle=project(new Vector3(0,8,0));
      const up=project(new Vector3(0,10,0)).sub(middle);
      const front=project(new Vector3(0,8,10)).sub(middle);
      assert.ok(Math.abs(up.x)<1e-6&&up.y>0&&Math.abs(front.y)<1e-6);
      if(angle)assert.ok(front.x*angle<0);
      else assert.ok(Math.abs(front.x)<1e-6);
      for(let i=0;i<skull.count;i+=31){
        const v=project(vertex(skull,i));
        assert.ok(Math.abs(v.x)<rect.w/w&&Math.abs(v.y)<rect.h/h);
      }
    }
  }
  assert.deepEqual(o,before);rig.dispose();
});

test('nose settings persist, migrate and reject invalid measurements',async()=>{
  const st=initialState(),o=st.items[0];
  setModel(o,'anime');
  const read=async()=>readProject(new Blob([JSON.stringify(await projectFile(st,new Map()))]));
  o.nose={height:115,bridge:77,width:102,tip:-25};
  assert.deepEqual((await read()).state.items[0].nose,o.nose);
  delete o.nose;
  assert.deepEqual((await read()).state.items[0].nose,noseDefaults());
  for(const [key,[,lo,hi]] of Object.entries(noseControls)){
    for(const bad of [lo-1,hi+1,null,'90',NaN]){
      o.nose={...noseDefaults(),[key]:bad};await assert.rejects(read);
    }
  }
});

test('the profile example turns through five views with the same nose and expression',async()=>{
  const {state}=await readProject(new Blob([await readFile(new URL('../examples/portrait.d3.json',import.meta.url))]));
  const o=state.items[0],face=structuredClone(o.face);
  o.nose.height=121;
  for(const [i,angle] of [-90,-45,0,45,90].entries()){
    seek(state,i*36);assert.equal(state.view.yaw,angle);
    assert.deepEqual(o.face,face);assert.equal(o.nose.height,121);
  }
});
