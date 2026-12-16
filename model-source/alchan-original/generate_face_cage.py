"""Construct a refined Alchan face with real eye and mouth openings.

This is new authored geometry. The visible surface is evaluated directly at
every mesh point, with analytic normals, instead of applying Catmull–Clark
to an irregular triangulation. The named archive and supplied VRM/VROID
files are never inputs.
"""
from pathlib import Path
import json, math
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator
import triangle
from face_surface import FaceSurface

ROOT=Path(__file__).resolve().parent

def curve(points,kind='smooth'):
    x,y=zip(*points)
    obj=PchipInterpolator(x,y) if kind=='pchip' else CubicSpline(x,y,bc_type='natural')
    return {'x':obj.x.tolist(),'c':obj.c.tolist()}

def specification():
    # Separate front, side and posterior contours describe a small rounded
    # chin and a jaw which turns upward toward the ear. All are world-space.
    height=[0,.004,.014,.035,.065,.11,.18,.27,.38,.51,.66,.83,1.02,1.20,1.40,1.62,1.82,2.00,2.14,2.23,2.28,2.295,2.30]
    widths=[0,.055,.104,.170,.243,.322,.420,.535,.640,.735,.807,.858,.884,.887,.864,.816,.740,.620,.447,.300,.176,.088,0]
    sides=[-.565,-.545,-.510,-.465,-.400,-.310,-.190,-.075,.005,.040,.055,.067,.075,.080,.084,.085,.084,.082,.080,.079,.078,.078,.078]
    fronts=[-.565,-.593,-.620,-.642,-.659,-.670,-.661,-.657,-.658,-.658,-.659,-.661,-.663,-.666,-.655,-.624,-.558,-.440,-.294,-.150,-.058,.010,.078]
    backs=[-.565,-.548,-.505,-.410,-.300,-.170,.015,.20,.390,.55,.67,.75,.785,.792,.782,.737,.650,.515,.354,.240,.172,.124,.078]
    # The crown is a quarter-ellipse, not a line converging into a point.
    for i,z in enumerate(height):
        if z>=1.82 and z<2.30:
            cap=math.sqrt(max(0.,1.-((z-1.35)/.95)**2))
            widths[i]=.89*cap
            fronts[i]=.078-.71*cap
            backs[i]=.078+.71*cap
    nose=[(0,0),(.40,0),(.44,.001),(.48,.008),(.52,.025),(.57,.060),(.615,.093),(.65,.089),(.72,.047),(.81,.014),(.94,.002),(1.08,0),(2.3,0)]
    # Two very small soft lobes make the profile readable as a closed mouth:
    # an upper lip and lower lip, then a gentle chin hollow. This remains part
    # of the same surface; there is no lipstick strip or separate muzzle.
    mouth=[(0,0),(.14,0),(.20,.002),(.24,.012),(.277,.029),(.307,.025),(.332,.028),(.37,.017),(.41,.006),(.46,0),(.52,0),(2.3,0)]
    return {
        'front_power':.38,'nose_width':.143,
        'curves':{
            'width':curve(list(zip(height,widths)),'pchip'),
            'side':curve(list(zip(height,sides))),
            'front':curve(list(zip(height,fronts))),
            'back':curve(list(zip(height,backs))),
            'nose':curve(nose,'pchip'),
            'mouth':curve(mouth,'pchip'),
        }
    }

SPEC=specification();SURFACE=FaceSurface(SPEC)

def cubic(a,b,c,d,t):
    s=1-t
    return (s**3*a[0]+3*s*s*t*b[0]+3*s*t*t*c[0]+t**3*d[0],
            s**3*a[1]+3*s*s*t*b[1]+3*s*t*t*c[1]+t**3*d[1])

def eye_loop(expansion=0.):
    # The top arc is deliberately quiet and shallower than the first study.
    top=[cubic((.188,.877),(.290,1.012),(.540,1.020),(.701,.938),i/24) for i in range(25)]
    lower=[cubic((.701,.938),(.611,.680),(.329,.690),(.188,.877),i/24) for i in range(1,24)]
    cx,cz=.445,.884
    return [(cx+(x-cx)*(1+expansion),cz+(z-cz)*(1+expansion)) for x,z in top+lower]

def mouth_half(level=0):
    widths=[.207,.224,.265];expansions=[0,.009,.031]
    out=[]
    for i in range(13):
        t=i/12;z=.309+.020*t*t
        out.append((widths[level]*t,z+.004*(1-t*t)+expansions[level]*(1-.22*t)))
    for i in range(11,-1,-1):
        t=i/12;z=.309+.020*t*t
        out.append((widths[level]*t,z-.005*(1-t*t)-expansions[level]*(1-.22*t)))
    return out

def inside(point,poly):
    x,y=point;hit=False
    for a,b in zip(poly,poly[1:]+poly[:1]):
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:hit=not hit
    return hit

