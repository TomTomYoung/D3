import {interior} from './interiors.js';
import * as T from 'three';
import {DEG,createRig,newDoll,poses,joints,handStyles,handShape} from './rig.js';

export const clamp=T.MathUtils.clamp;
const vec=()=>new T.Vector3();
export const world=node=>node.getWorldPosition(vec());
export const defaultView=(pose='run')=>{
  const [height,span]={run:[74,209],walk:[85,231],jump:[100,258],wave:[98,251],
    sit:[69,194],low:[50,160],think:[88,238],stand:[88,238]}[pose]||[85,238];
  return {target:[0,height,0],yaw:-49,pitch:7,roll:0,span,fov:34,ortho:false,frame:'free'};
};
export function setCamera(camera,view,aspect){
  const size=view.span/Math.min(1,aspect/.83);
  const dist=size/(2*Math.tan(view.fov*DEG/2));
  if(camera.isPerspectiveCamera){camera.aspect=aspect;camera.fov=view.fov;}
  else{
    camera.top=size/2;camera.bottom=-size/2;
    camera.right=size*aspect/2;camera.left=-camera.right;
  }
  camera.near=Math.max(.08,dist/5000);camera.far=Math.max(25000,dist*16);
  camera.updateProjectionMatrix();
  camera.position.setFromSphericalCoords(dist,DEG*(90-view.pitch),DEG*view.yaw).add(vec().fromArray(view.target));
  camera.lookAt(...view.target);camera.rotateZ(view.roll*DEG);
  camera.updateMatrixWorld(true);
}
export function cropRect(w,h,ratio){
  const [a,b]=ratio.split(':').map(Number);
  const r=a/b||w/h;
  const width=Math.min(w,h*r),height=Math.min(h,w/r);
  return {x:(w-width)/2,y:(h-height)/2,w:width,h:height};
}
function gridMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      varying vec2 world;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        world=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 world;
      float line(vec2 p){
        vec2 d=abs(fract(p-.5)-.5)/max(fwidth(p),vec2(.00001));
        return 1.-min(min(d.x,d.y),1.);
      }
      void main(){
        float fade=1.-smoothstep(75.,490.,length(world-cameraPosition.xz*.16));
        float lines=line(world/25.)*.19+line(world/100.)*.14;
        gl_FragColor=vec4(.31,.35,.39,lines*fade);
      }`
  });
}
function lightRig(scene,shadow=false){
  scene.add(new T.HemisphereLight(0xfffcf7,0xc4cedd,1.56));
  const sun=new T.DirectionalLight(0xfff8ef,2.04);
  sun.position.set(-130,350,180);sun.target.position.y=70;
  if(shadow){
    sun.castShadow=true;
    Object.assign(sun.shadow.camera,{left:-200,right:200,top:200,bottom:-200,near:4,far:900});
    sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(1024,1024);
    sun.shadow.bias=-.00021;sun.shadow.normalBias=.29;sun.shadow.radius=4;
  }
  const rim=new T.DirectionalLight(0xe7f0ff,2.21);rim.position.set(90,148,-130);
  scene.add(sun,sun.target,rim);return sun;
}
function plane(material,y){
  const obj=new T.Mesh(new T.PlaneGeometry(8000,8000),material);
  obj.rotation.x=-Math.PI/2;obj.position.y=y;return obj;
}
function contactTexture(){
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
  for(const [p,a] of [[0,.53],[.22,.39],[.52,.15],[.82,.03],[1,0]])g.addColorStop(p,'rgba(33,30,27,'+a+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);return new T.CanvasTexture(c);
}

export class Viewport{
  constructor(canvas){
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true});
    this.renderer.setPixelRatio(Math.min(2,devicePixelRatio));
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    this.scene=new T.Scene();this.sun=lightRig(this.scene,true);
    this.grid=plane(gridMaterial(),-.14);
    this.floor=plane(new T.ShadowMaterial({opacity:.13,depthWrite:false}),-.08);
    this.floor.receiveShadow=true;this.contacts=new T.Group();this.texture=contactTexture();
    this.scene.add(this.grid,this.floor,this.contacts);
    this.perspective=new T.PerspectiveCamera();this.ortho=new T.OrthographicCamera();
    this.rigs=new Map();this.ray=new T.Raycaster();this.w=this.h=0;
  }
  resize(w,h){
    if(this.w!==w||this.h!==h){this.w=w;this.h=h;this.renderer.setSize(w,h,false);}
  }
  rebuild(items,assets){
    for(const {root,dispose} of this.rigs.values()){this.scene.remove(root);dispose?.();}
    this.rigs.clear();
    this.contacts.children.forEach(c=>{c.material.dispose();c.geometry.dispose();});this.contacts.clear();
    for(const item of items){
      let rig;
      if(item.type==='doll'){
        rig=createRig(item);
        if(!item.handOnly)rig.contacts=Array.from({length:3},()=>{
          const p=plane(new T.MeshBasicMaterial({map:this.texture,transparent:true,depthWrite:false}),.01);
          this.contacts.add(p);return p;
        });
      }else{
        const root=new T.Group(),model=item.type==='set'?interior(item.layout).clone():assets.get(item.asset).model.clone();
        root.add(model);
        const sync=()=>{
          root.position.fromArray(item.pos);root.scale.setScalar(item.size);
          root.rotation.set(...item.rot.map(n=>n*DEG),'YXZ');root.updateMatrixWorld(true);
        };
        rig={root,sync,item,dispose(){if(item.type==='set')root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});}};
      }
      this.rigs.set(item.id,rig);this.scene.add(rig.root);this.sync(item);
    }
  }
  sync(item,motion){
    const rig=this.rigs.get(item.id);
    rig.sync(motion);rig.root.visible=item.visible;
    if(!rig.contacts)return;
    rig.contacts.forEach((p,i)=>{
      p.visible=item.visible;
      const pt=world(rig.nodes[['Rfoot','Lfoot','root'][i]]);
      p.position.set(pt.x,.01,pt.z);
      const scale=item.size/8000;
      p.scale.set((i===2?143:40)*scale,(i===2?128:58)*scale,1);
      p.material.opacity=i===2?.47:clamp(1-(pt.y/item.size-7)/35,0,1);
    });
  }
  render(state,clean=false){
    const {view,grid,shadow,light}=state;
    this.camera=view.ortho?this.ortho:this.perspective;
    setCamera(this.camera,view,this.w/this.h);
    this.grid.visible=grid&&!clean&&!state.studio?.enabled;
    const hand=view.hand;
    this.floor.visible=this.contacts.visible=shadow&&!clean&&!hand;
    // Isolation changes the render and pick lists, never the user's layer
    // visibility. Meshes keep their animated parent chains.
    for(const rig of this.rigs.values()){
      rig.root.visible=rig.item.visible&&(!hand||hand.id===rig.item.id);
      const side=hand?.id===rig.item.id?hand.side:null;
      if(rig.parts&&rig.focus!==side){
        for(const obj of rig.parts){
          const joint=obj.userData.joint;
          obj.visible=!side||(joint[0]===side&&/^(hand|[0-4][0-2])$/.test(joint.slice(1)));
        }
        rig.focus=side;
      }
    }
    this.sun.castShadow=!!shadow;
    this.sun.position.set(255*Math.sin(light*DEG),350,255*Math.cos(light*DEG));
    for(const rig of this.rigs.values())rig.sun?.copy(this.sun.position).sub(this.sun.target.position);
    this.renderer.render(this.scene,this.camera);
  }
  project(point){
    const v=point.clone().project(this.camera);
    return [(v.x+1)*this.w/2,(1-v.y)*this.h/2,v.z];
  }
  at(x,y){
    this.ray.setFromCamera({x:x/this.w*2-1,y:1-y/this.h*2},this.camera);
    return this.ray.ray;
  }
  pick(x,y){
    this.at(x,y);
    let nearest;
    for(const [id,rig] of this.rigs){
      if(!rig.root.visible||!rig.pickable)continue;
      const [hit]=this.ray.intersectObjects(rig.focus?rig.pickable.filter(o=>o.visible):rig.pickable,false);
      if(hit&&(!nearest||hit.distance<nearest.distance))nearest={id,joint:hit.object.userData.section?.(hit.faceIndex)??hit.object.userData.joint,distance:hit.distance};
    }
    return nearest;
  }
  thumbnails(hands=false){
    const r=this.renderer,scene=new T.Scene(),c=new T.OrthographicCamera();
    lightRig(scene);
    const out={};
    const pixel=r.getPixelRatio();r.setPixelRatio(1);r.setSize(240,216,false);
    for(const key of hands?Object.keys(handStyles):poses.map(([k])=>k)){
      const obj=newDoll(1,hands?'stand':key);
      if(hands){obj.handOnly='R';obj.hands.detail=true;handShape(obj.angles,'R',key);}
      const rig=createRig(obj);scene.add(rig.root);
      const bounds=new T.Box3().setFromObject(rig.root,true);
      const center=bounds.getCenter(vec()),size=bounds.getSize(vec());
      const angle={stand:-18,run:-63,walk:-53,low:-47,sit:-54,wave:-12,jump:-34,think:-20}[key];
      if(hands)setCamera(c,{...defaultView(),target:center.toArray(),yaw:-147,pitch:9,span:Math.max(size.y,size.x,size.z)*1.14},240/216);
      else setCamera(c,{...defaultView(),target:center.toArray(),yaw:angle,pitch:6,span:Math.max(size.y,137,.85*size.z,.85*size.x)*1.08},240/216);
      r.render(scene,c);
      out[key]=r.domElement.toDataURL();scene.remove(rig.root);rig.dispose();
    }
    r.setPixelRatio(pixel);r.setSize(Math.max(this.w,1),Math.max(this.h,1),false);
    return out;
  }
}

// Solve in world space, retaining the bend direction of the existing limb.
// Resolve hinge flexion before shoulder twist to avoid a singularity at a
// 90-degree elbow. The local Y twist of the forearm is left unchanged.
export function solveIK(rig,id,target,limit=true){
  const s=id[0],isArm=id.endsWith('hand');
  const upper=s+(isArm?'arm':'leg'),mid=s+(isArm?'elbow':'knee');
  const a=rig.nodes[upper],b=rig.nodes[mid],c=rig.nodes[id];
  const start=world(a),elbow=world(b),end=world(c);
  const len1=start.distanceTo(elbow),len2=elbow.distanceTo(end);
  const dir=target.clone().sub(start);
  if(dir.length()<.001)return;
  const dist=clamp(dir.length(),Math.abs(len1-len2)+.1,len1+len2-.002);
  dir.normalize();
  const previous=end.clone().sub(start).normalize();
  const pole=elbow.sub(start).addScaledVector(previous,-elbow.dot(previous));
  if(pole.length()<.35)pole.set(0,0,isArm?-1:1).applyQuaternion(a.getWorldQuaternion(new T.Quaternion()));
  pole.addScaledVector(dir,-pole.dot(dir)).normalize();
  const along=(len1**2-len2**2+dist**2)/(2*dist);
  const bend=start.clone().addScaledVector(dir,along).addScaledVector(pole,Math.sqrt(Math.max(0,len1**2-along**2)));
  const upperDir=bend.clone().sub(start).normalize();
  const lowerDir=start.clone().addScaledVector(dir,dist).sub(bend).normalize();
  const flex=Math.acos(clamp(upperDir.dot(lowerDir),-1,1));
  const old=rig.item.angles[mid];
  const z=clamp(old[2]*DEG,-Math.min(flex,Math.PI-flex),Math.min(flex,Math.PI-flex));
  let x=(isArm?-1:1)*Math.acos(clamp(Math.cos(flex)/Math.cos(z),-1,1))/DEG;
  if(limit)x=clamp(x,...joints[mid].limits[0]);
  rig.item.angles[mid]=[x,old[1],z/DEG];
  b.rotation.set(x*DEG,old[1]*DEG,z,'XZY');
  const orientation=a.getWorldQuaternion(new T.Quaternion());
  const oldDir=new T.Vector3(0,-1,0).applyQuaternion(orientation);
  orientation.premultiply(new T.Quaternion().setFromUnitVectors(oldDir,upperDir));
  const projected=v=>v.addScaledVector(upperDir,-v.dot(upperDir)).normalize();
  const from=projected(new T.Vector3(0,-1,0).applyQuaternion(b.quaternion).applyQuaternion(orientation));
  const to=projected(lowerDir);
  const twist=Math.atan2(upperDir.dot(vec().crossVectors(from,to)),from.dot(to));
  orientation.premultiply(new T.Quaternion().setFromAxisAngle(upperDir,twist));
  orientation.premultiply(a.parent.getWorldQuaternion(new T.Quaternion()).invert());
  const e=new T.Euler().setFromQuaternion(orientation,'YXZ');
  const norm=v=>T.MathUtils.euclideanModulo(v+180,360)-180;
  const candidates=[[e.x/DEG,e.y/DEG,e.z/DEG],[180-e.x/DEG,e.y/DEG+180,e.z/DEG+180]].map(v=>v.map(norm));
  const cost=v=>v.reduce((sum,n,i)=>sum+norm(n-rig.item.angles[upper][i])**2,0);
  rig.item.angles[upper]=candidates.sort((l,r)=>cost(l)-cost(r))[0].map((n,i)=>limit?clamp(n,...joints[upper].limits[i]):n);
  rig.sync();
}
