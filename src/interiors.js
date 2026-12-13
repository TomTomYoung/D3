import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export const sets3D={room:'部屋',classroom:'学校の教室'};
const cache=new Map();
export function interior(key){
  if(!Object.hasOwn(sets3D,key))throw Error('未対応の背景です');
  if(!cache.has(key))cache.set(key,build(key));
  return cache.get(key);
}

function build(key){
  const classroom=key==='classroom',root=new T.Group(),batches=new Map();
  const geo={
    box:new T.BoxGeometry(),round:new RoundedBoxGeometry(1,1,1,2,.12),
    ball:new T.SphereGeometry(.5,18,10),cylinder:new T.CylinderGeometry(.5,.5,1,24),
    pot:new T.CylinderGeometry(.5,.34,1,20)
  };
  const material=new T.MeshLambertMaterial();
  function shape(kind,x,y,z,w,h,d,color,rz=0,ry=0,rx=0){
    const group=kind;
    if(!batches.has(group))batches.set(group,[]);
    const matrix=new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),new T.Vector3(w,h,d));
    batches.get(group).push({matrix,color});
  }
  const box=(...a)=>shape('box',...a),soft=(...a)=>shape('round',...a),ball=(...a)=>shape('ball',...a),cyl=(...a)=>shape('cylinder',...a);
  const beige=0xf2e8d3,white=0xf5f4e9,oak=0xc79361,cut=0xd9af7b,dark=0x6d4b37,steel=0x666e74,ink=0x344355;
  const colors=[0x497c84,0xc99257,0x6f879f,0xb75845,0xe3d4ae,0x445472,0x829374];
  let seed=3199;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  // Canvas textures are confined to printed surfaces. Furniture and
  // architecture are real centimetre-scale meshes, batched by geometry.
  function print(x,y,z,w,h,draw,ry=0){
    const c=document.createElement('canvas');c.width=1024;c.height=Math.max(160,Math.round(c.width*h/w));
    const ctx=c.getContext('2d');ctx.scale(c.width/w,c.height/h);draw(ctx,w,h);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
    panel.position.set(x,y,z);panel.rotation.y=ry;root.add(panel);
  }
  function shadow(x,z,w,d){
    const obj=new T.Mesh(new T.PlaneGeometry(w,d),shadowMaterial);
    obj.rotation.x=-Math.PI/2;obj.position.set(x,.09,z);root.add(obj);
  }
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#3e201c65');g.addColorStop(.67,'#452d2025');g.addColorStop(1,'#452d2000');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  const shadowMaterial=new T.MeshBasicMaterial({transparent:true,map:new T.CanvasTexture(c),depthWrite:false});
  function windowPane(x,y,z,w,h,side=false){
    const panel=(a,b,c,w,h,d,col)=>side?box(x+c,y+b,z-a,d,h,w,col):box(x+a,y+b,z+c,w,h,d,col);
    print(x,y,z,w,h,(p,w,h)=>{
      const grad=p.createLinearGradient(0,0,0,h);
      grad.addColorStop(0,'#8dcae3');grad.addColorStop(.64,'#e8fafc');grad.addColorStop(1,'#bfdda9');
      p.fillStyle=grad;p.fillRect(0,0,w,h);
      for(let i=0;i<17;i++){
        const xx=random()*w,yy=h*(.61+random()*.29);
        p.fillStyle=['#b5cedb','#d8e3e7','#b4c7cf'][i%3];p.fillRect(xx,yy,31,h-yy);
        p.fillStyle='#8ca5b3';
        for(let j=0;j<4;j++)for(let k=0;k<6;k++)p.fillRect(xx+j*7+3,yy+k*9+4,4,5);
      }
      for(let i=0;i<58;i++){
        p.fillStyle=['#a5c99a','#7cb49c','#b6d5a3','#70a598'][i%4];
        p.beginPath();p.arc(random()*w,h*(.89+.2*random()),w*(.015+.065*random()),0,Math.PI*2);p.fill();
      }
    },side?Math.PI/2:0);
    for(let i=-2;i<=2;i++)panel(i*w/4,0,3,i%2?2.4:4.4,h+5,5,white);
    for(const v of [-.5,.25,.5])panel(0,v*h,3,w+6,4,6,white);
    panel(0,-h/2-2,5,w+14,5,17,cut);
  }
  function plant(x,y,z,s){
    shape('pot',x,y+11*s,z,27*s,22*s,27*s,0xda8662);
    cyl(x,y+22*s,z,24*s,2*s,24*s,dark);
    for(let i=0;i<13;i++){
      const a=i*2.4,v=(i%5)*2;
      ball(x+Math.cos(a)*v*s,y+(36+random()*13)*s,z+Math.sin(a)*v*s,10*s,(33+random()*20)*s,6*s,[0x4b8669,0x62874d,0x85a655][i%3],-.25-v/9,-a);
    }
  }
  const radius=classroom?385:234,back=classroom?-310:-224,height=classroom?313:267;
  const depth=classroom?735:543;
  const centerZ=back+depth/2;
  box(0,-3,centerZ,2*radius,5.6,depth,0x8b6548);
  for(let i=0;i<depth/16;i++){
    for(let j=0;j<4;j++){
      const width=radius*.5;
      box(-radius+(j+.5)*width,-.73,back+8+i*16,width-.36,1.42,15.64,[0xd1a47b,0xc99b70,0xd1a376,0xd9ac7e,0xd8b18b][Math.floor(random()*5)]);
    }
  }
  box(0,height/2,back-4,2*radius+12,height,8,classroom?0xd9e1d7:0xe6ded0);
  box(0,7,back,2*radius,14,4,oak);
  box(0,height-6,back,2*radius,12,6,beige);
  for(const s of [-1,1]){
    box(s*(radius+4),height/2,centerZ,8,height,depth,s<0?0xdddcd3:0xd4dfdf);
    box(s*radius,7,centerZ,4,14,depth,oak);
  }
  if(!classroom){
    windowPane(-93,164,back+1,158,134);
    for(const side of [-1,1]){
      for(let j=0;j<8;j++){
        const x=-93+side*(73+j*4.2);
        cyl(x,143,back+12+j%2*2,6.6,191,7.8,j%2?0x749697:0x85aaac);
      }
    }
    box(-93,242,back+9,232,4,5,dark);
    // Low bed, quilt seams, cushions, night stand.
    const x=-159;
    shadow(x,-83,212,353);
    for(const i of [-1,1])for(const j of [-1,1])box(x+i*53,10,-90+99*j,9,20,9,dark);
    soft(x,25,-90,126,19,220,oak);soft(x,51,-197,128,86,9,oak);
    soft(x,42,-88,122,20,211,white);
    soft(x,54,-59,125,14,162,0x7291a6);
    soft(x,60,-134,126,13,19,0xb6cdd1);
    for(let j=0;j<4;j++)soft(x,61,-113+j*38,122,.6,1.4,0x9ab2c4);
    for(const s of [-1,1])soft(x+29*s,61,-163,54,17,41,white,0,.1*s);
    soft(-65,27,-181,48,54,45,cut);
    for(let i=0;i<2;i++){
      box(-65,15+i*24,-157.8,44,21,1.4,beige);ball(-65,15+i*24,-156,4,4,4,dark);
    }
    cyl(-65,56,-181,19,4,19,ink);cyl(-65,70,-181,2,28,2,ink);
    shape('pot',-65,88,-181,33,22,33,0xf1bd74,0,0,Math.PI);
    // Bookcase, alternating filled and open shelves.
    box(181,100,-201,81,200,5,0x9c6947);
    for(const side of [-1,1])box(181+side*39,101,-184,4,202,38,cut);
    for(let i=0;i<=5;i++){
      box(181,4+i*39,-184,81,4,39,cut);
      for(let j=0;j<8;j++){
        if((i+j)%9>6)continue;
        const h=22+random()*11,xx=149+j*8.9,yy=6+i*39;
        box(xx,yy+h/2,-182,8.1,h,25,colors[(j*5+i)%7]);
        box(xx,yy+h*.78,-169,7.2,2,1,beige);
      }
    }
    plant(176,202,-179,.82);
    // Writing desk and chair.
    shadow(66,-158,205,126);
    for(const i of [-1,1])for(const j of [-1,1])box(64+63*i,36,-165+j*24,5,72,5,dark);
    soft(64,74,-165,146,5,68,cut);box(105,64,-165,50,16,56,oak);
    soft(65,78,-153,48,2,29,steel);soft(65,95,-166,48,34,2,ink,0,0,-.12);
    box(65,95,-164,44,30,.6,0x83b0c8,0,0,-.12);
    for(let i=0;i<4;i++)soft(111,79+4*i,-164,28,4,22,colors[i],0,.07*i);
    plant(14,76,-178,.49);
    for(const i of [-1,1])for(const j of [-1,1])box(75+17*i,23,-92+j*17,4,46,4,dark);
    soft(75,46,-92,45,7,45,0xb07057);soft(75,69,-69,46,52,7,0xc78264);
    // Framed abstract landscape.
    box(55,174,back+2,98,72,5,dark);
    print(55,174,back+5,93,67,(p,w,h)=>{
      p.fillStyle='#fff5e0';p.fillRect(0,0,w,h);p.fillStyle='#e09058';p.beginPath();p.arc(59,25,14,0,7);p.fill();
      for(let i=0;i<3;i++){
        p.fillStyle=['#94b6ac','#5b8889','#345567'][i];p.beginPath();p.moveTo(5,h-5);
        p.lineTo(5,35+i*8);p.quadraticCurveTo(42,8+i*24,w-5,42+i*4);p.lineTo(w-5,h-5);p.fill();
      }
    });
    plant(-189,0,92,1.56);plant(202,0,-83,1.35);
  }else{
    const board=back+12;
    box(-22,147,board-4,464,135,9,0x566365);
    box(-22,147,board,454,126,4,0x244e47);
    box(-22,81,board+4,469,4,17,0x849398);
    for(let i=0;i<4;i++)cyl(-128+i*14,84,board+9,2,10,2,[white,0xffe68c,0xff8c87,white][i],Math.PI/2);
    soft(125,86,board+6,19,7,9,0x394677);box(125,89,board+6,18,2,9,0xb68d57);
    print(-22,147,board+2.3,453,125,(p,w,h)=>{
      p.fillStyle='#274e49';p.fillRect(0,0,w,h);
      for(let i=0;i<135;i++){p.fillStyle='rgba(209,222,216,.016)';p.fillRect(random()*420,random()*125,35,5);}
      p.font='10px sans-serif';p.fillStyle='#cfdeda';p.fillText('数学 Ⅱ　　三角関数',18,19);
      p.font='italic 12px serif';p.fillText('y = sin θ',29,43);p.fillText('sin² θ + cos² θ = 1',28,68);
      p.fillStyle='#efe5b1';p.font='9px sans-serif';p.fillText('問 3',25,97);
      p.strokeStyle='#e5ebe4';p.lineWidth=.85;
      p.beginPath();p.moveTo(174,65);p.lineTo(355,65);p.moveTo(204,15);p.lineTo(204,105);p.stroke();
      p.beginPath();for(let i=-28;i<=145;i++)p.lineTo(204+i,65-32*Math.sin(i/22));p.strokeStyle='#e3d698';p.stroke();
      p.fillStyle='#f1eded';for(const [i,t] of [...'月曜日'].entries())p.fillText(t,431,23+i*14);
    });
    cyl(0,248,back+6,44,7,44,ink,0,0,Math.PI/2);
    cyl(0,248,back+10,39,3,39,white,0,0,Math.PI/2);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;box(Math.sin(a)*16,248+Math.cos(a)*16,back+12.2,1.45,4,1,ink,-a);
    }
    box(-4,251,back+13,2,13,1,ink,1);box(6,251,back+13,1.6,16,1,ink,-1.15);
    box(291,149,board-2,130,117,7,oak);box(291,149,board+1,121,109,4,0xb89366);
    for(let i=0;i<6;i++){
      const x=251+i%3*39,y=173-Math.floor(i/3)*47;
      box(x,y,board+4,31,40,1,i%3===0?0xffeca6:white,i%2?.05:-.035);
      for(let j=0;j<5;j++)box(x,y+11-j*5,board+4.7,21,j?1:3,1,j?0xb6b9b7:colors[i]);
      ball(x,y+17,board+6,3,3,2,colors[i]);
    }
    for(const z of [-175,48,271])windowPane(-radius+1,165,z,199,165,true);
    for(const z of [-185,245]){
      box(radius-4,111,z,9,222,164,oak);
      for(const s of [-1,1]){
        box(radius-10,111,z+s*39,5,212,74,beige);box(radius-13,155,z+s*39,3,99,60,0x9bc4cd);
        box(radius-16,99,z+s*65,4,15,4,steel);
      }
    }
    box(0,9,back+56,680,18,108,cut);
    box(-84,62,back+65,140,88,55,oak);box(-84,108,back+65,151,5,67,cut);
    box(-84,70,back+93,120,57,1,0xac7e53);
    function desk(x,z){
      shadow(x,z+9,111,116);
      for(const s of [-1,1]){
        for(const t of [-1,1]){
          cyl(x+26*s,36,z+16*t,3.4,70,3.4,steel);
          cyl(x+26*s,2,z+16*t,4.2,4,4.2,ink);
          cyl(x+17*s,22,z+39+16*t,3,44,3,steel);
        }
        cyl(x+s*18,58,z+57,3,51,3,steel);
      }
      box(x,57,z,55,3,35,steel);
      box(x,63,z-17,55,11,2,steel);
      soft(x,72,z,66,5,46,cut);box(x,69,z,62,2,42,oak);
      soft(x,44,z+39,42,4,41,oak);soft(x,77,z+58,43,17,3.5,cut);
      if(random()<.53){
        const col=colors[Math.floor(random()*colors.length)];
        box(x+9,75.3,z,21,1.7,29,col,0,.18);box(x+9,76.26,z,8,.25,3,white,0,.18);
      }
    }
    for(const x of [-288,-188,-88,88,188,288])for(const z of [-133,-20,93,206,319])desk(x,z);
    for(const x of [-250,0,250])for(const z of [-170,14,197]){
      box(x,292,z,146,7,36,0x9fa9a8);box(x,287,z,139,4,30,white);
    }
  }
  for(const [type,list] of batches){
    const mesh=new T.InstancedMesh(geo[type],material,list.length);
    list.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(color));});
    mesh.receiveShadow=type==='box';mesh.computeBoundingSphere();root.add(mesh);
  }
  return root;
}
