// All lengths are in cm at the target plane. A panel can occupy only part
// of the viewport's height. Expand the projection outside it, keeping the
// distance, vertical field of view and scale inside the panel unchanged.
const rad=Math.PI/180;
export function frameMetrics(view,aspect){
  const [w,h]=view.frame.split(':').map(Number);
  const ratio=w/h||aspect;
  const fraction=Math.min(1,aspect/ratio);
  const locked=view.frame!=='free' && view.lockFrame;
  const heightPerSpan=locked?1:fraction/Math.min(1,aspect/.83);
  const height=view.span*heightPerSpan;
  const tangent=Math.tan(view.fov*rad/2)*(locked?1:fraction);
  return {ratio,heightPerSpan,height,tangent,distance:height/(2*tangent),
    viewportHeight:height/fraction,
    viewportFov:locked?2*Math.atan(tangent/fraction)/rad:view.fov};
}

export function cropRect(w,h,ratio){
  const [a,b]=ratio.split(':').map(Number);
  const r=a/b||w/h;
  const width=Math.min(w,h*r),height=Math.min(h,w/r);
  return {x:(w-width)/2,y:(h-height)/2,w:width,h:height};
}

// URL and embedded preview share the same bounded controls. These limits
// keep both the face plane and the outstretched hand in front of the lens.
export function studyLens({fov,span,ortho}={}){
  function within(value,min,max,fallback){
    const n=Number(value);
    return Number.isFinite(n)&&n>=min&&n<=max?n:fallback;
  }
  return {frame:'4:3',lockFrame:true,span:within(span,160,250,200),
    fov:within(fov,20,90,60),ortho:ortho===true||ortho==='1'};
}
