"""Render the actual new facial morphs at neutral, half and full weights."""
from pathlib import Path
import argparse,runpy,sys
import bpy
from mathutils import Vector

ROOT=Path(__file__).resolve().parent
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
p=argparse.ArgumentParser()
p.add_argument('--cases',nargs='*',default=['neutral','blink_half','blink_full','mouth_half','mouth_full','left_wink'])
p.add_argument('--size',type=int,default=640)
p.add_argument('--samples',type=int,default=28)
p.add_argument('--output',default='face_expression_review')
p.add_argument('--view',choices=['front','oblique','profile'],default='front')
p.add_argument('--physical',action='store_true')
opt=p.parse_args(args)
sys.argv=['assemble.py','--','--face-only','--views','--size',str(opt.size),'--samples',str(opt.samples),'--output',opt.output]
if opt.physical:sys.argv.append('--physical')
state=runpy.run_path(str(ROOT/'assemble.py'))
scene=state['scene'];collection=state['collection'];camera=state['camera']
camera.data.ortho_scale=2.05
camera.location={'front':(0,-9,.64),'oblique':(5,-8,.74),'profile':(9,0,.64)}[opt.view]
camera.rotation_euler=(Vector((0,0,.64))-camera.location).to_track_quat('-Z','Y').to_euler()
cases={
 'neutral':{},
 'blink_half':{'blink_L':.5,'blink_R':.5},
 'blink_full':{'blink_L':1.,'blink_R':1.},
 'mouth_half':{'mouth_A':.5},
 'mouth_full':{'mouth_A':1.},
 'left_wink':{'blink_L':1.},
 'right_wink':{'blink_R':1.},
 'talk_blink':{'blink_L':.5,'blink_R':.5,'mouth_A':.6},
}
restore=lambda:None
if not opt.physical:
    from lookdev import apply_render_style
    restore=apply_render_style(collection)
try:
    for case in opt.cases:
        for obj in collection.all_objects:
            if obj.type=='MESH' and obj.data.shape_keys:
                for key in obj.data.shape_keys.key_blocks:
                    if key.name!='Basis':key.value=cases[case].get(key.name,0.)
        scene.render.filepath=str(ROOT/opt.output/(case+'.png'))
        bpy.ops.render.render(write_still=True)
finally:
    restore()
print('ALCHAN_EXPRESSION_REVIEW',ROOT/opt.output)
