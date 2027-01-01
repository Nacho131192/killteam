"""Taller de geometría de las miniaturas. Solo numpy: cada pieza se genera entera, con sus cantos ya biselados.

Ejes de Blender: Z arriba y la figura mira hacia -Y, así que su mano derecha queda en -X.
"""
import math
import numpy as np

# Materiales: el número viaja en el color de cada vértice y la web le pone la pintura de cada bando.
PLACA, LIBREA, METAL, ORO, TELA, TELA2, CUERO, PIEL, HUESO, NEGRO, LUZ, PAPEL, CARNE, HOJA, PELO, CRISTAL = range(16)
DUROS = {PLACA, LIBREA, METAL, ORO, HOJA, LUZ, CRISTAL, HUESO}
V3 = lambda *a: np.array(a, dtype=float)


def normal(v):
    v = np.asarray(v, float)
    l = np.linalg.norm(v)
    return v / l if l > 1e-9 else V3(0, 0, 1)


def base(x, y, z, o=(0, 0, 0)):
    """Matriz con esos ejes como columnas."""
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, z, o
    return m


def en(x=0, y=0, z=0, rx=0, ry=0, rz=0, k=1):
    """Traslada, gira (grados, orden XYZ) y escala."""
    a, b, c = (math.radians(q) for q in (rx, ry, rz))
    X = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
    Y = np.array([[math.cos(b), 0, math.sin(b)], [0, 1, 0], [-math.sin(b), 0, math.cos(b)]])
    Z = np.array([[math.cos(c), -math.sin(c), 0], [math.sin(c), math.cos(c), 0], [0, 0, 1]])
    m = np.eye(4)
    m[:3, :3] = Z @ Y @ X @ np.diag([k] * 3 if np.isscalar(k) else k)
    m[:3, 3] = (x, y, z)
    return m


def mirar(de, a, arriba=(0, 0, 1)):
    """Marco en `de` cuyo eje Z apunta a `a`; X queda a un lado y el eje -Y, lo más arriba posible."""
    z = normal(np.subtract(a, de))
    u = np.asarray(arriba, float)
    if abs(z @ normal(u)) > 0.98:
        u = V3(0, 1, 0)
    x = normal(np.cross(u, z))
    return base(x, np.cross(z, x), z, de)


