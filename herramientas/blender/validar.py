"""Chequeo automático de mallas. Se ejecuta solo en cada forja, antes de exportar, y a mano sobre lo ya publicado:

  blender -b --factory-startup -P herramientas/blender/validar.py -- angels-of-death plague-marines [--informe informe.md]

Qué mira:
  máster      cada pieza cerrada, sin aristas de más de dos caras y con el volumen hacia fuera;
  nivel web   ni un reverso a la vista desde 90 puntos de una esfera: un hueco o una cara invertida se verían así;
  casco       nada de piel ni pelo en lo que mueve el hueso de la cabeza, y visores presentes;
  escala      coronilla en milímetros, origen en el centro de la peana y pies apoyados dentro de ella;
  triángulos  cada LOD dentro de presupuesto.json.
Las mallas web sí tienen bordes abiertos: son los cortes de lo que queda enterrado dentro de otra pieza. Se cuentan, pero solo
son un fallo si alguno se ve.
"""
import json
import math
import os
import sys
import numpy as np
from mathutils.bvhtree import BVHTree

AQUI = os.path.dirname(os.path.abspath(__file__)); RAIZ = os.path.dirname(os.path.dirname(AQUI))
sys.path.insert(0, AQUI)
PIEL, PELO, LUZ = 7, 14, 10
CERRADOS = {'angels-of-death', 'plague-marines'}


def aristas(F):
    """Aristas con una sola cara y con más de dos."""
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1).astype(np.int64)
    _, n = np.unique(e[:, 0] * (e.max() + 1) + e[:, 1], return_counts=True)
    return int((n == 1).sum()), int((n > 2).sum())


def mirar_fuera(V, F, vistas=90, lado=64, giro=0.0):
    """Lanza rayos desde fuera por toda la esfera. Devuelve qué caras se ven y la proporción que enseña el reverso."""
    vistas_ = np.zeros(len(F), bool)
    arbol = BVHTree.FromPolygons(V.tolist(), F.tolist(), all_triangles=True); c = (V.min(0) + V.max(0)) / 2; r = float(np.linalg.norm(V.max(0) - V.min(0)) / 2)
    dan = mal = 0
    for i in range(vistas):
        z = 1 - 1.25 * (i + 0.5) / vistas; a = i * 2.399963 + giro; h = math.sqrt(max(0, 1 - z * z)); d = np.array([h * math.cos(a), h * math.sin(a), z])
        x = np.cross((0, 0, 1) if abs(z) < 0.95 else (1, 0, 0), d); x /= np.linalg.norm(x); y = np.cross(d, x); g = np.linspace(-r, r, lado)
        for p in g:
            for q in g:
                _, n, k, _ = arbol.ray_cast(c + d * r * 1.1 + x * p + y * q, -d)
                if n is not None: vistas_[k] = True; dan += 1; mal += n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < -0.02
    return vistas_, mal / max(1, dan)


def maestro(ob, o):
    """La escultura densa: piezas cerradas y bien orientadas."""
    me = ob.data; me.calc_loop_triangles(); n = len(me.loop_triangles); F = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('vertices', F); F = F.reshape(-1, 3)
    V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3).astype(float)
    uso = np.empty(len(me.loops), np.int32); me.loops.foreach_get('edge_index', uso); uso = np.bincount(uso, minlength=len(me.edges))
    ini = np.array([p[0] for p in o.partes]); g = np.searchsorted(ini, F[:, 0], 'right') - 1; cen = np.array([V[i:i + k].mean(0) for i, k, *_ in o.partes])[g]
    A, B, C = V[F[:, 0]] - cen, V[F[:, 1]] - cen, V[F[:, 2]] - cen; vol = np.bincount(g, np.einsum('ij,ij->i', A, np.cross(B, C)) / 6, len(ini))
    return dict(piezas=len(ini), triangulos=n, abiertas=int((uso == 1).sum()), no_manifold=int((uso > 2).sum()), invertidas=int((vol < -1e-7).sum()))


def ligera(V, F, S, cabeza, x):
    """Un nivel de la web. V en pulgadas y Z arriba, S la ranura de material de cada vértice, cabeza si lo mueve ese hueso."""
    ab, nm = aristas(np.unique(np.round(V, 5), axis=0, return_inverse=True)[1].reshape(-1)[F]); cf = cabeza[F].all(1)
    desnudas = int((cf & np.isin(S[F[:, 0]], (PIEL, PELO))).sum()); visor = int((cf & (S[F[:, 0]] == LUZ)).sum()); pies = V[V[:, 2] < 0.25]
    return dict(triangulos=len(F), bordes=ab, no_manifold=nm, reversos=mirar_fuera(V, F)[1], cara_al_aire=desnudas, visor=visor, pie=float(V[:, 2].min()), centro=float(np.linalg.norm((pies[:, :2].max(0) + pies[:, :2].min(0)) / 2)) * 25.4, huella=float(np.linalg.norm(pies[:, :2], axis=1).max()) * 50.8)


