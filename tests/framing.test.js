import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {defaultView,setCamera,cropRect} from '../src/viewport.js';
import {frameMetrics,studyLens} from '../src/framing.js';
import {createRig,newDoll} from '../src/rig.js';
import {reachState} from '../src/cameraStudy.js';
import {keypoints,coordinates} from '../src/export.js';
import {fit} from '../src/interact.js';
import {initialState,projectFile,readProject} from '../src/files.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} should be ${b}`);
function sample(view,w,h,point){
  const camera=view.ortho?new T.OrthographicCamera():new T.PerspectiveCamera();
  setCamera(camera,view,w/h);
  const rect=cropRect(w,h,view.frame);
  const p=point.clone().project(camera);
  return [(w*(1+p.x)/2-rect.x)/rect.w,(h*(1-p.y)/2-rect.y)/rect.h,
    camera.position.distanceTo(new T.Vector3(...view.target))];
}
for(const ortho of [false,true])test('A fixed panel preserves the shot after a window resize / '+ortho,()=>{
  for(const frame of ['16:9','9:16','128:91','91:128','4:3','3:4','1:1']){
    const view={...defaultView(),frame,ortho,yaw:28,roll:9,pitch:-7};
    const point=new T.Vector3(22,118,45);
    const reference=sample(view,1600,720,point);
    for(const [w,h] of [[375,800],[900,700],[1920,540]]){
      sample(view,w,h,point).forEach((v,i)=>close(v,reference[i]));
    }
  }
});
test('10 cm at 50 cm in front of the target measures 120 px on a 1200 px high frame at 90 degrees',()=>{
  const view={...defaultView(),frame:'4:3',span:200,yaw:0,pitch:0,fov:90,target:[0,0,0]};
  for(const [w,h] of [[1600,1200],[385,700],[1080,600]]){
    for(const z of [0,50]){
      const [x,y,d]=sample(view,w,h,new T.Vector3(0,10,z));
      close(x,.5);close(d,100);close((.5-y)*1200,z?120:60);
    }
  }
});

test('The two ruler planes pass through the eyes and the middle finger joint',()=>{
  const state=reachState({fov:90}),item=state.items[0];
  // Facial texture generation requires a canvas. Landmarks use the same rig.
  item.face.enabled=false;
  const points=keypoints(createRig(item));
  close(points.Reye.z,state.view.target[2]);
  assert.ok(Math.abs(points.R20.z-points.Reye.z-50)<.01);
  assert.deepEqual(studyLens({fov:'NaN',span:0,ortho:'false'}),studyLens());
});

test('Older projects retain the viewport crop. New panel locks survive save and reopen',async()=>{
  const state=initialState();
  state.view.frame='16:9';
  async function reload(){
    const project=await projectFile(state,new Map());
    return (await readProject(new Blob([JSON.stringify(project)]))).state.view;
  }
  assert.equal((await reload()).lockFrame,true);
  delete state.view.lockFrame;
  const old=await reload();
  assert.equal(old.lockFrame,false);
  const aspect=.5,m=frameMetrics(old,aspect);
  close(m.viewportHeight,old.span*.83/aspect);
  close(m.viewportFov,old.fov);
  close(m.height,m.viewportHeight*aspect/(16/9));
  state.view.lockFrame='true';
  await assert.rejects(reload);
});

test('Changing the viewport preserves all 67 exported points and the crop projection',()=>{
  const rig=createRig(newDoll(1));
  for(const ortho of [true,false]){
    const view={...defaultView(),ortho,frame:'128:91',roll:13};
    function output(w,h){
      const camera=ortho?new T.OrthographicCamera():new T.PerspectiveCamera();
      setCamera(camera,view,w/h);
      const vp={w,h,camera,rigs:new Map([[1,rig]]),project(pt){
        const p=pt.clone().project(camera);return [(1+p.x)*w/2,(1-p.y)*h/2,p.z];
      }};
      fit(vp,view,rig.item);
      setCamera(camera,view,w/h);
      return coordinates(vp,cropRect(w,h,view.frame),1280,910);
    }
    const a=output(1600,720),b=output(375,820);
    assert.deepEqual(a.figures,b.figures);
    assert.equal(Object.keys(a.figures[0].points).length,67);
    assert.ok(Object.values(a.figures[0].points).every(p=>p.inFrame));
    a.camera.projectionMatrix.forEach((v,i)=>close(v,b.camera.projectionMatrix[i]));
    assert.deepEqual(a.camera.position,b.camera.position);
  }
});
