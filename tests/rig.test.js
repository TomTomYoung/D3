import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {createRig,newDoll,mirrorPose,poses,joints,handShape,curl} from '../src/rig.js';
import {solveIK,world,defaultView,cropRect,setCamera} from '../src/viewport.js';
import {coordinates} from '../src/export.js';

const close=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance, `expected ${a} ≈ ${b}`);
for(const [key] of poses)test('preset and framing / '+key,()=>{
  const item=newDoll(1,key),rig=createRig(item);
  assert.equal(Object.keys(rig.nodes).length,52);
  assert.deepEqual(mirrorPose(mirrorPose(item.angles)),item.angles);
  const mirrored=createRig({...item,angles:mirrorPose(item.angles)});
  for(const [id,obj] of Object.entries(rig.nodes)){
    const v=world(obj),other=world(mirrored.nodes[id.replace(/^[RL]/,s=>s==='R'?'L':'R')]);
    close(v.x,-other.x);close(v.y,other.y);close(v.z,other.z);
    item.angles[id].forEach((n,i)=>{
      const [min,max]=joints[id].limits[i];assert.ok(n>=min&&n<=max,id);
    });
  }
  const cam=new T.PerspectiveCamera();setCamera(cam,defaultView(key),1.1);
  const v=new T.Vector3();
  let min=Infinity,max=-Infinity;
  for(const mesh of rig.parts){
    const pos=mesh.geometry.getAttribute('position');
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).project(cam);
      min=Math.min(min,v.y);max=Math.max(max,v.y);
    }
  }
  assert.ok(min>-.96&&max<.96, `vertical range ${min} … ${max}`);
  close(new T.Box3().setFromObject(rig.root,true).min.y,0);
});
for(const end of ['Rhand','Lhand','Lfoot'])test('two-bone IK reaches a nearby point in the running pose / '+end,()=>{
  const rig=createRig(newDoll(1)),target=world(rig.nodes[end]).add(new T.Vector3(3,5,3));
  solveIK(rig,end,target);
  close(world(rig.nodes[end]).distanceTo(target),0);
});
test('unreachable IK target keeps bone lengths and valid angles',()=>{
  const rig=createRig(newDoll(1,'stand'));
  solveIK(rig,'Rhand',new T.Vector3(-900,900,900));
  close(world(rig.nodes.Rhand).distanceTo(world(rig.nodes.Relbow)),25.6);
  for(const [id,angles] of Object.entries(rig.item.angles))angles.forEach((v,i)=>{
    const [a,b]=joints[id].limits[i];assert.ok(v>=a&&v<=b);
  });
});
test('finger curl only changes the selected digit',()=>{
  const a=newDoll(1).angles;
  handShape(a,'R','開く');const before=structuredClone(a);
  curl(a,'R',2,73);
  for(const id in joints)(id.startsWith('R2')?assert.notDeepEqual:assert.deepEqual)(a[id],before[id]);
});
for(const ortho of [false,true])test('crop and camera matrices reproduce exported keypoints / '+ortho,()=>{
  const rig=createRig(newDoll(1)),camera=ortho?new T.OrthographicCamera():new T.PerspectiveCamera();
  const w=900,h=800,view={...defaultView(),ortho,roll:9};setCamera(camera,view,w/h);
  const vp={camera,w,h,rigs:new Map([[1,rig]]),project(pt){
    const p=pt.clone().project(camera);return [(p.x+1)*w/2,(1-p.y)*h/2,p.z];
  }};
  const rect=cropRect(w,h,'9:16'),data=coordinates(vp,rect,576,1024);
  assert.equal(data.bodyIds.length,18);
  assert.equal(Object.keys(data.figures[0].points).length,67);
  for(const {xyz,xy} of Object.values(data.figures[0].points)){
    const p=new T.Vector3().fromArray(xyz).applyMatrix4(new T.Matrix4().fromArray(data.camera.viewMatrix)).applyMatrix4(new T.Matrix4().fromArray(data.camera.projectionMatrix));
    close((1+p.x)*288,xy[0],.002);close((1-p.y)*512,xy[1],.002);
  }
});
