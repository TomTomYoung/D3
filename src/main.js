import {newDoll,preset,mirrorPose,handShape,curl,joints} from './rig.js';
import {Viewport,defaultView,clamp} from './viewport.js';
import {initialState,projectFile,loadAsset,saveJson,readProject,disposeAsset} from './files.js';
import {$,selected,tools,header,historyButtons,footer,properties,scene,round,dialog,help,exportOptions} from './ui.js';
import {overlay,interact,fit} from './interact.js';
import {output} from './export.js';

let state=initialState(),assets=new Map(),vp,thumbs={},before,noticeTimer,wheelTimer,renderId;
const ui={joint:'Relbow',side:'R',tab:'pose',tool:'select',hotspots:[],full:false};
const undo=[],redo=[];
const current=()=>selected(state);
const nextId=()=>Math.max(0,...state.items.map(o=>o.id))+1;
function notice(text,ms=3200){
  $('feedback').textContent=text;$('feedback').classList.add('show');clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>$('feedback').classList.remove('show'),ms);
}
function draw(){
  cancelAnimationFrame(renderId);renderId=0;
  vp.resize(Math.max(1,$('stage').clientWidth),Math.max(1,$('stage').clientHeight));
  vp.render(state);overlay(vp,state,ui);
}
function render(){if(!renderId)renderId=requestAnimationFrame(draw);}
function refresh(reset=false){
  header(state);historyButtons(undo.length,redo.length);scene(state,thumbs);
  properties(state,ui,reset);tools(state,ui);footer(state);draw();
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
}
function select(id,joint){
  state.selected=id;
  ui.tab=current()?.type==='doll'?'pose':'body';
  if(joint)setJoint(joint);
  properties(state,ui);scene(state,thumbs);render();
}
function closeDrawer(){
  const shown=document.querySelector('aside.show');shown?.classList.remove('show');
  return !!shown&&matchMedia('(max-width:940px)').matches;
}
function edit(fn,reset=false){
  commit();start();fn();commit();rebuild(reset);
}
function poseChanged(){
  current().pose='';document.querySelector('.tile.active')?.classList.remove('active');
}
function changeSlider(key,value){
  const [type,index]=key.split('.'),item=current();
  switch(type){
    case 'size':item.size=value/100;break;
    case 'pos':item.pos[index]=value;break;
    case 'angles':item.angles[ui.joint][index]=value;poseChanged();break;
    case 'rotation':(item.angles?.root||item.rot)[index]=value;break;
    case 'shape':item.shape[index]=value/100;vp.rebuild(state.items,assets);break;
    case 'curl':curl(item.angles,ui.side,+index,value);poseChanged();break;
    case 'view':state.view[index]=value;break;
    case 'light':state.light=value;break;
  }
  if(item&&type!=='shape')vp.sync(item);
  render();
}
document.addEventListener('input',e=>{
  const el=e.target;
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
  if(el.dataset.key||el.id==='color'){
    commit();properties(state,ui);
  }else if(el.id==='joint'){
    setJoint(el.value);properties(state,ui);render();
  }else if(el.id==='projection'||el.id==='frame'){
    edit(()=>{if(el.id==='projection')state.view.ortho=el.value==='ortho';else state.view.frame=el.value;});
  }
});
async function action(key){
  const [cmd,arg]=key.split(':'),item=current(),view=state.view;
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
  if(cmd==='tab'){ui.tab=arg;properties(state,ui,true);render();return;}
  if(cmd==='hand'){
    ui.side=arg;
    if(/^[RL](hand|\d)/.test(ui.joint))setJoint(arg+ui.joint.slice(1));else setJoint(arg+'hand');
    properties(state,ui);render();return;
  }
  if(cmd==='tool'){
    ui.tool=arg;
    if(arg==='move'&&item)ui.tab='body';
    if((arg==='select'||arg==='rotate')&&item?.angles)ui.tab='pose';
    properties(state,ui,true);tools(state,ui);render();return;
  }
  edit(()=>{
    switch(cmd){
      case 'toggle':
        state[arg]=!state[arg];
        if(arg==='limit'&&state.limit){
          for(const obj of state.items)if(obj.angles)for(const [id,angles] of Object.entries(obj.angles))
            obj.angles[id]=angles.map((v,i)=>clamp(v,...joints[id].limits[i]));
        }
        break;
      case 'visible':{
        const obj=state.items.find(o=>o.id===+arg);obj.visible=!obj.visible;break;
      }
      case 'add':case 'duplicate':{
        const id=nextId(),obj=cmd==='add'?newDoll(id,'stand'):structuredClone(item);
        if(cmd==='duplicate'){obj.id=id;obj.name+=' のコピー';obj.visible=true;obj.pos[0]+=75;}
        else obj.pos[0]=state.items.filter(o=>o.type==='doll').length*78;
        state.items.push(obj);state.selected=id;ui.tab=obj.angles?'pose':'body';ui.tool='select';closeDrawer();break;
      }
      case 'remove':
        state.items=state.items.filter(o=>o!==item);state.selected=state.items[0]?.id??null;
        ui.tab=current()?.angles?'pose':'body';break;
      case 'preset':case 'neutral':
        // Only reframe a pristine, single-figure composition. A manually
        // composed camera must remain stable when auditioning other poses.
        if(state.items.length===1&&JSON.stringify(view)===JSON.stringify(defaultView(item.pose)))state.view=defaultView(arg||'stand');
        item.pose=arg||'stand';item.angles=preset(item.pose);item.visible=true;
        ui.tool='select';ui.tab='pose';closeDrawer();break;
      case 'resetJoint':item.angles[ui.joint]=[0,0,0];poseChanged();break;
      case 'resetShape':item.shape=newDoll(0).shape;break;
      case 'resetPos':item.pos=[0,0,0];item.size=1;break;
      case 'resetRot':if(item.angles)item.angles.root=[0,0,0];else item.rot=[0,0,0];break;
      case 'mirror':
        item.angles=mirrorPose(item.angles);setJoint(ui.joint.replace(/^[RL]/,s=>s==='R'?'L':'R'));poseChanged();break;
      case 'grip':
        handShape(item.angles,ui.side,arg);setJoint(ui.side+'hand');poseChanged();break;
      case 'projection':view.ortho=arg==='o';break;
      case 'view':{
        if(arg==='home')state.view={...defaultView(item?.pose),frame:view.frame};
        else Object.assign(view,{yaw:{front:0,side:-90,back:180,top:0}[arg],pitch:arg==='top'?89.9:0,roll:0});
        break;
      }
      case 'fit':fit(vp,view,item);break;
      case 'zoom':view.span=arg==='reset'?209:clamp(view.span*(arg==='in'?.8:1.25),8,1500);break;
    }
  },['add','duplicate','remove'].includes(cmd));
}
function error(e){console.error(e);notice(e.message||'処理に失敗しました。',6500);}
document.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-do]');if(!btn||btn.disabled)return;
  e.preventDefault();action(btn.dataset.do).catch(error);
});
document.addEventListener('keydown',e=>{
  if($('modal').open||e.target.matches('input,select,textarea'))return;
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
    state.items.push({type:'background',id,name:asset.name,asset:key,pos:[0,0,-110],rot:[0,0,0],size:1,visible:true});
    state.selected=id;ui.tab='body';ui.tool='move';closeDrawer();
  },true);
  notice('背景を追加しました。配置パネルで位置と倍率を変更できます。');
}
async function openProject(file){
  notice('プロジェクトを開いています…',60000);
  const loaded=await readProject(file);
  for(const asset of assets.values())disposeAsset(asset);
  assets=loaded.assets;state=loaded.state;undo.length=redo.length=0;before=null;
  ui.tab=current()?.angles?'pose':'body';ui.tool='select';setJoint('Relbow');
  closeDrawer();rebuild(true);notice('プロジェクトを開きました');
}
for(const id of ['open','import'])$(id).onchange=e=>{
  const files=[...e.target.files];e.target.value='';if(!files.length)return;
  (id==='open'?openProject(files[0]):importBackground(files)).catch(error);
};
document.ondragover=e=>{e.preventDefault();$('stage').classList.add('drop');};
document.ondragleave=e=>{if(!e.relatedTarget)$('stage').classList.remove('drop');};
document.ondrop=e=>{
  e.preventDefault();$('stage').classList.remove('drop');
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
