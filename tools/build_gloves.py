"""Build the padded Steel Fists gloves. Run with Blender 4.5 in background mode."""

from math import cos, sin, pi, sqrt
from pathlib import Path
from random import Random

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0

# Coordinates in the hand's frame, in millimetres. The fist points toward -Z.
# Convert to Blender's Z-up convention before exporting with glTF Y-up.
INK = '081427'
NAVY = '132946'
EDGE = '284968'
RUBBER = '060f1d'
AQUA = '00cde2'
ICE = '59fcff'
TEAL = '008eac'
DEEP = '005171'
BONE = 'd5edee'
STEEL = '658ca5'


def linear(colour):
    return [(int(colour[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)]


def material(name, metal, roughness, embossed=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    nodes = mat.node_tree.nodes
    shader = nodes.get('Principled BSDF')
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = roughness
    colour = nodes.new('ShaderNodeVertexColor')
    colour.layer_name = 'Dye'
    colour.location = (-600, 280)
    mat.node_tree.links.new(colour.outputs['Color'], shader.inputs['Base Color'])

    if embossed:
        # Small, shared, tileable leather grain. Keep the surface detail out
        # of the silhouette and use a single normal map for both gloves.
        rng = Random(374)
        n = 96
        heights = [rng.random() for _ in range(n * n)]
        pixels = []
        for y in range(n):
            for x in range(n):
                dx = heights[y*n + (x-1) % n] - heights[y*n + (x+1) % n]
                dy = heights[((y-1) % n)*n + x] - heights[((y+1) % n)*n + x]
                normal = Vector((dx*.21, dy*.21, 1)).normalized()
                pixels += [.5 + .5*v for v in normal] + [1.]
        grain = bpy.data.images.new('Micrograin', n, n, alpha=False)
        grain.colorspace_settings.name = 'Non-Color'
        grain.pixels.foreach_set(pixels)
        grain.pack()
        sample = nodes.new('ShaderNodeTexImage')
        sample.image = grain
        sample.location = (-900, -60)
        bump = nodes.new('ShaderNodeNormalMap')
        bump.location = (-530, -60)
        mat.node_tree.links.new(sample.outputs['Color'], bump.inputs['Color'])
        mat.node_tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return mat


leather = material('Embossed polyurethane', .10, .43, True)
trim = material('Anodized trim', .34, .34)
led = material('Coolant light', .03, .36)
led_shader = led.node_tree.nodes.get('Principled BSDF')
led_shader.inputs['Emission Color'].default_value = (*linear(ICE), 1)
led_shader.inputs['Emission Strength'].default_value = .92


class Batch:
    """A mesh with a single PBR material and per-corner panel colours."""

    def __init__(self, name, mat):
        self.name = name
        self.mat = mat
        self.vertices = []
        self.faces = []
        self.colours = []
        self.uvs = []

    def ring(self, points):
        first = len(self.vertices)
        self.vertices.extend(points)
        return list(range(first, len(self.vertices)))

    def face(self, indices, colour, uvs=None):
        self.faces.append(indices)
        self.colours.append(linear(colour))
        self.uvs.append(uvs)

    def loft(self, rings, colours, cap=False):
        rows = [self.ring(row) for row in rings]
        count = len(rows[0])
        for j, (a, b) in enumerate(zip(rows, rows[1:])):
            for k in range(count):
                l = (k + 1) % count
                dye = colours(j, k) if callable(colours) else colours[j]
                u, v = k * 4 / count, j * .125
                u2, v2 = (k + 1) * 4 / count, (j + 1) * .125
                self.face([a[k], b[k], b[l], a[l]], dye,
                          [(u, v), (u, v2), (u2, v2), (u2, v)])
        if cap:
            first = colours(0, 0) if callable(colours) else colours[0]
            last = colours(len(rows)-2, 0) if callable(colours) else colours[-1]
            self.face(rows[0], first)
            self.face(rows[-1][::-1], last)

    def build(self, parent, side, sign):
        label = self.name + side
        mesh = bpy.data.meshes.new(label)
        points = [(sign*x*.001, -z*.001, y*.001) for x, y, z in self.vertices]
        faces = self.faces if sign == 1 else [face[::-1] for face in self.faces]
        mesh.from_pydata(points, [], faces)
        mesh.update()
        dye = mesh.color_attributes.new(name='Dye', type='BYTE_COLOR', domain='CORNER')
        uv = mesh.uv_layers.new(name='Grain') if self.mat == leather else None
        for face in mesh.polygons:
            face.use_smooth = len(face.vertices) <= 4
            coords = self.uvs[face.index]
            if sign == -1 and coords:
                coords = coords[::-1]
            for i, loop in enumerate(face.loop_indices):
                dye.data[loop].color = (*self.colours[face.index], 1.)
                if uv:
                    if coords:
                        uv.data[loop].uv = coords[i]
                    else:
                        point = mesh.vertices[mesh.loops[loop].vertex_index].co
                        uv.data[loop].uv = (point.x * 5, point.z * 5)
        obj = bpy.data.objects.new(label, mesh)
        parent.users_collection[0].objects.link(obj)
        obj.parent = parent
        mesh.materials.append(self.mat)
        mesh.calc_loop_triangles()
        print(f'{label}: {len(mesh.loop_triangles)} triangles')


shell = Batch('ImpactShell', leather)
hardware = Batch('Wrist', trim)
lights = Batch('LightPipes', led)


def ring(count, fn):
    return [fn(k * 2*pi/count) for k in range(count)]


# Lower semicircle wraps into a tucked palm. The inner edge is sculpted
# inward where the thumb joins the glove, while the crown stays full.
def crown(z, relief, theta):
    lateral = sin(theta)
    top = cos(theta)
    fold = max(0., (z + 65) / 185)
    z += min(1., (148-abs(z))/45) * (12*abs(lateral) - 8*top)
    radius = sqrt(max(1, 148**2 - z**2)) - relief
    thumb_well = min(1, max(0, (z+80)/48)) * max(lateral, 0)**3
    thumb_well *= min(1, max(0, (.54-top)/.45))
    x = radius * lateral * (1-.07*fold-.34*thumb_well)
    y = radius * top * (1-.04*fold-.18*max(-top, 0)**2*fold)
    return Vector((x, y, z))


profiles = [
    (-147.95, 0), (-141, 0), (-120, 0), (-91, 0),
    (-63, 0), (-57, 2), (-54, 5), (-51, 1.3), (-44, .3),
    (-20, 0), (10, 0), (41, 0), (59, 0), (64, 1.5),
    (67, 5), (70, 2), (78, 1), (93, 0), (115, 1), (128, 3),
]
panels = [ring(20, lambda theta: crown(z, h, theta)) for z, h in profiles]


def panel_colour(row, k):
    side = min(k, 19-k)
    if row in (5, 6, 13, 14):
        return RUBBER
    if side >= 6:
        return (EDGE if side == 6 else INK) if row < 12 else RUBBER
    if side == 5:
        return INK if row > 3 else DEEP
    if row < 5:
        return TEAL if side > 3 else AQUA
    if row > 14:
        return DEEP if row < 17 else NAVY
    if k == 4 and row >= 5:
        return INK
    if side == 4:
        return AQUA if row < 12 else TEAL
    if side == 3:
        return TEAL
    return NAVY if side < 2 else INK


shell.loft(panels, panel_colour, cap=True)


def raised(theta_index, z, depth):
    """Sample the stitched shell at a longitude for conforming inlays."""
    theta = theta_index*2*pi/20
    point = crown(z, 0, theta)
    return point + point.normalized()*depth


# Two chevrons across the dorsal pad; one ivory racing stripe, one cyan.
for z, width, dye in [(-28, 14, BONE), (2, 7, ICE)]:
    previous = None
    for i in range(-3, 4):
        edge = z + abs(i)*12
        current = hardware.ring([raised(i, edge, 1.3), raised(i, edge+width, 1.3)])
        if previous:
            hardware.face([previous[0], previous[1], current[1], current[0]], dye)
        previous = current

# Paired welt stitches on the central impact panel.
for side in (-1, 1):
    for i in range(9):
        z = -42 + i*11
        corners = [raised(side*2+offset, z+dz, .8)
                   for offset, dz in [(-.028, 0), (-.028, 6), (.028, 6), (.028, 0)]]
        hardware.face(hardware.ring(corners), STEEL)

# Cupped segmented thumb with a stitched binding tucked into the palm.
thumb = [
    (-77, 87, -7, 15, 23), (-61, 94, -6, 31, 39),
    (-31, 98, -7, 43, 49), (-10, 99, -9, 44, 50),
    (1, 99, -11, 44, 50), (4, 99, -11, 39, 45),
    (7, 99, -11, 44, 50), (20, 97, -11, 44, 49),
    (45, 92, -13, 43, 47), (68, 83, -15, 42, 43),
    (90, 71, -16, 37, 41), (111, 57, -17, 26, 33),
    (132, 42, -17, 12, 16),
]


def thumb_colour(row, k):
    if row in (4, 5):
        return RUBBER
    if row < 4:
        return DEEP if 3 <= k <= 6 else TEAL
    if k == 1:
        return BONE if 6 <= row <= 9 else AQUA
    if k == 2 and row >= 6:
        return DEEP
    return NAVY if k <= 4 else INK


shell.loft([ring(12, lambda t: (cx+rx*sin(t), cy+ry*cos(t), z))
            for z, cx, cy, rx, ry in thumb], thumb_colour, cap=True)

# Wrist collar and closure bands narrowing toward the player. The open
# centre is recessed to keep the cuff readable from above and behind.
def cuff(z, rx, ry, theta):
    return Vector((rx*sin(theta), ry*cos(theta)-17, z))


def band(profiles, colours, batch=hardware):
    batch.loft([ring(16, lambda t: cuff(z, x, y, t)) for z, x, y in profiles], colours)


band([(76, 81, 73), (98, 88, 75), (108, 88, 76), (111, 91, 79),
      (116, 91, 79), (119, 88, 76), (124, 88, 76), (129, 92, 80),
      (160, 92, 80), (163, 91, 79), (166, 87, 75), (171, 87, 75),
      (177, 88, 76), (182, 86, 74), (185, 82, 71), (185, 67, 57),
      (181, 63, 54), (147, 62, 53), (140, 2, 2)],
     [INK, RUBBER, STEEL, EDGE, NAVY, INK, TEAL, NAVY, EDGE,
      TEAL, AQUA, INK, EDGE, NAVY, INK, RUBBER, RUBBER, RUBBER])
band([(166, 87.9, 75.9), (171, 87.9, 75.9)], [AQUA], lights)

# Stepped locking ribs across the illuminated cuff.
for i in range(-2, 2):
    a, b = i*pi/8, (i+1)*pi/8
    for z0,z1,r,col,batch in [(122,164,96,INK,hardware),(129,158,98,TEAL,hardware),
                              (133,154,99,DEEP,hardware), (140,148,100,ICE,lights)]:
        points = [cuff(z0, r, r-12, a), cuff(z1, r, r-12, a),
                  cuff(z1, r, r-12, b), cuff(z0, r, r-12, b)]
        batch.face(batch.ring(points),col)

# Positive scales on both sides keep the diagnostic shell's local sphere
# conversion valid. Material slots and the grain texture are shared.
for side, sign in [('L', 1), ('R', -1)]:
    anchor = bpy.data.objects.new('Glove'+side, None)
    bpy.context.collection.objects.link(anchor)
    anchor.location.x = -.18*sign
    anchor.empty_display_size = .04
    for batch in (shell,hardware,lights):
        batch.build(anchor,side,sign)

bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'assets' / 'gloves.blend'), compress=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT / 'assets' / 'gloves.glb'),
                          export_format='GLB', export_vertex_color='MATERIAL',
                          export_animations=False, export_cameras=False, export_lights=False)
