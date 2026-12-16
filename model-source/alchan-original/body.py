"""Newly authored Alchan presenter torso, sleeves, hands and deformation rig.

No supplied model is imported. The shirt is one connected surface whose
arm openings continue into swept sleeves. Hand volumes are original lofts
fused into continuous skin, then weighted to an explicitly authored rig.
"""
from __future__ import annotations
import math
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

PI=math.pi
TAU=2*PI

def clamp(v,a=0.,b=1.):return max(a,min(b,v))
def smooth(v):v=clamp(v);return v*v*(3-2*v)
def lerp(a,b,t):return a*(1-t)+b*t

def vec(v):return v if isinstance(v,Vector) else Vector(v)

def mat(name,rgb,rough=.82,emission=.10):
    m=bpy.data.materials.get(name)
    if m:return m
    m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*rgb,1)
    s=m.node_tree.nodes.get('Principled BSDF')
    s.inputs['Base Color'].default_value=(*rgb,1)
    s.inputs['Roughness'].default_value=rough
    s.inputs['Specular IOR Level'].default_value=.16
    s.inputs['Emission Color'].default_value=(*rgb,1)
    s.inputs['Emission Strength'].default_value=emission
    return m

def mesh_obj(collection,name,verts,faces,material):
    data=bpy.data.meshes.new(name+'_mesh');data.from_pydata(verts,[],faces);data.update()
    bm=bmesh.new();bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(data);bm.free()
    for p in data.polygons:p.use_smooth=True
    obj=bpy.data.objects.new(name,data);collection.objects.link(obj)
    obj.data.materials.append(material);obj['part']='body'
    obj['authorship']='Original authored presenter surface; no imported character geometry'
    return obj

def subdivision(obj,level=2):
    m=obj.modifiers.new('Smooth authored surface','SUBSURF');m.levels=level;m.render_levels=level
    return m

def add_weights(obj,weights):
    names={name for w in weights for name in w}
    groups={name:obj.vertex_groups.new(name=name) for name in sorted(names)}
    for i,values in enumerate(weights):
        total=sum(values.values())
        if not total:continue
        for name,w in values.items():
            if w>1e-5:groups[name].add([i],w/total,'REPLACE')

def bind(obj,rig):
    mod=obj.modifiers.new('Presenter deformation','ARMATURE');mod.object=rig
    obj.parent=rig
    return obj

ARM={
    'shoulder':Vector((1.115,.060,-.950)),
    'elbow':Vector((1.610,.045,-2.250)),
    'wrist':Vector((1.920,-.030,-3.430)),
}

def arm_point(key,side):
    p=ARM[key].copy();p.x*=side;return p

def segment_distance(p,a,b):
    q=b-a;t=clamp((p-a).dot(q)/max(1e-10,q.length_squared))
    return (p-(a+q*t)).length,t

def torso_weight(p):
    if p.z>-.60:
        neck=.65+.35*smooth((p.z+.58)/.30)
        return {'neck':neck,'chest':1-neck}
    chest=smooth((p.z+3.15)/1.65)
    return {'spine':1-chest,'chest':chest}

def sleeve_weight(p,side):
    label='L' if side>0 else 'R'
    upper='upper_arm_'+label;lower='forearm_'+label
    elbow=arm_point('elbow',side)
    fore=arm_point('wrist',side)-elbow
    q=(p-elbow).dot(fore.normalized())
    blend=smooth((q+.22)/.44)
    return {upper:1-blend,lower:blend}

# z, half width, front/back depth, centre Y, extra side slope
TORSO_ROWS=[
    (-.105,.258,.265,.105,0),(-.145,.261,.268,.105,0),
    (-.265,.265,.271,.108,0),(-.475,.269,.276,.110,0),
    (-.555,.310,.290,.108,-.008),
    (-.600,.650,.337,.092,-.050),
    (-.700,1.085,.386,.065,-.110),
    (-.895,1.275,.420,.045,-.070),
    (-1.110,1.238,.446,.030,0),
    (-1.410,1.095,.457,.016,0),
    (-1.760,.962,.446,.010,0),
    (-2.180,.855,.421,.018,0),
    (-2.650,.786,.388,.026,0),
    (-3.140,.785,.376,.030,0),
    (-3.650,.834,.391,.030,0),
    (-4.080,.890,.410,.025,0),
    (-4.210,.900,.414,.025,0),
    (-4.275,.885,.405,.025,0),
]

