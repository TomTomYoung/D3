import * as T from 'three';
import {applyAlchanDesign} from './alchanDesign.js';

export const models={classic:'デッサン',anime:'アニメ',manga:'漫画・長身',mini:'デフォルメ',alchan:'アルちゃん ポンコツ１'};
export const illustrated=item=>item.model!=null&&item.model!=='classic';
export function proportions(item){
  const base=item.shape;
  if(!illustrated(item))return base;
  // Proportion multipliers are independent of the editable body measurements.
  const [head,shoulder,pelvis,arm,leg,girth]={
    anime:[1.24,.94,.97,.96,1.03,.9],
    manga:[1.02,1,.96,1.1,1.18,.89],
    mini:[1.74,.87,.93,.73,.66,.93],
    alchan:[1.34,.88,.97,.94,1.01,.84]
  }[item.model];
  return {head:head*base.head,shoulders:base.shoulders*shoulder,
    pelvis:base.pelvis*pelvis,arms:arm*base.arms,legs:leg*base.legs,build:girth*base.build};
}
export function setModel(item,model){
  const was=illustrated(item);
  const previous=item.model;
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
  if(model==='alchan'&&previous!=='alchan')applyAlchanDesign(item);
}
// Two-tone cel lighting in world space. Use the same material parameters as
// the editable costume and face, so changes also appear during playback.
const facialVaryings=`
  #ifdef SCULPT
    varying vec3 localP;
    varying vec3 localN;
    varying vec3 localEye;
    varying vec3 localLight;
  #endif
`;
const vertex=`
  ${facialVaryings}
  uniform vec3 sun;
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
    vec4 p=modelViewMatrix*vec4(position,1.);
    #ifdef SCULPT
      localP=position;
      localN=normal;
      localEye=(isOrthographic?vec3(0.,0.,1.):-p.xyz)*mat3(modelViewMatrix);
      localLight=normalize(sun*mat3(modelMatrix));
    #endif
    gl_Position=projectionMatrix*p;
  }
`;
const fragment=`
  ${facialVaryings}
  #ifdef SCULPT
    uniform vec4 nose;
    uniform float inkPass;
    uniform float noseHighlight;
  #endif
  varying vec3 vN;
  varying vec2 vUv;
  varying vec3 pigment;
  uniform vec3 baseColor;
  uniform sampler2D atlas;
  uniform vec3 sun;
  uniform float face;
  uniform float softLight;
  void main(){
    vec3 n=normalize(vN);
    if(!gl_FrontFacing)n=-n;
    vec3 l=normalize(mat3(viewMatrix)*sun);
    float dotNL=dot(n,l);
    float level=smoothstep(mix(.08,-.28,softLight),mix(.145,.75,softLight),dotNL);
    float light=smoothstep(mix(.72,.45,softLight),mix(.785,.95,softLight),dotNL);
    vec3 darkSide=mix(vec3(.47,.46,.58),vec3(.88,.78,.75),face);
    darkSide=mix(darkSide,vec3(.65,.68,.76),softLight*.55);
    vec3 tone=mix(darkSide,vec3(.90,.90,.94),level)+.108*light+.058*max(0.,dotNL);
    #ifdef SCULPT
      // Give the broad planes of the face a quiet, continuous light ramp.
      // The actual normal is retained at the silhouette and under the nose.
      vec3 eye=normalize(localEye);
      vec3 ln=normalize(localN);
      vec3 key=normalize(localLight);
      float turn=smoothstep(.13,.94,abs(eye.x));
      float front=smoothstep(5.,7.8,localP.z);
      vec3 plane=normalize(vec3(localP.x*.115,(localP.y-8.)*.048,1.));
      float broad=dot(key,plane);
      float lit=smoothstep(.035,.17,broad);
      vec3 skin=mix(vec3(.92,.725,.696),vec3(1.,.985,1.),lit);
      tone=mix(tone,skin,front);

      // Restrict the graphic accent to the surface turning under the tip.
      // The bridge becomes more descriptive at oblique angles.
      float x=localP.x/nose.y, y=localP.y-nose.x;
      float strength=smoothstep(.8,2.6,nose.z);
      float away=clamp(-key.x,-1.,1.);
      float side=mix(.18,.46,turn);
      float r=abs(x-away*(.09-y*.37));
      float bottom=1.-smoothstep(.36,.56,-y);
      float width=(side+.13*strength)*clamp(.96+y*.85,.28,1.);
      float lower=smoothstep(.16,.59,-ln.y)*bottom*(1.-smoothstep(width-.075,width+.04,r));
      float volume=smoothstep(.12,.7,ln.x*away-ln.y*.48);
      float nearTip=(1.-smoothstep(.85,1.34,abs(x)))*(1.-smoothstep(.5,1.45,abs(y)));
      float ridge=(1.-smoothstep(.39,.87,ln.z))*(1.-smoothstep(.6,1.24,abs(x)))
                    *(1.-smoothstep(.65,2.82,y))*smoothstep(-.36,.20,y);
      // For the far side of the bridge, suggest a fine line where
      // the surface turns away, even before it occludes the far cheek.
      float rim=(1.-smoothstep(.01,.21,dot(eye,ln)))*turn*nearTip*smoothstep(-.32,.04,y);
      float highlight=(1.-smoothstep(.065,.135,length(vec2(x+.21*away,(y-.13)*.84))))*smoothstep(.08,.5,eye.z);
      // Only reveal the paired, shallow hollows from below.
      float under=smoothstep(.085,.5,-eye.y);
      lower*=1.-.92*under;
      float underside=under*smoothstep(.19,.7,-ln.y)
           *(1.-smoothstep(.36,.93,length(vec2(x,y+.48))));
      float hollow=under*(1.-smoothstep(.38,1.2,
        length(vec2((abs(x)-.55)/.18,(y+.66)/.092))))*smoothstep(.12,.44,-ln.y);
      float accent=max(max(lower*(.73+strength*.17),rim*.71),hollow*.57)+underside*.32+ridge*(.1+.3*turn);
      tone*=mix(vec3(1.),vec3(.95,.70,.59),front*nearTip*volume*(.16+.36*turn));
      tone*=mix(vec3(1.),vec3(.66,.34,.29),front*accent);
      tone+=front*highlight*vec3(.12,.24,.36)*noseHighlight;
    #endif
    vec3 color=baseColor*pigment*tone;
    #ifdef PORTRAIT
      vec3 details=texture2D(atlas,vUv).rgb;
      color*=details;
      #ifdef SCULPT
        if(inkPass>.5)color=details*(1.-front*max(.92*max(lower,hollow),.88*rim+.34*ridge*turn));
      #endif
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
    if(obj.userData.customMaterial)continue;
    const original=obj.material;
    if(!mats.has(original)){
      if(original.userData.flatTint){
        const material=new T.MeshBasicMaterial({color:original.color,side:original.side});
        material.color=original.color;mats.set(original,material);
      }else{
        const material=new T.ShaderMaterial({
          vertexShader:vertex,fragmentShader:fragment,
          vertexColors:original.vertexColors,side:original.side,
          defines:original.map?{PORTRAIT:1,...(obj.userData.sculpt?{SCULPT:1}:{})}:{},
          uniforms:{nose:{value:obj.userData.sculpt},inkPass:{value:0},noseHighlight:{value:original.userData.hideNoseHighlight?0:1},baseColor:{value:original.color},sun:{value:sun},
            atlas:{value:original.map},softLight:{value:original.userData.softLight?1:0},face:{value:original.map?1:original===shell?.48:0}}
        });
        if(original.map)material.userData.faceMap=original.map;
        mats.set(original,material);
      }
    }
    obj.material=mats.get(original);
    // Outlines only on solid surfaces. The thin eyelids and fabric ribbons
    // already carry their own edges.
    if((original.vertexColors&&!obj.userData.ear)||obj.geometry.type==='TubeGeometry'||obj.scale.y<.38)continue;
    const line=new T.Mesh(obj.geometry,ink);
    line.userData.isOutline=true;line.frustumCulled=obj.frustumCulled;
    obj.add(line);
  }
  return {sun,dispose(){ink.dispose();for(const m of mats.values())m.dispose();}};
}
