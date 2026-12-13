import * as T from 'three';

// Relative to the character style. These measurements are shared across
// expressions and studio frames. Positive tip moves the apex upward.
export const noseControls={
  height:['鼻の高さ',55,150,100],bridge:['鼻筋の高さ',40,160,100],
  width:['鼻幅',65,145,100],tip:['鼻先の上下',-100,100,0]
};
export const noseDefaults=()=>Object.fromEntries(Object.entries(noseControls).map(([k,v])=>[k,v[3]]));
const styles={
  // Face breadth, tip height above chin pivot, relief, width, bridge
  anime:[1,5.57,1.83,1,1],
  manga:[.96,5.37,2.06,1.03,1.18],
  mini:[1.075,5.77,1.34,.91,.79]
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
  for(const [i,y] of ringHeights.entries()){
    const w=sample(sections,y,1)*breadth,front=sample(sections,y,2),back=sample(sections,y,3);
    for(let j=0;j<step;j++){
      const t=Math.PI*(j*2/cols-1),a=t-.79*Math.sin(t);
      const x=w*Math.sin(a),c=Math.cos(a),v=i*step+j;
      let z=T.MathUtils.lerp(back,front,(c+1)*.5);
      if(c>0){
        const u=Math.abs(x);
        // Temple and eye sockets turn in above the cheek. Pull the corners
        // of the lips back to keep the mouth visible in three-quarter view.
        const socket=-.27*bell((u-2.9)/2.78)*bell((y-8.7)/1.64);
        const cheek=.44*bell((u-4.43)/2.19)*bell((y-5.45)/1.89);
        const lip=(.28*bell((y-2.93)/.52)+.22*bell((y-2.08)/.42))*bell(u/1.65);
        const corner=-.21*bell((u-2)/1.18)*bell((y-2.55)/1.35);
        z+=(socket+cheek+lip+corner)*T.MathUtils.smoothstep(c,0,.55);
      }
      position.setXYZ(v,x,y,z);
      // Lock the atlas to the undistorted face. Nose edits must never pull
      // the inner eye corners, moving eyelids or mouth along with them.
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
  const original=position.array.slice(),tip=new T.Vector3();
  const params=new T.Vector4();
  let signature='';
  function sync(){
    const {height,width,tip:offset,bridge:rise}=item.nose;
    const next=[height,width,offset,rise].join();
    if(signature===next)return false;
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
    const row=ringHeights.findIndex(v=>v>=8.5);
    const midline=ringHeights.map((_,i)=>point(i*step+cols/2));
    const eyes=Array.from({length:113},(_,j)=>point(row*step+cols/2+j-56));
    return [midline,eyes].map(points=>new T.TubeGeometry(new T.CatmullRomCurve3(points),136,.064,6,false));
  }
  sync();
  return {geometry:g,params,tip,sync,guides};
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
  const [w,h]=view.frame.split(':').map(Number);
  // Both the frame crop and the portrait-viewport correction in setCamera
  // change the usable area. Fit a full profile even in 9:16 and 16:9 panels.
  const ratio=w/h||aspect;
  const span=Math.max(35.5,30/ratio)*scale*Math.max(1,ratio/aspect)*Math.min(1,aspect/.83);
  Object.assign(view,{target:target.toArray(),yaw:deg(yaw),
    pitch:T.MathUtils.clamp(deg(Math.asin(T.MathUtils.clamp(dir.y,-1,1))),-89.9,89.9),
    roll:deg(Math.atan2(-up.dot(right),up.dot(top))),span,ortho:true});
}