def torso_point(row,phi):
    z,rx,ry,cy,side_slope=TORSO_ROWS[row]
    sn,cs=math.sin(phi),math.cos(phi)
    x=rx*sn;y=cy-ry*cs
    z+=side_slope*abs(sn)**1.65
    # Gentle clothing volume across the chest; not separate breast volumes.
    chest=math.exp(-((z+1.45)/.48)**2)
    y-=.045*chest*max(0,cs)**2
    # A restrained knit rib on collar and hem; genuine geometry in GLB.
    rib=(.0035*math.cos(48*phi) if row<=3 or row>=15 else 0)
    x+=rib*sn;y-=rib*cs
    # A few low cloth folds around the waist. Their amplitude stays small.
    fold=.012*math.sin(3*phi+1.9*z)*math.exp(-((z+3.45)/.8)**2)
    x+=fold*sn;y-=fold*cs
    return Vector((x,y,z))

def sleeve_frame(side):
    shoulder=arm_point('shoulder',side);elbow=arm_point('elbow',side)
    axis=(elbow-shoulder).normalized()
    forward=Vector((0,-1,0))
    across=axis.cross(forward).normalized()
    return axis,forward,across

def sleeve_centre_radius(side,t):
    shoulder=arm_point('shoulder',side);elbow=arm_point('elbow',side);wrist=arm_point('wrist',side)
    if t<=.53:
        q=t/.53;centre=shoulder.lerp(elbow,q)
    else:
        q=(t-.53)/.47;centre=elbow.lerp(wrist,q)
    # The garment ends just proximal to the wrist joint.
    keys=[(0,.325),(.16,.320),(.37,.275),(.53,.257),(.63,.246),(.84,.211),(.94,.186),(1,.179)]
    r=keys[-1][1]
    for (a,ra),(b,rb) in zip(keys,keys[1:]):
        if a<=t<=b:r=lerp(ra,rb,smooth((t-a)/(b-a)));break
    return centre,r

def build_shirt(collection,cloth):
    n=64;rows=len(TORSO_ROWS);verts=[];weights=[];faces=[]
    for j in range(rows):
        for k in range(n):
            p=torso_point(j,TAU*k/n);verts.append(tuple(p));weights.append(torso_weight(p))
    top,bottom=6,9
    holes={1:(11,21),-1:(43,53)}
    for j in range(rows-1):
        for k in range(n):
            cut=top<=j<bottom and any(a<=k<b for a,b in holes.values())
            if cut:continue
            q=(k+1)%n;faces.append((j*n+k,(j+1)*n+k,(j+1)*n+q,j*n+q))
    for side,(a,b) in holes.items():
        boundary=[top*n+k for k in range(a,b+1)]
        boundary.extend(j*n+b for j in range(top+1,bottom+1))
        boundary.extend(bottom*n+k for k in range(b-1,a-1,-1))
        boundary.extend(j*n+a for j in range(bottom-1,top,-1))
        base=[Vector(verts[i]) for i in boundary];count=len(base)
        axis,forward,across=sleeve_frame(side)
        centre=sum(base,Vector())/count
        projected=[];raw_angles=[]
        for p in base:
            d=p-centre;u,v=d.dot(forward),d.dot(across)
            projected.append((u,v));raw_angles.append(math.atan2(v,u))
        area=sum(projected[k][0]*projected[(k+1)%count][1]-projected[(k+1)%count][0]*projected[k][1] for k in range(count))
        direction=1 if area>0 else -1
        # A 3D sleeve socket need not be star-shaped in its projection.
        # Reusing its raw angles makes the swept rings double back, leaving
        # a false hard seam. Give the distal rings a strictly cyclic order
        # while releasing the actual socket gradually over the shoulder.
        phases=[raw_angles[k]-direction*TAU*k/count for k in range(count)]
        phase=math.atan2(sum(math.sin(a) for a in phases),sum(math.cos(a) for a in phases))
        angles=[phase+direction*TAU*k/count for k in range(count)]
        last=boundary
        for ring in range(1,29):
            t=ring/28
            c,r=sleeve_centre_radius(side,t)
            tangent=(arm_point('elbow',side)-arm_point('shoulder',side)) if t<.53 else (arm_point('wrist',side)-arm_point('elbow',side))
            tangent.normalize();a2=tangent.cross(forward).normalized()
            current=[]
            for k,phi in enumerate(angles):
                garment=c+forward*(r*.94*math.cos(phi))+a2*(r*math.sin(phi))
                # Smoothly release the actual shoulder socket into the arm.
                blend=smooth(t/.22)
                source=base[k]+axis*(t*1.6)
                p=source.lerp(garment,blend)
                wrinkle=.014*math.sin(6*PI*t+2*phi)*math.exp(-((t-.55)/.19)**2)
                p+=(forward*math.cos(phi)+a2*math.sin(phi))*wrinkle
                if t>.91:
                    rib=.0028*math.cos(28*phi)*smooth((t-.91)/.04)
                    p+=(forward*math.cos(phi)+a2*math.sin(phi))*rib
                current.append(len(verts));verts.append(tuple(p))
                w=sleeve_weight(p,side)
                chest=.54*(1-smooth(t/.23))
                w={bone:value*(1-chest) for bone,value in w.items()}
                w['chest']=chest;weights.append(w)
            for k in range(count):
                q=(k+1)%count;faces.append((last[k],current[k],current[q],last[q]))
            last=current
        label='L' if side>0 else 'R'
        for index in boundary:
            weights[index]={'chest':.54,'upper_arm_'+label:.46}
    obj=mesh_obj(collection,'Presenter continuous knit shirt',verts,faces,cloth)
    add_weights(obj,weights)
    subdivision(obj,2)
    thick=obj.modifiers.new('Fine garment thickness','SOLIDIFY');thick.thickness=.014;thick.offset=-1
    obj['construction']='Single connected collar, shoulders, torso and sleeves; open cuffs and hem'
    return obj

