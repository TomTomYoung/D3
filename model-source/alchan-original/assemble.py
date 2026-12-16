"""Build the new, separately authored Alchan shape study.

This script reads only face.py and hair.py in this production directory.
The preserved ponkotsu models and user-supplied VRM/VROID are not build inputs.
"""
from pathlib import Path
import argparse, json, math, sys
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from face import build_face

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
p = argparse.ArgumentParser()
p.add_argument('--views', nargs='*', default=['front', 'oblique', 'profile', 'reference'])
p.add_argument('--size', type=int, default=800)
p.add_argument('--samples', type=int, default=32)
p.add_argument('--output', default='render')
p.add_argument('--face-only', action='store_true')
p.add_argument('--clay', action='store_true')
p.add_argument('--unpainted', action='store_true')
p.add_argument('--physical', action='store_true', help='Render the original PBR materials for surface inspection')
p.add_argument('--export', action='store_true')
p.add_argument('--presenter', action='store_true', help='Include the original rigged presenter torso and hands')
opt = p.parse_args(args)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = opt.samples
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 5
scene.render.threads_mode = 'FIXED'
scene.render.threads = 6
scene.render.resolution_x = opt.size
scene.render.resolution_y = opt.size
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'

world = bpy.data.worlds.new('Soft shape-review environment')
world.use_nodes = True
scene.world = world
nodes, links = world.node_tree.nodes, world.node_tree.links
env = nodes.get('Background')
env.inputs[0].default_value = (0.60, 0.65, 0.73, 1)
env.inputs[1].default_value = 0.65
background = nodes.new('ShaderNodeBackground')
background.inputs[0].default_value = (0.88, 0.88, 0.86, 1)
background.inputs[1].default_value = 1.0
ray = nodes.new('ShaderNodeLightPath')
mix = nodes.new('ShaderNodeMixShader')
links.new(ray.outputs['Is Camera Ray'], mix.inputs[0])
links.new(env.outputs[0], mix.inputs[1])
links.new(background.outputs[0], mix.inputs[2])
links.new(mix.outputs[0], nodes.get('World Output').inputs['Surface'])

collection = bpy.data.collections.new('Alchan new shape study')
scene.collection.children.link(collection)
result = build_face(collection)
head, anchors = result['head_mesh'], result['anchors']
if not opt.unpainted:
    from materials import apply_skin_tone
    apply_skin_tone(head)
if not opt.face_only:
    from hair import build_bob
    build_bob(collection, head, anchors)
    if not opt.unpainted:
        from materials import apply_hair_atlas
        apply_hair_atlas(collection)

if opt.presenter:
    if opt.face_only:
        raise ValueError('--presenter and --face-only cannot be combined')
    for obj in list(collection.all_objects):
        if obj.name in ('Neck', 'Neutral high neck'):
            bpy.data.objects.remove(obj, do_unlink=True)
    head_objects = [o for o in collection.all_objects if o.type == 'MESH']
    from body import build_presenter_body
    body = build_presenter_body(collection)
    for obj in head_objects:
        group = obj.vertex_groups.new(name='head')
        group.add(list(range(len(obj.data.vertices))), 1.0, 'REPLACE')
        modifier = obj.modifiers.new('Original head attachment', 'ARMATURE')
        modifier.object = body['rig']
        obj.parent = body['rig']

if opt.clay:
    clay = bpy.data.materials.new('Neutral clay inspection')
    clay.diffuse_color = (0.50, 0.52, 0.55, 1)
    clay.use_nodes = True
    bsdf = clay.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = clay.diffuse_color
    bsdf.inputs['Roughness'].default_value = 0.85
    for obj in collection.all_objects:
        if obj.type == 'MESH':
            obj.data.materials.clear()
            obj.data.materials.append(clay)

def area(name, position, energy, size, color):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.size, data.color = energy, size, color
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = position
    obj.rotation_euler = (Vector((0, 0, 1.0)) - obj.location).to_track_quat('-Z', 'Y').to_euler()

area('Broad warm front light', (-4.5, -6.0, 6.5), 420, 6.0, (1.0, 0.94, 0.88))
area('Soft front fill', (4.5, -4.5, 2.2), 220, 5.0, (0.89, 0.95, 1.0))
area('Broad top rim', (2.5, 3.5, 5.0), 330, 4.0, (0.84, 0.92, 1.0))

camera_data = bpy.data.cameras.new('Common shape-review camera')
camera_data.type = 'ORTHO'
bpy.context.view_layer.update()
corners=[obj.matrix_world@Vector(corner) for obj in collection.all_objects if obj.type=='MESH' for corner in obj.bound_box]
min_z=min(v.z for v in corners);max_z=max(v.z for v in corners)
target_z=(min_z+max_z)/2
camera_data.ortho_scale = 1.12*max(max_z-min_z,max(v.x for v in corners)-min(v.x for v in corners))
camera = bpy.data.objects.new('Common shape-review camera', camera_data)
scene.collection.objects.link(camera)
scene.camera = camera

views = {
    'front': ((0, -9, target_z), (0, 0, target_z), 0),
    'oblique': ((5.0, -8.0, target_z+.20), (0, 0, target_z), 0),
    'profile': ((9, 0, target_z), (0, 0, target_z), 0),
    'back': ((0, 9, target_z), (0, 0, target_z), 0),
    'reference': ((2.0, -9.0, target_z+.55), (0, 0, target_z), math.radians(-9)),
}
out = ROOT / opt.output
out.mkdir(parents=True, exist_ok=True)
restore_materials = lambda: None
if not opt.clay and not opt.physical:
    from lookdev import apply_render_style
    restore_materials = apply_render_style(collection)
try:
    for name in opt.views:
        position, target, roll = views[name]
        camera.location = position
        camera.rotation_euler = (Vector(target) - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera.rotation_euler.rotate_axis('Z', roll)
        scene.render.filepath = str(out / (name + '.png'))
        bpy.ops.render.render(write_still=True)
finally:
    restore_materials()

stem = 'alchan-original-presenter' if opt.presenter else 'alchan-new-shape-study'
scene['asset_title'] = 'アルちゃん 新作の上半身モデル' if opt.presenter else 'アルちゃん 新作の形状検討'
scene['stage'] = 'Original detailed face and layered bob with authored color materials; facial animation and body are still in production.'
scene['authorship'] = 'Newly authored analytic face, layered bob panels, skin vertex colors and generated original hair atlas. Supplied VRM/VROID and preserved ponkotsu assets are not used as geometry or texture inputs.'
if opt.export:
    bpy.ops.object.select_all(action='DESELECT')
    for obj in collection.all_objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = head
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / (stem + '.blend')))
    bpy.ops.export_scene.gltf(
        filepath=str(ROOT / (stem + '.glb')),
        export_format='GLB', use_selection=True, export_yup=True,
        export_apply=True, export_extras=True,
        export_cameras=False, export_lights=False,
    )
    manifest = {
        'title': scene['asset_title'], 'stage': scene['stage'],
        'authorship': scene['authorship'],
        'anchors': {k: list(v) for k, v in anchors.items()},
        'objects': [
            {'name': o.name, 'vertices': len(o.data.vertices), 'faces': len(o.data.polygons)}
            for o in collection.all_objects if o.type == 'MESH'
        ],
        'views': opt.views,
    }
    (ROOT / (stem + '.json')).write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
print('ALCHAN_NEW_SHAPE_STUDY', out)
