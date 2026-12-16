import {noseControls,featureLabels,featureControls,facePresets} from './features.js';
import {models,illustrated} from './manga.js';
import {sexes,builds,sets,tops,bottoms} from './wardrobe.js';
import {expressions,expression,faceChannels} from './portrait.js';
import {fps} from './studio.js';
import {poses,joints,sides,fingers,handStyles} from './rig.js';
import {button as b,icon as i,escapeText as esc} from './icons.js';
export const $=id=>document.getElementById(id);
export const selected=state=>state.items.find(t=>t.id===state.selected);
const opt=(a,current)=>a.map(([key,label])=>`<option value="${key}" ${key===current?'selected':''}>${label}</option>`).join('');
const select=(id,body,title)=>`<label class="select" title="${title}"><select aria-label="${title}" id="${id}">${body}</select>${i('ChevronDown',15)}</label>`;
const sep='<span class="sep"></span>';
const active=flag=>flag?' active':'';
const segment=(list,value,action)=>`<div class="segment">${list.map(([k,label])=>b(action+':'+k,null,label,active(k===value),label)).join('')}</div>`;
const head=(title,after='')=>`<h2>${title}<span class="grow"></span>${after}</h2>`;
const toggle=(key,title,flag)=>`<button class="toggle" role="switch" aria-checked="${!!flag}" data-do="toggle:${key}">${title}<span></span></button>`;
export function header(state){
  $('bar').innerHTML=`<div class="brand"><svg width="31" height="34" viewBox="0 0 32 34" fill="currentColor"><path d="M16 0 31 8 16 16 1 8Z M1 11 14.5 18.2V34L1 26.5Z M31 11v15.5L17.5 34V18.2l5.1-2.7v10.2l3.6-2V13.6Z"/></svg><strong>D3</strong><span>Pose Studio</span></div>
    <div class="actions">${b('left','PanelLeft','シーンを表示','compact')}${b('undo','Undo2','元に戻す (Ctrl+Z)')}${b('redo','Redo2','やり直す (Ctrl+Y)')}</div>
    <button class="studio-switch${active(state.studio.enabled)}" data-do="studio" title="スタジオモードを切り替え">${i('Clapperboard')}<span>スタジオ</span></button>
    <button class="project"  data-do="rename" title="プロジェクト名を変更"><span>${esc(state.name)}</span>${i('Pencil',14)}</button>
    <div class="actions">${b('help','CircleHelp','操作ガイド (?)')}${sep}${b('open','FolderOpen','プロジェクトを開く (Ctrl+O)','','<span>開く</span>')}${b('save','Save','プロジェクトを保存 (Ctrl+S)','','<span>保存</span>')}${b('export','Download','書き出し (Ctrl+E)','primary','<span>書き出し</span>')}${b('right','PanelRight','調整パネルを表示','compact')}</div>`;
}
export function historyButtons(undo,redo){
  for(const [k,count] of Object.entries({undo,redo}))document.querySelector('[data-do="'+k+'"]').disabled=!count;
}
export function scene(state,thumbs){
  const item=selected(state);
  $('scene').innerHTML=head('シーン',b('add','Plus','素体を追加','mini'))+
    `<div class="layers">${state.items.map(obj=>`<div class="layer ${active(obj===item)} ${!obj.visible?'hidden-layer':''}">
      <button data-do="select:${obj.id}" title="${esc(obj.name)}">${i(obj.handOnly?'Hand':obj.type==='doll'?'PersonStanding':'Box',19)}<span>${esc(obj.name)}</span></button>
      ${b('visible:'+obj.id,obj.visible?'Eye':'EyeOff',obj.visible?'非表示':'表示','mini')}</div>`).join('')}</div>
      <div class="locations add-ons"><a class="original-alchan-link" href="alchan-original.html">アルちゃん 新作スタジオ</a></div>
      <div class="locations add-ons">${b('addAlchan','Sparkles','保存した旧アルちゃん ポンコツ１を追加','raised','ポンコツ１＋')}${b('addAnime','Smile','アニメ素体を追加','raised','アニメ＋')}${b('addHand','Hand','詳細な手を単体で追加','raised','詳細手＋')}</div>
      <div class="locations">${[['room','House','部屋'],['classroom','School','教室']].map(([k,img,t])=>b('set:'+k,img,t+'を配置','raised'+active(state.items.some(o=>o.layout===k&&o.visible)),t)).join('')}</div>
      <button class="load" title="GLB・glTF・OBJ と関連ファイルを一緒に選択" data-do="import">${i('FileBox')}背景を読み込む</button>`;
  const scroll=$('presets').scrollTop;
  $('presets').innerHTML=item?.handOnly?head('手のプリセット')+
    `<div class="tiles">${Object.keys(handStyles).map(k=>`<button class="tile" data-do="grip:${k}"><img draggable="false" alt="" src="${thumbs[k]}" class="${item.handOnly==='L'?'flip':''}"/><span>${k}</span></button>`).join('')}</div>`:head('ポーズプリセット')+
    `<div class="tiles">${poses.map(([key,title])=>`<button class="tile${active(item?.pose===key)}" data-do="preset:${key}" title="${title}のポーズを適用" ${item?.type!=='doll'?'disabled':''}><img draggable="false" alt="" src="${thumbs[key]}"/><span>${title}</span></button>`).join('')}</div>`;
  $('presets').scrollTop=scroll;
}
export function tools(state,ui){
  $('stage-tools').innerHTML=`<div class="projection">${select('projection',opt([['perspective','透視投影'],['ortho','平行投影']],state.view.ortho?'ortho':'perspective'),'投影方法')}</div>
    <div class="toolrow float">
      ${[['select','MousePointer2','選択・ポーズ (V)'],['move','Move','全体を移動 (G)'],['rotate','Rotate3d','関節を回転 (R)'],['pan','Hand','平行移動 (H)']].map(([id,img,label])=>b('tool:'+id,img,label,active(ui.tool===id))).join('')}
      ${sep}${b('toggle:points','Bone','関節を表示 (J)',active(state.points))}${b('toggle:grid','Grid3x3','グリッドを表示',active(state.grid))}
    </div>
    <div class="views float">${[['front','正面'],['side','側面'],['back','背面'],['top','上面']].map(([k,t])=>b('view:'+k,null,t,'',t)).join('')}${sep}${b('view:home','RotateCcw','初期視点に戻す')}</div>
    <div class="zoom float">${b('zoom:out','Minus','縮小')}<button class="zoomval" title="倍率をリセット" data-do="zoom:reset"></button>${b('zoom:in','Plus','拡大')}${sep}${b('fit','Focus','選択物を画面に収める (F)')}</div>
    <div class="screen">${b('full',ui.full?'Minimize':'Maximize','パネル表示を切り替え (Tab)')}</div>`;
}
export function footer(state){
  $('footer').innerHTML=`<div>${i('MousePointerClick',14)}部位を選択</div><div>${i('Mouse',14)}空白ドラッグで回転</div><div>右ドラッグで移動</div><div>ホイールでズーム</div><span class="grow"></span><div class="status"><em></em>${state.items.filter(t=>t.type==='doll').length} 体　/　${state.view.hand||selected(state)?.handOnly?'片手 21 点':Object.keys(joints).length+' 関節'}</div>${b('help','CircleHelp','操作ガイド','mini')}`;
}
export function round(v){return Math.round(v*10)/10;}
export function slider(key,label,v,min,max,unit='°',step=1){
  const p=100*(v-min)/(max-min||1);
  return `<label class="slider ${label.length===1?'axis '+label:''}">
    <span>${label}</span><input aria-label="${label}" type="range" min="${min}" max="${max}" step="${step}" data-key="${key}" value="${v}" style="--pct:${p}%" ${min===max?'disabled':''}>
    <span class="number"><input aria-label="${label}の数値" type="number" min="${min}" max="${max}" step="any" data-key="${key}" value="${round(v)}" ${min===max?'disabled':''}><small>${unit}</small></span></label>`;
}
function xyz(type,data,limits,unit='°'){
  return data.map((v,idx)=>slider(type+'.'+idx,'XYZ'[idx],v,...limits[idx],unit)).join('');
}
const unrestricted=Array(3).fill([-180,180]);
function transform(item){
  const isDoll=item.type==='doll';
  return `<section>${head('位置',b('resetPos','RotateCcw','位置をリセット','mini'))}
    ${xyz('pos',item.pos,Array(3).fill([-1000,1000]),'cm')}
    ${slider('size','倍率',item.size*100,1,1000,'%',.5)}</section>
    <section>${head('全体の回転',b('resetRot','RotateCcw','全体の回転をリセット','mini'))}
    ${xyz('rotation',isDoll?item.angles.root:item.rot,unrestricted)}</section>`;
}
function posePanel(state,ui,obj){
  const j=ui.joint;
  const groups=[...new Set(Object.values(joints).map(o=>o.group))];
  const jointOptions=groups.map(g=>`<optgroup label="${g}">${opt(Object.entries(joints).filter(([,v])=>v.group===g).map(([id,v])=>[id,v.name]),j)}</optgroup>`).join('');
  const limits=state.limit?joints[j].limits:unrestricted;
  const side=ui.side;
  return `<section class="joint">
      ${head('関節の回転',b('resetJoint','RotateCcw','選択関節をリセット','mini'))}
      <div class="jointbar">${select('joint',jointOptions,'関節を選択')}${b('mirror','FlipHorizontal2','ポーズ全体を左右反転','raised')}</div>
      ${xyz('angles',obj.angles[j],limits)}
      ${toggle('limit','可動域制限',state.limit)}
    </section>
    <section>
      ${head('手の形',segment(sides.map(s=>[s,s==='R'?'右手':'左手']),side,'hand'))}
      <div class="handstyles">${Object.keys(handStyles).slice(0,4).map(k=>b('grip:'+k,null,k,'raised',k)).join('')}</div>
      ${b('showFingers','Hand','手の詳細を調整','load more','手の詳細を調整')}
      ${fingers.map((title,idx)=>slider('curl.'+idx,title,Math.min(100,Math.max(0,Math.abs(obj.angles[side+idx+(idx?0:2)][2])/(idx?78:71)*100)),0,100,'%')).join('')}
    </section>
    <section>
      ${head('ポーズ操作')}
      <div class="duo">${b('mirror','FlipHorizontal2','左右反転','raised','左右反転')}${b('neutral','RotateCcw','直立に戻す','raised','直立に戻す')}</div>
    </section>`;
}
const entries=o=>Object.entries(o);
const swatch=(key,title,color)=>`<label class="color">${title}<input type="color" data-color="${key}" value="${color}"></label>`;
const setting=(k,label,options,value)=>`<div class="setting"><span>${label}</span>${select(k,opt(entries(options),value),label)}</div>`;
function bodyChoice(obj){
  return `<section>${head('描画スタイル')}
    <div class="locations">${entries(models).map(([k,t])=>b('model:'+k,null,t,'raised'+active(k===obj.model),t)).join('')}</div>
  </section><section>${head('素体の種類')}${segment(entries(sexes),obj.sex,'sex')}
  <div class="choices">${entries(builds).map(([k,label])=>b('build:'+k,null,label,'raised'+active(k===obj.build),label)).join('')}</div></section>`;
}
function wardrobe(obj){
  const d=obj.outfit;
  return `<section>${head('コーディネート',b('wear:plain','RotateCcw','素体に戻す','mini'))}
    <div class="outfits">${entries(sets).slice(1).map(([key,[label,top,bottom,shoes,fabric,trousers]])=>
      `<button class="raised ${active(d.top===top&&d.bottom===bottom&&d.shoes===shoes&&d.fabric===fabric&&d.trousers===trousers)}" data-do="wear:${key}">
        <span style="--fabric:${fabric};--pants:${trousers}">${i('Shirt',23)}</span>${label}</button>`).join('')}</div></section>
    <section>${head('着せ替え')}
    ${setting('top','トップス',tops,d.top)}${setting('bottom','ボトムス',bottoms,d.bottom)}
    ${toggle('shoes','スニーカー',d.shoes)}</section>
    <section>${head('配色') }${swatch('fabric','トップス',d.fabric)}${swatch('trousers','ボトムス',d.trousers)}
    ${swatch('accent','ネクタイ',d.accent)}${swatch('leather','靴',d.leather)}</section>`;
}
function featuresPanel(obj,ui,angle){
  if(!illustrated(obj))return '';
  const views=[[90,'左横'],[45,'左斜め'],[0,'正面'],[-45,'右斜め'],[-90,'右横']];
  const group=ui.feature||'nose',label=featureLabels[group],nose=group==='nose';
  const controls=nose?noseControls:featureControls[group];
  const shape=nose?obj.nose:obj.features[group],prefix=nose?'nose':'features.'+group;
  const reset=b(nose?'resetNose':'resetFeature:'+group,'RotateCcw',label+'の形を標準に戻す','mini');
  const hair=obj.face.hideHair;
  const hairButton=b('toggle:hideHair',hair?'Eye':'EyeOff',hair?'髪を表示する':'髪を隠して顔立ちを確認','hair-button'+active(hair),hair?'髪を表示':'髪を隠す');
  return `<section class="features">
    ${head('顔立ち',hairButton)}
    <div class="face-presets">${entries(facePresets).map(([key,[title]])=>b('facePreset:'+key,null,'顔全体を「'+title+'」にする','raised',title)).join('')}</div>
    <div class="digits"><div class="segment">${views.map(([a,title])=>b('faceView:'+a,null,title+'向きに拡大',active(angle===a),title)).join('')}</div></div>
    <div class="duo feature-picker">${entries(featureLabels).map(([id,text])=>b('feature:'+id,null,text+'を調整',active(group===id),text)).join('')}${reset}</div>
    ${group==='ear'?toggle('tucked','髪を耳にかける',obj.face.tucked):''}
    ${entries(controls).map(([key,[title,min,max,,unit]])=>slider(prefix+'.'+key,title,shape[key],min,max,unit||'%')).join('')}
    ${b('restoreView','Camera','拡大する前の構図に戻す','load','元の構図に戻す')}
    </section>`;
}
function facePanel(obj,state,ui){
  const focus=ui.faceView?.id===obj.id?ui.faceView:null;
  const f=obj.face,t=state.studio;
  const pads=[['head','顔の向き',obj.angles.head[1]/65,obj.angles.head[0]/55],['gaze','視線',f.gazeX/100,-f.gazeY/100]];
  return `<section>
    ${head('表情',b('portrait','ScanFace','顔に寄る','mini')+b('expression:normal','RotateCcw','表情を戻す','mini'))}
    <div class="choices">${entries(expressions).map(([k,[label]])=>b('expression:'+k,null,label,'raised'+active(f.enabled&&Object.entries(expression(k)).every(([key,val])=>f[key]===val)),label)).join('')}</div>
    ${toggle('face','表情を表示',f.enabled)}
    </section>${featuresPanel(obj,ui,focus?.focus===JSON.stringify(state.view)?focus.angle:null)}<section class="pads">
    ${pads.map(([id,title,x,y])=>`<div>${title}<div class="xy" data-pad="${id}" title="ドラッグで${title}を調整"><em style="left:${50+50*x}%;top:${50+50*y}%"></em></div></div>`).join('')}
    </section><section>
    ${slider('anglesHead.2','首の傾き',obj.angles.head[2],-45,45)}
    ${entries({eyeR:'右目の開き',eyeL:'左目の開き',brow:'眉の角度',mouth:'口の開き',smile:'口角'}).map(([k,label])=>slider('face.'+k,label,f[k],...faceChannels[k],'%')).join('')}
    </section>
    <section>${head('髪と瞳')}${setting('hair','髪型',{none:'なし',short:'ショート',bob:'ボブ',long:'ロング'},f.hair)}
    ${swatch('hairColor','髪色',f.hairColor)}${swatch('iris','瞳の色',f.iris)}</section>
    ${t.enabled?`<section>${head('自動モーション')}${toggle('blink','まばたき',t.blink)}${toggle('breath','呼吸・髪の揺れ',t.breath)}${toggle('talk','口パク',t.talk)}</section>`:''}`;
}
export function timeline(state,ui){
  const t=state.studio,el=$('timeline');
  el.hidden=!t.enabled;document.body.classList.toggle('studio',t.enabled);
  if(!t.enabled){el.innerHTML='';return;}
  const end=t.seconds*fps;
  const onKey=t.keys.some(k=>k.at===t.frame);
  el.innerHTML=`<div class="transport">
      ${b('begin','SkipBack','先頭へ')}${b('play',ui.playing?'Pause':'Play',ui.playing?'一時停止':'再生','play')}
      ${b('toggle:loop','Repeat2','ループ再生',active(t.loop))}
      <output id="time"></output>${sep}
      ${b('key','DiamondPlus','現在の全員の姿勢、表情、カメラを記録','key',onKey?'キー更新':'キー追加')}
      ${b('unkey','DiamondMinus','現在のキーを削除')}
      <span class="grow"></span>
      <label class="duration"><input id="duration" type="number" aria-label="再生時間" min="1" max="60" step="1" value="${t.seconds}">秒</label>
      ${b('toggle:smooth','AudioLines','滑らかに補間',active(t.smooth))}
      ${b('record','Video','WebM 動画を保存','video','<span>録画</span>')}
    </div>
    <div class="ruler"><div class="ticks">${Array.from({length:7},(_,i)=>`<span>${round(i*t.seconds/6)}s</span>`).join('')}</div>
      <div class="track"><div class="scrubline"></div>${t.keys.map(k=>`<button data-do="seek:${k.at}" style="left:${100*k.at/end}%" title="${round(k.at/fps)} 秒へ" class="mark${active(k.at===t.frame)}"></button>`).join('')}
      <input type="range" id="scrub" min="0" max="${end}" step="1" aria-label="再生位置" value="${t.frame}"></div></div>`;
  el.querySelector('[data-do="unkey"]').disabled=!onKey;
  updateTime(t);
}
export function updateTime(t){
  if(!$('time'))return;
  $('time').textContent=(t.frame/fps).toFixed(2)+' s';
  $('scrub').value=t.frame;
  $('timeline').style.setProperty('--time',t.frame*100/(t.seconds*fps)+'%');
}

