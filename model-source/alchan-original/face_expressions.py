"""Authored lid and lip deformations for the new Alchan head.

The skin around each real opening deforms continuously. Eyes stay in place
behind the closing skin, and the mouth reveals an actual recessed oral bowl.
No source model, existing morph target, or generated video is an input.
"""
import math


def interpolate(points, x):
    if x <= points[0][0]:
        return points[0][1:]
    if x >= points[-1][0]:
        return points[-1][1:]
    for a, b in zip(points, points[1:]):
        if a[0] <= x <= b[0]:
            t = (x-a[0]) / max(1e-9, b[0]-a[0])
            return tuple(a[k]*(1-t)+b[k]*t for k in range(1,len(a)))
    raise ValueError('Contour interpolation fell outside its domain')


def add_key(obj, name, coordinates):
    if obj.data.shape_keys is None:
        obj.shape_key_add(name='Basis', from_mix=False)
    key = obj.shape_key_add(name=name, from_mix=False)
    for vertex, co in zip(key.data, coordinates):
        vertex.co = co
    key.slider_min = 0.0
    key.slider_max = 1.0
    key.value = 0.0
    return key


class ExpressionField:
    def __init__(self, data, surface):
        self.surface = surface
        contour = data['right_eye_loop']
        count = data['eye_upper_count']
        top = contour[:count]
        bottom = [contour[0]] + list(reversed(contour[count:])) + [contour[count-1]]
        if len(top) != len(bottom):
            raise ValueError('Lid contours must have corresponding endpoints')
        self.top = []
        self.bottom = []
        for i,(a,b) in enumerate(zip(top,bottom)):
            t = i/(len(top)-1)
            x = (a[0]+b[0])/2
            # Ends stay at the tear duct and outer corner. The closed curve
            # is slightly lower than the aperture centre, as the upper lid
            # performs most of the closure.
            z = top[0][1]*(1-t)+top[-1][1]*t - .088*math.sin(math.pi*t)
            self.top.append((a[0],a[1],x,z))
            self.bottom.append((b[0],b[1],x,z))

    def blink(self, co, side):
        x,y,z = co
        if x*side <= 0:
            return (x,y,z)
        ax = abs(x)
        if ax < .06 or ax > .85 or z < .55 or z > 1.23:
            return (x,y,z)
        base = self.surface.front(ax,z)
        offset = y-base
        if offset > .040:
            return (x,y,z)
        upper = interpolate(self.top,ax)
        lower = interpolate(self.bottom,ax)
        branch = upper if z >= (upper[0]+lower[0])/2 else lower
        boundary,closed_x,closed_z = branch
        distance = abs(z-boundary)
        reach = .100 if branch is upper else .090
        weight = math.exp(-(distance/reach)**2)
        # Each boundary vertex lands on a paired point of the same closed
        # polyline. This prevents a thin residual slit between the lids.
        boundary_x = max(self.top[0][0],min(self.top[-1][0],ax))
        nx = ax+(closed_x-boundary_x)*weight
        nz = z+(closed_z-boundary)*weight
        ny = self.surface.front(nx,nz)+offset
        return (side*nx,ny,nz)

    def mouth(self, co):
        x,y,z = co
        ax = abs(x)
        if ax > .48 or z < -.08 or z > .66:
            return (x,y,z)
        base = self.surface.front(ax,z)
        offset = y-base
        if offset > .040:
            return (x,y,z)
        width = .207
        t = min(1.,ax/width)
        upper = .313+.016*t*t
        lower = .304+.025*t*t
        above = z >= (upper+lower)/2
        edge = upper if above else lower
        roundness = max(0.,1-t*t)**.62
        opened = .322 + (.038 if above else -.121)*roundness
        vertical = math.exp(-(abs(z-edge)/(.115 if above else .165))**2)
        lateral = math.exp(-(max(0.,ax-width)/.100)**2)
        weight = vertical*lateral
        nx = ax-.022*t*weight
        nz = z+(opened-edge)*weight
        ny = self.surface.front(nx,nz)+offset
        return (-nx if x<0 else nx,ny,nz)


def install_expressions(head, eyes, details, data, surface):
    field = ExpressionField(data,surface)
    original = [tuple(v.co) for v in head.data.vertices]
    # Anatomical left is +X when the character faces -Y, with +Z up.
    for name,side in [('blink_L',1),('blink_R',-1)]:
        add_key(head,name,[field.blink(co,side) for co in original])
    add_key(head,'mouth_A',[field.mouth(co) for co in original])
    for obj in eyes:
        if obj.name.startswith(('Upper lid line ','Lower outer lid ')):
            side = 1 if obj.name.endswith('L') else -1
            name = 'blink_L' if side>0 else 'blink_R'
            coordinates = [field.blink(tuple(v.co),side) for v in obj.data.vertices]
            add_key(obj,name,coordinates)
    head['expression_names'] = ['blink_L','blink_R','mouth_A']
    head['anatomical_left_axis'] = '+X (character faces -Y, +Z up)'
    head['expression_design'] = 'Continuous skin lids close over fixed recessed eyes; lip aperture opens over an oral bowl. All weights range from 0 to 1.'
    return field
