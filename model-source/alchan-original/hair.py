"""Original Alchan hair, fitted to the actual evaluated face and skull.

This module supplies the shared scalp queries. hair_panels.py constructs
one supporting rounded bob and thin authored overlapping surfaces. All
coordinates and anchors are world-space. No supplied or archived model
geometry, textures, or settings are read.
"""
from __future__ import annotations

import math
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def _lerp(a, b, t):
    return a*(1-t)+b*t


class _Scalp:
    """World-space queries against the evaluated, real head mesh."""
    def __init__(self, obj, anchors):
        depsgraph=bpy.context.evaluated_depsgraph_get()
        evaluated=obj.evaluated_get(depsgraph)
        mesh=evaluated.to_mesh()
        matrix=evaluated.matrix_world
        self.vertices=[matrix@v.co for v in mesh.vertices]
        faces=[tuple(p.vertices) for p in mesh.polygons]
        self.bvh=BVHTree.FromPolygons(self.vertices,faces,all_triangles=False)
        evaluated.to_mesh_clear()
        self.crown=Vector(anchors['crown'])
        self.eye_z=.5*(Vector(anchors['eye_outer_L']).z+Vector(anchors['eye_outer_R']).z)
        self.jaw_z=min(v.z for v in self.vertices)
        self.height=self.crown.z-self.jaw_z
        self.half_width=.5*(max(v.x for v in self.vertices)-min(v.x for v in self.vertices))
        self.center_x=.5*(Vector(anchors['temple_L']).x+Vector(anchors['temple_R']).x)
        self.center_y=self.crown.y
        self.nape=Vector(anchors['nape'])
        # A top-down query also verifies the normal convention of the head.
        start=self.crown+Vector((0,0,2*self.height))
        hit,normal,_,_=self.bvh.ray_cast(start,Vector((0,0,-1)),4*self.height)
        self.normal_sign=-1 if normal is not None and normal.z<0 else 1
        self._radius_cache={}

    def radius(self,z,phi):
        key=(round(z,5),round(phi,5))
        if key in self._radius_cache:return self._radius_cache[key]
        direction=Vector((math.sin(phi),-math.cos(phi),0))
        origin=Vector((self.center_x,self.center_y,z))
        candidates=[]
        # Small neighbouring slices protect against an eye aperture or another
        # deliberate opening being mistaken for the opposite side of the head.
        for dz in (0,.025*self.height,-.025*self.height):
            center=origin+Vector((0,0,dz))
            start=center+direction*3*self.height
            point,normal,_,_=self.bvh.ray_cast(start,-direction,6*self.height)
            if point is None:continue
            distance=(point-center).dot(direction)
            if distance>.035*self.height and normal.dot(direction)*self.normal_sign>.02:
                candidates.append(distance)
        if candidates:
            value=max(candidates)
        else:
            # Only a missing top slice uses this conservative local fallback.
            value=.15*self.height
        self._radius_cache[key]=value
        return value

    def primary_radius(self,phi):
        low=self.eye_z+.04*self.height
        high=self.crown.z-.14*self.height
        radius=max(self.radius(_lerp(low,high,k/6),phi) for k in range(7))
        return radius+.070*self.height

    def clear_surface(self,p,margin):
        """Keep the primary hair outside the real head, preserving its margin."""
        point=p.copy()
        for _ in range(2):
            nearest,normal,_,distance=self.bvh.find_nearest(point)
            if nearest is None:break
            normal*=self.normal_sign
            signed=(point-nearest).dot(normal)
            if signed>=margin:break
            # This is a fit constraint, not an independently assumed scalp.
            point+=normal*(margin-signed)
        return point


def build_bob(collection,head_mesh,anchors):
    """Build the rounded support and thin swept sheets on the actual head."""
    required=('crown','temple_L','temple_R','ear_top_L','ear_top_R','nape','eye_outer_L','eye_outer_R')
    missing=[name for name in required if name not in anchors]
    if missing:raise ValueError('Missing shared hair anchors: '+', '.join(missing))
    scalp=_Scalp(head_mesh,anchors)
    scalp.head_name=head_mesh.name
    from hair_panels import build_layered_bob
    return build_layered_bob(collection,scalp)
