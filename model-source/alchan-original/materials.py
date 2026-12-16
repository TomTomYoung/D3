"""Original generated hair atlas, mapped to newly authored thin hair surfaces."""
from pathlib import Path
import math
import bpy

ROOT=Path(__file__).resolve().parent

def apply_skin_tone(head):
    """Paint restrained warm color directly on the new facial surface."""
    original=head.data.materials[0]
    mat=original.copy();mat.name='Alchan new skin painted'
    head.data.materials[0]=mat
    shader=mat.node_tree.nodes.get('Principled BSDF')
    base=tuple(shader.inputs['Base Color'].default_value[:3])
    colors=head.data.color_attributes.get('AlchanSkinTone')
    if not colors:colors=head.data.color_attributes.new(name='AlchanSkinTone',type='FLOAT_COLOR',domain='POINT')
    for vertex,value in zip(head.data.vertices,colors.data):
        x,y,z=vertex.co
        front=max(0.,min(1.,(-y+.02)/.28))
        cheek=.22*math.exp(-((abs(x)-.60)/.19)**2-((z-.60)/.13)**2)
        nose=.07*math.exp(-(x/.075)**2-((z-.57)/.055)**2)
        lips=.055*math.exp(-(x/.24)**4-((z-.305)/.033)**2)
        warm=min(.28,(cheek+nose+lips)*front)
        blush=(.88,.30,.29)
        value.color=(*[base[i]*(1-warm)+blush[i]*warm for i in range(3)],1)
    attribute=mat.node_tree.nodes.new('ShaderNodeVertexColor')
    attribute.layer_name=colors.name
    mat.node_tree.links.new(attribute.outputs['Color'],shader.inputs['Base Color'])
    shader.inputs['Emission Strength'].default_value=0
    head['skin_color_authorship']='Original restrained cheek and lip vertex colors on newly authored surface.'

def apply_hair_atlas(collection):
    path=ROOT/'textures/hair-atlas-blue-v3.png'
    image=bpy.data.images.load(str(path),check_existing=True)
    image.colorspace_settings.name='sRGB'
    image.pack()
    materials={}
    count=0
    for obj in collection.all_objects:
        if obj.type!='MESH' or obj.get('part')!='hair':continue
        index=max(0,min(3,int(obj.get('atlas_strip_index',1))))
        local=obj.data.uv_layers.active
        if not local:continue
        mapped=obj.data.uv_layers.get('AlchanHairAtlas')
        if not mapped:
            mapped=obj.data.uv_layers.new(name='AlchanHairAtlas')
            for src,dst in zip(local.data,mapped.data):
                u,v=src.uv
                dst.uv=((index+.008+.984*u)/4,v)
        obj.data.uv_layers.active=mapped
        mapped.active_render=True
        if index not in materials:
            mat=bpy.data.materials.new('Alchan painted blue hair '+str(index))
            mat.use_nodes=True
            shader=mat.node_tree.nodes.get('Principled BSDF')
            shader.inputs['Roughness'].default_value=.63
            shader.inputs['Specular IOR Level'].default_value=.22
            shader.inputs['Emission Strength'].default_value=.08
            tex=mat.node_tree.nodes.new('ShaderNodeTexImage');tex.image=image
            tex.extension='EXTEND';tex.interpolation='Linear'
            uv=mat.node_tree.nodes.new('ShaderNodeUVMap');uv.uv_map=mapped.name
            mat.node_tree.links.new(uv.outputs['UV'],tex.inputs['Vector'])
            mat.node_tree.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
            mat.node_tree.links.new(tex.outputs['Color'],shader.inputs['Emission Color'])
            mat.use_backface_culling=False
            materials[index]=mat
        obj.data.materials.clear();obj.data.materials.append(materials[index])
        obj['texture_authorship']='Original blue atlas generated for this newly authored hair.'
        count+=1
    return count
