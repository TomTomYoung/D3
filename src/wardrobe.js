import * as T from 'three';

export const sexes={neutral:'中性',female:'女性',male:'男性'};
export const builds={regular:'標準',slender:'細身',athlete:'筋肉質',full:'ふくよか',petite:'小柄',tall:'長身'};
export function dimensions(sex,build){
  // Head, shoulders, pelvis, arms, legs, girth. Presets are editable starting values.
  const base={neutral:[1,1,1,1,1,1],male:[1,1.11,1,1.05,1.04,1.07],female:[.99,.9,1.09,.94,.96,.92]}[sex];
  const variant={regular:[1,1,1,1,1,1],slender:[.99,.94,.96,1,1.04,.87],athlete:[1,1.12,1.04,1,1,1.18],
    full:[1.03,1.06,1.15,1,.98,1.28],petite:[1.05,.94,.94,.87,.83,.92],tall:[.96,1.02,1.01,1.13,1.17,.98]}[build];
  return Object.fromEntries(['head','shoulders','pelvis','arms','legs','build'].map((k,i)=>[k,Math.min(1.3,Math.max(.75,Math.round(100*base[i]*variant[i])/100))]));
}
export const tops={none:'なし',tee:'半袖 T シャツ',shirt:'長袖シャツ',hood:'パーカー',jacket:'ブレザー',highneck:'ハイネック＋上着'};
export const bottoms={none:'なし',shorts:'ショートパンツ',pants:'ロングパンツ',skirt:'プリーツスカート'};
export const sets={
  plain:['素体','none','none',false,'#f3eee7','#35435a','#545361'],
  everyday:['普段着','tee','pants',true,'#e5a358','#425d7e','#efeee6'],
  sport:['運動着','tee','shorts',true,'#f1f3f0','#26496c','#c84839'],
  casual:['パーカー','hood','pants',true,'#448987','#2e354d','#eee4cd'],
  uniform:['制服 A','jacket','skirt',true,'#354766','#3c435d','#493e46'],
  suit:['制服 B','jacket','pants',true,'#2f3a54','#454956','#322e32'],
  summer:['夏服','shirt','skirt',true,'#e3ecf1','#3d5b6b','#714d3d']
};
export function outfit(key='plain'){
  const [,top,bottom,shoes,fabric,trousers,leather]=sets[key];
  return {top,bottom,shoes,fabric,trousers,leather,accent:'#af4041'};
}

