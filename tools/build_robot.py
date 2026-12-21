"""Model and export FLUX-09 in Blender. Run with blender -b --python tools/build_robot.py."""
import math
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0

# Enamel, joints, trim and paint share one draw call per moving piece.
BLACK = '111725'
RUBBER = '202936'
IRON = '354254'
TITANIUM = '677789'
EDGE = 'A8B4BC'
BONE = 'FFF0D3'
OXIDE = '6D1E21'
CRIMSON = 'B4251B'
RED = 'EF3B1C'
FIRE = 'FF5721'


def paint(name, metalness, roughness, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    tree = mat.node_tree
    shader = tree.nodes.get('Principled BSDF')
    colors = tree.nodes.new('ShaderNodeVertexColor')
    colors.layer_name = 'Finish'
    colors.location = (-540, 120)
    tree.links.new(colors.outputs['Color'], shader.inputs['Base Color'])
    if glow:
        shader.inputs['Emission Color'].default_value = (1, .28, .009, 1)
        shader.inputs['Emission Strength'].default_value = glow
    shader.inputs['Metallic'].default_value = metalness
    shader.inputs['Roughness'].default_value = roughness
    return mat


ARMOR = paint('Flux | ceramic racing paint', .32, .36)
CHASSIS = paint('Flux | forged alloy', .46, .39)
LEATHER = paint('Flux | impact polymer', .15, .43)
LIGHT = paint('Flux | amber emitters', 0, .25, 2.3)


def blender_point(x, y, z):
    """Use millimetres in the game frame (X right, Y up, Z toward opponent)."""
    return x / 1000, -z / 1000, y / 1000


class Part:
    """Build disconnected armor plates as one rigid, editable Blender mesh."""

    def __init__(self, name, origin, material=ARMOR):
        self.name = name
        self.origin = origin
        self.material = material
        self.vertices = []
        self.faces = []
        self.surface = []
        self.colors = []
        self.side = 1

    def points(self, coords, color):
        start = len(self.vertices)
        rgb = tuple(channel / 255 for channel in bytes.fromhex(color))
        for x, y, z in coords:
            self.vertices.append(blender_point(x*self.side, y, z))
            self.colors.append((*rgb, 1))
        return list(range(start, len(self.vertices)))

    def face(self, indices, smooth=False, lit=False):
        self.faces.append(indices if self.side == 1 else indices[::-1])
        self.surface.append((smooth, lit))

    def connect(self, rear, front, smooth=False):
        for i in range(len(rear)):
            self.face([rear[i-1], rear[i], front[i], front[i-1]], smooth)

    def loft(self, profile, color, origin=(0, 0, 0), axis='y', n=12, power=.76, smooth=True):
        """Join superellipse sections. Each row gives height, two radii and optional offset."""
        ox, oy, oz = origin
        last = None
        for height, width, depth, *offset in profile:
            ring = []
            for i in range(n):
                angle = (i+.5)*math.tau/n
                c, s = math.cos(angle), math.sin(angle)
                u = math.copysign(abs(c)**power, c)*width
                v = math.copysign(abs(s)**power, s)*depth
                shift = offset[0] if offset else 0
                if axis == 'x':
                    x, y, z = height, u, v+shift
                elif axis == 'z':
                    x, y, z = u, v+shift, height
                else:
                    x, y, z = u, height, -v+shift
                ring.append((x+ox, y+oy, z+oz))
            indices = self.points(ring, color)
            if last is None:
                self.face(indices[::-1])
            else:
                self.connect(last, indices, smooth)
            last = indices
        self.face(last)

    def plate(self, outline, plane, color, thickness=0, bevel=0, axis='z', lit=False):
        """Project an armor polygon on a sloped surface and bevel its front perimeter."""
        z, slope_x, slope_y = plane if isinstance(plane, tuple) else (plane, 0, 0)
        area = sum(outline[i-1][0]*y-outline[i-1][1]*x for i, (x, y) in enumerate(outline))
        if area < 0:
            outline = outline[::-1]
        cx = sum(x for x, y in outline)/len(outline)
        cy = sum(y for x, y in outline)/len(outline)
        rx = max(abs(x-cx) for x, y in outline)
        ry = max(abs(y-cy) for x, y in outline)

        def ring(offset, inset):
            coords = []
            for px, py in outline:
                x = px+(cx-px)*inset/rx
                y = py+(cy-py)*inset/ry
                w = z+x*slope_x+y*slope_y-offset
                coords.append((w, x, y) if axis == 'x' else (x, y, w))
            return self.points(coords, color)

        if thickness:
            base = ring(thickness, 0)
            self.face(base[::-1])
            edge = ring(bevel, 0)
            self.connect(base, edge)
        if bevel:
            front = ring(0, bevel)
            self.connect(edge, front)
        else:
            front = edge if thickness else ring(0, 0)
        self.face(front, lit=lit)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name + ' | panels')
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.materials.append(self.material)
        if any(lit for _, lit in self.surface):
            mesh.materials.append(LIGHT)
        for face, (smooth, lit) in zip(mesh.polygons, self.surface):
            face.use_smooth = smooth
            face.material_index = int(lit)
        colors = mesh.color_attributes.new(name='Finish', type='BYTE_COLOR', domain='POINT')
        for attr, rgba in zip(colors.data, self.colors):
            attr.color_srgb = rgba
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = blender_point(*self.origin)
        return obj


