import test from 'node:test';
import assert from 'node:assert/strict';
import {newAlchan,createAlchanModel,updateAlchanPose,alchanGestures} from '../src/alchan.js';
import {joints} from '../src/rig.js';
import {initialState,projectFile,readProject} from '../src/files.js';
import {sculptFace} from '../src/sculpt.js';

test('Alchan identity and high-neck outfit survive the actual D3 project reader',async()=>{
  const st=initialState();st.items=[newAlchan(1)];
  const saved=await projectFile(st,new Map());
  const file=new File([JSON.stringify(saved)],'alchan.d3.json');
  const loaded=await readProject(file);
  assert.deepEqual(loaded.state.items[0],st.items[0]);
  assert.equal(loaded.state.items[0].model,'alchan');
  assert.equal(loaded.state.items[0].outfit.top,'highneck');
});

test('presenter gestures stay within the editor joint limits and sample deterministically',()=>{
  const model=createAlchanModel();
  for(const gesture of alchanGestures){
    updateAlchanPose(model,3.4,{gesture,speech:.8});
    const a=JSON.stringify(model.item.angles);
    updateAlchanPose(model,18,{gesture:'wave'});
    updateAlchanPose(model,3.4,{gesture,speech:.8});
    assert.equal(JSON.stringify(model.item.angles),a);
    for(const [id,values] of Object.entries(model.item.angles))for(let axis=0;axis<3;axis++){
      const [lo,hi]=joints[id].limits[axis];
      assert.ok(values[axis]>=lo&&values[axis]<=hi,`${gesture} ${id} ${axis}`);
    }
    for(const mesh of model.parts)for(const v of mesh.geometry.attributes.position.array)assert.ok(Number.isFinite(v));
  }
  model.dispose();
});

test('facial surfaces stay attached and finite when sampling near a narrow temple',()=>{
  const o=newAlchan();o.features.jaw.width=55;o.features.cheek.width=87;
  const face=sculptFace(o);
  for(let y=-1.6;y<=19.9;y+=.5)for(let x=-8;x<=8;x+=.5){
    const p=face.surface(x,y);
    assert.ok(p.toArray().every(Number.isFinite));
    assert.ok(Math.abs(p.x)<=8.1);
  }
  face.geometry.dispose();
});
