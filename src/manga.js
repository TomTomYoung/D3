import * as T from 'three';

export const models={classic:'デッサン',anime:'アニメ',manga:'漫画・長身',mini:'デフォルメ'};
export const illustrated=item=>item.model!=null&&item.model!=='classic';
export function proportions(item){
  const base=item.shape;
  if(!illustrated(item))return base;
  // Proportion multipliers are independent of the editable body measurements.
  const [head,shoulder,pelvis,arm,leg,girth]={
    anime:[1.24,.94,.97,.96,1.03,.9],
    manga:[1.02,1,.96,1.1,1.18,.89],
    mini:[1.74,.87,.93,.73,.66,.93]
  }[item.model];
  return {head:head*base.head,shoulders:base.shoulders*shoulder,
    pelvis:base.pelvis*pelvis,arms:arm*base.arms,legs:leg*base.legs,build:girth*base.build};
}
export function setModel(item,model){
  const was=illustrated(item);
  item.model=model;
  if(illustrated(item)&&!was){
    item.normalLook={face:item.face.enabled,detail:item.hands.detail,color:item.color};
    item.face.enabled=true;
    item.hands.detail=true;
    if(item.color==='#ede9df')item.color='#fff0df';
  }else if(!illustrated(item)&&was&&item.normalLook){
    item.face.enabled=item.normalLook.face;
    item.hands.detail=item.normalLook.detail;
    item.color=item.normalLook.color;
    delete item.normalLook;
  }
}
export function sculptSkull(skull,style){
  // Round forehead, reduced muzzle, short tapered chin. Maintain a full
  // cranium in profile and keep facial landmarks on the animated UV surface.
  const mini=style==='mini',long=style==='manga';
  skull.splice(0,7,
    [-1.8,.64,1.4,7.24],[-1.23,2.72,3.8,5.24],[.54,5.11,6.74,2.69],
    [3.43,7.03,9.15,.58],[6.21,7.87,10.01,-.1],[9.52,8.06,10.32,-.31],
    [12.72,7.92,10.48,-.46],[15.3,7.29,9.54,-.64]);
  for(const row of skull)row[1]*=mini?1.075:long?.96:1;
}

// Two-tone cel lighting in world space. Use the same material parameters as
// the editable costume and face, so changes also appear during playback.
const vertex=`
  varying vec3 vN;
  varying vec2 vUv;
  varying vec3 pigment;
  void main(){
    vN=normalMatrix*normal;
    vUv=uv;
    pigment=vec3(1.);
    #ifdef USE_COLOR
      pigment=color;
    #endif
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const fragment=`
  varying vec3 vN;
  varying vec2 vUv;
  varying vec3 pigment;
  uniform vec3 baseColor;
  uniform sampler2D atlas;
  uniform vec3 sun;
  uniform float face;
  void main(){
    vec3 n=normalize(vN);
    if(!gl_FrontFacing)n=-n;
    vec3 l=normalize(mat3(viewMatrix)*sun);
    float dotNL=dot(n,l);
    float level=smoothstep(.08,.145,dotNL);
    float light=smoothstep(.72,.785,dotNL);
    vec3 darkSide=mix(vec3(.47,.46,.58),vec3(.88,.78,.75),face);
    vec3 tone=mix(darkSide,vec3(.90,.90,.94),level)+.108*light+.058*max(0.,dotNL);
    vec3 color=baseColor*pigment*tone;
    #ifdef PORTRAIT
      vec3 details=texture2D(atlas,vUv).rgb;
      color*=details;
    #endif
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
function inkMaterial(){
  return new T.ShaderMaterial({
    side:T.BackSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,
    vertexShader:`
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        vec3 n=normalize(normalMatrix*normal);
        vec4 clip=projectionMatrix*p;
        float width=min(.126,.0027*clip.w/projectionMatrix[1][1]);
        p.xy+=n.xy*width;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`void main(){gl_FragColor=vec4(.023,.016,.037,1.);
      #include <colorspace_fragment>
    }`
  });
}
export function illustrate(parts,shell){
  const mats=new Map(),ink=inkMaterial(),sun=new T.Vector3(-150,280,165);
  for(const obj of parts){
    const original=obj.material;
    if(!mats.has(original)){
      const material=new T.ShaderMaterial({
        vertexShader:vertex,fragmentShader:fragment,
        vertexColors:original.vertexColors,side:original.side,
        defines:original.map?{PORTRAIT:1}:{},
        uniforms:{baseColor:{value:original.color},sun:{value:sun},
          atlas:{value:original.map},face:{value:original.map?1:original===shell?.48:0}}
      });
      if(original.map)material.userData.faceMap=original.map;
      mats.set(original,material);
    }
    obj.material=mats.get(original);
    // Outlines only on solid surfaces. The thin eyelids and fabric ribbons
    // already carry their own edges.
    if(original.vertexColors||obj.geometry.type==='TubeGeometry'||obj.scale.y<.38)continue;
    const line=new T.Mesh(obj.geometry,ink);
    line.userData.isOutline=true;line.frustumCulled=obj.frustumCulled;
    obj.add(line);
  }
  return {sun,dispose(){ink.dispose();for(const m of mats.values())m.dispose();}};
}
