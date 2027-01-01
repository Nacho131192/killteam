"""Forja las miniaturas con Blender, sin ventana.

  blender -b --factory-startup -P herramientas/blender/forjar.py -- [clave ...] [--lote 0/8] [--hoja salida.png] [--salida carpeta]

`clave` es `equipo` o `equipo/agente`. Cada agente sale con tres niveles de detalle, oclusión y desgaste horneados por
vértice y, en los héroes y las piezas grandes, mapas de normales y de oclusión horneados desde la versión densa.
"""
import json
import math
import os
import struct
import sys
import time

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from recetas import EQUIPOS, diferenciar, receta
from figura import figura

RAIZ = os.path.normpath(os.path.join(AQUI, '..', '..'))
# Triángulos que se buscan en cada nivel. Los límites que vigila la auditoría están en presupuesto.json.
METAS = json.load(open(os.path.join(AQUI, 'presupuesto.json'), encoding='utf8'))['metas']


def clase(R):
    grande = R['peana'] >= 50 or R['c'] in ('serpiente', 'centinela', 'ogro', 'mutante') or (R['peana'] >= 40 and R['c'] in ('aracnido', 'orko', 'necro'))
    return 'grande' if grande else 'heroe' if R['heroe'] or R['peana'] >= 40 else 'tropa'


def malla(o, nombre):
    """Obra → malla de Blender con el material de cada cara guardado en su índice."""
    me = bpy.data.meshes.new(nombre)
    v = np.concatenate(o.v)
    me.from_pydata(v.tolist(), [], o.f)
    for i in range(16):
        me.materials.append(materiales()[i])
    me.polygons.foreach_set('material_index', np.array(o.s, dtype=np.int32))
    me.validate()
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


_mats = []


def materiales():
    """Un material por ranura, con el microrrelieve que se hornea en las normales."""
    if _mats: return _mats
    grano = {0: (38, 0.10), 1: (38, 0.10), 2: (60, 0.16), 3: (46, 0.12), 4: (95, 0.3), 5: (95, 0.3), 6: (52, 0.35), 7: (34, 0.16), 8: (40, 0.25), 9: (80, 0.12), 11: (70, 0.15), 12: (26, 0.45), 13: (70, 0.06), 14: (120, 0.5)}
    for i in range(16):
        m = bpy.data.materials.new(f'ranura-{i}')
        m.use_nodes = True
        t = m.node_tree
        b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
        if i in grano:
            e, f = grano[i]
            c = t.nodes.new('ShaderNodeTexCoord')
            n = t.nodes.new('ShaderNodeTexNoise')
            n.inputs['Scale'].default_value = e
            n.inputs['Detail'].default_value = 6
            u = t.nodes.new('ShaderNodeBump')
            u.inputs['Strength'].default_value = f
            u.inputs['Distance'].default_value = 0.02
            t.links.new(c.outputs['Object'], n.inputs['Vector'])
            t.links.new(n.outputs[0], u.inputs['Height'])
            t.links.new(u.outputs['Normal'], b.inputs['Normal'])
            t.links.new(n.outputs[0], b.inputs['Roughness'])
        _mats.append(m)
    return _mats


