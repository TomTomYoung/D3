import {FolderOpen,Save,Undo2,Redo2,Download,ChevronDown,Plus,Eye,EyeOff,Trash2,Copy,PersonStanding,Box,FileBox,Pencil,MousePointer2,Move,Rotate3d,Hand,Grid3x3,Bone,Maximize,Minimize,Focus,Minus,RotateCcw,FlipHorizontal2,Camera,Settings2,Scan,SlidersHorizontal,Move3d,Layers,Mouse,MousePointerClick,FileJson,Image,Check,PanelLeft,PanelRight,X,CircleHelp,Sun,ZoomIn,Axis3d,ArrowUpFromLine,BringToFront,ChevronsUpDown,View,Expand,Link2,Lock,Unlock,ScanLine,House,School,Shirt,Smile,Clapperboard,Play,Pause,SkipBack,Repeat2,Diamond,Video,ScanFace,SkipForward,DiamondPlus,DiamondMinus,StepBack,StepForward,AudioLines,UserRound,BetweenHorizontalStart,Sparkles} from 'lucide';
const icons={FolderOpen,Save,Undo2,Redo2,Download,ChevronDown,Plus,Eye,EyeOff,Trash2,Copy,PersonStanding,Box,FileBox,Pencil,MousePointer2,Move,Rotate3d,Hand,Grid3x3,Bone,Maximize,Minimize,Focus,Minus,RotateCcw,FlipHorizontal2,Camera,Settings2,Scan,SlidersHorizontal,Move3d,Layers,Mouse,MousePointerClick,FileJson,Image,Check,PanelLeft,PanelRight,X,CircleHelp,Sun,ZoomIn,Axis3d,ArrowUpFromLine,BringToFront,ChevronsUpDown,View,Expand,Link2,Lock,Unlock,ScanLine,House,School,Shirt,Smile,Clapperboard,Play,Pause,SkipBack,Repeat2,Diamond,Video,ScanFace,SkipForward,DiamondPlus,DiamondMinus,StepBack,StepForward,AudioLines,UserRound,BetweenHorizontalStart,Sparkles};
export function icon(id,size=17){
  const content=icons[id].map(([tag,attr])=>`<${tag} ${Object.entries(attr).map(([k,v])=>k+'="'+v+'"').join(' ')}/>`).join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${content}</svg>`;
}
export function button(action,svg,title,cls='',label=''){
  return `<button class="${cls}" data-do="${action}" title="${title}" aria-label="${title}">${svg?icon(svg):''}${label}</button>`;
}
export function escapeText(value){
  return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
