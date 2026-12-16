"""Thin, deliberately swept surfaces over one coherent bob volume.

The cap is a supporting volume.  The visible fringe is drawn with paired
curves, so its direction and ends are not the cut rim of a helmet.  Every
visible panel is an open, shallow sheet.  UV U runs across a sheet; V is 1
at its root and 0 at its end.  Texture colours are supplied separately.
"""
from __future__ import annotations
import math
import bpy
import bmesh
from mathutils import Vector

PI=math.pi
TAU=PI*2

def clamp(x,a=0.,b=1.):return min(b,max(a,x))
def smooth(x):
    x=clamp(x);return x*x*(3.-2.*x)
def mix(a,b,t):return a*(1.-t)+b*t
def cubic(points,t):
    a,b,c,d=points;s=1-t
    return tuple(a[i]*s**3+3*b[i]*s*s*t+3*c[i]*s*t*t+d[i]*t**3 for i in range(len(a)))

def colour(rgb):
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in rgb)

def base_material(index):
    name='Alchan authored hair layer '+str(index)
    mat=bpy.data.materials.get(name)
    if mat:return mat
    shades=[(.17,.34,.57),(.28,.47,.70),(.40,.60,.83),(.55,.72,.90)]
    rgb=colour(shades[index])
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(*rgb,1)
    shader.inputs['Roughness'].default_value=.52
    shader.inputs['Specular IOR Level'].default_value=.22
    shader.inputs['Emission Color'].default_value=(*rgb,1)
    shader.inputs['Emission Strength'].default_value=.12
    mat.diffuse_color=(*rgb,1)
    return mat

def sheet(collection,name,verts,faces,uvs,index,thickness=.0):
    mesh=bpy.data.meshes.new(name+'_mesh')
    mesh.from_pydata(verts,[],faces);mesh.update()
    bm=bmesh.new();bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh);bm.free()
    for poly in mesh.polygons:poly.use_smooth=True
    uv=mesh.uv_layers.new(name='HairRootToTipUV')
    for loop in mesh.loops:uv.data[loop.index].uv=uvs[loop.vertex_index]
    obj=bpy.data.objects.new(name,mesh);collection.objects.link(obj)
    obj.data.materials.append(base_material(index))
    if thickness>0:
        mod=obj.modifiers.new('Fine sheet edge','SOLIDIFY')
        mod.thickness=thickness;mod.offset=-1.;mod.use_rim=True
    obj['part']='hair';obj['atlas_strip_index']=int(index)
    obj['construction']='Original shallow open surface; coherent bob underlayer'
    obj['uv_convention']='U across sheet, V root=1 / tip=0'
    return obj

