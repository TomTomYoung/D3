// Character design lives outside the animated face channels. A preset changes
// these proportions without changing the current expression or its keys.
const shift=label=>[label,-100,100,0];
const scale=(label,min=65,max=135)=>[label,min,max,100];
const angle=(label,min,max,start=0)=>[label,min,max,start,'°'];
export const featureLabels={jaw:'顎',cheek:'頬',ear:'耳',eye:'目',brow:'眉',nose:'鼻',mouth:'口'};
export const featureControls={
  jaw:{
    length:scale('顎の長さ',70,140),width:scale('顎先の幅',55,155),
    depth:shift('顎先の前後'),angle:scale('エラの幅',80,120),round:shift('顎の丸み')
  },
  cheek:{
    width:scale('頬の幅',87,113),height:shift('頬骨の上下'),
    fullness:shift('頬のふくらみ'),blush:scale('頬の赤み',0,200)
  },
  ear:{
    size:scale('耳の大きさ',60,145),width:scale('耳幅'),height:shift('耳の上下'),
    depth:shift('耳の前後'),flare:angle('耳の開き',5,65,25),
    tilt:angle('耳の傾き',-26,35,10),lobe:scale('耳たぶ',45,165)
  },
  eye:{
    width:scale('目の横幅',63,125),height:scale('目の縦幅',48,132),
    gap:shift('目の間隔'),level:shift('目の上下'),tilt:angle('目尻の傾き',-18,22),
    iris:scale('虹彩の大きさ',48,132),pupil:scale('瞳孔の大きさ',35,140),
    lash:scale('まつ毛の太さ',35,185),depth:shift('目の奥行き')
  },
  brow:{
    width:scale('眉の長さ',50,130),weight:scale('眉の太さ',35,260),
    gap:shift('眉の間隔'),level:shift('眉の上下'),tilt:angle('眉の傾き',-24,24),
    arch:shift('眉山の高さ')
  },
  mouth:{
    width:scale('口幅',55,165),level:shift('口の上下'),depth:shift('口元の前後'),
    curve:shift('口角の傾き'),thickness:scale('唇の厚み',35,220),
    opening:scale('開く縦幅',50,140)
  }
};
const map=(obj,fn)=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,fn(v)]));
export const featureDefaults=()=>map(featureControls,group=>map(group,def=>def[3]));
export function validFeatures(features){
  return Object.entries(featureControls).every(([key,defs])=>
    Object.entries(defs).every(([name,[,lo,hi]])=>{
      const value=features?.[key]?.[name];
      return Number.isFinite(value)&&value>=lo&&value<=hi;
    }));
}

export const facePresets={
  normal:['標準',{}],
  soft:['丸顔',{
    jaw:{length:77,width:127,round:67,angle:105,depth:-26},
    cheek:{width:108,fullness:69,height:-40,blush:135},
    eye:{width:107,height:112,gap:26,level:-38,tilt:-8,iris:111,lash:118},
    brow:{width:82,level:14,arch:37,tilt:-8,weight:108},
    mouth:{width:85,curve:49,thickness:118,depth:-10},
    ear:{size:93,lobe:125,flare:31},nose:{height:76,bridge:67,width:92,tip:26}
  }],
  sharp:['面長',{
    jaw:{length:129,width:76,angle:90,round:-30,depth:22},
    cheek:{width:94,height:62,fullness:-39,blush:39},
    eye:{width:108,height:72,tilt:13,gap:-27,level:18,iris:83,lash:124,depth:25},
    brow:{width:105,tilt:13,arch:-28,weight:140,level:-12},
    mouth:{width:126,level:-28,curve:-18,thickness:105,depth:16},
    ear:{size:109,tilt:17,flare:19},nose:{height:123,bridge:136,width:88,tip:-27}
  }],
  bold:['角顔',{
    jaw:{length:121,width:149,round:72,angle:118,depth:59},
    cheek:{width:103,height:45,fullness:-7,blush:8},
    eye:{height:58,level:22,gap:23,width:95,iris:73,tilt:3,lash:75,depth:70},
    brow:{width:115,weight:245,level:-48,tilt:10,arch:-54,gap:-21},
    mouth:{width:148,level:-36,thickness:160,curve:-13,depth:35},
    ear:{size:115,width:105,tilt:7},nose:{height:138,bridge:141,width:131,tip:-32}
  }]
};
export function applyFacePreset(item,key){
  const changes=facePresets[key][1];
  item.features=featureDefaults();
  for(const group of Object.keys(item.features))Object.assign(item.features[group],changes[group]);
  item.nose={...noseDefaults(),...changes.nose};
}

export const noseControls={
  height:['鼻の高さ',55,150,100],bridge:['鼻筋の高さ',40,160,100],
  width:['鼻幅',65,145,100],tip:['鼻先の上下',-100,100,0]
};
export const noseDefaults=()=>map(noseControls,def=>def[3]);

// Atlas coordinates in the same units used for the portrait drawing.
export function faceLayout(model,{eye,brow,mouth,cheek}){
  const ex=3.48+eye.gap*.0062,ey=8.08+eye.level*.009;
  const ew=1.045*eye.width/100;
  const eh=(model==='mini'?1.22:model==='manga'?.86:1.11)*eye.height/100;
  const bx=ex+brow.gap*.006;
  const by=ey+1.48+1.43*eh+brow.level*.0105;
  return {ex,ey,ew,eh,bx,by,my:2.57+mouth.level*.0074,cy:5.45+cheek.height*.011};
}