def helmet():
    head = Part('Head', (0, 1730, 0))
    # Padded crown over a graphite face and articulated titanium jaw.
    head.loft([(-139,83,71,38),(-95,133,123,16),(-20,154,144,4),(72,152,138),
               (123,111,110)], RUBBER, n=16)
    head.loft([(32,166,160),(84,159,158,-3),(132,129,127,-4),
               (155,86,94,-7),(161,58,61,-10)], RED, n=16, power=.65)
    head.plate([(-77,-133),(-99,-88),(-75,-44),(75,-44),(99,-88),
                (77,-133),(43,-154),(-43,-154)], (179,0,.24), TITANIUM, 48, 8)
    head.plate([(-73,-85),(-52,-56),(52,-56),(73,-85),(47,-123),
                (-47,-123)], (183,0,.24), BLACK, 8, 3)
    for x in [-36,-18,0,18,36]:
        head.plate([(x-6,-72),(x+6,-72),(x+5,-111),(x-5,-111)],
                   (185,0,.24), IRON)
    for side in [-1, 1]:
        head.side = side
        # Swept wraparound visor and recessed pair of tapered amber lenses.
        head.plate([(0,46),(127,79),(151,41),(131,-28),(65,-65),(0,-48)],
                   (178,-.30,0), BLACK, 39, 4)
        head.plate([(4,11),(39,15),(131,44),(125,14),(81,-19),(21,-17)],
                   (181,-.30,0), OXIDE)
        head.plate([(8,7),(52,15),(126,38),(116,16),(81,-10),(29,-11)],
                   (183,-.30,0), BONE, lit=True)
        # A hard brow creates the expression even when the eyes are foreshortened.
        head.plate([(0,16),(0,76),(67,116),(129,93),(158,54),(137,43)],
                   (201,-.32,-.20), RED, 53, 6)
        head.plate([(92,55),(133,67),(120,78),(91,69)],
                   (203,-.32,-.20), BONE)
        head.plate([(70,50),(81,53),(80,68),(68,65)],
                   (203,-.32,-.20), OXIDE)
        head.plate([(67,-60),(135,9),(157,3),(137,-84),(92,-124),(73,-105)],
                   (205,-.42,.10), CRIMSON, 41, 7)
        head.plate([(106,-49),(143,-12),(133,-53),(104,-83)],
                   (207,-.42,.10), IRON)
        head.plate([(112,-54),(137,-30),(133,-42),(112,-65)],
                   (208,-.42,.10), TITANIUM)
        head.plate([(24,-31),(81,-29),(61,-46),(29,-45)],
                   (182,-.30,0), TITANIUM)
        head.loft([(132,67,67),(168,69,69),(181,56,56)], BLACK,
                  (0,0,-17), 'x', n=12, power=1)
        head.loft([(176,51,51),(188,48,48),(192,36,36)], TITANIUM,
                  (0,0,-17), 'x', n=12, power=1)
        head.loft([(190,29,29),(195,25,25)], RUBBER,
                  (0,0,-17), 'x', n=8, power=1, smooth=False)
        head.plate([(-14,-29),(14,-29),(14,-5),(-14,-5)], 196, BONE, axis='x', lit=True)
    head.side = 1
    head.plate([(-19,11),(0,25),(19,11),(15,-54),(0,-69),(-15,-54)],
               199, IRON, 38, 6)
    head.plate([(-9,24),(9,24),(17,72),(0,82),(-17,72)], (201,0,-.20), CRIMSON, 25, 3)
    return head


