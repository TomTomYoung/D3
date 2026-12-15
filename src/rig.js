import {makeEars} from './ears.js';
import {makeAlchanFace} from './alchanFace.js';
import {handDefaults,buildHand,newHandParts} from './hands.js';
import {sculptFace} from './sculpt.js';
import {featureDefaults,noseDefaults} from './features.js';
import {illustrated,proportions,illustrate} from './manga.js';
import {dress,outfit} from './wardrobe.js';
import {faceDefaults,makeFace} from './portrait.js';
import * as T from 'three';

export const DEG=Math.PI/180;
export const sides=['R','L'];
export const fingers=['親指','人差し指','中指','薬指','小指'];
export const joints={};
const joint=(id,name,group,x,y,z)=>joints[id]={name,group,limits:[x,y,z]};
const wide=[-180,180],still=[0,0];
joint('root','全身','体幹',wide,wide,wide);
joint('hip','骨盤','体幹',[-60,70],[-75,75],[-50,50]);
joint('waist','腰','体幹',[-38,58],[-50,50],[-42,42]);
joint('chest','胸郭','体幹',[-30,45],[-48,48],[-40,40]);
joint('neck','首','体幹',[-38,45],[-58,58],[-40,40]);
joint('head','頭','体幹',[-50,55],[-65,65],[-45,45]);
for(const s of sides){
  const side=s==='R'?'右':'左';
  const mirror=([a,b])=>s==='R'?[-b,-a]:[a,b];
  const add=(id,name,x,y,z)=>joint(s+id,side+name,side+'半身',x,mirror(y),mirror(z));
  add('clav','鎖骨',[-20,20],[-34,22],[-18,38]);
  add('arm','肩',[-180,100],[-100,100],[-55,180]);
  add('elbow','ひじ',[-155,0],[-95,95],[-12,12]);
  add('hand','手首',[-60,58],[-100,100],[-90,88]);
  add('leg','股関節',[-150,55],[-80,65],[-45,110]);
  add('knee','ひざ',[0,158],[-22,22],[-8,8]);
  add('foot','足首',[-50,75],[-45,45],[-40,40]);
  add('toe','つま先',[-65,40],[-15,15],[-12,12]);
  for(let i=0;i<5;i++) for(let k=0;k<3;k++){
    joint(s+i+k,side+fingers[i]+'・'+['付け根','中節','先端'][k],side+'手の指',
      k?still:i?[-25,25]:[-75,70], k?still:i?[-18,18]:[-80,80],mirror([k?-115:-96,30]));
  }
}
export const poses=[
  ['stand','直立'],['walk','歩く'],['run','走る'],['jump','ジャンプ'],
  ['sit','座る'],['low','しゃがむ'],['think','考える'],['wave','手を振る']
];
export const handStyles={
  '開く':[5,0,0,1,2],'握る':[83,98,100,100,98],'指す':[55,0,93,96,95],'ピース':[66,0,0,97,100],'自然':[32,21,26,32,38],
  'つまむ':[45,50,58,67,78],'OK':[44,44,8,13,24],'グッド':[0,100,100,100,100],'招く':[32,67,70,67,61],'そろえる':[20,0,0,0,0]
};
// The thumb opposes the fingers by rotating across the palm. The five
// values describe base spread, opposition, base flexion and two hinges.
const gestures={
  '握る':[[-48,76,-19,29,71]],'グッド':[[-20,19,-9,3,1]],
  '開く':[[-42,29,-10,6,3]],'指す':[[-44,67,-13,48,47]],
  'ピース':[[-41,72,-3,52,43]],'自然':[[-22,36,3,16,13]],
  'そろえる':[[-19,40,-11,5,8]],'招く':[[-31,55,-1,22,12]],
  'つまむ':[[-28.7,33.4,15,10.9,13.4],[2.1,-2.8,46.4,60.9,60.4]],
  'OK':[[-30.1,40.4,11.2,5.3,5.4],[-4,-8.6,32.9,82.9,40.7]]
};
export function curl(angles,s,i,amount,spread=0){
  const sign=s==='R'?-1:1;
  const a=amount/100;
  if(!i){
    angles[s+'00']=[-37-a*11,-sign*(27+a*49),sign*(8+a*11)];
    angles[s+'01']=[0,0,-sign*29*a];
    angles[s+'02']=[0,0,-sign*71*a];return;
  }
  for(let k=0;k<3;k++)angles[s+i+k]=[k?0:spread,0,-sign*[78,100,67][k]*a];
}
export function handShape(angles,s,name){
  const spread=({'ピース':[0,-14,11,0,0],'開く':[0,-10,-3,6,16],'OK':[0,0,-6,4,14],'そろえる':[0,0,0,0,0]})[name]||[0,-2,0,1,3];
  handStyles[name].forEach((v,i)=>curl(angles,s,i,v,spread[i]));
  const sign=s==='R'?1:-1;
  gestures[name].forEach(([x,y,z,a,b],i)=>{
    angles[s+i+0]=[x,y*sign,z*sign];
    angles[s+i+1]=[0,0,a*sign];
    angles[s+i+2]=[0,0,b*sign];
  });
}
export function mirrorPose(angles){
  const result={};
  for(const [id,[x,y,z]] of Object.entries(angles)){
    const other=id.replace(/^[RL]/,v=>v==='R'?'L':'R');
    result[other]=[x,-y,-z];
  }
  return result;
}
export function preset(key){
  const a=Object.fromEntries(Object.keys(joints).map(id=>[id,[0,0,0]]));
  const p=(id,x=0,y=0,z=0)=>a[id]=[x,y,z];
  p('Rarm',3,0,-8);p('Larm',3,0,8);
  p('Relbow',-8);p('Lelbow',-8);
  p('Rleg',0,-5,-3);p('Lleg',0,5,3);
  for(const side of sides) handShape(a,side,'自然');
  if(key==='walk'){
    p('hip',0,-9,3);p('waist',4,9,-2);p('chest',0,12);p('head',-3,-11);
    p('Rleg',-32);p('Rknee',8);p('Rfoot',12);p('Lleg',22);p('Lknee',16);p('Lfoot',-12);
    p('Rarm',29,0,-10);p('Relbow',-17);p('Larm',-15,0,10);p('Lelbow',-29);
  }else if(key==='run'){
    p('hip',7,-12,2);p('waist',9,11,-4);p('chest',6,17,-2);p('neck',-10,-8);p('head',-8,-11);
    p('Rleg',-87,4,-6);p('Rknee',100);p('Rfoot',12);p('Lleg',25,6,6);p('Lknee',72);p('Lfoot',24);
    p('Rclav',0,-12,-5);p('Lclav',0,-17,6);
    p('Rarm',51,8,-17);p('Relbow',-83,0,4);p('Larm',-65,-19,14);p('Lelbow',-98,3,-7);
    for(const side of sides) handShape(a,side,'握る');
  }else if(key==='jump'){
    p('waist',-15,9,8);p('head',-12);p('Rarm',-164,8,-29);p('Larm',25,24,67);p('Relbow',-20);
    p('Lelbow',-33);p('Rleg',-10,3,-16);p('Rknee',65);p('Rfoot',43);p('Lleg',-85,18,26);p('Lknee',108);p('Lfoot',38);
    for(const side of sides) handShape(a,side,'開く');
  }else if(key==='sit'||key==='low'){
    const low=key==='low';
    p('waist',low?28:5);p('chest',low?12:4);p('neck',low?-21:0);p('head',low?-16:-3);
    for(const s of sides){
      const d=s==='R'?-1:1;
      p(s+'leg',low?-122:-88,d*(low?20:6),d*4);p(s+'knee',low?155:90);
      p(s+'foot',low?-33:-2);p(s+'arm',low?-67:-20,d*8,d*13);p(s+'elbow',low?-55:-42,0,-d*10);p(s+'hand',low?55:26,d*72);
    }
  }else if(key==='think'){
    p('waist',4,-9,5);p('head',17,12,-9);p('Rarm',-7,36,-5);p('Relbow',-141,0,9);
    p('Larm',-20,-70,9);p('Lelbow',-101,0,6);p('Rleg',1,0,-9);p('Lleg',-11,20,4);p('Lknee',16);
    handShape(a,'R','指す');
  }else if(key==='wave'){
    p('waist',-5,9,-5);p('head',4,-14,9);p('Rarm',-26,-70,-100);p('Relbow',-76,-25,-9);p('Rhand',-6,-60,4);
    p('Lleg',-9,17,16);p('Lknee',12);p('Larm',24,15,9);p('Lelbow',-24);
    handShape(a,'R','開く');
  }
  return a;
}
export function newDoll(id,key='run'){
  return {id,type:'doll',model:'classic',features:featureDefaults(),nose:noseDefaults(),handOnly:null,hands:handDefaults(),sex:'neutral',build:'regular',outfit:outfit(),face:faceDefaults(),name:'素体 '+String(id).padStart(2,'0'),visible:true,pos:[0,0,0],size:1,shape:{head:1,shoulders:1,pelvis:1,arms:1,legs:1,build:1},color:'#ede9df',pose:key,angles:preset(key)};
}

