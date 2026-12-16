// DOM-independent style for the independently authored Alchan model.
import * as THREE from 'three';

export function hairPart(mesh){
  if(/hair|bob/i.test(mesh.name))return true;
  for(let node=mesh;node;node=node.parent)if(node.userData?.part==='hair'||/^(hair|bob)(?:[ _.-]|$)/i.test(node.name))return true;
  return false;
}

export function materialKind(mesh,mat){
  const name=(mat.name+' '+mesh.name).toLowerCase();
  if(hairPart(mesh)||/hair|bob/.test(name))return 'hair';
  if(/skin|ear|neck$/.test(name)&&!/cloth|high.neck/.test(name))return 'skin';
  if(/iris|sclera|glint|highlight|pupil|eyelash|brow|closed.mouth|lip.slit|oral|tongue|teeth/.test(name))return 'eye';
  return 'cloth';
}

// Only the light response is replaced. The native glTF UV maps, vertex colors,
// alpha, morphs, skinning and real normals are retained. No reference image is
// projected onto the model, and the original material is always available.
export function illustrationMaterial(mesh,original){
  const kind=materialKind(mesh,original);
  const mat=original.isMeshStandardMaterial?original.clone():new THREE.MeshStandardMaterial({
    color:original.color?.clone()||new THREE.Color(1,1,1),map:original.map||null,
    alphaMap:original.alphaMap||null,alphaTest:original.alphaTest||0,
    opacity:original.opacity,transparent:original.transparent,side:original.side,
    vertexColors:original.vertexColors,
  });
  mat.name=original.name+' · illustration';
  mat.userData={...original.userData,alchanStyle:kind};
  mat.emissive.setRGB(0,0,0);mat.emissiveIntensity=0;
  mat.onBeforeCompile=shader=>{
    const shared=`
      vec3 alchanN = inverseTransformDirection( normal, viewMatrix );
      vec3 alchanL = normalize( vec3( 0.45, 0.66, 0.60 ) );
      float alchanNL = dot( alchanN, alchanL );
      float alchanBand = smoothstep( -0.25, 0.75, alchanNL );
    `;
    const shading={
      skin:`
        vec3 alchanShade = mix( vec3(0.87, 0.74, 0.70), vec3(1.03, 1.01, 1.00), alchanBand );
        outgoingLight = diffuseColor.rgb * alchanShade;
      `,
      hair:`
        vec3 alchanShade = mix( vec3(0.52, 0.60, 0.76), vec3(1.02, 1.04, 1.07), alchanBand );
        vec3 alchanV = inverseTransformDirection( geometryViewDir, viewMatrix );
        vec3 alchanH = normalize( alchanL + alchanV );
        float alchanGloss = pow( max( dot(alchanN, alchanH), 0.0 ), 24.0 );
        float alchanRim = pow( 1.0 - clamp(dot(alchanN,alchanV),0.0,1.0), 3.0 ) * smoothstep(-0.3,0.8,alchanNL);
        outgoingLight = diffuseColor.rgb * alchanShade
          + vec3(0.18,0.24,0.32) * alchanGloss
          + vec3(0.035,0.055,0.080) * alchanRim;
      `,
      eye:`
        outgoingLight = diffuseColor.rgb;
      `,
      cloth:`
        outgoingLight = diffuseColor.rgb * mix( vec3(0.68,0.72,0.82), vec3(1.02,1.02,1.03), alchanBand );
      `,
    }[kind];
    const marker='#include <opaque_fragment>';
    if(!shader.fragmentShader.includes(marker))throw Error('Illustration shader entry is unavailable.');
    shader.fragmentShader=shader.fragmentShader.replace(marker,shared+shading+'\n'+marker);
  };
  mat.customProgramCacheKey=()=>`alchan-illustration-v2-${kind}`;
  return mat;
}
