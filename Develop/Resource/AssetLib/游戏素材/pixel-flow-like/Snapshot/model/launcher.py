"""Run with Blender in background. Local axes are X right, -Y forward, Z up."""
from pathlib import Path
import bpy, math, base64, struct
folder = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
mats=[]
for name, rgb in [
    ('Shell',0xff961d),('Rubber',0x202340),('Glass',0x182344),
    ('Eyes',0xefffff),('Blush',0xff647f),('Trim',0xd96009),('Inset',0xffcb81)]:
    m=bpy.data.materials.new(name)
    m.diffuse_color=tuple(((rgb>>k & 255)/255)**2.2 for k in [16,8,0])+(1,)
    m.roughness=.26
    mats.append(m)

parts=[]
def piece(name,pos,size,bevel,material=0,rotation=0,segments=3):
    bpy.ops.mesh.primitive_cube_add(size=1,location=pos)
    ob=bpy.context.object
    ob.name=name
    ob.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.rotation_euler[1]=math.radians(rotation)
    ob.data.materials.append(mats[material])
    for f in ob.data.polygons:
        f.use_smooth=True
    b=ob.modifiers.new('Round edges','BEVEL')
    b.width=bevel
    b.segments=segments
    b.harden_normals=True
    w=ob.modifiers.new('Studio normals','WEIGHTED_NORMAL')
    w.weight=75
    parts.append((ob,material))
piece('Helmet',(0,0,.014),(1.13,.91,1.0),.306,segments=5)
piece('Face surround',(0,-.317,.103),(1.028,.365,.615),.181,5,segments=4)
piece('Visor',(0,-.37,.103),(.955,.34,.546),.169,2,segments=4)
for s in (-1,1):
    piece('Ear',(s*.364,-.005,.46),(.31,.42,.335),.095,0,s*12)
    piece('Ear pad',(s*.369,-.19,.501),(.166,.079,.14),.033,6,s*12,2)
    piece('Eye',(s*.18,-.542,.118),(.096,.067,.195),.033,3)
    piece('Cheek',(s*.318,-.534,.016),(.105,.042,.053),.020,4,0,2)
    piece('Arm joint',(s*.533,.01,-.086),(.199,.458,.424),.095,1,0,2)
    piece('Paw',(s*.635,-.039,-.091),(.213,.48,.4),.103,0,s*8)
    piece('Sole',(s*.304,-.035,-.455),(.351,.577,.218),.106,1)
    piece('Toecap',(s*.304,-.178,-.427),(.364,.402,.166),.079,5)
piece('Battery',(0,.454,0),(.712,.236,.624),.112,5)
piece('Power bar',(0,.577,.09),(.422,.034,.1),.015,3,0,2)
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Launcher.blend'),compress=True)

# Pack into seven bytes per vertex with 16-bit triangle indices, no runtime parser dependency.
verts={}
indices=[]
deps=bpy.context.evaluated_depsgraph_get()
def quant(coords):
    return [max(-127,min(127,round(f*127))) for f in (coords.x,coords.z,-coords.y)]
for ob,material in parts:
    eo=ob.evaluated_get(deps)
    mesh=eo.to_mesh()
    mesh.calc_loop_triangles()
    M=eo.matrix_world
    for tri in mesh.loop_triangles:
        for k in tri.loops:
            p=M @ mesh.vertices[mesh.loops[k].vertex_index].co
            n=M.to_3x3() @ mesh.corner_normals[k].vector
            key=struct.pack('<6bB',*quant(p),*quant(n),material)
            indices.append(verts.setdefault(key,len(verts)))
    eo.to_mesh_clear()
data=struct.pack('<H',len(verts))+b''.join(verts)+struct.pack('<%dH'%len(indices),*indices)
(folder/'mesh.js').write_text("export default '"+base64.b64encode(data).decode()+"'\n")
print('Launcher:',len(verts),'vertices',len(indices)//3,'triangles',len(data),'bytes')