def build():
    eye=[eye_loop(k) for k in (0,.055,.14,.31)]
    mouth=[mouth_half(k) for k in (0,1,2)]
    zs=sorted(set([0,.002,.004,.008,.014,.024,.035,.05,.065,.08,.11,.14,.18,.23,.27,.32,.38,
                   2.23,2.25,2.27,2.28,2.29,2.295,2.298,2.30]+[i*2.3/120 for i in range(121)]))
    silhouette=[(SURFACE.width(z),z) for z in zs]
    mids=sorted(set(zs+[i*.02 for i in range(116)]),reverse=True)
    above=[(0,z) for z in mids if mouth[2][0][1]<z<2.30]
    below=[(0,z) for z in mids if 0<z<mouth[2][-1][1]]
    outer=silhouette+above+mouth[2]+below
    points=[];lookup={};segments=[]
    def add(p):
        key=tuple(round(float(v),10) for v in p)
        if key not in lookup:lookup[key]=len(points);points.append(list(key))
        return lookup[key]
    def polygon(poly):
        ids=[add(p) for p in poly]
        segments.extend(zip(ids,ids[1:]+ids[:1]))
    polygon(outer);polygon(eye[-1])
    # Samples follow the shoulder of the face towards the silhouette.
    # Additional nasal samples keep the narrow curvature geometrically real.
    qvalues=sorted(set([i/22 for i in range(1,22)]+[math.sin(math.pi*.5*k/24) for k in range(1,24)]))
    for z in np.arange(.012,2.29,.026):
        for q in qvalues:
            point=(SURFACE.width(z)*q,float(z))
            if inside(point,outer) and not inside(point,eye[-1]):add(point)
    for z in np.arange(.43,.92,.014):
        for x in np.arange(.008,.18,.012):
            if inside((x,z),outer) and not inside((x,z),eye[-1]):add((x,z))
    result=triangle.triangulate({'vertices':np.array(points),'segments':np.array(segments),
                                 'holes':np.array([[.445,.884]])},'pq25a.0012Y')
    planar=result['vertices'].tolist()
    vertices=[(x,SURFACE.front(x,z),z) for x,z in planar]
    normals=[SURFACE.front_normal(x,z) for x,z in planar]
    faces=[list(map(int,f)) for f in result['triangles']]
    mapping={tuple(round(float(c),9) for c in p):i for i,p in enumerate(planar)}
    def find(p):
        key=tuple(round(float(c),9) for c in p)
        if key in mapping:return mapping[key]
        i=min(range(len(planar)),key=lambda i:math.dist(planar[i],p))
        if math.dist(planar[i],p)>1e-7:raise ValueError(('missing feature vertex',p))
        return i
    eye_ring_ids=[[find(p) for p in eye[-1]]]
    for level in (2,1,0):
        ids=[]
        for x,z in eye[level]:
            offset={2:-.0005,1:-.0018,0:-.0025}[level]
            ids.append(len(vertices));vertices.append((x,SURFACE.front(x,z)+offset,z));normals.append(SURFACE.front_normal(x,z))
        prev=eye_ring_ids[-1]
        for j in range(len(ids)):
            k=(j+1)%len(ids);faces.append([prev[j],prev[k],ids[k],ids[j]])
        eye_ring_ids.append(ids)
    mouth_ring_ids=[[find(p) for p in mouth[-1]]]
    for level in (1,0):
        ids=[]
        for x,z in mouth[level]:
            offset=-.0012 if level else -.0020
            ids.append(len(vertices));vertices.append((x,SURFACE.front(x,z)+offset,z));normals.append(SURFACE.front_normal(x,z))
        prev=mouth_ring_ids[-1]
        for j in range(len(ids)-1):faces.append([prev[j],prev[j+1],ids[j+1],ids[j]])
        mouth_ring_ids.append(ids)
    right_count=len(vertices);mirror={}
    for i,(x,y,z) in enumerate(vertices[:]):
        if abs(x)<1e-8:mirror[i]=i
        else:
            mirror[i]=len(vertices);vertices.append((-x,y,z))
            nx,ny,nz=normals[i];normals.append((-nx,ny,nz))
    faces += [[mirror[i] for i in reversed(f)] for f in faces[:]]
    previous=None;back_steps=64
    for z,p in zip(zs,silhouette):
        right=find(p);left=mirror[right]
        if SURFACE.width(z)<1e-7:row=[right]*(back_steps+1)
        else:
            row=[right]
            for k in range(1,back_steps):
                point,normal=SURFACE.back_point_normal(z,math.pi*k/back_steps)
                row.append(len(vertices));vertices.append(point);normals.append(normal)
            row.append(left)
        if previous is not None:
            for k in range(back_steps):
                f=[previous[k],previous[k+1],row[k+1],row[k]]
                clean=list(dict.fromkeys(f))
                if len(clean)>2:faces.append(clean)
        previous=row
    anchors={
        'crown':[0,.078,2.30],
        'temple_L':[-.855,-.12,1.18977919],'temple_R':[.855,-.12,1.18977919],
        'ear_top_L':[-.90,.005,1.02673128],'ear_top_R':[.90,.005,1.02673128],
        'nape':[0,.40,.24107399],
        'eye_outer_L':[-.701,SURFACE.front(.701,.938)-.0025,.938],
        'eye_outer_R':[.701,SURFACE.front(.701,.938)-.0025,.938],
    }
    return {
        'format':'alchan-authored-face-surface-2',
        'authorship':'Original directly evaluated facial surface and connected feature loops; no existing model is an input.',
        'coordinates':'X lateral; negative Y front; Z up; chin Z=0',
        'vertices':vertices,'normals':normals,'faces':faces,
        'right_half_vertices':right_count,'right_eye_loop':eye[0],
        'eye_center':[.445,.884],'iris_center':[.445,.913],'eye_upper_count':25,
        'right_mouth_half':mouth[0],'eye_ring_vertex_indices':eye_ring_ids,
        'mouth_ring_vertex_indices':mouth_ring_ids,'anchors':anchors,'surface_spec':SPEC,
    }

if __name__=='__main__':
    data=build();path=ROOT/'face-cage.json'
    path.write_text(json.dumps(data,separators=(',',':'))+'\n')
    print(json.dumps({'file':str(path),'vertices':len(data['vertices']),'faces':len(data['faces']),'anchors':data['anchors']},indent=2))