def aplicar(ob):
    """Devuelve el objeto con sus modificadores ya hechos geometría."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    viejo = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(viejo)
    return ob


def tris(ob): return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def reducir(ob, meta):
    t = tris(ob)
    if t > meta:
        m = ob.modifiers.new('reduce', 'DECIMATE')
        m.ratio = meta / t
        m.use_collapse_triangulate = True
    else:
        ob.modifiers.new('tri', 'TRIANGULATE')
    return aplicar(ob)


_dirs = None


def direcciones(n):
    """Puntos de Fibonacci en la semiesfera superior, con peso de coseno."""
    i = np.arange(n) + 0.5
    r, a = np.sqrt(i / n), i * 2.399963
    return np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - i / n)], 1)


def oclusion(ob, rayos=20, largo=0.9):
    """Luz ambiente que llega a cada vértice, contando la peana como suelo."""
    me = ob.data
    n = len(me.vertices)
    v, N = np.empty(n * 3), np.empty(n * 3)
    me.vertices.foreach_get('co', v)
    me.vertices.foreach_get('normal', N)
    v, N = v.reshape(-1, 3), N.reshape(-1, 3)
    me.calc_loop_triangles()
    f = np.empty(len(me.loop_triangles) * 3, dtype=np.int32)
    me.loop_triangles.foreach_get('vertices', f)
    R = 1.2
    V = np.concatenate([v, [[-R, -R, 0], [R, -R, 0], [R, R, 0], [-R, R, 0]]])
    F = np.concatenate([f.reshape(-1, 3), [[n, n + 1, n + 2], [n, n + 2, n + 3]]])
    arbol = BVHTree.FromPolygons(V.tolist(), F.tolist(), all_triangles=True)
    D = direcciones(rayos)
    u = np.where(np.abs(N[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]])
    X = np.cross(u, N); X /= np.maximum(1e-9, np.linalg.norm(X, axis=1, keepdims=True))
    Y = np.cross(N, X)
    O = v + N * 0.006
    ao = np.zeros(n)
    rc = arbol.ray_cast
    for d in D:
        W = X * d[0] + Y * d[1] + N * d[2]
        for i in range(n):
            h = rc(O[i], W[i], largo)
            ao[i] += 1.0 if h[3] is None else (h[3] / largo) ** 0.6 * 0.55
    return ao / rayos


def podar(ob, ao):
    """Quita las caras que nadie puede ver: el interior de piezas encajadas."""
    me = ob.data
    fuera = ao < 0.012
    f = np.empty(len(me.polygons) * 3, dtype=np.int32)
    me.polygons.foreach_get('vertices', f)
    malas = fuera[f.reshape(-1, 3)].all(1)
    if not malas.any(): return
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.nonzero(malas)[0]], context='FACES')
    bm.to_mesh(me)
    bm.free()


def curvatura(ob):
    """1 en los cantos que sobresalen, 0 en llanos y huecos."""
    me = ob.data
    n = len(me.vertices)
    v, N, e = np.empty(n * 3), np.empty(n * 3), np.empty(len(me.edges) * 2, dtype=np.int32)
    me.vertices.foreach_get('co', v); me.vertices.foreach_get('normal', N); me.edges.foreach_get('vertices', e)
    v, N, e = v.reshape(-1, 3), N.reshape(-1, 3), e.reshape(-1, 2)
    d = v[e[:, 1]] - v[e[:, 0]]
    d /= np.maximum(1e-9, np.linalg.norm(d, axis=1, keepdims=True))
    s, k = np.zeros(n), np.zeros(n)
    np.add.at(s, e[:, 0], -np.einsum('ij,ij->i', d, N[e[:, 0]])); np.add.at(s, e[:, 1], np.einsum('ij,ij->i', d, N[e[:, 1]]))
    np.add.at(k, e[:, 0], 1); np.add.at(k, e[:, 1], 1)
    return np.clip(s / np.maximum(1, k) * 2.2 - 0.25, 0, 1)


def extraer(ob, ao, uv=False):
    """Atributos por esquina, ya en los ejes de la web: Y arriba y la figura mira a +Z."""
    me = ob.data
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(42)) if hasattr(me, 'set_sharp_from_angle') else None
    nl = len(me.loops)
    vi, no = np.empty(nl, dtype=np.int32), np.empty(nl * 3, dtype=np.float32)
    me.loops.foreach_get('vertex_index', vi)
    me.corner_normals.foreach_get('vector', no)
    co = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get('co', co)
    mi = np.empty(len(me.polygons), dtype=np.int32)
    me.polygons.foreach_get('material_index', mi)
    P, N = co.reshape(-1, 3)[vi], no.reshape(-1, 3)
    giro = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    C = np.stack([np.repeat(mi, 3) / 15.0, ao[vi], curvatura(ob)[vi]], 1)
    cols = [giro(P), giro(N), (np.clip(C, 0, 1) * 255).round() / 255]
    if uv:
        u = np.empty(nl * 2, dtype=np.float32)
        me.uv_layers.active.data.foreach_get('uv', u)
        u = u.reshape(-1, 2); u[:, 1] = 1 - u[:, 1]
        cols.append(u)
    T = np.concatenate(cols, 1).astype(np.float32)
    # Suelda esquinas idénticas.
    _, ida, vuelta = np.unique(np.round(T, 4), axis=0, return_index=True, return_inverse=True)
    return T[ida], vuelta.reshape(-1).astype(np.uint32)


def guardar(ruta, niveles, extras):
    """GLB mínimo: una malla por nivel. La compresión llega después, en empaquetar.mjs."""
    bin_, vistas, acc, mallas, nodos = b'', [], [], [], []

    def mete(a, tipo, comp, destino, lim=False):
        nonlocal bin_
        bin_ += b'\0' * (-len(bin_) % 4)
        vistas.append(dict(buffer=0, byteOffset=len(bin_), byteLength=a.nbytes, target=destino))
        bin_ += a.tobytes()
        x = dict(bufferView=len(vistas) - 1, componentType=comp, count=len(a), type=tipo)
        if lim: x.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        acc.append(x)
        return len(acc) - 1
    for i, (T, I) in enumerate(niveles):
        at = dict(POSITION=mete(T[:, :3].copy(), 'VEC3', 5126, 34962, True), NORMAL=mete(T[:, 3:6].copy(), 'VEC3', 5126, 34962), COLOR_0=mete(T[:, 6:9].copy(), 'VEC3', 5126, 34962))
        if T.shape[1] > 9: at['TEXCOORD_0'] = mete(T[:, 9:11].copy(), 'VEC2', 5126, 34962)
        mallas.append(dict(name=f'LOD{i}', primitives=[dict(attributes=at, indices=mete(I, 'SCALAR', 5125, 34963), material=0)]))
        nodos.append(dict(name=f'LOD{i}', mesh=i))
    bin_ += b'\0' * (-len(bin_) % 4)
    j = json.dumps(dict(asset=dict(version='2.0', generator='Hierro y Ceniza, forja de Blender'), scene=0, scenes=[dict(nodes=list(range(len(nodos))), extras=extras)], nodes=nodos, meshes=mallas, materials=[dict(name='miniatura')], accessors=acc, bufferViews=vistas, buffers=[dict(byteLength=len(bin_))]), ensure_ascii=False).encode()
    j += b' ' * (-len(j) % 4)
    with open(ruta, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(bin_)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(bin_), 0x004E4942) + bin_)


def preparar_cycles():
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            p.compute_device_type = t; p.get_devices()
            for d in p.devices: d.use = d.type == t
            if any(d.use for d in p.devices): s.cycles.device = 'GPU'; break
        except Exception: pass
    return s


def hornear(alta, baja, ruta, lado):
    """Normales de la versión densa y mapa ORM propio: R oclusión, G grano de rugosidad, B libre."""
    s = preparar_cycles()
    bpy.ops.object.select_all(action='DESELECT')
    baja.select_set(True)
    bpy.context.view_layer.objects.active = baja
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0025, area_weight=0.3)
    bpy.ops.object.mode_set(mode='OBJECT')
    m = bpy.data.materials.new('hornea'); m.use_nodes = True
    nodo = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = nodo
    indices = np.empty(len(baja.data.polygons), dtype=np.int32); baja.data.polygons.foreach_get('material_index', indices)
    viejos = list(baja.data.materials)
    for i in range(len(viejos)): baja.data.materials[i] = m
    alta.hide_render = False
    alta.select_set(True)
    b = s.render.bake
    b.use_selected_to_active, b.cage_extrusion, b.max_ray_distance, b.margin = True, 0.02, 0.05, 6
    salida = {}
    for tipo, muestras in (('NORMAL', 4), ('ROUGHNESS', 2), ('AO', 48)):
        im = bpy.data.images.new(tipo, lado, lado, float_buffer=False); im.colorspace_settings.name = 'Non-Color'
        nodo.image = im
        s.cycles.samples = muestras
        bpy.ops.object.bake(type=tipo)
        q = np.empty(lado * lado * 4, dtype=np.float32); im.pixels.foreach_get(q)
        salida[tipo] = q.reshape(lado, lado, 4)
        bpy.data.images.remove(im)
    orm = np.ones((lado, lado, 4), dtype=np.float32)
    orm[..., 0], orm[..., 1], orm[..., 2] = salida['AO'][..., 0], salida['ROUGHNESS'][..., 0], 0
    for n, d in (('n', salida['NORMAL']), ('o', orm)):
        d[..., 3] = 1
        im = bpy.data.images.new(n, lado, lado); im.colorspace_settings.name = 'Non-Color'
        im.pixels.foreach_set(d.ravel()); im.filepath_raw = f'{ruta}-{n}.png'; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)
    for i, x in enumerate(viejos): baja.data.materials[i] = x
    baja.data.polygons.foreach_set('material_index', indices)
    bpy.data.materials.remove(m)


def limpiar():
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)


def forjar(R, salida, hornos=True):
    t0 = time.time()
    cl = clase(R)
    metas = METAS[cl]
    def densa(meta, seg, fino, nombre):
        # Si la pieza sale con pocos lados para su presupuesto, se vuelve a modelar más fina.
        o, ojo = figura(R, seg, fino)
        for _ in range(4):
            t = sum(len(f) - 2 for f in o.f)
            if t >= meta * 1.3: break
            seg *= max(1.15, math.sqrt(1.6 * meta / t))
            o, ojo = figura(R, seg, fino or seg > 1.2)
        return malla(o, nombre), ojo
    baked = hornos and cl != 'tropa'
    alta, ojo = densa(metas[0] * (1.6 if baked else 1), 1.0, True, 'alta')
    densos = tris(alta)
    niveles, cifras = [], []
    ob = bpy.data.objects.new('lod0', alta.data.copy()); bpy.context.scene.collection.objects.link(ob)
    reducir(ob, metas[0] * 1.45)
    podar(ob, oclusion(ob, 12, 0.5))
    reducir(ob, metas[0])
    if baked:
        alta.data.shade_smooth()
        if hasattr(alta.data, 'set_sharp_from_angle'): alta.data.set_sharp_from_angle(angle=math.radians(42))
        hornear(alta, ob, os.path.join(salida, f"{R['equipo']}--{R['agente']}"), 2048)
    niveles.append(extraer(ob, oclusion(ob, 24), baked)); cifras.append(tris(ob))
    a1, _ = densa(metas[1], 0.72, True, 'lod1'); reducir(a1, metas[1] * 1.3); podar(a1, oclusion(a1, 10, 0.5)); reducir(a1, metas[1])
    niveles.append(extraer(a1, oclusion(a1, 20))); cifras.append(tris(a1))
    a2, _ = densa(metas[2], 0.5, False, 'lod2'); reducir(a2, metas[2] * 1.2); podar(a2, oclusion(a2, 10, 0.5)); reducir(a2, metas[2])
    niveles.append(extraer(a2, oclusion(a2, 20))); cifras.append(tris(a2))
    P0 = niveles[0][0][:, :3]
    ex = dict(equipo=R['equipo'], agente=R['agente'], clase=cl, ojo=round(ojo, 3), alto=round(float(P0[:, 1].max()), 3), tris=cifras, horneada=baked, cuerpo=R['c'], firma='|'.join(str(R.get(k)) for k in ('c', 'tipo', 'pose', 'd', 'i', 'espalda', 'capa', 'rodilla', 'cabeza', 'extra')))
    guardar(os.path.join(salida, f"{R['equipo']}--{R['agente']}.glb"), niveles, ex)
    limpiar()
    print(f"FORJA {R['equipo']}/{R['agente']} {cl} {densos}->{cifras} {time.time() - t0:.1f}s", flush=True)


def recetas_de(claves):
    out = []
    for eq in EQUIPOS:
        if claves and not any(k.split('/')[0] == eq for k in claves): continue
        e = json.load(open(os.path.join(RAIZ, 'src', 'data', 'equipos', f'{eq}.json'), encoding='utf8'))
        for R in diferenciar([receta(eq, a) for a in e['agentes']]):
            if not claves or eq in claves or f"{eq}/{R['agente']}" in claves: out.append(R)
    return out


def hoja(rs, ruta, cols=6, lado=300):
    """Lámina de contacto para revisar el modelado, pintada con los colores de cada comando."""
    s = preparar_cycles()
    s.cycles.samples = 20; s.cycles.use_denoising = True
    w = s.world or bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    f = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); f.inputs[0].default_value = (0.35, 0.4, 0.5, 1); f.inputs[1].default_value = 0.6
    for (x, y, z, e, c) in ((-6, -8, 9, 5, (1, .9, .75)), (7, 6, 6, 4, (.6, .75, 1))):
        l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.color = c; l.angle = 0.1
        ob = bpy.data.objects.new('l', l); s.collection.objects.link(ob); ob.rotation_euler = Vector((-x, -y, -z)).to_track_quat('-Z', 'Y').to_euler()
    lin = lambda h: [((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5)] + [1]
    for i, R in enumerate(rs):
        o, _ = figura(R)
        ob = malla(o, 'f')
        ob.location = ((i % cols) * 2.3, (i // cols) * 2.9, 0)
        ob.rotation_euler = (0, 0, math.radians(18))
        ob.data.shade_smooth()
        if hasattr(ob.data, 'set_sharp_from_angle'): ob.data.set_sharp_from_angle(angle=math.radians(42))
        p = EQUIPOS[R['equipo']]['p']
        col = [p['placa'], '#d0a040', p['metal'], p['oro'], p['tela'], '#a03028', p['cuero'], p['piel'], '#d8ccb0', '#1c1e22', p['luz'], '#e0d4b4', p['carne'], '#c8d0d8', p['pelo'], '#a8d0e0']
        met = [.35, .35, .85, .9, 0, 0, 0, 0, 0, .1, 0, 0, 0, .95, 0, .2]
        for k in range(16):
            m = materiales()[k].copy(); b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            for l in list(b.inputs['Roughness'].links): m.node_tree.links.remove(l)
            b.inputs['Base Color'].default_value = lin(col[k]); b.inputs['Metallic'].default_value = met[k]; b.inputs['Roughness'].default_value = .38 if met[k] else .75
            if k == 10: b.inputs['Emission Color'].default_value = lin(col[k]); b.inputs['Emission Strength'].default_value = 4
            ob.data.materials[k] = m
        bpy.ops.mesh.primitive_cylinder_add(radius=R['peana'] / 50.8, depth=0.12, location=(ob.location[0], ob.location[1], -0.06), vertices=64)
    filas = (len(rs) - 1) // cols + 1
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -0.12))
    c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); s.collection.objects.link(cam); s.camera = cam
    c.type = 'ORTHO'
    cx, cy = (min(cols, len(rs)) - 1) * 1.15, (filas - 1) * 1.45
    d = Vector((0, -1, 0.62)).normalized()
    cam.location = Vector((cx, cy, 0.9)) + d * 40; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    an, al = min(cols, len(rs)) * 2.3, filas * 2.9 * 0.53 + 2.1
    c.ortho_scale = max(an, al)
    s.render.resolution_x, s.render.resolution_y = int(min(cols, len(rs)) * lado), int(min(cols, len(rs)) * lado * al / an)
    s.view_settings.view_transform = 'AgX'
    s.render.filepath = ruta; bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    op = {}
    claves = []
    i = 0
    while i < len(args):
        if args[i] == '--sin-horno': op['horno'] = False; i += 1
        elif args[i].startswith('--'): op[args[i][2:]] = args[i + 1]; i += 2
        else: claves.append(args[i]); i += 1
    limpiar()
    rs = recetas_de(claves)
    if 'hoja' in op: hoja(rs, os.path.abspath(op['hoja']), int(op.get('cols', 6)))
    else:
        salida = os.path.abspath(op.get('salida', os.path.join(RAIZ, 'forja')))
        os.makedirs(salida, exist_ok=True)
        if 'lote' in op: a, b = map(int, op['lote'].split('/')); rs = rs[a::b]
        for R in rs:
            if op.get('solo') == 'faltan' and os.path.exists(os.path.join(salida, f"{R['equipo']}--{R['agente']}.glb")): continue
            try: forjar(R, salida, op.get('horno', True))
            except Exception as e:
                import traceback
                traceback.print_exc(); print('FALLO', R['equipo'], R['agente'], e, flush=True); limpiar()