def racing_number(body):
    """A slanted, segmented 09 emblem on the chest bib."""
    segments = [
        [(8,0),(31,0),(36,5),(30,11),(7,11),(2,6)],
        [(1,8),(11,16),(11,37),(6,41),(1,36)],
        [(37,8),(27,16),(27,37),(32,41),(37,36)],
        [(7,37),(30,37),(35,42),(30,47),(7,47),(2,42)],
        [(1,46),(6,43),(11,48),(11,69),(1,76)],
        [(37,46),(32,43),(27,48),(27,69),(37,76)],
        [(7,72),(30,72),(36,78),(31,83),(7,83),(2,78)],
    ]
    for cx, omit in [(-23,3),(23,4)]:
        for i, segment in enumerate(segments):
            if i != omit:
                body.plate([(cx+x-19+(42-y)*.15, 97-y) for x,y in segment],
                           (256,0,.015), BONE)


def torso():
    body = Part('Torso', (0,1360,0))
    body.loft([(-349,181,121),(-179,150,119),(-77,213,142),
               (56,324,169),(126,339,159),(188,215,122)], BLACK)
    body.loft([(168,119,112),(206,128,116),(240,85,85),(270,79,81)],
              TITANIUM, n=12)
    body.loft([(-389,211,139),(-364,246,168),(-305,245,165),
               (-277,190,132)], RUBBER, power=.50)
    body.plate([(-83,-291),(83,-291),(94,-325),(62,-369),(-62,-369),(-94,-325)],
               179, TITANIUM, 32, 9)
    body.plate([(-52,-302),(52,-302),(74,-324),(44,-351),(-44,-351),(-74,-324)],
               181, BLACK)
    body.plate([(-35,-317),(35,-317),(26,-332),(-26,-332)], 182, BONE, lit=True)
    for i in range(3):
        y = -106-i*54
        width = 145-i*12
        body.plate([(-width,y),(width,y),(width-15,y-39),(0,y-61),(-width+15,y-39)],
                   (198-i*6,0,.12), IRON, 60, 7)

    for side in [-1,1]:
        body.side=side
        body.loft([(192,82,84),(272,127,127),(330,112,117),(386,73,84)],
                  IRON, (0,106,0), 'x')
        body.plate([(93,147),(143,220),(258,195),(326,138),(314,62),(114,56)],
                   (157,-.21,.08), TITANIUM, 158, 11)
        body.plate([(31,100),(103,181),(284,158),(334,99),(298,2),
                    (166,-63),(42,-72)], (258,-.32,.01), RED, 115, 14)
        body.plate([(82,132),(117,167),(279,145),(306,113),(227,124)],
                   (261,-.32,.01), FIRE)
        body.plate([(109,18),(305,72),(290,18),(158,-44),(92,-57)],
                   (261,-.32,.01), CRIMSON)
        for i in range(3):
            x=186+i*26
            body.plate([(x,56+i*7),(x+14,59+i*7),(x+27,96+i*7),(x+13,94+i*7)],
                       (262,-.32,.01), BONE if i==0 else OXIDE)
        body.plate([(117,-67),(271,-18),(217,-107),(127,-142),(74,-103)],
                   (226,-.26,.10), CRIMSON, 91, 9)
        for i in range(3):
            x,y = 154-i*11,-131-i*46
            body.plate([(x,y),(x+74,y+31),(x+56,y-11),(x-11,y-35)],
                       (198,-.32,.02), TITANIUM, 55, 5)
        body.plate([(115,-289),(223,-297),(245,-331),(206,-379),(104,-359)],
                   (233,-.38,.02), CRIMSON, 80, 8)
        # Twin exhaust fins on the back.
        body.loft([(-102,48,47),(97,69,71),(163,54,58),(183,44,44)], IRON,
                  (158,0,-125), n=8, smooth=False)

    body.side=1
    body.plate([(-162,158),(0,176),(162,158),(115,94),(0,72),(-115,94)],
               (223,0,-.27), IRON, 69, 8)
    body.plate([(-80,117),(0,142),(80,117),(78,-6),(0,-108),(-78,-6)],
               (252,0,.015), RUBBER, 90, 7)
    body.plate([(-60,108),(0,127),(60,108),(54,-2),(0,-51),(-54,-2)],
               (254,0,.015), BLACK)
    racing_number(body)
    for side in (-1,1):
        body.side=side
        body.plate([(2,-68),(60,-4),(46,-38),(2,-85)],(255,0,.015),BONE,lit=True)
    return body


