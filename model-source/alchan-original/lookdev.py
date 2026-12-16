"""Temporary illustrated render materials for the independently authored model.

The same normal-based response is used by viewer/app.js. Base-color image and
vertex-color links are reused without editing any source material, geometry or
image. Apply only while rendering; restore before saving/exporting the model::

    restore = apply_render_style(collection)
    try:
        bpy.ops.render.render(write_still=True)
    finally:
        restore()

Coordinates here are Blender Z-up, facing -Y; the viewer uses glTF Y-up, +Z.
"""
import re
import bpy
from mathutils import Vector


LIGHT_DIRECTION = Vector((0.45, -0.60, 0.66)).normalized()
SHADOW = {
    'skin': (0.87, 0.74, 0.70),
    'hair': (0.52, 0.60, 0.76),
    'cloth': (0.68, 0.72, 0.82),
}
LIT = {
    'skin': (1.03, 1.01, 1.00),
    'hair': (1.02, 1.04, 1.07),
    'cloth': (1.02, 1.02, 1.03),
}


def _kind(obj, material):
    name = (material.name + ' ' + obj.name).lower()
    if re.search(r'hair|bob', name) or obj.get('part') == 'hair':
        return 'hair'
    if re.search(r'skin|ear|neck$', name) and not re.search(r'cloth|high.neck', name):
        return 'skin'
    if re.search(r'iris|sclera|glint|highlight|pupil|eyelash|brow|closed.mouth|lip.slit|oral|tongue|teeth', name):
        return 'eye'
    return 'cloth'


class _Graph:
    def __init__(self, material):
        self.nodes = material.node_tree.nodes
        self.links = material.node_tree.links

    def node(self, node_type, label):
        node = self.nodes.new(node_type)
        node.label = label
        node.name = 'Alchan illustration · ' + label
        return node

    def connect(self, value, socket):
        if isinstance(value, bpy.types.NodeSocket):
            self.links.new(value, socket)
        else:
            socket.default_value = value

    def vector(self, operation, a, b=None, label=None):
        node = self.node('ShaderNodeVectorMath', label or operation)
        node.operation = operation
        self.connect(a, node.inputs[0])
        if b is not None:
            self.connect(b, node.inputs[1])
        return node.outputs['Value' if operation in ('DOT_PRODUCT', 'DISTANCE', 'LENGTH') else 'Vector']

    def math(self, operation, a, b=None, label=None):
        node = self.node('ShaderNodeMath', label or operation)
        node.operation = operation
        self.connect(a, node.inputs[0])
        if b is not None:
            self.connect(b, node.inputs[1])
        return node.outputs[0]

    def smoothstep(self, value, lo, hi, label):
        node = self.node('ShaderNodeMapRange', label)
        node.interpolation_type = 'SMOOTHSTEP'
        node.clamp = True
        self.connect(value, node.inputs['Value'])
        node.inputs['From Min'].default_value = lo
        node.inputs['From Max'].default_value = hi
        node.inputs['To Min'].default_value = 0.0
        node.inputs['To Max'].default_value = 1.0
        return node.outputs['Result']

    def scale(self, vector, factor, label):
        node = self.node('ShaderNodeVectorMath', label)
        node.operation = 'SCALE'
        self.connect(vector, node.inputs[0])
        self.connect(factor, node.inputs['Scale'])
        return node.outputs['Vector']

    def palette(self, shadow, lit, factor):
        # Vector math keeps the >1 highlights in linear color without clamping.
        difference = tuple(b - a for a, b in zip(shadow, lit))
        return self.vector('ADD', shadow, self.scale(difference, factor, 'soft light transition'))


def _input_source(graph, socket, label):
    if socket.is_linked:
        return socket.links[0].from_socket
    if socket.type == 'RGBA':
        node = graph.node('ShaderNodeRGB', label)
        node.outputs[0].default_value = socket.default_value
        return node.outputs[0]
    return socket.default_value


