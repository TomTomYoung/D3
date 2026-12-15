import {frameMetrics} from './framing.js';
import * as T from 'three';

import {faceLayout} from './features.js';
export {noseControls,noseDefaults} from './features.js';

const styles={
  // Face breadth, tip height above chin pivot, relief, width, bridge
  anime:[1,5.57,1.83,1,1],
  manga:[.96,5.37,2.06,1.03,1.18],
  mini:[1.075,5.77,1.34,.91,.79],
  alchan:[1,5.57,1.83,1,1]
};

// Horizontal sections, from the chin up. Coordinates are in head-local cm.
// [elevation, half breadth, foremost point before sculpting, back of skull]
const sections=[
  [-1.82,.05,6.82,6.71],[-1.74,1.08,7.37,5.86],[-1.39,2.09,7.92,4.22],
  [-.73,3.37,8.43,1.62],[.18,4.64,8.68,-1.86],[1.34,5.81,8.86,-5.78],
  [2.52,6.69,9.26,-8.16],[3.65,7.29,9.4,-9.34],[5.1,7.74,9.59,-10.13],
  [6.35,7.9,9.66,-10.57],[8.35,7.92,9.52,-10.89],[9.8,8.01,9.74,-11.02],
  [11.56,8.06,10.03,-11.08],[13.1,7.86,9.99,-10.91],[15.28,7.2,8.99,-10.12],
  [17.24,6.09,7.44,-8.87],[19.03,4.42,5.18,-6.85],[20.23,2.21,2.1,-3.96],
  [20.6,.05,-.86,-1.02]
];
// Cubic interpolation with limited slopes preserves the crests of the chin,
// cheeks and brow. No ridges between successive horizontal rings.
function sample(rows,y,col){
  let i=0;
  while(i+2<rows.length&&rows[i+1][0]<y)i++;
  const a=rows[i],b=rows[i+1],h=b[0]-a[0],t=(y-a[0])/h;
  const slope=j=>(rows[j+1][col]-rows[j][col])/(rows[j+1][0]-rows[j][0]);
  function tangent(j){
    if(!j||j===rows.length-1)return slope(i);
    const l=slope(j-1),r=slope(j);
    return l*r<=0?0:2*l*r/(l+r);
  }
  return T.MathUtils.lerp(a[col],b[col],t*t*(3-2*t))+h*t*(1-t)*((1-t)*tangent(i)-t*tangent(i+1));
}
const bell=x=>Math.exp(-x*x);
const cols=160,step=cols+1;
const ringHeights=sections.flatMap(([y],i)=>{
  if(!i)return [y];
  const start=sections[i-1][0];
  // Denser sampling over the full travel of the tip. Elsewhere the
  // surface has a larger radius of curvature and needs fewer rows.
  const spacing=y>=5&&y<=6.35?.045:y===8.35?.09:y<11?.25:.44;
  const count=Math.max(3,Math.ceil((y-start)/spacing));
  return Array.from({length:count},(_,j)=>start+(y-start)*(j+1)/count);
});