def build_neck(collection,skin):
    n=64;verts=[];faces=[];weights=[]
    rows=[(-.60,.221,.232,.105),(-.40,.224,.237,.110),(-.12,.231,.243,.116),(.10,.253,.255,.140),(.34,.278,.260,.185),(.55,.289,.260,.205)]
    for j,(z,rx,ry,cy) in enumerate(rows):
        for k in range(n):
            a=TAU*k/n;p=(rx*math.cos(a),cy+ry*math.sin(a),z)
            verts.append(p);h=smooth((z+.02)/.42);weights.append({'neck':1-h,'head':h})
    for j in range(len(rows)-1):
        for k in range(n):q=(k+1)%n;faces.append((j*n+k,j*n+q,(j+1)*n+q,(j+1)*n+k))
    obj=mesh_obj(collection,'Presenter neck',verts,faces,skin);add_weights(obj,weights);subdivision(obj,2)
    return obj

def collar_seams(collection,shirt,material):
    """Two tiny seams fitted to the actual smoothed collar surface."""
    bpy.context.view_layer.update();depsgraph=bpy.context.evaluated_depsgraph_get()
    surface=BVHTree.FromObject(shirt,depsgraph)
    result=[]
    for name,z,radius in [('upper',-.145,.0045),('base',-.505,.0038)]:
        verts=[];faces=[];weights=[];n=96;m=6
        for k in range(n):
            phi=TAU*k/n;direction=Vector((math.sin(phi),-math.cos(phi),0))
            centre=Vector((0,.108,z));point,normal,_,_=surface.ray_cast(centre+direction,-direction,2)
            if point is None:point=centre+direction*.275;normal=direction
            point+=normal.normalized()*.002
            vertical=Vector((0,0,1))
            for q in range(m):
                a=TAU*q/m;p=point+normal*(radius*math.cos(a))+vertical*(radius*math.sin(a))
                verts.append(tuple(p));weights.append(torso_weight(p))
        for k in range(n):
            for q in range(m):
                a=k*m+q;b=((k+1)%n)*m+q
                faces.append((a,b,((k+1)%n)*m+(q+1)%m,k*m+(q+1)%m))
        obj=mesh_obj(collection,'Presenter subtle collar seam '+name,verts,faces,material)
        add_weights(obj,weights);result.append(obj)
    return result

def hand_frame(side):
    wrist=arm_point('wrist',side)
    axis=(wrist-arm_point('elbow',side)).normalized()
    across=Vector((side*(-axis.z),0,side*axis.x)).normalized()
    forward=(-side*across.cross(axis)).normalized()
    return wrist,axis,across,forward

def hand_pt(frame,w,p,d=0):
    wrist,axis,across,forward=frame
    return wrist+across*w+axis*p+forward*d

FINGERS=[('index',-.128,.455,.044,-.026),('middle',-.043,.505,.046,-.004),
         ('ring',.047,.465,.043,.017),('little',.128,.365,.035,.036)]

def finger_control(frame,name,w,length,radius,spread):
    start=.373 if name!='little' else .347
    ps=[start,start+length*.46,start+length*.76,start+length]
    return [hand_pt(frame,w+spread*t,p,.006+.027*t*t) for t,p in zip((0,.46,.76,1),ps)]

