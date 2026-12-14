import * as T from 'three';
import {joints,DEG} from './rig.js';
import {frameMetrics} from './framing.js';
import {clamp,cropRect,solveIK,world} from './viewport.js';
import {$,selected} from './ui.js';

const vec=()=>new T.Vector3();
const orange='#ff7336';
export const wrap=x=>T.MathUtils.euclideanModulo(x+180,360)-180;
function axisWidget(ctx,vp){
  const cx=vp.w-54,cy=57;
  const axes=[],q=vp.camera.quaternion.clone().invert();
  for(const [idx,[label,color]] of [['X','#df5754'],['Y','#38a477'],['Z','#508be1']].entries()){
    for(const sign of [-1,1]){
      const v=vec().setComponent(idx,sign).applyQuaternion(q);
      axes.push({x:cx+32*v.x,y:cy-32*v.y,z:v.z,label:sign>0?label:'',color});
    }
  }
  ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  axes.sort((a,b)=>a.z-b.z).forEach(({x,y,z,label,color})=>{
    ctx.globalAlpha=z<0?.59:1;ctx.lineWidth=2.2;ctx.strokeStyle=color;
    ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(x,y);ctx.stroke();
    circle(ctx,x,y,label?9:4,color);ctx.fillStyle='#fff';ctx.fillText(label,x,y+.5);
  });
  ctx.globalAlpha=1;
}
function circle(ctx,x,y,r,color,stroke,width=1){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
  if(color){ctx.fillStyle=color;ctx.fill();}
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function drawGuides(ctx,vp,state){
  const {x,y,w,h}=cropRect(vp.w,vp.h,state.view.frame);
  if(state.view.frame!=='free'){
    ctx.beginPath();ctx.rect(0,0,vp.w,vp.h);ctx.rect(x,y,w,h);
    ctx.fillStyle='#15181e8c';ctx.fill('evenodd');
    ctx.strokeStyle='#fff';ctx.lineWidth=1;ctx.strokeRect(x,y,w,h);
  }
  if(state.thirds){
    ctx.beginPath();
    for(const f of [1/3,2/3]){
      ctx.moveTo(x+f*w,y);ctx.lineTo(x+f*w,y+h);
      ctx.moveTo(x,y+f*h);ctx.lineTo(x+w,y+f*h);
    }
    ctx.strokeStyle='#282d3570';ctx.lineWidth=1;ctx.stroke();
  }
}
export function overlay(vp,state,ui){
  const canvas=$('overlay'),ctx=canvas.getContext('2d'),dpr=Math.min(devicePixelRatio,2);
  canvas.width=vp.w*dpr;canvas.height=vp.h*dpr;ctx.scale(dpr,dpr);
  drawGuides(ctx,vp,state);
  const rig=vp.rigs.get(state.selected);
  ui.hotspots=[];
  if(!ui.playing&&rig?.item.visible&&rig.nodes&&!['camera','face','wear','body'].includes(ui.tab)&&ui.tool!=='pan'){
    for(const [id,node] of Object.entries(rig.nodes)){
      if(rig.focus&&(id[0]!==rig.focus||!/^.(hand|[0-4][0-2])$/.test(id)))continue;
      const active=ui.tool==='move'?id==='root':id===ui.joint&&!(ui.tab==='fingers'&&!state.points);
      const [x,y,z]=vp.project(world(node));
      if(Math.abs(z)>1)continue;
      if(active){ui.hotspots.push({x,y,joint:id,id:state.selected});continue;}
      if(!state.points||id==='root'||id.endsWith('clav')||(/\d/.test(id)&&state.view.span>88))continue;
      ui.hotspots.push({x,y,joint:id,id:state.selected});
      circle(ctx,x,y,4.25,'#ffffffda','#40434cbd',1.25);
    }
    const mark=ui.hotspots.find(m=>m.joint===(ui.tool==='move'?'root':ui.joint));
    if(mark){
      const {x,y,joint}=mark;
      if(ui.tool==='rotate'){
        circle(ctx,x,y,41,null,'#fafafacf',1.4);
        for(let i=0;i<4;i++)circle(ctx,x+41*Math.sin(i*Math.PI/2),y+41*Math.cos(i*Math.PI/2),4,orange,'#fff');
      }
      const sign=x>vp.w/2?1:-1;
      ctx.font='bold 12px Arial, sans-serif';
      const name=joints[joint].name,width=ctx.measureText(name).width+20;
      const dx=clamp(x+(sign>0?40:-40-width),6,vp.w-6-width),dy=clamp(y-44,69,vp.h-75);
      ctx.strokeStyle=orange;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,y);
      ctx.lineTo(x+sign*22,dy+12);ctx.lineTo(dx+width/2,dy+12);ctx.stroke();
      ctx.fillStyle='#2a2b30';ctx.beginPath();ctx.roundRect(dx,dy,width,24,6);ctx.fill();
      ctx.fillStyle='white';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(name,dx+width/2,dy+12);
      circle(ctx,x,y,11,'#ff7c3540',orange,2);
      circle(ctx,x,y,5.3,orange,'white',1.8);
    }
  }
  axisWidget(ctx,vp);
  document.querySelector('.zoomval').textContent=Math.round(20900/state.view.span)+'%';
}
export function fit(vp,view,item){
  const rig=vp.rigs.get(item?.id);if(!rig)return;
  const box=new T.Box3().setFromObject(rig.focus?rig.nodes[rig.focus+'hand']:rig.root,true);
  if(box.isEmpty())return;
  view.target=box.getCenter(vec()).toArray();
  const inv=vp.camera.quaternion.clone().invert(),size=box.getSize(vec());
  const {ratio,tangent,heightPerSpan}=frameMetrics(view,vp.w/vp.h);
  let span=5;
  for(let i=0;i<8;i++){
    const pt=size.clone().multiply(new T.Vector3(i&1?.5:-.5,i&2?.5:-.5,i&4?.5:-.5)).applyQuaternion(inv);
    const f=view.ortho?0:pt.z*tangent;
    span=Math.max(span,2.18*Math.max(Math.abs(pt.x)/ratio,Math.abs(pt.y))+2*f);
  }
  view.span=clamp(span/heightPerSpan,8,1500);
}
export function interact(vp,ui,api){
  const canvas=$('viewport'),pointers=new Map();
  let drag,pinch;
  const local=e=>{
    const box=canvas.getBoundingClientRect();return {x:e.clientX-box.left,y:e.clientY-box.top};
  };
  const hit=(x,y)=>{
    const mark=ui.hotspots.find(m=>Math.hypot(m.x-x,m.y-y)<8);
    return mark||vp.pick(x,y);
  };
  const projectDrag=(p,point,plane)=>{
    const current=vp.at(p.x,p.y).intersectPlane(plane,vec());
    return current?current.sub(point):vec();
  };
  const gesture=()=>{
    const [a,b]=[...pointers.values()];
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  };
  const makePlane=(p,anchor)=>{
    const plane=new T.Plane().setFromNormalAndCoplanarPoint(vp.camera.getWorldDirection(vec()),anchor);
    const point=vp.at(p.x,p.y).intersectPlane(plane,vec())||anchor.clone();
    return {plane,point};
  };
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(e.button>2||api.closeDrawer())return;
    canvas.setPointerCapture(e.pointerId);
    const p=local(e),state=api.state(),view=state.view;
    pointers.set(e.pointerId,p);
    if(pointers.size>=2){
      const g=gesture();
      pinch={...g,...makePlane(g,vec().fromArray(view.target)),view:structuredClone(view)};
      drag=null;return;
    }
    const pick=hit(p.x,p.y);
    let mode=e.button!==0||ui.tool==='pan'||e.altKey?'pan':'orbit';
    if(mode!=='pan'){
      if(ui.tool==='move'&&selected(state))mode='move';
      else if(ui.tool==='rotate'&&selected(state))mode='rotate';
      else if(pick)mode=!vp.rigs.get(pick.id).item.handOnly&&/^(R|L)(hand|foot)$/.test(pick.joint)?'ik':'rotate';
      if(pick&&mode!=='move'){
        api.select(pick.id,pick.joint);
        if(pick.joint==='root')mode='move';
      }
    }
    const item=selected(state),rig=vp.rigs.get(state.selected);
    const anchor=mode==='ik'?world(rig.nodes[ui.joint]):mode==='move'?world(rig.root):vec().fromArray(view.target);
    drag={...p,mode,item,rig,anchor,...makePlane(p,anchor),view:structuredClone(view),before:structuredClone(item)};
    canvas.style.cursor='grabbing';
  };
  canvas.onpointermove=e=>{
    const p=local(e),state=api.state(),view=state.view;
    if(!pointers.has(e.pointerId)){
      if(!drag&&!pinch)canvas.style.cursor=ui.tool==='move'?'move':ui.tool==='pan'?'grab':hit(p.x,p.y)?'pointer':'grab';
      return;
    }
    pointers.set(e.pointerId,p);
    if(pinch&&pointers.size>=2){
      const g=gesture();
      view.target=vec().fromArray(view.target).sub(projectDrag(g,pinch.point,pinch.plane)).toArray();
      view.span=clamp(pinch.view.span*pinch.d/g.d,8,1500);api.render();return;
    }
    if(!drag)return;
    const {mode,item,rig,anchor,point,plane,before}=drag;
    const dx=p.x-drag.x,dy=p.y-drag.y;
    if(!drag.changed&&Math.abs(dx)+Math.abs(dy)<3)return;
    if(!drag.changed){api.start();drag.changed=true;}
    if(mode==='orbit'){
      view.yaw=wrap(drag.view.yaw-dx*.38);view.pitch=clamp(drag.view.pitch+dy*.33,-89.9,89.9);
    }else if(mode==='pan'){
      view.target=vec().fromArray(view.target).sub(projectDrag(p,point,plane)).toArray();
    }else if(mode==='move'){
      const v=projectDrag(p,point,plane);
      if(e.shiftKey)v.set(0,0,-dy*frameMetrics(view,vp.w/vp.h).viewportHeight/vp.h);
      item.pos=v.add(vec().fromArray(before.pos)).toArray();vp.sync(item);
    }else if(mode==='ik'){
      // Re-evaluate from the original pose for repeatable IK at any frame rate.
      item.angles=structuredClone(before.angles);rig.sync();
      solveIK(rig,ui.joint,anchor.clone().add(projectDrag(p,point,plane)),state.limit);item.pose='';
    }else{
      const id=ui.joint,orig=before.angles?.[id]||before.rot;
      const delta=[dy*.6,e.shiftKey?dx*.62:0,e.shiftKey?0:dx*.62];
      if(/^[RL]\d\d$/.test(id)&&before.angles){
        const side=id[0]==='R'?1:-1;
        delta[0]=0;delta[2]=side*(dx+dy)*.49;
        if(e.shiftKey){delta[0]=dy*.3;delta[2]=0;}
      }
      if(!e.shiftKey&&(id.endsWith('elbow')||id.endsWith('knee'))&&before.angles){
        delta[0]+=dx*.5;delta[2]=0;
      }
      const rot=orig.map((value,k)=>state.limit&&item.angles?clamp(value+delta[k],...joints[id].limits[k]):wrap(value+delta[k]));
      if(item.angles){item.angles[id]=rot;item.pose='';}else item.rot=rot;
      vp.sync(item);
    }
    api.render();
  };
  const end=e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.delete(e.pointerId);
    if(pointers.size<2)pinch=null;
    if(drag?.changed||!pointers.size)api.finish();
    drag=null;canvas.style.cursor='grab';
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=end;
  canvas.onwheel=e=>{
    e.preventDefault();
    const view=api.state().view;
    api.start();view.span=clamp(view.span*Math.exp(clamp(e.deltaY,-300,300)*.00135),8,1500);
    api.render();api.wheelEnd();
  };
  canvas.ondblclick=e=>{
    const p=local(e),pick=hit(p.x,p.y);if(!pick)return;
    api.start();const view=api.state().view;
    view.target=world(vp.rigs.get(pick.id).nodes[pick.joint]).toArray();
    view.span=/hand|\d/.test(pick.joint)?40:76;api.finish();
  };
}