class BobShape:
    def __init__(self,scalp):
        self.scalp=scalp
        self.s=scalp.height/2.30
        self.xs=scalp.half_width/.887
        self.cx=scalp.center_x
        self.cy=scalp.center_y
        self.chin=scalp.jaw_z
        self.top=scalp.crown.z+.075*scalp.height
        self.center_z=self.chin+1.30*self.s
        self.rx=1.145*self.xs
        self.ry_front=.865*self.s
        self.ry_back=.995*self.s
        self.rz_up=self.top-self.center_z
        self.rz_down=1.17*self.s
        self.front_cache={}

    def x(self,x):return self.cx+x*self.xs
    def z(self,z):return self.chin+z*self.s

    def front(self,x,z,offset=0.):
        """A smooth front envelope, constrained against the actual head."""
        rel=z-self.center_z
        if rel>=0:
            rz=rel/self.rz_up
            available=1.-rz*rz-((x-self.cx)/self.rx)**2
            y=self.cy-self.ry_front*math.sqrt(max(.002,available))
        else:
            t=clamp(-rel/(1.12*self.s))
            rx=self.rx*(1.-.16*t*t)
            ry=self.ry_front*(1.-.16*t*t)
            y=self.cy-ry*math.sqrt(max(.002,1.-((x-self.cx)/rx)**2))
        key=(round(x,5),round(z,5))
        if key not in self.front_cache:
            start=Vector((x,-3*self.scalp.height,z))
            point,normal,_,_=self.scalp.bvh.ray_cast(start,Vector((0,1,0)),6*self.scalp.height)
            value=None
            if point is not None and normal.y*self.scalp.normal_sign<-.05:
                value=point.y-.027*self.scalp.height
            self.front_cache[key]=value
        limit=self.front_cache[key]
        if limit is not None:y=min(y,limit)
        return y-offset

    def hem(self,phi):
        a=abs((phi+PI)%TAU-PI)
        # Support only the upper forehead.  The lower fringe is free, so
        # its gaps show real skin rather than a horizontal blue headband.
        # The second rise clears the upper/front ear; the back remains
        # full and descends naturally into the nape.
        knots=[(0.,1.79),(.70,1.79),(1.04,1.44),
               (1.36,1.10),(1.61,1.10),(1.94,.41),(PI,.18)]
        for (lo,lh),(hi,hh) in zip(knots,knots[1:]):
            if lo<=a<=hi:
                return self.z(mix(lh,hh,smooth((a-lo)/(hi-lo))))
        return self.z(.18)

    def cap(self,phi,t,hem=None):
        if hem is None:hem=self.hem(phi)
        theta_end=math.acos(clamp((hem-self.center_z)/self.rz_down,-.98,.98))
        theta=theta_end*t
        st,ct=math.sin(theta),math.cos(theta)
        radius_y=mix(self.ry_front,self.ry_back,(1-math.cos(phi))*.5)
        z=self.center_z+(self.rz_up if ct>=0 else self.rz_down)*ct
        shift=.052*self.s*max(0,ct)**3
        point=Vector((self.cx+self.rx*st*math.sin(phi)+shift,
                      self.cy-radius_y*st*math.cos(phi),z))
        return self.scalp.clear_surface(point,.018*self.scalp.height)

def make_underlayer(collection,shape):
    # The frontal rim stays above the visible fringe tips.  It supplies a
    # quiet continuous mass between the authored overlapping sheets.
    n=128;m=36;verts=[];uvs=[];faces=[]
    for j in range(m+1):
        t=.0003+(1-.0003)*j/m
        for k in range(n):
            phi=-PI+TAU*k/n
            p=shape.cap(phi,t)
            # Slight inset leaves the outer sheets legible without gaps.
            radial=Vector((p.x-shape.cx,p.y-shape.cy,0))
            if radial.length>1e-8:p-=radial.normalized()*(.008*shape.s)*math.sin(PI*t)
            # Mirror U about front/back so the supporting cap has no
            # texture discontinuity at its posterior meridian.
            verts.append(tuple(p));uvs.append(((1+math.cos(phi))*.5,1-t))
    for j in range(m):
        for k in range(n):
            q=(k+1)%n
            a=j*n+k;b=(j+1)*n+k
            faces.append((a,b,(j+1)*n+q,j*n+q))
    obj=sheet(collection,'hair_bob_underlayer',verts,faces,uvs,1,.0025*shape.s)
    obj['purpose']='Continuous support volume, largely covered by thin visible sheets'
    return obj

# Each pair of curves is a drawing of a real boundary in front projection.
# These are not repeated identical locks.  Their unequal widths, lengths,
# directions and overlap order establish the characteristic swept fringe.
FRONT=[
  ('left_outer',[(.18,2.43),(-.50,2.40),(-1.15,1.76),(-.87,.65)],
                [(.33,2.40),(-.25,2.34),(-.79,1.55),(-.87,.65)],0,.010,.014),
  ('left_sweep',[(.21,2.44),(-.28,2.47),(-.91,1.82),(-.59,1.02)],
                [(.34,2.40),(.01,2.30),(-.70,1.65),(-.59,1.02)],0,.021,.014),
  ('left_inner',[(.25,2.44),(-.40,2.32),(-.80,1.62),(-.28,1.175)],
                [(.38,2.39),(.03,2.30),(-.10,1.60),(-.28,1.175)],0,.031,.012),
  ('central_sweep',[(.30,2.44),(-.32,2.25),(-.35,1.54),(.145,.965)],
                [(.43,2.40),(.18,2.22),(.15,1.46),(.145,.965)],1,.044,.016),
  ('right_inner',[(.34,2.43),(.08,2.20),(.04,1.45),(.33,1.075)],
                [(.46,2.38),(.70,2.18),(.75,1.53),(.33,1.075)],2,.030,.010),
  ('right_sweep',[(.40,2.39),(.50,2.18),(.40,1.69),(.59,1.255)],
                [(.50,2.31),(.98,2.10),(1.00,1.60),(.59,1.255)],2,.017,.011),
  ('right_temple',[(.46,2.33),(.88,2.13),(.83,1.43),(.85,.56)],
                [(.56,2.23),(1.16,1.99),(1.20,1.16),(.85,.56)],2,.014,.013),
]

