import {reachState} from './cameraStudy.js';
import {newAlchan} from './alchan.js';
import {frameMetrics} from './framing.js';
import {focusFace} from './sculpt.js';
import {noseDefaults,applyFacePreset,featureDefaults} from './features.js';
import {frameHand,handDefaults} from './hands.js';
import {setModel} from './manga.js';
import {outfit,dimensions} from './wardrobe.js';
import {expression} from './portrait.js';
import {sets3D} from './interiors.js';
import {setKey,seek,fps,record,focusPortrait,motionAt} from './studio.js';
import {timeline,updateTime} from './ui.js';
import {newDoll,preset,mirrorPose,handShape,curl,joints} from './rig.js';
import {Viewport,defaultView,clamp} from './viewport.js';
import {initialState,projectFile,loadAsset,saveJson,readProject,disposeAsset} from './files.js';
import {$,selected,tools,header,historyButtons,footer,properties,scene,round,dialog,help,exportOptions} from './ui.js';
import {overlay,interact,fit} from './interact.js';
import {output} from './export.js';

const query=new URLSearchParams(location.search);
const study=query.get('example')==='reach';
let state=study?reachState(Object.fromEntries(query)):initialState(),assets=new Map(),vp,thumbs={},before,noticeTimer,wheelTimer,renderId;
if(query.get('example')==='alchan'){
  state.name='アルちゃん・標準モデル';state.items=[newAlchan(1)];
  Object.assign(state.view,{target:[0,100,0],yaw:-10,pitch:3,span:205,fov:30});
}
const ui={joint:'Relbow',side:'R',digit:1,tab:study?'camera':'pose',tool:'select',hotspots:[],full:false};
const undo=[],redo=[];
const current=()=>selected(state);
const nextId=()=>Math.max(0,...state.items.map(o=>o.id))+1;
let playId=0,recording=null;
function syncCast(st=state){
  const motion=st.studio.enabled?motionAt(st.studio):{};
  for(const o of st.items)if(o.type==='doll')vp.sync(o,motion);
}
function sample(frame){
  seek(state,frame);
  syncCast();draw();updateTime(state.studio);
}
function pause(redraw=true){
  if(!ui.playing)return;
  cancelAnimationFrame(playId);ui.playing=false;
  if(redraw)refresh();
}
function play(){
  if(ui.playing){pause();return;}
  commit();
  const s=state.studio,end=fps*s.seconds;
  const startAt=s.frame>=end?0:s.frame;
  const time=performance.now();
  ui.playing=true;timeline(state,ui);
  const tick=now=>{
    const elapsed=startAt+Math.floor(Math.max(0,now-time)*fps/1000);
    const frame=s.loop?elapsed%end:Math.min(elapsed,end);
    if(frame!==s.frame)sample(frame);
    if(elapsed>=end&&!s.loop){pause();return;}
    playId=requestAnimationFrame(tick);
  };
  sample(startAt);playId=requestAnimationFrame(tick);
}
async function capture(){
  pause();commit();
  const original=structuredClone(state);
  recording=new AbortController();
  document.body.classList.add('recording');
  try{
    await record(vp,state,sample,n=>notice('録画中　'+n+' %　　Esc で中止',10000),recording.signal);
    notice(recording.signal.aborted?'録画を中止しました':'WebM を保存しました');
  }finally{
    recording=null;document.body.classList.remove('recording');
    state=original;rebuild();
  }
}
function readyFace(item){
  if(!item.face.enabled){item.face.enabled=true;vp.rebuild(state.items,assets);}
}
function changeSet(layout){
  const present=state.items.find(o=>o.type==='set');
  const obj={type:'set',id:present?.id??nextId(),layout,name:sets3D[layout],pos:[0,0,0],rot:[0,0,0],visible:true,size:1};
  if(present)Object.assign(present,obj);else state.items.push(obj);
  if(!current()){state.selected=obj.id;ui.tab='body';}
  if(!state.studio.enabled&&!state.studio.keys.length&&
    (JSON.stringify(state.view)===JSON.stringify(defaultView(current()?.pose))||state.items.length===1)){
    Object.assign(state.view,{yaw:-14,pitch:6,span:230,fov:47,target:[0,85,0]});
  }
  closeDrawer();
}
function studioMode(){
  const s=state.studio;s.enabled=!s.enabled;
  if(!s.enabled){
    ui.tab=current()?.angles?'pose':'body';
    if(s.previousView&&JSON.stringify(state.view)===JSON.stringify(s.portraitView))state.view=s.previousView;
    delete s.previousView;delete s.portraitView;
    return;
  }
  const item=current()?.angles?current():state.items.find(o=>o.angles&&o.visible);
  if(item?.handOnly){state.selected=item.id;ui.tab='fingers';return;}
  if(item){
    state.selected=item.id;item.face.enabled=true;
    ui.tab='face';ui.tool='select';setJoint('head');
    if(!s.keys.length){
      s.previousView=structuredClone(state.view);focusPortrait(vp,item,state.view);
      s.portraitView=structuredClone(state.view);
    }
  }
}
function padInput(e){
  const pad=e.currentTarget;
  if(!pad.hasPointerCapture(e.pointerId))return;
  const r=pad.getBoundingClientRect(),x=clamp((e.clientX-r.left)/r.width,0,1),y=clamp((e.clientY-r.top)/r.height,0,1);
  const item=current();
  pad.firstElementChild.style.left=(x*100)+'%';pad.firstElementChild.style.top=(y*100)+'%';
  if(pad.dataset.pad==='head'){
    item.angles.head[1]=Math.round(x*130-65);
    item.angles.head[0]=Math.round(y*105-50);poseChanged();
  }else{
    item.face.gazeX=Math.round(x*200-100);item.face.gazeY=Math.round(100-y*200);
  }
  syncCast();render();
}
document.addEventListener('pointerdown',e=>{
  if(recording)return;
  if(ui.playing&&!e.target.closest('[data-do="play"]')){
    pause(false);
    if(!e.target.closest('#timeline'))timeline(state,ui);
    else if($('timeline').querySelector('.play'))$('timeline').querySelector('.play').setAttribute('title','再生');
  }
  const pad=e.target.closest('.xy');if(!pad)return;
  start();readyFace(current());pad.setPointerCapture(e.pointerId);pad.onpointermove=padInput;
  pad.onpointerup=pad.onpointercancel=()=>{pad.onpointermove=null;commit();properties(state,ui);};
  padInput({currentTarget:pad,pointerId:e.pointerId,clientX:e.clientX,clientY:e.clientY});
},true);

