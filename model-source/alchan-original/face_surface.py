"""Portable evaluation of the authored Alchan facial surface.

The same scalar curves, positions and analytic derivatives are used by the
ordinary-Python cage generator and Blender. No subdivision is used to move
the facial vertices away from this surface.
"""
import math

class Spline:
    def __init__(self, data):
        self.x=data['x'];self.c=data['c']
    def evaluate(self, x, derivative=False):
        x=max(self.x[0],min(self.x[-1],float(x)))
        lo,hi=0,len(self.x)-2
        while lo<hi:
            m=(lo+hi+1)//2
            if self.x[m]<=x:lo=m
            else:hi=m-1
        t=x-self.x[lo];a,b,c,d=(row[lo] for row in self.c)
        return (3*a*t+2*b)*t+c if derivative else ((a*t+b)*t+c)*t+d
    def __call__(self,x):return self.evaluate(x)
    def derivative(self,x):return self.evaluate(x,True)

def normalized(v):
    length=math.sqrt(sum(c*c for c in v))
    return tuple(c/length for c in v) if length>1e-12 else (0.,-1.,0.)

class FaceSurface:
    def __init__(self,spec):
        self.spec=spec
        self.curves={name:Spline(value) for name,value in spec['curves'].items()}
        self.nose_width=spec.get('nose_width',.145)
        self.power=spec.get('front_power',.36)
    def width(self,z):return max(0.,self.curves['width'](z))
    def front(self,x,z,with_derivatives=False):
        z=max(0.,min(2.3,float(z)));x=float(x)
        w=self.width(z);dw=self.curves['width'].derivative(z)
        side=self.curves['side'](z);ds=self.curves['side'].derivative(z)
        center=self.curves['front'](z);dc=self.curves['front'].derivative(z)
        if w<1e-7:
            return (center,0.,0.) if with_derivatives else center
        q=max(-.999999,min(.999999,x/w));k=max(1e-10,1-q*q);a=self.power
        depth=side-center;ddepth=ds-dc
        f=k**a
        value=side-depth*f
        dx=depth*2*a*q/w*k**(a-1)
        dz=ds-ddepth*f-depth*a*k**(a-1)*2*q*q*dw/w
        # The nasal patch and its first two lateral derivatives vanish at
        # its boundary, blending into the connected face.
        r=x/self.nose_width
        projection=max(0.,self.curves['nose'](z))
        if abs(r)<1 and projection>0:
            base=1-r*r;g=base**3
            value-=projection*g
            dx+=projection*6*r/self.nose_width*base*base
            dz-=self.curves['nose'].derivative(z)*g
        # A broad shallow oral plane supports the lips without a second
        # pointed protrusion below the nose.
        r=x/.30;projection=max(0.,self.curves['mouth'](z))
        if abs(r)<1 and projection>0:
            base=1-r*r;g=base**3
            value-=projection*g
            dx+=projection*6*r/.30*base*base
            dz-=self.curves['mouth'].derivative(z)*g
        return (value,dx,dz) if with_derivatives else value
    def front_normal(self,x,z):
        if z<.00005:return (0.,0.,-1.)
        if z>2.29995:return (0.,0.,1.)
        w=self.width(z)
        if w>1e-8 and abs(x)/w>.9998:
            return normalized((1. if x>=0 else -1.,0.,-self.curves['width'].derivative(z)))
        _,dx,dz=self.front(x,z,True)
        return normalized((dx,-1.,dz))
    def back_point_normal(self,z,angle):
        w=self.width(z);dw=self.curves['width'].derivative(z)
        side=self.curves['side'](z);ds=self.curves['side'].derivative(z)
        back=self.curves['back'](z);db=self.curves['back'].derivative(z)
        sn,cs=math.sin(angle),math.cos(angle);d=back-side;dd=db-ds
        p=(w*cs,side+d*sn,z)
        if z<.00005:return p,(0.,0.,-1.)
        if z>2.29995:return p,(0.,0.,1.)
        n=(d*cs,w*sn,-w*sn*(ds+dd*sn)-d*dw*cs*cs)
        return p,normalized(n)
