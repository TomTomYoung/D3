import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createRig,newDoll,handShape,handStyles,joints} from '../src/rig.js';
import {setModel,proportions} from '../src/manga.js';
import {frameHand,handDefaults} from '../src/hands.js';
import {outfit,dimensions} from '../src/wardrobe.js';
import {initialState,projectFile,readProject} from '../src/files.js';
import {coordinates,keypoints} from '../src/export.js';
import {seek,setKey} from '../src/studio.js';
import {defaultView,setCamera} from '../src/viewport.js';

function hand(side='R',pose='開く'){
  const item=newDoll(2,'stand');
  item.handOnly=side;item.hands.detail=true;
  handShape(item.angles,side,pose);
  return item;
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} ≈ ${b}`);
test('illustrated proportions layer over sex, measurements, clothing and the current pose',()=>{
  const obj=newDoll(1,'sit');
  obj.sex='male';obj.shape=dimensions('male','athlete');obj.outfit=outfit('suit');
  const before=structuredClone(obj);
  const heights=[];
  for(const model of ['anime','manga','mini']){
    setModel(obj,model);
    assert.ok(obj.hands.detail&&obj.face.enabled);
    const rig=createRig(obj);
    const points=keypoints(rig);
    assert.equal(Object.keys(points).length,67);
    assert.ok(rig.sun&&rig.parts.some(o=>o.material.isShaderMaterial));
    assert.deepEqual(obj.angles,before.angles);
    heights.push(proportions(obj).legs/proportions(obj).head);
    rig.dispose();
  }
  assert.ok(heights[1]>heights[0]&&heights[0]>heights[2]);
  setModel(obj,'classic');assert.deepEqual(obj,before);
});
test('all ten hand poses respect joint limits and mirror across the full skeleton',()=>{
  const item=newDoll(1,'stand');item.hands.detail=true;
  const rig=createRig(item);
  for(const gesture of Object.keys(handStyles)){
    for(const s of ['R','L'])handShape(item.angles,s,gesture);
    rig.sync();
    const pts=keypoints(rig);
    for(const [id,a] of Object.entries(item.angles)){
      a.forEach((n,i)=>{
        const [lo,hi]=joints[id].limits[i];
        assert.ok(n>=lo&&n<=hi,id+' '+gesture);
      });
    }
    for(let i=0;i<5;i++){
      const p=pts['R'+i+'tip'],q=pts['L'+i+'tip'];
      near(p.x,-q.x);near(p.y,q.y);near(p.z,q.z);
    }
    if(['OK','つまむ'].includes(gesture))assert.ok(pts.R0tip.distanceTo(pts.R1tip)<.02);
    for(const part of rig.parts.filter(o=>o.userData.section)){
      const geom=part.geometry;
      assert.ok(geom.attributes.position.array.every(Number.isFinite));
      assert.ok(geom.attributes.normal.array.every(Number.isFinite));
      const first=part.userData.section(0),last=part.userData.section(geom.index.count/3-1);
      assert.equal(last,first.slice(0,2)+'2');
    }
  }
  rig.dispose();
});
for(const s of ['R','L'])test('isolated '+s+' hand frames both sides and exports exactly 21 connected points',()=>{
  const obj=hand(s);obj.pos=[118,90,-31];obj.angles.root=[31,37,42];obj.angles[s+'hand']=[-19,14,-10];
  const rig=createRig(obj),camera=new T.PerspectiveCamera(),view=defaultView();
  const vp={rigs:new Map([[2,rig]]),camera,w:768,h:768,project:pt=>{
    const v=pt.clone().project(camera);return [(v.x+1)*384,(1-v.y)*384,v.z];
  }};
  let thumbX;
  for(const mode of ['palm','back','oblique']){
    frameHand(rig,s,mode,view);setCamera(camera,view,1);
    const [figure]=coordinates(vp,{x:0,y:0,w:768,h:768},768,768).figures;
    const {points,connections}=figure;
    assert.equal(figure.handOnly,s);assert.equal(Object.keys(points).length,21);
    assert.equal(connections.length,20);
    assert.ok(connections.every(([a,b])=>points[a]&&points[b]));
    assert.ok(Object.values(points).every(p=>p.inFrame));
    const wrist=points[s+'hand'].xy;
    assert.ok(points[s+'2tip'].xy[1]<wrist[1]);
    const x=points[s+'0tip'].xy[0]-wrist[0];
    if(mode==='palm')thumbX=x;
    if(mode==='back')assert.ok(x*thumbX<0);
  }
  rig.dispose();
});
test('editing distal joints deforms only the attached finger and nail',()=>{
  const o=hand(),r=createRig(o),before=keypoints(r);
  const nail=r.parts.find(p=>p.parent===r.nodes.R12&&p.geometry.type==='BufferGeometry');
  const nailPoint=()=>nail.localToWorld(new T.Vector3().fromBufferAttribute(nail.geometry.attributes.position,5));
  const original=nailPoint();
  o.angles.R12[2]=61;r.sync();const after=keypoints(r);
  assert.ok(nailPoint().distanceTo(original)>.1);
  for(const key of Object.keys(before)){
    const diff=before[key].distanceTo(after[key]);
    if(key==='R1tip')assert.ok(diff>1);else near(diff,0);
  }
  r.dispose();
});
test('hand shapes, left/right, style, and animated joints survive a project roundtrip',async()=>{
  const st=initialState(),o=hand('L');
  setModel(st.items[0],'mini');st.items.push(o);st.selected=o.id;
  o.hands.length=1.18;o.hands.nail=.77;o.hands.creases=false;
  st.studio.enabled=true;setKey(st);st.studio.frame=24;handShape(o.angles,'L','握る');setKey(st);
  const data=JSON.stringify(await projectFile(st,new Map()));
  const {state}=await readProject(new Blob([data]));
  assert.equal(JSON.stringify(state),JSON.stringify(st));
  seek(state,12);near(state.items[1].angles.L21[2],-50);
  const r=createRig(state.items[1]);
  near(keypoints(r).L21.distanceTo(keypoints(r).L20),4.59*1.18);r.dispose();
});
test('older projects receive hand defaults, invalid style and anatomy values are rejected',async()=>{
  const st=initialState(),o=st.items[0];
  delete o.model;delete o.hands;delete o.handOnly;
  const read=async()=>readProject(new Blob([JSON.stringify(await projectFile(st,new Map()))]));
  const result=(await read()).state.items[0];assert.deepEqual(result.hands,handDefaults());
  assert.equal(result.model,'classic');assert.equal(result.handOnly,null);
  o.model='unknown';await assert.rejects(read);o.model='classic';
  o.handOnly='other';await assert.rejects(read);o.handOnly=null;
  o.hands={...handDefaults(),length:-1};await assert.rejects(read);
});

test('individual digit dimensions change only the specified geometry and scale its exported tip',()=>{
  const item=hand();
  const initial=createRig(item),points=keypoints(initial);
  const width=rig=>rig.parts.find(o=>o.userData.section?.(0)==='R20').geometry.attributes.position;
  const before=width(initial).array.slice();
  initial.dispose();
  item.hands.digits[2]={length:1.12,girth:1.1};
  const rig=createRig(item),after=keypoints(rig);
  near(points.R20.distanceTo(points.R2tip)*1.12,after.R20.distanceTo(after.R2tip));
  assert.notDeepEqual(width(rig).array,before);
  for(const [key,value] of Object.entries(points))if(!key.startsWith('R2'))near(value.distanceTo(after[key]),0);
  rig.dispose();
});