// Local coordinates in centimetres. Each profile row describes a horizontal
// cross-section [height, half-width, half-depth, forward shift, sideways shift].
const geometryCache=new Map();
function geometry(key,create){
  if(!geometryCache.has(key)) geometryCache.set(key,create());
  return geometryCache.get(key);
}
function profile(rows,n=28){
  const coords=[],indices=[];
  const sorted=[...rows].sort((a,b)=>a[0]-b[0]);
  for(const [i,[y,w,d,z=0,x=0]] of sorted.entries()){
    for(let j=0;j<n;j++){
      const t=2*Math.PI*j/n;
      coords.push(x+Math.sin(t)*w,y,z+Math.cos(t)*d);
      if(i){
        const k=(i-1)*n+j,h=(i-1)*n+(j+1)%n;
        indices.push(k,h,k+n,h,h+n,k+n);
      }
    }
  }
  const last=(rows.length-1)*n;
  for(let j=1;j<n-1;j++)indices.push(0,j+1,j,last,last+j,last+j+1);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3));g.setIndex(indices);
  g.computeVertexNormals();return g;
}
const mat=(color,roughness=.69,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
const metal=mat(0x86868a,.49,.18), inset=mat(0x545659,.42,.38), cap=mat(0xb9b9b4,.39,.26);
const faceMat=mat(0x797975);
const unitBall=geometry('ball',()=>new T.SphereGeometry(1,28,20));
export function createRig(item){
  const nodes={},parts=[],pickable=[],soles=[],tips={};
  const shell=mat(item.color),styled=illustrated(item),hinge=styled?shell:metal;
  const details=item.hands?.detail||item.handOnly?newHandParts():null;
  let previousDigits;
  const syncHands=()=>{
    if(!details)return;
    details.nail.color.copy(shell.color).lerp(new T.Color('#efa99b'),.38);
    details.line.color.copy(shell.color).multiplyScalar(.52);
    // Local finger geometry is independent of camera, arm, and wrist motion.
    const digits=Object.keys(nodes).filter(id=>/^.[0-4][0-2]$/.test(id)).map(id=>item.angles[id].join(',')).join('|');
    if(digits!==previousDigits){
      details.updates.forEach(update=>update());previousDigits=digits;
    }
  };
  const node=(id,parent,x=0,y=0,z=0)=>{
    const group=new T.Group();group.name=id;nodes[id]=group;
    group.position.set(x,y,z);
    if(parent)parent.add(group);
    return group;
  };
  const mesh=(parent,geo,material,x=0,y=0,z=0)=>{
    const obj=new T.Mesh(geo,material);obj.position.set(x,y,z);obj.userData.joint=parent.name;
    obj.castShadow=true;obj.receiveShadow=true;parent.add(obj);parts.push(obj);
    if(material!==faceMat)pickable.push(obj);
    return obj;
  };
  const ball=(parent,x,y,z,w,h,d,m=shell)=>{
    const obj=mesh(parent,unitBall,m,x,y,z);obj.scale.set(w,h,d);return obj;
  };
  const form=(parent,key,rows,m=shell,n=32)=>mesh(parent,geometry(key,()=>profile(rows,n)),m);
  const bearing=(parent,sign,w,r)=>{
    if(styled)return;
    ball(parent,sign*w,0,0,.44,r,r,inset);
    ball(parent,sign*(w+.25),0,0,.32,r*.78,r*.78,cap);
    ball(parent,sign*(w+.51),0,0,.13,r*.26,r*.26,inset);
  };
  if(item.handOnly){
    const s=item.handOnly;
    const root=node('root'),base=new T.Group();root.add(base);
    base.rotation.set(0,(s==='R'?-1:1)*Math.PI/2,Math.PI,'YXZ');
    const hand=node(s+'hand',base);
    buildHand({s,item,node,hand,mesh,shell,tips,details});
    const sync=()=>{
      root.scale.setScalar(item.size);root.position.fromArray(item.pos);
      for(const [id,b] of Object.entries(nodes))b.rotation.set(...item.angles[id].map(q=>q*DEG),'YXZ');
      root.updateMatrixWorld(true);shell.color.set(item.color);syncHands();
    };
    sync();
    return {root,nodes,parts,pickable,soles,shell,sync,tips,item,dispose(){details.dispose();shell.dispose();}};
  }
  const sh=proportions(item), B=sh.build, W=sh.shoulders, H=sh.pelvis, A=sh.arms, L=sh.legs;
  const female=item.sex==='female',male=item.sex==='male',waistScale=female?.91:male?1.06:1;
  const root=node('root'),hip=node('hip',root);
  form(hip,'hip',[[-9,3,4],[-7,9,8,-1],[-4,13.6,10,-1],[1,15,10.8,-1],[6,14,10],[9,12.6,8.7],[10,11,8]]).scale.set(H,1,B);
  const waist=node('waist',hip,0,10);
  ball(waist,0,.4,0,10.9*B*waistScale,5.7,7.7*B,hinge);
  form(waist,'abdomen',[[1.5,10.7,7.8],[3,11.6,8],[8,11.8,8.3],[14,13.2,9],[15,12,8]]).scale.set(B*waistScale,1,B);
  const chest=node('chest',waist,0,15);
  ball(chest,0,0,0,11.7*B,4.8,8.1*B,hinge);
  form(chest,'ribcage'+item.sex,female?
    [[.8,11.9,8.45],[4,13.4,9.5],[10,16.8,11,1.45],[14,17.6,12.5,1.86],[18,17.7,11.8,1.05],[22,16.3,9.85],[24,13.8,8.5],[26,8.9,6.7],[27,6,5.9]]:[[.8,12.2,8.6],[3,13.5,9.5],[9,15.9,10.9,.1],[15,17.4,11.5,.5],[19,17.9,11,.5],[22,17.2,9.6],[24,14.2,8.6],[26,9,6.8],[27,6.1,5.9]]).scale.set(W,1,B);
  const neck=node('neck',chest,0,26);
  ball(neck,0,1,0,5.6,3.3,5.4,hinge);
  const shortNeck=item.model==='alchan';
  form(neck,shortNeck?'alchanNeck':'neck',[[1.6,5.3,5.1],[shortNeck?3:5,4.8,4.6,.2],[shortNeck?5.4:10,4.5,4.8,1]]);
  const head=node('head',neck,0,shortNeck?6:styled?9:10,.8);
  head.scale.setScalar(sh.head);
  if(styled)ball(head,0,1.72,.1,3.72,3.42,3.91,hinge);
  else ball(head,0,0,0,4.3,4.2,4.4,hinge);
  const sculpt=styled?sculptFace(item):null,guideMeshes=[];
  let skullMesh;
  if(sculpt){
    skullMesh=mesh(head,sculpt.geometry,shell);
    skullMesh.userData.sculpt=sculpt.params;
    if(!item.face.enabled)for(const g of sculpt.guides())guideMeshes.push(mesh(head,g,faceMat));
  }else{
    const skull=[[-2.1,1.9,2.8,6],[-1,3.9,4.8,4.65],[1.8,6.1,7.8,2.1],[5.4,7.35,9.85,.1],[8.4,7.7,10.25,-.4],[11,7.95,10.5,-.4],[14.4,7.5,9.8,-.65],[17.2,6.2,8.3,-.8],[19.3,4.2,5.6,-.9],[20.5,1.3,1.7,-1],[20.6,.1,.1,-1]];
    if(male){skull[1][1]=4.9;skull[2][1]=6.7;}
    if(female){skull[1][1]=3.5;skull[2][1]=5.8;}
    skullMesh=form(head,'skull'+item.sex+item.model,skull,shell,64);
    if(item.face?.enabled){
      form(head,'smallNose',[[4.98,.46,.4,9.85],[5.48,.7,.84,10.03],[6.08,.53,.58,9.97],[7.95,.3,.37,9.8]],shell,18);
    }else form(head,'nose',[[4.9,1,1,9.8],[5.55,1.32,1.65,10],[6.35,1.12,1.38,10],[9.4,.75,.68,9.6]],shell,18);
    const guide=(key,points)=>mesh(head,geometry(key,()=>new T.TubeGeometry(new T.CatmullRomCurve3(points),60,.112,6,false)),faceMat);
    if(!item.face?.enabled)guide('meridian'+item.sex+item.model,skull.map(([y,,d,z])=>new T.Vector3(0,y,z+d+.037)));
    if(!item.face?.enabled)guide('eyes',Array.from({length:41},(_,i)=>{
      const a=i*Math.PI/40-Math.PI/2;return new T.Vector3(Math.sin(a)*7.78,8.55,Math.cos(a)*10.35-.4);
    }));
  }
  const ears=styled?makeEars({item,head,mesh,shell,sculpt}):null;
  const facePoints=styled?{...sculpt.eyes,...ears.landmarks,nose:sculpt.tip}:null;
  for(const s of sides){
    const d=s==='R'?-1:1;
    if(!ears)ball(head,d*7.52,6.5,.2,1.16,2.27,1.49);
    const clav=node(s+'clav',chest,d*5,21);
    ball(clav,7*d*W,0,0,7*W,4,5.5);
    const arm=node(s+'arm',clav,d*(19.9*W-5));
    ball(arm,0,0,0,6.5*B,6.6*B,6.6*B,hinge);bearing(arm,d,6.39*B,2.3);
    form(arm,'bicep',[[0,5.94,6],[-3,6.43,6.53],[-7,6.1,6.33],[-11,5.35,5.8],[-16,5.14,5.68,.1],[-20,4.72,5.26],[-26,3.65,3.92,-.48],[-28.3,3.2,3.3,-.32]]).scale.set(B,A,B);
    const elbow=node(s+'elbow',arm,0,-30*A);
    ball(elbow,0,0,0,3.95*B,4.04*B,4.16*B,hinge);bearing(elbow,d,3.83*B,1.8);
    form(elbow,'forearm',[[-1.7,3.76,3.65],[-4,4.37,4.57,.31],[-7,4.47,4.94,.58],[-11,4.13,4.41,.58],[-18,2.86,3.29,.32],[-23,2.36,2.84],[-24.2,2.18,2.75]]).scale.set(B,A,B);
    const hand=node(s+'hand',elbow,0,-25.6*A);
    if(details){
      buildHand({s,item,node,hand,mesh,shell,tips,details});
      ball(hand,0,0,0,2.09,2.05,2.65,shell);
    }else{
      ball(hand,0,0,0,2.43,2.58,2.97,hinge);
      form(hand,'palm',[[-.7,1.95,2.84],[-2.6,2.13,3.46],[-6.1,1.86,4.04],[-8.6,1.45,3.82],[-9.5,1.05,2.83,.56]]);
      ball(hand,-d*1.03,-4.8,2.28,1.55,3.16,1.83);
      for(let i=0;i<5;i++){
        let parent=hand,length=0;
        for(let k=0;k<3;k++){
          const id=s+i+k;
          parent=k?node(id,parent,0,-length):node(id,parent,i?0:-d*1.23,[-3.95,-8.98,-9.38,-9.09,-8.14][i],[3.02,2.79,.9,-.99,-2.77][i]);
          length=[7.4,8,8.7,8.08,6.4][i]*(i?[.45,.32,.23]:[.41,.33,.26])[k];
          const radius=[1.13,.93,.95,.89,.79][i]*(1-.09*k);
          ball(parent,0,0,0,radius*.87,radius*.87,radius*.87,hinge);
          const segment=form(parent,'finger',[[-.15,1,1],[-.42,1.04,1.04],[-.88,.86,.86],[-1,.74,.74]],shell,12);
          segment.scale.set(radius,length*(k===2?.85:.91),radius);
          if(k===2){ball(parent,0,-length*.84,0,radius*.82,radius*.73,radius*.82);tips[s+i]={parent,length};}
        }
      }
    }
    const leg=node(s+'leg',hip,d*9.15*H,0,0);
    ball(leg,0,0,0,7.4*B,7.6*B,7.89*B,hinge);bearing(leg,d,7.3*B,2.72);
    form(leg,'thigh',[[-1.8,7.25,7.85],[-5,8.04,8.95,-.23],[-11,8.19,9.02,.25],[-18,7.65,8.16,.49],[-27,6.44,7.18,.78],[-35,5.14,5.84,.42],[-39.8,4.64,4.78,.19]]).scale.set(B,L,B);
    const knee=node(s+'knee',leg,0,-42*L);
    ball(knee,0,0,0,5.07*B,5.12*B,5.57*B,hinge);bearing(knee,d,4.94*B,2.14);
    form(knee,'shin',[[-1.95,4.56,4.99],[-5,5.07,5.65,-.34],[-11,5.78,6.6,-1.26],[-15,5.9,6.62,-1.68],[-20,5.23,5.98,-1.8],[-29,3.8,4.38,-1.37],[-36,3.04,3.5,-.68],[-39.5,3,3.12,-.28]]).scale.set(B,L,B);
    const foot=node(s+'foot',knee,0,-41*L);
    ball(foot,0,0,0,3.47,3.53,3.8,hinge);
    const heel=form(foot,'heel',[[-7.6,3.73,9.3,3.99],[-6.7,4.47,10,4.15],[-4.6,4.54,10.18,4.22],[-2.85,4.16,9.78,4.14],[-.88,3.54,6.8,1.94],[.55,3.2,3.62,.12]]);
    const toe=node(s+'toe',foot,0,-5.24,11.9);
    const front=form(toe,'toes',[[-2.36,4.24,5.03,2.09],[-1.67,4.97,5.46,2.17],[0,5,5.52,2.27],[1.45,4.8,5.18,2.2],[2.49,4.1,4.06,1.32]]);
    soles.push(heel,front);
  }
  const clothes=dress({item:{...item,shape:sh},nodes,form,mesh,ball,parts,pickable,soles,geometry});
  const face=item.face?.enabled&&typeof document!=='undefined'?
    (item.model==='alchan'?makeAlchanFace({item,head,skullMesh,mesh,shell,sculpt}):
      makeFace({item,head,skullMesh,mesh,ball,geometry,shell})):null;
  const ink=styled?illustrate(parts,shell):null;
  const sync=(motion={})=>{
    root.scale.setScalar(item.size);
    for(const [id,obj] of Object.entries(nodes)){
      const [x,y,z]=item.angles[id];obj.rotation.set(x*DEG,y*DEG,z*DEG,/elbow|knee/.test(id)?'XZY':'YXZ');
    }
    if(motion.breath){
      chest.rotation.x-=motion.breath*.021;
      chest.position.y=15+motion.breath*.45;
      neck.rotation.x+=motion.breath*.015;
    }else chest.position.y=15;
    root.position.set(0,0,0);root.updateMatrixWorld(true);
    // The lowest vertex of either sole stays on the floor through edits.
    let min=Infinity;
    const v=new T.Vector3();
    for(const foot of soles){
      const pos=foot.geometry.attributes.position;
      for(let i=0;i<pos.count;i++)min=Math.min(min,v.fromBufferAttribute(pos,i).applyMatrix4(foot.matrixWorld).y);
    }
    root.position.fromArray(item.pos);root.position.y-=min;root.updateMatrixWorld(true);
    if(sculpt?.sync()&&guideMeshes.length){
      sculpt.guides().forEach((g,i)=>{
        const obj=guideMeshes[i];obj.geometry.dispose();obj.geometry=g;
      });
    }
    ears?.sync();shell.color.set(item.color);syncHands();clothes.sync();face?.sync(motion);
  };
  sync();
  return {root,nodes,parts,pickable,soles,shell,sync,tips,item,sun:ink?.sun,facePoints,noseTip:sculpt?.tip,dispose(){
    ears?.dispose();sculpt?.geometry.dispose();guideMeshes.forEach(o=>o.geometry.dispose());
    details?.dispose();ink?.dispose();clothes.dispose();face?.dispose();shell.dispose();
  }};
}