function notice(text,ms=3200){
  $('feedback').textContent=text;$('feedback').classList.add('show');clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>$('feedback').classList.remove('show'),ms);
}
function draw(){
  cancelAnimationFrame(renderId);renderId=0;
  vp.resize(Math.max(1,$('viewport').clientWidth),Math.max(1,$('viewport').clientHeight));
  vp.render(state);overlay(vp,state,ui);
  const readout=$('camera-size');
  if(readout){
    const m=frameMetrics(state.view,vp.w/vp.h);
    readout.textContent='写る高さ '+round(m.height)+' cm'+(state.view.ortho?'':'　距離 '+round(m.distance)+' cm');
  }
}
function render(){if(!renderId)renderId=requestAnimationFrame(draw);}
function layers(){
  if(current()?.handOnly&&!thumbs['開く'])Object.assign(thumbs,vp.thumbnails(true));
  scene(state,thumbs);
}
function refresh(reset=false){
  header(state);historyButtons(undo.length,redo.length);layers();
  properties(state,ui,reset);tools(state,ui);footer(state);timeline(state,ui);syncCast();draw();
}
function rebuild(reset=false){vp.rebuild(state.items,assets);refresh(reset);}
function start(){clearTimeout(wheelTimer);before??=JSON.stringify(state);}
function commit(){
  clearTimeout(wheelTimer);
  if(before&&before!==JSON.stringify(state)){
    undo.push(before);if(undo.length>80)undo.shift();redo.length=0;
  }
  before=null;historyButtons(undo.length,redo.length);
}
function finish(){commit();refresh();}
function history(from,to){
  commit();if(!from.length)return;
  to.push(JSON.stringify(state));state=JSON.parse(from.pop());rebuild();
}
function setJoint(j){
  ui.joint=j;
  if(/^[RL]/.test(j))ui.side=j[0];
  if(/^.[0-4][0-2]$/.test(j))ui.digit=+j[1];
}
function select(id,joint){
  if(id!==state.selected){
    if(state.view.hand){
      delete state.view.hand;
      fit(vp,state.view,state.items.find(t=>t.id===id));
    }
    ui.returnView=null;ui.faceView=null;
  }
  state.selected=id;
  ui.tab=current()?.type==='doll'?'pose':'body';
  if(joint)setJoint(joint);
  if(current()?.handOnly||state.view.hand||joint&&/^[RL]\d/.test(joint))ui.tab='fingers';
  properties(state,ui);layers();footer(state);render();
}
function closeDrawer(){
  const shown=document.querySelector('aside.show');shown?.classList.remove('show');
  return !!shown&&matchMedia('(max-width:940px)').matches;
}
function edit(fn,reset=false){
  commit();start();fn();vp.rebuild(state.items,assets);
  if(ui.frameRequest){
    const rig=vp.rigs.get(state.selected);
    if(rig?.nodes)frameHand(rig,ui.side,ui.frameRequest,state.view);
    ui.frameRequest=null;
  }
  commit();refresh(reset);
}
function poseChanged(){
  current().pose='';document.querySelector('.tile.active')?.classList.remove('active');
}
function changeSlider(key,value){
  const [type,index,axis]=key.split('.'),item=current();
  switch(type){
    case 'size':item.size=value/100;break;
    case 'pos':item.pos[index]=value;break;
    case 'anglesHead':item.angles.head[index]=value;poseChanged();break;
    case 'nose':item.nose[index]=value;break;
    case 'features':
      if(['eye','brow','mouth'].includes(index)||(index==='cheek'&&axis==='blush'))readyFace(item);
      item.features[index][axis]=value;break;
    case 'face':readyFace(item);item.face[index]=value;break;
    case 'angles':item.angles[ui.joint][index]=value;poseChanged();break;
    case 'rotation':(item.angles?.root||item.rot)[index]=value;break;
    case 'shape':item.shape[index]=value/100;vp.rebuild(state.items,assets);break;
    case 'fingerSize':case 'handShape':{
      const shape=type==='fingerSize'?item.hands.digits[ui.digit]:item.hands;
      shape[index]=value/100;vp.rebuild(state.items,assets);break;
    }
    case 'digit':{
      const id=ui.side+ui.digit+index;
      item.angles[id][axis]=value*(axis==='0'||ui.side==='R'?1:-1);
      setJoint(id);poseChanged();break;
    }
    case 'wrist':item.angles[ui.side+'hand'][index]=value;setJoint(ui.side+'hand');poseChanged();break;
    case 'curl':curl(item.angles,ui.side,+index,value);poseChanged();break;
    case 'view':state.view[index]=value;break;
    case 'light':state.light=value;break;
  }
  if(item&&type!=='shape')vp.sync(item,state.studio.enabled?motionAt(state.studio):{});
  render();
}
document.addEventListener('input',e=>{
  const el=e.target;
  if(el.id==='scrub'){sample(+el.value);return;}
  if(el.dataset.color){
    start();const item=current(),k=el.dataset.color;
    if(k==='hairColor'||k==='iris'){readyFace(item);item.face[k]=el.value;}
    else item.outfit[k]=el.value;
    syncCast();render();return;
  }
  if(el.id==='color'){
    start();current().color=el.value;vp.sync(current());render();
  }else if(el.dataset.key&&el.value!==''){
    start();
    const low=+el.min,high=+el.max,v=clamp(+el.value,low,high);
    const pair=el.closest('.slider'),range=pair.querySelector('[type=range]');
    if(el.type==='range')pair.querySelector('[type=number]').value=round(v);
    else range.value=v;
    range.style.setProperty('--pct',(v-low)*100/(high-low||1)+'%');
    changeSlider(el.dataset.key,v);
  }
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='scrub'){sample(+el.value);refresh();return;}
  if(el.id==='duration'){
    const min=Math.max(1,Math.ceil((state.studio.keys.at(-1)?.at||0)/fps));
    if(+el.value<min)notice('最後のキーより短くできません。');
    edit(()=>{const s=state.studio;s.seconds=clamp(Math.round(+el.value),min,60);s.frame=Math.min(s.frame,s.seconds*fps);});return;
  }
  if(['top','bottom','hair'].includes(el.id)){
    edit(()=>{if(el.id==='hair'){current().face.hair=el.value;current().face.enabled=true;current().face.hideHair=false;}else current().outfit[el.id]=el.value;});
    return;
  }
  if(el.dataset.key||el.id==='color'||el.dataset.color){
    commit();properties(state,ui);render();
  }else if(el.id==='joint'){
    setJoint(el.value);properties(state,ui);render();
  }else if(el.id==='projection'||el.id==='frame'){
    edit(()=>{if(el.id==='projection')state.view.ortho=el.value==='ortho';else state.view.frame=el.value;});
  }
});
async function action(key){
  const [cmd,arg]=key.split(':'),item=current(),view=state.view;
  if(recording)return;
  if(cmd==='play')return play();
  pause(false);
  if(cmd==='record')return capture();
  if(cmd==='begin'||cmd==='seek'){sample(+(arg||0));refresh();return;}
  if(cmd==='cancel'){$('modal').close('cancel');return;}
  if(cmd==='left'||cmd==='right'){
    const was=$(cmd).classList.contains('show');closeDrawer();if(!was)$(cmd).classList.add('show');return;
  }
  if(cmd==='undo')return history(undo,redo);
  if(cmd==='redo')return history(redo,undo);
  if(cmd==='help')return dialog('操作ガイド',help);
  if(cmd==='rename'||cmd==='label'){
    const dest=cmd==='label'?item:state;
    const pending=dialog(cmd==='label'?'名前を変更':'プロジェクト名','<input id="name" required maxlength="80" aria-label="名前">','変更');
    $('name').value=dest.name;$('name').select();
    if(await pending&&$('name').value.trim())edit(()=>dest.name=$('name').value.trim());
    return;
  }
  if(cmd==='export'){
    if(await dialog('書き出し',exportOptions,'書き出す')){
      const kind=$('format').value;
      if(!['scene','ink'].includes(kind)&&!state.items.some(o=>o.visible&&o.type==='doll'))return notice('表示中の素体がありません。');
      draw();await output(vp,state,kind,+$('resolution').value);notice('書き出しました');
    }
    return;
  }
  if(cmd==='save'){
    const file=await projectFile(structuredClone(state),assets);saveJson(file,file.state.name+'.d3');notice('プロジェクトを保存しました');return;
  }
  if(cmd==='open'||cmd==='import'){$(cmd).click();return;}
  if(cmd==='full'){
    closeDrawer();ui.full=!ui.full;document.body.classList.toggle('full',ui.full);refresh();return;
  }
  if(cmd==='select'){select(+arg);closeDrawer();return;}
  if(cmd==='tab'||cmd==='showFingers'){
    ui.tab=arg||'fingers';
    if(view.hand&&!item.handOnly&&arg!=='fingers'&&arg!=='camera')return action('backView');
    properties(state,ui,true);render();return;
  }
  if(cmd==='feature'){ui.feature=arg;properties(state,ui);return;}
  if(['faceView','restoreView','resetNose','resetFeature','facePreset'].includes(cmd)){
    commit();start();
    if(cmd==='faceView'){
      if(ui.faceView?.id!==item.id)ui.faceView={id:item.id,view:structuredClone(view)};
      focusFace(vp.rigs.get(item.id).nodes.head,view,+arg,vp.w/vp.h);
      ui.faceView.angle=+arg;ui.faceView.focus=JSON.stringify(view);
    }else if(cmd==='restoreView'){
      if(ui.faceView?.id===item.id){state.view=ui.faceView.view;ui.faceView=null;}
      else notice('顔の向きのボタンで拡大すると、直前の構図に戻せます。');
    }else if(cmd==='facePreset'){
      applyFacePreset(item,arg);
    }else if(cmd==='resetFeature'){
      item.features[arg]=featureDefaults()[arg];
    }else item.nose=noseDefaults();
    finish();return;
  }
  if(cmd==='digit'){setJoint(ui.side+arg+'0');properties(state,ui);render();return;}
  if(cmd==='hand'&&item.handOnly){
    if(arg===item.handOnly)return;
    edit(()=>{
      const mirror=actor=>{
        const flipped=mirrorPose(actor.angles);
        for(const id of Object.keys(flipped))if(/^[RL](hand|\d)/.test(id))actor.angles[id]=flipped[id];
      };
      for(const key of state.studio.keys)for(const actor of key.actors)if(actor.id===item.id)mirror(actor);
      mirror(item);item.handOnly=arg;if(view.hand)view.hand.side=arg;
      item.name=item.name.replace(/^[右左]手 /,arg==='R'?'右手 ':'左手 ');
      setJoint(arg+ui.digit+'0');
      ui.frameRequest=ui.returnView?.id===item.id?ui.returnView.mode:'back';
    });
    return;
  }
  if(cmd==='hand'){
    ui.side=arg;
    if(view.hand){start();view.hand.side=arg;}
    if(/^[RL](hand|\d)/.test(ui.joint))setJoint(arg+ui.joint.slice(1));else setJoint(arg+'hand');
    if(ui.tab==='fingers'&&(view.hand||ui.returnView?.id===item.id)){
      start();frameHand(vp.rigs.get(item.id),ui.side,ui.returnView?.mode||'back',view);
    }
    commit();properties(state,ui);render();return;
  }
  if(cmd==='tool'){
    ui.tool=arg;
    if(arg==='move'&&item){ui.tab='body';if(view.hand&&!item.handOnly)return action('backView');}
    if((arg==='select'||arg==='rotate')&&item?.angles)ui.tab=view.hand?'fingers':'pose';
    properties(state,ui,true);tools(state,ui);render();return;
  }
  edit(()=>{
    if(['add','addAnime','addAlchan','addHand','remove','duplicate','preset','neutral','set','portrait'].includes(cmd)||(cmd==='studio'&&!item?.handOnly)){
      if(ui.returnView&&!item?.handOnly&&ui.returnView.id===item?.id)Object.assign(view,ui.returnView.view);
      ui.returnView=null;ui.faceView=null;delete view.hand;
    }
    switch(cmd){
      case 'studio':studioMode();break;
      case 'key':setKey(state);break;
      case 'unkey':state.studio.keys=state.studio.keys.filter(k=>k.at!==state.studio.frame);break;
      case 'model':setModel(item,arg);break;
      case 'handView':
        if(ui.returnView?.id!==item.id)ui.returnView={id:item.id,view:structuredClone(view)};
        delete ui.returnView.view.hand;
        ui.returnView.mode=arg;ui.frameRequest=arg;break;
      case 'backView':
        delete view.hand;
        if(ui.returnView?.id===item.id){state.view=ui.returnView.view;ui.returnView=null;}
        else if(item.handOnly)ui.frameRequest='back';
        else {vp.rigs.get(item.id).focus=null;fit(vp,view,item);}
        break;
      case 'copyHand':{
        const other=ui.side==='R'?'L':'R',mirror=mirrorPose(item.angles);
        for(const id of Object.keys(mirror))if(id[0]===other&&/\d/.test(id))item.angles[id]=mirror[id];
        poseChanged();break;
      }
      case 'resetDigit':
        for(let k=0;k<3;k++)item.angles[ui.side+ui.digit+k]=[0,0,0];
        poseChanged();break;
      case 'resetWrist':item.angles[ui.side+'hand']=[0,0,0];poseChanged();break;
      case 'resetHand':item.hands={...handDefaults(),detail:true};break;
      case 'set':changeSet(arg);break;
      case 'sex':case 'build':
        item[cmd]=arg;item.shape=dimensions(item.sex,item.build);break;
      case 'wear':item.outfit=outfit(arg);break;
      case 'portrait':focusPortrait(vp,item,view);break;
      case 'expression':item.face.enabled=true;Object.assign(item.face,expression(arg));break;
      case 'toggle':
        if(arg==='lockFrame'){view.lockFrame=!view.lockFrame;break;}
        if(arg==='solo'){
          if(view.hand)delete view.hand;
          else {
            if(!item.handOnly&&ui.returnView?.id!==item.id){
              ui.returnView={id:item.id,view:structuredClone(view),mode:'back'};ui.frameRequest='back';
            }
            view.hand={id:item.id,side:ui.side};
          }
          break;
        }
        if(arg==='detail'||arg==='creases'){item.hands[arg]=!item.hands[arg];break;}
        if(arg==='shoes'){item.outfit.shoes=!item.outfit.shoes;break;}
        if(arg==='face'){item.face.enabled=!item.face.enabled;break;}
        if(arg==='hideHair'||arg==='tucked'){
          item.face[arg]=!item.face[arg];
          item.face.enabled=true;
          if(arg==='tucked')item.face.hideHair=false;
          break;
        }
        if(['smooth','blink','breath','talk','loop'].includes(arg)){state.studio[arg]=!state.studio[arg];break;}
        state[arg]=!state[arg];
        if(arg==='limit'&&state.limit){
          for(const obj of state.items)if(obj.angles)for(const [id,angles] of Object.entries(obj.angles))
            obj.angles[id]=angles.map((v,i)=>clamp(v,...joints[id].limits[i]));
        }
        break;
      case 'visible':{
        const obj=state.items.find(o=>o.id===+arg);obj.visible=!obj.visible;break;
      }
      case 'addAlchan':{
        const id=nextId(),obj=newAlchan(id),others=state.items.filter(o=>o.angles);
        obj.pos[0]=Math.max(0,...others.map(o=>o.pos[0]))+(others.length?165:0);
        Object.assign(view,defaultView('stand'),{target:[obj.pos[0],100,0],yaw:-10,pitch:3,span:205,fov:30,frame:view.frame,lockFrame:view.lockFrame});
        state.items.push(obj);state.selected=id;ui.tab='face';ui.tool='select';setJoint('head');closeDrawer();break;
      }
      case 'addHand':case 'addAnime':{
        const id=nextId(),hand=cmd==='addHand',obj=newDoll(id,hand?'stand':'wave');
        const others=state.items.filter(o=>o.angles);
        const n=String(id).padStart(2,'0');
        if(hand){
          const s=ui.side;
          obj.name=(s==='R'?'右手 ':'左手 ')+n;
          obj.handOnly=s;obj.hands.detail=true;
          handShape(obj.angles,s,'開く');obj.pose='';
          obj.pos=[Math.min(0,...others.map(o=>o.pos[0]))-(others.length?143:0),90,0];
          view.hand={id,side:s};
          ui.tab='fingers';setJoint(s+'10');ui.frameRequest='back';
        }else{
          obj.sex='female';obj.shape=dimensions(obj.sex,obj.build);
          obj.outfit=outfit('casual');setModel(obj,'anime');
          Object.assign(obj.face,expression('smile'));
          obj.name='アニメ '+n;
          obj.angles.Larm=[5,8,22];obj.angles.Lelbow=[-20,-20,0];
          obj.pos[0]=Math.max(0,...others.map(o=>o.pos[0]))+(others.length?202:0);
          Object.assign(view,defaultView('wave'),{target:[obj.pos[0],90,0],yaw:-11,pitch:3,span:235,frame:view.frame,lockFrame:view.lockFrame});
          ui.tab='body';setJoint('head');
        }
        state.items.push(obj);state.selected=id;ui.tool='select';ui.returnView=null;closeDrawer();break;
      }
      case 'add':case 'duplicate':{
        const id=nextId(),obj=cmd==='add'?newDoll(id,'stand'):structuredClone(item);
        if(state.studio.enabled&&obj.face)obj.face.enabled=true;
        if(cmd==='duplicate'){obj.id=id;obj.name+=' のコピー';obj.visible=true;obj.pos[0]+=obj.handOnly?15:75;if(obj.handOnly){view.target[0]+=7.5;view.span=Math.max(view.span,42);}}
        else {
          obj.pos[0]=state.items.filter(o=>o.type==='doll').length*78;
          if(item?.handOnly||view.span<70)Object.assign(view,defaultView('stand'),{target:[obj.pos[0],88,0],frame:view.frame,lockFrame:view.lockFrame});
        }
        state.items.push(obj);state.selected=id;ui.tab=obj.angles?'pose':'body';ui.tool='select';closeDrawer();break;
      }
      case 'remove':
        for(const key of state.studio.keys)key.actors=key.actors.filter(o=>o.id!==item.id);
        state.items=state.items.filter(o=>o!==item);state.selected=state.items[0]?.id??null;
        if(current()&&item.handOnly)fit(vp,view,current());
        ui.tab=current()?.angles?'pose':'body';break;
      case 'preset':case 'neutral':
        // Only reframe a pristine, single-figure composition. A manually
        // composed camera must remain stable when auditioning other poses.
        if(!state.studio.enabled&&state.items.length===1&&JSON.stringify(view)===JSON.stringify(defaultView(item.pose)))state.view=defaultView(arg||'stand');
        item.pose=arg||'stand';item.angles=preset(item.pose);item.visible=true;
        ui.tool='select';ui.tab='pose';closeDrawer();break;
      case 'resetJoint':item.angles[ui.joint]=[0,0,0];poseChanged();break;
      case 'resetShape':item.shape=dimensions(item.sex,item.build);break;
      case 'resetPos':item.pos=[0,0,0];item.size=1;break;
      case 'resetRot':if(item.angles)item.angles.root=[0,0,0];else item.rot=[0,0,0];break;
      case 'mirror':
        item.angles=mirrorPose(item.angles);setJoint(ui.joint.replace(/^[RL]/,s=>s==='R'?'L':'R'));poseChanged();break;
      case 'grip':
        handShape(item.angles,ui.side,arg);setJoint(ui.side+'hand');poseChanged();if(item.handOnly)closeDrawer();break;
      case 'lens':view.ortho=false;view.fov=Number(arg);break;
      case 'projection':view.ortho=arg==='o';break;
      case 'view':{
        if(arg==='home'&&(item?.handOnly||view.hand)){ui.frameRequest='back';break;}
        if(arg==='home'){
          state.view={...defaultView(item?.pose),frame:view.frame,lockFrame:view.lockFrame};
          if(item?.angles)state.view.target=state.view.target.map((q,i)=>q+item.pos[i]);
          if(state.items.some(o=>o.type==='set'&&o.visible))Object.assign(state.view,{yaw:-14,pitch:6,span:230,fov:47,target:[0,85,0]});
        }
        else Object.assign(view,{yaw:{front:0,side:-90,back:180,top:0}[arg],pitch:arg==='top'?89.9:0,roll:0});
        break;
      }
      case 'fit':fit(vp,view,item);break;
      case 'zoom':view.span=arg==='reset'?209:clamp(view.span*(arg==='in'?.8:1.25),8,1500);break;
    }
  },['add','duplicate','remove','studio','addAnime','addHand'].includes(cmd));
}
function error(e){console.error(e);notice(e.message||'処理に失敗しました。',6500);}
document.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-do]');if(!btn||btn.disabled)return;
  e.preventDefault();action(btn.dataset.do).catch(error);
});
document.addEventListener('keydown',e=>{
  if(recording){if(e.key==='Escape')recording.abort();e.preventDefault();return;}
  if($('modal').open||e.target.matches('input,select,textarea'))return;
  if(state.studio.enabled&&e.code==='Space'){e.preventDefault();if(!e.repeat)play();return;}
  if(state.studio.enabled&&['ArrowRight','ArrowLeft'].includes(e.key)){
    pause(false);e.preventDefault();sample(state.studio.frame+(e.key==='ArrowRight'?1:-1));refresh();return;
  }
  const key=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
  const a=ctrl?{z:e.shiftKey?'redo':'undo',y:'redo',s:'save',o:'open',e:'export'}[key]:
    {v:'tool:select',g:'tool:move',r:'tool:rotate',h:'tool:pan',j:'toggle:points',f:'fit',tab:'full','?':'help',escape:ui.full?'full':'tool:select'}[key];
  if(a){e.preventDefault();action(a).catch(error);}
});
async function importBackground(files){
  notice('背景を読み込んでいます…',60000);
  const asset=await loadAsset(files),id=nextId(),key='model-'+id+'-'+Date.now();
  assets.set(key,asset);
  edit(()=>{
    delete state.view.hand;
    state.items.push({type:'background',id,name:asset.name,asset:key,pos:[0,0,-110],rot:[0,0,0],size:1,visible:true});
    state.selected=id;ui.tab='body';ui.tool='move';closeDrawer();
  },true);
  notice('背景を追加しました。配置パネルで位置と倍率を変更できます。');
}
async function openProject(file){
  notice('プロジェクトを開いています…',60000);
  const loaded=await readProject(file);
  for(const asset of assets.values())disposeAsset(asset);
  pause(false);ui.returnView=null;ui.faceView=null;assets=loaded.assets;state=loaded.state;undo.length=redo.length=0;before=null;
  ui.tab=state.view.hand||current()?.handOnly?'fingers':current()?.angles?(state.studio.enabled?'face':'pose'):'body';ui.tool='select';setJoint('Relbow');
  closeDrawer();rebuild(true);notice('プロジェクトを開きました');
}
for(const id of ['open','import'])$(id).onchange=e=>{
  const files=[...e.target.files];e.target.value='';if(!files.length)return;
  (id==='open'?openProject(files[0]):importBackground(files)).catch(error);
};
document.ondragover=e=>{e.preventDefault();$('stage').classList.add('drop');};
document.ondragleave=e=>{if(!e.relatedTarget)$('stage').classList.remove('drop');};
document.ondrop=e=>{
  e.preventDefault();$('stage').classList.remove('drop');if(recording)return;pause(false);
  const files=[...e.dataTransfer.files];
  if(files.length)(files.length===1&&/\.json$/i.test(files[0].name)?openProject(files[0]):importBackground(files)).catch(error);
};
try{
  vp=new Viewport($('viewport'));thumbs=vp.thumbnails();rebuild();
  interact(vp,ui,{state:()=>state,start,select,finish,render,closeDrawer,wheelEnd:()=>wheelTimer=setTimeout(finish,230)});
  new ResizeObserver(render).observe($('stage'));
}catch(e){
  $('stage').innerHTML='<p style="color:#222;padding:2em">3Dビューを初期化できませんでした。WebGL 2 対応のブラウザーでハードウェア アクセラレーションを有効にしてください。</p>';
  throw e;
}
