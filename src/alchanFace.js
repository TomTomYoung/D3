import * as T from 'three';
import {faceLayout} from './features.js';

const clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp;
const dark='#223a59';

// A round short bob, with individually shaped curved fringe panels. It has
// volume at the sides and a short nape, rather than the spiky chibi silhouette.
function bobGeometry(style,tucked){
  const coords=[],indices=[],colors=[];
  const at=(a,p,r=1)=>{
    const stretch=style==='long'?1.9:style==='short'?.72:1;
    const down=Math.max(0,p-1.6);
    const y=10.35+12.65*Math.cos(p)-down*3.2*(stretch-1);
    if(tucked&&y<12&&Math.abs(a)>.73&&Math.abs(a)<1.65)a+=Math.sign(a)*.28*T.MathUtils.smoothstep(12-y,0,7);
    return [Math.sin(a)*9.65*Math.sin(p)*r,y,-.66+Math.cos(a)*12.45*Math.sin(p)*r];
  };
  function patch(n,m,fn){
    const start=coords.length/3;
    for(let i=0;i<=m;i++)for(let j=0;j<=n;j++){
      const [a,p,r,light]=fn(j/n,i/m);
      coords.push(...at(a,p,r));
      // Long pale highlights follow the locks, rather than a plastic shine.
      const glint=Math.exp(-(((p-.70-.07*Math.sin(a*2))/.105)**2))*.57;
      const side=.88+.20*Math.sin(a+.3);
      colors.push(light*side+glint*3.2,light*side+glint*1.65,light*side+glint*.64);
      if(i&&j){const k=start+i*(n+1)+j;indices.push(k-n-2,k-1,k,k-n-2,k,k-n-1);}
    }
  }
  patch(112,44,(u,v)=>{
    const a=(u-.5)*2*Math.PI;
    const side=T.MathUtils.smoothstep(Math.abs(a),.67,1.23);
    const end=lerp(1.18,2.46,side);
    return [a,.014+(end-.014)*v,1,.78];
  });
  for(let i=0;i<18;i++){
    const tip=-Math.PI+(i+.5)*2*Math.PI/18;
    if(Math.abs(tip)<.95)continue;
    const end=2.34+.12*Math.sin(i*2.17);
    patch(8,32,(u,v)=>{
      const taper=Math.pow(1-v**7,.65);
      const a=tip+(u-.5)*.44*taper+.15*(1-v);
      const p=.12+(end-.12)*v;
      const ridge=Math.sin(Math.PI*u);
      return [a,p,1.015+.045*ridge,.72+.30*ridge+.04*Math.sin(i*3)];
    });
  }
  const fringe=[
    [-1.12,2.16,.30],[-.87,1.93,.35],[-.65,1.65,.34],[-.40,1.64,.36],
    [-.17,1.79,.39],[.10,1.70,.35],[.36,1.58,.32],[.62,1.62,.28],[.89,1.92,.34],[1.13,2.16,.28]
  ];
  fringe.forEach(([tip,end,width],i)=>patch(10,40,(u,v)=>{
    const taper=Math.pow(1-v**5,.72);
    const start=.20+tip*.42;
    const a=lerp(start,tip,v)+(u-.5)*width*taper+.075*Math.sin(Math.PI*v);
    const p=.10+(end-.10)*v;
    const ridge=Math.sin(u*Math.PI);
    return [a,p,1.045+.046*ridge,.82+.27*ridge+.045*Math.sin(i*2.8)];
  }));
  const g=new T.BufferGeometry();g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
  return g;
}

function gridGeometry(nx,ny){
  const g=new T.BufferGeometry(),p=new T.Float32BufferAttribute(new Float32Array((nx+1)*(ny+1)*3),3),uv=[];
  const indices=[];
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    uv.push(i/nx,j/ny);
    if(i&&j){const n=j*(nx+1)+i;indices.push(n-nx-2,n-1,n,n-nx-2,n,n-nx-1);}
  }
  g.setIndex(indices);g.setAttribute('position',p);g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  return g;
}

