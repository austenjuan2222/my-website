"""Original lightweight Taipei 101 exterior. Units: metres, XY ground, Z up.
Run: blender -b --python scripts/blender-taipei-101.py
Export glTF uses Y-up; project orientation: +X east, -Z north.
Height and facade references: https://global.ctbuh.org/resources/papers/download/1650-structural-design-of-taipei-101-the-worlds-tallest-building.pdf
"""
import bpy, math, random, os
from mathutils import Vector

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
random.seed(101)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=1

materials=[]
def mat(name, color, metallic=0.0, roughness=.45):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF'); bs.inputs['Base Color'].default_value=(*color,1); bs.inputs['Metallic'].default_value=metallic; bs.inputs['Roughness'].default_value=roughness
    materials.append(m); return len(materials)-1
glass=[mat('Glazing jade',(.145,.26,.26),.35,.26),mat('Glazing blue green',(.155,.285,.288),.34,.28),mat('Glazing pale',(.19,.325,.327),.30,.30),mat('Glazing shadow',(.126,.233,.239),.28,.31)]
frame=mat('Aluminium mullions',(.35,.40,.39),.65,.32)
dark=mat('Deep structural bands',(.105,.15,.15),.4,.4)
stone=mat('Stone and stainless steel',(.41,.43,.40),.2,.52)
light=mat('Crown metal',(.57,.61,.58),.6,.3)
verts=[]; faces=[]; mids=[]
def face(points, material):
    i=len(verts); verts.extend(points); faces.append(tuple(range(i,i+len(points)))); mids.append(material)
def ring(w,z):
    # Chamfered square, a readable silhouette from all four directions.
    h=w/2; c=w*.105
    return [(-h+c,-h,z),(h-c,-h,z),(h,-h+c,z),(h,h-c,z),(h-c,h,z),(-h+c,h,z),(-h,h-c,z),(-h,-h+c,z)]
def lerp(a,b,t): return tuple(a[i]*(1-t)+b[i]*t for i in range(3))
def shell(z0,z1,w0,w1,rows=1,cols=1, material=None, lines=True):
    a,b=ring(w0,z0),ring(w1,z1)
    for k in range(8):
        n=(k+1)%8
        # broad faces receive glazing panels; narrow corners remain metallic.
        count=cols if k%2==0 else max(1,cols//5)
        for y in range(rows):
            lo=y/rows; hi=(y+1)/rows
            l0=lerp(a[k],b[k],lo); r0=lerp(a[n],b[n],lo); l1=lerp(a[k],b[k],hi); r1=lerp(a[n],b[n],hi)
            for x in range(count):
                u=x/count; v=(x+1)/count
                p=[lerp(l0,r0,u),lerp(l0,r0,v),lerp(l1,r1,v),lerp(l1,r1,u)]
                face(p, material if material is not None else (random.choices(glass,weights=[5,5,2,1])[0] if k%2==0 else frame))
                if lines and k%2==0:
                    # Facade mullions laid marginally above the glass surface.
                    # Shift outward from centre to prevent z fighting.
                    q=[(t[0]*1.0009,t[1]*1.0009,t[2]) for t in p]
                    s=.035
                    face([q[0],lerp(q[0],q[1],s),lerp(q[3],q[2],s),q[3]],frame)
                    face([q[0],q[1],lerp(q[1],q[2],.035),lerp(q[0],q[3],.035)],frame)
def cap(z,w,material): face(ring(w,z),material)
# Small immediate plinth avoids covering neighbouring OSM buildings.
shell(0,5,66,66,material=stone,lines=False); cap(5,66,stone)
shell(5,13,60,60,rows=2,cols=8); shell(13,15,61,61,material=dark,lines=False)
# The tall lower block gently tapers inward, with four corner emphasis lines.
shell(15,127,59,48,rows=18,cols=8)
shell(127,131,51,51,material=dark,lines=False)
# Eight bamboo-like outward tapering segments and horizontal setback ledges.
for i in range(8):
    z0=131+i*36.1; z1=z0+36.1
    bottom=45.5-i*.75; top=54.0-i*.75
    shell(z0,z0+2.2,bottom+1,bottom+1,material=dark,lines=False)
    shell(z0+2.2,z1-1.8,bottom,top,rows=6,cols=8)
    shell(z1-1.8,z1,top+1.0,top+1.0,material=frame,lines=False)
    cap(z1,top+1.0,dark)
# Observation crown and stepped roof, ending at approximately 449 m.
shell(419.8,429,40,40,rows=2,cols=10)
shell(429,433,42,42,material=dark,lines=False)
shell(433,443,37,33,rows=3,cols=10)
shell(443,448,31,25,material=light,lines=False); cap(448,25,light)
shell(448,454,17,13,material=dark,lines=False)
shell(454,461,11,7,material=light,lines=False)
# Faceted tapering spire reaches the published architectural height of 508 m.
shell(461,490,4.2,2.0,material=light,lines=False)
shell(490,508,2.0,.18,material=light,lines=False); cap(508,.18,light)
mesh=bpy.data.meshes.new('Taipei 101 combined facade'); mesh.from_pydata(verts,[],faces); mesh.materials.clear()
for m in materials: mesh.materials.append(m)
mesh.update()
for p,mi in zip(mesh.polygons,mids): p.material_index=mi
obj=bpy.data.objects.new('Taipei 101',mesh); bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj; obj.select_set(True)
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out=os.path.join(root,'lab','freeway','models','taipei-101.glb'); os.makedirs(os.path.dirname(out),exist_ok=True)
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_yup=True,export_apply=True)
print('MODEL_STATS vertices=%d faces=%d triangles=%d materials=%d bounds=%s size=%d' % (len(mesh.vertices),len(mesh.polygons),sum(len(p.vertices)-2 for p in mesh.polygons),len(materials),tuple(round(v,2) for v in obj.dimensions),os.path.getsize(out)))
