import * as T from 'three';
import {faceLayout,featureDefaults} from './features.js';

export const expressions={
  normal:['通常',100,100,5,0,0],smile:['笑顔',78,78,85,28,20],
  wink:['ウィンク',0,92,77,14,14],angry:['怒り',85,85,-58,9,-91],
  sad:['困る',77,77,-68,3,77],surprise:['驚き',100,100,-8,82,98]
};
export const faceChannels={eyeR:[0,100],eyeL:[0,100],smile:[-100,100],mouth:[0,100],brow:[-100,100],gazeX:[-100,100],gazeY:[-100,100]};
export function expression(id){
  const [,eyeR,eyeL,smile,mouth,brow]=expressions[id];
  return {eyeR,eyeL,smile,mouth,brow};
}
export const faceDefaults=()=>({enabled:false,hideHair:false,tucked:false,hair:'bob',hairColor:'#29466b',iris:'#247c8a',gazeX:0,gazeY:0,...expression('normal')});

// The UV seam is at the back of the skull. Eyelids mask the iris and highlights
// in head-local coordinates, so a turned head retains the same expression.
function unwrap(source){
  const g=source.toNonIndexed(),p=g.attributes.position,uv=[];
  for(let i=0;i<p.count;i+=3){
    const angles=[0,1,2].map(j=>Math.atan2(p.getX(i+j),p.getZ(i+j)));
    const seam=Math.max(...angles)-Math.min(...angles)>Math.PI;
    for(let j=0;j<3;j++){
      const a=angles[j]+(seam&&angles[j]<0?2*Math.PI:0);
      uv.push(.5+a/2.68,(p.getY(i+j)+2.4)/23.2);
    }
  }
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return g;
}
const basic=featureDefaults();
const radians=T.MathUtils.degToRad;
function paint(c,f,m,model,features){
  const inked=model&&model!=='classic';
  const design=inked?features:basic;
  const {eye,brow:eyebrow,mouth:lips,cheek}=design;
  const {ex,ey,ew,eh,bx,by,my,cy}=faceLayout(model,design);
  const k='#262234',dark='#201e30',pink='#bd535b';
  c.setTransform(1,0,0,1,0,0);
  c.fillStyle='white';c.fillRect(0,0,768,768);
  c.setTransform(768/20.6,0,0,-768/23.2,384,768-2.4*768/23.2);
  c.lineJoin='round';c.lineCap='round';
  const oval=(x,y,w,h,col)=>{
    c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=col;c.fill();
  };
  const stroke=(col,width)=>{c.strokeStyle=col;c.lineWidth=width;c.stroke();};
  const smile=f.smile/100,mouth=Math.max(f.mouth/100,m.talk||0),brow=f.brow/100;
  for(const side of [-1,1]){
    c.save();c.scale(side,1);
    // Keep the cheek tint independent of lid width, eye rotation and blink.
    c.save();c.translate(3.82,cy);
    const glow=c.createRadialGradient(0,0,.06,0,0,2.45);
    glow.addColorStop(0,'rgba(250,131,124,'+(.15+Math.max(0,smile)*.19)*cheek.blush/100+')');
    glow.addColorStop(1,'rgba(255,183,165,0)');oval(0,0,2.55,1.95,glow);c.restore();
    c.save();c.translate(ex,ey);
    if(inked){c.rotate(radians(eye.tilt));c.scale(ew,eh);}
    const open=(side===-1?f.eyeR:f.eyeL)/100*(1-(m.blink||0));
    const high=1.47*open,low=1.53*open;
    const outer=.31-.22*brow;
    const lash=()=>{
      c.beginPath();c.moveTo(-1.94,-.02);c.bezierCurveTo(-1.51,high*1.29+.26,1.01,high*1.35+.11,1.91,outer);
    };
    if(open>.055){
      lash();c.bezierCurveTo(1.58,-low*1.48,-1.29,-low*1.19,-1.94,-.02);
      c.fillStyle='#fff';c.fill();c.save();c.clip();
      // Counter-rotate the gaze and glints inside the rotated eyelid mask.
      const dx=side*f.gazeX/100*1.1,dy=f.gazeY/100*.82;
      const t=radians(eye.tilt),ratio=inked?eh/ew:1;
      c.translate(-.18+dx*Math.cos(t)+dy*Math.sin(t)*ratio,.12+dy*Math.cos(t)-dx*Math.sin(t)/ratio);
      const size=eye.iris/100;
      c.scale(size,size);c.rotate(-t);
      const x=0,y=0;
      const grad=c.createLinearGradient(0,1.12,0,-1.29);
      grad.addColorStop(0,dark);grad.addColorStop(.67,f.iris);grad.addColorStop(1,'#82d5db');
      oval(x,y,1.28,1.71,k);oval(x,y,1.14,1.55,grad);oval(x,y+.18,.62*eye.pupil/100,1.03*eye.pupil/100,dark);
      oval(x-.38*side,y+.73,.37,.39,'white');oval(x+.52*side,y-.59,.16,.15,'#fafaff');
      if(inked){
        c.beginPath();c.moveTo(x-.65,y-.93);c.quadraticCurveTo(x,y-1.45,x+.61,y-.92);
        stroke('#b0f4ee',.105);oval(x-.53*side,y-.56,.09,.11,'white');
        oval(x+.75*side,y+.32,.22,.11,'#fafaff');
      }
      c.restore();
      c.beginPath();c.moveTo(.64,-low*.88);c.quadraticCurveTo(1.54,-low*.72,1.91,outer);stroke(k,.1);
    }
    lash();stroke(k,.28*eye.lash/100);
    c.beginPath();c.moveTo(.32,high*.94+.18);c.quadraticCurveTo(1.23,high*1.12+.18,2.19+.07*eye.lash/100,outer+.28*eye.lash/100);c.lineTo(1.78,outer-.23*eye.lash/100);c.fillStyle=k;c.fill();
    c.beginPath();c.moveTo(1.53,outer+high*.46);c.lineTo(1.98,outer+high*.49+.26);stroke(k,.17*eye.lash/100);
    c.restore();
    if(inked){
      c.translate(bx,by);c.rotate(radians(eyebrow.tilt));c.scale(eyebrow.width/100,1);
      const left=-.28+1.18*brow,right=.04-.21*brow;
      const peak=.76+.61*brow+eyebrow.arch*.013;
      const w=.26*eyebrow.weight/100;
      c.beginPath();c.moveTo(-1.88,left);
      c.quadraticCurveTo(-.10,peak+w,1.97,right);
      c.bezierCurveTo(.68,right*.32+peak*.58-w*.49,-.65,left*.4+peak*.49-w*.52,-1.79,left-w*.66);
      c.closePath();c.fillStyle=k;c.fill();stroke(k,.045);
    }else{
      c.translate(ex,ey);c.beginPath();c.moveTo(-1.83,2.63+1.18*brow);
      c.quadraticCurveTo(.16,3.67+.61*brow,1.86,2.95-.21*brow);stroke(k,.24);
    }
    c.restore();
  }
  const y=my,wide=((inked?1.36:1.62)+.44*smile-.48*mouth+Math.max(0,smile)*.38)*lips.width/100;
  const lift=.65*smile+.0044*lips.curve,arc=-.34*smile-.0025*lips.curve;
  const lip=lips.thickness/100;
  // Limit the opening when the lip line has been lowered towards a short chin.
  const opening=Math.min(mouth*lips.opening/100,(my+1.08+lift+arc)/2.1);
  c.beginPath();c.moveTo(-wide,y+lift);
  c.quadraticCurveTo(0,y+arc+opening*.54,wide,y+lift);
  if(mouth>.025){
    c.quadraticCurveTo(0,y+arc-4.2*opening,-wide,y+lift);
    c.fillStyle='#7d343f';c.fill();stroke(pink,.13*lip);c.save();c.clip();
    oval(0,y-1.86*opening,wide*.87,opening*.86,'#f28d91');c.restore();
  }else if(inked){
    c.quadraticCurveTo(0,y+arc-.29*lip,-wide,y+lift);
    c.fillStyle='#913e47';c.fill();stroke('#913e47',.057*lip);
    oval(0,y-.39-.20*lip+(lift+arc)*.5,wide*.34,.075*lip,'#f2d9d2');
  }else stroke(pink,.175);
}