def append_loft(verts,faces,rings):
    start=len(verts);n=len(rings[0])
    for ring in rings:verts.extend(tuple(p) for p in ring)
    for j in range(len(rings)-1):
        for k in range(n):q=(k+1)%n;faces.append((start+j*n+k,start+(j+1)*n+k,start+(j+1)*n+q,start+j*n+q))
    faces.append(tuple(start+k for k in reversed(range(n))))
    faces.append(tuple(start+(len(rings)-1)*n+k for k in range(n)))


def smooth_path(points,t):
    # A sequence of three bone spans; smoothed finite-difference frames.
    spans=[(points[i+1]-points[i]).length for i in range(3)]
    q=t*sum(spans);sofar=0
    for i,length in enumerate(spans):
        if q<=sofar+length or i==2:return points[i].lerp(points[i+1],clamp((q-sofar)/length))
        sofar+=length
    return points[-1]


def build_hand(collection,side,skin,nails):
    label='L' if side>0 else 'R';frame=hand_frame(side)
    wrist,axis,across,forward=frame
    verts=[];faces=[];bone_defs={};n=20
    palm=[]
    for p,rw,rd in [(-.075,.117,.105),(0,.113,.096),(.085,.133,.079),(.19,.172,.065),(.30,.184,.057),(.385,.166,.052),(.425,.145,.046)]:
        ring=[]
        for k in range(n):
            a=TAU*k/n
            # Slightly flatter palm, fuller back, tapered thenar contour.
            d=rd*math.sin(a)
            if d>0:d*=.79
            ring.append(hand_pt(frame,rw*math.cos(a),p,d))
        palm.append(ring)
    append_loft(verts,faces,palm)
    finger_paths=[]
    for name,w,length,radius,spread in FINGERS:
        control=finger_control(frame,name,w,length,radius,spread)
        finger_paths.append((name,control,radius))
    thumb=[hand_pt(frame,-.118,.145,.012),hand_pt(frame,-.230,.246,.018),hand_pt(frame,-.311,.353,.030),hand_pt(frame,-.360,.446,.041)]
    finger_paths.append(('thumb',thumb,.054))
    nail_specs=[]
    for name,control,radius in finger_paths:
        for j in range(3):bone_defs[name+'_'+str(j+1).zfill(2)+'_'+label]=(control[j],control[j+1])
        rings=[]
        for row in range(21):
            t=row/20;centre=smooth_path(control,t)
            tangent=smooth_path(control,min(1,t+.002))-smooth_path(control,max(0,t-.002))
            tangent.normalize();a=forward.cross(tangent).normalized()
            rr=radius*(1-.28*t)
            # Small volume at the three joints, without ball-like knuckles.
            rr*=1+.075*math.exp(-((t-.46)/.07)**2)+.05*math.exp(-((t-.76)/.06)**2)
            cap=math.sqrt(max(.025,1-((t-.88)/.13)**2)) if t>.88 else 1
            rr*=cap
            rings.append([centre+a*(rr*math.cos(TAU*k/n))+forward*(rr*.82*math.sin(TAU*k/n)) for k in range(n)])
        append_loft(verts,faces,rings)
        nail_specs.append((name,control,radius))
    obj=mesh_obj(collection,'Presenter hand '+label,verts,faces,skin)
    # Original intersecting control volumes become one skin surface. This
    # removes cylinders/sphere seams at the fingers and thumb before rigging.
    bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
    remesh=obj.modifiers.new('Fuse original palm and finger surfaces','REMESH');remesh.mode='VOXEL';remesh.voxel_size=.010;remesh.use_smooth_shade=True
    bpy.ops.object.modifier_apply(modifier=remesh.name)
    sm=obj.modifiers.new('Relax hand skin','SMOOTH');sm.factor=.35;sm.iterations=3
    bpy.ops.object.modifier_apply(modifier=sm.name)
    for p in obj.data.polygons:p.use_smooth=True
    hand_head=wrist;hand_tail=hand_pt(frame,0,.37,.005)
    candidates={'hand_'+label:(hand_head,hand_tail),**bone_defs}
    def skin_weights(p):
        localp=(p-wrist).dot(axis);localw=(p-wrist).dot(across)
        if localp<.25 and localw>-.13:
            return {'hand_'+label:1.}
        distances=[]
        for name,(a,b) in candidates.items():
            dist,_=segment_distance(p,a,b);distances.append((dist,name))
        distances.sort();values={name:1/(.014+dist)**5 for dist,name in distances[:3]}
        return values
    weights=[skin_weights(v.co) for v in obj.data.vertices]
    add_weights(obj,weights)
    obj['construction']='Original palm and articulated finger lofts fused into one continuous skin'
    # Nail plates sit on the back side of the distal phalanx.
    plates=[]
    bpy.context.view_layer.update()
    skin_surface=BVHTree.FromObject(obj,bpy.context.evaluated_depsgraph_get())
    for name,control,radius in nail_specs:
        pv=[];pf=[];pu=[];around=8;along=7
        start=.79;end=.935
        for j in range(along+1):
            t=lerp(start,end,j/along);c=smooth_path(control,t)
            tangent=(control[-1]-control[-2]).normalized();a=forward.cross(tangent).normalized()
            width=radius*.55*(.78+.22*math.sin(PI*j/along))
            for k in range(around+1):
                u=2*k/around-1
                seed=c+a*(width*u)
                hit,normal,_,_=skin_surface.ray_cast(seed-forward*.16,forward,.32)
                if hit is None:hit,normal,_,_=skin_surface.find_nearest(seed-forward*(radius*.75))
                p=hit+normal.normalized()*.0015
                pv.append(tuple(p));pu.append(skin_weights(p))
        for j in range(along):
            for k in range(around):
                a=j*(around+1)+k;b=a+around+1;pf.append((a,b,b+1,a+1))
        plate=mesh_obj(collection,'Subtle nail '+name+' '+label,pv,pf,nails);add_weights(plate,pu);plates.append(plate)
    return obj,plates,bone_defs,frame