def arms(side, suffix):
    arm=Part('Upper'+suffix, (side*365,1470,0))
    arm.side=side
    arm.loft([(-384,60,61),(-354,73,73),(-70,76,79),(17,104,107)], RUBBER, n=10)
    arm.loft([(-311,76,75),(-300,89,91),(-199,96,97),(-154,88,91),(-131,76,81)],
             TITANIUM, n=10)
    arm.loft([(-301,81,84),(-294,92,94),(-270,92,96),(-264,88,91)], BLACK, n=10)
    arm.loft([(-250,91,94),(-224,100,104),(-170,100,101),(-153,86,91)], IRON, n=10)
    arm.loft([(-157,92,100),(-120,123,124),(-60,141,140),(46,146,148),(124,99,109)],
             BLACK, n=12)
    arm.loft([(-94,141,144),(-73,167,160),(38,179,174),
              (110,158,148),(154,111,105),(167,51,63)], RED, n=12, power=.72)
    arm.loft([(-80,150,151),(-65,171,165),(-42,176,171)], CRIMSON, n=12)
    arm.loft([(-36,174,169),(-30,177,172),(-11,179,174),(-5,176,172)], BONE, n=12)
    # Wheel hubs on the outside of each shoulder.
    for start,radius,mat in [(156,88,OXIDE),(166,77,RUBBER),(174,55,TITANIUM),(186,35,BLACK)]:
        arm.loft([(start,radius,radius),(start+13,radius*.86,radius*.86)],
                 mat,(0,42,0),'x',n=10,power=1,smooth=False)

    fore=Part('Fore'+suffix,(side*365,1170,25),CHASSIS)
    fore.side=side
    fore.loft([(-381,61,61),(-344,69,72),(-93,74,83),(-25,99,100),
               (29,94,91),(69,51,48)], BLACK, n=10)
    fore.loft([(-330,78,78),(-313,101,99),(-289,112,111),
               (-151,111,121),(-93,91,102),(-70,78,81)], RED,n=10)
    fore.loft([(-346,83,87),(-328,96,97),(-303,100,112)], IRON,n=10)
    fore.loft([(-292,114,113),(-282,117,117),(-262,117,117),(-251,112,112)],
              RUBBER,n=10)
    fore.loft([(-256,115,116),(-244,115,116)],BONE,n=10)
    for start,radius,mat in [(65,92,TITANIUM),(88,67,RUBBER),(99,41,IRON)]:
        fore.loft([(start,radius,radius),(start+17,radius*.85,radius*.85)],
                  mat,(0,0,0),'x',n=10,power=1,smooth=False)
    return arm,fore


def fist(side,suffix):
    fist=Part('Fist'+suffix,(side*255,1510,390), LEATHER)
    fist.side=side
    # Broad, domed impact leather, contrast welt, layered wrist seal and thumb.
    fist.loft([(-158,66,68,-20),(-126,94,83,-18),(-73,109,103,-11),
               (55,129,116),(110,106,77)], RUBBER,axis='z',n=12)
    fist.loft([(-148,86,83,-16),(-131,103,91,-18),(-92,110,98,-14),
               (-78,99,88,-10)], CRIMSON,axis='z',n=12)
    fist.loft([(-98,112,102,-14),(-86,114,105,-12),(-72,110,103,-10)],
               IRON,axis='z',n=12)
    fist.loft([(-79,106,102,-6),(-68,121,115,-1),(-2,133,131,5),
               (61,132,124,12),(112,111,96,21),(139,69,54,23)],
              CRIMSON,axis='z',n=16,power=.68)
    fist.loft([(-37,133,125,6),(-28,139,134,7),(-11,140,135,8),(-6,132,129,9)],
              BONE,axis='z',n=16,power=.68)
    fist.loft([(-10,138,133,8),(22,141,135,9),(72,135,127,12),
               (107,122,112,13),(131,92,85,14),(142,54,51,16)],
              RED,axis='z',n=16,power=.68)
    # Low faceted shields laminated into the leather.
    fist.plate([(-104,37),(-73,102),(66,109),(105,75),(112,17),
               (85,-37),(-79,-46),(-107,-12)], 143, OXIDE,47,8)
    fist.plate([(-96,41),(-67,91),(63,99),(95,64),(101,17),
               (77,-27),(-73,-33),(-97,-6)],147,BLACK,14,6)
    for i in range(4):
        x=-87+i*44
        y=-8+min(i,3-i)*10
        fist.plate([(x,y+50),(x+10,y+79),(x+28,y+81),(x+38,y+55),
                    (x+38,y+5),(x+27,y-11),(x+8,y-9),(x,y+11)],
                   155,IRON,13,4)
        fist.plate([(x+7,y+54),(x+13,y+70),(x+27,y+71),(x+31,y+54),
                    (x+31,y+21),(x+7,y+19)], 156, RUBBER)
        fist.plate([(x+7,y+10),(x+30,y+12),(x+26,y+3),(x+10,y+1)],
                   157,RED)
    fist.plate([(-48,-52),(6,-68),(74,-49),(63,-67),(7,-86),(-41,-71)],
               (175,0,.62),BONE)
    fist.loft([(-83,28,24),(-54,47,41),(33,51,61),(90,39,51),
               (113,24,32)], BLACK,(-101,-48,0),'z',n=10)
    fist.loft([(-29,48,47),(24,55,61),(65,51,65),(94,44,49),
               (112,29,36)], CRIMSON,(-103,-49,0),'z',n=10)
    return fist


