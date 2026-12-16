"""Local visual checks for the original presenter body; not publishing."""
from pathlib import Path
import sys,argparse,math
import bpy
from mathutils import Vector
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
from body import build_presenter_body
from face import build_face
from hair import build_bob
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
p=argparse.ArgumentParser();p.add_argument('--views',nargs='*',default=['front','oblique','hand']);p.add_argument('--output',default='body-review-01');p.add_argument('--size',type=int,default=900);p.add_argument('--samples',type=int,default=24);p.add_argument('--pose',action='store_true');p.add_argument('--export',action='store_true');opt=p.parse_args(args)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=opt.samples;scene.cycles.use_denoising=False;scene.cycles.max_bounces=4
scene.render.threads_mode='FIXED';scene.render.threads=6
scene.render.resolution_x=scene.render.resolution_y=opt.size;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='Standard';scene.view_settings.look='None'
world=bpy.data.worlds.new('Body review environment');world.use_nodes=True;scene.world=world
world.node_tree.nodes['Background'].inputs[0].default_value=(.78,.81,.86,1);world.node_tree.nodes['Background'].inputs[1].default_value=.7
collection=bpy.data.collections.new('Original Alchan presenter');scene.collection.children.link(collection)
face=build_face(collection)
for obj in list(collection.objects):
    if obj.name in ('Neck','Neutral high neck'):bpy.data.objects.remove(obj,do_unlink=True)
build_bob(collection,face['head_mesh'],face['anchors'])
from materials import apply_skin_tone,apply_hair_atlas
apply_skin_tone(face['head_mesh']);apply_hair_atlas(collection)
body=build_presenter_body(collection)
if opt.pose:
    rig=body['rig'];rig.pose.bones['forearm_L'].rotation_euler.x=1.15
    rig.pose.bones['upper_arm_L'].rotation_euler.z=.32
    for stem in ('middle','ring','little'):
        for i in (1,2,3):rig.pose.bones[f'{stem}_{i:02d}_L'].rotation_euler.x=.72 if i==1 else .95
    rig.pose.bones['thumb_02_L'].rotation_euler.x=.45
for name,pos,energy,size in [('Front',(-4,-7,7),550,7),('Fill',(5,-4,1),300,6),('Rim',(3,4,5),420,5)]:
    d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.size=size;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=pos;o.rotation_euler=(Vector((0,0,-.8))-o.location).to_track_quat('-Z','Y').to_euler()
camd=bpy.data.cameras.new('Body review camera');camd.type='ORTHO';cam=bpy.data.objects.new('Body review camera',camd);scene.collection.objects.link(cam);scene.camera=cam
views={
'front':((0,-13,-.90),(0,0,-.90),8.0),
'oblique':((7,-11,-.10),(0,0,-.90),8.0),
'profile':((13,0,-.90),(0,0,-.90),8.0),
'back':((0,13,-.90),(0,0,-.90),8.0),
'hand':((2.05,-7,-3.83),(2.05,0,-3.83),1.40),
'handback':((2.05,7,-3.83),(2.05,0,-3.83),1.40),
'handoblique':((5,-5,-2.9),(2.05,0,-3.83),1.45),
'shoulder':((4,-7,-.45),(.8,0,-1.10),3.0),
}
if opt.pose:
    bpy.context.view_layer.update()
    target=body['rig'].matrix_world @ body['rig'].pose.bones['hand_L'].matrix @ Vector((0,.32,0))
    views['posed_hand']=(target+Vector((.45,-5,.6)),target,1.45)
out=ROOT/opt.output;out.mkdir(parents=True,exist_ok=True)
for name in opt.views:
    pos,target,scale=views[name];cam.location=pos;camd.ortho_scale=scale;cam.rotation_euler=(Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler();scene.render.filepath=str(out/(name+'.png'));bpy.ops.render.render(write_still=True)
if opt.export:
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'body-review.blend'))
    bpy.ops.export_scene.gltf(filepath=str(ROOT/'body-review.glb'),export_format='GLB',export_yup=True,export_apply=True,export_extras=True,export_cameras=False,export_lights=False)
print('BODY_REVIEW',out,'BONES',len(body['bones']))