def make_rig(collection,finger_defs,hand_frames):
    data=bpy.data.armatures.new('Alchan presenter authored armature')
    rig=bpy.data.objects.new('Alchan presenter rig',data);collection.objects.link(rig)
    rig.show_in_front=True;rig['part']='rig'
    bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode='EDIT')
    defs={
      'root':((0,.08,-4.30),(0,.08,-3.92),None),
      'spine':((0,.08,-3.92),(0,.08,-2.25),'root'),
      'chest':((0,.08,-2.25),(0,.08,-.68),'spine'),
      'neck':((0,.08,-.68),(0,.12,.05),'chest'),
      'head':((0,.12,.05),(0,.12,1.75),'neck'),
    }
    for side in (1,-1):
        label='L' if side>0 else 'R';frame=hand_frames[label]
        defs['upper_arm_'+label]=(arm_point('shoulder',side),arm_point('elbow',side),'chest')
        defs['forearm_'+label]=(arm_point('elbow',side),arm_point('wrist',side),'upper_arm_'+label)
        defs['hand_'+label]=(arm_point('wrist',side),hand_pt(frame,0,.37,.005),'forearm_'+label)
        for name,(a,b) in finger_defs[label].items():
            stem,num,suffix=name.rsplit('_',2)
            parent='hand_'+label if num=='01' else stem+'_'+str(int(num)-1).zfill(2)+'_'+label
            defs[name]=(a,b,parent)
    for name,(head,tail,parent) in defs.items():
        bone=data.edit_bones.new(name);bone.head=head;bone.tail=tail
        # Local +Y follows the bone, +Z points to the palm/front. Positive
        # local-X rotation therefore curls fingers towards the palm.
        bone.align_roll(Vector((0,-1,0)))
        if parent:bone.parent=data.edit_bones[parent]
        bone.use_connect=False
    bpy.ops.object.mode_set(mode='OBJECT')
    for bone in rig.pose.bones:bone.rotation_mode='XYZ'
    rig['coordinate_convention']='Blender +X is character L; front is -Y; up is +Z'
    rig['finger_curl_axis']='Positive local X; bone local +Y is head-to-tail, local +Z approximately front/palm'
    return rig,defs


def build_presenter_body(collection):
    """Return original body objects, rig, and rest-bone definitions."""
    cloth=mat('Alchan grey knit',(.225,.257,.325),rough=.92,emission=.15)
    seam=mat('Alchan quiet knit seam',(.193,.220,.282),rough=.92,emission=.15)
    skin=mat('Alchan presenter skin',(.83,.525,.391),rough=.86,emission=.15)
    nails=mat('Alchan understated nails',(.86,.610,.510),rough=.72,emission=.12)
    shirt=build_shirt(collection,cloth)
    objects=[shirt,build_neck(collection,skin),*collar_seams(collection,shirt,seam)]
    definitions={};frames={}
    for side in (1,-1):
        label='L' if side>0 else 'R'
        hand,plates,defs,frame=build_hand(collection,side,skin,nails)
        objects.append(hand);objects.extend(plates);definitions[label]=defs;frames[label]=frame
    rig,bones=make_rig(collection,definitions,frames)
    for obj in objects:bind(obj,rig)
    return {'objects':objects,'rig':rig,'bones':bones}
