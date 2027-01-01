"""Forja las miniaturas con Blender, sin ventana.

  blender -b --factory-startup -P herramientas/blender/forjar.py -- [clave ...] [--lote 0/8] [--hoja salida.png [--retrato 1.35]] [--blend figura.blend] [--salida carpeta]

`clave` es `equipo` o `equipo/agente`. Cada agente sale con su malla, su esqueleto y sus pesos, un atlas UV propio y tres mapas
horneados desde la versión densa: normales, color y ORM. Los niveles de detalle los saca empaquetar-miniaturas.mjs.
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
from mathutils.kdtree import KDTree
from recetas import EQUIPOS, diferenciar, receta
from astartes import EQUIPOS as ASTARTES
import validar
from figura import figura
from taller import pesos
import pintura

RAIZ = os.path.normpath(os.path.join(AQUI, '..', '..'))
# Triángulos que se buscan en cada nivel. Los límites que vigila la auditoría están en presupuesto.json.
METAS = json.load(open(os.path.join(AQUI, 'presupuesto.json'), encoding='utf8'))['metas']
LIMITES = json.load(open(os.path.join(AQUI, 'presupuesto.json'), encoding='utf8'))['limites']


def clase(R):
    grande = R['peana'] >= 50 or R['c'] in ('serpiente', 'centinela', 'ogro', 'mutante') or (R['peana'] >= 40 and R['c'] in ('aracnido', 'orko', 'necro'))
    if R['equipo'] in ASTARTES and R['c'] in ('servo', 'plaga', 'soldado'): return ('insignia' if R['equipo'] in validar.CERRADOS else 'astartes') + ('_mando' if R['heroe'] or R['peana'] >= 40 else '')
    return 'grande' if grande else 'heroe' if R['heroe'] or R['peana'] >= 40 else 'tropa'


def malla(o, nombre):
    """Obra → malla de Blender con el material de cada cara guardado en su índice."""
    me = bpy.data.meshes.new(nombre)
    v = np.concatenate(o.v)
    me.from_pydata(v.tolist(), [], o.f)
    for i in range(16):
        me.materials.append(materiales()[i])
    me.polygons.foreach_set('material_index', np.array(o.s, dtype=np.int32))
    me.uv_layers.new(name='patron'); me.uv_layers[0].data.foreach_set('uv', np.concatenate(o.uv).astype(np.float32).ravel())
    me.attributes.new('carta', 'INT', 'FACE').data.foreach_set('value', np.array(o.carta, dtype=np.int32))
    me.validate()
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


_mats = []


def materiales():
    """Dieciséis ranuras vacías: el índice de cada cara es lo que importa hasta que se pinta."""
    while len(_mats) < 16: _mats.append(bpy.data.materials.new(f'ranura-{len(_mats)}'))
    return _mats


_hojas = {}


def pintar(ob, R, o, alto):
    """Viste la malla densa con la pintura nodal de su comando."""
    eq = R['equipo']
    if eq not in _hojas:
        im = bpy.data.images.load(os.path.join(RAIZ, 'forja', 'calcas', f'{eq}.png')); im.colorspace_settings.name = 'Non-Color'
        _hojas[eq] = im
    orden = json.load(open(os.path.join(RAIZ, 'forja', 'calcas', 'orden.json')))
    P = R.get('pintura') or EQUIPOS[eq]['p']
    mats = [pintura.material(i, P, R, o.calcas, _hojas[eq], orden, alto) for i in range(16)]
    for i, m in enumerate(mats): ob.data.materials[i] = m
    return mats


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


def oclusion(ob, rayos=20, largo=0.9, estricta=False):
    """Luz ambiente que llega a cada vértice, contando la peana como suelo. Si es `estricta`, solo cuenta la que llega de fuera."""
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
            ao[i] += 1.0 if h[3] is None else 0.0 if estricta else (h[3] / largo) ** 0.6 * 0.55
    return ao / rayos


def podar(ob, ao):
    """Quita las caras que nadie puede ver: el interior de piezas encajadas."""
    me = ob.data
    fuera = ao < 0.012
    f = np.empty(len(me.polygons) * 3, dtype=np.int32)
    me.polygons.foreach_get('vertices', f)
    malas = fuera[f.reshape(-1, 3)].all(1)
    # Nada que se vea desde fuera se quita, aunque sea por una rendija, ni tampoco sus vecinas: dejarían un agujero.
    V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); F = f.reshape(-1, 3); ve = validar.mirar_fuera(V.reshape(-1, 3), F, 110, 84, 0.7)[0]; toca = np.zeros(len(me.vertices), bool)
    for _ in range(2): toca[F[ve].ravel()] = True; ve = toca[F].any(1)
    malas &= ~ve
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


def grosor(ob, largo=0.3):
    """Cuánta materia hay detrás de cada vértice: 1 deja pasar la luz, 0 es macizo."""
    me = ob.data
    n = len(me.vertices)
    v, N = np.empty(n * 3), np.empty(n * 3)
    me.vertices.foreach_get('co', v); me.vertices.foreach_get('normal', N)
    v, N = v.reshape(-1, 3), N.reshape(-1, 3)
    arbol = BVHTree.FromPolygons(v.tolist(), [tuple(p.vertices) for p in me.polygons])
    O = v - N * 0.004
    t = np.array([(lambda h: h[3] if h[3] is not None else largo)(arbol.ray_cast(O[i], -N[i], largo)) for i in range(n)])
    return np.clip(1 - t / largo, 0, 1) ** 1.5


def heredar(ob, fuente):
    """Pesos de la malla densa al vértice más cercano de la misma ranura, sin mezclar piezas que se cruzan."""
    V, S, I, W = fuente
    me = ob.data
    arboles = {}
    for s in np.unique(S):
        q = np.nonzero(S == s)[0]; k = KDTree(len(q))
        for i in q: k.insert(V[i], int(i))
        k.balance(); arboles[int(s)] = k
    todo = KDTree(len(V))
    for i, p in enumerate(V): todo.insert(p, i)
    todo.balance()
    ranura = np.zeros(len(me.vertices), dtype=int)
    for p in me.polygons: ranura[list(p.vertices)] = p.material_index
    J, P = np.zeros((len(me.vertices), 4), np.uint8), np.zeros((len(me.vertices), 4), np.float32)
    for v in me.vertices:
        _, i, d = todo.find(v.co)
        # Donde dos piezas se tocan manda la del mismo material, salvo que quede lejos (los forros comparten vértices con su cara).
        if S[i] != ranura[v.index] and int(ranura[v.index]) in arboles:
            _, q, e = arboles[int(ranura[v.index])].find(v.co)
            if e < d + 0.012: i = q
        J[v.index], P[v.index] = I[i], W[i]
    return J, P


def extraer(ob, ao, uv=False, fuente=None):
    """Atributos por esquina, ya en los ejes de la web: Y arriba y la figura mira a +Z."""
    me = ob.data
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(48)) if hasattr(me, 'set_sharp_from_angle') else None
    nl = len(me.loops)
    vi, no = np.empty(nl, dtype=np.int32), np.empty(nl * 3, dtype=np.float32)
    me.loops.foreach_get('vertex_index', vi); me.corner_normals.foreach_get('vector', no)
    co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get('co', co)
    mi = np.empty(len(me.polygons), dtype=np.int32); me.polygons.foreach_get('material_index', mi)
    giro = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
    C = np.stack([np.repeat(mi, 3) / 15.0, ao[vi], curvatura(ob)[vi], grosor(ob)[vi] if fuente else np.zeros(nl)], 1)
    u = np.zeros((nl, 2), dtype=np.float32)
    if uv:
        q = np.empty(nl * 2, dtype=np.float32); me.uv_layers.active.data.foreach_get('uv', q)
        u = q.reshape(-1, 2); u[:, 1] = 1 - u[:, 1]
    cols = [giro(co.reshape(-1, 3)[vi]), giro(no.reshape(-1, 3)), (np.clip(C, 0, 1) * 255).round() / 255, u]
    if fuente:
        J, P = heredar(ob, fuente); cols += [J[vi].astype(np.float32), P[vi]]
    T = np.concatenate(cols, 1).astype(np.float32)
    _, ida, vuelta = np.unique(np.round(T, 4), axis=0, return_index=True, return_inverse=True)
    return T[ida], vuelta.reshape(-1).astype(np.uint32)


def guardar(ruta, niveles, extras, huesos=None):
    """GLB sin comprimir: malla con su piel y su esqueleto. Los LOD y la compresión llegan en el empaquetado."""
    bin_, vistas, acc, mallas, nodos = b'', [], [], [], []

    def mete(a, tipo, comp, destino=None, lim=False):
        nonlocal bin_
        bin_ += b'\0' * (-len(bin_) % 4)
        vistas.append(dict(buffer=0, byteOffset=len(bin_), byteLength=a.nbytes, **(dict(target=destino) if destino else {})))
        bin_ += a.tobytes()
        x = dict(bufferView=len(vistas) - 1, componentType=comp, count=len(a), type=tipo)
        if lim: x.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        acc.append(x)
        return len(acc) - 1
    pieles, raiz = [], []
    if huesos:
        # Huesos sin giro propio: cada uno es solo un desplazamiento desde su padre, así un clip vale para toda la familia.
        nom = list(huesos); W = {n: np.array([p[0], p[2], -p[1]]) for n, (_, p, _) in huesos.items()}
        for n in nom:
            pa = huesos[n][0]
            nodos.append(dict(name=n, translation=(W[n] - (W[pa] if pa else 0)).tolist(), **(lambda h: dict(children=h) if h else {})([nom.index(q) for q in nom if huesos[q][0] == n])))
        inv = np.tile(np.eye(4, dtype=np.float32), (len(nom), 1, 1))
        for i, n in enumerate(nom): inv[i, 3, :3] = -W[n]
        pieles = [dict(joints=list(range(len(nom))), skeleton=0, inverseBindMatrices=mete(inv, 'MAT4', 5126))]
        raiz = [0]
    for i, (T, I) in enumerate(niveles):
        col = lambda a, b: T[:, a:b].copy()
        at = dict(POSITION=mete(col(0, 3), 'VEC3', 5126, 34962, True), NORMAL=mete(col(3, 6), 'VEC3', 5126, 34962), COLOR_0=mete(col(6, 10), 'VEC4', 5126, 34962), TEXCOORD_0=mete(col(10, 12), 'VEC2', 5126, 34962))
        if huesos: at.update(JOINTS_0=mete(T[:, 12:16].astype(np.uint8), 'VEC4', 5121, 34962), WEIGHTS_0=mete(col(16, 20), 'VEC4', 5126, 34962))
        mallas.append(dict(name=f'LOD{i}', primitives=[dict(attributes=at, indices=mete(I, 'SCALAR', 5125, 34963), material=0)]))
        raiz.append(len(nodos)); nodos.append(dict(name=f'LOD{i}', mesh=i, **(dict(skin=0) if huesos else {})))
    bin_ += b'\0' * (-len(bin_) % 4)
    j = json.dumps(dict(asset=dict(version='2.0', generator='Hierro y Ceniza, forja de Blender'), scene=0, scenes=[dict(nodes=raiz, extras=extras)], nodes=nodos, meshes=mallas, **(dict(skins=pieles) if pieles else {}), materials=[dict(name='miniatura')], accessors=acc, bufferViews=vistas, buffers=[dict(byteLength=len(bin_))]), ensure_ascii=False).encode()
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


def costuras(ob):
    """Marca las aristas donde el patrón se corta, para que al simplificar no se mezclen dos piezas."""
    me = ob.data; nl = len(me.loops); u = np.empty(nl * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 2)
    vi, ei = np.empty(nl, np.int32), np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi); me.loops.foreach_get('edge_index', ei)
    ini, tot = np.empty(len(me.polygons), np.int32), np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_start', ini); me.polygons.foreach_get('loop_total', tot)
    ca = np.empty(len(me.polygons), np.int32); me.attributes['carta'].data.foreach_get('value', ca)
    sig = np.arange(nl) + 1; fin = ini + tot - 1; sig[fin] = ini; cara = np.repeat(np.arange(len(tot)), tot)
    a, b = np.where((vi < vi[sig])[:, None], u, u[sig]), np.where((vi < vi[sig])[:, None], u[sig], u)
    o = np.argsort(ei, kind='stable'); p, q = o[:-1], o[1:]; par = ei[p] == ei[q]; p, q = p[par], q[par]
    corte = (ca[cara[p]] != ca[cara[q]]) | (np.abs(a[p] - a[q]).max(1) > 1e-5) | (np.abs(b[p] - b[q]).max(1) > 1e-5)
    s = np.zeros(len(me.edges), bool); s[ei[p[corte]]] = True; me.edges.foreach_set('use_seam', s)


def empaquetar(w, h, margen):
    """Coloca rectángulos en el cuadrado unidad, por baldas y de mayor a menor. Devuelve escala y posiciones."""
    orden = np.argsort(-h)

    def prueba(k):
        x = y = alto = 0.0; libres, pos = [], np.zeros((len(w), 2))
        for i in orden:
            a, b = w[i] * k + margen, h[i] * k + margen
            if a > 1: return None
            # Primero, el hueco que quedó al final de una balda anterior.
            for r in libres:
                if r[2] >= a and r[3] >= b: pos[i] = r[0], r[1]; r[0] += a; r[2] -= a; break
            else:
                if x + a > 1: libres.append([x, y, 1 - x, alto]); y += alto; x = alto = 0.0
                if alto == 0: alto = b
                if y + b > 1: return None
                pos[i] = x, y; x += a
        return pos
    lo, hi = 0.0, 1 / max(1e-9, float(np.sqrt((w * h).sum())))
    for _ in range(18):
        k = (lo + hi) / 2
        if prueba(k) is None: hi = k
        else: lo = k
    return lo, prueba(lo)


def desplegar(ob, lado):
    """Atlas de la malla ligera con el patrón de cada pieza, sin solapes y con cuatro puntos de aire."""
    me = ob.data; n = len(me.polygons); u = np.empty(n * 6, np.float32); me.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 3, 2).astype(float)
    ca = np.empty(n, np.int32); me.attributes['carta'].data.foreach_get('value', ca); ca = ca.astype(np.int64)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); vi = np.empty(n * 3, np.int32); me.loops.foreach_get('vertex_index', vi); P = co[vi].reshape(-1, 3, 3).astype(float)
    x, y = P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]; c = np.cross(x, y); A3 = np.linalg.norm(c, axis=1) / 2
    d, e = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; Au = (d[:, 0] * e[:, 1] - d[:, 1] * e[:, 0]) / 2
    # Caras que al simplificar perdieron su sitio en el patrón: se extienden aparte, cada una sobre su plano.
    _, g = np.unique(ca, return_inverse=True); sg = np.sign(np.bincount(g, Au))[g]; k = np.bincount(g, np.abs(Au)) / np.maximum(1e-12, np.bincount(g, A3)); k = np.clip(k, 0.15, 3)[g]; r = Au * sg / np.maximum(1e-12, A3) / k
    largo = np.stack([np.linalg.norm(np.roll(u, -1, 1) - u, axis=2).max(1), np.linalg.norm(np.roll(P, -1, 1) - P, axis=2).max(1) * np.sqrt(k)], 1)
    mal = (A3 > 1e-9) & ((r < 0.12) | (r > 7) | (largo[:, 0] > largo[:, 1] * 3.5))
    nz = c / np.maximum(1e-12, np.linalg.norm(c, axis=1, keepdims=True)); ref = np.where(np.abs(nz[:, 2:3]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]]); X = np.cross(ref, nz); X /= np.maximum(1e-9, np.linalg.norm(X, axis=1, keepdims=True)); Y = np.cross(nz, X)
    pl = np.stack([(P * X[:, None]).sum(2), (P * Y[:, None]).sum(2)], 2) * np.sqrt(k)[:, None, None]; u[mal] = pl[mal]; ca[mal] = ca.max() + 1 + np.arange(mal.sum())
    # Los trozos sueltos de una misma pieza se colocan por separado para no reservar sitio vacío.
    _, nodo = np.unique(ca[np.repeat(np.arange(n), 3)] * (len(co) + 1) + vi, return_inverse=True); nodo = nodo.reshape(-1, 3); et = np.arange(nodo.max() + 1)
    while True:
        f = et[nodo].min(1); z = et.copy()
        for j in range(3): np.minimum.at(z, nodo[:, j], f)
        z = z[z]
        if (z == et).all(): break
        et = z
    ca = et[nodo[:, 0]]
    _, g = np.unique(ca, return_inverse=True); m = g.max() + 1; lo, hi = np.full((m, 2), 1e9), np.full((m, 2), -1e9)
    for j in range(3): np.minimum.at(lo, g, u[:, j]); np.maximum.at(hi, g, u[:, j])
    t = np.maximum(hi - lo, 1e-5); gira = t[:, 1] > t[:, 0]; w, h = np.where(gira, t[:, 1], t[:, 0]), np.where(gira, t[:, 0], t[:, 1])
    aire = 4.0 / lado; esc, pos = empaquetar(w, h, aire)
    q = u - lo[g][:, None]; q = np.where(gira[g][:, None, None], np.stack([q[..., 1], t[g][:, None, 0] - q[..., 0]], 2), q) * esc + pos[g][:, None] + aire / 2
    me.uv_layers[0].data.foreach_set('uv', q.astype(np.float32).ravel()); me.update()
    print(f'  atlas: {m} piezas, {int(mal.sum())} sueltas, {100 * np.abs(Au[~mal] * 1).sum() * esc ** 2:.0f} % ocupado, {esc * lado:.0f} puntos por pulgada', flush=True)


def hornear(alta, baja, mats, ruta, lado):
    """Normales, color y ORM de la versión densa al atlas de la ligera."""
    s = preparar_cycles()
    m = bpy.data.materials.new('hornea'); m.use_nodes = True
    nodo = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = nodo
    viejos = list(baja.data.materials)
    for i in range(len(viejos)): baja.data.materials[i] = m
    bpy.ops.object.select_all(action='DESELECT'); alta.select_set(True); baja.select_set(True); bpy.context.view_layer.objects.active = baja
    b = s.render.bake
    b.use_selected_to_active, b.cage_extrusion, b.max_ray_distance, b.margin = True, 0.012, 0.03, 6
    for tipo, cual, n, muestras, color in (('NORMAL', 2, 'n', 6, False), ('EMIT', 0, 'c', 10, True), ('EMIT', 1, 'o', 8, False)):
        im = bpy.data.images.new(n, lado, lado); im.colorspace_settings.name = 'sRGB' if color else 'Non-Color'
        nodo.image = im
        pintura.salida(mats, cual)
        s.cycles.samples = muestras
        bpy.ops.object.bake(type=tipo)
        im.filepath_raw = f'{ruta}-{n}.png'; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)
    for i, x in enumerate(viejos): baja.data.materials[i] = x
    bpy.data.materials.remove(m)


def limpiar():
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)
    for m in list(bpy.data.materials):
        if m.name.startswith(('pintura', 'hornea')): bpy.data.materials.remove(m)


def forjar(R, salida, hornos=True):
    t0 = time.time()
    cl = clase(R)
    meta = METAS[cl][0]
    seg = 1.0
    o, ojo = figura(R, seg, True)
    for _ in range(4):
        # Si la pieza sale con pocos lados para su presupuesto, se vuelve a modelar más fina.
        t = sum(len(f) - 2 for f in o.f)
        if t >= meta * 1.9: break
        seg *= max(1.15, math.sqrt(2.1 * meta / t))
        o, ojo = figura(R, seg, True)
    alta = malla(o, 'alta')
    densos = tris(alta)
    V = np.concatenate(o.v)
    alto = float(V[:, 2].max())
    nombres, I, W = pesos(o)
    S = np.concatenate([np.full(n, s) for _, n, _, s in o.partes])
    ob = bpy.data.objects.new('lod0', alta.data.copy()); bpy.context.scene.collection.objects.link(ob)
    costuras(ob)
    # Lo que nadie puede ver se quita pronto: los triángulos son para lo que se ve.
    if densos > meta * 4: reducir(ob, meta * 2.6); podar(ob, oclusion(ob, 16, 4.0, True))
    reducir(ob, meta * 1.3)
    podar(ob, oclusion(ob, 24, 4.0, True))
    reducir(ob, meta)
    fuente = (V, S, I, W)
    lado = 1024 if cl == 'tropa' else 2048
    desplegar(ob, lado)
    # El horno tiene que ver las mismas normales que se exportan; en plano, el mapa saldría con facetas.
    ob.data.shade_smooth(); ob.data.set_sharp_from_angle(angle=math.radians(48))
    if hornos:
        alta.data.shade_smooth(); alta.data.set_sharp_from_angle(angle=math.radians(48))
        hornear(alta, ob, pintar(alta, R, o, alto), os.path.join(salida, f"{R['equipo']}--{R['agente']}"), lado)
    nivel = extraer(ob, oclusion(ob, 24), True, fuente)
    # Chequeo antes de exportar: si algo no pasa, la figura no sale.
    T, I_ = nivel; Vb = np.stack([T[:, 0], -T[:, 2], T[:, 1]], 1).astype(float); hc = nombres.index('cabeza') if 'cabeza' in nombres else -1
    md = validar.maestro(alta, o); lg = validar.ligera(Vb, I_.reshape(-1, 3).astype(np.int32), np.round(T[:, 6] * 15).astype(int), (T[:, 16] > 0.5) & (T[:, 12] == hc), R) if 'real' in R else None
    if lg:
        malos = validar.juzgar(lg, dict(clase=cl, equipo=R['equipo'], peana=R['peana']), LIMITES)
        if md['invertidas']: malos.append(f"{md['invertidas']} piezas del máster vueltas del revés")
        if md['no_manifold']: malos.append(f"{md['no_manifold']} aristas no manifold en el máster")
        print('  chequeo:', json.dumps({**md, **{f'web_{k}': round(v, 4) if isinstance(v, float) else v for k, v in lg.items()}}, ensure_ascii=False), '->', '; '.join(malos) or 'bien', flush=True)
        if malos and R['equipo'] in validar.CERRADOS: raise ValueError('chequeo: ' + '; '.join(malos))
    ex = dict(equipo=R['equipo'], agente=R['agente'], clase=cl, ojo=round(ojo, 3), alto=round(alto, 3), cuerpo=R['c'], familia=o.familia, dos=bool(o.dos), real=bool(R.get('real')), densos=densos, firma='|'.join(str(R.get(k)) for k in ('c', 'tipo', 'pose', 'd', 'i', 'espalda', 'capa', 'rodilla', 'cabeza', 'extra')), pose=R.get('pose'))
    guardar(os.path.join(salida, f"{R['equipo']}--{R['agente']}.glb"), [nivel], ex, o.huesos)
    limpiar()
    print(f"FORJA {R['equipo']}/{R['agente']} {cl} {densos}->{len(nivel[1]) // 3} {time.time() - t0:.1f}s", flush=True)


def recetas_de(claves):
    out = []
    for eq in EQUIPOS:
        if claves and not any(k.split('/')[0] == eq for k in claves): continue
        e = json.load(open(os.path.join(RAIZ, 'src', 'data', 'equipos', f'{eq}.json'), encoding='utf8'))
        for k, R in enumerate(diferenciar([receta(eq, a) for a in e['agentes']])):
            R['orden'] = k % 14 + 1
            if not claves or eq in claves or f"{eq}/{R['agente']}" in claves: out.append(R)
    return out


def hoja(rs, ruta, cols=6, lado=300, retrato=0.0, foto=False):
    """Lámina de contacto para revisar el modelado, pintada con los colores de cada comando."""
    s = preparar_cycles()
    s.cycles.samples = 20; s.cycles.use_denoising = True
    w = s.world or bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    f = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); f.inputs[0].default_value = (0.35, 0.4, 0.5, 1); f.inputs[1].default_value = 0.6
    for (x, y, z, e, c) in ((-6, -8, 9, 5, (1, .9, .75)), (7, 6, 6, 4, (.6, .75, 1))):
        l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.color = c; l.angle = 0.1
        ob = bpy.data.objects.new('l', l); s.collection.objects.link(ob); ob.rotation_euler = Vector((-x, -y, -z)).to_track_quat('-Z', 'Y').to_euler()
    for i, R in enumerate(rs):
        o, _ = figura(R, 1.4)
        ob = malla(o, 'f')
        ob.data.shade_smooth(); ob.data.set_sharp_from_angle(angle=math.radians(48))
        ms = pintar(ob, R, o, float(np.concatenate(o.v)[:, 2].max()))
        # Las calcas y el barro se calculan en coordenadas del mundo: la figura no se mueve, se mueve una copia horneada del sitio.
        for m in ms:
            for n in [n for n in m.node_tree.nodes if n.type == 'NEW_GEOMETRY']:
                c = m.node_tree.nodes.new('ShaderNodeTexCoord')
                for l in [l for l in m.node_tree.links if l.from_socket == n.outputs['Position']]: m.node_tree.links.new(c.outputs['Object'], l.to_socket)
        ob.location = ((i % cols) * (1.25 if retrato else 1.9 if foto else 2.3), (i // cols) * 2.9, 0)
        ob.rotation_euler = (0, 0, math.radians(float(R.get('giro', 18))))
        bpy.ops.mesh.primitive_cylinder_add(radius=R['peana'] / 50.8, depth=0.12, location=(ob.location[0], ob.location[1], -0.06), vertices=64)
    filas = (len(rs) - 1) // cols + 1
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -0.12))
    c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); s.collection.objects.link(cam); s.camera = cam
    c.type = 'ORTHO'
    cx, cy = (min(cols, len(rs)) - 1) * (0.625 if retrato else 0.95 if foto else 1.15), (filas - 1) * 1.45
    d = Vector((0, -1, 0.62)).normalized()
    cam.location = Vector((cx, cy, 0.9)) + d * 40; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    an, al = min(cols, len(rs)) * 2.3, filas * 2.9 * 0.53 + 2.1
    c.ortho_scale = max(an, al)
    if foto:
        # Como en una vitrina: cámara baja, fondo oscuro y la figura llenando el cuadro.
        f.inputs[0].default_value = (0.05, 0.055, 0.065, 1); f.inputs[1].default_value = 2.2
        for m in bpy.data.objects:
            if m.type == 'MESH' and len(m.data.vertices) in (4, 128): q = bpy.data.materials.new('suelo'); q.diffuse_color = (0, 0, 0, 1); q.use_nodes = True; next(n for n in q.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (0.03, 0.028, 0.027, 1); m.data.materials.append(q)
        d = Vector((0.04, -1, 0.2)).normalized(); cam.location = Vector((cx, cy, 0.86)) + d * 40; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); an = min(cols, len(rs)) * 1.9; al = 2.05; c.ortho_scale = max(an, al)
    if retrato:
        # Primer plano: una sola fila, de la cintura a la coronilla.
        d = Vector((0.1, -1, 0.12)).normalized(); cam.location = Vector((cx, 0, retrato)) + d * 40; cam.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); al = an = len(rs) * 1.25; al *= 0.9 / len(rs); c.ortho_scale = an
    s.render.resolution_x, s.render.resolution_y = int(min(cols, len(rs)) * lado), int(min(cols, len(rs)) * lado * al / an)
    s.view_settings.view_transform = 'AgX'
    s.render.filepath = ruta; bpy.ops.render.render(write_still=True)


def archivo_blend(R, ruta):
    """Escena editable de una figura: malla pintada, armature con sus pesos, controladores IK y una acción por clip."""
    import clips as CL
    from mathutils import Matrix, Quaternion
    o, _ = figura(R, 1.3, True)
    ob = malla(o, R['agente'])
    ob.data.shade_smooth(); ob.data.set_sharp_from_angle(angle=math.radians(48))
    pintar(ob, R, o, float(np.concatenate(o.v)[:, 2].max()))
    nombres, I, W = pesos(o)
    grupos = [ob.vertex_groups.new(name=n) for n in nombres]
    for v in range(len(I)):
        for i, w in zip(I[v], W[v]):
            if w > 0.001: grupos[int(i)].add([v], float(w), 'REPLACE')
    ad = bpy.data.armatures.new('esqueleto'); arm = bpy.data.objects.new('esqueleto', ad); bpy.context.scene.collection.objects.link(arm)
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for n in nombres:
        pa, a, b = o.huesos[n]; e = ad.edit_bones.new(n); e.head = a; e.tail = b if np.linalg.norm(b - a) > 0.01 else a + np.array([0, 0, 0.05])
        if pa: e.parent = ad.edit_bones[pa]
    bpy.ops.object.mode_set(mode='POSE')
    m = ob.modifiers.new('esqueleto', 'ARMATURE'); m.object = arm; ob.parent = arm
    # Controladores: tiran de manos y pies cuando se sube su influencia; los clips no los usan.
    for h, mando in (('ante_d', 'mano_d'), ('ante_i', 'mano_i'), ('pierna_d', 'pie_d'), ('pierna_i', 'pie_i')):
        if h in o.huesos and mando in o.huesos:
            c = bpy.data.objects.new(f'control_{mando}', None); c.empty_display_type = 'CIRCLE'; c.empty_display_size = 0.08; c.location = o.huesos[mando][1]; bpy.context.scene.collection.objects.link(c)
            k = arm.pose.bones[h].constraints.new('IK'); k.target = c; k.chain_count = 2; k.influence = 0
    arm.animation_data_create(); bpy.context.scene.render.fps = 24
    for nombre, clip in CL.FAMILIAS[o.familia]().items():
        ac = bpy.data.actions.new(nombre); ac.use_fake_user = True; arm.animation_data.action = ac
        T, Q, P = CL.muestras(clip)
        for h, qs in Q.items():
            if h not in arm.pose.bones: continue
            pb = arm.pose.bones[h]; pb.rotation_mode = 'QUATERNION'; rep = pb.bone.matrix_local.to_quaternion()
            for t, q in zip(T, qs): pb.rotation_quaternion = rep.inverted() @ Quaternion((q[3], q[0], -q[2], q[1])) @ rep; pb.keyframe_insert('rotation_quaternion', frame=float(t) * 24)
        pb = arm.pose.bones['raiz']; rep = pb.bone.matrix_local.to_quaternion()
        for t, p in zip(T, P): pb.location = rep.inverted() @ Vector((p[0], -p[2], p[1])); pb.keyframe_insert('location', frame=float(t) * 24)
        for pb in arm.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
    arm.animation_data.action = bpy.data.actions.get('reposo')
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=ruta, compress=True)
    print('BLEND', ruta, len(nombres), 'huesos,', len(bpy.data.actions), 'acciones', flush=True)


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
    if 'blend' in op: archivo_blend(rs[0], os.path.abspath(op['blend']))
    elif 'hoja' in op: hoja(rs, os.path.abspath(op['hoja']), int(op.get('cols', 6)), retrato=float(op.get('retrato', 0)), foto='foto' in op, lado=int(op.get('lado', 300)))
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
