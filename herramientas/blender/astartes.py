"""Kit Astartes: armadura de ceramita por capas, cascos, guanteletes, mochilas y armas, esculpidos a alta densidad.

Cada placa es una superficie matemática a la que se le da relieve (molduras, canales, paneles, picaduras) y canto redondeado.
La escultura es el máster: de ella salen los mapas horneados y la malla ligera. Los emblemas son propios.
Ejes de Blender: Z arriba y la figura mira a -Y.
"""
import math
from taller import *
import armas as A
import cabezas as K
import cuerpos as C

LADO = ('d', 'i')
# Medidas tomadas sobre la fotografía de referencia, en proporción a la altura: entrepierna 41 %, casco 16 %, greba 21 %, hombros 58 %.
LINAJE = dict(muslo=0.375, tibia=0.405, tob=0.125, cad=0.135, torso=0.385, homb=0.308, hz=0.115, cuello=0.165, cy=-0.05, brazo=0.275, ante=0.275, paso=0.3, kc=1.2, mano=1.25, abre=1)
NEOFITO = dict(muslo=0.45, tibia=0.46, tob=0.1, cad=0.11, torso=0.36, homb=0.255, hz=0.12, cuello=0.18, cy=-0.02, brazo=0.28, ante=0.27, paso=0.2, kc=1.0, mano=1.1)

# Milímetros reales de los pies a la coronilla, de pie y sin penachos. La peana es la de la ficha.
ALTURAS = [
    (r'capitan', 45), (r'pesado$|bombardero-de-los|matahordas|irruptor', 43), (r'senor-del-caos', 44), (r'sargento|jefe|campeon|hechicero|visionario|ungido', 40),
]
ALTURA_EQUIPO = {'scout-squad': 34, 'wolf-scouts': 37, 'legion-of-the-damned': 37.5, 'plague-marines': 38.5, 'deathwatch': 38.5, 'warpcoven': 38}

EQUIPOS = ('angels-of-death', 'deathwatch', 'phobos-strike-team', 'scout-squad', 'wolf-scouts', 'legion-of-the-damned', 'legionaries', 'murderwing', 'nemesis-claw', 'warpcoven', 'plague-marines')

# Posturas propias, más abiertas y erguidas. El resto sale de cuerpos.POSES.
POSES = {
    'duelo': dict(d=(-1.62, -0.42, -0.34), fd=(-0.86, -0.3, 0.52), i=(1.3, -1.02, 0.02), gi=(0.16, -1, 0.0), lean=5, giro=-8, mira=8, zanja=1),
    'asalto': dict(d=(-1.38, -0.2, 0.6), fd=(-0.55, 0.0, 1), i=(1.1, -1.12, -0.12), gi=(0.05, -1, 0.0), lean=11, giro=-16, mira=-4, zanja=1),
    'alza': dict(d=(-0.9, -0.1, 1.15), fd=(-0.35, -0.1, 1), i=(0.9, -0.7, -0.6), gi=(0.1, -1, -0.1), lean=3, giro=8, zanja=1),
    'apunta': dict(d=(-0.5, -0.66, -0.06), gd=(0.1, -1, 0.0), larga=0.36, lean=6, giro=-20, mira=-4),
    'porte': dict(d=(-0.5, -0.72, -0.6), gd=(0.52, -0.84, 0.02), larga=0.34, lean=4, giro=-10),
    'cadera': dict(d=(-0.66, -0.42, -0.9), gd=(0.2, -1, 0.0), larga=0.32, sube=0.15, lean=5, giro=-14, zanja=1),
    'guardia': dict(d=(-1.2, -0.3, 0.1), fd=(-0.55, -0.2, 1), i=(0.55, -0.95, -0.4), lean=8, giro=-14, zanja=1),
    'gemelas': dict(d=(-1.15, -0.7, -0.35), fd=(-0.7, -0.45, 0.75), i=(1.1, -0.95, -0.35), fi=(0.6, -0.6, 0.55), gi=(0.1, -1, 0), lean=10, giro=-6, zanja=1),
}


def postura(nombre): return {**C.POSES[nombre], **POSES.get(nombre, {})} if nombre not in POSES else POSES[nombre]


def milimetros(R):
    import re
    if R['equipo'] in ALTURA_EQUIPO and not R['heroe']: b = ALTURA_EQUIPO[R['equipo']]
    else: b = 39
    for r, mm in ALTURAS:
        if re.search(r, R['agente']): return mm if R['equipo'] != 'scout-squad' else b + 0.5
    return b


def nominal(c): return c['tob'] + 0.965 * (c['muslo'] + c['tibia']) + c['torso'] + c['cuello'] + 0.27 * c['kc']


# ── superficies ──

ss = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
canal = lambda d, w: 1 - ss(np.abs(d), w * 0.35, w)


def secciones(filas):
    """Interpola con suavidad filas de (cx, cy, cz, rx, ry, e) y devuelve una función de v en 0..1."""
    Q = curva(np.array(filas, float), 8); t = np.linspace(0, 1, len(Q))
    return lambda v: [np.interp(v, t, Q[:, i]) for i in range(Q.shape[1])]


def arco(filas, grados, giro=0.0):
    """Superficie que envuelve un miembro: `u` recorre el arco y `v` sube por las secciones."""
    f = secciones(filas)

    def S(U, V):
        cx, cy, cz, rx, ry, e = f(V)
        a = np.radians(U * grados / 2 + giro); s, c = np.sin(a), np.cos(a)
        return np.stack([cx + np.sign(s) * np.abs(s) ** (2 / e) * rx, cy - np.sign(c) * np.abs(c) ** (2 / e) * ry, cz], -1)
    return S


def cupula(r, az, el, c=(0, 0, 0), e=2.2):
    """Casquete: `u` recorre ±az grados y `v` de el[0] a el[1]."""
    def S(U, V):
        a, b = np.radians(U * az), np.radians(el[0] + (el[1] - el[0]) * V)
        p = lambda x: np.sign(x) * np.abs(x) ** (2 / e)
        return np.stack([c[0] + p(np.sin(a)) * p(np.cos(b)) * r[0], c[1] - p(np.cos(a)) * p(np.cos(b)) * r[1], c[2] + p(np.sin(b)) * r[2]], -1)
    return S