class Obra:
    """Acumula piezas. Cada cara guarda su material."""

    def __init__(self, seg=1.0, fino=True):
        self.v, self.f, self.s, self.n = [], [], [], 0
        # Patrón de cada cara (UV por esquina), pieza del patrón a la que pertenece y cuánto detalle merece.
        self.uv, self.carta, self.cartas, self.peso = [], [], 0, 1.0
        self.seg, self.fino = seg, fino
        self.pila = [np.eye(4)]
        # Huesos que pueden mover lo que se modele a continuación, esqueleto, calcas de pintura y familia de animación.
        self.hueso, self.partes, self.huesos, self.calcas, self.familia, self.dos = ('raiz',), [], {}, [], 'humano', False

    def registrar(self, nombre, padre, a, b):
        """Hueso de `a` a `b`, en las coordenadas del grupo abierto. Todos nacen sin giro: así los clips sirven para cualquiera."""
        t = self.pila[-1]
        g = lambda p: t[:3, :3] @ np.asarray(p, float) + t[:3, 3]
        self.huesos[nombre] = (padre, g(a), g(b))

    def calca(self, tipo, m, an, al, hondo=0.08):
        """Proyecta un dibujo pintado: X a lo ancho, Z hacia arriba y -Y hacia quien mira."""
        self.calcas.append((tipo, self.pila[-1] @ m, an, al, hondo))

    def lados(self, n, minimo=6):
        return max(minimo, int(round(n * self.seg)))

    def mas(self, v, f, slot, m=None, uv=None, carta=None, peso=1.0):
        """Añade caras. `uv`: una lista (u, v) por esquina y cara, en longitudes reales; `carta`: a qué pieza del patrón pertenece cada cara."""
        v = np.asarray(v, float)
        t = self.pila[-1] if m is None else self.pila[-1] @ m
        w = v @ t[:3, :3].T + t[:3, 3]
        giro = np.linalg.det(t[:3, :3]) < 0
        k = self.n
        self.partes.append((k, len(v), tuple(self.hueso), slot))
        self.f += [tuple(i + k for i in (c[::-1] if giro else c)) for c in f]
        self.s += [slot] * len(f)
        if uv is None: uv, carta = proyectar(v, f)
        e = abs(float(np.linalg.det(t[:3, :3]))) ** (1 / 3) * peso * self.peso * {NEGRO: 0.62, TELA: 0.68, TELA2: 0.68, PELO: 0.5, CUERO: 0.8}.get(slot, 1.0)
        for c, q in zip(f, uv): self.uv.append((np.asarray(q, float)[::-1] if giro else np.asarray(q, float)) * e)
        base_ = self.cartas; carta = np.zeros(len(f), int) if carta is None else np.asarray(carta, int)
        self.carta += (carta + base_).tolist(); self.cartas += int(carta.max()) + 1 if len(carta) else 0
        self.v.append(w)
        self.n += len(v)

    def grupo(self, m):
        o = self

        class G:
            def __enter__(s): o.pila.append(o.pila[-1] @ m); return o
            def __exit__(s, *a): o.pila.pop()
        return G()

    # ── volúmenes ──
    def caja(self, x, y, z, slot, m=None, r=0.015, t=(1, 1), n=2, dx=0, dy=0):
        """Caja de cantos redondeados. `t` estrecha la cara de arriba; `dx`, `dy` la desplazan."""
        h = np.array([x, y, z], float) / 2
        r = min(r, *(h * 0.9))
        n = n if self.fino else 1
        ejes = [np.unique(np.concatenate([np.linspace(-q, -q + r, n + 1), np.linspace(q - r, q, n + 1)])) for q in h]
        vs, fs, ind, uv, ca = [], [], {}, [], []

        def pt(p):
            k = tuple(np.round(p, 7))
            if k not in ind:
                ind[k] = len(vs)
                dentro = np.clip(p, -(h - r), h - r)
                d = np.subtract(p, dentro)
                l = np.linalg.norm(d)
                vs.append(dentro + (d / l * r if l > 1e-9 else 0))
            return ind[k]
        for e in range(3):
            u, w = (e + 1) % 3, (e + 2) % 3
            A, B = ejes[u], ejes[w]
            for s in (-1, 1):
                for i in range(len(A) - 1):
                    for j in range(len(B) - 1):
                        q = []
                        for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                            p = [0, 0, 0]
                            p[e], p[u], p[w] = s * h[e], A[a], B[b]
                            q.append(pt(p))
                        fs.append(tuple(q if s > 0 else q[::-1]))
                        k = [(A[a], B[b]) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]; uv.append(k if s > 0 else [(-x_, y_) for x_, y_ in k[::-1]]); ca.append(e * 2 + (s > 0))
        vs = np.array(vs)
        a = (vs[:, 2] + h[2]) / (2 * h[2])
        vs[:, 0] = vs[:, 0] * (1 + (t[0] - 1) * a) + dx * a
        vs[:, 1] = vs[:, 1] * (1 + (t[1] - 1) * a) + dy * a
        self.mas(vs, fs, slot, m, uv, ca)
        return self

    def loft(self, pts, radios, slot, n=16, e=2.0, m=None, tapa=True, arriba=(0, -1, 0), pliegue=None, suave=0, abre=None):
        """Cuerpo que sigue una línea con secciones de superelipse (`e` mayor: más cuadrado)."""
        pts = np.array(pts, float)
        R = np.array([(r, r) if np.isscalar(r) else r for r in radios], float)
        if len(R) != len(pts):
            x = np.linspace(0, 1, len(R))
            q = np.linspace(0, 1, len(pts))
            R = np.stack([np.interp(q, x, R[:, k]) for k in (0, 1)], 1)
        if suave:
            pts, R = curva(pts, suave), curva(R, suave)
        n = self.lados(n)
        N = len(pts)
        tan = np.array([normal(pts[min(N - 1, i + 1)] - pts[max(0, i - 1)]) for i in range(N)])
        u = np.asarray(arriba, float)
        if abs(tan[0] @ normal(u)) > 0.97:
            u = V3(0, 0, 1) if abs(tan[0][2]) < 0.9 else V3(1, 0, 0)
        y = normal(u - tan[0] * (u @ tan[0]))
        ang = np.arange(n) / n * 2 * math.pi
        ca, sa = np.cos(ang), np.sin(ang)
        cx, cy = np.sign(ca) * np.abs(ca) ** (2 / e), np.sign(sa) * np.abs(sa) ** (2 / e)
        vs = []
        for i in range(N):
            if i:
                y = normal(y - tan[i] * (y @ tan[i]))
            x = np.cross(y, tan[i])
            k = pliegue(ang, i / (N - 1)) if pliegue else 1.0
            vs.append(pts[i] + np.outer(cx * k * R[i, 0], x) + np.outer(cy * k * R[i, 1], y))
        fs = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(N - 1) for j in range(n)]
        vs = np.concatenate(vs)
        uv, ca = tira(vs.reshape(N, n, 3)); nl = len(fs)
        if tapa:
            fs += [tuple(range(n))[::-1], tuple((N - 1) * n + j for j in range(n))]; uv += [plana(vs[list(f)]) for f in fs[nl:]]; ca += [max(ca) + 1, max(ca) + 2]
        # El sentido de las caras depende del marco: se corrige con el volumen.
        a = vs[[f[0] for f in fs[:n]]], vs[[f[1] for f in fs[:n]]], vs[[f[2] for f in fs[:n]]]
        c = pts[0] + (pts[1] - pts[0]) / 2
        if (np.einsum('ij,ij->i', np.cross(a[1] - a[0], a[2] - a[0]), a[0] - c)).sum() < 0:
            fs = [f[::-1] for f in fs]; uv = [[(-x, y) for x, y in q][::-1] for q in uv]
        self.mas(vs, fs, slot, m, uv, ca)
        return self

    def tubo(self, pts, r, slot, n=8, suave=4, m=None):
        """Cable o tubería por una serie de puntos."""
        return self.loft(pts, [r] * len(pts) if np.isscalar(r) else r, slot, n=n, m=m, suave=suave if len(pts) > 2 else 0)

    def torno(self, perfil, slot, n=20, m=None, abierto=False):
        """Revolución alrededor de Z de una lista (radio, altura), de abajo arriba por fuera."""
        n = self.lados(n)
        P = np.array(perfil, float)
        a = np.arange(n) / n * 2 * math.pi
        vs = np.concatenate([np.stack([np.cos(a) * r, np.sin(a) * r, np.full(n, z)], 1) for r, z in P])
        N = len(P)
        fs = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(N - 1) for j in range(n)]
        uv, ca = tira(vs.reshape(N, n, 3), 1.2); nl = len(fs)
        if not abierto:
            fs += [tuple(range(n))[::-1], tuple((N - 1) * n + j for j in range(n))]; uv += [plana(vs[list(f)]) for f in fs[nl:]]; ca += [max(ca) + 1, max(ca) + 2]
        self.mas(vs, fs, slot, m, uv, ca)
        return self

    def bola(self, rx, ry, rz, slot, m=None, n=18, lat=(-90, 90), e=2.0):
        """Elipsoide, entero o entre dos latitudes."""
        k = max(4, self.lados(n) // 2)
        t = np.radians(np.linspace(lat[0], lat[1], k + 1))
        P = [(max(1e-4, abs(math.cos(q)) ** (2 / e)), math.copysign(abs(math.sin(q)) ** (2 / e), math.sin(q))) for q in t]
        return self.torno(P, slot, n, (np.eye(4) if m is None else m) @ np.diag([rx, ry, rz, 1.0]))

    def aro(self, R, r, slot, m=None, n=24, k=8, arco=360, escala=(1, 1)):
        n = self.lados(n)
        a = np.radians(np.linspace(0, arco, n + 1))
        pts = np.stack([np.cos(a) * R * escala[0], np.sin(a) * R * escala[1], a * 0], 1)
        if arco < 360:
            return self.loft(pts, [r] * len(pts), slot, n=k, m=m, arriba=(0, 0, 1))
        k = max(4, int(k * self.seg))
        b = np.arange(k) / k * 2 * math.pi
        vs = []
        for q in a[:-1]:
            d = np.array([math.cos(q), math.sin(q), 0])
            c = d * R * np.array([escala[0], escala[1], 1])
            vs += [c + d * math.cos(w) * r + V3(0, 0, math.sin(w) * r) for w in b]
        fs = [(i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k) for i in range(n) for j in range(k)]
        L, l = 2 * math.pi * R / n, 2 * math.pi * r / k
        self.mas(np.array(vs), fs, slot, m, [[(i * L, j * l), ((i + 1) * L, j * l), ((i + 1) * L, (j + 1) * l), (i * L, (j + 1) * l)] for i in range(n) for j in range(k)], [i * 4 // n for i in range(n) for j in range(k)], 0.8)
        return self

    def lamina(self, G, grosor, slot, m=None, slot2=None):
        """Da cuerpo a una superficie dada por una rejilla de puntos (filas, columnas, 3)."""
        G = np.asarray(G, float)
        a, b = G.shape[:2]
        du, dv = np.gradient(G, axis=1), np.gradient(G, axis=0)
        N = np.cross(du, dv)
        N /= np.maximum(1e-9, np.linalg.norm(N, axis=2, keepdims=True))
        D = np.full((a, b, 1), grosor / 2)
        # El borde se afina para que el canto quede redondeado.
        D[0], D[-1], D[:, 0], D[:, -1] = (grosor * 0.3,) * 4
        vs = np.concatenate([(G + N * D).reshape(-1, 3), (G - N * D).reshape(-1, 3)])
        k = a * b
        i, j = np.meshgrid(np.arange(a - 1), np.arange(b - 1), indexing='ij')
        q = (i * b + j).ravel()
        sup = [(c, c + 1, c + b + 1, c + b) for c in q]
        inf = [(c + k, c + b + k, c + b + 1 + k, c + 1 + k) for c in q]
        borde = [*range(b), *(i * b + b - 1 for i in range(1, a)), *((a - 1) * b + j for j in range(b - 2, -1, -1)), *(i * b for i in range(a - 2, 0, -1))]
        lado = [(borde[x], borde[x] + k, borde[(x + 1) % len(borde)] + k, borde[(x + 1) % len(borde)]) for x in range(len(borde))]
        uv, per = rejilla(G); k2 = len(borde); z = lambda c: tuple(uv[c]); s_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G.reshape(-1, 3)[borde + borde[:1]], axis=0), axis=1))])
        self.mas(vs, sup + lado, slot, m, [[z(c) for c in f] for f in sup] + [[(s_[x], 0), (s_[x], grosor), (s_[x + 1], grosor), (s_[x + 1], 0)] for x in range(k2)], [0] * len(sup) + [1 + 4 * x // k2 for x in range(k2)])
        # Mismos vértices, forro de otro material.
        self.f += [tuple(x + self.n - len(vs) for x in (f if np.linalg.det((self.pila[-1] if m is None else self.pila[-1] @ m)[:3, :3]) > 0 else f[::-1])) for f in inf]
        self.s += [slot if slot2 is None else slot2] * len(inf)
        gi = np.linalg.det((self.pila[-1] if m is None else self.pila[-1] @ m)[:3, :3]) < 0; e = abs(float(np.linalg.det((self.pila[-1] if m is None else self.pila[-1] @ m)[:3, :3]))) ** (1 / 3) * 0.5 * self.peso
        for f in inf: q = np.array([(-uv[x - k][0], uv[x - k][1]) for x in f]) * e; self.uv.append(q[::-1] if gi else q)
        self.carta += [self.cartas] * len(inf); self.cartas += 1
        return self

    def perfil(self, pts, grosor, slot, m=None, b=0.008):
        """Silueta plana (en XZ) con grosor en Y y canto biselado."""
        P = np.array(pts, float)
        n = len(P)
        area = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
        if area < 0:
            P = P[::-1]
        a, c = np.roll(P, 1, 0), np.roll(P, -1, 0)
        u, w = P - a, c - P
        u /= np.maximum(1e-9, np.linalg.norm(u, axis=1, keepdims=True))
        w /= np.maximum(1e-9, np.linalg.norm(w, axis=1, keepdims=True))
        nn = np.stack([-(u + w)[:, 1], (u + w)[:, 0]], 1)
        nn /= np.maximum(1e-9, np.linalg.norm(nn, axis=1, keepdims=True))
        I = P + nn * b
        g = grosor / 2
        b = min(b, g * 0.8)
        y = lambda Q, k: np.stack([Q[:, 0], np.full(n, k), Q[:, 1]], 1)
        vs = np.concatenate([y(I, -g), y(P, -g + b), y(P, g - b), y(I, g)])
        fs = [tuple(range(n)), tuple(3 * n + i for i in range(n))[::-1]]
        for k in range(3):
            fs += [(k * n + (i + 1) % n, k * n + i, (k + 1) * n + i, (k + 1) * n + (i + 1) % n) for i in range(n)]
        self.mas(vs, fs, slot, m)
        return self

    def remaches(self, pts, r, slot=ORO, hacia=(0, -1, 0)):
        if self.fino:
            for p in pts:
                self.bola(r, r, r * 0.7, slot, mirar(p, np.add(p, hacia)), n=7, lat=(0, 90))
        return self


def plana(P):
    """Una cara suelta, extendida sobre su plano."""
    P = np.asarray(P, float); n = normal(np.cross(np.roll(P, -1, 0) - P.mean(0), P - P.mean(0)).sum(0)) * -1
    x = normal(np.cross((0, 0, 1) if abs(n[2]) < 0.9 else (1, 0, 0), n)); y = np.cross(n, x)
    return np.stack([P @ x, P @ y], 1)


def tira(G, corte=1e9):
    """Patrón de un cuerpo de anillos cerrados: una tira con su costura; se parte donde la pieza se pliega sobre sí misma."""
    N, n = G.shape[:2]; C = np.concatenate([G, G[:, :1]], 1)
    lu = np.concatenate([np.zeros((N, 1)), np.cumsum(np.linalg.norm(np.diff(C, axis=1), axis=2), 1)], 1); lu -= lu[:, -1:] / 2
    dv = np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1); lv = np.concatenate([[0], np.cumsum(dv)]); ca, c = [], 0
    r = np.linalg.norm(G - G.mean(1, keepdims=True), axis=2).mean(1); d = np.diff(r) / np.maximum(1e-9, dv); ant = None
    for i in range(N - 1):
        # Un anillo casi plano (una tapa, un reborde) no se puede seguir estirando con la pared.
        z = 0 if abs(d[i]) < 0.8 else 1 if d[i] > 0 else -1
        if corte < 9 and ant is not None and z != ant: c += 1
        ant = z; ca += [c] * n
    return [[(lu[i, j], lv[i]), (lu[i, j + 1], lv[i]), (lu[i + 1, j + 1], lv[i + 1]), (lu[i + 1, j], lv[i + 1])] for i in range(N - 1) for j in range(n)], ca


def rejilla(G):
    """Patrón de una plancha: longitudes medidas desde su eje central."""
    nv, nu = G.shape[:2]
    lu = np.concatenate([np.zeros((nv, 1)), np.cumsum(np.linalg.norm(np.diff(G, axis=1), axis=2), 1)], 1); lu = lu - lu[:, nu // 2:nu // 2 + 1]
    lv = np.concatenate([np.zeros((1, nu)), np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2), 0)], 0)
    lv = lv - lv[nv // 2:nv // 2 + 1] + lv[nv // 2].mean()
    return np.stack([lu, lv], 2).reshape(-1, 2), lu


def proyectar(v, f):
    """Patrón de reserva: cada cara al plano del eje al que más mira."""
    v = np.asarray(v, float); uv, ca = [], []
    for c in f:
        P = v[list(c)]; n = np.cross(P, np.roll(P, -1, 0)).sum(0); e = int(np.argmax(np.abs(n))); s = n[e] >= 0
        a, b = (e + 1) % 3, (e + 2) % 3; uv.append(np.stack([P[:, a] * (1 if s else -1), P[:, b]], 1)); ca.append(e * 2 + s)
    return uv, ca


def curva(P, k):
    """Catmull-Rom con `k` tramos entre puntos."""
    P = np.asarray(P, float)
    Q = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    out = []
    for i in range(1, len(Q) - 2):
        for t in np.arange(k) / k:
            a, b, c, d = Q[i - 1:i + 3]
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [P[-1]])