export function dress({item,nodes,form,ball,mesh,parts,pickable,soles,geometry}){
  const clothes=item.outfit||outfit(),{top,bottom,shoes}=clothes;
  const sh=item.shape,B=sh.build,W=sh.shoulders,H=sh.pelvis,A=sh.arms,L=sh.legs;
  const isFemale=item.sex==='female';
  const mats=[],geos=[],updates=[];
  function cloth(color){
    const fabric=new T.MeshStandardMaterial({color,roughness:.9,side:T.DoubleSide});
    if(item.model==='alchan')fabric.userData.softLight=true;
    mats.push(fabric);return fabric;
  }
  const shirt=cloth(clothes.fabric),pant=cloth(clothes.trousers),shoe=cloth(clothes.leather),accent=cloth(clothes.accent);
  if(top==='highneck')accent.userData.flatTint=true;
  const trim=cloth('#f9f5ea'),brass=cloth('#d4b26b'),collar=cloth(clothes.fabric);
  collar.color.multiplyScalar(.64);
  const hide=(name,test=()=>true)=>{
    for(const obj of parts.filter(o=>o.parent===nodes[name]&&test(o))){
      const i=pickable.indexOf(obj);if(i!==-1)pickable.splice(i,1);
      obj.removeFromParent();parts.splice(parts.indexOf(obj),1);
    }
  };
  // Stretch rings between the joints. Vertices are in the parent's local space,
  // so the clothing follows bone edits, including IK and animated poses.
  function clothSurface(parent,material,rows,rings,vertex,closed=true){
    const g=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(rows*rings*3),3),idx=[];
    for(let k=1;k<rows;k++)for(let j=0;j<rings-(closed?0:1);j++){
      const a=(k-1)*rings+j,b=(k-1)*rings+(j+1)%rings;
      idx.push(a,b,a+rings,b,b+rings,a+rings);
    }
    g.setIndex(idx);g.setAttribute('position',p);geos.push(g);
    const obj=mesh(parent,g,material);obj.frustumCulled=false;
    const inverse=new T.Matrix4();
    updates.push(()=>{
      inverse.copy(parent.matrixWorld).invert();
      for(let k=0;k<rows;k++)for(let j=0;j<rings;j++){
        const v=vertex(k,j).applyMatrix4(inverse);
        p.setXYZ(k*rings+j,v.x,v.y,v.z);
      }
      p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();g.computeBoundingBox();
    });
  }
  const pos=(bone,x,y,z)=>new T.Vector3(x,y,z).applyMatrix4(nodes[bone].matrixWorld);
  const ring=(bone,y,w,d,offset=0)=>(angle)=>pos(bone,Math.sin(angle)*w,y,offset+Math.cos(angle)*d);
  const tube=(bone,material,rows,n=40)=>clothSurface(nodes[bone],material,rows.length,n,(i,j)=>rows[i](j*Math.PI*2/n));
  const suit=top==='jacket',long=suit||top==='hood'||top==='shirt'||top==='highneck';
  if(top!=='none'){
    for(const id of ['chest','waist','Rclav','Lclav'])hide(id);
    const ease=top==='hood'?1.09:1;
    const bust=(isFemale?1.11:1)*B*ease;
    const hemWidth=Math.max(18*H,9.15*H+8.4*B)*ease;
    const rows=[ring('hip',bottom==='skirt'?7:4,hemWidth,13.4*B*ease,-.32),ring('hip',10,16.3*H*ease,12.6*B*ease),
      ring('waist',7,14.1*B*ease,10.8*B*ease),ring('chest',1,14.4*B*ease,10.8*B*ease),
      ring('chest',8,16.8*W*ease,11.8*bust,.5),ring('chest',15,18.6*W*ease,12.5*bust,1),
      ring('chest',20,20.5*W*ease,11.5*bust,.6),ring('chest',23,20*W*ease,9.6*B),
      ring('chest',25.5,15*W*ease,8.3*B),ring('chest',27.7,6.3,6)];
    tube('chest',shirt,rows);
    tube('chest',collar,[rows[0],ring('hip',bottom==='skirt'?8:5.4,hemWidth+.16,13.55*B*ease,-.3)]);
    form(nodes.chest,'neckline',[[26,7.4,7.4],[27.9,6.75,6.5],[28.5,5.3,5.3]],top==='highneck'?accent:suit?trim:collar);
    if(top==='highneck'){
      const short=item.model==='alchan',length=short?4.4:8.6;
      form(nodes.neck,'highCollar'+short,[[.6,5.7,5.6],[length*.40,5.65,5.58],[length*.78,5.45,5.35],[length,5.3,5.2]],accent);
      for(let i=0;i<3;i++)form(nodes.neck,'collarRib'+short+i,
        [[1.3+i*length*.23,5.69-i*.11,5.62-i*.11],[1.38+i*length*.23,5.69-i*.11,5.62-i*.11]],collar);
    }
    const ribbon=(material,sections)=>{
      clothSurface(nodes.chest,material,sections.length,5,(i,j)=>{
        const [k,left,right,lift]=sections[i],a=left+(right-left)*j/4;
        const v=rows[k](a);
        return v.add(new T.Vector3(0,0,lift).transformDirection(nodes.chest.matrixWorld).multiplyScalar((lift*1.55+.12)*item.size));
      },false);
    };
    if(suit||top==='shirt'){
      if(suit)ribbon(trim,[[4,-.005,.005,.21],[5,-.25,.25,.2],[6,-.34,.34,.25],[7,-.38,.38,.28],[8,-.44,.44,.33],[9,-.72,.72,.4]]);
      for(const d of [-1,1]){
        if(suit)ribbon(collar,[[4,0,d*.03,.42],[5,d*.16,d*.46,.44],[6,d*.27,d*.55,.41],[7,d*.32,d*.45,.42],[8,d*.41,d*.64,.43],[9,d*.69,d*1.19,.44]]);
        ribbon(trim,[[6,d*.18,d*.21,.55],[7,d*.02,d*.34,.6],[8,0,d*.39,.54],[9,d*.13,d*.88,.5]]);
      }
      ribbon(accent,[[suit?4:3,0,.001,.54],[5,-.105,.105,.56],[6,-.067,.067,.77],[7,-.085,.085,.77],[8,-.12,.12,.78],[9,-.08,.08,.68]]);
      ball(nodes.chest,0,23,9.6*B+1.09,1.34,1.31,.7,accent);
      if(suit){
        for(const k of [1,2,3]){
          const btn=ball(nodes.chest,0,0,0,.72,.72,.43,brass);
          updates.push(()=>btn.position.copy(nodes.chest.worldToLocal(rows[k](0))).z+=.45);
        }
      }
    }
    if(top==='highneck'){
      ribbon(accent,[[3,-.05,.05,.3],[4,-.14,.14,.31],[5,-.21,.21,.32],
        [6,-.26,.26,.33],[7,-.31,.31,.35],[8,-.39,.39,.36],[9,-.68,.68,.40]]);
      for(const d of [-1,1])ribbon(trim,[[3,d*.05,d*.075,.42],[4,d*.14,d*.18,.43],
        [5,d*.21,d*.25,.44],[6,d*.26,d*.30,.45],[7,d*.31,d*.35,.46],
        [8,d*.39,d*.44,.47],[9,d*.68,d*.75,.49]]);
    }
    if(top==='hood'){
      ball(nodes.chest,0,24,-8.1,14*W,8,8,shirt);
      for(const d of [-1,1]){
        const hem=ball(nodes.chest,d*6.7,26,-2.2,4.3,3.1,9.8,collar);
        hem.rotation.z=d*.45;
        ribbon(trim,[[5,d*.19,d*.217,.55],[6,d*.17,d*.197,.55],[7,d*.15,d*.18,.56],[8,d*.17,d*.20,.63],[9,d*.38,d*.44,.8]]);
      }
    }
  }
  if(bottom!=='none'){
    hide('hip');
    form(nodes.hip,'waistband',[[-8,8.8,7,-1],[-5,15.6,10.7,-1],[0,17.2,12,-1],[8,14.8,11.4],[10.7,13.5,10.7]],pant).scale.set(H,1,B);
  }
  if(bottom==='skirt'){
    const n=96,hip=nodes.hip;
    clothSurface(hip,pant,6,n,(i,j)=>{
      const a=2*Math.PI*j/n,t=i/5,x=Math.sin(a),z=Math.cos(a),pleat=1+[0,.045,.036,-.026][j%4]*t;
      const blend=T.MathUtils.smoothstep(x,-.56,.56);
      const edge=s=>pos(s+'leg',(x*24.5*pleat+(s==='R'?1:-1)*9.15)*H,-26*L,17.3*B*z*pleat);
      const hem=edge('R').lerp(edge('L'),blend);
      const start=pos('hip',15.4*H*x,9,11.7*B*z);
      const mid=pos('hip',20.4*H*x*pleat,-2,15.7*B*z*pleat);
      return t<=.4?start.lerp(mid,t/.4):mid.lerp(hem,(t-.4)/.6);
    });
  }
  for(const s of ['R','L']){
    const arm=nodes[s+'arm'],elbow=nodes[s+'elbow'],leg=nodes[s+'leg'],knee=nodes[s+'knee'];
    if(top!=='none'){
      if(long)hide(s+'arm');
      else hide(s+'arm',o=>o.position.x!==0||o.geometry===geometry('ball'));
      ball(arm,0,0,0,7.25*B,7.2*B,7.45*B,shirt);
      const upper=form(arm,long?'sleeve':'shortSleeve',long?[[1,7.2,7.3],[-5,7.45,7.53],[-18,6.16,6.45],[-27,5.34,5.68],[-30,4.85,4.96]]:[[1,7.2,7.3],[-6,7.45,7.53],[-15,7.28,7.45]],shirt);
      upper.scale.set(B,A,B);
      if(long){
        hide(s+'elbow');
        ball(elbow,0,0,0,5.3*B,5.3*B,5.4*B,shirt);
        form(elbow,'longSleeve',[[0,5.1,5.15],[-6,5.6,5.94],[-16,4.55,4.87],[-22,3.92,4.12],[-24,3.18,3.36]],shirt).scale.set(B,A,B);
        form(elbow,'cuff',[[-21.8,3.89,4.13],[-25.5,3.21,3.4]],suit?trim:collar).scale.set(B,A,B);
      }else form(arm,'teeCuff',[[-14,7.48,7.62],[-15.4,7.5,7.64]],collar).scale.set(B,A,B);
    }
    if(bottom!=='none'){
      if(bottom==='pants')hide(s+'leg');
      else hide(s+'leg',o=>o.position.x!==0||o.geometry===geometry('ball'));
      ball(leg,0,0,0,8.22*B,8.2*B,9*B,pant);
      if(bottom==='pants'){
        hide(s+'knee');
        form(leg,'trouser',[[-1,8.25,9.26],[-7,8.86,9.83],[-18,8.26,9.15,.4],[-32,6.48,7.18,.2],[-42,6.07,6.5]],pant).scale.set(B,L,B);
        ball(knee,0,0,0,6.08*B,6.08*B,6.41*B,pant);
        form(knee,'pantLeg',[[0,5.96,6.32],[-8,6.66,7.43,-.86],[-18,6.59,7.27,-1.35],[-34,5.01,5.4],[-36.5,5.59,5.86],[-40,4.96,5.1]],pant).scale.set(B,L,B);
      }else form(leg,bottom==='shorts'?'shorts':'innerShorts',[[-1,8.4,9.4],[-8,8.95,10],[bottom==='shorts'?-21:-11,9.06,9.88]],pant).scale.set(B,L,B);
    }
    if(shoes){
      hide(s+'foot');hide(s+'toe');
      const base=nodes[s+'foot'],toe=nodes[s+'toe'];
      form(base,'trainer',[[-6.8,5,10.89,4.2],[-3.7,5.1,11.1,4.2],[.4,4.6,9.2,2.8],[3.4,4.24,5.2]],shoe);
      const heel=form(base,'sole',[[-7.6,4.94,10.8,4],[-6,5.18,11.32,4.25]],trim);
      form(toe,'toeCap',[[-1.5,5.34,6.4,1.8],[.6,5.58,6.3,1.8],[2.2,5.28,5.9,1.8],[3.5,4.56,4.7,1.22]],shoe);
      const front=form(toe,'soleCap',[[-2.36,5.3,6.38,1.8],[-.8,5.54,6.53,1.8]],trim);
      soles.splice(s==='R'?0:2,2,heel,front);
      for(let n=0;n<3;n++)ball(base,0,3.15-n*.96,5.4+n*1.91,3.1,.43,.51,trim);
    }
  }
  return {
    sync(){
      shirt.color.set(clothes.fabric);collar.color.copy( shirt.color ).multiplyScalar(.64);
      pant.color.set(clothes.trousers);shoe.color.set(clothes.leather);accent.color.set(clothes.accent);
      for(const update of updates)update();
    },
    dispose(){for(const m of [...mats,...geos])m.dispose();}
  };
}