# Only the very ends divide.  Each lower contour belongs to the same thin
# sheet, so these are small split tips rather than a new set of thick locks.
# Entries are (U, delta X, delta Z), relative to the principal tip.
TIP_CONTOURS={
    'left_inner':[(0.,-.050,.145),(.23,-.030,-.040),(.49,.010,.135),
                  (.77,.042,.035),(1.,.060,.170)],
    'central_sweep':[(0.,-.120,.190),(.30,-.055,.070),(.47,-.025,.195),
                     (.87,.035,.000),(1.,.065,.160)],
    'right_inner':[(0.,-.075,.160),(.19,-.050,-.055),(.48,.000,.220),
                   (.78,.042,.015),(1.,.070,.180)],
}

def tip_delta(contour,u):
    for (a,ax,az),(b,bx,bz) in zip(contour,contour[1:]):
        if a<=u<=b:
            t=(u-a)/(b-a)
            return mix(ax,bx,t),mix(az,bz,t)
    return contour[-1][1:]

def front_panel(collection,shape,spec):
    name,left,right,index,offset,bow=spec
    contour=TIP_CONTOURS.get(name)
    us=sorted({k/12 for k in range(13)}|
              ({entry[0] for entry in contour} if contour else set()))
    n=len(us)-1;m=46;verts=[];faces=[];uvs=[]
    for j in range(m+1):
        t=j/m
        l=cubic(left,t);r=cubic(right,t)
        # Shared root is tucked into the cap; its depth develops smoothly.
        depth=offset*shape.s*smooth(t/.16)
        for u in us:
            x=shape.x(mix(l[0],r[0],u));z=shape.z(mix(l[1],r[1],u))
            if contour:
                dx,dz=tip_delta(contour,u)
                end_weight=smooth((t-.68)/.32)
                x+=dx*shape.xs*end_weight
                z+=dz*shape.s*end_weight
            relief=bow*shape.s*math.sin(PI*u)**1.35*math.sin(PI*t)**.75
            y=shape.front(x,z,depth+relief)
            verts.append((x,y,z));uvs.append((u,1-t))
    for j in range(m):
        for k in range(n):
            a=j*(n+1)+k;b=a+n+1
            if j<m-1 or contour:faces.append((a,b,b+1,a+1))
            else:faces.append((a,b,a+1))
    obj=sheet(collection,'hair_fringe_'+name,verts,faces,uvs,index,.0018*shape.s)
    obj['purpose']='Thin swept fringe panel with hand-authored unequal boundaries'
    return obj

BACK=[
    ('right_side',.63,1.88,.35,.35,2),
    ('right_back',1.08,2.19,.46,.20,2),
    ('back_right',1.48,2.64,.58,.13,1),
    ('back_left',-1.55,-2.85,.55,.18,1),
    ('left_back',-.95,-2.23,.48,.24,0),
    ('left_side',-.50,-1.88,.36,.35,0),
]

BACK_LAYER_DEPTH={
    'right_side':.043,'right_back':.028,'back_right':.013,
    'back_left':.015,'left_back':.030,'left_side':.045,
}