const shapes={head:'頭の大きさ',shoulders:'肩幅',pelvis:'腰幅',arms:'腕の長さ',legs:'脚の長さ',build:'太さ'};
function fingerPanel(obj,ui,limit,solo){
  const s=ui.side,sign=s==='R'?1:-1,d=ui.digit,cfg=obj.hands;
  const editDigit=(label,k,axis=2)=>{
    const id=s+d+k,m=axis===0?1:sign;
    const range=limit?joints[id].limits[axis].map(v=>v*m).sort((a,b)=>a-b):unrestricted[axis];
    return slider('digit.'+k+'.'+axis,label,obj.angles[id][axis]*m,...range);
  };
  const scales={size:['手の大きさ',75,130],width:['手の幅',85,115],length:['全指の長さ',75,130],girth:['全指の太さ',80,120],nail:['爪の長さ',0,135]};
  const titles=d?['付け根','第二関節','第一関節']:['付け根 CM','根元 MP','先端 IP'];
  return `<section class="fingers">
    ${head(obj.handOnly?'手モデル':'手の詳細',segment([['R','右手'],['L','左手']],s,'hand'))}
    ${obj.handOnly?'':toggle('detail','詳細な手モデル',cfg.detail)}
    ${toggle('solo','この手だけを表示',solo)}
    <div class="handstyles">${[['back','手の甲'],['palm','手のひら'],['oblique','斜め']].map(([k,t])=>b('handView:'+k,null,t+'を拡大','raised',t)).join('')}
    ${b('backView','RotateCcw','元の構図に戻す','mini')}</div>
    ${obj.handOnly?'':`<div class="choices grips">${Object.keys(handStyles).map(k=>b('grip:'+k,null,k,'raised',k)).join('')}</div>`}
    </section>
    <section>${head('指の関節',b('resetDigit','RotateCcw','選択した指を伸ばす','mini'))}
    <div class="digits">${segment(fingers.map((t,i)=>[i,t]),d,'digit')}</div>
    ${titles.map((t,k)=>editDigit(t,k)).join('')}
    ${editDigit('開き',0,0)}${editDigit('ひねり',0,1)}
    ${cfg.detail?slider('fingerSize.length',fingers[d]+'の長さ',cfg.digits[d].length*100,80,120,'%')+
      slider('fingerSize.girth',fingers[d]+'の太さ',cfg.digits[d].girth*100,80,120,'%'):''}
    ${obj.handOnly?'':b('copyHand','FlipHorizontal2','反対の手に指の形をコピー','load','反対の手にコピー')}
    </section>
    ${cfg.detail?`<section>${head('形状',b('resetHand','RotateCcw','手の形状をリセット','mini'))}
    ${entries(scales).map(([k,[t,min,max]])=>slider('handShape.'+k,t,cfg[k]*100,min,max,'%')).join('')}
    ${toggle('creases','手相と関節のしわ',cfg.creases)}
    ${obj.handOnly?`<label class="color">手の色<input type="color" id="color" value="${obj.color}"></label>`:''}</section>`:''}
    <section>${head('手首',b('resetWrist','RotateCcw','手首をリセット','mini'))}
    ${xyz('wrist',obj.angles[s+'hand'],limit?joints[s+'hand'].limits:unrestricted)}
    ${toggle('limit','可動域制限',limit)}
    </section>`;
}
function bodyPanel(obj){
  return bodyChoice(obj)+`<section>${head('プロポーション',b('resetShape','RotateCcw','体型をリセット','mini'))}
    ${Object.entries(shapes).map(([key,label])=>slider('shape.'+key,label,obj.shape[key]*100,75,130,'%')).join('')}
    <label class="color">素体の色<input type="color" id="color" value="${obj.color}"></label></section>`+transform(obj);
}
export const frameOptions=[['free','画面全体'],['1:1','正方形　1:1'],['4:3','横長　4:3'],['16:9','横長　16:9'],['128:91','横長　128:91'],['3:4','縦長　3:4'],['9:16','縦長　9:16'],['91:128','縦長　91:128']];
function cameraPanel(state){
  const v=state.view;
  return `<section>${head('カメラ',b('view:home','RotateCcw','初期視点に戻す','mini'))}
    ${segment([['p','透視投影'],['o','平行投影']],v.ortho?'o':'p','projection')}
    ${segment([['30','30°'],['60','60°'],['90','90°']],v.ortho?'':String(v.fov),'lens')}
    ${v.ortho?'':slider('view.fov','画角',v.fov,10,110)}
    ${slider('view.yaw','水平角',v.yaw,-180,180)}
    ${slider('view.pitch','仰俯角',v.pitch,-89.9,89.9)}
    ${slider('view.roll','傾き',v.roll,-180,180)}
    ${slider('view.span','表示範囲',v.span,8,1500,'cm')}
    </section><section>${head('コマの構図')}
    ${select('frame',opt(frameOptions,v.frame),'画像の縦横比')}
    ${v.frame==='free'?'':toggle('lockFrame','コマ内の構図を固定',v.lockFrame)}
    <output id="camera-size" aria-label="注視点の面に写る高さとカメラの距離"></output>
    ${toggle('thirds','三分割線',state.thirds)}
    ${toggle('grid','床グリッド',state.grid)}
    </section><section>${head('照明')}
    ${slider('light','光の向き',state.light,-180,180)}
    ${toggle('shadow','接地影',state.shadow)}
    </section>`;
}
export function properties(state,ui,reset=false){
  const obj=selected(state),doll=obj?.type==='doll';
  if(obj?.handOnly||state.view.hand){
    ui.side=obj.handOnly||state.view.hand.side;
    if(ui.joint[0]!==ui.side||!/^.(hand|[0-4][0-2])$/.test(ui.joint))ui.joint=ui.side+ui.digit+'0';
  }
  const handTab=['fingers','Hand','手指'];
  const options=obj?.handOnly?[handTab,['body','Move','配置']]:doll?[['pose','PersonStanding','ポーズ'],['body','UserRound','体型'],handTab,['wear','Shirt','衣装'],['face','Smile','表情']]:obj?[['body','Box','背景の配置']]:[];
  options.push(['camera','Camera','カメラ']);
  if(!options.some(([k])=>k===ui.tab))ui.tab=options[0][0];
  $('tabs').innerHTML=options.map(([k,img,t])=>b('tab:'+k,img,t,active(ui.tab===k),t)).join('');
  const p=$('properties'),scroll=reset?0:p.scrollTop;
  const controls=ui.tab==='fingers'?fingerPanel(obj,ui,state.limit,state.view.hand):ui.tab==='face'?facePanel(obj,state,ui):ui.tab==='wear'?wardrobe(obj):ui.tab==='camera'?cameraPanel(state):ui.tab==='pose'?posePanel(state,ui,obj):doll&&!obj.handOnly?bodyPanel(obj):transform(obj);
  p.innerHTML=controls+(obj&&ui.tab!=='camera'?`<section class="object">${head(esc(obj.name),b('label','Pencil','名前を変更','mini')+b('duplicate','Copy','複製','mini')+b('remove','Trash2','削除','mini'))}</section>`:'');
  const restore=p.querySelector('[data-do="restoreView"]');
  if(restore)restore.disabled=ui.faceView?.id!==obj.id;
  p.scrollTop=scroll;
}
export function dialog(title,content,submit='閉じる'){
  const el=$('modal');
  el.innerHTML=`<form method="dialog"><h1>${title}<span class="grow"></span>${b('cancel','X','閉じる','mini')}</h1>${content}
    <div class="end"><button class="primary" value="ok">${submit}</button></div></form>`;
  el.returnValue='';el.showModal();
  return new Promise(done=>el.onclose=()=>done(el.returnValue==='ok'));
}
export const help=`<div class="help">
<h3>素体・衣装・背景</h3><p>右の「体型」で素体の種類を選び、「衣装」で着せ替えます。左の「部屋」「教室」は背景を切り替えます。シーンで背景を選ぶと移動・削除できます。</p>
<h3>アニメ・漫画と手指</h3><p>「アニメ＋」で全身、「詳細手＋」で手だけを追加できます。既存の素体は「体型」の描画スタイルで切り替えます。</p>
<p>「手指」で左右を選び、甲・手のひら・斜めから拡大します。横の矢印で元の構図に戻ります。「この手だけを表示」中は、画像と関節座標にも選択中の手だけが入ります。指を選ぶと、関節ごとの曲げ、開き、ひねりが調整できます。単体の手の左右を切り替えると、登録済みのキーの指と手首も反転します。</p>
<h3>顔立ちと横顔</h3><p>アニメ・漫画・デフォルメは「表情」→「顔立ち」で顎・頬・耳・目・眉・鼻・口を選び、形を調整できます。右端のリセットは選択した部位だけに効きます。標準・丸顔・面長・角顔は顔全体を切り替えます。表情やキーフレームを変えても顔立ちは維持されます。</p>
<p>正面や左右の斜め・横のボタンで顔を拡大します。「元の構図に戻す」でカメラだけ戻せます。耳や眉を確認するときは「髪を隠す」を使えます。髪を隠したまま書き出すと、その状態が画像や動画にも反映されます。</p>
<h3>スタジオ</h3><p>顔の向きと視線は「表情」の枠内でドラッグします。0秒で「キー追加」、再生位置を移動してポーズや表情、カメラを変更し、もう一度「キー追加」を押します。記録済みの時刻では「キー更新」を使います。</p>
<p>再生ボタンまたはスペースでプレビューします。まばたき、呼吸、口パクは表情パネルの下部で切り替えられます。「録画」は先頭から指定秒数を無音の WebM にします。</p>
<h3>素体を動かす</h3>
<p>部位をクリックし、右のスライダーまたは数値で角度を調整します。選択ツールで手首・手のひら・足首をドラッグすると、ひじ・ひざも連動します。ほかの部位はドラッグで回転します。Shift を押しながら左右に動かすとひねれます。</p>
<p>回転ツールでは手首や足首も単独で回転します。指は拡大してクリックするか、関節名の一覧から各節を選べます。関節をダブルクリックすると、その部分に寄ります。</p>
<h3>背景と構図</h3><p>背景は GLB、glTF、OBJ を読み込めます。外部の画像や BIN、MTL がある場合は一緒に選択してください。</p>
<p>空白をドラッグして周回、右ドラッグで平行移動、ホイールで拡大縮小します。指2本で移動とズームもできます。背景はシーンから選び、移動ツールか配置パネルで調整します。</p>
<p>「カメラ」で画角、傾き、コマの比率を設定できます。「保存」は背景を含む編集用JSON、「書き出し」はコマ内のPNGまたは関節座標です。</p>
<h3>キーボード</h3>
<p>V 選択　G 移動　R 回転　H 平行移動　J 関節表示　F 全体を収める　Tab パネル切替　Ctrl+Z 元に戻す　Ctrl+Y やり直す</p>
</div>`;
export const exportOptions=`<label class="field">出力形式${select('format',opt([['scene','PNG　素体と背景'],['transparent','透過 PNG　素体のみ'],['ink','透過 PNG　素体と背景の輪郭線'],['skeleton','PNG　ポーズ骨格（黒背景）'],['json','JSON　2D・3D 関節座標']],'scene'),'出力形式')}</label>
<label class="field">長辺のサイズ${select('resolution',opt([1024,1536,2048,3072,4096].map(n=>[n,n+' px']),2048),'長辺のピクセル数')}</label>
<p>カメラのコマ枠に合わせます。操作用の印や床グリッドは入りません。骨格画像・座標には画面に表示中の素体が入ります。</p>`;
