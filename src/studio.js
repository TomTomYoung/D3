import {Muxer,ArrayBufferTarget} from 'webm-muxer';
import {faceChannels} from './portrait.js';
import {download} from './files.js';
import {cropRect} from './viewport.js';

export const fps=24;
export const studioDefaults=()=>({enabled:false,frame:0,seconds:6,loop:true,smooth:true,blink:true,breath:true,talk:false,keys:[]});
const faces=Object.keys(faceChannels);
export function snapshot(state){
  const actors=state.items.filter(o=>o.type==='doll').map(o=>({
    id:o.id,angles:structuredClone(o.angles),pos:[...o.pos],size:o.size,
    face:Object.fromEntries(faces.map(k=>[k,o.face[k]]))
  }));
  return {at:state.studio.frame,actors,view:structuredClone(state.view)};
}
export function setKey(state){
  const st=state.studio;
  st.keys=st.keys.filter(k=>k.at!==st.frame);
  st.keys.push(snapshot(state));st.keys.sort((a,b)=>a.at-b.at);
}
export function motionAt(s){
  const time=s.frame/fps;
  const pulse=(period,center,width)=>Math.max(0,1-Math.abs(time%period-center)/width);
  return {blink:s.blink?Math.max(pulse(3.54,1.25,.128),pulse(7.08,1.55,.092)):0,
    breath:s.breath?Math.sin(time*1.97):0,sway:s.breath?.02*Math.sin(time*2.8):0,
    talk:s.talk?.74*Math.abs(Math.sin(time*11.5)*Math.cos(time*3.8))**.77:0};
}
function bracket(keys,at,smooth){
  const i=keys.findIndex(k=>k.at>=at);
  const a=i<0?keys.at(-1):keys[Math.max(0,i-1)],b=i<0?a:keys[i];
  const u=a===b?0:(at-a.at)/(b.at-a.at);
  return [a,b,smooth?u*u*(3-2*u):u];
}
const mix=(a,b,t)=>t===0?a:t===1?b:a+(b-a)*t;
function rotation(a,b,t){
  if(t===1)return b;
  const delta=((b-a+540)%360)-180;
  return ((a+delta*t+540)%360)-180;
}
const triple=(a,b,t,fn=mix)=>a.map((v,i)=>fn(v,b[i],t));
export function seek(state,frame){
  const s=state.studio;
  s.frame=Math.max(0,Math.min(Math.round(frame),s.seconds*fps));
  if(!s.keys.length)return;
  const [a,b,t]=bracket(s.keys,s.frame,s.smooth);
  // Framing / projection are clip settings. Pan, zoom, roll and FOV animate.
  const v=state.view;
  v.target=triple(a.view.target,b.view.target,t);
  for(const k of ['pitch','span','fov'])v[k]=mix(a.view[k],b.view[k],t);
  for(const k of ['yaw','roll'])v[k]=rotation(a.view[k],b.view[k],t);
  for(const item of state.items){
    if(item.type!=='doll')continue;
    const frames=s.keys.filter(k=>k.actors.some(o=>o.id===item.id));
    if(!frames.length)continue;
    const [l,r,u]=bracket(frames,s.frame,s.smooth);
    const left=l.actors.find(o=>o.id===item.id),right=r.actors.find(o=>o.id===item.id);
    for(const k of Object.keys(item.angles)){
      // Hinges interpolate within their limits. Root rotation can cross ±180.
      item.angles[k]=triple(left.angles[k],right.angles[k],u,k==='root'?rotation:mix);
    }
    for(const k of faces)item.face[k]=mix(left.face[k],right.face[k],u);
    item.pos=triple(left.pos,right.pos,u);item.size=mix(left.size,right.size,u);
    item.pose='';
  }
}
export function focusPortrait(vp,item,view){
  const rig=vp.rigs.get(item?.id);if(!rig?.nodes?.head)return;
  const head=rig.nodes.head;
  const target=head.getWorldPosition(head.position.clone());
  const normal=head.getWorldDirection(head.position.clone());
  target.y-=6*item.size;
  Object.assign(view,{target:target.toArray(),yaw:Math.atan2(normal.x,normal.z)*180/Math.PI,
    pitch:3,roll:0,fov:26,span:item.size*78,ortho:false});
}

// Encode a deterministic frame sequence rather than sampling the display
// clock. Slow renders extend the export time without dropping frames.
export async function record(vp,state,drawFrame,progress,signal){
  if(!globalThis.VideoEncoder||!globalThis.VideoFrame)throw Error('録画には WebCodecs 対応の Chrome または Edge を使用してください。');
  const rect=cropRect(vp.w,vp.h,state.view.frame);
  const scale=Math.min(1.5,1280/Math.max(rect.w,rect.h));
  const canvas=document.createElement('canvas');
  const width=canvas.width=Math.max(2,2*Math.round(rect.w*scale/2));
  const height=canvas.height=Math.max(2,2*Math.round(rect.h*scale/2));
  const ctx=canvas.getContext('2d',{alpha:false});
  const config={codec:'vp8',width,height,framerate:fps,bitrate:5000000,latencyMode:'quality'};
  if(!(await VideoEncoder.isConfigSupported(config)).supported)throw Error('このブラウザーは VP8 録画に対応していません。');
  const target=new ArrayBufferTarget();
  const muxer=new Muxer({target,video:{codec:'V_VP8',width,height,frameRate:fps}});
  let error=null,count=0;
  const encoder=new VideoEncoder({
    output(chunk,meta){muxer.addVideoChunk(chunk,meta);count++;},
    error(e){error=e;}
  });
  const end=state.studio.seconds*fps;
  try{
    encoder.configure(config);
    const time=i=>Math.round(i*1000000/fps);
    for(let i=0;i<end;i++){
      if(signal.aborted)return;
      if(error)throw error;
      drawFrame(i);
      const src=vp.renderer.domElement,dpr=vp.renderer.getPixelRatio();
      ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);
      // The window may have resized since recording began.
      const area=cropRect(vp.w,vp.h,state.view.frame);
      ctx.drawImage(src,area.x*dpr,area.y*dpr,area.w*dpr,area.h*dpr,0,0,width,height);
      const frame=new VideoFrame(canvas,{timestamp:time(i),duration:time(i+1)-time(i)});
      try{encoder.encode(frame,{keyFrame:i%fps===0});}finally{frame.close();}
      if(encoder.encodeQueueSize>6)await encoder.flush();
      progress(Math.round(100*(i+1)/end));
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    await encoder.flush();
    if(error)throw error;
    if(signal.aborted)return;
    if(count!==end)throw Error('録画フレームが不足しています。');
    muxer.finalize();
    download(new Blob([target.buffer],{type:'video/webm'}),state.name+'.webm');
  }finally{
    if(encoder.state!=='closed')encoder.close();
  }
}
