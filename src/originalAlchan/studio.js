import {THREE,decodeOriginalAlchanBytes,loadOriginalAlchan,updateOriginalAlchan} from './runtime.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';

const $=s=>document.querySelector(s),canvas=$('#stage'),wrap=$('#stage-wrap');
const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;
const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-4,4,4,-4,.01,200);
scene.add(new THREE.HemisphereLight(0xfff8f3,0xdde6f3,1.2));
const light=new THREE.DirectionalLight(0xffffff,1.5);light.position.set(4,7,5);scene.add(light);
const controls=new OrbitControls(camera,canvas);controls.enableDamping=true;controls.minZoom=.35;controls.maxZoom=5;
let model,ready=false,playing=false,time=0,previous=null,angle=0,frame='bust',needsRender=true;
const packedBytes=Uint8Array.from(atob($('#model-data').textContent.trim()),c=>c.charCodeAt(0));
let bytes;
const pose={blink_L:0,blink_R:0,mouth_A:0};

function status(message){$('#loading').textContent=message;$('#loading').hidden=false;}
function requireReady(){if(!ready)throw Error('モデルの読み込みを待ってください。');}
function render(){renderer.render(scene,camera);needsRender=false;}
function syncPlaying(){ $('#play').textContent=playing?'停止':'動きを再生';$('#play').setAttribute('aria-pressed',String(playing)); }
function syncFace(){
  const values=model?.face||pose;
  for(const [name,value]of Object.entries(values)){$('[data-face="'+name+'"]').value=value;$('[data-value="'+name+'"]').textContent=value.toFixed(2);}
}
function poseNow(){
  if(!ready)return;
  const gesture=$('#gesture').value,amplitude=Number($('#amount').value);
  const speech=playing?Math.max(0,Math.sin(time*8.9))*.55+.06:0;
  updateOriginalAlchan(model,time,{gesture,gestureAmount:amplitude,speech,blink:playing?undefined:0});
  if(!playing)model.setFacePose(pose);
  syncFace();needsRender=true;$('#time').value=time;$('#time-label').textContent=time.toFixed(2)+' 秒';
}
function frameCamera(){
  if(!ready)return;
  model.root.updateMatrixWorld(true);
  const head=model.root.getObjectByName('Integrated_face_and_skull')||model.root.getObjectByName('Integrated face and skull');
  const box=new THREE.Box3().setFromObject(model.root,true),hb=new THREE.Box3().setFromObject(head,true),height=hb.max.y-hb.min.y;
  const targetY=frame==='portrait'?hb.min.y+height*.56:box.max.y+height*.12-height*1.47;
  const span=frame==='portrait'?height*1.58:height*2.95;
  const aspect=wrap.clientWidth/Math.max(1,wrap.clientHeight),vertical=Math.max(span,span*.75/aspect);
  camera.left=-vertical*aspect/2;camera.right=vertical*aspect/2;camera.top=vertical/2;camera.bottom=-vertical/2;
  camera.zoom=1;camera.updateProjectionMatrix();controls.target.set(0,targetY,0);
  const distance=20;camera.position.set(Math.sin(angle)*distance,targetY,Math.cos(angle)*distance);controls.update();render();
}
function resize(){renderer.setSize(wrap.clientWidth,wrap.clientHeight,false);frameCamera();}
new ResizeObserver(resize).observe(wrap);
function setFacePose(values){
  requireReady();
  model.setFacePose(values);Object.assign(pose,model.face);
  playing=false;syncPlaying();syncFace();render();
}
function setPlaying(value){
  requireReady();const next=Boolean(value);
  if(!next)Object.assign(pose,model.face);
  playing=next;syncPlaying();
  // Pausing keeps the exact face and bones of the visible frame. Re-evaluating
  // the idle controls here would close the mouth and change the head pose.
  if(playing)poseNow();else{syncFace();needsRender=true;}
}
function download(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
for(const node of document.querySelectorAll('[data-face]'))node.addEventListener('input',()=>{setPlaying(false);setFacePose({[node.dataset.face]:Number(node.value)});});
for(const node of document.querySelectorAll('[data-camera]'))node.addEventListener('click',()=>{angle=Number(node.dataset.camera)*Math.PI/180;frameCamera();});
for(const node of document.querySelectorAll('[data-frame]'))node.addEventListener('click',()=>{frame=node.dataset.frame;frameCamera();for(const b of document.querySelectorAll('[data-frame]'))b.setAttribute('aria-pressed',String(b===node));});
$('#gesture').addEventListener('change',poseNow);$('#amount').addEventListener('input',poseNow);
$('#time').addEventListener('input',()=>{time=Number($('#time').value);poseNow();});
$('#play').addEventListener('click',()=>setPlaying(!playing));
$('#reset').addEventListener('click',()=>{setPlaying(false);time=0;$('#gesture').value='idle';$('#amount').value=.7;setFacePose({blink_L:0,blink_R:0,mouth_A:0});poseNow();angle=0;frame='bust';for(const b of document.querySelectorAll('[data-frame]'))b.setAttribute('aria-pressed',String(b.dataset.frame===frame));frameCamera();});
$('#glb').addEventListener('click',()=>download(new Blob([bytes],{type:'model/gltf-binary'}),'alchan-original-presenter.glb'));
$('#png').addEventListener('click',()=>{render();canvas.toBlob(blob=>{if(blob)download(blob,'alchan-original-pose.png');else status('PNGを作成できませんでした。もう一度お試しください。');});});
$('#transparent').addEventListener('change',()=>{wrap.classList.toggle('transparent',$('#transparent').checked);});

window.alchanOriginalStudio={
  getStatus:()=>({ready,playing,time,frame,gesture:$('#gesture').value,gestureAmount:Number($('#amount').value),faces:{...(model?.face||pose)},model:model?.item.name,bones:model?.bones.size||0}),
  setFacePose,setPlaying,
  setTime(t){requireReady();if(!Number.isFinite(t))throw TypeError('Time must be finite.');time=THREE.MathUtils.clamp(t,0,Number($('#time').max));poseNow();},
  setGesture(gesture,amount=.7){requireReady();if(!['idle','explain','point','wave'].includes(gesture))throw Error('Unknown gesture');if(!Number.isFinite(amount))throw TypeError('Gesture amount must be finite.');$('#gesture').value=gesture;$('#amount').value=THREE.MathUtils.clamp(amount,0,1);poseNow();},
  frameCamera,
  get model(){return model;},scene,camera,renderer,
};
renderer.setAnimationLoop(stamp=>{
  const dt=previous===null?0:Math.min(.1,(stamp-previous)/1000);previous=stamp;
  if(playing){time=(time+dt)%10;poseNow();}
  const cameraMoved=controls.update();if(playing||cameraMoved||needsRender)render();
});
status('アルちゃんを読み込んでいます');
window.alchanOriginalStudio.loaded=decodeOriginalAlchanBytes(packedBytes.buffer).then(buffer=>{
  bytes=new Uint8Array(buffer);
  return loadOriginalAlchan(buffer);
}).then(value=>{
  model=value;scene.add(model.root);ready=true;poseNow();resize();$('#loading').hidden=true;
  for(const element of document.querySelectorAll('button,input,select'))element.disabled=false;
  return window.alchanOriginalStudio.getStatus();
}).catch(error=>{status('読み込めませんでした：'+error.message);console.error(error);throw error;});