function hairGeometry(style,inked,tucked){
  const coords=[],indices=[],colors=[];
  const length=style==='short'?5.2:style==='long'?31:14;
  // Layered curved locks follow the cranium and taper below the hairline.
  function patch(around,down,fn){
    const start=coords.length/3;
    for(let k=0;k<=down;k++)for(let j=0;j<=around;j++){
      const [x,y,z,h]=fn(j/around,k/down);
      coords.push(x,y,z);colors.push(h,h,h);
      if(k&&j){
        const a=start+k*(around+1)+j;
        indices.push(a-around-2,a-1,a,a-around-2,a,a-around-1);
      }
    }
  }
  const surface=(a,t,len,r,shade)=>{
    // Keep the near eye visible in profile. Only the hanging side locks
    // sweep back, leaving the bangs and the parting in place.
    if(inked)a+=Math.sign(a)*.26*T.MathUtils.smoothstep(t,.85,1.26)*Math.exp(-(((Math.abs(a)-.86)/.57)**2));
    const phi=.005+Math.min(t,1)*1.55,extra=Math.max(0,t-1)*len;
    if(tucked){
      const y=10.4+12.13*Math.cos(phi)-extra;
      const gather=(1-T.MathUtils.smoothstep(y,7.8,13.3))*T.MathUtils.smoothstep(Math.abs(a),.53,.85);
      a+=Math.sign(a)*gather*.76*(1-T.MathUtils.smoothstep(Math.abs(a),1.01,Math.PI));
    }
    const w=Math.sin(phi)*r+.15*(1-Math.exp(-extra*.29))-.005*extra;
    return [Math.sin(a)*9.05*w,10.4+12.13*Math.cos(phi)-extra,-.76+Math.cos(a)*11.81*w-.035*extra,shade];
  };
  patch(80,24,(u,v)=>{
    const a=(u-.5)*Math.PI*2,side=T.MathUtils.smoothstep(Math.abs(a),.72,1.18);
    return surface(a,v*(.78+side*1.02),length,1,.77);
  });
  for(let i=0;i<26;i++){
    const angle=(i+.5)/26*Math.PI*2-Math.PI,front=Math.abs(angle)<.9;
    const len=length*(.91+.095*Math.sin(i*2.7));
    patch(7,19,(u,v)=>{
      const taper=Math.pow(1-Math.pow(v,5),.62);
      const a=angle+(u-.5)*.43*taper+.28*(1-v)+.045*Math.sin(i*7)*v+.045*Math.cos(v*6+i);
      const height=front?.935+.108*Math.sin(i*7.6):1.99+.1*Math.cos(5*i);
      const t=.09+height*v-.09*v;
      const curve=Math.sin(u*Math.PI);
      const shine=(inked?1.12:.33)*Math.exp(-Math.pow((t-.56-.014*Math.sin(i*7))/.055,2));
      return surface(a,t,front?11:len,1.015+.04*curve+.018*v,(inked?.61+.56*curve:.84+.24*curve)+shine+.08*Math.sin(i*8));
    });
  }
  const g=new T.BufferGeometry();g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();return g;
}
export function makeFace({item,head,skullMesh,mesh,geometry,shell}){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=768;
  const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
  if(!skullMesh.geometry.attributes.uv)skullMesh.geometry=geometry('unwrapped'+item.sex+item.model,()=>unwrap(skullMesh.geometry));
  const faceMat=shell.clone();faceMat.map=texture;skullMesh.material=faceMat;
  const hairMat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.64});
  faceMat.emissive.set(0x262222);faceMat.emissiveMap=texture;
  const styled=item.model!=='classic',tucked=styled&&item.face.tucked;
  const style=styled&&item.face.hideHair?'none':item.face.hair;
  const hair=style==='none'?null:mesh(head,geometry('hair'+style+item.model+tucked,()=>hairGeometry(style,styled,tucked)),hairMat);
  let previous='';
  return {
    sync(motion){
      const face=item.face;
      faceMat.color.copy(shell.color);
      hairMat.color.set(face.hairColor);
      if(hair)hair.rotation.z=motion.sway||0;
      const {eye,brow,cheek,mouth}=item.features;
      const signature=JSON.stringify([face,eye,brow,cheek,mouth,motion.blink||0,motion.talk||0]);
      if(previous!==signature){paint(ctx,face,motion,item.model,item.features);texture.needsUpdate=true;previous=signature;}
    },
    dispose(){texture.dispose();faceMat.dispose();hairMat.dispose();}
  };
}
