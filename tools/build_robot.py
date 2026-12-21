"""Build the original Flux-09 boxer and export its rigid animation parts."""
import math
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def material(name, color, metal=0, emission=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = .34
    shader.inputs['Emission Color'].default_value = (*color, 1)
    shader.inputs['Emission Strength'].default_value = emission
    return mat

red = material('Vermilion ceramic', (.68, .065, .025), .32)
dark = material('Graphite chassis', (.038, .052, .075), .48)
steel = material('Machined titanium', (.29, .37, .43), .56)
light = material('Amber circuitry', (1, .34, .04), 0, 2)
position = (0, 0, 0)

def part(name, x, z):
    global position
    position = (x, 0, z)
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = position
    return obj

def box(parent, name, x, z, y, width, height, depth, mat, bevel=.025, tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.name = name
    obj.parent = parent
    obj.location = (x, -y, z)
    obj.dimensions = (width, depth, height)
    obj.rotation_euler.y = tilt
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = obj.modifiers.new('Machined edges', 'BEVEL')
    mod.width = bevel
    mod.segments = 2
    obj.modifiers.new('Panel normals', 'WEIGHTED_NORMAL')
    obj.data.materials.append(mat)

body = part('Torso', 0, 1.36)
box(body,'Chest chassis',0,.025,0,.68,.4,.33,dark,.075)
box(body,'Abdominal spine',0,-.235,0,.33,.28,.245,steel,.04)
box(body,'Belt housing',0,-.34,0,.48,.18,.27,dark,.045)
for side in (-1,1):
    box(body,'Angled chest plate',side*.169,.045,.139,.333,.34,.135,red,.049,side*.12)
    box(body,'Shoulder yoke',side*.306,.155,0,.19,.15,.31,steel,.032)
    for index in range(3):
        box(body,'Cooling vent',side*.13,-.17-index*.048,.131,.19,.018,.03,dark,.006)
box(body,'Central reactor',0,.025,.216,.089,.14,.034,light,.018)
box(body,'Neck mount',0,.25,0,.19,.13,.19,steel,.026)

head = part('Head',0,1.78)
box(head,'Helmet',0,0,0,.355,.296,.29,red,.064)
box(head,'Visor socket',0,.014,.142,.326,.111,.075,dark,.027)
box(head,'Visor',0,.025,.18,.265,.026,.014,light,.007)
box(head,'Jaw',0,-.095,.115,.23,.08,.115,steel,.024)
for side in (-1,1):
    box(head,'Temple receiver',side*.177,0,0,.075,.15,.16,dark,.024)
    box(head,'Temple status light',side*.211,.012,.015,.01,.058,.06,light,.004)

for side, suffix in ((-1,'L'),(1,'R')):
    upper = part('Upper'+suffix, side*.47, 1.46)
    box(upper,'Shoulder armor',0,0,0,.255,.24,.26,red,.052)
    box(upper,'Bicep actuator',0,-.17,0,.155,.30,.17,dark,.04)
    box(upper,'Bicep plate',0,-.17,.071,.115,.21,.044,steel,.016)
    fore = part('Fore'+suffix, side*.82, 1.45)
    box(fore,'Elbow bearing',0,0,0,.175,.14,.18,steel,.035)
    box(fore,'Forearm armor',0,-.151,0,.197,.28,.213,red,.044)
    box(fore,'Forearm stripe',0,-.16,.101,.084,.15,.017,light,.006)
    glove = part('Fist'+suffix,side*1.07,1.4)
    box(glove,'Knuckle shell',0,0,0,.255,.235,.27,red,.058)
    box(glove,'Impact pad',0,.013,.115,.216,.154,.067,dark,.031)
    for index in (-1,0,1):
        box(glove,'Knuckle guard',index*.063,.021,.151,.052,.09,.023,steel,.009)
    box(glove,'Thumb',-side*.107,-.045,.028,.088,.13,.125,dark,.028)
    thigh = part('Thigh'+suffix, side*.20, .98)
    box(thigh,'Hip bearing',0,0,0,.207,.17,.206,steel,.035)
    box(thigh,'Thigh plate',0,-.181,0,.207,.34,.211,red,.045)
    shin = part('Shin'+suffix,side*.22,.51)
    box(shin,'Knee cap',0,0,.053,.191,.163,.171,dark,.036)
    box(shin,'Shin plate',0,-.177,0,.171,.33,.195,steel,.035)
    box(shin,'Shin stripe',0,-.135,.097,.062,.166,.017,red,.009)
    foot = part('Foot'+suffix,side*.23,.1)
    box(foot,'Boot',0,-.006,.059,.242,.17,.343,dark,.036)
    box(foot,'Toe cap',0,.015,.183,.194,.106,.109,red,.022)

bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'assets' / 'flux-09.blend'))
bpy.ops.export_scene.gltf(filepath=str(ROOT / 'assets' / 'flux-09.glb'), export_format='GLB')

