"""Original, lightweight 85 Sky Tower interpretation, in metres.

Run with Blender: blender -b --python scripts/blender-85-sky-tower.py
Dimensions other than height are visual approximations, not survey measurements.
Blender axes are X east, Y north, Z up; glTF export converts to Y up.
Sources: https://www.skyscrapercenter.com/building/id/338
https://commons.wikimedia.org/wiki/File:Kaohsiung_85_Sky_Tower_01.jpg
"""
import bpy
import math
import os

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.context.scene.unit_settings.system = 'METRIC'

materials = {}
for name, color, metallic, roughness in [
    ('Dark teal curtain wall', (0.085, 0.145, 0.148, 1), .22, .35),
    ('Glass highlights', (0.14, 0.22, 0.22, 1), .24, .30),
    ('Bronze stone cladding', (0.29, 0.20, 0.15, 1), .19, .5),
    ('Metal mullions', (0.27, 0.18, 0.15, 1), .23, .42),
    ('Roof trim', (0.31, 0.25, 0.21, 1), .24, .44),
]:
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color
    mat.use_nodes = True
    p = mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = color
    p.inputs['Metallic'].default_value = metallic
    p.inputs['Roughness'].default_value = roughness
    materials[name] = mat

# Each material gets one mesh; quads keep draw calls and export size modest.
parts = {name: [[], []] for name in materials}
def quad(material, a, b, c, d):
    verts, faces = parts[material]
    n = len(verts)
    verts.extend((a,b,c,d))
    faces.append((n,n+1,n+2,n+3))

def box(x0,x1,y0,y1,z0,z1, material, grid=True):
    # Winding points outward, including the ground-facing underside.
    quad(material,(x0,y0,z0),(x0,y1,z0),(x1,y1,z0),(x1,y0,z0))
    quad(material,(x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1))
    quad(material,(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1))
    quad(material,(x1,y1,z0),(x0,y1,z0),(x0,y1,z1),(x1,y1,z1))
    quad(material,(x0,y1,z0),(x0,y0,z0),(x0,y0,z1),(x0,y1,z1))
    quad(material,(x1,y0,z0),(x1,y1,z0),(x1,y1,z1),(x1,y0,z1))
    if not grid: return
    # Fine surface lines, offset so the grid survives rasterization without z-fighting.
    line = 'Metal mullions'; eps=.16
    z = math.ceil(z0 / 4.2) * 4.2
    while z < z1-.5:
        h=.20
        for y, flip in ((y0-eps,True),(y1+eps,False)):
            a,b=(x0,x1) if flip else (x1,x0)
            quad(line,(a,y,z),(b,y,z),(b,y,z+h),(a,y,z+h))
        for x, flip in ((x0-eps,False),(x1+eps,True)):
            a,b=(y0,y1) if flip else (y1,y0)
            quad(line,(x,a,z),(x,b,z),(x,b,z+h),(x,a,z+h))
        z += 4.2
    for i in range(1, max(2,round((x1-x0)/4))):
        x=x0+(x1-x0)*i/max(2,round((x1-x0)/4))
        for y, flip in ((y0-eps,True),(y1+eps,False)):
            a,b=(x-.09,x+.09) if flip else (x+.09,x-.09)
            quad(line,(a,y,z0),(b,y,z0),(b,y,z1),(a,y,z1))
    for i in range(1, max(2,round((y1-y0)/4))):
        y=y0+(y1-y0)*i/max(2,round((y1-y0)/4))
        for x, flip in ((x0-eps,False),(x1+eps,True)):
            a,b=(y-.09,y+.09) if flip else (y+.09,y-.09)
            quad(line,(x,a,z0),(x,b,z0),(x,b,z1),(x,a,z1))

# Approximated 120 m x 72 m footprint; a low plinth does not fill the void.
box(-60,60,-36,36,0,10,'Bronze stone cladding')
box(-55,-18,-27,27,10,170,'Dark teal curtain wall')
box(18,55,-27,27,10,170,'Dark teal curtain wall')
# Wings step inward/up in several terraces, leaving the large open aperture.
for sign in (-1,1):
    for lo,hi,z0,z1 in [(19,50,170,183),(19,45,183,195),(19,39,195,207)]:
        x0,x1=sorted((sign*lo,sign*hi))
        box(x0,x1,-25,25,z0,z1,'Dark teal curtain wall')
        box(x0-.5,x1+.5,-25.5,25.5,z1-1,z1,'Roof trim',False)
    x0,x1=sorted((sign*48,sign*55))
    box(x0,x1,-29,29,10,170,'Bronze stone cladding',False)

# The connecting main shaft bridges the aperture at 122 m.
box(-24,24,-25,25,122,306,'Dark teal curtain wall')
box(-21,21,-22,22,306,324,'Glass highlights')
box(-24,24,-25,25,322,326,'Roof trim',False)
box(-18,18,-19,19,326,336,'Dark teal curtain wall')
box(-20,20,-21,21,335,338,'Roof trim',False)
box(-13,13,-14,14,338,344,'Bronze stone cladding',False)
box(-9,9,-10,10,344,347.5,'Roof trim',False)
# The published 347.5 m architectural height excludes this 30.5 m antenna.
box(-.65,.65,-.65,.65,347.5,378,'Roof trim',False)

for name, (verts, faces) in parts.items():
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj=bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(materials[name])

out = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'lab', 'freeway', 'models', '85-sky-tower.glb'))
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True)
triangles=sum(len(obj.data.polygons)*2 for obj in bpy.context.scene.objects if obj.type == 'MESH')
print('MODEL_CHECK footprint_approx=120x72m architectural_roof=347.5m tip=378m triangles=%d bytes=%d' % (triangles, os.path.getsize(out)))