def _illustrated_copy(original, kind):
    material = original.copy()
    material.name = original.name + ' · temporary illustration'
    material.use_nodes = True
    graph = _Graph(material)
    bsdf = next((n for n in graph.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        bpy.data.materials.remove(material)
        raise ValueError('Expected a Principled base color for ' + original.name)

    base = _input_source(graph, bsdf.inputs['Base Color'], 'source base color')
    alpha = _input_source(graph, bsdf.inputs['Alpha'], 'source alpha')
    geometry = graph.node('ShaderNodeNewGeometry', 'world-space surface')
    normal_socket = bsdf.inputs['Normal']
    normal = normal_socket.links[0].from_socket if normal_socket.is_linked else geometry.outputs['Normal']
    normal = graph.vector('NORMALIZE', normal, label='unit world normal')
    view = graph.vector('NORMALIZE', geometry.outputs['Incoming'], label='unit view direction')
    nl = graph.vector('DOT_PRODUCT', normal, LIGHT_DIRECTION, 'common key light')

    if kind == 'eye':
        color = base
    else:
        band = graph.smoothstep(nl, -0.25, 0.75, 'broad shade transition')
        shade = graph.palette(SHADOW[kind], LIT[kind], band)
        color = graph.vector('MULTIPLY', base, shade, 'base color with soft shading')

    if kind == 'hair':
        half = graph.vector('NORMALIZE', graph.vector('ADD', LIGHT_DIRECTION, view), label='halfway direction')
        nh = graph.math('MAXIMUM', graph.vector('DOT_PRODUCT', normal, half), 0.0)
        gloss = graph.math('POWER', nh, 24.0, 'broad hair gloss')
        color = graph.vector('ADD', color, graph.scale((0.18, 0.24, 0.32), gloss, 'pale blue gloss'))
        nv = graph.math('MINIMUM', graph.math('MAXIMUM', graph.vector('DOT_PRODUCT', normal, view), 0.0), 1.0)
        rim = graph.math('POWER', graph.math('SUBTRACT', 1.0, nv), 3.0)
        rim = graph.math('MULTIPLY', rim, graph.smoothstep(nl, -0.3, 0.8, 'light-facing rim'))
        color = graph.vector('ADD', color, graph.scale((0.035, 0.055, 0.080), rim, 'soft blue rim'))

    surface = graph.node('ShaderNodeEmission', 'illustrated surface')
    graph.connect(color, surface.inputs['Color'])
    surface.inputs['Strength'].default_value = 1.0
    shader = surface.outputs[0]
    if isinstance(alpha, bpy.types.NodeSocket) or alpha < 1.0:
        transparent = graph.node('ShaderNodeBsdfTransparent', 'original transparency')
        mix = graph.node('ShaderNodeMixShader', 'preserve alpha')
        graph.connect(alpha, mix.inputs[0])
        graph.connect(transparent.outputs[0], mix.inputs[1])
        graph.connect(shader, mix.inputs[2])
        shader = mix.outputs[0]
    output = next((n for n in graph.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output), None)
    if output is None:
        output = graph.node('ShaderNodeOutputMaterial', 'material output')
    graph.connect(shader, output.inputs['Surface'])
    material['alchan_render_style'] = kind
    return material


def apply_render_style(collection):
    """Install temporary lookdev materials and return an idempotent restore().

    Material slots are restored exactly. The original node trees remain intact.
    Only the supplied collection's meshes are affected.
    """
    states, cache, seen_data = [], {}, set()
    restored = False

    def restore():
        nonlocal restored
        if restored:
            return
        for data, slots in states:
            for index, original in enumerate(slots):
                data.materials[index] = original
        for material in cache.values():
            if material.users == 0:
                bpy.data.materials.remove(material)
        restored = True

    try:
        for obj in collection.all_objects:
            if obj.type != 'MESH' or obj.data.as_pointer() in seen_data:
                continue
            seen_data.add(obj.data.as_pointer())
            slots = tuple(obj.data.materials)
            states.append((obj.data, slots))
            for index, original in enumerate(slots):
                if original is None:
                    continue
                kind = _kind(obj, original)
                key = (original.as_pointer(), kind)
                if key not in cache:
                    cache[key] = _illustrated_copy(original, kind)
                obj.data.materials[index] = cache[key]
    except Exception:
        restore()
        raise
    return restore
