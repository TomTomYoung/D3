import * as T from 'three';

// Compare neighbouring view-space normals, including the alpha channel so
// silhouettes survive on a transparent canvas. Drop smooth shading gradients.
export function renderInk(ctx,renderer,scene,camera,w,h){
  const material=new T.MeshNormalMaterial({side:T.DoubleSide});
  const previous=scene.overrideMaterial,faces=[],outlines=[],sculpts=[],details=[];
  try{
    // Preserve facial features in the edge pass. Sampling the white
    // UV atlas as unlit color keeps both irises and lids independent of light.
    scene.traverseVisible(obj=>{
      if(!obj.isMesh)return;
      if(obj.userData.isOutline){outlines.push(obj);obj.visible=false;return;}
      if(obj.userData.customMaterial&&obj.userData.joint==='head'){
        details.push([obj.material,obj.material.allowOverride]);
        obj.material.allowOverride=false;return;
      }
      const atlas=obj.material.userData?.faceMap||obj.material.map;
      if(obj.userData.sculpt&&atlas){
        const mat=obj.material;
        sculpts.push([mat,mat.allowOverride]);
        mat.allowOverride=false;mat.uniforms.inkPass.value=1;
      }else if(obj.userData.joint==='head'&&atlas){
        faces.push([obj,obj.material]);
        obj.material=new T.MeshBasicMaterial({map:atlas,side:T.DoubleSide});
        obj.material.allowOverride=false;
      }
    });
    scene.overrideMaterial=material;
    renderer.render(scene,camera);
    ctx.drawImage(renderer.domElement,0,0);
  }finally{
    for(const [mat,allow] of sculpts){mat.allowOverride=allow;mat.uniforms.inkPass.value=0;}
    for(const [mat,allow] of details)mat.allowOverride=allow;
    for(const [obj,original] of faces){obj.material.dispose();obj.material=original;}
    for(const obj of outlines)obj.visible=true;
    scene.overrideMaterial=previous;material.dispose();
  }
  const source=ctx.getImageData(0,0,w,h).data;
  const image=ctx.createImageData(w,h),pixels=image.data;
  const gap=Math.max(1,Math.round(Math.max(w,h)/1350));
  const dx=gap*4,dy=dx*w;
  const contrast=(a,b)=>{
    if(!source[a+3]&&!source[b+3])return 0;
    return Math.max(Math.abs(source[a+3]-source[b+3]),
      Math.abs(source[a]-source[b]),Math.abs(source[a+1]-source[b+1]),Math.abs(source[a+2]-source[b+2]));
  };
  for(let y=0;y<h;y++){
    for(let x=0;x<w;x++){
      const i=(y*w+x)*4;
      if(!source[i+3]&&(x<gap||!source[i-dx+3])&&(y<gap||!source[i-dy+3]))continue;
      const edge=Math.max(x>=gap?contrast(i,i-dx):0,y>=gap?contrast(i,i-dy):0);
      if(edge>22){
        pixels[i]=pixels[i+1]=pixels[i+2]=22;
        pixels[i+3]=Math.min(255,(edge-22)*4.8);
      }
    }
  }
  ctx.putImageData(image,0,0);
}