def codo(a, c, l1, l2, polo):
    """Articulación intermedia de un brazo o una pierna que va de `a` a `c`."""
    a, c = np.asarray(a, float), np.asarray(c, float)
    d = c - a
    l = np.linalg.norm(d)
    if l >= (l1 + l2) * 0.999:
        c = a + d / l * (l1 + l2) * 0.999
        d = c - a
        l = np.linalg.norm(d)
    u = d / l
    x = (l1 * l1 - l2 * l2 + l * l) / (2 * l)
    h = math.sqrt(max(0, l1 * l1 - x * x))
    p = np.asarray(polo, float)
    return a + u * x + normal(p - u * (p @ u)) * h, c


def pesos(o):
    """Qué hueso mueve cada vértice, hasta cuatro.

    Las piezas duras siguen enteras al hueso más cercano, para que una placa no se doble; telas, cuero, piel y goma reparten el
    giro con una caída suave alrededor de la articulación.
    """
    V = np.concatenate(o.v)
    nombres = list(o.huesos)
    A = np.array([o.huesos[n][1] for n in nombres]); B = np.array([o.huesos[n][2] for n in nombres])
    W = np.zeros((len(V), len(nombres)), dtype=np.float32)
    D = B - A
    L = np.maximum(1e-9, (D * D).sum(1))

    def dist(P):
        t = np.clip(((P[:, None] - A[None]) * D[None]).sum(2) / L[None], 0, 1)
        return np.linalg.norm(P[:, None] - (A[None] + D[None] * t[..., None]), axis=2)
    for ini, n, ctx, slot in o.partes:
        c = list(range(len(nombres))) if '*' in ctx else [nombres.index(h) for h in ctx if h in nombres] or [0]
        P = V[ini:ini + n]
        if len(c) == 1: W[ini:ini + n, c[0]] = 1
        elif slot in DUROS: W[ini:ini + n, c[int(np.argmin(dist(P.mean(0)[None])[0][c]))]] = 1
        else:
            w = 1 / (dist(P)[:, c] ** 2 + 4e-4) ** 2
            W[ini:ini + n][:, c] = 0
            w /= w.sum(1, keepdims=True)
            w[w < 0.04] = 0
            M = np.zeros((n, len(nombres)), dtype=np.float32); M[:, c] = w / w.sum(1, keepdims=True)
            W[ini:ini + n] = M
    I = np.argsort(-W, axis=1)[:, :4]
    w = np.take_along_axis(W, I, 1)
    if I.shape[1] < 4:
        f = 4 - I.shape[1]; I = np.pad(I, ((0, 0), (0, f))); w = np.pad(w, ((0, 0), (0, f)))
    return nombres, I.astype(np.uint8), (w / w.sum(1, keepdims=True)).astype(np.float32)
