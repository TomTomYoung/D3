// Original Alchan presenter. Geometry, textures and facial targets come only
// from the independently authored GLB shipped beside this production source.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {illustrationMaterial} from './illustration.js';

export {THREE};
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const Q=()=>new THREE.Quaternion();
const smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
const channels=['blink_L','blink_R','mouth_A'];

// Distribution compression only: the returned buffer is the unchanged GLB
// (or ordinary glTF data). Inspect magic bytes, not URL suffixes, so plain
// model URLs and servers that already decompress their response keep working.
export async function decodeOriginalAlchanBytes(source){
  let bytes;
  if(source instanceof ArrayBuffer)bytes=source;
  else if(ArrayBuffer.isView(source))bytes=source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength);
  else{
    const response=await fetch(source);
    if(!response.ok)throw Error('Model request failed: HTTP '+response.status);
    bytes=await response.arrayBuffer();
  }
  const magic=new Uint8Array(bytes,0,Math.min(2,bytes.byteLength));
  if(magic[0]===0x1f&&magic[1]===0x8b){
    if(typeof DecompressionStream!=='function')throw Error('このブラウザーではモデルを展開できません。新しいChromeまたはEdgeで開いてください。');
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes=await new Response(stream).arrayBuffer();
  }
  return bytes;
}

export async function loadOriginalAlchan(source,{name='アルちゃん 新作',illustrated=true,requireExpressions=true}={}){
  const loader=new GLTFLoader();
  const bytes=await decodeOriginalAlchanBytes(source);
  const resourcePath=typeof source==='string'||source instanceof URL?THREE.LoaderUtils.extractUrlBase(String(source)):'';
  const gltf=await loader.parseAsync(bytes,resourcePath);
  const root=gltf.scene,bones=new Map(),rest=new Map(),targets=new Map(channels.map(n=>[n,[]]));
  const materials=new Set(),geometries=new Set(),textures=new Set();
  root.name='AlchanOriginalPresenter';
  root.traverse(node=>{
    if(node.isBone){bones.set(node.name,node);rest.set(node.name,{position:node.position.clone(),quaternion:node.quaternion.clone(),scale:node.scale.clone()});}
    if(!node.isMesh)return;
    node.frustumCulled=false;geometries.add(node.geometry);
    for(const channel of channels){const index=node.morphTargetDictionary?.[channel];if(index!==undefined)targets.get(channel).push({mesh:node,index});}
    const list=Array.isArray(node.material)?node.material:[node.material];
    const styled=list.map(material=>{
      materials.add(material);for(const value of Object.values(material))if(value?.isTexture)textures.add(value);
      if(!illustrated)return material;
      const result=illustrationMaterial(node,material);materials.add(result);return result;
    });
    node.material=Array.isArray(node.material)?styled:styled[0];
  });
  const missing=channels.filter(channel=>targets.get(channel).length===0);
  if(requireExpressions&&missing.length)throw Error('The original model is missing facial targets: '+missing.join(', '));
  root.updateMatrixWorld(true);
  const face={blink_L:0,blink_R:0,mouth_A:0};
  const model={root,bones,rest,targets,item:{name,face},face,
    setFacePose(pose){
      for(const [channel,value] of Object.entries(pose)){
        if(!channels.includes(channel)||!targets.get(channel).length)throw Error('Unavailable facial channel: '+channel);
        if(!Number.isFinite(value))throw TypeError('Facial values must be finite numbers.');
      }
      for(const [channel,value] of Object.entries(pose)){face[channel]=clamp(value);for(const {mesh,index} of targets.get(channel))mesh.morphTargetInfluences[index]=face[channel];}
    },
    reset(){for(const [name,bone] of bones){const r=rest.get(name);bone.position.copy(r.position);bone.quaternion.copy(r.quaternion);bone.scale.copy(r.scale);}root.updateMatrixWorld(true);},
    dispose(){for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();},
  };
  model.update=(time,controls)=>updateOriginalAlchan(model,time,controls);
  return model;
}

function rotateWorld(bone,axis,angle){
  if(!bone||Math.abs(angle)<1e-8)return;
  const parent=bone.parent?.getWorldQuaternion(Q())||Q();
  const localAxis=axis.clone().applyQuaternion(parent.invert()).normalize();
  bone.quaternion.premultiply(Q().setFromAxisAngle(localAxis,angle));bone.updateMatrixWorld(true);
}

function aimBone(bone,child,target){
  const origin=bone.getWorldPosition(V()),current=child.getWorldPosition(V()).sub(origin).normalize(),desired=target.clone().sub(origin).normalize();
  if(desired.lengthSq()<.5)return;
  const delta=Q().setFromUnitVectors(current,desired),parent=bone.parent.getWorldQuaternion(Q());
  const local=parent.clone().invert().multiply(delta).multiply(parent);
  bone.quaternion.premultiply(local);bone.updateMatrixWorld(true);
}

