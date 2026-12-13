import {renderInk} from './ink.js';
import * as T from 'three';
import {cropRect,world} from './viewport.js';
import {joints,sides} from './rig.js';
import {download,saveJson} from './files.js';

const local=(node,x,y,z)=>node.localToWorld(new T.Vector3(x,y,z));
const fixed=x=>Math.round(x*10000)/10000;
const point3=v=>v.toArray().map(fixed);
const face={nose:[0,5.8,11.6],Reye:[-3.3,8.55,9.13],Leye:[3.3,8.55,9.13],Rear:[-7.6,6.5,.2],Lear:[7.6,6.5,.2]};
const bodyIds=['nose','neck','Rarm','Relbow','Rhand','Larm','Lelbow','Lhand','Rleg','Rknee','Rfoot','Lleg','Lknee','Lfoot','Reye','Leye','Rear','Lear'];
const pairs=[[1,2],[1,5],[2,3],[3,4],[5,6],[6,7],[1,8],[8,9],[9,10],[1,11],[11,12],[12,13],[1,0],[0,14],[14,16],[0,15],[15,17]];
export function keypoints(rig){
  const hand=rig.focus||rig.item.handOnly;
  const entries=Object.entries(rig.nodes).filter(([id])=>!hand||id[0]===hand&&/^(hand|[0-4][0-2])$/.test(id.slice(1))).map(([id,n])=>[id,world(n)]);
  if(!hand)for(const [id,coords] of Object.entries(face))entries.push([id,local(rig.nodes.head,...(rig.noseTip&&id==='nose'?rig.noseTip.toArray():coords))]);
  for(const [id,{parent,length,end}] of Object.entries(rig.tips))if(!hand||id[0]===hand)entries.push([id+'tip',local(parent,0,-(end??length*1.15),0)]);
  return Object.fromEntries(entries);
}
export function coordinates(vp,rect,w,h){
  const figures=[];
  for(const rig of vp.rigs.values()){
    if(!rig.nodes||!rig.item.visible||!rig.root.visible)continue;
    const points={};
    for(const [id,pt] of Object.entries(keypoints(rig))){
      const [u,v,z]=vp.project(pt);
      const x=fixed((u-rect.x)*w/rect.w),y=fixed((v-rect.y)*h/rect.h);
      points[id]={label:joints[id]?.name||id,xyz:point3(pt),xy:[x,y],inFrame:z>=-1&&z<=1&&x>=0&&y>=0&&x<w&&y<h};
    }
    const connections=Object.entries(rig.nodes).filter(([id,n])=>points[id]&&points[n.parent?.name]).map(([id,n])=>[n.parent.name,id]);
    for(const k of Object.keys(rig.tips))if(points[k+'tip'])connections.push([k+'2',k+'tip']);
    figures.push({id:rig.item.id,name:rig.item.name,points,connections,handOnly:rig.focus||rig.item.handOnly||null});
  }
  const c=vp.camera;
  return {format:'D3-Keypoints',version:1,width:w,height:h,coordinates:'xy: pixels from top left. xyz: cm, Y up, right-handed. inFrame ignores occlusion.',
    camera:{projection:c.type,position:point3(c.position),viewMatrix:c.matrixWorldInverse.toArray(),projectionMatrix:croppedCamera(vp,rect).projectionMatrix.toArray()},
    bodyIds,figures};
}
function skeleton(ctx,data){
  const {width:w,height:h}=data;
  const r=Math.max(2,Math.min(w,h)/128);
  ctx.fillStyle='black';ctx.fillRect(0,0,w,h);ctx.lineCap='round';
  const color=n=>'hsl('+n*20+',100%,50%)';
  const dot=({xy:[x,y]},radius,col)=>{
    ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.fill();
  };
  const line=(a,b,col,size)=>{
    ctx.beginPath();ctx.moveTo(...a.xy);ctx.lineTo(...b.xy);ctx.strokeStyle=col;ctx.lineWidth=size;ctx.stroke();
  };
  for(const {points:p} of data.figures){
    if(p.neck){
      const nodes=bodyIds.map(id=>p[id]);
      ctx.globalAlpha=.66;
      pairs.forEach(([a,b],i)=>line(nodes[a],nodes[b],color(i),r*1.6));
      ctx.globalAlpha=1;nodes.forEach((pt,i)=>dot(pt,r,color(i)));
    }
    if(!p.neck)dot(p.Rhand||p.Lhand,r*.7,'#ff3333');
    for(const s of sides)if(p[s+'hand'])for(let i=0;i<5;i++){
      let prev=p[s+'hand'];
      for(const [k,suffix] of ['0','1','2','tip'].entries()){
        const pt=p[s+i+suffix];
        line(prev,pt,color(i*3.6+k*.9),r*.48);dot(pt,r*.47,'#ff3333');prev=pt;
      }
    }
  }
}
function croppedCamera(vp,rect){
  const c=vp.camera.clone();
  c.setViewOffset(vp.w,vp.h,rect.x,rect.y,rect.w,rect.h);
  return c;
}
export function output(vp,state,kind,size){
  const rect=cropRect(vp.w,vp.h,state.view.frame),scale=size/Math.max(rect.w,rect.h);
  const w=Math.max(1,Math.round(rect.w*scale)),h=Math.max(1,Math.round(rect.h*scale));
  const data=coordinates(vp,rect,w,h),name=state.name+'-'+kind;
  if(kind==='json'){saveJson(data,name);return;}
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');
  if(kind==='skeleton')skeleton(ctx,data);
  else{
    const renderer=vp.renderer,ratio=renderer.getPixelRatio();
    try{
      renderer.setPixelRatio(1);renderer.setSize(w,h,false);
      vp.grid.visible=vp.floor.visible=vp.contacts.visible=false;
      if(kind==='transparent'){
        for(const rig of vp.rigs.values())if(!rig.nodes)rig.root.visible=false;
      }else{
        ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);
        vp.floor.visible=vp.contacts.visible=kind==='scene'&&state.shadow&&!state.view.hand;
      }
      const camera=croppedCamera(vp,rect);
      if(kind==='ink')renderInk(ctx,renderer,vp.scene,camera,w,h);
      else{
        renderer.render(vp.scene,camera);
        ctx.drawImage(renderer.domElement,0,0);
      }
    }finally{
      for(const rig of vp.rigs.values())rig.root.visible=rig.item.visible;
      renderer.setSize(vp.w,vp.h,false);renderer.setPixelRatio(ratio);vp.render(state);
    }
  }
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
    if(!blob){reject(Error('PNGの作成に失敗しました。解像度を下げてください。'));return;}
    download(blob,name+'.png');resolve();
  }));
}