def placa(o, S, slot, g=0.018, relieve=None, tinte=None, n=(56, 44), canto=0.009, m=None, forro=NEGRO, fuera=None, picado=0.0):
    """Da cuerpo a una superficie. `relieve(u, v, d)` levanta o hunde; `tinte(u, v, d)` cambia el material. `d`: distancia al borde."""
    nu, nv = (max(9, o.lados(k)) for k in n)
    w = lambda k: (lambda x: 0.45 * x + 0.55 * np.sin(x * math.pi / 2))(np.linspace(-1, 1, k))
    U, V = np.meshgrid(w(nu), (w(nv) + 1) / 2)
    P = S(U, V)
    Du, Dv = np.gradient(P, axis=1), np.gradient(P, axis=0)
    N = np.cross(Du, Dv); N /= np.maximum(1e-9, np.linalg.norm(N, axis=2, keepdims=True))
    signo = (N * (np.asarray(fuera, float) if fuera is not None else P - P.reshape(-1, 3).mean(0))).sum()
    if signo < 0: N = -N
    lu = np.concatenate([np.zeros((nv, 1)), np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2), 1)], 1)
    lv = np.concatenate([np.zeros((1, nu)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), 0)], 0)
    Dx, Dy = np.minimum(lu, lu[:, -1:] - lu), np.minimum(lv, lv[-1:] - lv)
    D = np.minimum(Dx, Dy)
    H = np.zeros_like(D) if relieve is None else np.broadcast_to(relieve(U, V, D), D.shape).astype(float).copy()
    if picado:
        # Corrosión: cráteres de distinto tamaño repartidos con semilla.
        az = np.random.default_rng(int(abs(P.sum()) * 1000) % 9999)
        for _ in range(int(17 * picado)):
            i, j = az.integers(2, nv - 2), az.integers(2, nu - 2); r = az.uniform(0.005, 0.021) * (1 + (az.random() > 0.85))
            d = np.linalg.norm(P - P[i, j], axis=2) / r; H += np.where(d < 1, -0.011 * (1 - d ** 2), 0.003 * np.exp(-((d - 1.12) / 0.14) ** 2))
    b = np.clip(1 - D / canto, 0, 1)
    H -= canto * (1 - np.sqrt(np.maximum(0, 1 - b * b)))
    vs = np.concatenate([(P + N * H[..., None]).reshape(-1, 3), (P - N * g).reshape(-1, 3)])
    k = nu * nv; i, j = np.meshgrid(np.arange(nv - 1), np.arange(nu - 1), indexing='ij'); q = (i * nu + j).ravel()
    sup = np.stack([q, q + 1, q + nu + 1, q + nu], 1); inf = np.stack([q + k, q + nu + k, q + nu + 1 + k, q + 1 + k], 1)
    bor = [*range(nu), *(x * nu + nu - 1 for x in range(1, nv)), *((nv - 1) * nu + x for x in range(nu - 2, -1, -1)), *(x * nu for x in range(nv - 2, 0, -1))]
    lad = np.array([(bor[x], bor[x] + k, bor[(x + 1) % len(bor)] + k, bor[(x + 1) % len(bor)]) for x in range(len(bor))])
    F = np.concatenate([sup, lad, inf])
    if signo < 0: F = F[:, ::-1]
    ini = len(o.s)
    Q, _ = rejilla(P); sq = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P.reshape(-1, 3)[bor + bor[:1]], axis=0), axis=1))]); nb = len(bor)
    T_ = np.concatenate([Q[sup], np.stack([np.stack([sq[:-1], np.zeros(nb)], 1), np.stack([sq[:-1], np.full(nb, g)], 1), np.stack([sq[1:], np.full(nb, g)], 1), np.stack([sq[1:], np.zeros(nb)], 1)], 1), Q[inf - k] * 0.45])
    if signo < 0: T_ = T_[:, ::-1]
    o.mas(vs, [tuple(int(x) for x in f) for f in F], slot, m, T_, np.concatenate([np.zeros(len(sup), int), 1 + np.arange(nb) * 4 // nb, np.full(len(inf), 5)]))
    if tinte is not None:
        c = lambda X: ((X[:-1, :-1] + X[1:, 1:]) / 2).ravel()
        T = np.broadcast_to(tinte(c(U), c(V), c(D)), len(sup)); borde = np.concatenate([T.reshape(nv - 1, nu - 1)[0], T.reshape(nv - 1, nu - 1)[:, -1], T.reshape(nv - 1, nu - 1)[-1][::-1], T.reshape(nv - 1, nu - 1)[:, 0][::-1]])
        o.s[ini:ini + len(sup)] = [int(x) for x in T]; o.s[ini + len(sup):ini + len(sup) + len(lad)] = [int(x) for x in borde[:len(lad)]]
    o.s[ini + len(sup) + len(lad):] = [forro] * len(inf)


def moldura(w=0.016, alto=0.007, fondo=0.0, lineas=()):
    """Reborde en relieve más canales: cada línea es una función (u, v) → distancia con signo."""
    def f(U, V, D):
        h = alto * (1 - ss(D, w * 0.8, w * 1.15)) - 0.0045 * canal(D - w * 1.5, w * 0.35) + fondo * ss(D, w * 1.6, w * 2.4)
        for l, a in lineas: h = h - 0.006 * canal(l(U, V), a)
        return h
    return f


def ribete(slot, otro, w): return lambda U, V, D: np.where(D < w, otro, slot)


def fuelle(o, a, b, r, n=7, slot=NEGRO, curva_=None, hondo=0.13):
    """Junta flexible de anillos entre dos puntos."""
    k = n * (6 if o.fino else 3); t = np.linspace(0, 1, k + 1)
    a, b = np.asarray(a, float), np.asarray(b, float)
    P = a + np.outer(t, b - a) if curva_ is None else np.stack([np.interp(t, np.linspace(0, 1, len(curva_)), np.array(curva_)[:, i]) for i in range(3)], 1)
    R = np.interp(t, np.linspace(0, 1, len(np.atleast_1d(r))), np.atleast_1d(r))
    o.loft(P, R * (1 - hondo * (0.5 - 0.5 * np.cos(t * n * 2 * math.pi)) ** 2), slot, n=30)


def perno(o, m, r=0.014, slot=METAL):
    with o.grupo(m):
        o.torno([(r, 0), (r, r * 0.35), (r * 0.82, r * 0.6), (0.001, r * 0.6)], slot, 14); o.torno([(r * 0.5, 0), (r * 0.5, r * 0.95), (r * 0.36, r * 1.1)], slot, 6)


def craneo(o, m=None, s=HUESO):
    """Calavera tallada de una pieza: cuencas, pómulos, nariz y dientes."""
    G = [(0.021, 0.044, -0.03, 0.0125, 0.0115), (0, 0.024, -0.02, 0.0055, 0.008), (0.022, 0.063, 0.008, 0.017, 0.0055), (0.037, 0.026, 0.0075, 0.0105, 0.008), (0.033, 0.008, -0.01, 0.0085, 0.013), (0, 0.004, 0.0065, 0.02, 0.012), (0.045, 0.06, -0.006, 0.012, 0.014)]
    di = lambda X, Z: -0.0045 * (np.cos(X * 620) > 0.55) * np.exp(-((Z - 0.004) / 0.0085) ** 4) * (np.abs(X) < 0.024) - 0.004 * np.exp(-((Z - 0.004) / 0.0016) ** 2) * (np.abs(X) < 0.026)
    K.tallar(o, s, m, (0.053, 0.062, 0.062, 0.046), G, lambda z: 0.56 + 0.44 * min(1, max(0, (z + 0.008) / 0.042)), n=(40, 34), surcos=di)


# ── estilo de cada capítulo o legión ──

def lacre(o, m, k=1.0):
    """Sello de pureza: lacre redondo prensado y una tira de pergamino que ondea."""
    with o.grupo(m @ en(k=k)):
        o.torno([(0.001, -0.004), (0.036, -0.004), (0.04, 0.003), (0.039, 0.011), (0.033, 0.016), (0.027, 0.014), (0.024, 0.009), (0.012, 0.009), (0.009, 0.013), (0.001, 0.014)], CARNE, 40, en(rx=90))
        for x, l, g, f in ((0.004, 0.2, 7, 0.0), (-0.01, 0.13, -9, 1.7)):
            G = [[(x + q * (0.021 - 0.003 * t) + math.sin(math.radians(g)) * t * l + 0.006 * math.sin(t * 6 + f), 0.002 - 0.011 * math.sin(t * 5.2 + f) * t - 0.003 * f, -0.018 - t * l + 0.005 * q * q * (t > 0.95)) for q in np.linspace(-1, 1, 9)] for t in np.linspace(0, 1, 26)]
            o.lamina(np.array(G), 0.004, PAPEL)


def estilo(R):
    eq = R['equipo']
    caos = eq in ('legionaries', 'murderwing', 'nemesis-claw', 'warpcoven')
    return dict(caos=caos, plaga=R['c'] == 'plaga', ligera=bool(R['E'].get('ligera')), gravis=R['peana'] >= 40 and R['d'] in ('pesado', 'lanzagranadas', 'puno_energia'), vigia=eq == 'deathwatch', condenado=eq == 'legion-of-the-damned',
                filo=ORO if caos or R['heroe'] and not R['E'].get('ligera') else None, pua=eq in ('legionaries', 'murderwing'), heroe=R['heroe'])


# ── piernas ──

def pierna(o, J, k, c, E):
    s = (-1, 1)[k]; cad, rod, pie = J['cad'][k], J['rod'][k], J['pies'][k]
    gr = 1.12 if E['gravis'] else 0.93 if E['ligera'] else 1.0; pi = 1.0 if E['plaga'] else 0.0
    tr = E['filo'] if E['caos'] else None
    with C.tramo(o, cad, rod):
        L = float(np.linalg.norm(rod - cad))
        fuelle(o, (0, 0.005, -0.02), (0, 0.01, L + 0.02), [0.1 * gr, 0.108 * gr, 0.085], 10)
        F = [(s * 0.012, -0.004, 0.035, 0.122, 0.13, 2.4), (s * 0.012, -0.008, L * 0.28, 0.138, 0.146, 2.4), (s * 0.006, -0.008, L * 0.6, 0.137, 0.144, 2.5), (0, -0.006, L * 0.86, 0.122, 0.128, 2.5)]
        F = [(a, b, z, x * gr, y * gr, e) for a, b, z, x, y, e in F]
        ln = [(lambda U, V: np.where((V > 0.16) & (V < 0.8), np.abs(U * s - 0.42) * 0.3, 1), 0.008), (lambda U, V: np.where((U * s > 0.42), np.abs(V - 0.5) * 0.3, 1), 0.008), (lambda U, V: np.where(np.abs(U) < 0.42, np.abs(V - 0.84 + U * U * 0.5) * 0.3, 1), 0.007)]
        placa(o, arco(F, 262, s * 16), PLACA, 0.02, moldura(0.015, 0.006, 0, ln), ribete(PLACA, tr, 0.014) if tr else None, (78, 52), picado=pi)
        # Panel del muslo con pernos.
        for z in (0.34, 0.66): perno(o, mirar((s * (0.15 * gr), -0.035, L * z), (s * 0.3, -0.08, L * z)), 0.012)
    with o.grupo(en(*rod, rz=s * 7)):
        r = (0.118 * gr, 0.137 * gr, 0.13 * gr)
        placa(o, cupula(r, 108, (-62, 78), (0, -0.018, 0.0), 2.25), PLACA, 0.02, lambda U, V, D: 0.008 * (1 - ss(D, 0.014, 0.02)) - 0.004 * canal(D - 0.026, 0.006), ribete(PLACA, ORO if tr or E['heroe'] else METAL, 0.016) if tr or E['heroe'] else None, (60, 48), picado=pi)
        for q in (-1, 1):
            o.torno([(0.05, 0), (0.054, 0.006), (0.054, 0.018), (0.046, 0.026), (0.03, 0.026), (0.026, 0.018), (0.001, 0.018)], METAL, 24, en(q * 0.098 * gr, 0.012, 0, ry=q * 90)); perno(o, en(q * (0.098 * gr + 0.016), 0.012, 0, ry=q * 90), 0.02, ORO)
        if E['pua']: o.torno([(0.03, 0), (0.024, 0.03), (0.001, 0.12)], HOJA, 12, en(0, -0.12 * gr, 0.03, rx=68))
    with C.tramo(o, rod, pie):
        L = float(np.linalg.norm(pie - rod))
        fuelle(o, (0, 0.01, 0), (0, 0.0, L), [0.082, 0.1, 0.1], 9)
        F = [(0, -0.014, -0.03, 0.135, 0.144, 2.45), (0, -0.01, L * 0.06, 0.122, 0.131, 2.45), (0, 0.004, L * 0.26, 0.128, 0.139, 2.5), (0, 0.01, L * 0.55, 0.153, 0.164, 2.55), (0, 0.008, L * 0.8, 0.164, 0.177, 2.6), (0, 0.004, L * 0.9, 0.158, 0.17, 2.6)]
        F = [(a, b, z, x * gr, y * gr, e) for a, b, z, x, y, e in F]
        liso = E['ligera']
        ln = [(lambda U, V: np.where((V > 0.2) & (V < 0.86), (np.abs(U) - 0.2 - 0.05 * V) * 0.32, 1), 0.009), (lambda U, V: np.where(np.abs(U) > 0.24, (V - 0.24 - 0.1 * np.abs(U)) * 0.42, 1), 0.008), (lambda U, V: np.where(np.abs(U) > 0.5, (V - 0.74) * 0.42, 1), 0.007)]
        base_ = moldura(0.02, 0.009, 0, ln)
        rel = lambda U, V, D: base_(U, V, D) + 0.007 * (1 - ss(np.abs(U), 0.17 + 0.05 * V, 0.2 + 0.05 * V)) * ss(V, 0.2, 0.25) * (1 - ss(V, 0.82, 0.87))
        placa(o, arco(F, 318), PLACA, 0.022, rel, ribete(PLACA, tr, 0.019) if tr else None, (96, 66), picado=pi * 1.3)
        # Ventilación lateral y pistones del gemelo.
        for z in (0.5, 0.57, 0.64): o.caja(0.016, 0.06, 0.016, NEGRO, en(s * 0.15 * gr, 0.01, L * z, ry=s * 10), r=0.005)
        o.caja(0.075, 0.05, L * 0.56, METAL, en(0, 0.152 * gr, L * 0.5), r=0.018, n=3)
        for q in (-1, 1):
            o.torno([(0.013, 0), (0.013, L * 0.42), (0.021, L * 0.43), (0.021, L * 0.72), (0.016, L * 0.74)], METAL, 14, en(q * 0.046, 0.186 * gr, L * 0.1)); o.torno([(0.024, 0), (0.024, 0.02)], ORO, 14, en(q * 0.046, 0.186 * gr, L * 0.76))
        if k == 0 and not E['caos'] and not E['plaga']:
            o.calca('galon', en(0, -0.15, L * 0.52, rx=180), 0.12, 0.12, 0.1)
        if k == 0 and not liso and not E['caos'] and (E['heroe'] or o.semilla % 3 == 0) and not E['plaga']:
            # Rodela ceremonial de latón bajo la rodilla, con alas caídas y calavera.
            f = lambda x, z: -(0.147 * gr + 0.012 + np.clip(-z, 0, 0.3) * 0.1) * math.sqrt(max(0.05, 1 - (x / 0.165) ** 2)) + 0.002
            with o.grupo(en(0, 0, L * 0.3, ry=180)):
                o.loft([(x, f(x, 0.06) + 0.018 * abs(x) * 9 * 0.1 + 0.002, 0.064 - 1.6 * x * x) for x in np.linspace(-0.115, 0.115, 11)], [(0.012, 0.009)] * 11, ORO, n=14, suave=3, arriba=(0, 0, 1))
                for s2 in (-1, 1):
                    for q in range(7):
                        x0, x1 = s2 * (0.016 + q * 0.0135), s2 * (0.022 + q * 0.0165); z0, z1 = 0.052 - 1.6 * x0 * x0, -0.15 + q * 0.0165
                        o.loft([(x0 + (x1 - x0) * t, f(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) - 0.005, z0 + (z1 - z0) * t) for t in np.linspace(0, 1, 6)], [(0.0085, 0.006), (0.0095, 0.0075), (0.0095, 0.0075), (0.009, 0.007), (0.0075, 0.006), (0.002, 0.002)], ORO, n=12, suave=3, arriba=(0, -1, 0))
                craneo(o, en(0, f(0, 0) + 0.022, -0.02, k=0.72), ORO)
    with o.grupo(en(pie[0], pie[1], max(0.0, pie[2] - c['tob']), rz=s * 15, k=(gr * 1.3, gr * 1.24, 1.14))): bota(o, E, tr)


def bota(o, E, tr=None):
    o.caja(0.19, 0.19, 0.045, NEGRO, en(0, -0.13, 0.0225), r=0.016, n=3); o.caja(0.165, 0.13, 0.05, NEGRO, en(0, 0.06, 0.025), r=0.016, n=3)
    for i in range(5): o.caja(0.2, 0.014, 0.016, NEGRO, en(0, -0.2 + i * 0.036, 0.008), r=0.004)
    fuelle(o, (0, 0.03, 0.06), (0, 0.02, 0.17), [0.092, 0.1], 3)
    o.loft([(0, 0.125, 0.075), (0, 0.06, 0.1), (0, -0.04, 0.1), (0, -0.13, 0.072)], [(0.07, 0.05), (0.086, 0.07), (0.09, 0.068), (0.085, 0.045)], PLACA, n=40, e=2.7, suave=5, arriba=(0, 0, 1))
    # Empeine en dos lamas y puntera redonda.
    for i, (y, z) in enumerate(((-0.02, 0.118), (-0.07, 0.1))):
        o.loft([(-0.093, y + 0.01, z - 0.06), (-0.07, y, z - 0.012), (0, y - 0.006, z + 0.008), (0.07, y, z - 0.012), (0.093, y + 0.01, z - 0.06)], [(0.03, 0.011)] * 5, PLACA, n=16, e=3, suave=6, arriba=(0, -1, 0.35))
    placa(o, cupula((0.096, 0.105, 0.078), 104, (-4, 88), (0, -0.14, 0.034), 2.3), PLACA, 0.014, lambda U, V, D: 0.006 * (1 - ss(D, 0.012, 0.017)), ribete(PLACA, tr or METAL, 0.013) if tr or E['heroe'] else None, (52, 34), 0.006, fuera=(0, -0.3, 1), picado=0.5 if E['plaga'] else 0)
    for q in (-1, 1): perno(o, en(q * 0.092, 0.03, 0.085, ry=q * 90), 0.018)


# ── brazos ──

def brazo(o, J, k, c, E, mano=True):
    s = (-1, 1)[k]; a, b, m = J['hom'][k], J['cod'][k], J['man'][k]
    gr = 1.1 if E['gravis'] else 0.94 if E['ligera'] else 1.0; pi = 0.7 if E['plaga'] else 0.0
    pl = METAL if E['vigia'] and k == 1 else PLACA; tr = E['filo'] if E['caos'] else None
    o.bola(0.094 * gr, 0.094 * gr, 0.094 * gr, NEGRO, en(*a), n=34)
    with C.tramo(o, a, b):
        L = float(np.linalg.norm(b - a))
        fuelle(o, (0, 0, -0.01), (0, 0, L + 0.015), [0.076 * gr, 0.084 * gr, 0.074 * gr], 8)
        F = [(0, 0, L * 0.22, 0.09 * gr, 0.09 * gr, 2.3), (0, 0, L * 0.5, 0.098 * gr, 0.1 * gr, 2.3), (0, 0, L * 0.8, 0.088 * gr, 0.09 * gr, 2.3)]
        # La placa mira hacia fuera del cuerpo.
        fu = (np.linalg.inv(mirar(a, b, (0, 1, 0))[:3, :3]) @ np.array([s, -0.35, 0.25])); gi = math.degrees(math.atan2(fu[0], -fu[1]))
        placa(o, arco(F, 190, gi), pl, 0.014, moldura(0.011, 0.005), ribete(pl, tr, 0.01) if tr else None, (48, 30), picado=pi)
    d = normal(b - (a + m) / 2)
    with o.grupo(mirar(b - d * 0.02, b + d, (0, 0, 1))):
        o.bola(0.074 * gr, 0.074 * gr, 0.06, NEGRO, n=24)
        o.torno([(0.066 * gr, 0.03), (0.07 * gr, 0.044), (0.06 * gr, 0.066), (0.042 * gr, 0.076), (0.038 * gr, 0.07), (0.001, 0.074)], pl, 28)
    with C.tramo(o, b, m):
        L = float(np.linalg.norm(m - b))
        o.torno([(0.06, 0.02), (0.066, L * 0.5), (0.055, L * 0.96)], NEGRO, 24)
        F = [(0, 0, L * 0.1, 0.08 * gr, 0.084 * gr, 2.6), (0, 0, L * 0.3, 0.1 * gr, 0.106 * gr, 2.7), (0, 0, L * 0.58, 0.098 * gr, 0.103 * gr, 2.7), (0, 0, L * 0.84, 0.079 * gr, 0.084 * gr, 2.6)]
        ln = [(lambda U, V: np.where((V > 0.2) & (V < 0.8), (np.abs(U) - 0.5) * 0.28, 1), 0.007), (lambda U, V: np.where(np.abs(U) < 0.5, (V - 0.24) * 0.2, 1), 0.006), (lambda U, V: np.where(np.abs(U) < 0.5, (V - 0.78) * 0.2, 1), 0.006)]
        placa(o, arco(F, 336, s * 90), pl, 0.016, moldura(0.014, 0.006, 0, ln), ribete(pl, tr, 0.013) if tr else None, (80, 46), picado=pi)
        o.torno([(0.07, 0), (0.08, 0.006), (0.08, 0.022), (0.07, 0.028)], METAL, 32, en(0, 0, L * 0.86))
        perno(o, en(s * 0.1 * gr, 0, L * 0.42, ry=s * 90), 0.014, ORO)


def guante(o, M, k=1.0, filo=False, slot=PLACA):
    """Guantelete cerrado sobre una empuñadura: palma flexible y falanges acorazadas."""
    with o.grupo(M @ en(k=k)):
        z = 0 if filo else -0.025
        o.caja(0.064, 0.062, 0.084, NEGRO, en(0.004, 0.014, z - 0.01), r=0.022, n=3)
        o.caja(0.024, 0.07, 0.088, slot, en(0.044, 0.014, z - 0.008, rz=-4), r=0.01, n=3, t=(1, 0.9))
        for i in range(4):
            q = 0.027 - i * 0.0222 + z
            for x, y, an, al, g in ((0.046, -0.022, 0.022, 0.034, -8), (0.014, -0.045, 0.044, 0.02, 6), (-0.026, -0.03, 0.019, 0.034, 20)):
                o.caja(an, al, 0.0195, slot, en(x, y, q, rz=g), r=0.0075, n=3)
            o.bola(0.0105, 0.0105, 0.0098, METAL, en(0.041, -0.041, q), n=10)
        o.loft([(-0.02, 0.022, z + 0.02), (-0.046, -0.01, z + 0.038), (-0.02, -0.046, z + 0.05)], [(0.016, 0.018), (0.0155, 0.016), (0.012, 0.012)], slot, n=14, suave=5)
        o.torno([(0.036, 0), (0.043, 0.006), (0.043, 0.024), (0.037, 0.03)], slot, 22, en(0.006, 0.045, z - 0.01, rx=-90))


# ── tronco ──

CORAZA = [(0, -0.012, -0.165, 0.178, 0.148, 2.5), (0, -0.02, -0.09, 0.222, 0.19, 2.5), (0, -0.026, 0.0, 0.265, 0.218, 2.55), (0, -0.02, 0.085, 0.272, 0.212, 2.5), (0, 0.0, 0.16, 0.222, 0.165, 2.4)]


def pecho(gr=1.0):
    f = secciones([(a, b * 1.0, z, x * gr, y * gr, e) for a, b, z, x, y, e in CORAZA]); v = np.linspace(0, 1, 60); cx, cy, cz, rx, ry, e = f(v)

    def y(x, z):
        i = lambda q: float(np.interp(z, cz, q)); t = max(0.02, 1 - (abs(x) / i(rx)) ** i(e))
        return i(cy) - i(ry) * t ** (1 / i(e))
    return y


def alas_relieve(o, y, ancho=0.19, k=1.0, caida=1.0, centro='craneo', slot=ORO):
    """Par de alas abiertas en dos capas de plumas, pegadas a la superficie `y(x, z)`."""
    for s in (-1, 1):
        for fila, (n, l0, an) in enumerate(((7, 1.0, 0.0125), (6, 0.66, 0.0115))):
            for i in range(n):
                t = i / (n - 1); ang = math.radians(28 - 78 * t * caida); lg = ancho * l0 * (1 - 0.42 * t)
                P = []
                for q in np.linspace(0.1, 1, 6):
                    x = s * (0.022 * k + math.cos(ang) * lg * q * 0.96); z = (0.034 * k - t * 0.05 * k) + math.sin(ang) * lg * q * 0.62 + 0.02 * k * math.sin(q * 2.4) * (1 - t)
                    P.append((x, y(x, z) - 0.006 - 0.005 * fila, z))
                r = an * k * (1.25 - 0.3 * t)
                o.loft(P, [(r * 0.7, 0.006), (r, 0.0075), (r * 1.08, 0.0075), (r, 0.007), (r * 0.8, 0.006), (r * 0.18, 0.003)], slot, n=14, e=2.4, suave=3, arriba=(0, -1, 0))
        o.loft([(s * 0.012 * k, y(0, 0.03 * k) - 0.012, 0.03 * k), (s * ancho * 0.45, y(ancho * 0.45, 0.07 * k) - 0.013, 0.065 * k), (s * ancho * 0.92, y(ancho * 0.92, 0.1 * k) - 0.008, 0.098 * k)], [(0.014 * k, 0.01), (0.012 * k, 0.009), (0.004 * k, 0.004)], slot, n=14, suave=6, arriba=(0, -1, 0))
    if centro == 'craneo': craneo(o, en(0, y(0, 0) + 0.022 * k, -0.03 * k, k=0.82 * k), slot)
    else:
        o.bola(0.026 * k, 0.018, 0.034 * k, LUZ, en(0, y(0, 0) - 0.01, 0.0), n=22); o.aro(0.031 * k, 0.006 * k, slot, en(0, y(0, 0) - 0.006, 0.0, rx=90), n=30, escala=(1, 1.25))


def relicario(o, m, k=1.0):
    """Estuche ceremonial que cuelga del cinto, con tres cráneos diminutos."""
    with o.grupo(m @ en(k=k)):
        o.perfil([(-0.04, 0.06), (0.04, 0.06), (0.046, -0.1), (0, -0.125), (-0.046, -0.1)], 0.02, NEGRO, b=0.006)
        for s in (-1, 1): o.tubo([(s * 0.012, -0.006, 0.084), (s * 0.044, -0.006, 0.05), (s * 0.049, -0.006, -0.1), (0, -0.006, -0.13)], 0.0085, ORO, 12, 6)
        for z in (0.026, -0.028, -0.08): craneo(o, en(0, 0.004, z - 0.012, k=0.42), HUESO)


def torso(o, J, c, R, E):
    gr = 1.08 if E['gravis'] else 0.95 if E['ligera'] else 1.0; pi = 1.0 if E['plaga'] else 0.0; tr = E['filo'] if E['caos'] else None
    emb = R['emb']
    with o.grupo(J['M0']):
        o.caja(0.27, 0.22, 0.17, NEGRO, en(0, 0, 0.0), r=0.06, n=4)
        # Escudo de la ingle, faldar lateral y cinturón.
        placa(o, arco([(0, -0.03, -0.155, 0.04, 0.085, 2.3), (0, -0.03, -0.1, 0.072, 0.105, 2.4), (0, -0.02, -0.02, 0.105, 0.125, 2.5), (0, -0.01, 0.055, 0.135, 0.135, 2.5)], 170), PLACA, 0.018, moldura(0.014, 0.006), ribete(PLACA, tr, 0.013) if tr else None, (48, 40), fuera=(0, -1, 0), picado=pi)
        for s in (-1, 1):
            placa(o, arco([(s * 0.075, -0.012, -0.175, 0.232, 0.185, 2.6), (s * 0.055, -0.006, -0.05, 0.212, 0.17, 2.6), (s * 0.02, 0, 0.05, 0.168, 0.148, 2.6)], 50, s * 78), PLACA, 0.018, moldura(0.014, 0.007), ribete(PLACA, tr or (LIBREA if E['heroe'] else PLACA), 0.014), (30, 34), fuera=(s, 0, 0), picado=pi)
        o.loft([(0, 0, 0.055), (0, 0, 0.066), (0, 0, 0.112), (0, 0, 0.123)], [(0.172, 0.142), (0.18, 0.15), (0.18, 0.15), (0.172, 0.142)], CUERO, n=56, e=2.6)
        for z in (0.06, 0.118): o.aro(0.177, 0.0045, NEGRO, en(0, 0, z, k=(1, 0.84, 1)), n=60, k=6)
        o.caja(0.118, 0.03, 0.088, ORO, en(0, -0.152, 0.09), r=0.012, n=3)
        for s in (-1, 1): o.caja(0.03, 0.036, 0.1, ORO, en(s * 0.067, -0.149, 0.09, rz=s * 14), r=0.01, n=3)
        o.torno([(0.032, 0), (0.034, 0.006), (0.028, 0.012), (0.024, 0.012), (0.022, 0.006), (0.001, 0.008)], ORO, 30, en(0, -0.166, 0.09, rx=90))
        if E['caos']: C.emblema(o, emb, en(0, -0.18, 0.09), 0.3)
        for x, g, al in ((-0.158, 32, 0.085), (0.168, -38, 0.095), (0.125, -22, 0.075)):
            o.caja(0.066, 0.05, al, CUERO, en(x, -0.12 + abs(x) * 0.18, 0.066, rz=-g), r=0.014, n=3); o.caja(0.072, 0.056, 0.032, CUERO, en(x, -0.122 + abs(x) * 0.18, 0.066 + al * 0.36, rz=-g), r=0.01, n=3); o.bola(0.007, 0.007, 0.007, ORO, en(x * 1.04, -0.152 + abs(x) * 0.18, 0.066 + al * 0.25), n=10)
        # Portacargadores en la cadera izquierda.
        o.caja(0.05, 0.085, 0.16, NEGRO, en(0.19, 0.02, -0.03, ry=-8), r=0.012, n=3); o.caja(0.056, 0.092, 0.03, METAL, en(0.185, 0.02, 0.055, ry=-8), r=0.008, n=3)
        if E['heroe']: relicario(o, en(0.098, -0.2, -0.045, rz=14, ry=-5), 1.15)
    Mc = J['Mc']
    with o.grupo(Mc):
        T = c['torso']
        fuelle(o, (0, 0, -T + 0.08), (0, 0, -0.1), [0.15, 0.165], 6)
        for i in range(3):
            z = -T + 0.13 + i * 0.05
            placa(o, arco([(0, -0.012, z, 0.15 + i * 0.01, 0.138 + i * 0.008, 2.5), (0, -0.016, z + 0.032, 0.16 + i * 0.01, 0.15 + i * 0.008, 2.5), (0, -0.012, z + 0.064, 0.154 + i * 0.01, 0.142 + i * 0.008, 2.5)], 148 + i * 10), PLACA if not E['ligera'] else NEGRO, 0.014, moldura(0.009, 0.005), None, (48, 14), 0.006, fuera=(0, -1, 0), picado=pi * 0.5)
        sec = [(a, b, z, x * gr, y * gr, e) for a, b, z, x, y, e in CORAZA]
        arco_ = lambda U, V: np.where(np.abs(U) < 0.86, (V - 0.3 - 0.16 * np.abs(U) ** 1.6) * 0.4, 1)
        base_ = moldura(0.018, 0.008, 0, [(arco_, 0.01), (lambda U, V: np.where((V < 0.3), np.abs(U) * 0.45, 1), 0.007)])
        pect = lambda U, V, D: base_(U, V, D) + 0.016 * np.exp(-((np.abs(U) - 0.34) / 0.24) ** 2 - ((V - 0.62) / 0.2) ** 2) - 0.008 * np.exp(-(U / 0.055) ** 2) * ss(V, 0.34, 0.5)
        placa(o, arco(sec, 206), PLACA, 0.026, pect, ribete(PLACA, tr, 0.017) if tr else None, (128, 84), 0.012, picado=pi * 1.5)
        placa(o, arco([(a, b + 0.01, z, x * 0.985, y * 0.97, e) for a, b, z, x, y, e in sec], 176, 180), PLACA, 0.024, moldura(0.016, 0.007, 0, [(lambda U, V: np.where(V < 0.8, np.abs(U) * 0.4, 1), 0.01)]), None, (70, 50), 0.011, picado=pi)
        y = pecho(gr)
        for s in (-1, 1):
            C.trenza(o, [(s * 0.1, -0.15, -0.16), (s * 0.19, -0.13, -0.2), (s * 0.2, 0.02, -0.2)], 0.021); C.trenza(o, [(s * 0.05, -0.14, -0.19), (s * 0.15, -0.15, -0.245), (s * 0.19, -0.02, -0.26)], 0.016)
            perno(o, mirar((s * 0.205 * gr, y(s * 0.205 * gr, -0.03) + 0.004, -0.03), (s * 0.33, y(s * 0.205, -0.03) - 0.2, -0.03)), 0.017, METAL)
        if E['plaga']:
            o.bola(0.2, 0.19, 0.17, CARNE, en(0, -0.075, -0.21), n=52)
            az = np.random.default_rng(o.semilla + 1)
            for i in range(26):
                a, q = az.uniform(-1.25, 1.25), az.uniform(-0.9, 0.9); r = az.uniform(0.01, 0.027)
                o.bola(r, r, r * 0.9, CARNE if i % 3 else HUESO, en(math.sin(a) * math.cos(q) * 0.2, -0.075 - math.cos(a) * math.cos(q) * 0.19, -0.21 + math.sin(q) * 0.17), n=14)
            C.emblema(o, emb, en(0, y(0, 0.05) - 0.01, 0.05), 1.0)
        elif emb == 'ala': alas_relieve(o, y, 0.232 * gr, 1.4, centro='craneo' if R['heroe'] or o.semilla % 2 else 'gema')
        elif emb == 'craneo' and not E['caos']: alas_relieve(o, y, 0.17 * gr, 1.05, caida=0.8)
        elif emb == 'llama' and not E['caos']:
            for s in (-1, 1): o.tubo([(s * 0.03, y(0.03, 0.0) - 0.01, -0.01), (s * 0.11, y(0.11, 0.03) - 0.01, 0.03), (s * 0.17, y(0.17, 0.1) - 0.008, 0.1)], [0.014, 0.011, 0.003], HUESO, 12, 6)
            for i in range(5): o.tubo([(s * (0.02 + i * 0.006), y(0.05, 0.05 - i * 0.03) - 0.009, 0.055 - i * 0.032) if q == 0 else (s * (0.1 + 0.01 * q), y(0.12, 0.05 - i * 0.03) - 0.008, 0.06 - i * 0.032 - 0.012 * q) for s in (1,) for q in (0, 1, 2)], 0.0085, HUESO, 10, 5)
            for i in range(5): o.tubo([(-0.02 - i * 0.006, y(0.05, 0.05 - i * 0.03) - 0.009, 0.055 - i * 0.032), (-0.11, y(0.12, 0.05 - i * 0.03) - 0.008, 0.048 - i * 0.032), (-0.12, y(0.12, 0.05 - i * 0.03) - 0.008, 0.036 - i * 0.032)], 0.0085, HUESO, 10, 5)
            craneo(o, en(0, y(0, 0.02) + 0.03, 0.02, k=0.9), HUESO)
        else: C.emblema(o, emb, en(0, y(0, 0.05) - 0.012, 0.05), 1.35)
        # Gorjal: anillo grueso que protege la mandíbula, más bajo por delante.
        alto = 0.075 if E['ligera'] else 0.14
        pr = [(0.112, -0.01), (0.145, 0.0), (0.162, alto * 0.35), (0.17, alto * 0.78), (0.169, alto * 0.94), (0.163, alto), (0.154, alto * 0.95), (0.149, alto * 0.72), (0.138, alto * 0.3), (0.118, 0.018)]
        o.torno(pr, PLACA, 72, en(0, -0.014, 0.108, rx=15, k=(1.08, 1.06, 1)))
        o.torno([(0.164, 0), (0.1765, 0.004), (0.1765, 0.016), (0.166, 0.02)], tr or (ORO if E['heroe'] or E['plaga'] else PLACA), 72, en(0, -0.014, 0.108, rx=15, k=(1.08, 1.06, 1)) @ en(0, 0, alto * 0.72))
        fuelle(o, (0, -0.01, 0.1), (0, -0.03, 0.26), [0.098, 0.09], 4)


def mochila(o, J, E, R):
    """Generador dorsal: bloque con rejillas, cilindro superior y dos toberas orientables."""
    gr = 1.08 if E['gravis'] else 1.0; tr = E['filo'] if E['caos'] else None; pi = 0.6 if E['plaga'] else 0
    with o.grupo(J['Mc'] @ en(0, 0.235, 0.03, k=gr)):
        o.caja(0.1, 0.12, 0.2, NEGRO, en(0, -0.03, 0), r=0.02)
        o.caja(0.33, 0.15, 0.27, PLACA, en(0, 0.065, 0.0), r=0.04, n=5, t=(1.12, 1))
        placa(o, arco([(0, 0.0, -0.13, 0.105, 0.16, 5), (0, 0.0, 0.11, 0.115, 0.165, 5)], 150, 180), PLACA, 0.02, moldura(0.014, 0.008), ribete(PLACA, tr or METAL, 0.013), (44, 44), fuera=(0, 1, 0))
        for i in range(6): o.caja(0.13, 0.022, 0.014, NEGRO, en(0, 0.168, -0.085 + i * 0.03, rx=-24), r=0.004, n=2)
        # Cilindro del reactor con aros y tapas.
        o.torno([(0.05, 0), (0.066, 0.008), (0.07, 0.02), (0.07, 0.32), (0.066, 0.332), (0.05, 0.34)], PLACA, 40, en(-0.17, 0.05, 0.205, ry=90))
        for x in (-0.11, 0.0, 0.11): o.torno([(0.071, 0), (0.078, 0.004), (0.078, 0.02), (0.071, 0.024)], tr or METAL, 40, en(x - 0.012, 0.05, 0.205, ry=90))
        for x in (-0.055, 0.055): o.torno([(0.016, 0), (0.018, 0.012), (0.012, 0.02)], METAL, 14, en(x, 0.05, 0.272))
        for s in (-1, 1):
            o.bola(0.1, 0.098, 0.1, PLACA, en(s * 0.235, 0.055, 0.215), n=44)
            o.aro(0.0995, 0.0055, tr or METAL, en(s * 0.235, 0.055, 0.215, ry=90 + s * 12), n=48, k=8)
            with o.grupo(en(s * 0.235, 0.055, 0.215) @ en(rx=-96, ry=s * 10)):
                o.torno([(0.062, 0.05), (0.078, 0.085), (0.083, 0.1), (0.083, 0.13), (0.076, 0.137), (0.066, 0.13), (0.056, 0.09), (0.001, 0.088)], METAL, 40)
                for i in range(7): o.caja(0.11, 0.006, 0.012, NEGRO, en(0, -0.045 + i * 0.015, 0.108), r=0.002)
            o.torno([(0.032, 0), (0.042, 0.014), (0.042, 0.15), (0.036, 0.16), (0.036, 0.18), (0.026, 0.19)], METAL, 26, en(s * 0.118, 0.085, -0.3))
            for z in (0.03, 0.075, 0.12): o.aro(0.0425, 0.004, NEGRO, en(s * 0.118, 0.085, -0.3 + z), n=28, k=6)
            C.trenza(o, [(s * 0.12, 0.12, -0.1), (s * 0.19, 0.12, -0.16), (s * 0.2, -0.02, -0.2), (s * 0.16, -0.14, -0.22)], 0.015)
            o.remaches([(s * 0.15, 0.142, z) for z in (-0.09, 0.0, 0.09)], 0.008, METAL, (0, 1, 0))
            o.calca('numeral' if s > 0 else 'oficio', en(s * 0.148, 0.145, 0.05, rz=180), 0.07, 0.07, 0.05)
        if 'capitan' in R['agente'] or 'senor' in R['agente']:
            # Halo de mando: aro con rayos sobre el generador.
            o.aro(0.075, 0.011, ORO, en(0, 0.05, 0.36, rx=90), n=44, k=10)
            for i in range(12): o.torno([(0.011, 0), (0.008, 0.02), (0.001, 0.05 if i % 2 else 0.032)], ORO, 10, en(0, 0.05, 0.36, ry=i * 30) @ en(0, 0, 0.082))
            craneo(o, en(0, 0.082, 0.35, k=0.8), ORO)
        if E['plaga']:
            for i in range(3): o.loft([(-0.09 + i * 0.09, 0.05, 0.24), (-0.09 + i * 0.09 + 0.01 * (i - 1), 0.07, 0.34 + 0.03 * (i % 2)), (-0.09 + i * 0.09 + 0.03 * (i - 1), 0.09, 0.4 + 0.05 * (i % 2))], [0.03, 0.034, 0.028], HUESO, n=22, suave=5, pliegue=lambda a, t: 1 + 0.08 * np.sin(a * 5 + t * 9))
        if E['pua']:
            for s in (-1, 1):
                for i in range(3): o.torno([(0.016, 0), (0.012, 0.03), (0.001, 0.1)], HOJA, 10, en(s * 0.235, 0.055, 0.215, ry=s * (20 + i * 32)) @ en(0, 0, 0.095))


# ── hombreras ──

def hombrera(o, J, k, E, R, est, slot, trim=ORO):
    s = (-1, 1)[k]; gr = 1.14 if E['gravis'] else 0.84 if E['ligera'] else 1.0
    rx, ry, rz = 0.188 * gr, 0.216 * gr, 0.212 * gr
    M = J['Mc'] @ en(s * (J['c']['homb'] + 0.008 * gr), 0.004, J['c']['hz'] - 0.012, ry=s * 11)
    # En los dos comandos con pintura de exposición, la hombrera va entera del capítulo y el bando se lee en la banda interior.
    banda = R['equipo'] in ('angels-of-death', 'plague-marines')
    if banda: slot = PLACA
    if E['vigia'] and k == 1: slot, trim = METAL, METAL
    p = lambda x, e=2.25: np.sign(x) * np.abs(x) ** (2 / e)

    def S(U, V, h=0.0):
        """`u`: de delante a atrás. `v`: del borde inferior, por encima del hombro, hasta el cuello."""
        q = U * 0.9; r = np.maximum(0.05, 1 - np.abs(q) ** 2.5) ** (1 / 2.5)
        b = np.radians(-46 + (46 + 124) * V); caido = 1 + 0.1 * (1 - V) * (1 - U * U)
        return np.stack([s * (p(np.cos(b)) * r * rx * caido + 0.012), q * ry, p(np.sin(b)) * r * rz], -1)
    w = 0.036 * gr
    dist = lambda U, V, D: np.where(V > 0.94, 1.0, D)
    base_ = lambda U, V, D: 0.01 * (1 - ss(D, w * 0.86, w * 1.1)) - 0.005 * canal(D - w * 1.28, 0.007) - 0.005 * canal(D - w * 0.48, 0.006)
    if E['ligera']: w = 0.014
    with o.grupo(M):
        placa(o, S, slot, 0.024, base_, lambda U, V, D: np.where(D < w * 0.98, trim, np.where((D > w * 1.2) & (D < w * 1.62) & (V < 0.8), LIBREA, slot)) if banda else np.where(D < w * 0.98, trim, slot), (104, 92), 0.011, fuera=(s, 0, 0.6), picado=1.4 if E['plaga'] else 0)
        pun = lambda u, v, h=0.0: (lambda a, b, c: a + normal(np.cross(b - a, c - a)) * h * np.sign(np.dot(np.cross(b - a, c - a), a)))(*(S(np.array(x), np.array(y)) for x, y in ((u, v), (u + 0.01, v), (u, v + 0.01))))
        for u in (-0.95, 0.95):
            for v in (0.16, 0.34, 0.52, 0.7): o.remaches([pun(u, v, 0.008)], 0.0075, METAL, tuple(pun(u, v, 0.1) - pun(u, v, 0.0)))
        C_ = lambda u, v, h=0.0: mirar(pun(u, v, h), pun(u, v, h + 0.1), (0, 0, 1))
        fr = en(s * rx * 0.72, 0, rz * 0.28, rz=s * 90) @ en(rx=-16)
        if est != 'puas' and est != 'bulbos': o.calca('emblema' if k else 'numeral', fr, 0.24 * gr, 0.24 * gr, 0.2)
        if est == 'craneo':
            with o.grupo(en(*pun(0, 0.36, -0.01), rz=s * 90)): craneo(o, en(0, 0.03, -0.01, k=1.15), HUESO)
        elif est == 'emblema':
            with o.grupo(en(*pun(0, 0.33, 0.004), rz=s * 90) @ en(rx=-8)): alas_relieve(o, lambda x, z: 1.44 * x * x, 0.1 * gr, 0.72, 0.9, 'craneo' if R['heroe'] else 'gema')
        elif est == 'puas':
            for u, v in ((0, 0.3), (-0.45, 0.45), (0.45, 0.45), (0, 0.58)): o.torno([(0.026, -0.012), (0.027, 0.006), (0.019, 0.03), (0.001, 0.125)], HOJA, 18, C_(u, v))
            for u in (-0.3, 0.0, 0.3): perno(o, C_(u, 0.17, 0.0), 0.014, trim)
        elif est == 'pergamino':
            with o.grupo(en(*pun(-0.62, 0.34, 0.012)) @ en(rz=s * 40)): lacre(o, en(), 1.15)
            o.aro(0.05, 0.007, ORO, C_(0.0, 0.42, 0.002), n=34, k=8)
        elif est == 'franja':
            with o.grupo(np.eye(4)): placa(o, lambda U, V: S(U * 0.16, 0.14 + V * 0.72) , LIBREA if slot != LIBREA else PLACA, 0.004, lambda U, V, D: 0.0095 + 0 * D, None, (16, 48), 0.006, fuera=(s, 0, 0.6))
        elif est == 'bulbos':
            az = np.random.default_rng(o.semilla + k)
            for i in range(15):
                u, v, r = az.uniform(-0.7, 0.7), az.uniform(0.18, 0.75), az.uniform(0.014, 0.036); o.bola(r, r, r * 0.8, CARNE if i % 4 else HUESO, C_(u, v, -0.004), n=20)
            o.tubo([pun(0.3, 0.3, 0.0), pun(0.1, 0.4, 0.035), pun(-0.15, 0.36, 0.0)], 0.013, CARNE, 12, 6)
        if E['caos'] and est != 'puas': C.cadena(o, [pun(u, 0.1 + 0.03 * math.cos(u * 3), 0.014) for u in (-0.8, -0.3, 0.3, 0.8)], 0.012, METAL)


# ── cascos ──

def casco(o, hocico=True, morro='rejilla', frente='craneo', slot=PLACA, optica=None, antena=False, blindaje=False):
    """Yelmo cerrado. La calota vuela sobre los visores y forma el ceño; la careta es una quilla con rejillas a los lados.

    `optica`: 'd', 'i' o 'triple' cambia un visor por un aparato de puntería. `blindaje`: placas de exterminio en ceja y carrillos.
    """
    o.bola(0.1, 0.112, 0.104, NEGRO, en(0, 0.004, 0.13), n=40)
    lim = lambda a: np.interp(np.abs(a), [0, 9, 24, 46, 62, 100, 180], [-3, -1, 4, 8, -10, -46, -38])

    def S(U, V):
        a = np.radians(U * 180); b = np.radians(lim(U * 180) + (89 - lim(U * 180)) * V); p = lambda x: np.sign(x) * np.abs(x) ** (2 / 2.25)
        vuelo = 1 + 0.075 * np.exp(-((V - 0.02) / 0.13) ** 2) * np.exp(-(U / 0.3) ** 4)
        return np.stack([p(np.sin(a)) * p(np.cos(b)) * 0.114 * vuelo, 0.006 - p(np.cos(a)) * p(np.cos(b)) * 0.131 * vuelo, 0.138 + p(np.sin(b)) * 0.123], -1)
    el = lambda U, V: lim(U * 180) + (89 - lim(U * 180)) * V
    banda = lambda U, V: np.abs(np.sin(np.radians(U * 180)) * np.cos(np.radians(el(U, V))))
    frontal = lambda U, V: np.maximum(banda(U, V) / 0.24, np.abs(el(U, V) - 52) / 24 + (np.abs(U) > 0.5) * 9)
    placa(o, S, slot, 0.018, lambda U, V, D: 0.0075 * (1 - ss(frontal(U, V), 0.9, 1.06)) - 0.004 * canal(frontal(U, V) - 1.24, 0.12) + 0.004 * (1 - ss(banda(U, V), 0.1, 0.14)) * (np.abs(U) > 0.5) - 0.0045 * canal((V - 0.12) * 0.4, 0.008) * (np.abs(U) < 0.3) - 0.004 * canal((np.abs(U) - 0.44) * 0.5, 0.008) * (V < 0.62), None, (132, 76), 0.007)
    o.loft([(-0.1, -0.045, 0.121), (-0.058, -0.104, 0.121), (0, -0.122, 0.118), (0.058, -0.104, 0.121), (0.1, -0.045, 0.121)], [(0.026, 0.008)] * 5, NEGRO, n=14, e=3, suave=6, arriba=(0, -1, 0))
    for s in (-1, 1):
        if optica == 'triple' or optica == ('i' if s > 0 else 'd'): continue
        with o.grupo(en(s * 0.0465, -0.1195, 0.1235, rz=s * 27) @ en(ry=-s * 19)):
            o.loft([(-0.035, 0.004, -0.001), (-0.014, -0.005, 0.0), (0.014, -0.006, 0.002), (0.036, 0.003, 0.002)], [(0.003, 0.003), (0.0115, 0.006), (0.0125, 0.006), (0.003, 0.003)], LUZ, n=22, suave=7, arriba=(0, 0, 1))
            o.tubo([(-0.04, 0.001, -0.002), (-0.012, -0.007, -0.0165), (0.02, -0.007, -0.014), (0.042, 0.001, 0.001)], 0.0042, METAL, 12, 7)
    if optica in ('d', 'i'):
        s = 1 if optica == 'i' else -1
        with o.grupo(en(s * 0.049, -0.105, 0.126, rz=s * 20)):
            o.torno([(0.022, 0), (0.03, 0.005), (0.03, 0.03), (0.026, 0.034), (0.026, 0.05), (0.031, 0.054), (0.031, 0.066), (0.025, 0.07), (0.021, 0.062), (0.001, 0.06)], METAL, 36, en(rx=90)); o.bola(0.02, 0.006, 0.02, LUZ, en(0, -0.062, 0), n=24)
            for i in range(8): o.caja(0.005, 0.016, 0.009, NEGRO, en(math.cos(i * 0.785) * 0.03, -0.016, math.sin(i * 0.785) * 0.03, ry=-i * 45), r=0.0015, n=2)
        o.caja(0.03, 0.075, 0.03, METAL, en(s * 0.1, -0.055, 0.148, rz=s * 24), r=0.008, n=3); C.trenza(o, [(s * 0.088, -0.09, 0.14), (s * 0.118, -0.04, 0.16), (s * 0.108, 0.02, 0.13)], 0.008)
    elif optica == 'triple':
        o.caja(0.15, 0.04, 0.062, METAL, en(0, -0.118, 0.126), r=0.014, n=4)
        for x, z, r in ((-0.041, 0.13, 0.027), (0.034, 0.142, 0.018), (0.046, 0.108, 0.0145)):
            o.torno([(r * 0.8, 0), (r, 0.004), (r, 0.032), (r * 1.12, 0.036), (r * 1.12, 0.046), (r * 0.9, 0.05), (r * 0.76, 0.042), (0.001, 0.04)], NEGRO, 34, en(x, -0.132, z, rx=90)); o.bola(r * 0.74, 0.005, r * 0.74, LUZ, en(x, -0.174, z), n=22)
    # Careta.
    if hocico:
        F = [(0, -0.05, -0.002, 0.05, 0.066, 2.5), (0, -0.058, 0.022, 0.062, 0.092, 2.3), (0, -0.056, 0.056, 0.07, 0.1, 2.15), (0, -0.046, 0.084, 0.082, 0.096, 2.3), (0, -0.038, 0.1, 0.09, 0.088, 2.5)]
    else: F = [(0, -0.04, 0.0, 0.058, 0.07, 2.5), (0, -0.042, 0.036, 0.074, 0.088, 2.4), (0, -0.038, 0.072, 0.085, 0.093, 2.4), (0, -0.034, 0.1, 0.092, 0.088, 2.5)]
    lado = lambda U, V: (np.abs(U) > 0.13) & (np.abs(U) < 0.47) & (V > 0.16 + 0.1 * np.abs(U)) & (V < 0.66 + 0.16 * np.abs(U))
    lamas = lambda U, V: np.where(lado(U, V), -0.0085 + 0.0105 * (np.cos((V * 1.0 - np.abs(U) * 0.28) * 54) > 0.05), 0.0)
    marco = lambda U, V: 0.004 * canal(np.maximum(np.maximum(0.13 - np.abs(U), np.abs(U) - 0.47), np.maximum(0.16 + 0.1 * np.abs(U) - V, V - 0.66 - 0.16 * np.abs(U))) - 0.03, 0.035) * ~lado(U, V)
    quilla = lambda U, V: 0.012 * np.exp(-(U / 0.07) ** 2) * ss(V, 0.02, 0.16) * (1 - 0.6 * ss(V, 0.8, 1))
    if morro == 'rejilla': rel, tin = (lambda U, V, D: lamas(U, V) + marco(U, V) + quilla(U, V)), (lambda U, V, D: np.where(lado(U, V), METAL, slot))
    elif morro == 'vertical':
        re_ = lambda U, V: (np.abs(U) < 0.34) & (V > 0.12) & (V < 0.64); rel, tin = (lambda U, V, D: np.where(re_(U, V), -0.008 + 0.0105 * (np.cos(U / 0.34 * 8 * math.pi) > 0.05), 0.0) + 0.0035 * (~re_(U, V))), (lambda U, V, D: np.where(re_(U, V), METAL, slot))
    else: rel, tin = (lambda U, V, D: -0.006 * canal(np.abs(U) * 0.2 - 0.05 + V * 0.02, 0.007) * (V < 0.8) - 0.005 * canal((V - 0.5) * 0.1, 0.006) + 0.5 * quilla(U, V)), None
    placa(o, arco(F, 222), slot, 0.016, rel, tin, (136, 66), 0.006, fuera=(0, -1, 0))
    if hocico:
        for s in (-1, 1): o.torno([(0.013, 0), (0.0165, 0.004), (0.0165, 0.016), (0.011, 0.019), (0.009, 0.013), (0.001, 0.012)], METAL, 24, mirar((s * 0.046, -0.112, 0.014), (s * 0.085, -0.2, -0.004)))
    for s in (-1, 1):
        g = 1.0 if not blindaje else 1.08
        placa(o, arco([(s * 0.012, -0.018, -0.006, 0.082 * g, 0.088 * g, 2.4), (s * 0.012, -0.012, 0.046, 0.1 * g, 0.101 * g, 2.4), (s * 0.008, -0.008, 0.102, 0.107 * g, 0.107 * g, 2.4)], 78, s * 76), slot, 0.014, moldura(0.008, 0.005), None, (34, 42), 0.006, fuera=(s, 0, 0))
        o.torno([(0.036, 0), (0.042, 0.006), (0.042, 0.02), (0.036, 0.026), (0.027, 0.026), (0.024, 0.017), (0.001, 0.017)], METAL, 38, en(s * 0.102 * g, 0.02, 0.112, ry=s * 90)); perno(o, en(s * 0.118 * g, 0.02, 0.112, ry=s * 90), 0.013, ORO)
        C.trenza(o, [(s * 0.055, -0.112, 0.024), (s * 0.092, -0.066, 0.006), (s * 0.096, 0.004, 0.022), (s * 0.088, 0.056, 0.046)], 0.0115)
    if blindaje:
        placa(o, arco([(0, 0.0, 0.142, 0.122, 0.143, 2.3), (0, 0.004, 0.176, 0.114, 0.132, 2.3)], 150), slot, 0.014, moldura(0.007, 0.004), None, (60, 16), 0.006, fuera=(0, -1, 0))
    if antena:
        for s, l in ((1, 0.17), (1.0, 0.1)): o.tubo([(0.112, 0.03 + (l < 0.15) * 0.02, 0.13), (0.116, 0.036 + (l < 0.15) * 0.02, 0.2), (0.114, 0.045 + (l < 0.15) * 0.02, 0.16 + l)], [0.006, 0.0045, 0.003], METAL, 10, 4)
        o.caja(0.022, 0.05, 0.04, NEGRO, en(0.116, 0.034, 0.145), r=0.006, n=3); o.bola(0.006, 0.006, 0.006, LUZ, en(0.13, 0.02, 0.15), n=12)
    if frente == 'gema':
        o.bola(0.012, 0.007, 0.015, LUZ, en(0, -0.139, 0.182, rx=18), n=18); o.aro(0.0145, 0.004, ORO, en(0, -0.135, 0.182, rx=108), n=26, k=8, escala=(1, 1.2))
    elif frente == 'craneo': craneo(o, en(0, -0.112, 0.166, rx=-12, k=0.5), ORO)


def laurel(o):
    for s in (-1, 1):
        for i in range(9):
            a = math.radians(24 + i * 15); p = V3(s * 0.119 * math.sin(a), 0.004 - 0.137 * math.cos(a), 0.19 + i * 0.002)
            for q in (-1, 1): o.loft([p, p + V3(s * 0.016 * math.cos(a), 0.016 * math.sin(a), q * 0.012), p + V3(s * 0.034 * math.cos(a), 0.034 * math.sin(a), q * 0.017)], [(0.004, 0.003), (0.0085, 0.004), (0.001, 0.001)], ORO, n=10, suave=4)


def penacho(o, slot=TELA2):
    """Cepillo de gala: soporte de latón y crin en mechones."""
    P = [(0, -0.13 * math.cos(a) * 0.98 + 0.006, 0.142 + 0.127 * math.sin(a)) for a in np.radians(np.linspace(38, 172, 13))]
    o.loft(P, [(0.017, 0.008)] * 13, ORO, n=12, e=3, suave=3, arriba=(1, 0, 0))
    for i in range(54):
        a = math.radians(40 + i * 2.42); d = V3(0, -math.cos(a), math.sin(a)); q = V3(0, 0.006, 0.142) + d * V3(0, 0.13, 0.127); l = 0.092 + 0.012 * math.sin(i * 2.1)
        for x in (-0.011, 0.0, 0.011): o.loft([q + V3(x, 0, 0), q + d * l * 0.6 + V3(x * 1.5, 0.004, 0), q + d * l + V3(x * 1.7, 0.014, -0.004)], [(0.0075, 0.005), (0.0085, 0.0055), (0.002, 0.002)], slot, n=7, suave=2)


def casco_caos(o, cuernos=True, slot=PLACA):
    casco(o, True, 'rejilla', None, slot)
    o.tubo([(0, -0.137, 0.15), (0, -0.12, 0.215), (0, -0.02, 0.268), (0, 0.09, 0.225)], [0.006, 0.009, 0.009, 0.005], ORO, 12, 8)
    for s in (-1, 1):
        if cuernos: o.loft([(s * 0.085, 0.0, 0.185), (s * 0.15, 0.01, 0.215), (s * 0.215, -0.005, 0.275), (s * 0.225, -0.05, 0.36)], [0.032, 0.028, 0.02, 0.002], HUESO, n=24, suave=10, pliegue=lambda a, t: 1 + 0.06 * np.sin(t * 60) * (1 - t))
        o.torno([(0.036, 0), (0.038, 0.012), (0.031, 0.018)], ORO, 24, mirar((s * 0.082, 0.0, 0.184), (s * 0.15, 0.01, 0.215)))
        for i in range(3): o.torno([(0.008, 0), (0.001, 0.045)], HOJA, 10, en(s * (0.03 + i * 0.022), -0.155 + i * 0.016, 0.03, rx=70, rz=s * 20))


def casco_alas(o):
    """Yelmo nocturno: calavera en la careta y alas membranosas."""
    casco(o, False, 'liso', None)
    o.loft([(0, -0.118, 0.1), (0, -0.136, 0.07), (0, -0.13, 0.03)], [(0.03, 0.016), (0.044, 0.016), (0.034, 0.014)], HUESO, n=24, suave=6, arriba=(0, -1, 0))
    o.perfil([(-0.008, 0.0), (0.008, 0.0), (0, 0.024)], 0.01, NEGRO, en(0, -0.15, 0.072), b=0.002)
    for i in range(6): o.caja(0.0095, 0.012, 0.024, HUESO, en(-0.026 + i * 0.0104, -0.146, 0.032), r=0.003, n=2)
    for s in (-1, 1):
        with o.grupo(en(s * 0.1, 0.03, 0.14, rz=90 - 90 * s + s * 32)):
            pu = [(0.17, 0.27), (0.2, 0.14), (0.17, 0.02)]
            o.tubo([(0, 0, 0), (0.05, 0, 0.13), (0.17, 0, 0.27)], [0.014, 0.011, 0.002], LIBREA, 12, 8)
            for x, z in pu[1:]: o.tubo([(0.035, 0, 0.1), ((x + 0.04) / 2, -0.01, (z + 0.13) / 2), (x, 0, z)], [0.009, 0.008, 0.002], LIBREA, 10, 6)
            G = [[(0.02 + t * (0.15 + 0.02 * math.cos(q * 9.42)), -0.006 + 0.012 * math.sin(q * 9.42), 0.02 + t * ((1 - q) * 0.24 + q * 0.0) + (1 - t) * 0.04 * (1 - q)) for q in np.linspace(0, 1, 25)] for t in np.linspace(0, 1, 12)]
            o.lamina(np.array(G), 0.008, LIBREA)


def casco_rubrica(o):
    """Yelmo dinástico: careta de oro, alta cresta de láminas y disco solar."""
    casco(o, False, 'liso', None)
    o.loft([(0, -0.13, 0.108), (0, -0.14, 0.06), (0, -0.122, 0.0)], [(0.02, 0.01), (0.026, 0.012), (0.012, 0.01)], ORO, n=18, suave=6, arriba=(0, -1, 0))
    for i in range(9):
        a = -56 + i * 14; l = 0.34 - abs(i - 4) * 0.03
        with o.grupo(en(0, 0.05 + (i % 2) * 0.01, 0.18, ry=a)):
            o.loft([(0, 0, 0.0), (0, -0.004, l * 0.45), (0, 0.006, l * 0.82), (0, 0.02, l)], [(0.017, 0.009), (0.028, 0.011), (0.024, 0.009), (0.003, 0.003)], LIBREA if i % 2 else PLACA, n=18, e=2.8, suave=7, arriba=(0, -1, 0))
            o.tubo([(0, -0.011, 0.05), (0, -0.014, l * 0.5), (0, -0.004, l * 0.86)], 0.004, ORO, 8, 5)
    for r in (0.11, 0.135): o.aro(r, 0.008, ORO, en(0, 0.03, 0.2, rx=90) @ en(rz=20), n=48, k=9, arco=140)
    o.torno([(0.036, 0), (0.042, 0.008), (0.036, 0.018), (0.028, 0.018)], ORO, 34, en(0, 0.01, 0.268, rx=90)); o.bola(0.024, 0.014, 0.024, LUZ, en(0, -0.01, 0.268), n=24)


def casco_plaga(o, tipo='cuerno'):
    """Yelmo corroído. Cada especialista respira y mira de una manera: cuerno, corona, buzo, trompa, astas, pico o liso."""
    o.bola(0.108, 0.12, 0.12, NEGRO, en(0, 0.005, 0.132), n=44)
    lim = lambda a: np.interp(np.abs(a), [0, 30, 58, 75, 110, 180], [5, 7, 2, -24, -46, -40])

    def S(U, V):
        a = np.radians(U * 180); b = np.radians(lim(U * 180) + (89 - lim(U * 180)) * V); p = lambda x: np.sign(x) * np.abs(x) ** (2 / 2.12)
        return np.stack([p(np.sin(a)) * p(np.cos(b)) * 0.122, 0.006 - p(np.cos(a)) * p(np.cos(b)) * 0.137, 0.136 + p(np.sin(b)) * 0.13], -1)
    placa(o, S, PLACA, 0.017, lambda U, V, D: 0.0075 * (1 - ss(D, 0.013, 0.02)) + 0.006 * (1 - ss(np.abs(np.sin(np.radians(U * 180)) * np.cos(np.radians(90 * V))), 0.1, 0.16)) * (V > 0.1), lambda U, V, D: np.where(D < 0.015, ORO, PLACA), (128, 74), 0.006, picado=2.4)
    for i in range(9): a = math.radians(-64 + i * 16); o.bola(0.0075, 0.0075, 0.006, METAL, mirar((math.sin(a) * 0.126, 0.006 - math.cos(a) * 0.141, 0.151), (math.sin(a), -math.cos(a), 0.2)), n=12)
    o.loft([(-0.108, -0.05, 0.124), (-0.06, -0.11, 0.124), (0, -0.128, 0.122), (0.06, -0.11, 0.124), (0.108, -0.05, 0.124)], [(0.03, 0.008)] * 5, NEGRO, n=14, e=3, suave=6, arriba=(0, -1, 0))

    def ojo(x, z, r, s=0):
        with o.grupo(en(x, -0.122 + abs(x) * 0.35, z, rz=s * 20)):
            o.torno([(r * 0.9, 0), (r * 1.25, 0.004), (r * 1.3, 0.014), (r * 1.1, 0.021), (r * 0.9, 0.016), (0.001, 0.014)], METAL, 34, en(rx=90)); o.bola(r * 0.9, 0.009, r * 0.9, LUZ, en(0, -0.013, 0), n=26)
            for i in range(6): o.bola(0.0035, 0.0035, 0.0035, ORO, en(math.cos(i * 1.047) * r * 1.2, -0.016, math.sin(i * 1.047) * r * 1.2), n=10)
    if tipo in ('buzo', 'cuerno'): ojo(0, 0.128, 0.032 if tipo == 'buzo' else 0.027)
    elif tipo == 'corona':
        for x, z, r in ((-0.046, 0.122, 0.018), (0.046, 0.122, 0.018), (0, 0.142, 0.015)): ojo(x, z, r, np.sign(x))
    else:
        for s in (-1, 1): ojo(s * 0.046, 0.126, 0.021, s)
    # Vía respiratoria.
    if tipo in ('trompa', 'cuerno'):
        P = [(0, -0.1, 0.07), (0, -0.155, 0.055), (0, -0.19, 0.01), (0.03, -0.19, -0.07), (0.07, -0.15, -0.14)] if tipo == 'trompa' else [(0, -0.1, 0.075), (0, -0.15, 0.06), (0, -0.182, 0.02), (0, -0.186, -0.03)]
        o.loft(P, [(0.064, 0.05), (0.055, 0.046), (0.042, 0.039), (0.036, 0.034), (0.034, 0.032)][:len(P)], METAL if tipo == 'cuerno' else NEGRO, n=38, suave=9, pliegue=lambda a, t: 1 + 0.07 * np.sign(np.sin(t * 62)))
        f = P[-1]; o.torno([(0.036, 0), (0.046, 0.006), (0.046, 0.024), (0.034, 0.03), (0.001, 0.026)], ORO, 34, en(*f, rx=150 if tipo == 'cuerno' else 130, rz=0 if tipo == 'cuerno' else 40))
        for s in (-1, 1): C.trenza(o, [(s * 0.05, -0.15, 0.035), (s * 0.12, -0.13, -0.03), (s * 0.128, -0.02, -0.05), (s * 0.1, 0.06, -0.02)], 0.019)
    elif tipo == 'pico':
        o.loft([(0, -0.085, 0.082), (0, -0.15, 0.068), (0, -0.205, 0.03), (0, -0.235, -0.03)], [(0.062, 0.05), (0.044, 0.038), (0.024, 0.024), (0.003, 0.003)], HUESO, n=34, suave=10, arriba=(0, 0, 1)); o.torno([(0.062, 0), (0.07, 0.006), (0.07, 0.018), (0.06, 0.022)], ORO, 40, en(0, -0.088, 0.08, rx=104, k=(1, 0.84, 1)))
    else:
        rj = lambda U, V: (np.abs(U) < 0.42) & (V > 0.2) & (V < 0.72)
        placa(o, arco([(0, -0.045, -0.006, 0.066, 0.08, 2.5), (0, -0.05, 0.03, 0.084, 0.1, 2.4), (0, -0.046, 0.066, 0.094, 0.103, 2.4), (0, -0.036, 0.1, 0.1, 0.096, 2.5)], 214), PLACA, 0.017, lambda U, V, D: np.where(rj(U, V), -0.009 + 0.012 * (np.cos(U / 0.42 * 7 * math.pi) > 0.1), 0.004 * (1 - ss(D, 0.01, 0.014))), lambda U, V, D: np.where(rj(U, V), METAL, np.where(D < 0.01, ORO, PLACA)), (120, 56), 0.006, fuera=(0, -1, 0), picado=1.2)
        for s in (-1, 1):
            o.torno([(0.03, 0), (0.037, 0.006), (0.037, 0.034), (0.03, 0.042), (0.022, 0.042), (0.02, 0.034), (0.001, 0.034)], METAL, 32, mirar((s * 0.064, -0.108, 0.022), (s * 0.15, -0.21, -0.02)))
            if tipo == 'buzo': C.trenza(o, [(s * 0.085, -0.135, 0.01), (s * 0.15, -0.1, -0.03), (s * 0.15, 0.03, -0.03), (s * 0.1, 0.1, 0.02)], 0.022)
    if tipo == 'cuerno': o.loft([(0, -0.1, 0.215), (0, -0.16, 0.27), (0, -0.165, 0.34), (0, -0.12, 0.41)], [0.034, 0.029, 0.018, 0.002], HUESO, n=30, suave=12, pliegue=lambda a, t: 1 + 0.07 * np.sin(t * 52) * (1 - t))
    elif tipo == 'corona':
        for i, h in enumerate((0.1, 0.13, 0.2, 0.13, 0.1)):
            a = math.radians(-56 + i * 28); p = V3(math.sin(a) * 0.1, 0.006 - math.cos(a) * 0.112, 0.2); d = V3(math.sin(a) * 0.35, -math.cos(a) * 0.35, 1)
            o.loft([p, p + d * h * 0.5, p + d * h + V3(0, 0.03, 0)], [0.02, 0.015, 0.002], HUESO, n=24, suave=9, pliegue=lambda q, t: 1 + 0.06 * np.sin(t * 40) * (1 - t))
    elif tipo == 'astas':
        for s in (-1, 1):
            o.loft([(s * 0.09, 0.0, 0.2), (s * 0.15, 0.02, 0.26), (s * 0.17, 0.03, 0.35), (s * 0.13, 0.02, 0.45)], [0.026, 0.022, 0.016, 0.002], HUESO, n=24, suave=10, pliegue=lambda a, t: 1 + 0.08 * np.sin(t * 46 + a) * (1 - t))
            for q, l in ((0.3, 0.1), (0.62, 0.085)): b = V3(s * (0.13 + q * 0.06), 0.02, 0.24 + q * 0.16); o.loft([b, b + V3(s * 0.05, -0.02, l * 0.5), b + V3(s * 0.06, -0.035, l)], [0.015, 0.011, 0.001], HUESO, n=16, suave=7)
    elif tipo == 'liso': C.emblema(o, 'moscas', en(0, -0.146, 0.185, rx=14), 0.42)
    az = np.random.default_rng(o.semilla + 11)
    for i in range(9):
        a, b, q = az.uniform(0.6, 5.6), az.uniform(0.1, 1.2), az.uniform(0.006, 0.014); o.bola(q, q, q * 0.8, CARNE, mirar((math.sin(a) * math.cos(b) * 0.121, 0.006 - math.cos(a) * math.cos(b) * 0.136, 0.136 + math.sin(b) * 0.129), (math.sin(a), -math.cos(a), 0.3)), n=14)


def rapado(o, grueso=0.0035, lineas=(52, 34, -8, -30)):
    """Pelo muy corto, con su línea de nacimiento y las patillas."""
    lim = lambda a: np.interp(np.abs(a), [0, 42, 78, 120, 180], [lineas[0], lineas[0] - 4, lineas[1] - 12, lineas[2], lineas[3]])

    def S(U, V):
        a = np.radians(U * 180); b = np.radians(lim(U * 180) + (89 - lim(U * 180)) * V)
        return np.stack([np.sin(a) * np.cos(b) * (0.0805 + grueso), 0.001 - np.cos(a) * np.cos(b) * (0.0975 + grueso), 0.1395 + np.sin(b) * (0.1165 + grueso)], -1)
    grano = np.random.default_rng(o.semilla)
    placa(o, S, PELO, 0.012, lambda U, V, D: 0.0011 * np.sin(U * 190 + V * 30) * np.sin(V * 120) + grano.normal(0, 0.0005, U.shape), None, (120, 60), 0.004, forro=PELO)


def mechones(o, filas, slot=PELO):
    for p, d, l, r in filas: o.loft([p, p + d * l * 0.35, p + d * l * 0.7 + V3(0, 0, -l * 0.18), p + d * l * 0.8 + V3(0, 0, -l * 0.5)], [(r * 0.8, r * 0.55), (r, r * 0.6), (r * 0.8, r * 0.5), (0.001, 0.001)], slot, n=8, e=2.2, suave=4)


def rostro(o, pelo='corto', barba=False):
    o.recio = True; K.cara(o, calva=True)
    o.loft([(0, 0.022, -0.09), (0, 0.016, 0.0), (0, 0.014, 0.06)], [(0.07, 0.07), (0.064, 0.066), (0.06, 0.062)], PIEL, n=34, suave=5, pliegue=lambda a, t: 1 + 0.04 * np.abs(np.sin(a * 3 + 0.4)))
    az = np.random.default_rng(o.semilla + 3)
    if pelo: rapado(o, 0.0035 if pelo == 'corto' else 0.007, (43, 30, -8, -30))
    if pelo == 'melena':
        f = []
        for i in range(110):
            a = math.radians(az.uniform(62, 298)); z = az.uniform(0.11, 0.235); w = math.sqrt(max(0.05, 1 - ((z - 0.14) / 0.122) ** 2)); d = V3(math.sin(a) * 0.45, -math.cos(a) * 0.45 + 0.12, -0.75)
            f.append((V3(math.sin(a) * 0.084 * w, -math.cos(a) * 0.1 * w, z), normal(d), az.uniform(0.15, 0.27), az.uniform(0.008, 0.013)))
        mechones(o, f)
    elif pelo == 'cresta':
        for i in range(46):
            a = math.radians(44 + i * 2.7); d = V3(0, -math.cos(a), math.sin(a)); q = V3(0, 0.001, 0.14) + d * V3(0, 0.1, 0.119)
            for x in (-0.01, 0, 0.01): o.loft([q + V3(x, 0, 0), q + d * 0.035 + V3(x * 1.2, 0.006, 0), q + d * (0.062 + az.uniform(0, 0.012)) + V3(x * 1.3, 0.018, 0)], [(0.0075, 0.005), (0.007, 0.005), (0.001, 0.001)], PELO, n=7, suave=3)
    if barba:
        f = []
        for i in range(120):
            x = az.uniform(-1, 1); z = az.uniform(0.018, 0.066 + 0.03 * abs(x)); f.append((V3(x * 0.055, -0.088 + 0.045 * x * x + 0.01 * (z > 0.05), z), normal(V3(x * 0.22, -0.22, -1)), az.uniform(0.06, 0.15) * (1.15 - 0.5 * abs(x)), az.uniform(0.006, 0.0095)))
        mechones(o, f)
        for q in (-1, 1): o.loft([(q * 0.003, -0.108, 0.091), (q * 0.022, -0.103, 0.088), (q * 0.04, -0.086, 0.068), (q * 0.044, -0.08, 0.035)], [(0.006, 0.005), (0.009, 0.007), (0.007, 0.006), (0.001, 0.001)], PELO, n=12, suave=5)


def calavera_llamas(o):
    """Yelmo fundido en calavera, envuelto en fuego."""
    o.bola(0.098, 0.105, 0.09, NEGRO, en(0, 0.03, 0.1), n=36)
    craneo(o, en(0, -0.004, 0.04, k=(2.15, 2.1, 2.1)), HUESO)
    for q in (-1, 1):
        o.bola(0.017, 0.009, 0.016, LUZ, en(q * 0.046, -0.083, 0.133), n=18); o.torno([(0.034, 0), (0.04, 0.006), (0.04, 0.018), (0.026, 0.024), (0.001, 0.016)], METAL, 34, en(q * 0.1, 0.03, 0.1, ry=q * 90)); C.trenza(o, [(q * 0.05, -0.06, 0.02), (q * 0.1, 0.0, 0.0), (q * 0.085, 0.07, 0.04)], 0.0125)
    az = np.random.default_rng(o.semilla)
    for i in range(34):
        a = az.uniform(0, 6.283); w = az.uniform(0.35, 1.0); p = V3(math.sin(a) * 0.1 * w, 0.01 - math.cos(a) * 0.115 * w, 0.16 + 0.1 * math.sqrt(max(0, 1 - w * w))); l = az.uniform(0.12, 0.26) * (1.25 - 0.6 * w); g = az.uniform(-0.03, 0.03)
        o.loft([p, p + V3(g, 0.02, l * 0.35), p + V3(-g, 0.045, l * 0.7), p + V3(g * 1.5, 0.06, l)], [(0.014, 0.012), (0.019, 0.013), (0.011, 0.008), (0.001, 0.001)], LUZ, n=12, suave=6)


def penacho_ancho(o, slot=LIBREA):
    """Cresta transversal de oficial, de oreja a oreja."""
    P = [(math.sin(a) * 0.121, 0.012, 0.14 + 0.13 * math.cos(a)) for a in np.radians(np.linspace(-72, 72, 15))]
    o.loft(P, [(0.016, 0.009)] * 15, ORO, n=12, e=3, suave=3, arriba=(0, 1, 0))
    for i in range(64):
        a = math.radians(-70 + i * 2.222); d = V3(math.sin(a), 0, math.cos(a)); q = V3(0, 0.012, 0.14) + d * V3(0.126, 0, 0.134); l = 0.098 + 0.01 * math.sin(i * 2.3)
        for y in (-0.01, 0.0, 0.01): o.loft([q + V3(0, y, 0), q + d * l * 0.6 + V3(0, y * 1.5 + 0.003, 0), q + d * l + V3(0, y * 1.7 + 0.01, 0)], [(0.0078, 0.005), (0.0088, 0.0055), (0.002, 0.002)], slot, n=7, suave=2)


def capuchon(o, slot=TELA):
    """Capucha de camuflaje echada sobre el yelmo: deja ver la careta y la óptica."""
    G = []
    for t in np.linspace(0, 1, 26):
        fila = []
        for q in np.linspace(-1, 1, 53):
            a = q * math.pi * 0.74; y = -0.085 + t * 0.235; r = 1.0 - 0.34 * max(0, t - 0.55) ** 1.5 * 2; pl = 0.005 * math.sin(a * 7 + t * 9) * t + 0.004 * math.sin(a * 13 - t * 5)
            b = 0.014 * math.exp(-(t / 0.07) ** 2)
            fila.append((math.sin(a) * (0.137 * r + pl + b) * (1 + 0.25 * max(0, abs(q) - 0.7)), y + 0.02 * math.cos(a), 0.135 + math.cos(a) * (0.15 * r + pl + b) - 0.03 * max(0, abs(q) - 0.75) * 4 * t))
        G.append(fila)
    o.lamina(np.array(G), 0.011, slot, slot2=NEGRO)
    o.loft([(0, 0.05, -0.1), (0, 0.045, -0.05), (0, 0.05, 0.0), (0, 0.06, 0.05)], [(0.235, 0.17), (0.195, 0.145), (0.145, 0.115), (0.115, 0.09)], slot, n=72, suave=8, pliegue=lambda a, t: 1 + (0.07 * np.sin(a * 5 + t * 4) + 0.035 * np.sin(a * 11 - t * 6)) * (1 - t * 0.6))


# Un yelmo por especialista. Todos son cerrados: en estos dos comandos no se ve ni una cara.
CASCOS = {
    'angels-of-death': {
        'capitan-marine-espacial': 'yelmo_capitan', 'sargento-intercesor-de-asalto': 'servo_cresta', 'sargento-intercesor': 'yelmo_sargento', 'combatiente-intercesor-de-asalto': 'yelmo_asalto', 'granadero-intercesor-de-asalto': 'yelmo_granadero',
        'tirador-intercesor-pesado': 'yelmo_pesado', 'tirador-intercesor': 'yelmo_tirador', 'francotirador-eliminador': 'yelmo_optica', 'combatiente-intercesor': 'servo'},
    'plague-marines': {
        'campeon': 'plaga_corona', 'bombardero': 'plaga_buzo', 'luchador': 'plaga', 'tirador-pesado': 'plaga_trompa', 'portaicono': 'plaga_astas', 'conjuraplagas-maligno': 'plaga_capucha', 'combatiente': 'plaga_lisa'},
}

CABEZAS = {
    'yelmo_capitan': lambda o: (casco(o, True, 'rejilla', 'craneo'), laurel(o), penacho(o, LIBREA)), 'yelmo_sargento': lambda o: (casco(o, True, 'rejilla', 'craneo'), penacho_ancho(o)), 'yelmo_asalto': lambda o: casco(o, True, 'vertical', None), 'yelmo_granadero': lambda o: casco(o, True, 'vertical', 'gema', optica='i'),
    'yelmo_pesado': lambda o: casco(o, True, 'rejilla', 'craneo', blindaje=True), 'yelmo_tirador': lambda o: casco(o, False, 'liso', None, optica='d', antena=True), 'yelmo_optica': lambda o: (casco(o, True, 'liso', None, optica='triple'), capuchon(o)),
    'plaga_corona': lambda o: casco_plaga(o, 'corona'), 'plaga_buzo': lambda o: casco_plaga(o, 'buzo'), 'plaga_trompa': lambda o: casco_plaga(o, 'trompa'), 'plaga_astas': lambda o: casco_plaga(o, 'astas'), 'plaga_capucha': lambda o: (casco_plaga(o, 'pico'), capuchon(o)),
    'cara_corto': lambda o: rostro(o), 'cara_melena': lambda o: rostro(o, 'melena', True), 'cara_barba': lambda o: rostro(o, 'corto', True), 'cara_cresta': lambda o: rostro(o, 'cresta'), 'calavera_llamas': calavera_llamas,
    'servo': lambda o: casco(o), 'servo_liso': lambda o: casco(o, False), 'servo_laurel': lambda o: (casco(o, True, 'rejilla', 'craneo'), laurel(o)), 'servo_cresta': lambda o: (casco(o, True, 'rejilla', 'craneo'), penacho(o, LIBREA)),
    'servo_caos': casco_caos, 'servo_alas': casco_alas, 'servo_rubrica': casco_rubrica, 'plaga': casco_plaga, 'plaga_lisa': lambda o: casco_plaga(o, 'liso'), 'cerrado': lambda o: casco(o, False, 'liso', 'gema'),
}


# ── armas ──

def _cargador(o, y=-0.13, l=0.17, an=0.032, curvo=0.045):
    o.loft([(0, y, -0.02), (0, y - curvo * 0.25, -0.02 - l * 0.5), (0, y - curvo, -0.02 - l)], [(an, an * 1.5)] * 3, NEGRO, n=28, e=6, suave=5, arriba=(0, -1, 0))
    for i in range(3): o.caja(an * 2.1, an * 2.2, 0.007, METAL, en(0, y - curvo * (0.2 + 0.3 * i) ** 1.4, -0.06 - i * l * 0.25, rx=8 * i), r=0.002, n=2)
    o.caja(an * 2.2, an * 3.3, 0.018, METAL, en(0, y - curvo, -0.022 - l, rx=12), r=0.006, n=3)


def _empunadura(o):
    o.caja(0.042, 0.054, 0.13, NEGRO, en(0, 0.016, -0.06, rx=14), r=0.016, n=4)
    for i in range(5): o.caja(0.046, 0.05, 0.007, CUERO, en(0, 0.01 + i * 0.005, -0.025 - i * 0.02, rx=14), r=0.003, n=2)
    o.tubo([(0, -0.02, -0.015), (0, -0.03, -0.06), (0, -0.075, -0.066), (0, -0.1, -0.02)], 0.0065, METAL, 10, 6)
    o.tubo([(0, -0.045, -0.015), (0, -0.05, -0.035), (0, -0.042, -0.05)], 0.005, METAL, 8, 4)


def _boca(o, y, r, l, z=0.035):
    """Cañón grueso con camisa perforada y freno de boca."""
    with o.grupo(en(0, y, z, rx=90)):
        o.torno([(r * 0.62, 0), (r * 0.62, l)], METAL, 24)
        o.torno([(r, 0), (r, l * 0.52), (r * 0.9, l * 0.55)], METAL, 32)
        for i in range(6):
            for q in (0.16, 0.36): o.bola(r * 0.2, r * 0.2, r * 0.14, NEGRO, en(math.cos(i * 1.047) * r * 0.98, math.sin(i * 1.047) * r * 0.98, l * q, rz=i * 60) @ en(ry=90), n=12)
        o.torno([(r * 0.7, l * 0.6), (r * 1.18, l * 0.63), (r * 1.22, l * 0.72), (r * 1.22, l * 0.95), (r * 1.1, l), (r * 0.74, l), (r * 0.66, l * 0.97), (r * 0.62, l * 0.8), (0.001, l * 0.78)], METAL, 36)
        for i in range(4): o.caja(r * 0.5, r * 2.6, l * 0.1, NEGRO, en(0, 0, l * 0.83, rz=i * 45), r=0.003, n=2)


def bolter(o, l=1.0, mira=True):
    """Fusil de gran calibre: cajón macizo, carenado, cargador curvo, ventana de expulsión, raíles y cañón con camisa."""
    o.caja(0.088, 0.36 * l, 0.118, NEGRO, en(0, -0.1, 0.03), r=0.016, n=4); o.caja(0.096, 0.2 * l, 0.066, PLACA if o.semilla % 3 == 0 else NEGRO, en(0, -0.16, 0.062), r=0.014, n=4)
    o.caja(0.074, 0.15 * l, 0.1, METAL, en(0, -0.1 - 0.22 * l, 0.032), r=0.014, n=4)
    for i in range(5): o.caja(0.08, 0.009, 0.05, NEGRO, en(0, -0.1 - 0.17 * l - i * 0.02, 0.036), r=0.002, n=2)
    _boca(o, -0.1 - 0.27 * l, 0.03, 0.15, 0.04); _cargador(o); _empunadura(o)
    for s in (-1, 1):
        o.caja(0.01, 0.075, 0.034, METAL, en(s * 0.046, -0.06, 0.05), r=0.004, n=2); o.caja(0.012, 0.055, 0.016, NEGRO, en(s * 0.049, -0.06, 0.05), r=0.003, n=2)
        o.remaches([(s * 0.045, y, z) for y, z in ((0.04, -0.005), (-0.2, -0.008), (0.05, 0.065), (-0.24, 0.07))], 0.0065, METAL, (s, 0, 0))
    o.torno([(0.01, 0), (0.01, 0.03), (0.014, 0.032), (0.014, 0.042)], METAL, 14, en(0.05, -0.1, 0.07, ry=90))
    o.caja(0.03, 0.26 * l, 0.014, METAL, en(0, -0.1, 0.098), r=0.003, n=2)
    for i in range(9): o.caja(0.034, 0.012, 0.01, NEGRO, en(0, 0.01 - i * 0.028 * l, 0.107), r=0.002, n=2)
    o.caja(0.06, 0.09, 0.1, NEGRO, en(0, 0.115, 0.02), r=0.018, n=4); o.caja(0.064, 0.02, 0.12, METAL, en(0, 0.165, 0.015), r=0.008, n=3)
    o.caja(0.016, 0.02, 0.034, METAL, en(0, -0.12 - 0.27 * l, 0.1), r=0.004, n=2)
    if mira: visor(o, -0.08, 0.14, 0.13, 0.02)


def visor(o, y, z, l, r):
    with o.grupo(en(0, y + l / 2, z, rx=90)):
        o.torno([(r * 1.1, 0), (r * 1.25, 0.005), (r * 1.25, 0.022), (r, 0.03), (r, l * 0.6), (r * 1.35, l * 0.72), (r * 1.4, l * 0.98), (r * 1.25, l), (r * 1.15, l * 0.97), (0.001, l * 0.95)], NEGRO, 30); o.bola(r * 1.16, r * 1.16, 0.006, LUZ, en(0, 0, l * 0.965), n=24)
        o.torno([(r * 0.5, 0), (r * 0.5, r * 1.5)], METAL, 16, en(0, r * 0.0, l * 0.42, ry=90))
    for q in (-0.28, 0.24): o.caja(0.022, 0.018, 0.045, METAL, en(0, y + q * l, z - 0.026), r=0.004, n=2)


def carabina(o):
    bolter(o, 0.86); o.tubo([(0.0, 0.1, 0.045), (0.0, 0.2, 0.05), (0.0, 0.24, 0.02), (0.0, 0.235, -0.06)], 0.009, METAL, 12, 6)


def francotirador(o):
    bolter(o, 1.25, False); visor(o, -0.06, 0.155, 0.26, 0.026)
    with o.grupo(en(0, -0.52, 0.04, rx=90)): o.torno([(0.018, 0), (0.018, 0.3), (0.033, 0.305), (0.036, 0.33), (0.036, 0.42), (0.03, 0.43), (0.014, 0.43), (0.012, 0.4)], METAL, 28)
    for s in (-1, 1): o.tubo([(0, -0.5, 0.0), (s * 0.05, -0.47, -0.05), (s * 0.055, -0.36, -0.06)], 0.007, METAL, 10, 4)
    o.tubo([(0.05, 0.14, 0.0), (0.12, 0.0, -0.14), (0.08, -0.3, -0.06), (0.04, -0.42, 0.0)], 0.008, CUERO, 8, 8)


def pistola_bolter(o):
    o.caja(0.078, 0.24, 0.094, NEGRO, en(0, -0.085, 0.038), r=0.015, n=4); o.caja(0.086, 0.15, 0.05, METAL, en(0, -0.1, 0.062), r=0.012, n=4)
    for i in range(5): o.caja(0.09, 0.008, 0.036, NEGRO, en(0, -0.02 - i * 0.016, 0.064), r=0.002, n=2)
    _boca(o, -0.19, 0.029, 0.125, 0.045); _cargador(o, -0.11, 0.1, 0.026, 0.012); _empunadura(o)
    for s in (-1, 1): o.caja(0.008, 0.05, 0.022, NEGRO, en(s * 0.043, -0.13, 0.062), r=0.003, n=2); o.remaches([(s * 0.04, y, 0.01) for y in (0.01, -0.17)], 0.0065, METAL, (s, 0, 0))
    o.caja(0.014, 0.016, 0.022, METAL, en(0, -0.17, 0.095), r=0.003, n=2); o.caja(0.03, 0.016, 0.02, METAL, en(0, 0.01, 0.095), r=0.003, n=2)


def _hoja(o, l, a, z0=0.13, filo=HOJA, punta=0.24, g=0.016):
    """Hoja de sección en rombo con acanaladura y punta en ojiva."""
    zs = np.concatenate([np.linspace(0, 1 - punta, 9), 1 - punta + punta * np.sin(np.linspace(0, math.pi / 2, 10)[1:])])
    an = np.where(zs <= 1 - punta, 1.0 - 0.06 * np.sin(zs / (1 - punta) * math.pi), np.sqrt(np.maximum(0, 1 - ((zs - 1 + punta) / punta) ** 2)) ** 0.92)
    n = 24; t = np.linspace(-1, 1, n + 1); vs, fs = [], []
    for z, w in zip(zs, an):
        w = max(w, 0.02)
        for s in (1, -1):
            for q in (t if s > 0 else t[::-1])[:-1]:
                h = (1 - abs(q)) ** 0.85 * g + 0.0012; h *= 1 - 0.55 * np.exp(-(q / 0.2) ** 4) * (z < 1 - punta * 0.8)
                vs.append((s * h * min(1, w * 1.4), q * a * w, z0 + z * l))
    m = 2 * n
    for i in range(len(zs) - 1):
        for j in range(m): fs.append((i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j))
    fs += [tuple(range(m))[::-1], tuple((len(zs) - 1) * m + j for j in range(m))]
    o.mas(np.array(vs), fs, filo)


def _mango(o, l=0.2, r=0.0185):
    o.torno([(r, 0), (r * 1.12, l * 0.5), (r, l)], CUERO, 22, en(0, 0, -l / 2))
    for i in range(7): o.aro(r * 1.07, 0.0042, NEGRO, en(0, 0, -l / 2 + (i + 0.5) * l / 7, rx=10), n=24, k=7)
    o.torno([(0.012, 0), (0.03, 0.012), (0.034, 0.03), (0.026, 0.046), (0.018, 0.05)], ORO, 26, en(0, 0, -l / 2 - 0.046)); o.bola(0.014, 0.014, 0.01, LUZ, en(0, 0, -l / 2 - 0.046), n=16)


def _guarda(o, a=0.11, slot=ORO):
    for s in (-1, 1):
        o.loft([(0, 0, 0.108), (0, s * a * 0.5, 0.112), (0, s * a * 0.9, 0.13), (0, s * a * 1.08, 0.165)], [(0.017, 0.022), (0.015, 0.019), (0.013, 0.016), (0.004, 0.005)], slot, n=20, e=2.6, suave=7, arriba=(1, 0, 0))
        for i in range(3): o.loft([(0, s * a * (0.3 + 0.2 * i), 0.112 + 0.004 * i), (0, s * a * (0.42 + 0.22 * i), 0.09), (0, s * a * (0.6 + 0.2 * i), 0.082 + 0.01 * i)], [(0.014, 0.009), (0.012, 0.008), (0.003, 0.003)], slot, n=12, suave=4, arriba=(1, 0, 0))
    for s in (-1, 1): o.torno([(0.026, 0), (0.028, 0.006), (0.022, 0.012)], slot, 26, en(s * 0.012, 0, 0.112, ry=s * 90)); o.bola(0.01, 0.018, 0.018, LUZ, en(s * 0.024, 0, 0.112), n=18)


def espada(o, l=0.62, a=0.083):
    _mango(o, 0.21, 0.021); _guarda(o, 0.125); _hoja(o, l, a, punta=0.3, g=0.019)


def espada_mandoble(o):
    _mango(o, 0.3); _guarda(o, 0.14); _hoja(o, 0.86, 0.066, punta=0.16)


def cuchillo(o):
    _mango(o, 0.15, 0.016); o.caja(0.024, 0.085, 0.018, METAL, en(0, 0, 0.085), r=0.007, n=3); _hoja(o, 0.34, 0.036, 0.09, punta=0.34, g=0.011)


def sierra(o, l=0.64, a=0.066):
    """Espada sierra: motor con rejilla, guía con paneles, cadena de eslabones y dientes inclinados."""
    _mango(o)
    o.caja(0.078, 0.19, 0.13, PLACA, en(0, 0, 0.17), r=0.024, n=5); o.caja(0.088, 0.1, 0.06, METAL, en(0, 0.02, 0.18), r=0.012, n=3)
    for i in range(4): o.caja(0.092, 0.012, 0.044, NEGRO, en(0, -0.012 + i * 0.02, 0.18), r=0.003, n=2)
    o.tubo([(0.02, 0.09, 0.14), (0.025, 0.13, 0.08), (0.0, 0.1, -0.02), (0, 0.03, -0.09)], 0.01, METAL, 12, 7)
    o.perfil([(-a * 0.82, 0.22), (a * 0.82, 0.22), (a * 0.82, 0.2 + l * 0.9), (a * 0.5, 0.2 + l * 0.985), (-a * 0.5, 0.2 + l * 0.985), (-a * 0.82, 0.2 + l * 0.9)], 0.046, METAL, en(rz=90), b=0.009)
    for s in (-1, 1):
        o.perfil([(-a * 0.5, 0.27), (a * 0.5, 0.27), (a * 0.5, 0.2 + l * 0.52), (-a * 0.5, 0.2 + l * 0.52)], 0.012, PLACA, en(s * 0.024, 0, 0, rz=90), b=0.004); o.perfil([(-a * 0.5, 0.2 + l * 0.58), (a * 0.5, 0.2 + l * 0.58), (a * 0.36, 0.2 + l * 0.88), (-a * 0.36, 0.2 + l * 0.88)], 0.012, PLACA, en(s * 0.024, 0, 0, rz=90), b=0.004)
        for z in (0.3, 0.55, 0.84): perno(o, en(s * 0.028, 0, 0.2 + z * l, ry=s * 90), 0.011, ORO)
    P = [(-a, 0.25 + i / 11 * l * 0.84, 90) for i in range(12)] + [(-a * 0.62, 0.2 + l, 45), (0, 0.2 + l * 1.03, 0), (a * 0.62, 0.2 + l, -45)] + [(a, 0.2 + l * 0.93 - i / 11 * l * 0.84, -90) for i in range(12)]
    for y, z, g in P:
        o.caja(0.03, 0.034, 0.02, NEGRO, en(0, y * 0.95, z, rx=g), r=0.005, n=2)
        with o.grupo(en(0, y, z, rx=g)): o.perfil([(-0.016, 0.0), (0.016, 0.0), (0.012, 0.03), (-0.004, 0.018)], 0.016, HOJA, en(0, 0, 0.004, rz=90), b=0.003)


def puno(o):
    """Puño de energía: guantelete inmenso con pistones, disipador y dedos de tres falanges."""
    placa(o, arco([(0, 0, -0.17, 0.1, 0.1, 3.2), (0, 0, -0.1, 0.125, 0.12, 3.4), (0, 0, -0.03, 0.125, 0.118, 3.4)], 330, 180), PLACA, 0.02, moldura(0.018, 0.009), ribete(PLACA, ORO, 0.017), (84, 30))
    o.caja(0.25, 0.15, 0.17, PLACA, en(0, 0.012, 0.055), r=0.032, n=5, t=(0.94, 0.94)); o.caja(0.2, 0.05, 0.14, NEGRO, en(0, -0.07, 0.05), r=0.016, n=3)
    placa(o, arco([(0, 0.05, 0.0, 0.1, 0.055, 4), (0, 0.05, 0.12, 0.092, 0.05, 4)], 170, 180), PLACA, 0.014, moldura(0.011, 0.006), ribete(PLACA, ORO, 0.01), (50, 30), fuera=(0, 1, 0))
    with o.grupo(en(0, 0.112, 0.055, rz=180)): alas_relieve(o, lambda x, z: 0.0, 0.085, 0.62, 0.8)
    for i in range(4):
        x = -0.093 + i * 0.062
        o.bola(0.03, 0.036, 0.034, METAL, en(x, 0.012, 0.143), n=22)
        o.caja(0.055, 0.07, 0.082, PLACA, en(x, -0.022, 0.172, rx=42), r=0.016, n=4); o.caja(0.05, 0.05, 0.064, PLACA, en(x, -0.096, 0.168, rx=104), r=0.014, n=4); o.caja(0.045, 0.04, 0.056, PLACA, en(x, -0.126, 0.106, rx=168), r=0.012, n=4)
        o.torno([(0.008, 0), (0.008, 0.09)], METAL, 12, en(x, 0.045, 0.09, rx=6))
    o.bola(0.036, 0.036, 0.036, METAL, en(0.128, -0.04, 0.02), n=20); o.caja(0.05, 0.056, 0.085, PLACA, en(0.14, -0.078, 0.05, rx=40, ry=-8), r=0.014, n=4); o.caja(0.044, 0.046, 0.062, PLACA, en(0.118, -0.13, 0.078, rx=76, ry=-22), r=0.012, n=4)
    for s in (-1, 1): C.trenza(o, [(s * 0.1, 0.06, -0.15), (s * 0.135, 0.07, -0.06), (s * 0.12, 0.05, 0.03)], 0.014)
    for i in range(4): o.caja(0.12, 0.012, 0.01, LUZ, en(0, 0.103, -0.12 + i * 0.022), r=0.003, n=2)


def martillo(o):
    """Martillo de trueno: cabeza maciza de dos caras con núcleo cargado."""
    o.tubo([(0, 0, -0.3), (0, 0, 0.5)], 0.021, METAL, 20)
    for i in range(9): o.aro(0.0225, 0.005, CUERO, en(0, 0, -0.2 + i * 0.03), n=22, k=7)
    o.torno([(0.02, 0), (0.036, 0.012), (0.03, 0.04)], ORO, 24, en(0, 0, -0.34)); o.torno([(0.022, 0), (0.04, 0.02), (0.04, 0.05), (0.026, 0.07)], ORO, 26, en(0, 0, 0.38))
    o.caja(0.13, 0.2, 0.15, METAL, en(0, 0, 0.53), r=0.02, n=4); o.caja(0.1, 0.08, 0.19, PLACA, en(0, 0, 0.53), r=0.018, n=4)
    for s in (-1, 1):
        o.caja(0.165, 0.075, 0.185, METAL, en(0, s * 0.135, 0.53), r=0.026, n=5); o.caja(0.13, 0.03, 0.15, HOJA, en(0, s * 0.178, 0.53), r=0.014, n=3); o.caja(0.172, 0.018, 0.192, ORO, en(0, s * 0.104, 0.53), r=0.007, n=3)
        o.bola(0.012, 0.026, 0.034, LUZ, en(s * 0.055, 0, 0.53), n=20); o.aro(0.034, 0.006, ORO, en(s * 0.052, 0, 0.53, ry=90), n=30, k=8, escala=(1.15, 0.9))
        C.trenza(o, [(s * 0.03, 0.03, 0.4), (s * 0.07, 0.07, 0.36), (s * 0.03, 0.02, 0.26)], 0.01)


def _serpentin(o, y0, l, r, n=6, z=0.045):
    """Cámara de plasma: núcleo brillante entre anillos refrigerantes."""
    o.torno([(r * 0.72, 0), (r * 0.8, l * 0.5), (r * 0.72, l)], LUZ, 32, en(0, y0, z, rx=90))
    for i in range(n): o.torno([(r * 0.8, 0), (r, l * 0.02), (r, l * 0.07), (r * 0.8, l * 0.09)], METAL, 34, en(0, y0 - l * (0.03 + i * 0.94 / n), z, rx=90))
    for i in range(4): o.caja(r * 0.3, l, r * 0.3, NEGRO, en(math.cos(i * 1.571 + 0.785) * r * 0.95, y0 - l / 2, z + math.sin(i * 1.571 + 0.785) * r * 0.95), r=0.003, n=2)


def plasma(o, l=1.0):
    o.caja(0.086, 0.3 * l, 0.1, NEGRO, en(0, -0.05, 0.03), r=0.016, n=4); o.caja(0.094, 0.13, 0.05, PLACA, en(0, 0.0, 0.065), r=0.012, n=4)
    _serpentin(o, -0.17 * l, 0.2 * l, 0.05)
    o.torno([(0.05, 0), (0.054, 0.01), (0.054, 0.03), (0.036, 0.045), (0.036, 0.13 * l), (0.046, 0.14 * l), (0.046, 0.19 * l), (0.034, 0.195 * l), (0.026, 0.185 * l), (0.001, 0.17 * l)], METAL, 36, en(0, -0.37 * l, 0.045, rx=90)); o.bola(0.024, 0.01, 0.024, LUZ, en(0, -0.542 * l, 0.045), n=18)
    o.bola(0.036, 0.05, 0.036, LUZ, en(0, 0.0, 0.115), n=26); o.aro(0.037, 0.006, METAL, en(0, 0.0, 0.115, rx=90), n=32, k=8); o.aro(0.037, 0.006, METAL, en(0, 0.0, 0.115), n=32, k=8)
    _empunadura(o)
    for s_ in (-1, 1): C.trenza(o, [(s_ * 0.04, 0.05, 0.05), (s_ * 0.075, -0.05, 0.0), (s_ * 0.05, -0.17 * l, 0.02)], 0.01)
    if l > 0.9: o.caja(0.06, 0.11, 0.1, NEGRO, en(0, 0.15, 0.02), r=0.018, n=4); o.caja(0.064, 0.02, 0.12, METAL, en(0, 0.21, 0.015), r=0.008, n=3)


def pistola_plasma(o):
    with o.grupo(en(k=(0.82, 0.68, 0.82))): plasma(o, 0.82)


def fusion(o):
    """Arma de fusión: dos botellas y boca ancha de radiador."""
    o.caja(0.09, 0.32, 0.11, NEGRO, en(0, -0.07, 0.03), r=0.018, n=4); _empunadura(o)
    for s_ in (-1, 1): o.torno([(0.012, 0), (0.03, 0.012), (0.034, 0.03), (0.034, 0.19), (0.026, 0.21), (0.012, 0.22)], LIBREA, 28, en(s_ * 0.038, 0.06, 0.11, rx=90)); o.aro(0.035, 0.005, METAL, en(s_ * 0.038, -0.02, 0.11, rx=90), n=28, k=7)
    o.torno([(0.04, 0), (0.05, 0.02), (0.05, 0.16), (0.062, 0.18), (0.066, 0.3), (0.056, 0.31), (0.044, 0.3), (0.04, 0.24), (0.001, 0.23)], METAL, 40, en(0, -0.22, 0.04, rx=90))
    for i in range(7): o.torno([(0.052, 0), (0.06, 0.004), (0.06, 0.01), (0.052, 0.014)], NEGRO, 36, en(0, -0.23 - i * 0.021, 0.04, rx=90))
    o.bola(0.038, 0.014, 0.038, LUZ, en(0, -0.455, 0.04), n=22); o.caja(0.06, 0.1, 0.1, NEGRO, en(0, 0.14, 0.02), r=0.018, n=4)


def pesado(o):
    """Arma pesada de apoyo: cajón largo, asa, cinta de munición y cañón de gran calibre con freno."""
    o.caja(0.13, 0.44, 0.15, NEGRO, en(0, -0.12, 0.02), r=0.022, n=5); o.caja(0.14, 0.24, 0.07, PLACA, en(0, -0.12, 0.06), r=0.016, n=4); o.caja(0.11, 0.16, 0.13, METAL, en(0, -0.4, 0.025), r=0.02, n=4)
    for i in range(6): o.caja(0.118, 0.01, 0.07, NEGRO, en(0, -0.345 - i * 0.022, 0.03), r=0.003, n=2)
    _boca(o, -0.46, 0.05, 0.3, 0.03)
    o.tubo([(0, -0.02, 0.095), (0, -0.03, 0.165), (0, -0.2, 0.165), (0, -0.21, 0.095)], 0.014, METAL, 14, 7); o.tubo([(0, -0.055, 0.166), (0, -0.175, 0.166)], 0.0195, CUERO, 16)
    o.caja(0.12, 0.17, 0.16, METAL, en(-0.11, -0.13, -0.05), r=0.018, n=4); o.caja(0.126, 0.05, 0.166, PLACA, en(-0.11, -0.13, -0.05), r=0.014, n=3)
    for i in range(7):
        t = i / 6; o.torno([(0.012, 0), (0.012, 0.045), (0.002, 0.062)], ORO, 14, en(-0.1 + 0.055 * t, -0.11, 0.045 + 0.045 * math.sin(t * 3.1), rx=90))
    for s_ in (-1, 1): o.remaches([(s_ * 0.066, y, z) for y in (0.06, -0.28) for z in (-0.03, 0.02)], 0.009, METAL, (s_, 0, 0))
    _empunadura(o); o.caja(0.07, 0.09, 0.11, NEGRO, en(0, 0.14, 0.01), r=0.02, n=4); visor(o, -0.06, 0.2, 0.12, 0.02)


def lanzallamas(o):
    o.caja(0.084, 0.34, 0.1, NEGRO, en(0, -0.08, 0.03), r=0.016, n=4); _empunadura(o)
    o.torno([(0.02, 0), (0.046, 0.012), (0.052, 0.035), (0.052, 0.17), (0.046, 0.195), (0.02, 0.21)], LIBREA, 34, en(0, -0.07, -0.05, rx=90)); o.aro(0.053, 0.006, METAL, en(0, -0.17, -0.05, rx=90), n=36, k=8)
    o.torno([(0.026, 0), (0.026, 0.22), (0.05, 0.235), (0.054, 0.3), (0.046, 0.31), (0.036, 0.3), (0.001, 0.27)], METAL, 34, en(0, -0.24, 0.045, rx=90))
    for i in range(8): o.bola(0.009, 0.009, 0.007, NEGRO, en(math.cos(i * 0.785) * 0.052, -0.505, 0.045 + math.sin(i * 0.785) * 0.052), n=12)
    o.torno([(0.008, 0), (0.008, 0.06), (0.004, 0.07)], ORO, 14, en(0, -0.49, -0.02, rx=70)); o.bola(0.011, 0.02, 0.014, LUZ, en(0, -0.56, 0.01), n=14)
    C.trenza(o, [(0.03, -0.1, -0.06), (0.075, -0.2, -0.02), (0.03, -0.32, 0.03)], 0.011); o.caja(0.06, 0.1, 0.1, NEGRO, en(0, 0.14, 0.02), r=0.018, n=4)


def lanzagranadas(o):
    bolter(o, 1.0)
    o.torno([(0.03, 0), (0.038, 0.01), (0.038, 0.2), (0.045, 0.21), (0.045, 0.25), (0.036, 0.255), (0.03, 0.24), (0.001, 0.22)], METAL, 34, en(0, -0.2, -0.045, rx=90))
    for i in range(6): o.torno([(0.018, 0), (0.019, 0.07), (0.01, 0.085)], ORO, 18, en(math.cos(i * 1.047) * 0.036, -0.13, -0.05 + math.sin(i * 1.047) * 0.036, rx=90))


ARMAS = {'plasma': plasma, 'pistola_plasma': pistola_plasma, 'fusion': fusion, 'pesado': pesado, 'lanzallamas': lanzallamas, 'lanzagranadas': lanzagranadas, 'bolter': bolter, 'carabina': carabina, 'francotirador': francotirador, 'pistolon': pistola_bolter, 'pistola': pistola_bolter, 'espada': espada, 'sable': lambda o: espada(o, 0.6, 0.055), 'cuchillo': cuchillo, 'sierra': sierra, 'puno_energia': puno, 'martillo': martillo, 'espadon': espada_mandoble}


# ── vestido completo ──

def vestir(o, J, R):
    """Servoarmadura completa. Cada pieza sabe qué hueso la mueve."""
    c, E = J['c'], estilo(R); J['emb'] = R['emb']
    lig = E['ligera']
    for k in (0, 1):
        o.hueso = C.PIERNA(k); pierna(o, J, k, c, E); o.hueso = C.BRAZO(k); brazo(o, J, k, c, E)
    o.hueso = C.TORSO; torso(o, J, c, R, E)
    if R['espalda'] not in ('salto', 'servobrazos') and not lig: o.hueso = ('pecho',); mochila(o, J, E, R)
    hm = R['hombro']; o.hueso = ('hombro_d',)
    tr = ORO if not (lig or E['condenado']) else METAL
    hombrera(o, J, 0, E, R, 'pergamino' if R['heroe'] and not E['caos'] and not E['plaga'] else 'franja' if hm in ('emblema', 'lisa') else hm, PLACA, tr)
    o.hueso = ('hombro_i',); hombrera(o, J, 1, E, R, hm, LIBREA, tr)
    if R['heroe'] or R['oficio'] in ('arcano', 'estandarte'):
        C.falda(o, J['M0'], 0.06, -0.5, (0.17, 0.155), (0.19, 0.215), TELA2, 4, 0.05, 276 if R['oficio'] != 'arcano' else 70, 20 if R['oficio'] != 'arcano' else 44, -0.02, slot2=TELA)
    adornos(o, J, R, E)
    if R['E'].get('pieles'):
        o.hueso = ('pecho',)
        with o.grupo(J['Mc']):
            az = np.random.default_rng(o.semilla)
            for i in range(90):
                a = math.radians(-165 + i * 3.7); q = az.uniform(0.9, 1.15); p = V3(math.sin(a) * 0.245, -math.cos(a) * 0.195, 0.165 + az.uniform(-0.02, 0.03))
                o.loft([p, p * V3(1.25 * q, 1.25 * q, 1) + V3(0, 0, -0.03), p * V3(1.42, 1.42, 1) + V3(0, 0, -0.11 * q)], [(0.022, 0.014), (0.02, 0.013), (0.002, 0.002)], PELO, n=8, suave=3)


def adornos(o, J, R, E):
    """Lo ganado en campaña: sellos, granadas, funda, cadenas. Cambia de un hermano a otro."""
    q = sum(ord(x) * (i + 3) for i, x in enumerate(R['agente'])) % 97; fe = not E['caos'] and not E['plaga']; M0, Mc = J['M0'], J['Mc']; y = pecho(0.95 if E['ligera'] else 1.0)
    o.hueso = ('pecho',)
    if fe and (R['heroe'] or q % 3): lacre(o, Mc @ en(0.17, y(0.17, -0.06) - 0.016, -0.06, rz=22), 1.35)
    if fe and R['heroe']: lacre(o, Mc @ en(-0.19, y(0.19, -0.03) - 0.014, -0.03, rz=-26), 1.05)
    if E['caos']:
        with o.grupo(Mc): C.cadena(o, [(-0.2, y(0.2, -0.06) - 0.016, -0.06), (-0.06, y(0.06, -0.12) - 0.02, -0.12), (0.1, y(0.1, -0.11) - 0.02, -0.11), (0.21, y(0.21, -0.02) - 0.016, -0.02)], 0.014, METAL)
    o.hueso = ('pelvis',)
    if q % 2: C.granadas(o, M0 @ en(-0.118, -0.178, 0.012), 2, 1.25)
    if q % 5 < 3: C.pistolera(o, M0 @ en(-0.215, 0.0, -0.02, ry=8), 1.2)
    if q % 4 == 0 or E['pua']: craneo(o, M0 @ en(-0.06, -0.18, -0.02, k=0.55), HUESO)
    o.hueso = (f'pierna_{LADO[q % 2]}',)
    if fe and q % 4 == 1: lacre(o, en(*(J['rod'][q % 2] + V3(0, -0.14, -0.1))), 1.05)
    o.hueso = C.TORSO


def explorador(o, J, R):
    """Neófito: caparazón ligero sobre mono de tela, con hombreras, rodilleras y botas del capítulo."""
    c, E = J['c'], {**estilo(R), 'ligera': True}; J['emb'] = R['emb']
    for k in (0, 1):
        C.tela_pierna(o, J, k, c, TELA, None, False)
        o.hueso = C.PIERNA(k); q = (-1, 1)[k]; rod, pie = J['rod'][k], J['pies'][k]
        with o.grupo(en(*rod, rz=q * 7)): placa(o, cupula((0.083, 0.098, 0.1), 100, (-58, 72), (0, -0.01, 0), 2.25), PLACA, 0.016, lambda U, V, D: 0.006 * (1 - ss(D, 0.012, 0.017)), None, (52, 40))
        with C.tramo(o, rod, pie):
            L = float(np.linalg.norm(pie - rod)); placa(o, arco([(0, -0.006, L * 0.13, 0.082, 0.09, 2.5), (0, 0, L * 0.45, 0.088, 0.1, 2.6), (0, 0, L * 0.84, 0.092, 0.108, 2.6)], 210), PLACA, 0.018, moldura(0.015, 0.007, 0, [(lambda U, V: np.where((V > 0.15) & (V < 0.85), (np.abs(U) - 0.34) * 0.16, 1), 0.007)]), None, (70, 50))
            for z in (0.3, 0.62): o.torno([(0.084, 0), (0.088, 0.004), (0.088, 0.02), (0.084, 0.024)], CUERO, 36, en(0, 0, L * z, k=(1, 1.1, 1)))
        with o.grupo(en(pie[0], pie[1], max(0.0, pie[2] - c['tob']), rz=q * 15, k=0.86)): bota(o, E)
        C.tela_brazo(o, J, k, c, TELA, PLACA, 1.15)
        o.hueso = (f'hombro_{LADO[k]}',); hombrera(o, J, k, E, R, 'emblema' if k else 'franja', LIBREA if k else PLACA, METAL)
    C.torso_soldado(o, J, c, TELA, PLACA, 'nada', 1.12)
    o.hueso = ('pecho',)
    with o.grupo(J['Mc']):
        placa(o, arco([(0, -0.005, -0.17, 0.14, 0.125, 2.4), (0, -0.012, -0.06, 0.185, 0.155, 2.4), (0, -0.01, 0.05, 0.21, 0.165, 2.4), (0, 0, 0.125, 0.175, 0.13, 2.3)], 196), PLACA, 0.02, moldura(0.014, 0.007, 0, [(lambda U, V: np.where(np.abs(U) < 0.86, (V - 0.34 - 0.14 * np.abs(U) ** 1.6) * 0.3, 1), 0.008), (lambda U, V: np.abs(U) * 0.3, 0.007)]), None, (84, 56), 0.009)
        alas_relieve(o, lambda x, z: -0.012 - 0.163 * math.sqrt(max(0.05, 1 - (x / 0.21) ** 2)) - 0.004, 0.13, 0.8, 0.9, 'gema')
        o.torno([(0.1, 0), (0.118, 0.008), (0.128, 0.04), (0.122, 0.052), (0.112, 0.046), (0.1, 0.016)], PLACA, 44, en(0, -0.004, 0.125, rx=8))
    C.petate(o, J); adornos(o, J, R, E)