export function sculptFace(item){
  const [breadth,baseline,depth,radius,bridge]=styles[item.model];
  const g=new T.BufferGeometry(),count=ringHeights.length*step;
  const position=new T.BufferAttribute(new Float32Array(count*3),3);
  const uv=new T.BufferAttribute(new Float32Array(count*2),2);
  const rings=[],indices=[];
  const meridians=Array.from({length:step},(_,j)=>{
    const t=Math.PI*(j*2/cols-1),a=t-.79*Math.sin(t),c=Math.cos(a);
    return {s:Math.sin(a),c,weight:T.MathUtils.smoothstep(c,0,.55)};
  });
  for(const [i,y] of ringHeights.entries()){
    const w=sample(sections,y,1)*breadth,front=sample(sections,y,2),back=sample(sections,y,3);
    for(let j=0;j<step;j++){
      const {s,c}=meridians[j];
      const x=w*s,z=T.MathUtils.lerp(back,front,(c+1)*.5),v=i*step+j;
      position.setXYZ(v,x,y,z);
      // Fixed atlas coordinates keep the same eyelids and lips attached as
      // the surrounding mesh moves. The ear and nose do not stretch the UVs.
      uv.setXY(v,.5+Math.atan2(x,z)/2.68,(y+2.4)/23.2);
      if(i&&j){
        const k=v-step-1;
        indices.push(k,k+1,v-1,k+1,v,v-1);
      }
    }
    if(y>3&&y<11.6)rings.push(i);
  }
  const last=(ringHeights.length-1)*step;
  for(let j=1;j<cols-1;j++)indices.push(0,j+1,j,last,last+j,last+j+1);
  g.setIndex(indices);g.setAttribute('position',position);g.setAttribute('uv',uv);
  const base=position.array.slice(),original=base.slice(),tip=new T.Vector3();
  const params=new T.Vector4(),eyes={Reye:new T.Vector3(),Leye:new T.Vector3()};
  let signature='',shapeKey='',eyeLine;

  function shape(){
    const {jaw,cheek,eye,brow,mouth}=item.features;
    const {ex,ey,ew,eh,bx,by,my,cy}=faceLayout(item.model,item.features);
    eyeLine=ey;
    const mw=mouth.width/100,lip=mouth.thickness/100;
    const eyeSlope=Math.tan(T.MathUtils.degToRad(eye.tilt));
    const browSlope=Math.tan(T.MathUtils.degToRad(brow.tilt));
    for(const [i,y] of ringHeights.entries()){
      const chin=1-T.MathUtils.smoothstep(y,-1.82,2.1);
      const round=bell((y+.63)/1.51),jawline=bell((y-1.22)/2.49);
      const cheekBone=bell((y-cy)/2.54);
      const width=1+(jaw.width-100)*.006*chin+jaw.round*.0012*round+
        (jaw.angle-100)*.009*jawline+(cheek.width-100)*.01*cheekBone;
      const Y=y-(jaw.length-100)*.039*chin;
      const socket=(.27+eye.depth*.004)*bell((y-ey-.52)/(1.5*eh));
      const cheekDepth=(.44+cheek.fullness*.0069)*bell((y-cy)/1.89);
      const muzzle=mouth.depth*.0052*bell((y-my)/1.18);
      const lips=(.28*bell((y-my-.36)/.52)+.22*bell((y-my+.49)/.42))*lip;
      for(let j=0;j<step;j++){
        const {weight}=meridians[j],v=i*step+j,k=3*v;
        const x=base[k]*width,u=Math.abs(x);
        let z=base[k+2]+jaw.depth*.0087*chin;
        if(weight>0&&y<16){
          // Drive raised lids and the brow ridge from the same coordinates
          // as the drawn features. Both follow the eye spacing and tilt.
          const ax=Math.abs(uv.getX(v)-.5)*20.6;
          const lid=.155*bell((ax-ex)/(1.58*ew))*bell((y-ey-eyeSlope*(ax-ex))/(eh*1.1));
          const browY=by+(ax-bx)*browSlope+brow.arch*.005*bell((ax-bx)/1.35);
          const ridge=.16*bell((ax-bx)/(1.95*brow.width/100))*bell((y-browY)/.94);
          const recess=socket*bell((ax-ex)/(2.35*ew));
          const cheekLift=cheekDepth*bell((u-4.43)/2.19);
          const corner=-.21*bell((ax-2*mw)/1.18)*bell((y-my-mouth.curve*.0035)/1.35);
          z+=weight*(lid+ridge-recess+cheekLift+corner+
            lips*bell(ax/(1.65*mw))+muzzle*bell(ax/(2.6*mw)));
        }
        position.setXYZ(v,x,Y,z);
        original[k+2]=z;
      }
    }
  }

  // Interpolate on the actual face, so keypoint exports move with eye
  // placement and the side of the head supports the base of each ear.
  function atHeight(y,sampleRow){
    const row=ringHeights.findIndex(h=>h>=y);
    return sampleRow(row-1).lerp(sampleRow(row),(y-ringHeights[row-1])/(ringHeights[row]-ringHeights[row-1]));
  }
  function across(row,find){
    const v=row*step+cols/2;
    let j=v+1;
    while(j<v+cols/2&&find(j)<0)j++;
    return new T.Vector3().fromBufferAttribute(position,j-1).lerp(
      new T.Vector3().fromBufferAttribute(position,j),-find(j-1)/(find(j)-find(j-1)));
  }
  const temple=(y,z)=>atHeight(y,row=>across(row,j=>z-position.getZ(j))).x;
  const surface=(x,y)=>{
    const p=atHeight(T.MathUtils.clamp(y,-1.6,19.9),row=>{
      const start=row*step+cols/2;
      let j=start+1;
      while(j<start+cols/2 && position.getX(j)<Math.abs(x) && position.getX(j)>position.getX(j-1))j++;
      const a=new T.Vector3().fromBufferAttribute(position,j-1),b=new T.Vector3().fromBufferAttribute(position,j);
      if(b.x<=a.x)return a;
      return a.lerp(b,T.MathUtils.clamp((Math.abs(x)-a.x)/(b.x-a.x),0,1));
    });
    p.x*=x<0?-1:1;return p;
  };
  function sync(){
    const {jaw,cheek,eye,brow,mouth}=item.features;
    const nextShape=JSON.stringify([jaw,cheek,eye,brow,mouth]);
    const {height,width,tip:offset,bridge:rise}=item.nose;
    const next=[height,width,offset,rise].join();
    if(signature===next&&shapeKey===nextShape)return false;
    if(shapeKey!==nextShape){shapeKey=nextShape;shape();}
    signature=next;
    const top=baseline+offset*.0062,b=bridge*rise/100,w=radius*width/100,h=depth*height/100;
    params.set(top,w,h,b);
    const ridge=[
      [top-1.26,0],[top-.94,.09],[top-.62,.432],[top-.28,.866],[top-.10,.982],
      [top,1],[top+.17,.971],[top+.5,.817],
      [top+1.42,.344+.145*b],[top+2.4,.056+.152*b],[10.18,.049*b],[11.32,0]
    ];
    let apex=-Infinity;
    for(const row of rings){
      const y=ringHeights[row],dy=y-top;
      const amount=y<=ridge[0][0]||y>=11.32?0:sample(ridge,y,1)*h;
      const spread=w*(.73+.16*bell((dy+.28)/.55)+.52*T.MathUtils.smoothstep(dy,1.1,4.9));
      for(let j=cols/4;j<=3*cols/4;j++){
        const k=row*step+j,x=Math.abs(position.getX(k));
        const wing=.118*h*bell((x/w-.84)/.39)*bell((dy+.48)/.34);
        const hollow=.054*h*bell((x/w-.55)/.21)*bell((dy+.66)/.158);
        const z=original[3*k+2]+amount*bell(x/spread)+wing-hollow;
        position.setZ(k,z);
        if(j===cols/2&&Math.abs(dy)<.3&&z>apex){apex=z;tip.set(0,y,z);}
      }
    }
    const {ex,ey}=faceLayout(item.model,item.features);
    eyes.Leye.copy(atHeight(ey,row=>across(row,j=>(uv.getX(j)-.5)*20.6-ex)));
    eyes.Reye.copy(eyes.Leye);eyes.Reye.x*=-1;
    position.needsUpdate=true;
    g.computeVertexNormals();g.computeBoundingSphere();
    if(g.boundingBox)g.computeBoundingBox();
    return true;
  }
  function guides(){
    const point=i=>{
      const p=new T.Vector3().fromBufferAttribute(position,i);
      return p.addScaledVector(new T.Vector3().fromBufferAttribute(g.attributes.normal,i),.039);
    };
    const row=ringHeights.findIndex(v=>v>=eyeLine);
    const midline=ringHeights.map((_,i)=>point(i*step+cols/2));
    const eyes=Array.from({length:113},(_,j)=>point(row*step+cols/2+j-56));
    return [midline,eyes].map(points=>new T.TubeGeometry(new T.CatmullRomCurve3(points),136,.064,6,false));
  }
  sync();
  return {geometry:g,params,tip,eyes,temple,surface,sync,guides};
}

// Work in the head's basis so a posed or tilted character can be checked
// without changing any joint. The view is level with the eyes.
export function focusFace(head,view,angle,aspect=1){
  const theta=T.MathUtils.degToRad(angle);
  const q=head.getWorldQuaternion(new T.Quaternion());
  const dir=new T.Vector3(Math.sin(theta),0,Math.cos(theta)).applyQuaternion(q);
  const up=new T.Vector3(0,1,0).applyQuaternion(q);
  const yaw=Math.atan2(dir.x,dir.z);
  const right=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  const top=new T.Vector3().crossVectors(dir,right);
  const deg=T.MathUtils.radToDeg;
  const target=head.localToWorld(new T.Vector3(0,8.2,1.25));
  const scale=head.getWorldScale(new T.Vector3()).y;
  const {ratio,heightPerSpan}=frameMetrics(view,aspect);
  const span=Math.max(35.5,30/ratio)*scale/heightPerSpan;
  Object.assign(view,{target:target.toArray(),yaw:deg(yaw),
    pitch:T.MathUtils.clamp(deg(Math.asin(T.MathUtils.clamp(dir.y,-1,1))),-89.9,89.9),
    roll:deg(Math.atan2(-up.dot(right),up.dot(top))),span,ortho:true});
}
