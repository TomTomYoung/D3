import {initialState} from './files.js';
import {newDoll,handShape} from './rig.js';
import {outfit} from './wardrobe.js';
import {studyLens} from './framing.js';
import {Viewport} from './viewport.js';

export function reachState(options){
  const state=initialState(),actor=newDoll(1,'stand');
  state.name='手をかざす　画角の練習';
  actor.pose='';
  actor.name='右手をかざす';
  actor.outfit=outfit('casual');
  actor.face.enabled=true;
  actor.hands.detail=true;
  handShape(actor.angles,'R','開く');
  Object.assign(actor.angles,{Rarm:[-74,2,0],Relbow:[-25,0,0],Rhand:[0,90,-42.435]});
  state.items=[actor];
  // The eye landmarks are at z=9.93 cm, the middle knuckle at z=59.93 cm.
  Object.assign(state.view,{yaw:0,pitch:0,target:[-8,135,9.93]},studyLens(options));
  state.grid=false;
  return state;
}

// Read-only 4:3 preview for the camera article. No editor shortcuts, asset
// loader or file operations are installed in this mode.
export function preview(parentWindow){
  const origin=location.origin;
  const notify=stage=>parentWindow.postMessage({type:'d3-camera',stage},origin);
  const canvas=document.getElementById('viewport');
  document.body.replaceChildren(canvas);
  document.body.className='camera-preview';
  const state=reachState();
  let frame=0;
  try{
    const vp=new Viewport(canvas);
    vp.rebuild(state.items,new Map());
    function draw(){
      frame=0;
      vp.resize(Math.max(1,canvas.clientWidth),Math.max(1,canvas.clientHeight));
      vp.render(state,true);
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(draw);}
    new ResizeObserver(schedule).observe(canvas);
    canvas.addEventListener('webglcontextlost',()=>notify('unavailable'));
    canvas.addEventListener('webglcontextrestored',()=>{schedule();notify('ready');});
    window.addEventListener('message',e=>{
      if(e.source!==parentWindow||e.origin!==origin||e.data?.type!=='d3-lens')return;
      const {fov,span,ortho}=e.data;
      Object.assign(state.view,studyLens({fov,span,ortho}));
      schedule();
    });
    draw();
    notify('ready');
  }catch{
    notify('unavailable');
  }
}
