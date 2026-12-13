import * as T from 'three';

export const handDefaults=()=>({detail:false,size:1,width:1,length:1,girth:1,nail:1,creases:true,digits:Array.from({length:5},()=>({length:1,girth:1}))});
export const digitLengths=[[3.43,2.85,2.35],[4.22,2.5,2.08],[4.59,2.92,2.18],[4.28,2.74,2.05],[3.49,2.06,1.78]];
const radius=[1.18,.936,.98,.92,.79];
const knuckles=[[.82,-2.47,2.03],[0,-9.08,2.83],[.02,-9.4,.91],[.04,-9.05,-1.02],[.31,-8.22,-2.79]];
const v3=(x,y,z)=>new T.Vector3(x,y,z);
const TAU=Math.PI*2;
const rad=Math.PI/180;

export function newHandParts(){
  const objects=[],updates=[];
  const own=obj=>{objects.push(obj);return obj;};
  const nail=own(new T.MeshStandardMaterial({roughness:.35,color:0xffded7,vertexColors:true}));
  const line=own(new T.MeshStandardMaterial({roughness:1,color:0xb47c68}));
  return {nail,line,own,updates,dispose(){objects.forEach(o=>o.dispose());}};
}

// All fingers share the body's joint IDs. Here the signed X axis points to
// the back of the hand, local -Y to the fingertips and +Z toward the thumb.
export function buildHand({s,item,node,hand,mesh,shell,tips,details}){
  const d=s==='R'?-1:1;
  const {nail,line,own,updates}=details;
  const cfg=item.hands;
  const thickness=cfg.girth,W=cfg.width;
  hand.scale.setScalar(cfg.size);
  const palmRows=[
    [item.handOnly?3.3:1.1,2.17,2.55,-.18], [.25,2.06,2.53,-.13],[-.85,1.94,2.68,-.1],
    [-1.8,1.84,2.98,-.07],[-3.1,1.79,3.47,.07],[-4.5,1.71,3.73,.08],
    [-5.7,1.64,3.84,.04],[-6.6,1.49,3.89,.02],[-7.5,1.35,3.91,.01],
    [-8.2,1.29,3.94,.015],[-8.84,1.16,3.9,.04],[-9.48,.86,3.83,.08],[-9.99,.52,3.64,.12],[-10.15,.008,3.48,.13]
  ];
  function palm(k,a){
    const [y,rx,rz,z0]=palmRows[k];
    const u=Math.sin(a),c=Math.cos(a);
    const z=rz*Math.sign(u)*Math.pow(Math.abs(u),.89)+z0;
    const heel=Math.exp(-((y+4.1)**2)/8);
    const pad=Math.exp(-((y+8.1)**2)/2.2);
    let x=rx*Math.sign(c)*Math.pow(Math.abs(c),.73-.23*Math.max(0,(-y-5)/5));
    if(c<0){
      x+=c*(heel*(1.15*Math.exp(-((z-2.13)**2)/2.1)+.59*Math.exp(-((z+2.63)**2)/2)-.47)+pad*(.25+.1*Math.cos(3.22*z-2.9)));
    }else{
      const tendon=.087*Math.pow(Math.max(0,Math.cos(3.26*z-3.05)),2)*Math.pow(Math.sin(k/14*Math.PI),2);
      x+=(tendon+pad*.16*Math.cos(3.3*z-3.07))*c;
    }
    const arch=Math.max(0,(-y-5)/5);
    const taper=arch*(.082*z*z-.106*z);
    return v3(x*d*thickness,y+taper,z*W);
  }
  function surface(parent,cols,rows,mat,fn,{wrap=true,reverse=false,dynamic=false}={}){
    const geom=own(new T.BufferGeometry());
    const pos=new T.BufferAttribute(new Float32Array(cols*rows*3),3);
    const idx=[];
    for(let i=1;i<rows;i++)for(let j=0;j<cols-(wrap?0:1);j++){
      const a=(i-1)*cols+j,b=(i-1)*cols+(j+1)%cols;
      if(reverse)idx.push(a,b+cols,b,a,a+cols,b+cols);
      else idx.push(a,b,b+cols,a,b+cols,a+cols);
    }
    geom.setIndex(idx);geom.setAttribute('position',pos);
    const update=()=>{
      for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
        const v=fn(i,j/(wrap?cols:cols-1));
        pos.setXYZ(i*cols+j,v.x,v.y,v.z);
      }
      pos.needsUpdate=true;geom.computeVertexNormals();geom.computeBoundingSphere();
      if(geom.boundingBox)geom.computeBoundingBox();
    };
    if(dynamic)updates.push(update);else update();
    return mesh(parent,geom,mat);
  }
  function crease(parent,pts,r=.025){
    if(!cfg.creases)return;
    const g=own(new T.TubeGeometry(new T.CatmullRomCurve3(pts),18,r,6,false));
    const m=mesh(parent,g,line);m.castShadow=false;
  }
  const base=surface(hand,64,palmRows.length,shell,(k,u)=>palm(k,TAU*u),{reverse:d<0});
  const normal=base.geometry.attributes.normal;
  const n=v3();
  for(let i=8*64;i<normal.count;i++){
    n.fromBufferAttribute(normal,i);
    const k=Math.floor(i/64);
    n.y*=Math.max(.04,1-(k-8)*.45);
    n.normalize();normal.setXYZ(i,n.x,n.y,n.z);
  }
  if(item.handOnly){
    surface(hand,64,4,shell,(k,u)=>{
      const v=palm(0,u*TAU);
      const f=[1,.987,.93,.0001][k];
      return v3(v.x*f,3.3+[0,.095,.14,.14][k],v.z*f);
    },{reverse:d>0});
  }
  // Three palmar flexion lines follow the actual raised surface of the pads.
  for(const [from,to,k0,k1,bend] of [[-.99,.47,8.4,8.9,-.38],[-.68,.86,6.4,8.1,.46],[.02,.89,3,7.6,.96]]){
    const pts=[];
    for(let j=0;j<=20;j++){
      const t=j/20,a=Math.PI-(from+(to-from)*t),k=k0+(k1-k0)*t+bend*Math.sin(t*Math.PI);
      const i=Math.floor(k),p=palm(i,a).lerp(palm(i+1,a),k-i);p.x-=d*.01;pts.push(p);
    }
    crease(hand,pts,.021);
  }
  // Proximal and distal sections include a small compression fold. Each
  // knuckle is bridged by a ring at half the relative joint rotation.
  for(let i=0;i<5;i++){
    const [x,y,z]=knuckles[i],bones=[],lens=digitLengths[i].map(q=>q*cfg.length*cfg.digits[i].length);
    const r=radius[i]*thickness*cfg.digits[i].girth;
    for(let k=0;k<3;k++){
      const parent=k?bones[k-1]:hand;
      const b=k?node(s+i+k,parent,0,-lens[k-1]):node(s+i+k,parent,-d*x,y,z*W);
      bones.push(b);
    }
    tips[s+i]={parent:bones[2],length:lens[2],end:lens[2]};
    const rings=[];
    for(let k=0;k<3;k++){
      const rows=k===2?
        [[0,.825],[.13,.8],[.29,.77],[.49,.755],[.68,.73],[.8,.65],[.89,.536],[.957,.344],[.992,.16],[1,.006]]:
        k===1?[[0,.927],[.1,.9],[.23,.84],[.54,.8],[.76,.79],[.91,.83]]:
        [[-.46,.31],[-.3,.89],[-.155,1.04],[0,1.075],[.145,1.05],[.29,.999],[.57,.925],[.76,.90],[.88,.94]];
      for(const [t,w] of rows)rings.push({k,t,w});
    }
    const transforms=bones.map(()=>new T.Matrix4()),half=bones.map(()=>new T.Quaternion());
    updates.push(()=>{
      for(let k=0;k<3;k++){
        transforms[k].copy(k?transforms[k-1]:new T.Matrix4()).multiply(bones[k].matrix);
        half[k].identity().slerp(bones[k].quaternion,.5);
        if(k)half[k].premultiply(new T.Quaternion().setFromRotationMatrix(transforms[k-1]));
      }
    });
    const count=24;
    const finger=surface(hand,count,rings.length,shell,(row,u)=>{
      const {k,t,w}=rings[row],a=TAU*u,c=Math.cos(a),q=Math.sin(a);
      const flatten=k===2&&c>0?.94:1;
      const pad=k===2&&t>.15?-.106*Math.sin((t-.15)*Math.PI/.85):0;
      const pt=v3(d*r*(w*flatten*c+pad),0,r*w*q*.97);
      // The thumb metacarpal fans out of the thenar pad instead of
      // forming a separate round peg at the base of the thumb.
      if(!i&&!k){
        const a=Math.max(0,t),h=T.MathUtils.smoothstep(t,-.22,.92);
        const f=T.MathUtils.smootherstep(t,-.46,.82);
        const center=v3(0,-a*lens[0],0).applyMatrix4(transforms[0]);
        const anchor=v3(-d*(.18+.51*f),y-t*4.16,(.68+1.59*f)*W);
        center.lerp(anchor,1-f);
        const spread=1.19*Math.sin(Math.PI*(t+.46)/1.46)**2;
        const pt=v3(d*c*r*(w+.22*spread),0,q*r*(w+.28*spread));
        pt.applyQuaternion(new T.Quaternion().slerp(bones[0].quaternion,h));
        const web=Math.max(0,-q)*spread;
        pt.y-=web*1.84;
        pt.z+=web*.68;
        pt.z+=Math.max(q,0)*Math.sin(Math.PI*(t+.46)/1.46)*.32;
        return pt.add(center);
      }
      // Anchor the first rings in the palm, even at high MCP flexion.
      if(k===0&&t<0)return v3(-d*x*.48+pt.x,y-t*3.6,z*W*(1+t*.44)+pt.z);
      if(t===0)return pt.applyQuaternion(half[k]).add(v3().setFromMatrixPosition(transforms[k]));
      pt.y=-t*lens[k];
      return pt.applyMatrix4(transforms[k]);
    },{reverse:d<0,dynamic:true});
    // Blend shading across the metacarpal junction. On flexion the
    // knuckle itself must keep the normals of the articulated rings.
    if(i===0)updates.push(()=>{
      const normals=finger.geometry.attributes.normal;
      const coords=finger.geometry.attributes.position;
      const n=v3(),axis=v3();
      for(let k=0;k<count*6;k++){
        const x=coords.getX(k),z=coords.getZ(k);
        const blend=(1-T.MathUtils.smoothstep(z,2.42*W,4.86*W))*(1-T.MathUtils.smoothstep(-coords.getY(k),3.1,6.1));
        axis.set(x*.94,.18,.39*z).normalize();
        n.fromBufferAttribute(normals,k).lerp(axis,blend).normalize();
        normals.setXYZ(k,n.x,n.y,n.z);
      }
      normals.needsUpdate=true;
    });
    if(i>0)updates.push(()=>{
      const normal=finger.geometry.attributes.normal;
      const relax=1-T.MathUtils.smoothstep(Math.abs(bones[0].rotation.z),.18,1.46);
      const axis=v3(),n=v3();
      for(let row=0;row<=5;row++)for(let j=0;j<count;j++){
        const at=row*count+j,a=j/count*TAU,z=Math.sin(a),c=Math.cos(a);
        const across=(i===1&&z>0||i===4&&z<0)?z:z*.36;
        axis.set(d*c,0,across).normalize();
        n.fromBufferAttribute(normal,at).lerp(axis,relax*[.82,.91,.89,.81,.48,.07][row]).normalize();
        normal.setXYZ(at,n.x,n.y,n.z);
      }
      normal.needsUpdate=true;
    });
    finger.userData.section=face=>s+i+rings[Math.floor(face/(count*2))].k;
    if(cfg.nail>0){
      const nStart=.9-.54*cfg.nail;
      // Dorsal nail plate with a rounded free edge, built in the fingertip frame.
      const colors=[];
      const plate=surface(bones[2],18,19,nail,(k,u)=>{
        const t=k/18,b=(u-.5)*2;
        const lunula=T.MathUtils.smoothstep(.18-t-.22*b*b,0,.08);
        const edge=T.MathUtils.smoothstep(t,.87,.94);
        const pale=Math.max(.64*lunula,edge);
        colors.push(.982+pale*.1,.878+pale*.26,.865+pale*.26);
        const dist=nStart+(.904-nStart)*(t+.14*b*b*(1-2*t));
        const z=b*(.5-.1*Math.pow(2*t-1,4));
        const h=T.MathUtils.clamp((dist-.33)/.58,0,1);
        const x=.665-.57*z*z-.045*h-.128*h**5+.024*Math.sin(t*Math.PI);
        return v3(d*x*r,-dist*lens[2],r*z);
      },{wrap:false,reverse:d<0});
      plate.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    }
    for(const k of [1,2]){
      const rad=r*(k===1?.898:.798);
      const pts=Array.from({length:11},(_,j)=>{
        const a=(j-5)*.107;
        return v3(-d*(rad+.009)*Math.cos(a),-.093*lens[k]+.085*a*a,rad*.97*Math.sin(a));
      });
      crease(bones[k],pts,.021);
      const fold=Array.from({length:11},(_,j)=>{
        const a=(j-5)*.11;
        return v3(d*(rad+.01)*(k===2?.94:1)*Math.cos(a),-.103*lens[k]-.17*a*a,rad*.97*Math.sin(a));
      });
      crease(bones[k],fold,.018);
    }
  }
}

