import * as T from 'three';

// A continuous pinna from the concha over the inner ridge and helix to
// the back. Ring values are radius, outward depth and tint in linear RGB.
const profile=[
  [.001,.14,.64],[.19,.13,.59],[.33,.17,.64],[.43,.32,.79],
  [.51,.405,.91],[.57,.39,.91],[.67,.27,.66],[.72,.275,.7],
  [.78,.43,.92],[.845,.54,1],[.91,.525,.99],[.975,.35,.9],
  [1,.16,.87],[.986,-.08,.86],[.89,-.23,.86],[.66,-.38,.88],
  [.35,-.56,.84],[.001,-.65,.82]
];
const count=72;
const bell=x=>Math.exp(-x*x);
function pinna(side){
  const geometry=new T.BufferGeometry(),indices=[],tints=[],samples=[];
  const points=new T.BufferAttribute(new Float32Array(profile.length*count*3),3);
  for(const [i,[r,depth,tint]] of profile.entries()){
    for(let j=0;j<count;j++){
      const a=j*Math.PI*2/count,up=r*Math.sin(a),across=r*Math.cos(a);
      const lobe=1-T.MathUtils.smoothstep(up,-.84,-.22);
      const tragus=bell((across+.59)/.24)*bell((up+.11)/.22);
      const ridge=bell((across-.34+.25*up)/.13)*bell((up-.18)/.39);
      const fork=bell((up-.39-.3*across)/.10)*bell((across-.075)/.31);
      const bowl=bell((across+.09)/.30)*bell((up+.09)/.37);
      const notch=bell((across+.82)/.23)*bell((up+.35)/.16);
      const back=i>=13;
      const u=across*(1.4+.25*up-.34*lobe)+.11*up+.17*notch;
      // The lower rim merges into a rounded lobe. The tragus projects
      // towards the opening, and the concha is recessed behind it.
      const v=back?depth:T.MathUtils.lerp(depth,.23+.28*(1-r),lobe)+
        .34*tragus+.105*ridge+.126*fork-.075*bowl;
      samples.push({u,v,up,lobe});
      const tone=back?tint:T.MathUtils.lerp(tint,.97,lobe)+.09*tragus+.08*ridge+.14*fork-.18*bowl;
      tints.push(.76+.24*tone,tone,.98*tone);
      if(i){
        const k=i*count+j,l=i*count+(j+1)%count;
        if(side===1)indices.push(k-count,k,l,k-count,l,l-count);
        else indices.push(k-count,l,k,k-count,l-count,l);
      }
    }
  }
  const last=(profile.length-1)*count;
  for(let j=1;j<count-1;j++){
    if(side===1)indices.push(0,j,j+1,last,last+j+1,last+j);
    else indices.push(0,j+1,j,last,last+j,last+j+1);
  }
  geometry.setIndex(indices);geometry.setAttribute('position',points);
  geometry.setAttribute('color',new T.Float32BufferAttribute(tints,3));
  return {geometry,points,samples,side};
}

export function makeEars({item,head,mesh,shell,sculpt}){
  const material=shell.clone();material.vertexColors=true;material.color=shell.color;
  const ears=[pinna(-1),pinna(1)];
  for(const ear of ears){
    const part=mesh(head,ear.geometry,material);
    part.userData.ear=ear.side===1?'L':'R';
  }
  const landmarks={Rear:new T.Vector3(),Lear:new T.Vector3()};
  let key='';
  function sync(){
    const cfg=item.features.ear;
    const y=6.58+cfg.height*.014,z=.49+cfg.depth*.019;
    const anchor=sculpt.temple(y,z);
    const next=JSON.stringify([cfg,anchor]);
    if(next===key)return;
    key=next;
    const alpha=T.MathUtils.degToRad(cfg.flare),tilt=T.MathUtils.degToRad(cfg.tilt);
    const sin=Math.sin(alpha),cos=Math.cos(alpha),size=cfg.size/100;
    for(const {side,geometry,points,samples} of ears){
      for(const [i,{u,v,up,lobe}] of samples.entries()){
        const dy=up*2.36*(1+.4*lobe*(cfg.lobe/100-1));
        const du=u*cfg.width/100;
        const back=du*Math.cos(tilt)+dy*Math.sin(tilt);
        const lift=dy*Math.cos(tilt)-du*Math.sin(tilt);
        points.setXYZ(i,side*(anchor+size*((back+.54)*sin+v*cos+.10)),
          y+size*lift,z+size*(v*sin-back*cos));
      }
      // Record the concha, on the rendered surface, in head-local space.
      landmarks[side===1?'Lear':'Rear'].fromBufferAttribute(points,0);
      points.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere();
      if(geometry.boundingBox)geometry.computeBoundingBox();
    }
  }
  sync();
  return {landmarks,sync,dispose(){material.dispose();for(const {geometry} of ears)geometry.dispose();}};
}
