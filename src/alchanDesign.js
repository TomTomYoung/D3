import {featureDefaults,noseDefaults} from './features.js';

// The first, blue-bob portrait supplied by the author is the identity reference.
// Only its head and high collar are visible. The rest of this neutral outfit is
// a production extension, not a claim about the unseen reference artwork.
export const alchanDesign={
  version:1,name:'アルちゃん',hair:'#659cce',iris:'#28cfce',skin:'#ffe0cf',
  collar:'#58647c',jacket:'#e0e8ed',trousers:'#273c59',shoes:'#374255'
};

export function applyAlchanDesign(item){
  item.sex='female';
  item.color=alchanDesign.skin;
  item.features=featureDefaults();
  Object.assign(item.features.jaw,{length:89,width:94,round:18,angle:99,depth:0});
  Object.assign(item.features.cheek,{width:102,fullness:24,height:5,blush:78});
  Object.assign(item.features.eye,{width:120,height:110,gap:-12,level:-5,tilt:3,iris:108,pupil:72,lash:115,depth:7});
  Object.assign(item.features.brow,{width:92,weight:100,level:-12,tilt:2,arch:8});
  Object.assign(item.features.mouth,{width:103,level:5,curve:10,thickness:84,opening:95});
  Object.assign(item.features.ear,{size:91,width:92,flare:20,tilt:9});
  item.nose={...noseDefaults(),height:80,bridge:76,width:84,tip:8};
  Object.assign(item.face,{enabled:true,hideHair:false,tucked:false,hair:'bob',
    hairColor:alchanDesign.hair,iris:alchanDesign.iris,
    eyeR:100,eyeL:100,smile:22,mouth:0,brow:0,gazeX:0,gazeY:0});
  item.hands.detail=true;
  item.outfit={top:'highneck',bottom:'pants',shoes:true,
    fabric:alchanDesign.jacket,trousers:alchanDesign.trousers,
    leather:alchanDesign.shoes,accent:alchanDesign.collar};
  return item;
}