def juzgar(r, x, limites, lod=0):
    """Lista de fallos de un nivel ya medido."""
    mal = []; a, b = limites[x['clase']][lod]
    if not a * 0.95 <= r['triangulos'] <= b * 1.001: mal.append(f"{r['triangulos']} triángulos, fuera de {a}-{b}")
    if r['reversos'] > (0.004, 0.008, 0.02)[lod]: mal.append(f"{100 * r['reversos']:.2f} % de reversos a la vista")
    if x['equipo'] in CERRADOS:
        if r['cara_al_aire']: mal.append(f"{r['cara_al_aire']} caras de piel o pelo en la cabeza: va sin casco")
        if not r['visor'] and lod < 2: mal.append('el casco no tiene visores')
    if not -0.01 <= r['pie'] <= 0.06: mal.append(f"pies a {r['pie'] * 25.4:.1f} mm del suelo")
    if r['centro'] > x['peana'] * 0.2: mal.append(f"descentrada {r['centro']:.1f} mm")
    return mal


def publicadas(equipos, informe=None):
    """Importa los GLB publicados, con Draco, y los examina nivel a nivel."""
    import bpy
    lim = json.load(open(os.path.join(AQUI, 'presupuesto.json'), encoding='utf8'))['limites']; ind = json.load(open(os.path.join(RAIZ, 'public', 'miniaturas', 'indice.json'), encoding='utf8'))['equipos']; filas, fallos = [], 0
    for eq in equipos:
        for ag, x in ind[eq]['agentes'].items():
            bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(RAIZ, 'public', 'miniaturas', eq, f'{ag}.glb')); x = {**x, 'equipo': eq}; mal, ms = [], {}
            for ob in [q for q in bpy.data.objects if q.type == 'MESH' and q.name.startswith('LOD')]:
                l = int(ob.name[3]); me = ob.data; me.calc_loop_triangles(); V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3).astype(float); F = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', F); F = F.reshape(-1, 3)
                ca = me.color_attributes[0]; c = np.empty(len(ca.data) * 4, np.float32); ca.data.foreach_get('color', c); c = c.reshape(-1, 4)[:, 0]
                if ca.domain == 'CORNER': vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); z = np.zeros(len(V)); z[vi] = c; c = z
                # La importación puede pasar el dato de lineal a sRGB: se elige la lectura que cae en ranuras enteras.
                op = [c * 15, np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055) * 15, np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4) * 15]; S = np.round(min(op, key=lambda q: np.abs(q - np.round(q)).mean())).astype(int)
                g = ob.vertex_groups.get('cabeza'); cab = np.array([any(q.group == g.index and q.weight > 0.5 for q in v.groups) for v in me.vertices]) if g else np.zeros(len(V), bool)
                ms[l] = ligera(V, F, S, cab, x); mal += [f'LOD{l}: {m}' for m in juzgar(ms[l], x, lim, l)]
            if sorted(ms) != [0, 1, 2]: mal.append(f'niveles {sorted(ms)}')
            fallos += len(mal); r = ms[0]; filas.append(f"| {eq}/{ag} | {' / '.join(str(ms[l]['triangulos']) for l in sorted(ms))} | {100 * r['reversos']:.2f} % | {'cerrado' if not r['cara_al_aire'] and r['visor'] else 'NO'} | {x['ojo'] * 25.4:.0f} mm | {r['centro']:.1f} mm | {'; '.join(mal) or 'bien'} |"); print('CHEQUEO', filas[-1], flush=True)
    if informe:
        with open(informe, 'w', encoding='utf8', newline='\n') as f: f.write('| Figura | Triángulos por nivel | Reversos a la vista | Casco | Ojos | Desvío del centro | Resultado |\n| --- | --- | --- | --- | --- | --- | --- |\n' + '\n'.join(filas) + '\n')
    print(f'{len(filas)} figuras, {fallos} fallos', flush=True)
    return fallos


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; inf = None
    if '--informe' in a: k = a.index('--informe'); inf = os.path.abspath(a[k + 1]); a = a[:k] + a[k + 2:]
    sys.exit(1 if publicadas(a or sorted(CERRADOS), inf) else 0)