// Frames use the wrist's basis, including forearm twist. A view from the
// palm side therefore remains meaningful even for an upside-down figure.
export function frameHand(rig,side,mode,view){
  const wrist=rig.nodes[side+'hand'];
  if(!wrist)return;
  const d=side==='R'?-1:1;
  const q=wrist.getWorldQuaternion(new T.Quaternion());
  const dir=v3(mode==='palm'?-d:d,mode==='oblique'?-.31:0,mode==='oblique'?1.6:0).normalize().applyQuaternion(q);
  const up=v3(0,-1,0).applyQuaternion(q);
  const yaw=Math.atan2(dir.x,dir.z),pitch=Math.asin(T.MathUtils.clamp(dir.y,-1,1));
  const right=v3(Math.cos(yaw),0,-Math.sin(yaw));
  const localY=v3().crossVectors(dir,right);
  const roll=Math.atan2(-up.dot(right),up.dot(localY));
  const maxLength=Math.max(1,...rig.item.hands.digits.map(o=>o.length*rig.item.hands.length));
  const target=wrist.localToWorld(v3(0,-8-(maxLength-1)*4,1));
  const scale=wrist.getWorldScale(v3()).y;
  Object.assign(view,{target:target.toArray(),span:(28.5+11*(maxLength-1))*scale,yaw:yaw/rad,
    pitch:T.MathUtils.clamp(pitch/rad,-89.9,89.9),roll:roll/rad,fov:24,ortho:false});
}