def back_panel(collection,shape,spec,fine=False):
    name,start,end,width,tip_z,index=spec
    n=10 if not fine else 6;m=42 if not fine else 24
    verts=[];faces=[];uvs=[]
    start_t=.065 if not fine else .64
    for j in range(m+1):
        t=j/m;v=mix(start_t,1.,t)
        # The sweep begins at the shared crown and turns around the bob,
        # then narrows into the nape.  It is a shallow sheet, not a tube.
        centre=mix(start,end,smooth(t))
        span=width*(.24+.76*math.sin(PI*t*.82)**.65)
        span*=1-.98*smooth((t-.70)/.30)
        for k in range(n+1):
            u=k/n;phi=centre+(u-.5)*2*span
            p=shape.cap(phi,v,shape.z(tip_z))
            radial=Vector((p.x-shape.cx,p.y-shape.cy,0))
            if radial.length>1e-8:
                # Adjacent panels need a real consistent order. Equal
                # bow heights make their surfaces cross and create a
                # visible zipper-like intersection under grazing light.
                depth=BACK_LAYER_DEPTH.get(name,.007)
                root_fade=.30+.70*smooth((shape.top-p.z)/(.22*shape.s))
                tip_fade=1.-.65*smooth((t-.94)/.06)
                relief=shape.s*(depth+.006*math.sin(PI*u)**1.5)*root_fade*tip_fade
                p+=radial.normalized()*relief
            verts.append(tuple(p));uvs.append((u,1-t))
    for j in range(m):
        for k in range(n):
            a=j*(n+1)+k;b=a+n+1
            faces.append((a,b,b+1,a+1))
    obj=sheet(collection,'hair_flow_'+name,verts,faces,uvs,index,.0016*shape.s)
    obj['purpose']='Shallow side/nape sheet sharing the rounded bob envelope'
    return obj

def wisp(collection,shape,name,points,width,index):
    pts=[Vector((shape.x(x),shape.cy+y*shape.s,shape.z(z))) for x,y,z in points]
    n=64;across=4;verts=[];uvs=[];faces=[]
    def point(t):
        a,b,c,d=pts;s=1-t
        return a*s**3+b*(3*s*s*t)+c*(3*s*t*t)+d*t**3
    for j in range(n+1):
        t=j/n;p=point(t)
        tangent=point(min(1,t+.001))-point(max(0,t-.001))
        # The thin sheet faces the front but retains a subtle curved profile.
        lateral=tangent.cross(Vector((0,1,0))).normalized()
        w=width*shape.s*(.30+.70*math.sin(PI*t)**.65)*(1-t)**.75
        for k in range(across+1):
            u=k/across;q=p+lateral*((u-.5)*w)
            q.y-=.002*shape.s*math.sin(PI*u)*math.sin(PI*t)
            verts.append(tuple(q));uvs.append((u,1-t))
    for j in range(n):
        for k in range(across):
            a=j*(across+1)+k;b=a+across+1
            faces.append((a,b,b+1,a+1))
    obj=sheet(collection,'hair_wisp_'+name,verts,faces,uvs,index,.0011*shape.s)
    obj['purpose']='Thin natural curved crown wisp'
    return obj

def build_layered_bob(collection,scalp):
    shape=BobShape(scalp);objects=[make_underlayer(collection,shape)]
    objects.extend(back_panel(collection,shape,s) for s in BACK)
    # Small underlaid tapered nape ends break the single hard cut, while the
    # six major surfaces still carry the visible mass and overall flow.
    for side in (-1,1):
        for n,(a,z) in enumerate(((1.76,.12),(2.30,.08))):
            objects.append(back_panel(collection,shape,
                ('nape_'+str(side)+'_'+str(n),side*(a-.15),side*a,.095,z,0 if side<0 else 1),True))
    objects.extend(front_panel(collection,shape,s) for s in FRONT)
    objects.append(wisp(collection,shape,'left_arc',
        [(.29,-.15,2.43),(.22,-.16,2.72),(-.45,-.08,2.76),(-.69,-.02,2.48)],.026,2))
    objects.append(wisp(collection,shape,'right_arc',
        [(.33,-.12,2.44),(.52,-.13,2.66),(.72,-.04,2.59),(.84,.02,2.45)],.022,1))
    return objects