def legs(side,suffix):
    thigh=Part('Thigh'+suffix,(side*190,990,0),CHASSIS)
    thigh.side=side
    thigh.loft([(-436,66,69),(-303,81,93),(-150,109,121),(-39,112,118),
                (30,71,76)],BLACK,n=10)
    thigh.loft([(-319,81,93),(-281,98,109),(-143,119,133),(-103,118,131),
                (-61,102,113)],IRON,n=10)
    thigh.plate([(-94,-106),(-48,-61),(78,-100),(107,-164),(54,-282),
                 (-58,-255)], (158,0,.12),CRIMSON,62,10)
    thigh.loft([(-368,81,80),(-344,87,86),(-331,83,81)],TITANIUM,n=10)
    shin=Part('Shin'+suffix,(side*220,530,0),CHASSIS)
    shin.side=side
    shin.loft([(-468,52,62),(-417,58,69),(-248,79,81),(-143,88,109),
               (-82,83,99)], BLACK,n=10)
    shin.loft([(-356,75,77),(-320,82,89),(-138,99,115),(-93,92,102)],
              TITANIUM,n=10)
    shin.loft([(-96,69,76),(-45,102,115),(48,108,114),(91,77,73)],
              RUBBER,n=10)
    shin.plate([(-103,24),(-71,85),(63,89),(99,28),(76,-55),
                (0,-98),(-72,-63)],136,RED,81,11)
    shin.plate([(-79,17),(-58,62),(55,66),(77,19),(62,-21),
                (0,-48),(-67,-18)],139,CRIMSON,6,4)
    shin.plate([(-60,-118),(0,-141),(59,-115),(35,-304),
                (0,-340),(-43,-310)],(140,0,.12),IRON,48,9)
    shin.plate([(-36,-151),(1,-167),(35,-145),(30,-172),
                (0,-189),(-32,-176)],(143,0,.12),BONE)
    foot=Part('Foot'+suffix,(side*245,87,80*side),LEATHER)
    foot.side=side
    foot.loft([(-87,114,182,57),(-76,125,192,57),(-49,125,192,57),
               (-36,118,180,57)],BLACK,n=10,power=.44)
    foot.loft([(-49,119,183,57),(-8,119,178,57),(7,101,166,57),
               (61,88,109,5),(111,76,85)],RUBBER,n=10,power=.44)
    foot.loft([(-47,115,82),(-18,121,85),(4,113,81),(22,95,74)],
              CRIMSON,(0,0,159),n=10,power=.44)
    return thigh,shin,foot


def set_guard_pose(side, suffix):
    """Match the neutral fight stance on opening the Blender source."""
    shoulder = Vector(blender_point(side*365, 1470, 0))
    elbow = Vector(blender_point(side*436, 1250, 199))
    hand = Vector(blender_point(side*250, 1510, 390))
    down = Vector((0, 0, -1))
    for segment, pivot, end in [('Upper', shoulder, elbow), ('Fore', elbow, hand)]:
        obj = bpy.data.objects[segment + suffix]
        obj.location = pivot
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = down.rotation_difference((end-pivot).normalized())
    glove = bpy.data.objects['Fist' + suffix]
    glove.location = hand
    glove.rotation_euler = (-.16, -side*.16, side*.19)


torso().finish()
helmet().finish()
for side, suffix in [(-1,'L'), (1,'R')]:
    for piece in (*arms(side, suffix), fist(side, suffix), *legs(side, suffix)):
        piece.finish()
    set_guard_pose(side, suffix)

for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        view = area.spaces.active
        view.shading.color_type = 'VERTEX'
        view.region_3d.view_distance = 3.5
        view.region_3d.view_location = (0, 0, 1)
        view.region_3d.view_rotation = Vector((-.26,1,-.14)).to_track_quat('-Z','Y')

print('FLUX-09 triangles:', sum(len(mesh.loop_triangles) for mesh in bpy.data.meshes))
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'assets' / 'flux-09.blend'), compress=True)
bpy.ops.export_scene.gltf(
    filepath=str(ROOT / 'assets' / 'flux-09.glb'),
    export_format='GLB', export_vertex_color='ACTIVE', export_all_vertex_colors=False
)