export function poseArm(model,side,wrist,pole){
  const upper=model.bones.get('upper_arm_'+side),lower=model.bones.get('forearm_'+side),hand=model.bones.get('hand_'+side);
  if(!upper||!lower||!hand)return false;
  const a=upper.getWorldPosition(V()),b=lower.getWorldPosition(V()),c=hand.getWorldPosition(V());
  const l1=a.distanceTo(b),l2=b.distanceTo(c),target=wrist.clone(),direction=target.clone().sub(a);
  const d=clamp(direction.length(),Math.abs(l1-l2)+.001,l1+l2-.001);direction.normalize();
  const along=(l1*l1-l2*l2+d*d)/(2*d),height=Math.sqrt(Math.max(0,l1*l1-along*along));
  let bend=pole.clone().sub(a);bend.addScaledVector(direction,-bend.dot(direction));
  if(bend.lengthSq()<1e-8)bend=V(0,0,1);bend.normalize();
  const elbow=a.clone().addScaledVector(direction,along).addScaledVector(bend,height);
  const end=a.clone().addScaledVector(direction,d);
  aimBone(upper,lower,elbow);aimBone(lower,hand,end);
  return true;
}

function orientPalm(hand,fingerDirection,palmDirection,amount){
  if(!hand)return;
  const y=fingerDirection.clone().normalize(),z=palmDirection.clone().addScaledVector(y,-palmDirection.dot(y)).normalize();
  const x=y.clone().cross(z).normalize();z.copy(x).cross(y).normalize();
  const world=Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z));
  const local=hand.parent.getWorldQuaternion(Q()).invert().multiply(world);
  hand.quaternion.slerp(local,clamp(amount));hand.updateMatrixWorld(true);
}

function fingerPose(model,side,gesture,amount){
  // Finish the pointing hand before the arm reaches its lesson amplitude
  // (0.62). Scaling the finger bends by that amplitude left several fingers
  // half extended and made the pose read as an open hand.
  const curlAmount=smooth(amount/.55);
  for(const finger of ['thumb','index','middle','ring','little']){
    const curled=gesture==='point'&&finger!=='index';
    const values=curled?(finger==='thumb'?[.20,.45,.25]:[.70,1.08,.65]):[.045,.075,.045];
    for(let i=0;i<3;i++){
      const bone=model.bones.get(finger+'_'+String(i+1).padStart(2,'0')+'_'+side);
      if(bone)bone.rotateX(values[i]*(curled?curlAmount:1));
    }
  }
}

function naturalBlink(t){
  // Deterministic timing gives identical expressions for previews and exports.
  const cycle=t%4.9;
  if(cycle<3.95||cycle>4.19)return 0;
  const phase=(cycle-3.95)/.24;
  return phase<.42?smooth(phase/.42):1-smooth((phase-.42)/.58);
}

export function updateOriginalAlchan(model,time=0,controls={}){
  const t=Number.isFinite(time)?Math.max(0,time):0;
  const speech=clamp(controls.speech??0),amount=clamp(controls.gestureAmount??.6),gesture=controls.gesture??'idle';
  model.reset();
  const blink=Number.isFinite(controls.blink)?clamp(controls.blink):naturalBlink(t);
  const pose={blink_L:blink,blink_R:blink,mouth_A:speech*.80};
  for(const channel of channels)if(!model.targets.get(channel).length)delete pose[channel];
  model.setFacePose(pose);
  const head=model.bones.get('head'),chest=model.bones.get('chest');
  rotateWorld(chest,V(0,0,1),.012*Math.sin(t*.87));
  rotateWorld(head,V(0,1,0),(controls.gazeX??-.035)*.30+.020*Math.sin(t*.64));
  rotateWorld(head,V(1,0,0),.012*Math.sin(t*1.14)+speech*.014+(controls.gazeY??0)*.2);
  rotateWorld(head,V(0,0,1),.018*Math.sin(t*.46));
  fingerPose(model,'L','idle',0);fingerPose(model,'R',gesture,amount);
  const shoulder=model.bones.get('upper_arm_R');
  if(shoulder&&gesture!=='idle'){
    const s=shoulder.getWorldPosition(V()),wrist=model.bones.get('hand_R').getWorldPosition(V());
    const lengths=shoulder.getWorldPosition(V()).distanceTo(model.bones.get('forearm_R').getWorldPosition(V()))+
      model.bones.get('forearm_R').getWorldPosition(V()).distanceTo(wrist);
    let target,pole;
    if(gesture==='wave'){
      target=s.clone().add(V(-.04*lengths,.43*lengths,.20*lengths));
      pole=s.clone().add(V(-lengths,-.12*lengths,.3*lengths));
    }else if(gesture==='point'){
      // Bend the elbow beside the chest. The extended index still points left,
      // while the full hand fits the lesson's narrow 522 x 684 portrait panel.
      target=s.clone().add(V(-.03*lengths,.08*lengths,.18*lengths));
      pole=s.clone().add(V(-.3*lengths,-.75*lengths,.35*lengths));
    }else{
      target=s.clone().add(V(-.25*lengths,-.29*lengths,.48*lengths));
      pole=s.clone().add(V(-.7*lengths,-.8*lengths,.15*lengths));
    }
    target.lerpVectors(wrist,target,amount);poseArm(model,'R',target,pole);
    const hand=model.bones.get('hand_R');
    if(gesture==='wave'){
      orientPalm(hand,V(-.12,1,0),V(0,0,1),amount);
      rotateWorld(hand,V(0,0,1),Math.sin(t*4.2)*.15*amount);
    }else if(gesture==='point')orientPalm(hand,V(-1,.10,0),V(0,0,1),amount);
    else orientPalm(hand,V(-.45,.02,.85),V(0,1,0),amount);
  }
  rootUpdate(model);
  return {...model.face,gesture,time:t};
}
function rootUpdate(model){model.root.updateMatrixWorld(true);}
