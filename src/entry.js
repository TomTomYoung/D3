import {preview} from './cameraStudy.js';
const params=new URLSearchParams(location.search);
if(window.parent!==window && location.protocol!=='file:' &&
   params.get('example')==='reach' && params.get('preview')==='1'){
  preview(window.parent);
}else{
  import('./main.js');
}
