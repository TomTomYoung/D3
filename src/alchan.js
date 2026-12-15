import * as THREE from 'three';
import {newDoll,createRig,preset,handShape} from './rig.js';
import {setModel} from './manga.js';
import {dimensions} from './wardrobe.js';
export {alchanDesign} from './alchanDesign.js';
export {THREE};

export function newAlchan(id=1){
  const item=newDoll(id,'stand');
  item.sex='female';item.shape=dimensions('female','regular');
  setModel(item,'alchan');item.name='アルちゃん';
  return item;
}

export function createAlchanModel({id=1,position=[0,0,0],scale=1}={}){
  const item=newAlchan(id);item.pos=[...position];item.size=scale;
  const model=createRig(item);
  model.update=(time,controls)=>updateAlchanPose(model,time,controls);
  model.update(0,{gesture:'idle',speech:0});
  return model;
}

const clamp=THREE.MathUtils.clamp,mix=THREE.MathUtils.lerp;
const gestures={
  idle:{Rarm:[3,0,-8],Relbow:[-8,0,0],Rhand:[0,0,0]},
  explain:{Rarm:[-16,0,-13],Relbow:[-109,0,0],Rhand:[12,-75,8]},
  point:{Rarm:[-18,-35,8],Relbow:[-115,0,0],Rhand:[0,-22,-16]},
  wave:{Rarm:[-60,-10,-18],Relbow:[-92,0,0],Rhand:[-12,-75,8]}
};

// Seconds and normalized controls make the same scene deterministic in an
// editor, an interactive lesson, and an offline video encoder. Speech is an
// externally supplied amplitude; no microphone or network request is made.
export function updateAlchanPose(model,time=0,controls={}){
  const item=model.item,t=Number.isFinite(time)?Math.max(0,time):0;
  const pose=preset('stand'),gesture=gestures[controls.gesture]?controls.gesture:'explain';
  const amount=clamp(controls.gestureAmount??1,0,1);
  for(const [id,target] of Object.entries(gestures[gesture]))pose[id]=target.map((v,i)=>mix(pose[id][i],v,amount));
  handShape(pose,'R',gesture==='point'?'指す':gesture==='idle'?'自然':'開く');
  handShape(pose,'L','自然');
  pose.head=[1+.85*Math.sin(t*.71),-3+1.8*Math.sin(t*.41),1.2*Math.sin(t*.53)];
  pose.chest=[0,.9*Math.sin(t*.32),.35*Math.sin(t*.81)];
  pose.Larm=[2,0,7];pose.Lelbow=[-10,0,0];
  if(gesture==='wave')pose.Rhand[2]+=Math.sin(t*5.3)*11*amount;
  if(gesture==='explain')pose.Rarm[2]+=Math.sin(t*1.25)*2.4*amount;
  item.angles=pose;
  item.face.gazeX=clamp(controls.gazeX??(gesture==='point'?-.22:-.04),-1,1)*100;
  item.face.gazeY=clamp(controls.gazeY??0,-1,1)*100;
  item.face.mouth=0;
  const phase=(t+1.1)%4.6;
  const blink=controls.blink==null?(phase<.16?Math.sin(Math.PI*phase/.16):0):clamp(controls.blink,0,1);
  model.sync({blink,talk:clamp(controls.speech??0,0,1)*.70,
    breath:.2+.38*Math.sin(t*1.6),sway:.004*Math.sin(t*1.3)});
  return model;
}

export const alchanGestures=Object.keys(gestures);