const irisVertex=`
  varying vec2 local;
  void main(){local=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const irisFragment=`
  varying vec2 local;
  uniform vec3 iris;
  uniform vec2 gaze;
  uniform float irisSize;
  uniform float pupilSize;
  uniform float opening;
  void main(){
    vec2 p=vec2((local.x-.5)*2.,(local.y-.5)*2.);
    // UVs contain eye-local coordinates on the curved surface. A closing lid
    // crops the same iris, instead of scaling a painted eye vertically.
    p-=gaze;
    float r=length(p/vec2(.56*irisSize,.99*irisSize));
    float rim=1.-smoothstep(.92,1.,r);
    float inner=1.-smoothstep(.82,.92,r);
    vec3 c=vec3(.985,1.,1.);
    vec3 ink=vec3(.017,.055,.105);
    float lower=clamp(.62-.59*p.y,0.,1.);
    vec3 color=mix(ink,iris,.22+.78*lower);
    color+=pow(lower,2.)*vec3(.10,.28,.24);
    c=mix(c,ink,rim);c=mix(c,color,inner);
    float pupil=length(p/vec2(.15*pupilSize,.57*pupilSize));
    c=mix(c,ink,1.-smoothstep(.91,1.,pupil));
    float shine=length((p-vec2(-.18,.38))/vec2(.072,.15));
    c=mix(c,vec3(1.),1.-smoothstep(.87,1.,shine));
    float small=length((p-vec2(.26,-.42))/vec2(.035,.055));
    c=mix(c,vec3(.84,1.,1.),1.-smoothstep(.80,1.,small));
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Eyelids, white of each eye, eyebrows and lips are surfaces on the sculpted
// head, not camera-facing planes. Their vertices follow the actual face mesh.
export function makeAlchanFace({item,head,skullMesh,mesh,shell,sculpt}){
  const disposables=[],details=[];
  const add=(g,material,name)=>{
    const obj=mesh(head,g,material);obj.name=name;obj.userData.customMaterial=true;
    obj.castShadow=false;obj.receiveShadow=false;obj.frustumCulled=false;
    details.push(obj);disposables.push(g,material);return obj;
  };
  const plain=color=>new T.MeshBasicMaterial({color,side:T.DoubleSide});
  const surface=(x,y,lift=.055)=>{
    const p=sculpt.surface(x,y);p.z+=lift;return p;
  };
  function patch(obj,nx,ny,fn){
    const p=obj.geometry.attributes.position;
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const v=fn(i/nx,j/ny);p.setXYZ(j*(nx+1)+i,...v.toArray());
    }
    p.needsUpdate=true;obj.geometry.computeVertexNormals();obj.geometry.computeBoundingSphere();
  }

  // A light cheek tint on the same UV atlas as the continuous nose and jaw.
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  const faceMat=shell.clone();faceMat.map=texture;skullMesh.material=faceMat;
  faceMat.userData.hideNoseHighlight=true;
  disposables.push(texture,faceMat);
  let blushKey='';
  const updateBlush=()=>{
    const key=item.features.cheek.blush+':'+item.features.cheek.height;
    if(key===blushKey)return;blushKey=key;
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,512,512);
    const opacity=.14*item.features.cheek.blush/100;
    for(const side of [-1,1]){
      const x=256+side*512*3.8/20.6,y=512-(5.1+item.features.cheek.height*.011+2.4)*512/23.2;
      const grad=ctx.createRadialGradient(x,y,0,x,y,48);
      grad.addColorStop(0,`rgba(241,125,136,${opacity})`);grad.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=grad;ctx.beginPath();ctx.ellipse(x,y,48,30,0,0,Math.PI*2);ctx.fill();
    }
    texture.needsUpdate=true;
  };

  let hair=null;
  const hairMat=new T.MeshStandardMaterial({color:item.face.hairColor,vertexColors:true,side:T.DoubleSide,roughness:.7});
  if(!item.face.hideHair&&item.face.hair!=='none'){
    const g=bobGeometry(item.face.hair,item.face.tucked);
    hair=mesh(head,g,hairMat);hair.name='alchan-bob';disposables.push(g);
    // Two small loose strands at the parting, not a crown of spikes.
    for(const [points,radius] of [
      [[[.8,22.4,-.5],[-.7,23.25,-.5],[-2.9,23.3,-.8],[-4.6,22.7,-.8]],.19],
      [[[.7,22.4,-.4],[2.9,23,-.5],[5.1,22,-.6],[6.5,20.7,-.4]],.17]
    ]){
      const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
      const g=new T.TubeGeometry(curve,28,radius,5,false),p=g.attributes.position,v=new T.Vector3();
      for(let i=0;i<=28;i++)for(let j=0;j<=5;j++){
        const k=i*6+j,center=curve.getPointAt(i/28),taper=Math.pow(1-i/28,.65);
        v.fromBufferAttribute(p,k).sub(center).multiplyScalar(taper).add(center);p.setXYZ(k,v.x,v.y,v.z);
      }
      g.computeVertexNormals();
      const lock=mesh(head,g,hairMat);lock.name='alchan-crown-lock';disposables.push(g);
    }
  }
  disposables.push(hairMat);
  const eyes=[-1,1].map(side=>{
    const mat=new T.ShaderMaterial({vertexShader:irisVertex,fragmentShader:irisFragment,side:T.DoubleSide,
      uniforms:{iris:{value:new T.Color(item.face.iris)},gaze:{value:new T.Vector2()},irisSize:{value:1},pupilSize:{value:1},opening:{value:1}}});
    return {side,white:add(gridGeometry(40,16),mat,'alchan-eye-'+side),
      upper:add(gridGeometry(40,2),plain(dark),'alchan-upper-lid-'+side),
      wing:add(gridGeometry(16,2),plain(dark),'alchan-lash-wing-'+side),
      lower:add(gridGeometry(32,1),plain('#8e6064'),'alchan-lower-lid-'+side),
      brow:add(gridGeometry(32,3),plain('#32557b'),'alchan-brow-'+side)};
  });
  const mouth={
    inner:add(gridGeometry(44,12),plain('#622a3d'),'alchan-mouth-cavity'),
    tongue:add(gridGeometry(36,6),plain('#e88591'),'alchan-tongue'),
    teeth:add(gridGeometry(36,3),plain('#fff3e5'),'alchan-teeth'),
    upper:add(gridGeometry(44,2),plain('#9d5f62'),'alchan-upper-lip'),
    lower:add(gridGeometry(44,2),plain('#ca9291'),'alchan-lower-lip')
  };

  return {
    sync(motion={}){
      const f=item.face,{eye,brow:eyebrow,mouth:lips}=item.features;
      const {ex,ey,ew,eh,bx,by,my}=faceLayout('anime',item.features);
      faceMat.color.copy(shell.color);updateBlush();hairMat.color.set(f.hairColor);
      if(hair)hair.rotation.z=motion.sway||0;
      for(const e of eyes){
        const s=e.side,tilt=T.MathUtils.degToRad(eye.tilt);
        const open=Math.max(0,(s<0?f.eyeR:f.eyeL)/100*(1-(motion.blink||0)));
        const h=1.52*eh,w=1.89*ew;
        const upper=u=>h*.62*open*Math.pow(Math.max(0,1-u*u),.58)+.06+.14*u;
        const lower=u=>-h*.70*open*Math.pow(Math.max(0,1-u*u),.66)+.06+.14*u;
        const pt=(u,v,lift=.075)=>{
          const dx=u*w,y=ey+v+dx*Math.tan(tilt);
          const x=s*(ex+dx);
          return surface(x,y,lift+.21*Math.max(0,1-u*u)*Math.max(0,1-(v/h)**2));
        };
        patch(e.white,40,16,(u,v)=>{u=u*2-1;return pt(u,lerp(lower(u),upper(u),v));});
        const uv=e.white.geometry.attributes.uv;
        for(let j=0;j<=16;j++)for(let i=0;i<=40;i++){
          const u=i/20-1,y=lerp(lower(u),upper(u),j/16);
          uv.setXY(j*41+i,i/40,.5+.5*y/h);
        }
        uv.needsUpdate=true;
        e.white.visible=open>.012;
        const uniforms=e.white.material.uniforms;
        uniforms.iris.value.set(f.iris);
        uniforms.gaze.value.set(s*f.gazeX*.0046,.09+f.gazeY*.0052);
        uniforms.irisSize.value=eye.iris/103;
        uniforms.pupilSize.value=eye.pupil/72;
        uniforms.opening.value=open;
        patch(e.upper,40,2,(u,v)=>{
          const x=u*2-1,thickness=(.13+.24*Math.pow(u,.9))*eye.lash/100;
          return pt(x,upper(x)+v*thickness,.11);
        });
        patch(e.wing,16,2,(u,v)=>{
          const x=.72+.53*u;
          const line=lerp(upper(.72)+.08,upper(1)+.52*open,u);
          return pt(x,line+v*.27*(1-u)*eye.lash/100,.12);
        });
        patch(e.lower,32,1,(u,v)=>{
          const x=u*2-1;return pt(x,lower(x)-v*.055,.09);
        });
        e.lower.visible=open>.1;
        patch(e.brow,32,3,(u,v)=>{
          const x=(u*2-1)*1.83*eyebrow.width/100;
          const expression=f.brow/100;
          const y=by+(.43+eyebrow.arch*.006)*Math.sin(u*Math.PI)+
            x*Math.tan(T.MathUtils.degToRad(eyebrow.tilt))+expression*(.6-1.2*u);
          const weight=(.09+.17*Math.sin(Math.PI*u))*eyebrow.weight/100;
          return surface(s*(bx+x),y+(v-.5)*weight,.09);
        });
      }
      const smile=f.smile/100;
      const open=clamp(Math.max(f.mouth/100,motion.talk||0),0,1)*lips.opening/100;
      const wide=(1.45+.20*smile-.22*open)*lips.width/100;
      const lift=.38*smile+.003*lips.curve;
      const upper=u=>my+lift*u*u+.15*open*(1-u*u);
      const lower=u=>my+lift*u*u-(.045+2.05*open)*(1-u*u);
      const mp=(u,y,z=.08)=>surface(u*wide,y,z);
      patch(mouth.inner,44,12,(u,v)=>{u=u*2-1;return mp(u,lerp(lower(u),upper(u),v));});
      patch(mouth.upper,44,2,(u,v)=>{
        u=u*2-1;return mp(u,upper(u)+v*.055*lips.thickness/100,.10);
      });
      patch(mouth.lower,44,2,(u,v)=>{
        u=u*2-1;return mp(u,lower(u)-v*.065*lips.thickness/100,.105);
      });
      mouth.teeth.visible=open>.16;
      patch(mouth.teeth,36,3,(u,v)=>{
        u=(u*2-1)*.86;return mp(u,upper(u)-.04-(1-u*u)*v*Math.min(.20,open*.35),.115);
      });
      mouth.tongue.visible=open>.18;
      patch(mouth.tongue,36,6,(u,v)=>{
        u=(u*2-1)*.78;return mp(u,lower(u)+.05+(1-u*u)*v*open*.39,.115);
      });
    },
    dispose(){for(const resource of disposables)resource.dispose();}
  };
}
