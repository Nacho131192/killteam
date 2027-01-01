"""Cuerpos: un esqueleto común con posturas, y cada linaje lo viste a su manera. También las criaturas sin forma humana."""
import math
from taller import *
import armas as A
import cabezas as K

H = dict(muslo=0.42, tibia=0.42, tob=0.09, cad=0.09, torso=0.36, homb=0.2, hz=0.12, cuello=0.17, cy=0.0, brazo=0.27, ante=0.26, paso=0.17, kc=1.0, mano=1.0)
LINAJES = {
    'servo': dict(muslo=0.41, tibia=0.43, tob=0.11, cad=0.13, torso=0.38, homb=0.335, hz=0.13, cuello=0.2, cy=-0.03, brazo=0.28, ante=0.28, paso=0.25, kc=1.0, mano=1.25),
    'soldado': dict(), 'manto': dict(paso=0.12), 'agil': dict(muslo=0.47, tibia=0.48, torso=0.36, homb=0.185, paso=0.17, kc=0.95),
    'orko': dict(muslo=0.33, tibia=0.33, tob=0.1, cad=0.15, torso=0.4, homb=0.38, hz=0.1, cuello=0.1, cy=-0.17, brazo=0.34, ante=0.34, paso=0.28, kc=1.2, mano=1.55),
    'ogro': dict(muslo=0.4, tibia=0.4, tob=0.11, cad=0.16, torso=0.46, homb=0.4, hz=0.13, cuello=0.2, cy=-0.08, brazo=0.34, ante=0.34, paso=0.28, kc=1.05, mano=1.5),
    'cabrio': dict(muslo=0.42, tibia=0.46, tob=0.12, cad=0.12, torso=0.4, homb=0.27, cuello=0.17, cy=-0.07, brazo=0.3, ante=0.29, paso=0.2, kc=1.05, mano=1.15),
    'ave': dict(muslo=0.44, tibia=0.5, tob=0.1, cad=0.1, torso=0.38, homb=0.2, cuello=0.18, cy=-0.07, brazo=0.3, ante=0.3, paso=0.18, kc=1.0),
    'enano': dict(muslo=0.24, tibia=0.26, tob=0.09, cad=0.13, torso=0.32, homb=0.27, hz=0.11, cuello=0.15, cy=-0.02, brazo=0.21, ante=0.21, paso=0.19, kc=1.12, mano=1.15),
    'necro': dict(muslo=0.43, tibia=0.45, cad=0.11, torso=0.4, homb=0.26, hz=0.13, cuello=0.17, cy=-0.07, brazo=0.3, ante=0.3, paso=0.2, kc=1.05),
    'traje': dict(muslo=0.37, tibia=0.43, tob=0.12, cad=0.15, torso=0.42, homb=0.33, hz=0.12, cuello=0.19, cy=-0.06, brazo=0.27, ante=0.32, paso=0.26, kc=1.0, mano=1.2),
    'insecto': dict(muslo=0.4, tibia=0.5, cad=0.1, torso=0.36, homb=0.2, cuello=0.16, cy=-0.05, paso=0.2, kc=1.05),
}


def marco_arma(p, g, arriba=(0, 0, 1)):
    """Arma en `p` cuyo cañón (-Y local) sigue `g`."""
    y = -normal(g)
    x = normal(np.cross(y, normal(arriba)))
    return base(x, y, np.cross(x, y), p)


def marco_filo(p, d, filo=(0, -1, 0)):
    """Filo en `p` que sube por `d`, con el corte hacia `filo`."""
    z = normal(d)
    y = normal(-np.asarray(filo, float) + z * (np.asarray(filo, float) @ z))
    return base(np.cross(y, z), y, z, p)


# Manos respecto a la línea de hombros: (x, y, z) en anchos de brazo; direcciones de arma.
POSES = {
    'porte': dict(d=(-0.28, -0.62, -0.62), gd=(0.5, -0.82, -0.1), larga=0.34, lean=6, giro=-14),
    'apunta': dict(d=(-0.42, -0.62, -0.02), gd=(0.12, -1, 0.0), larga=0.36, lean=8, giro=-22, mira=-4),
    'cadera': dict(d=(-0.5, -0.3, -0.95), gd=(0.22, -1, 0.0), larga=0.3, sube=0.16, lean=4, giro=-16),
    'hombro': dict(d=(-0.3, -0.62, 0.08), gd=(0.06, -1, 0.05), larga=0.16, lean=4, giro=-10),
    'asalto': dict(d=(-0.95, -0.35, 0.55), fd=(-0.25, -0.35, 1), i=(0.35, -1.25, -0.12), gi=(-0.1, -1, 0.0), lean=14, giro=-18, zanja=1),
    'duelo': dict(d=(-0.95, -0.6, -0.3), fd=(-0.5, -0.3, 1), i=(0.55, -0.55, -0.75), gi=(0.1, -1, -0.25), lean=8, giro=12, zanja=1),
    'mando': dict(d=(-0.75, -0.25, -1.1), fd=(-0.3, -0.9, -0.55), i=(0.55, -1.25, 0.25), gi=(0.15, -1, 0.1), lean=2, giro=-8),
    'alza': dict(d=(-0.55, -0.1, 1.1), fd=(-0.15, -0.1, 1), i=(0.55, -0.6, -0.6), gi=(0.1, -1, -0.1), lean=2, giro=8),
    'planta': dict(d=(-0.95, -0.6, -0.35), fd=(-0.02, -0.03, 1), i=(0.5, -0.75, -0.55), gi=(0.1, -1, 0), lean=2, giro=6),
    'dosmanos': dict(d=(-0.5, -0.55, -0.55), fd=(0.38, -0.3, 0.9), doble=0.3, lean=12, giro=14, zanja=1),
    'verdugo': dict(d=(-0.3, -0.45, 0.75), fd=(-0.55, 0.45, 0.85), doble=-0.24, lean=10, giro=-22, zanja=1),
    'gemelas': dict(d=(-0.95, -0.55, -0.3), fd=(-0.55, -0.3, 0.9), i=(0.9, -0.8, -0.5), fi=(0.6, -0.55, 0.55), gi=(0.1, -1, 0), lean=14, giro=0, zanja=1),
    'pistolas': dict(d=(-0.55, -1.15, 0.0), gd=(-0.1, -1, 0), i=(0.5, -1.0, -0.35), gi=(0.15, -1, -0.05), lean=6, giro=0),
    'guardia': dict(d=(-0.95, -0.25, -0.15), fd=(-0.35, -0.2, 1), i=(0.3, -0.75, -0.45), lean=10, giro=-16, zanja=1),
    'ofrenda': dict(d=(-0.9, -0.45, -0.35), fd=(-0.03, -0.05, 1), i=(0.65, -0.95, 0.05), fi=(0, 0, 1), gi=(0, -1, 0), lean=2, giro=-6),
    'trabajo': dict(d=(-0.4, -0.75, -0.6), fd=(0.1, -0.6, 0.8), i=(0.4, -0.75, -0.55), fi=(0, -0.3, 1), gi=(0, -1, 0), lean=10, giro=0),
    'zarpazo': dict(d=(-0.95, -0.85, 0.2), fd=(0.1, -0.85, 0.5), i=(0.8, -0.95, -0.45), fi=(-0.1, -0.9, 0.35), gi=(0, -1, 0), lean=20, giro=-10, zanja=1),
}


def esqueleto(c, pose, rodilla=False, orden=1.0):
    c = {**H, **c}
    q = POSES[pose] if isinstance(pose, str) else pose
    J = dict(c=c, pose=q)
    a = c['paso'] * (1.25 if q.get('zanja') else 1)
    yd, yi = (0.2, -0.2) if q.get('zanja') else (0.07, -0.09)
    if rodilla:
        yd, yi = 0.34, -0.2
    L = c['muslo'] + c['tibia']
    pz = c['tob'] + math.sqrt(max(0.05, (L * (0.965 if not q.get('zanja') else 0.93)) ** 2 - yi * yi))
    if c.get('abre'):
        # Zancada de verdad: cuanto más se separan los pies, más baja la cadera.
        L2 = (L * (0.975 if not q.get('zanja') else 0.95)) ** 2; pz = c['tob'] + math.sqrt(max(0.1, L2 - max(yd * yd, yi * yi) - (a - c['cad']) ** 2))
    if rodilla:
        pz = c['tob'] + c['tibia'] * 1.08
    J['pelvis'] = V3(0, 0, pz)
    J['pies'] = [V3(-a, yd, c['tob']), V3(a, yi, c['tob'])]
    J['cad'] = [V3(-c['cad'], 0, pz), V3(c['cad'], 0, pz)]
    if rodilla:
        J['pies'][0] = V3(-a * 0.9, 0.42, c['tob'] + 0.05)
        J['rod'] = [V3(-a * 0.8, 0.02, 0.09), codo(J['cad'][1], J['pies'][1], c['muslo'], c['tibia'], (0.1, -1, 0.3))[0]]
    else:
        J['rod'] = [codo(J['cad'][k], J['pies'][k], c['muslo'], c['tibia'], ((-1, 1)[k] * 0.35, -1, 0))[0] for k in (0, 1)]
    J['M0'] = en(0, 0, pz, rz=q['giro'] * 0.25)
    J['Mc'] = en(0, 0, pz) @ en(rx=q['lean'], rz=q['giro'] * 0.7) @ en(0, 0, c['torso'])
    M, w, b = J['Mc'], c['homb'], c['brazo']
    at = lambda p: (M @ np.append(p, 1))[:3]
    J['hom'] = [at((-w, 0, c['hz'])), at((w, 0, c['hz']))]
    # Las manos se fijan en un marco que mira al frente: el arma siempre apunta a donde mira la figura.
    F = en(*(M[:3, 3])) @ en(rx=q['lean'] * 0.4)
    k = b * 1.0
    man = lambda p: (F @ np.array([p[0] * (w + b * 0.35), p[1] * k * 1.35, c['hz'] + p[2] * k * 1.15, 1]))[:3]
    d = man(q['d'])
    J['Md'] = marco_arma(d, q['gd']) if 'gd' in q else marco_filo(d, q['fd'])
    if 'larga' in q:
        i = (J['Md'] @ np.array([0, -q['larga'], q.get('sube', 0) - 0.02, 1]))[:3]
        J['Mi'] = marco_arma(i, q['gd'])
    elif 'doble' in q:
        i = (J['Md'] @ np.array([0, 0, q['doble'], 1]))[:3]
        J['Mi'] = J['Md'] @ en(0, 0, q['doble'])
    else:
        i = man(q['i'])
        J['Mi'] = marco_arma(i, q['gi']) if 'gi' in q and 'fi' not in q else marco_filo(i, q.get('fi', (0, -1, 0)))
        J['Mig'] = marco_arma(i, q.get('gi', (0, -1, 0)))
    J['Mpg'] = marco_arma(d, q.get('gd', (0, -1, 0)))
    J['man'] = [d, i]
    J['cod'] = []
    for s in (0, 1):
        e, m = codo(J['hom'][s], J['man'][s], c['brazo'], c['ante'], ((-1, 1)[s] * 0.75, 0.25, -0.85))
        J['cod'].append(e)
        if 'larga' not in q:
            J['man'][s] = m
    J['Mk'] = M @ en(0, c['cy'], c['cuello']) @ en(rz=-q['giro'] * 0.6 + q.get('mira', 0), rx=-q['lean'] * 0.7, k=c['kc'])
    return J


def funda(o, z0, z1, radios, slot, arco=120, g=0.02, e=2.0, nz=6, na=13, giro=0, m=None, slot2=None, filo=None):
    """Plancha que abraza un miembro por delante: `arco` grados alrededor de -Y."""
    R = np.array([(r, r) if np.isscalar(r) else r for r in radios], float)
    t = np.linspace(0, 1, nz)
    rx, ry = (np.interp(t, np.linspace(0, 1, len(R)), R[:, k]) for k in (0, 1))
    marco = o.fino and g >= 0.016 and slot in (PLACA, LIBREA, METAL, CUERO) and abs(z1 - z0) > 0.1
    u = np.linspace(-1, 1, max(5, o.lados(na)))
    if marco:
        # Reborde en relieve: la plancha se hunde por dentro de un marco, como una armadura de varias capas.
        t = np.unique(np.concatenate([[0, 0.055, 0.1], np.linspace(0.1, 0.9, nz), [0.9, 0.945, 1]]))
        u = np.unique(np.concatenate([[-1, -0.94, -0.88], np.linspace(-0.88, 0.88, len(u)), [0.88, 0.94, 1]]))
        rx, ry = (np.interp(t, np.linspace(0, 1, len(R)), R[:, k]) for k in (0, 1))
        nz = len(t)
    A_ = np.radians(u * arco / 2) + math.radians(giro)
    s, c = np.sin(A_), np.cos(A_)
    s, c = np.sign(s) * np.abs(s) ** (2 / e), np.sign(c) * np.abs(c) ** (2 / e)
    h = (lambda i, j: -g * 0.42 if 0.08 < t[i] < 0.92 and abs(u[j]) < 0.9 else 0.0) if marco else (lambda i, j: 0.0)
    G = np.array([[(s[j] * (rx[i] + h(i, j)), -c[j] * (ry[i] + h(i, j)), z0 + (z1 - z0) * t[i]) for j in range(len(A_))] for i in range(nz)])
    o.lamina(G, g, slot, m, slot2=slot2)
    if filo is not None and o.fino:
        for i in (0, -1):
            o.loft(G[i], [g * 0.62] * len(G[i]), filo, n=6, m=m, arriba=(0, 0, 1))


def tramo(o, a, b):
    """Entra en el marco de un hueso: Z va de `a` a `b` y -Y queda al frente."""
    return o.grupo(mirar(a, b, (0, 1, 0)))


def arruga(hondo, donde, semilla=0):
    """Pliegues de tela tirante: se agolpan junto a la articulación (`donde`: 0 arriba, 1 abajo) y corren en diagonal."""
    f = semilla * 1.7

    def g(a, t):
        junta = math.exp(-((t - donde) / 0.34) ** 2)
        diag = np.sin(t * 34 + 1.6 * np.sin(a + f) + f); aro = np.sign(diag) * np.abs(diag) ** 0.65
        largo = np.sin(a * 3 + t * 5 + f) * 0.5 + np.sin(a * 7 - t * 8 + f * 2) * 0.28
        return 1 + hondo * (junta * aro * (0.65 + 0.35 * np.cos(a - f)) + (0.45 + 0.3 * t) * largo)
    return g


def dedos(o, M, k=1.0, s=NEGRO, filo=False):
    """Puño cerrado alrededor de un asidero vertical o de una empuñadura."""
    with o.grupo(M @ en(k=k)):
        z = 0 if filo else -0.025
        o.caja(0.07, 0.07, 0.088, s, en(0.004, 0.016, z - 0.01), r=0.024)
        for i in range(4):
            q = 0.026 - i * 0.022 + z
            # Tres falanges por dedo, cerradas sobre el asidero.
            o.caja(0.03, 0.05, 0.021, s, en(0.036, -0.014, q, rz=-10), r=0.009)
            o.caja(0.056, 0.027, 0.02, s, en(0.008, -0.042, q, rz=4), r=0.009)
            o.caja(0.024, 0.04, 0.019, s, en(-0.03, -0.024, q, rz=18), r=0.008)
            if o.fino and s != PIEL: o.caja(0.034, 0.016, 0.016, METAL if s == NEGRO else CUERO, en(0.05, 0.004, q), r=0.005)
        o.loft([(-0.03, 0.02, z + 0.012), (-0.046, -0.014, z + 0.034), (-0.014, -0.046, z + 0.046)], [(0.014, 0.016), (0.013, 0.014), (0.01, 0.01)], s, n=8, suave=3)
        o.torno([(0.04, 0), (0.046, 0.006), (0.046, 0.022), (0.04, 0.028)], CUERO if s != CUERO else NEGRO, 14, en(0.006, 0.046, z - 0.01, rx=-90))


def falda(o, M, z0, z1, r0, r1, slot, pliegues=9, hondo=0.06, abierta=0, n=40, viento=0.0, g=0.018, slot2=None):
    """Tela que cuelga de la cintura con pliegues que se abren hacia abajo. `abierta`: grados sin tela por delante."""
    fil = 17 if o.fino else 9
    n = int(n * (1.7 if o.fino else 1))
    A_ = np.radians(np.linspace(abierta / 2, 360 - abierta / 2, o.lados(n) + 1))
    G = []
    for i in range(fil):
        t = i / (fil - 1)
        r = np.array(r0) * (1 - t) + np.array(r1) * t
        h = 1 + hondo * t * (np.sin(A_ * pliegues + 0.5 * np.sin(t * 4)) + 0.4 * np.sin(A_ * pliegues * 2.3 + 1)) + hondo * 0.22 * np.sin(t * 13 + A_ * 3.1) * t * (1 - t) * 2 + hondo * 0.2 * np.sin(A_ * pliegues * 4.1 + t * 5) * t
        fin = 0.04 * t ** 3 * np.sin(A_ * 5 + 0.6)
        G.append(np.stack([np.sin(A_) * r[0] * h + viento * t * t * 0.4, -np.cos(A_) * r[1] * h + viento * t * t, z0 + (z1 - z0) * t + fin], 1))
    o.lamina(np.array(G), g, slot, M, slot2=slot2)


def capa(o, J, ancho, largo, slot, slot2=None, viento=0.16, y=0.1, collar=True):
    """Capa con caída y vuelo; nace en los hombros."""
    M, c = J['Mc'], J['c']
    G, n, fil = [], 43 if o.fino else 21, 23 if o.fino else 11
    p = (M @ np.array([0, 0, 0, 1]))[:3]
    for i in range(fil):
        t = i / (fil - 1)
        w = ancho * (0.92 + 0.5 * t)
        fila = []
        for j in range(n):
            x = j / (n - 1) * 2 - 1
            pl = math.sin(x * 9 + 0.6 + 0.6 * math.sin(t * 3)) * 0.042 * t ** 0.8 + math.sin(x * 17 + t * 2) * 0.016 * t + math.sin(t * 11 + x * 2.3) * 0.009 * math.sin(t * math.pi) + math.sin(x * 31 + t * 7) * 0.004 * t
            z = p[2] + c['hz'] + 0.05 - 0.05 * x * x * (1 - t) - largo * t
            fila.append((p[0] + x * w, p[1] + y + viento * t ** 1.6 + pl - 0.09 * abs(x) ** 2.2 * (1 - 0.4 * t), max(0.02, z + 0.03 * math.sin(x * 7) * t)))
        G.append(fila)
    G = np.array(G)
    o.lamina(G, 0.022, slot, slot2=slot if slot2 is None else slot2)
    o.loft(G[-1] + V3(0, 0, 0.012), [0.014] * n, ORO, n=6, arriba=(0, 0, 1))
    if collar:
        with o.grupo(M):
            o.tubo([(-ancho * 0.8, -0.1, c['hz'] + 0.05), (0, -0.02 - 0.13, c['hz'] - 0.01), (ancho * 0.8, -0.1, c['hz'] + 0.05)], 0.012, ORO, 7, 5)


def emblema(o, tipo, M, k=1.0):
    """Insignias propias de cada casa, en relieve."""
    with o.grupo(M @ en(k=k)):
        if tipo == 'ala':
            for s in (-1, 1):
                for i in range(4):
                    o.perfil([(0.02, 0.0 - i * 0.012), (0.15 - i * 0.018, 0.045 - i * 0.022), (0.145 - i * 0.02, 0.022 - i * 0.022), (0.02, -0.02 - i * 0.012)], 0.016, ORO, en(rz=0 if s > 0 else 180), b=0.004)
            o.bola(0.026, 0.016, 0.036, ORO, n=10)
        elif tipo == 'craneo':
            A.craneo(o, en(0, 0.05, -0.02, k=0.62), HUESO)
        elif tipo == 'estrella':
            for i in range(8):
                o.perfil([(0.015, -0.01), (0.09, -0.006), (0.12, 0), (0.09, 0.006), (0.015, 0.01)], 0.014, ORO, en(ry=i * 45), b=0.003)
            o.aro(0.05, 0.008, ORO, en(rx=90), n=18, k=6)
        elif tipo == 'rueda':
            o.aro(0.05, 0.013, ORO, en(rx=90), n=18, k=6)
            for i in range(8):
                o.caja(0.018, 0.016, 0.022, ORO, en(ry=i * 45) @ en(0.068), r=0.003)
            o.bola(0.02, 0.014, 0.02, LUZ, n=8)
        elif tipo == 'llama':
            for x, h in ((0, 0.13), (-0.03, 0.08), (0.03, 0.08)):
                o.perfil([(x - 0.02, -0.04), (x + 0.02, -0.04), (x + 0.024, 0.01), (x, h - 0.03), (x - 0.02, 0.01)], 0.014, ORO, b=0.004)
        elif tipo == 'gema':
            o.bola(0.032, 0.02, 0.044, LUZ, n=12)
            o.aro(0.04, 0.007, ORO, en(rx=90, k=(0.9, 1, 1)), n=18, k=6, escala=(1, 1.25))
        elif tipo == 'circulo':
            o.aro(0.05, 0.009, LUZ, en(rx=90), n=22, k=6)
            o.caja(0.02, 0.012, 0.05, LUZ, en(0, 0, 0.02), r=0.004)
        elif tipo == 'moscas':
            for i in range(3):
                o.bola(0.03, 0.016, 0.03, ORO, en(math.sin(i * 2.094) * 0.045, 0, math.cos(i * 2.094) * 0.045), n=10)
        elif tipo == 'dientes':
            for i in range(5):
                o.perfil([(-0.016, 0.03), (0.016, 0.03), (0, -0.05)], 0.014, HUESO, en(-0.07 + i * 0.035), b=0.003)


# ── detalles que se reparten por las figuras ──

def sello(o, m, k=1.0, lado=1):
    """Sello de lacre con dos cintas de pergamino escritas."""
    with o.grupo(m @ en(k=k)):
        o.torno([(0.001, 0.016), (0.018, 0.015), (0.026, 0.011), (0.033, 0.004), (0.033, -0.004), (0.001, -0.004)][::-1], TELA2, 15, en(rx=90))
        for i in range(7):
            o.bola(0.008, 0.006, 0.008, TELA2, en(math.sin(i * 0.9) * 0.032, 0, math.cos(i * 0.9) * 0.032), n=7)
        o.aro(0.017, 0.003, ORO, en(0, -0.016, 0, rx=90), n=14, k=5)
        for x, l, g in ((-0.013, 0.17, -7), (0.015, 0.13, 9)):
            G = [[(x + q * 0.016 + math.sin(math.radians(g)) * t * l, -0.002 - 0.012 * math.sin(t * 5 + x * 40), -0.016 - t * l) for q in np.linspace(-1, 1, 4)] for t in np.linspace(0, 1, 9)]
            o.lamina(np.array(G), 0.005, PAPEL)


def trenza(o, pts, r, slot=NEGRO, abraz=True):
    """Manguera trenzada: tres cabos enrollados y abrazaderas."""
    if not o.fino:
        return o.tubo(pts, r, slot, 7)
    P = curva(pts, 6) if len(pts) > 2 else np.linspace(pts[0], pts[1], 10)
    T = np.gradient(P, axis=0)
    u = V3(0, 0, 1) if abs(normal(T[0])[2]) < 0.9 else V3(1, 0, 0)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    for c in range(3):
        Q = []
        for i, p in enumerate(P):
            t = normal(T[i]); x = normal(np.cross(u, t)); y = np.cross(t, x); a = L[i] / r * 0.55 + c * 2.094
            Q.append(p + (x * math.cos(a) + y * math.sin(a)) * r * 0.52)
        o.loft(Q, [r * 0.56] * len(Q), slot, n=6)
    if abraz:
        for i in (0, len(P) - 1):
            o.aro(r * 1.08, r * 0.3, METAL, mirar(P[i], P[i] + T[i]), n=12, k=5)


def bisagra(o, m, r=0.04, ancho=0.03):
    """Eje de articulación con tuerca y pletina."""
    with o.grupo(m):
        o.torno([(r, 0), (r * 1.1, ancho * 0.25), (r * 1.1, ancho * 0.7), (r * 0.8, ancho)], METAL, 16)
        o.torno([(r * 0.5, 0), (r * 0.5, ancho * 1.3), (r * 0.3, ancho * 1.5)], ORO, 6)
        if o.fino:
            for i in range(5): o.bola(r * 0.12, r * 0.12, r * 0.1, ORO, en(math.cos(i * 1.257) * r * 0.78, math.sin(i * 1.257) * r * 0.78, ancho * 0.85), n=6)


def granadas(o, m, n=2, k=1.0):
    with o.grupo(m @ en(k=k)):
        for i in range(n):
            x = (i - (n - 1) / 2) * 0.062
            o.bola(0.027, 0.027, 0.036, PLACA, en(x, 0, 0), n=12)
            for z in (-0.012, 0.0, 0.012): o.aro(0.0265, 0.003, METAL, en(x, 0, z), n=12, k=4)
            o.torno([(0.012, 0), (0.014, 0.012), (0.01, 0.022)], METAL, 8, en(x, 0, 0.032))
            o.caja(0.006, 0.01, 0.05, ORO, en(x + 0.018, 0, 0.03, ry=12), r=0.002)


def pistolera(o, m, k=1.0):
    with o.grupo(m @ en(k=k)):
        o.caja(0.06, 0.08, 0.16, CUERO, en(0, 0, -0.05, rx=8), r=0.018, t=(1.05, 1.25)); o.caja(0.066, 0.1, 0.03, CUERO, en(0, 0, 0.03, rx=8), r=0.01)
        o.caja(0.034, 0.045, 0.07, NEGRO, en(0, 0.018, 0.075, rx=20), r=0.012); o.bola(0.008, 0.005, 0.008, ORO, en(0.034, -0.01, 0.02), n=7)


def cadena(o, pts, r=0.012, slot=ORO):
    P = curva(pts, 7)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    for i, s in enumerate(np.arange(r, L[-1], r * 2.3)):
        q = np.array([np.interp(s, L, P[:, c]) for c in range(3)]); d = np.array([np.interp(min(L[-1], s + r), L, P[:, c]) for c in range(3)]) - q
        o.aro(r, r * 0.28, slot, mirar(q, q + normal(d)) @ en(rx=90, rz=0) @ en(ry=90 * (i % 2)), n=8, k=4, escala=(0.72, 1.25))


# ── vestidos por linaje ──

def _bota(o, P, k=1.0, s=PLACA, punta=METAL, giro=0):
    with o.grupo(en(P[0], P[1], 0, rz=giro, k=k)):
        if o.fino:
            # Suela con taco, cordones y hebilla.
            for i in range(6): o.caja(0.12, 0.018, 0.014, NEGRO, en(0, -0.16 + i * 0.042, 0.005), r=0.004)
            for i in range(3): o.caja(0.07, 0.014, 0.012, NEGRO, en(0, -0.1 + i * 0.03, 0.108 + i * 0.012, rx=-28), r=0.004)
            o.torno([(0.06, 0), (0.066, 0.006), (0.066, 0.026), (0.06, 0.032)], CUERO if s != CUERO else NEGRO, 18, en(0, 0.01, 0.13, k=(1, 1.1, 1))); o.caja(0.03, 0.014, 0.026, ORO, en(0.062, 0.0, 0.146, rz=80), r=0.005)
        o.caja(0.115, 0.27, 0.05, NEGRO, en(0, -0.045, 0.025), r=0.014)
        o.loft([(0, 0.07, 0.07), (0, -0.04, 0.085), (0, -0.16, 0.06)], [(0.058, 0.055), (0.056, 0.05), (0.05, 0.026)], s, n=14, e=2.8, suave=3, arriba=(0, 0, 1))
        o.bola(0.056, 0.05, 0.036, punta, en(0, -0.145, 0.058), n=12)


def servo_pierna(o, J, k, c, plaga=False):
    s = (-1, 1)[k]
    cad, rod, pie = J['cad'][k], J['rod'][k], J['pies'][k]
    with tramo(o, cad, rod):
        L = c['muslo']
        o.loft([(0, 0, -0.02), (0, 0, L * 0.45), (0, 0, L)], [(0.1, 0.11), (0.112, 0.12), (0.08, 0.085)], NEGRO, n=18, e=2.3, suave=3)
        funda(o, 0.04, L * 0.86, [(0.118, 0.13), (0.13, 0.142), (0.104, 0.115)], PLACA, 215, 0.028, 2.5, giro=s * 14)
    with o.grupo(en(*rod, rz=s * 8)):
        o.bola(0.088, 0.085, 0.1, PLACA, en(0, -0.04, 0.005), n=18, e=2.5)
        o.bola(0.05, 0.03, 0.055, LIBREA, en(0, -0.118, 0.01), n=14)
        for q in (-1, 1): bisagra(o, en(q * 0.082, -0.01, 0, ry=q * 90), 0.046, 0.022)
    with tramo(o, rod, pie):
        L = np.linalg.norm(pie - rod)
        # Greba acampanada en dos placas y pistón trasero.
        o.loft([(0, 0, 0.0), (0, 0.01, L * 0.3), (0, 0.012, L * 0.72), (0, 0, L * 0.98)], [(0.082, 0.085), (0.108, 0.118), (0.13, 0.14), (0.142, 0.158)], PLACA, n=24, e=2.7, suave=4)
        o.loft([(0, -0.115, L * 0.1), (0, -0.142, L * 0.55), (0, -0.15, L * 0.93)], [(0.03, 0.016), (0.036, 0.016), (0.042, 0.014)], LIBREA if k else PLACA, n=10, e=4, suave=2, arriba=(0, 1, 0))
        o.torno([(0.145, 0), (0.15, 0.008), (0.15, 0.022), (0.143, 0.03)], METAL, 24, en(0, 0.0, L * 0.9, k=(1, 1.1, 1)))
        o.caja(0.07, 0.05, L * 0.5, METAL, en(0, 0.13, L * 0.5), r=0.015)
        for q in (-1, 1): o.torno([(0.012, 0), (0.012, L * 0.5), (0.02, L * 0.5), (0.02, L * 0.78)], METAL, 9, en(q * 0.05, 0.155, L * 0.1))
        # Segunda placa de la espinilla y su cierre.
        funda(o, L * 0.18, L * 0.84, [(0.112, 0.122), (0.137, 0.149), (0.146, 0.162)], PLACA, 104, 0.02, 2.7, giro=0 if k else s * 4)
        for z in (0.3, 0.6): o.caja(0.03, 0.05, 0.045, METAL, en(-s * 0.128, 0.0, L * z), r=0.008)
        if k == 0: o.calca('galon', en(0, -0.15, L * 0.42, rx=180), 0.13, 0.13, 0.08)
    with o.grupo(en(pie[0], pie[1], 0, rz=s * 14)):
        o.caja(0.2, 0.36, 0.055, NEGRO, en(0, -0.05, 0.028), r=0.016)
        o.loft([(0, 0.1, 0.1), (0, -0.06, 0.105), (0, -0.2, 0.07)], [(0.094, 0.07), (0.092, 0.062), (0.078, 0.032)], PLACA, n=18, e=3, suave=3, arriba=(0, 0, 1))
        o.caja(0.15, 0.085, 0.06, METAL, en(0, -0.195, 0.065, rx=12), r=0.022)


def hombrera(o, J, k, r=0.19, estilo='lisa', s=PLACA, aro=ORO):
    """Hombrera esférica con ribete, orientada hacia fuera."""
    lado = (-1, 1)[k]
    M = J['Mc'] @ en(lado * (J['c']['homb'] + r * 0.2), 0.0, J['c']['hz'] + r * 0.12, ry=lado * 24)
    with o.grupo(M):
        G = []
        for t in np.linspace(0, 1, o.lados(11, 6)):
            fila = []
            for a in np.linspace(2 * math.pi, 0, o.lados(26) + 1):
                la = math.radians(90 - t * 104)
                fila.append((math.cos(la) * math.cos(a) * r, math.cos(la) * math.sin(a) * r * 1.06, math.sin(la) * r * 1.02))
            G.append(fila)
        o.lamina(np.array(G), 0.03, s, slot2=NEGRO)
        q = math.radians(-14)
        o.calca('emblema' if k else 'numeral', en(lado * r * 0.62, 0, r * 0.42, rz=lado * 90) @ en(rx=-22), r * 1.25, r * 1.25, r * 0.9)
        if o.fino:
            # Lama inferior y remaches del ribete.
            o.remaches([(math.cos(w) * (r + 0.02), math.sin(w) * (r + 0.02) * 1.06, math.sin(q) * r - 0.004) for w in np.linspace(0, 2 * math.pi, 15)[:-1]], 0.009, METAL, (lado * 0.2, 0, -1))
        o.torno([(math.cos(q) * r - 0.004, -0.028), (math.cos(q) * r + 0.02, -0.02), (math.cos(q) * r + 0.02, 0.014), (math.cos(q) * r - 0.002, 0.022)], aro, 28, en(0, 0, math.sin(q) * r, k=(1, 1.06, 1)))
        if estilo == 'franja':
            o.loft([(0, -r * 1.05 * math.cos(a), r * 1.04 * math.sin(a)) for a in np.radians(np.linspace(8, 172, 11))], [(0.03, 0.01)] * 11, LIBREA, n=8, e=4, arriba=(1, 0, 0))
        elif estilo == 'puas':
            for x, y in ((0, 0), (0.45, 0.35), (0.45, -0.35), (0.72, 0)):
                p = V3(lado * x, y, 0)
                p[2] = math.sqrt(max(0, 1 - x * x - y * y))
                o.torno([(0.022, -0.02), (0.016, 0.03), (0.001, 0.11)], HOJA, 7, mirar(p * r, p * 2 * r))
        elif estilo == 'craneo':
            with o.grupo(en(lado * r * 0.86, 0, r * 0.42, ry=lado * 52, rz=lado * 90)):
                A.craneo(o, en(0, 0.03, 0, k=0.9), HUESO)
        elif estilo == 'pergamino':
            o.bola(0.03, 0.03, 0.014, TELA2, en(lado * 0.3 * r, -r * 0.9, r * 0.42, rx=65), n=10)
            for x in (-0.018, 0.02):
                o.caja(0.032, 0.006, 0.16, PAPEL, en(lado * 0.3 * r + x, -r * 1.06, r * 0.05, rx=8, ry=x * 200), r=0.003)
        elif estilo == 'emblema':
            with o.grupo(en(lado * r * 1.0, 0, r * 0.3, ry=lado * 18, rz=lado * 90)):
                emblema(o, J.get('emb', 'ala'), np.eye(4), 0.95)
        elif estilo == 'bulbos':
            for i in range(9):
                a, b = i * 2.4, 0.3 + (i % 4) * 0.2
                p = V3(math.cos(a) * b, math.sin(a) * b, math.sqrt(max(0.05, 1 - b * b))) * r
                o.bola(0.035 + 0.012 * (i % 3), 0.035, 0.03, CARNE, en(*p), n=9)


def servo_brazo(o, J, k, c, mano=True):
    a, b, m = J['hom'][k], J['cod'][k], J['man'][k]
    with tramo(o, a, b):
        L = c['brazo']
        o.loft([(0, 0, 0), (0, 0, L * 0.5), (0, 0, L)], [(0.085, 0.085), (0.09, 0.09), (0.07, 0.07)], PLACA, n=16, e=2.3, suave=2)
    o.bola(0.082, 0.082, 0.082, NEGRO, en(*b), n=14)
    with tramo(o, b, m):
        L = np.linalg.norm(m - b)
        o.loft([(0, 0, 0.03), (0, 0, L * 0.35), (0, 0, L * 0.82)], [(0.07, 0.07), (0.098, 0.1), (0.08, 0.084)], PLACA, n=18, e=2.7, suave=3)
        o.torno([(0.084, 0), (0.094, 0.01), (0.094, 0.035), (0.084, 0.045)], LIBREA if k else METAL, 18, en(0, 0, L * 0.7))


def servo_torso(o, J, c, emb='ala', mochila=True, barriga=False):
    with o.grupo(J['M0']):
        o.caja(0.27, 0.22, 0.17, NEGRO, en(0, 0, 0.0), r=0.05)
        o.caja(0.15, 0.07, 0.2, PLACA, en(0, -0.115, -0.04, rx=-8), r=0.025, t=(1.35, 1))
        o.loft([(0, 0, 0.065), (0, 0, 0.125)], [(0.178, 0.146), (0.18, 0.15)], CUERO, n=24, e=2.7)
        o.caja(0.1, 0.045, 0.085, ORO, en(0, -0.15, 0.095), r=0.016)
        emblema(o, emb, en(0, -0.178, 0.095), 0.36)
        for x, g in ((-0.15, 24), (0.155, -24), (0.11, -12)):
            o.caja(0.075, 0.05, 0.09, CUERO, en(x, -0.115, 0.07, rz=g), r=0.014)
            o.caja(0.08, 0.055, 0.03, CUERO, en(x, -0.118, 0.1, rz=g), r=0.01)
        o.torno([(0.03, 0), (0.036, 0.01), (0.036, 0.1), (0.02, 0.11)], LIBREA, 10, en(0.17, 0.06, 0.03))
    M = J['Mc']
    with o.grupo(M):
        T = c['torso']
        for i in range(3):
            z = -T + 0.14 + i * 0.055
            o.loft([(0, 0, z), (0, -0.004, z + 0.03), (0, 0, z + 0.058)], [(0.14 + i * 0.01, 0.112), (0.158 + i * 0.01, 0.13), (0.14 + i * 0.01, 0.112)], NEGRO, n=20, e=2.5)
        # Coraza en quilla: pectorales, esternón y cuello.
        o.loft([(0, 0, -0.14), (0, -0.005, -0.06), (0, -0.01, 0.05), (0, 0.0, 0.14), (0, 0.01, 0.185)], [(0.19, 0.145), (0.245, 0.185), (0.285, 0.21), (0.26, 0.185), (0.15, 0.13)], PLACA, n=30, e=2.9, suave=4)
        for s in (-1, 1):
            o.loft([(s * 0.03, -0.185, 0.09), (s * 0.13, -0.19, 0.08), (s * 0.215, -0.13, 0.06)], [(0.085, 0.045), (0.088, 0.048), (0.06, 0.04)], PLACA, n=16, e=2.6, suave=3, arriba=(0, -1, 0))
            trenza(o, [(s * 0.1, -0.17, -0.1), (s * 0.19, -0.14, -0.17), (s * 0.2, 0.02, -0.19)], 0.024)
            trenza(o, [(s * 0.06, -0.15, -0.13), (s * 0.15, -0.155, -0.2), (s * 0.18, -0.02, -0.235)], 0.018)
            # Lama de la clavícula y perno del peto.
            funda(o, 0.1, 0.175, [(0.285, 0.2), (0.235, 0.172)], PLACA, 62, 0.018, 2.9, giro=s * 42, nz=4)
            o.torno([(0.016, 0), (0.019, 0.004), (0.012, 0.012)], ORO, 8, en(s * 0.2, -0.178, 0.015, rx=90, rz=s * 24))
        if barriga:
            o.bola(0.215, 0.215, 0.2, CARNE, en(0, -0.07, -0.2), n=24)
            for i in range(9):
                a = i * 2.4
                r = 0.05 + 0.014 * i
                o.bola(0.022 + 0.006 * (i % 3), 0.02, 0.022, HUESO if i % 3 == 0 else CARNE, en(math.sin(a) * r, -0.275 + r * r * 3, -0.2 + math.cos(a) * r), n=8)
        else:
            emblema(o, emb, en(0, -0.243, 0.07, rx=-4), 1.25)
        o.torno([(0.12, 0.0), (0.145, 0.03), (0.15, 0.07), (0.13, 0.075), (0.115, 0.03)], LIBREA, 24, en(0, -0.005, 0.145, rx=6))
        if mochila:
            o.caja(0.4, 0.15, 0.32, PLACA, en(0, 0.24, 0.04), r=0.045, t=(1.1, 1))
            o.caja(0.2, 0.06, 0.26, METAL, en(0, 0.325, 0.02), r=0.02)
            for s in (-1, 1):
                o.caja(0.1, 0.03, 0.2, PLACA, en(s * 0.155, 0.318, 0.05), r=0.018); o.calca('numeral' if s > 0 else 'oficio', en(s * 0.155, 0.335, 0.05, rz=180), 0.085, 0.085, 0.04)
                trenza(o, [(s * 0.09, 0.3, -0.1), (s * 0.13, 0.33, -0.18), (s * 0.06, 0.22, -0.26)], 0.018)
                o.remaches([(s * 0.195, 0.318, z) for z in (-0.08, 0.16)] + [(s * 0.085, 0.36, z) for z in (-0.1, 0.14)], 0.01, ORO, (0, 1, 0))
            for i in range(5):
                o.caja(0.14, 0.02, 0.018, NEGRO, en(0, 0.36, -0.06 + i * 0.04), r=0.004)
            for s in (-1, 1):
                o.bola(0.085, 0.085, 0.085, PLACA, en(s * 0.215, 0.25, 0.2), n=16)
                o.torno([(0.05, 0), (0.062, 0.05), (0.07, 0.06), (0.07, 0.085), (0.045, 0.085), (0.04, 0.05)], METAL, 16, en(s * 0.215, 0.27, 0.2, rx=-105, ry=s * 8))
                o.torno([(0.04, 0), (0.046, 0.02), (0.046, 0.17), (0.035, 0.19)], METAL, 12, en(s * 0.15, 0.27, -0.17))
    return M


def tela_pierna(o, J, k, c, s=TELA, greba=PLACA, rod=True, flaco=1.0):
    lado = (-1, 1)[k]
    cad, rd, pie = J['cad'][k], J['rod'][k], J['pies'][k]
    with tramo(o, cad, rd):
        o.loft([(0, 0, -0.03), (0, -0.008, 0.1), (0, -0.01, 0.22), (0, 0, c['muslo'])], [(0.09, 0.1), (0.096, 0.106), (0.084, 0.09), (0.066, 0.071)], s, n=40 if o.fino else 18, suave=9 if o.fino else 4, pliegue=arruga(0.062 * max(flaco, 0.12), 1.0, k))
        if flaco and o.fino:
            # Bolsillo de carga y correa.
            o.caja(0.035, 0.085, 0.11, s, en(-lado * 0.085, 0.01, 0.19, rz=lado * 4), r=0.012); o.caja(0.04, 0.09, 0.03, s, en(-lado * 0.087, 0.01, 0.145, rz=lado * 4), r=0.01); o.bola(0.006, 0.006, 0.006, ORO, en(-lado * 0.108, 0.01, 0.152), n=6)
            o.torno([(0.09, 0), (0.096, 0.004), (0.096, 0.022), (0.09, 0.026)], CUERO, 22, en(0, -0.006, 0.255, k=(0.92, 1.0, 1)))
    with tramo(o, rd, pie):
        L = np.linalg.norm(pie - rd)
        o.loft([(0, 0, 0), (0, 0.026, L * 0.3), (0, 0.016, L * 0.66), (0, 0, L)], [(0.066, 0.068), (0.074, 0.082), (0.06, 0.064), (0.054, 0.058)], s if greba is None else CUERO, n=34 if o.fino else 16, suave=8 if o.fino else 3, pliegue=arruga(0.05 * max(flaco, 0.15), 0.0, k + 2) if greba is None else None)
        if greba is None and o.fino:
            # Vendas de la pantorrilla.
            for i in range(5): o.torno([(0.066 - i * 0.002, 0), (0.073 - i * 0.002, 0.006), (0.072 - i * 0.002, 0.03), (0.064 - i * 0.002, 0.036)], CUERO, 22, en(0, 0.018 - i * 0.003, L * 0.5 + i * 0.034, rx=7 if i % 2 else -6, k=(0.94, 1.05, 1)))
        if greba is not None:
            funda(o, L * 0.08, L * 0.9, [(0.074, 0.082), (0.084, 0.095), (0.064, 0.074)], greba, 190, 0.018, 2.3)
    if rod:
        o.bola(0.062, 0.05, 0.072, greba if greba is not None else CUERO, en(rd[0], rd[1] - 0.045, rd[2], rz=lado * 8), n=14, e=2.4)
    _bota(o, pie, 1.0, CUERO, NEGRO, lado * 12)


def tela_brazo(o, J, k, c, s=TELA, guarda=PLACA, r=1.0, piel=False):
    a, b, m = J['hom'][k], J['cod'][k], J['man'][k]
    with tramo(o, a, b):
        if piel:
            # Deltoides, bíceps y tríceps con su surco.
            o.loft([(0, 0, -0.04), (0, 0, 0.05), (0, -0.006, 0.14), (0, 0, c['brazo'])], [(0.06 * r, 0.066 * r), (0.076 * r, 0.078 * r), (0.066 * r, 0.074 * r), (0.046 * r, 0.05 * r)], PIEL, n=30, suave=7, pliegue=lambda a, t: 1 - 0.07 * np.exp(-((np.abs(np.sin(a * 1.0 + 0.3))) / 0.22) ** 2) * math.sin(math.pi * min(1, t * 1.2)) + 0.03 * np.cos(a * 3) * t)
        else: o.loft([(0, 0, -0.03), (0, 0, 0.1), (0, 0, c['brazo'])], [(0.072 * r, 0.075 * r), (0.07 * r, 0.072 * r), (0.054 * r, 0.056 * r)], s, n=34 if o.fino else 15, suave=9 if o.fino else 4, pliegue=arruga(0.075, 1.0, k + 5))
    with tramo(o, b, m):
        L = np.linalg.norm(m - b)
        o.bola(0.055 * r, 0.056 * r, 0.055 * r, PIEL if piel else s, n=12)
        o.loft([(0, 0, 0), (0, 0, L * 0.4), (0, 0, L * 0.9)], [(0.052 * r, 0.052 * r), (0.058 * r, 0.061 * r), (0.038 * r, 0.04 * r)], PIEL if piel else s, n=32 if o.fino else 14, suave=8 if o.fino else 3, pliegue=(lambda a, t: 1 + 0.035 * np.cos(a * 4 + 0.5) * math.sin(math.pi * t)) if piel else arruga(0.07, 0.0, k + 7))
        if guarda is not None:
            funda(o, L * 0.2, L * 0.82, [(0.064 * r, 0.066 * r), (0.066 * r, 0.068 * r), (0.05 * r, 0.052 * r)], guarda, 230, 0.014)


def petate(o, J, tipo='lineas'):
    """Cinchas, bolsas, cantimplora y cuchillo: lo que lleva encima un soldado."""
    with o.grupo(J['M0']):
        o.loft([(0, 0, 0.05), (0, 0, 0.1)], [(0.135, 0.11), (0.137, 0.112)], CUERO, n=20, e=2.4)
        o.caja(0.055, 0.02, 0.045, ORO, en(0, -0.115, 0.075), r=0.008)
        for x, y, g in ((-0.09, -0.1, 14), (0.09, -0.1, -14), (-0.14, -0.02, 75), (0.145, -0.01, -75)):
            o.caja(0.065, 0.045, 0.085, CUERO, en(x, y, 0.045, rz=g), r=0.014)
            o.caja(0.07, 0.05, 0.03, CUERO, en(x * 1.01, y * 1.02, 0.075, rz=g), r=0.01)
            o.bola(0.007, 0.006, 0.007, ORO, en(x * 1.12, y * 1.26 - 0.006, 0.064), n=6)
        o.torno([(0.035, 0), (0.045, 0.01), (0.045, 0.1), (0.02, 0.12), (0.02, 0.14)], METAL, 12, en(0.1, 0.1, -0.05))


def torso_soldado(o, J, c, s=TELA, peto=PLACA, emb='ala', ancho=1.0, cinchas=True):
    with o.grupo(J['M0']):
        o.loft([(0, 0, -0.08), (0, 0, 0.02), (0, 0, 0.12)], [(0.1, 0.095), (0.135, 0.11), (0.122, 0.098)], s, n=20, e=2.3)
    with o.grupo(J['Mc']):
        w = c['homb'] * ancho
        o.loft([(0, 0, -c['torso'] + 0.06), (0, 0, -0.18), (0, 0, -0.02), (0, 0.005, 0.1), (0, 0.01, 0.17)], [(0.118, 0.096), (0.126, 0.1), (w * 0.86, 0.125), (w * 0.84, 0.105), (0.07, 0.066)], s, n=24, e=2.4, suave=4)
        if peto is not None:
            funda(o, -0.2, 0.11, [(0.138, 0.118), (w * 0.84, 0.148), (w * 0.9, 0.152), (w * 0.72, 0.13)], peto, 205, 0.026, 2.5, nz=8, na=19, slot2=NEGRO)
            funda(o, -0.16, 0.12, [(0.138, 0.118), (w * 0.88, 0.14), (w * 0.72, 0.125)], peto, 180, 0.024, 2.5, giro=180)
            if o.fino:
                for i in range(3): funda(o, -0.3 + i * 0.036, -0.252 + i * 0.036, [(0.134, 0.112), (0.14, 0.119)], peto, 150, 0.016, 2.4, nz=3)
                o.remaches([(k * w * 0.62, -0.138, z) for k in (-1, 1) for z in (-0.06, 0.06)], 0.008, ORO)
            o.calca('oficio', en(-w * 0.42, -0.15, 0.045), 0.062, 0.062, 0.06)
            emblema(o, emb, en(0, -0.172, 0.02), 0.8)
        o.torno([(0.085, 0), (0.098, 0.015), (0.092, 0.05), (0.08, 0.05)], peto if peto is not None else s, 18, en(0, 0, 0.135))
        if cinchas:
            for k in (-1, 1):
                o.loft([(k * 0.1, -0.13, -0.18), (k * 0.1, -0.168, -0.05), (k * 0.11, -0.13, 0.11), (k * 0.11, 0.0, 0.17), (k * 0.11, 0.13, 0.08), (k * 0.1, 0.12, -0.16)], [(0.02, 0.009)] * 6, CUERO, n=8, e=4, suave=3, arriba=(0, -1, 0))


def placa_hombro(o, J, k, r=0.095, s=PLACA, aro=LIBREA, capas=1):
    lado = (-1, 1)[k]
    for i in range(capas):
        M = J['Mc'] @ en(lado * (J['c']['homb'] + 0.02 + i * 0.022), 0, J['c']['hz'] + 0.03 - i * 0.055, ry=lado * (38 + i * 14))
        o.bola(r, r * 1.08, r * 0.8, s, M, n=18, lat=(-5, 90), e=2.4)
        if i == 0:
            with o.grupo(M): o.calca('emblema' if k else 'numeral', en(lado * r * 0.55, 0, r * 0.4, rz=lado * 90) @ en(rx=-25), r * 1.2, r * 1.2, r * 0.8)
        o.torno([(r * 0.98, -0.012), (r * 1.06, -0.006), (r * 1.06, 0.008), (r * 0.98, 0.014)], aro, 20, M @ en(k=(1, 1.08, 1)))


def toga(o, J, c, s=TELA, r=(0.27, 0.27), abierta=0, slot2=TELA2, pliegues=11):
    falda(o, J['M0'], 0.12, -(J['pelvis'][2] - 0.035), (0.13, 0.11), r, s, pliegues, 0.075, abierta, 52, 0.05, slot2=slot2)


def mangas(o, J, k, s=TELA, r=1.0):
    a, b, m = J['hom'][k], J['cod'][k], J['man'][k]
    with tramo(o, a, b):
        o.loft([(0, 0, -0.03), (0, 0, 0.14), (0, 0, J['c']['brazo'] + 0.02)], [(0.08 * r, 0.085 * r), (0.078 * r, 0.082 * r), (0.072 * r, 0.078 * r)], s, n=36 if o.fino else 16, suave=8 if o.fino else 3, pliegue=arruga(0.09, 1.0, k))
    with tramo(o, b, m):
        L = np.linalg.norm(m - b)
        o.loft([(0, 0, -0.02), (0, 0.02, L * 0.5), (0, 0.045, L * 0.88)], [(0.07 * r, 0.075 * r), (0.085 * r, 0.1 * r), (0.1 * r, 0.14 * r)], s, n=40 if o.fino else 18, suave=8 if o.fino else 3, pliegue=lambda a, t: 1 + 0.09 * t * np.sin(a * 6 + t * 2) + 0.05 * np.sin(a * 3 + t * 11) * (1 - t) + 0.03 * np.sin(a * 13) * t)


def musculo(o, pts, radios, s=PIEL, n=18):
    o.loft(pts, radios, s, n=int(n * (1.7 if o.fino else 1)), suave=8 if o.fino else 5, pliegue=(lambda a, t: 1 + 0.045 * np.cos(a * 3 + 0.7) * math.sin(math.pi * t) - 0.05 * np.exp(-(np.sin(a * 1.0 + 1.1) / 0.16) ** 2) * math.sin(math.pi * t) + 0.012 * np.sin(a * 11 + t * 9)) if o.fino and s in (PIEL, CARNE) else None)


def orko_cuerpo(o, J, c, armado=1):
    for k in (0, 1):
        lado = (-1, 1)[k]
        o.hueso = PIERNA(k)
        musculo(o, [J['cad'][k] + V3(0, 0, 0.04), (J['cad'][k] + J['rod'][k]) / 2, J['rod'][k]], [0.14, 0.15, 0.1], TELA)
        musculo(o, [J['rod'][k], (J['rod'][k] + J['pies'][k]) / 2 + V3(0, 0.02, 0), J['pies'][k] + V3(0, 0, 0.0)], [0.105, 0.12, 0.1], TELA)
        o.bola(0.09, 0.05, 0.09, METAL, en(*(J['rod'][k] + V3(0, -0.085, 0)), rz=lado * 8), n=14, e=3)
        _bota(o, J['pies'][k], 1.45, CUERO, METAL, lado * 18)
        a, b, m = J['hom'][k], J['cod'][k], J['man'][k]
        o.hueso = BRAZO(k)
        musculo(o, [a + normal(a - b) * 0.05, a + (b - a) * 0.3, a + (b - a) * 0.65, b], [0.12, 0.155, 0.14, 0.095])
        musculo(o, [b, b + (m - b) * 0.35, b + (m - b) * 0.9], [0.1, 0.13, 0.085])
        with tramo(o, b, m):
            L = np.linalg.norm(m - b)
            o.torno([(0.12, 0), (0.135, 0.01), (0.13, 0.1), (0.11, 0.11)], CUERO, 16, en(0, 0, L * 0.5))
            for i in range(6 if o.fino else 0):
                o.torno([(0.016, 0), (0.001, 0.06)], HOJA, 6, en(0, 0, L * 0.5 + 0.055, rz=i * 60) @ en(0.125, 0, 0, ry=90))
    o.hueso = TORSO
    with o.grupo(J['M0']):
        o.loft([(0, 0, -0.1), (0, 0, 0.1)], [(0.19, 0.17), (0.235, 0.2)], TELA, n=20, e=2.4)
        o.loft([(0, 0, 0.06), (0, 0, 0.14)], [(0.245, 0.21), (0.248, 0.214)], CUERO, n=22, e=2.4)
        o.caja(0.16, 0.05, 0.12, METAL, en(0, -0.21, 0.1), r=0.016)
        emblema(o, 'dientes', en(0, -0.245, 0.1), 0.9)
        for x in (-0.17, 0.17):
            o.caja(0.1, 0.07, 0.12, CUERO, en(x, -0.15, 0.05, rz=-x * 150), r=0.02)
    with o.grupo(J['Mc']):
        T = c['torso']
        o.loft([(0, 0.02, -T + 0.06), (0, -0.05, -T * 0.55), (0, -0.02, -0.06), (0, 0.04, 0.1), (0, 0.02, 0.19)], [(0.22, 0.19), (0.25, 0.235), (0.34, 0.25), (0.33, 0.2), (0.16, 0.14)], TELA if armado else PIEL, n=28, e=2.3, suave=5)
        for s in (-1, 1):
            o.bola(0.16, 0.08, 0.11, PIEL, en(s * 0.13, -0.205, 0.0, rz=s * 14), n=18)
            o.loft([(s * 0.16, -0.19, -0.26), (s * 0.17, -0.27, -0.08), (s * 0.18, -0.15, 0.14), (s * 0.18, 0.1, 0.18), (s * 0.16, 0.24, -0.05)], [(0.035, 0.014)] * 5, CUERO, n=8, e=4, suave=3, arriba=(0, -1, 0))
        if armado > 1:
            funda(o, -0.3, 0.07, [(0.25, 0.25), (0.31, 0.29), (0.345, 0.285), (0.3, 0.24)], PLACA, 170, 0.035, 2.5, nz=8, slot2=NEGRO)
            o.remaches([(x, -0.29 + abs(x) * 0.25, z) for x in (-0.18, 0.18) for z in (-0.24, -0.05)], 0.02, METAL)
            emblema(o, 'dientes', en(0, -0.3, -0.06), 1.8)


def chapa_hombro(o, J, k, r=0.2, puas=True):
    lado = (-1, 1)[k]
    with o.grupo(J['Mc'] @ en(lado * (J['c']['homb'] + 0.05), 0, J['c']['hz'] + 0.09, ry=lado * 34)):
        for i in range(2):
            o.caja(r * 1.7, r * 1.9, 0.035, PLACA if i == 0 else METAL, en(lado * i * 0.05, i * 0.02, 0.02 - i * 0.045, rz=i * 9, ry=lado * i * 12), r=0.014, t=(0.92, 0.92))
        o.calca('damero' if k == 0 else 'emblema', en(0, 0, 0.03, rx=-90), r * 1.5, r * 1.6, 0.06)
        o.remaches([(x * r * 0.62, y * r * 0.72, 0.038) for x in (-1, 1) for y in (-1, 1)], 0.018, METAL, (0, 0, 1))
        if puas:
            for y in (-0.5, 0, 0.5):
                o.torno([(0.03, 0), (0.001, 0.15)], HUESO, 8, en(lado * r * 0.5, y * r * 1.5, 0.03, ry=lado * 25))


def cabrio_pierna(o, J, k, c, s=PELO, pezuna=True, guarda=None):
    """Pata de corvejón alto, con pezuña o garra."""
    lado = (-1, 1)[k]
    cad, pie = J['cad'][k], J['pies'][k]
    rod = cad + (pie - cad) * 0.42 + V3(lado * 0.05, -0.19, 0.02)
    cor = pie + V3(0, 0.17, 0.25)
    musculo(o, [cad + V3(0, 0.01, 0.06), (cad + rod) / 2, rod], [0.11, 0.118, 0.075], s)
    musculo(o, [rod, (rod + cor) / 2 + V3(0, 0.02, 0.01), cor], [0.078, 0.085, 0.048], s)
    musculo(o, [cor, (cor + pie) / 2, V3(pie[0], pie[1] + 0.01, 0.08)], [0.05, 0.042, 0.05], s)
    if guarda is not None:
        o.bola(0.085, 0.05, 0.1, guarda, en(*(rod + V3(0, -0.055, 0))), n=14, e=2.5)
    if pezuna:
        for x in (-0.032, 0.032):
            o.loft([(pie[0] + x, pie[1] + 0.02, 0.1), (pie[0] + x * 1.1, pie[1] - 0.04, 0.05), (pie[0] + x * 1.2, pie[1] - 0.07, 0.004)], [(0.035, 0.045), (0.036, 0.055), (0.036, 0.06)], NEGRO, n=10, e=2.5)
    else:
        for g in (-28, 0, 28, 180):
            with o.grupo(en(pie[0], pie[1], 0.05, rz=g)):
                l = 0.15 if g != 180 else 0.09
                o.tubo([(0, 0, 0.02), (0, -l * 0.6, 0.015), (0, -l, -0.02)], [0.03, 0.022, 0.014], s if s != PELO else PIEL, 8)
                o.tubo([(0, -l, -0.015), (0, -l - 0.06, -0.04)], [0.014, 0.001], HUESO, 6)
    J['rod'][k] = rod


def necro_cuerpo(o, J, c, rango=1):
    for k in (0, 1):
        cad, rod, pie = J['cad'][k], J['rod'][k], J['pies'][k]
        o.hueso = PIERNA(k)
        o.bola(0.065, 0.065, 0.065, METAL, en(*cad), n=14)
        with tramo(o, cad, rod):
            o.loft([(0, 0, 0), (0, 0, 0.2), (0, 0, c['muslo'])], [(0.045, 0.05), (0.062, 0.07), (0.042, 0.045)], METAL, n=12, e=3, suave=3)
            o.torno([(0.02, 0), (0.02, c['muslo'] * 0.9)], NEGRO, 8, en(0, 0.065, 0))
        o.torno([(0.05, 0), (0.05, 0.12)], ORO, 14, en(rod[0] - 0.06, rod[1], rod[2], ry=90))
        with tramo(o, rod, pie):
            L = np.linalg.norm(pie - rod)
            o.loft([(0, 0, 0.03), (0, 0, L * 0.35), (0, 0, L)], [(0.04, 0.045), (0.06, 0.07), (0.04, 0.045)], METAL, n=12, e=3, suave=3)
            funda(o, L * 0.1, L * 0.88, [(0.058, 0.07), (0.076, 0.09), (0.056, 0.066)], PLACA, 150, 0.016, 2.6)
        with o.grupo(en(pie[0], pie[1], 0, rz=(-1, 1)[k] * 10)):
            o.caja(0.1, 0.25, 0.06, METAL, en(0, -0.06, 0.04), r=0.018, t=(0.8, 0.8))
            for x in (-0.03, 0.03):
                o.caja(0.04, 0.1, 0.05, PLACA, en(x, -0.19, 0.03), r=0.014)
        a, b, m = J['hom'][k], J['cod'][k], J['man'][k]
        o.hueso = BRAZO(k)
        with tramo(o, a, b):
            o.loft([(0, 0, 0), (0, 0, 0.12), (0, 0, c['brazo'])], [0.04, 0.055, 0.036], METAL, n=12, e=3, suave=3)
        o.bola(0.05, 0.05, 0.05, ORO, en(*b), n=12)
        with tramo(o, b, m):
            L = np.linalg.norm(m - b)
            o.loft([(0, 0, 0.02), (0, 0, L * 0.4), (0, 0, L * 0.9)], [0.034, 0.055, 0.032], METAL, n=12, e=3, suave=3)
            o.torno([(0.012, 0), (0.012, L * 0.7)], LUZ, 7, en(0, 0.055, L * 0.1))
    o.hueso = TORSO
    with o.grupo(J['M0']):
        o.loft([(0, 0, -0.07), (0, 0, 0.04), (0, 0, 0.09)], [(0.07, 0.07), (0.14, 0.1), (0.1, 0.08)], METAL, n=14, e=3.2, suave=2)
        o.perfil([(-0.07, 0.05), (0.07, 0.05), (0.035, -0.14), (0, -0.18), (-0.035, -0.14)], 0.03, PLACA, en(0, -0.105, 0), b=0.01)
    with o.grupo(J['Mc']):
        T = c['torso']
        for i in range(5):
            o.torno([(0.035, 0), (0.05, 0.012), (0.05, 0.03), (0.035, 0.04)], METAL, 12, en(0, 0.03, -T + 0.08 + i * 0.045))
        # Costillar abierto con el núcleo encendido dentro.
        o.bola(0.075, 0.06, 0.1, LUZ, en(0, -0.02, 0.0), n=16)
        for i in range(4):
            r = 0.125 + 0.028 * i
            for s in (-1, 1):
                o.tubo([(0, 0.1, -0.1 + i * 0.055), (s * r, 0.04, -0.11 + i * 0.056), (s * r * 0.9, -0.1, -0.1 + i * 0.055), (s * 0.03, -0.155, -0.075 + i * 0.055)], 0.018, PLACA if i % 2 else METAL, 8, 5)
        o.caja(0.05, 0.04, 0.2, ORO, en(0, -0.16, 0.0), r=0.014)
        o.loft([(-c['homb'] * 0.95, 0, 0.12), (-0.1, -0.05, 0.15), (0.1, -0.05, 0.15), (c['homb'] * 0.95, 0, 0.12)], [(0.07, 0.05), (0.09, 0.07), (0.09, 0.07), (0.07, 0.05)], PLACA, n=14, e=2.8, suave=3, arriba=(0, 0, 1))
        o.loft([(0, 0.08, -0.14), (0, 0.11, 0.0), (0, 0.07, 0.13)], [(0.1, 0.06), (0.15, 0.07), (0.1, 0.05)], METAL, n=14, e=3, suave=3)
        if rango:
            for i in range(4):
                o.perfil([(-0.03, 0), (0.03, 0), (0.018, 0.16 + 0.03 * i), (-0.018, 0.14 + 0.03 * i)], 0.022, ORO, en((i - 1.5) * 0.075, 0.13, 0.1, rx=-22, ry=(i - 1.5) * 12), b=0.006)
    for k in (0, 1):
        lado = (-1, 1)[k]
        o.hueso = (f'hombro_{LADO[k]}',)
        with o.grupo(J['Mc'] @ en(lado * (c['homb'] + 0.02), 0, c['hz'] + 0.02, ry=lado * 30)):
            o.bola(0.1, 0.12, 0.075, PLACA, n=18, lat=(-8, 90), e=2.5)
            o.aro(0.1, 0.012, ORO, en(0, 0, -0.01, k=(1, 1.2, 1)), n=22, k=6)
            o.caja(0.03, 0.15, 0.03, ORO, en(0, 0, 0.075), r=0.01)


def traje_cuerpo(o, J, c):
    """Exoarmadura de sigilo: volúmenes curvos, sensores y tobera."""
    for k in (0, 1):
        lado = (-1, 1)[k]
        cad, rod, pie = J['cad'][k], J['rod'][k], J['pies'][k]
        o.hueso = PIERNA(k)
        with tramo(o, cad, rod):
            o.loft([(0, 0, -0.03), (0, 0, 0.16), (0, 0, c['muslo'])], [(0.1, 0.11), (0.12, 0.13), (0.07, 0.08)], PLACA, n=18, e=2.8, suave=3)
        o.torno([(0.06, 0), (0.06, 0.14)], NEGRO, 14, en(rod[0] - 0.07, rod[1], rod[2], ry=90))
        with tramo(o, rod, pie):
            L = np.linalg.norm(pie - rod)
            o.loft([(0, 0, 0.02), (0, 0.02, L * 0.35), (0, 0.02, L * 0.75), (0, 0, L)], [(0.07, 0.08), (0.115, 0.13), (0.125, 0.14), (0.085, 0.1)], PLACA, n=20, e=3, suave=4)
            o.caja(0.05, 0.03, 0.14, LIBREA, en(0, -0.135, L * 0.5), r=0.012)
            o.caja(0.1, 0.05, 0.1, NEGRO, en(0, 0.14, L * 0.6), r=0.02)
        with o.grupo(en(pie[0], pie[1], 0, rz=lado * 12)):
            o.loft([(0, 0.11, 0.05), (0, -0.03, 0.07), (0, -0.19, 0.035)], [(0.08, 0.05), (0.095, 0.065), (0.07, 0.03)], NEGRO, n=16, e=3, suave=3, arriba=(0, 0, 1))
            o.loft([(0, 0.06, 0.1), (0, -0.14, 0.075)], [(0.07, 0.04), (0.06, 0.03)], PLACA, n=14, e=3, arriba=(0, 0, 1))
        a, b, m = J['hom'][k], J['cod'][k], J['man'][k]
        o.hueso = BRAZO(k)
        with tramo(o, a, b):
            o.loft([(0, 0, 0), (0, 0, 0.14), (0, 0, c['brazo'])], [0.075, 0.085, 0.055], NEGRO, n=14, suave=3)
        with tramo(o, b, m):
            L = np.linalg.norm(m - b)
            o.loft([(0, 0, -0.03), (0, 0, L * 0.3), (0, 0, L * 0.85)], [(0.07, 0.075), (0.105, 0.115), (0.07, 0.08)], PLACA, n=18, e=2.9, suave=3)
        o.hueso = (f'hombro_{LADO[k]}',)
        with o.grupo(J['Mc'] @ en(lado * (c['homb'] + 0.05), 0, c['hz'] + 0.02, ry=lado * 20)):
            o.loft([(0, 0, -0.16), (lado * 0.02, 0, -0.02), (0, 0, 0.1)], [(0.05, 0.11), (0.085, 0.15), (0.04, 0.09)], PLACA, n=18, e=3, suave=4)
            o.caja(0.02, 0.1, 0.04, LIBREA, en(lado * 0.1, 0, 0.0), r=0.008)
    o.hueso = TORSO
    with o.grupo(J['M0']):
        o.loft([(0, 0, -0.1), (0, 0, 0.1)], [(0.12, 0.12), (0.17, 0.15)], NEGRO, n=18, e=2.8)
        o.caja(0.14, 0.06, 0.16, PLACA, en(0, -0.14, -0.01, rx=-8), r=0.025, t=(1.3, 1))
    with o.grupo(J['Mc']):
        o.loft([(0, 0, -0.3), (0, 0, -0.16)], [(0.15, 0.13), (0.16, 0.14)], NEGRO, n=18, e=2.6)
        o.loft([(0, 0, -0.2), (0, -0.03, -0.06), (0, -0.03, 0.08), (0, 0.02, 0.2)], [(0.17, 0.15), (0.26, 0.21), (0.28, 0.22), (0.15, 0.14)], PLACA, n=26, e=2.7, suave=5)
        o.caja(0.2, 0.05, 0.08, NEGRO, en(0, -0.225, 0.02), r=0.02)
        emblema(o, 'circulo', en(0.0, -0.262, 0.02), 0.7)
        o.loft([(0, 0.18, -0.16), (0, 0.24, 0.02), (0, 0.2, 0.18)], [(0.14, 0.07), (0.19, 0.1), (0.13, 0.07)], PLACA, n=18, e=2.8, suave=4)
        for s in (-1, 1):
            o.torno([(0.045, 0), (0.06, 0.03), (0.06, 0.1), (0.045, 0.1), (0.04, 0.04)], METAL, 14, en(s * 0.1, 0.27, -0.06, rx=-130))
            o.bola(0.035, 0.035, 0.02, LUZ, en(s * 0.1, 0.33, -0.1, rx=-130), n=10)


def alas(o, J, tipo='insecto', k=1.0):
    with o.grupo(J['Mc'] @ en(0, 0.13, 0.08, k=k)):
        for s in (-1, 1):
            if tipo == 'insecto':
                for g, l, w in ((28, 0.95, 0.15), (-6, 0.75, 0.12)):
                    P = [(0.02, 0), (l * 0.4, w * 0.75), (l * 0.8, w), (l, w * 0.35), (l * 0.85, -w * 0.45), (l * 0.4, -w * 0.5)]
                    o.perfil(P, 0.012, CRISTAL, en(rz=90 - 90 * s + s * 34) @ en(ry=-g), b=0.003)
                    for q in (0.7, 0.25, -0.25):
                        o.tubo([(0.02, 0, 0), (l * 0.5, 0, w * q * 0.7), (l * 0.88, 0, w * q)], [0.012, 0.008, 0.003], NEGRO, 5, 4, en(rz=90 - 90 * s + s * 34) @ en(ry=-g))
            else:
                # Ala de plumas o de membrana, según el bando.
                with o.grupo(en(rz=90 - 90 * s + s * 24)):
                    o.tubo([(0.03, 0, 0), (0.3, 0, 0.3), (0.52, 0, 0.5)], [0.04, 0.03, 0.02], METAL, 9)
                    for i in range(8):
                        t = i / 7
                        b = V3(0.06 + 0.46 * t, 0, 0.04 + 0.46 * t)
                        l = 0.42 + 0.22 * t
                        g = 50 + 42 * (1 - t) * 0.9
                        d = V3(math.cos(math.radians(-g)), 0, math.sin(math.radians(-g)))
                        n = V3(-d[2], 0, d[0])
                        P = [b - n * 0.03, b + n * 0.04, b + d * l * 0.8 + n * 0.035, b + d * l, b + d * l * 0.85 - n * 0.03]
                        o.perfil([(p[0], p[2]) for p in P], 0.018, LIBREA if i % 2 else HOJA, en(0, 0.012 * (i % 2)), b=0.006)


def espalda(o, J, tipo, k=1.0):
    """Lo que se carga a la espalda dice el oficio de lejos."""
    M = J['Mc']
    Y = 0.3 if J['c']['homb'] > 0.3 else 0.15
    with o.grupo(M @ en(0, Y, 0, k=k)):
        if tipo == 'macuto':
            o.caja(0.24, 0.13, 0.28, CUERO, en(0, 0.05, -0.02), r=0.035, t=(0.92, 0.9))
            o.tubo([(-0.16, 0.06, 0.15), (0.16, 0.06, 0.15)], 0.05, TELA, 12)
            for x in (-0.07, 0.07):
                o.caja(0.024, 0.15, 0.3, NEGRO, en(x, 0.05, -0.02), r=0.006)
            o.caja(0.09, 0.06, 0.1, CUERO, en(0.13, 0.08, -0.08), r=0.016)
        elif tipo == 'radio':
            o.caja(0.3, 0.16, 0.36, METAL, en(0, 0.07, 0.0), r=0.025)
            o.caja(0.22, 0.02, 0.1, LUZ, en(0, 0.16, 0.08), r=0.006)
            for i in range(4):
                o.torno([(0.016, 0), (0.016, 0.02)], ORO, 8, en(-0.08 + i * 0.053, 0.15, -0.04, rx=-90))
            o.tubo([(-0.12, 0.08, 0.17), (-0.13, 0.1, 0.6), (-0.1, 0.13, 1.0)], [0.014, 0.009, 0.005], METAL, 6)
            o.tubo([(0.12, 0.08, 0.17), (0.14, 0.1, 0.48)], [0.012, 0.007], METAL, 6)
            o.aro(0.07, 0.01, ORO, en(0.14, 0.1, 0.53, rx=90), n=18)
            o.tubo([(0.15, 0.06, 0.05), (0.24, -0.04, 0.02), (0.2, -0.16, 0.08)], 0.011, NEGRO, 6)
        elif tipo == 'tanques':
            for s in (-1, 1):
                o.torno([(0.02, 0), (0.07, 0.02), (0.085, 0.06), (0.085, 0.32), (0.07, 0.37), (0.02, 0.39)], LIBREA, 18, en(s * 0.1, 0.1, -0.2))
                o.torno([(0.088, 0), (0.088, 0.025)], METAL, 18, en(s * 0.1, 0.1, -0.08))
                o.torno([(0.02, 0), (0.03, 0.02), (0.03, 0.05), (0.015, 0.06)], ORO, 10, en(s * 0.1, 0.1, 0.19))
            o.caja(0.1, 0.07, 0.14, METAL, en(0, 0.13, 0.05), r=0.015)
            o.tubo([(0.1, 0.1, -0.2), (0.24, 0.08, -0.3), (0.28, -0.14, -0.2)], 0.02, NEGRO, 8)
        elif tipo == 'estandarte':
            o.tubo([(0.0, 0.06, -0.35), (0.0, 0.08, 1.12)], 0.02, ORO, 9)
            o.tubo([(-0.28, 0.08, 1.0), (0.28, 0.08, 1.0)], 0.015, ORO, 8)
            G = [[(x * 0.25, 0.075 + 0.035 * math.sin(x * 3 + t * 4) * (0.3 + t), 0.99 - t * (0.62 + 0.09 * math.cos(x * math.pi * 2))) for x in np.linspace(-1, 1, 15)] for t in np.linspace(0, 1, 11)]
            o.lamina(np.array(G), 0.016, TELA2)
            for z in (0.97, 0.45):
                o.loft([(x * 0.25, 0.06 + 0.035 * math.sin(x * 3 + (0.99 - z) * 6.4) * (0.3 + (0.99 - z)), z) for x in np.linspace(-1, 1, 9)], [(0.014, 0.012)] * 9, ORO, n=6, arriba=(0, 0, 1))
            o.calca('emblema', en(0, 0.06, 0.74), 0.34, 0.34, 0.12); o.calca('emblema', en(0, 0.09, 0.74, rz=180), 0.34, 0.34, 0.12); o.calca('numeral', en(0, 0.06, 0.5), 0.13, 0.13, 0.12)
            for s in (-1, 1): cadena(o, [(s * 0.28, 0.08, 1.0), (s * 0.31, 0.07, 0.86), (s * 0.28, 0.06, 0.74)], 0.014)
            sello(o, en(0.2, 0.03, 0.9), 0.8)
            A.craneo(o, en(0, 0.06, 1.14, k=0.9), ORO)
        elif tipo == 'icono':
            o.tubo([(0.0, 0.06, -0.3), (0.0, 0.08, 0.95)], 0.022, METAL, 9)
            o.aro(0.19, 0.022, ORO, en(0, 0.08, 1.05, rx=90), n=30)
            emblema(o, J.get('emb', 'estrella'), en(0, 0.08, 1.05), 1.7)
            for s in (-1, 1):
                o.tubo([(s * 0.1, 0.08, 0.84), (s * 0.13, 0.1, 0.66)], 0.008, METAL, 5)
                A.craneo(o, en(s * 0.13, 0.09, 0.56, k=0.6), HUESO)
        elif tipo == 'municion':
            o.caja(0.3, 0.17, 0.26, METAL, en(0, 0.08, -0.06), r=0.02)
            o.caja(0.31, 0.18, 0.05, LIBREA, en(0, 0.08, 0.03), r=0.01)
            o.tubo([(0.15, 0.06, 0.0), (0.3, 0.0, -0.1), (0.3, -0.2, -0.2)], 0.035, ORO, 6, 6)
            for i in range(4):
                o.torno([(0.02, 0), (0.02, 0.11), (0.001, 0.15)], ORO, 8, en(-0.1 + i * 0.066, 0.08, 0.06))
        elif tipo == 'medico':
            o.caja(0.27, 0.14, 0.3, PAPEL, en(0, 0.06, 0.0), r=0.03)
            o.caja(0.16, 0.02, 0.05, TELA2, en(0, 0.135, 0.02), r=0.006)
            o.caja(0.05, 0.02, 0.16, TELA2, en(0, 0.135, 0.02), r=0.006)
            for s in (-1, 1):
                o.torno([(0.035, 0), (0.035, 0.2), (0.02, 0.22)], CRISTAL, 12, en(s * 0.17, 0.05, -0.1))
                o.torno([(0.028, 0), (0.028, 0.13)], LUZ, 10, en(s * 0.17, 0.05, -0.095))
            o.tubo([(0.1, 0.06, 0.15), (0.2, 0.04, 0.34), (0.26, -0.1, 0.3)], [0.02, 0.016, 0.01], METAL, 7)
            o.torno([(0.02, 0), (0.002, 0.09)], HOJA, 7, en(0.26, -0.1, 0.3, rx=110))
        elif tipo == 'servobrazos':
            o.caja(0.2, 0.12, 0.24, METAL, en(0, 0.05, 0.05), r=0.03)
            for s, z, q in ((-1, 0.52, -0.28), (1, 0.44, -0.36)):
                p = [(s * 0.08, 0.08, 0.14), (s * 0.34, 0.14, 0.3), (s * 0.4, -0.02, z), (s * 0.32, q, z - 0.06)]
                o.tubo(p[:2], 0.03, METAL, 9); o.tubo(p[1:3], 0.026, LIBREA, 9); o.tubo(p[2:], 0.02, METAL, 8)
                for w in p[1:3]:
                    o.bola(0.042, 0.042, 0.042, ORO, en(*w), n=12)
                pon(o, mirar(p[2], p[3]) @ en(0, 0, np.linalg.norm(np.subtract(p[3], p[2])), k=0.62), A.tenaza)
        elif tipo == 'salto':
            o.caja(0.24, 0.16, 0.3, PLACA, en(0, 0.06, 0.06), r=0.04)
            for s in (-1, 1):
                o.loft([(s * 0.19, 0.12, 0.34), (s * 0.2, 0.13, 0.1), (s * 0.21, 0.15, -0.18)], [(0.06, 0.06), (0.115, 0.115), (0.085, 0.085)], PLACA, n=20, suave=4)
                o.torno([(0.06, 0), (0.095, 0.1), (0.085, 0.1), (0.05, 0.02)], METAL, 18, en(s * 0.212, 0.152, -0.17, rx=180))
                o.bola(0.065, 0.065, 0.03, LUZ, en(s * 0.212, 0.155, -0.22), n=12)
                o.perfil([(0, 0), (s * 0.24, 0.12), (s * 0.2, -0.04), (0, -0.14)], 0.025, LIBREA, en(s * 0.28, 0.14, 0.12), b=0.008)
        elif tipo == 'carcaj':
            o.loft([(0.1, 0.03, -0.24), (-0.1, 0.06, 0.2)], [0.055, 0.07], CUERO, n=14)
            for i in range(6):
                x = -0.1 + math.cos(i) * 0.03
                o.tubo([(x, 0.06 + math.sin(i) * 0.03, 0.18), (x - 0.06, 0.07 + math.sin(i) * 0.04, 0.38)], 0.006, HUESO, 5)
                o.perfil([(-0.02, 0), (0.02, 0), (0.02, 0.08), (-0.02, 0.06)], 0.005, TELA2, en(x - 0.05, 0.07 + math.sin(i) * 0.04, 0.32, ry=-16), b=0.001)
        elif tipo == 'craneos':
            o.tubo([(0, 0.05, -0.2), (0, 0.07, 0.7)], 0.02, METAL, 8)
            for z, x in ((0.68, 0), (0.48, -0.13), (0.48, 0.13), (0.28, 0)):
                o.tubo([(0, 0.07, z + 0.02), (x, 0.07, z + 0.04)], 0.012, METAL, 6)
                A.craneo(o, en(x, 0.06, z, k=0.85), HUESO)
        elif tipo == 'aureola':
            o.aro(0.3, 0.016, ORO, en(0, 0.05, 0.3, rx=90), n=40)
            for i in range(20):
                l = 0.1 if i % 2 else 0.17
                o.perfil([(0.3, -0.018), (0.3 + l, 0), (0.3, 0.018)], 0.016, ORO, en(0, 0.05, 0.3, ry=i * 18), b=0.004)
        elif tipo == 'chimeneas':
            o.caja(0.34, 0.18, 0.3, METAL, en(0, 0.08, 0.02), r=0.03)
            for s in (-1, 1):
                o.torno([(0.04, 0), (0.045, 0.28), (0.06, 0.3), (0.06, 0.36), (0.04, 0.36)], METAL, 14, en(s * 0.1, 0.1, 0.14, ry=s * 8))
            for i in range(8):
                o.bola(0.03, 0.03, 0.025, CARNE, en(-0.12 + (i % 4) * 0.08, 0.17, -0.06 + (i // 4) * 0.1), n=8)
        elif tipo == 'cohetes':
            for i in range(3):
                x = -0.1 + i * 0.1
                o.torno([(0.04, 0), (0.045, 0.02), (0.045, 0.28), (0.03, 0.36), (0.001, 0.42)], LIBREA if i % 2 else METAL, 12, en(x, 0.08, -0.1, ry=(i - 1) * 12))
                for q in range(3):
                    o.perfil([(0.04, 0), (0.1, -0.03), (0.04, 0.08)], 0.01, HOJA, en(x, 0.08, -0.1, ry=(i - 1) * 12) @ en(rz=q * 120 + 30), b=0.002)


def pon(o, m, pieza, *a):
    """Dibuja una pieza de la armería en otro sitio."""
    with o.grupo(m):
        pieza(o, *a)



# Cada pieza del vestuario sabe qué parte del cuerpo la mueve.
LADO = ('d', 'i')
PIERNA = lambda k: tuple(f'{h}_{LADO[k]}' for h in ('muslo', 'pierna', 'pie'))
BRAZO = lambda k: tuple(f'{h}_{LADO[k]}' for h in ('hombro', 'brazo', 'ante', 'mano'))
TORSO = ('pelvis', 'pecho')


def _con(f, huesos):
    def g(o, *a, **q):
        antes, o.hueso = o.hueso, huesos(*a, **q)
        try: return f(o, *a, **q)
        finally: o.hueso = antes
    g.__name__ = f.__name__
    return g


for _n in ('servo_pierna', 'tela_pierna', 'cabrio_pierna'): globals()[_n] = _con(globals()[_n], lambda J, k, *a, **q: PIERNA(k))
for _n in ('servo_brazo', 'tela_brazo', 'mangas'): globals()[_n] = _con(globals()[_n], lambda J, k, *a, **q: BRAZO(k))
for _n in ('hombrera', 'placa_hombro', 'chapa_hombro'): globals()[_n] = _con(globals()[_n], lambda J, k, *a, **q: (f'hombro_{LADO[k]}',))
for _n in ('servo_torso', 'torso_soldado'): globals()[_n] = _con(globals()[_n], lambda *a, **q: TORSO)
petate = _con(petate, lambda *a, **q: ('pelvis',))
falda = _con(falda, lambda *a, **q: ('pelvis', 'muslo_d', 'muslo_i'))
capa = _con(capa, lambda *a, **q: ('pecho', 'capa1', 'capa2'))
espalda = _con(espalda, lambda *a, **q: ('espalda',))
alas = _con(alas, lambda *a, **q: ('espalda',))


def osamenta(o, J, padre='raiz', k=1.0):
    """Registra el esqueleto humano de una figura: diecinueve huesos más capa y espalda."""
    M, c = J['Mc'], J['c']
    en_pecho = lambda p: (M @ np.append(p, 1))[:3]
    cuello = J['Mk'][:3, 3]
    lumbar = J['pelvis'] + (M[:3, 3] - J['pelvis']) * 0.38
    o.registrar('pelvis', padre, J['pelvis'], lumbar)
    o.registrar('pecho', 'pelvis', lumbar, en_pecho((0, 0, c['hz'])))
    o.registrar('cabeza', 'pecho', cuello, cuello + V3(0, 0, 0.25 * c['kc']))
    for i, s in enumerate(LADO):
        a, b, m = J['hom'][i], J['cod'][i], J['man'][i]
        o.registrar(f'hombro_{s}', 'pecho', en_pecho(((-1, 1)[i] * c['homb'] * 0.45, 0, c['hz'])), a)
        o.registrar(f'brazo_{s}', f'hombro_{s}', a, b); o.registrar(f'ante_{s}', f'brazo_{s}', b, m)
        o.registrar(f'mano_{s}', f'ante_{s}', m, m + normal(m - b) * 0.1); o.registrar(f'arma_{s}', f'mano_{s}', m, m + V3(0, -0.2, 0))
        o.registrar(f'muslo_{s}', 'pelvis', J['cad'][i], J['rod'][i]); o.registrar(f'pierna_{s}', f'muslo_{s}', J['rod'][i], J['pies'][i])
        o.registrar(f'pie_{s}', f'pierna_{s}', J['pies'][i], J['pies'][i] + V3(0, -0.18, -0.03))
    atras = en_pecho((0, 0.16, c['hz']))
    o.registrar('espalda', 'pecho', en_pecho((0, 0.12, -0.05)), atras)
    alto = atras[2]
    o.registrar('capa1', 'pecho', atras, atras + V3(0, 0.1, -alto * 0.42)); o.registrar('capa2', 'capa1', atras + V3(0, 0.1, -alto * 0.42), atras + V3(0, 0.2, -alto * 0.92))


# ── criaturas ──

def cuadrupedo(o, tipo='lobo', k=1.0):
    """Mastines, lobos y monturas menores."""
    mec = tipo == 'mecanico'
    o.hueso = ('*',)
    s = {'lobo': PELO, 'mecanico': METAL, 'kroot': PIEL, 'perro': PELO, 'draco': PIEL}[tipo]
    z = 0.56
    lomo = [(0, 0.42, z), (0, 0.2, z + 0.03), (0, -0.08, z + 0.04), (0, -0.32, z + 0.07), (0, -0.46, z + 0.17)]
    o.loft(lomo, [(0.09, 0.1), (0.115, 0.14), (0.14, 0.185), (0.13, 0.17), (0.08, 0.1)], s, n=24, suave=5, arriba=(0, 0, 1), pliegue=(lambda a, t: 1 + 0.05 * np.sin(a * 9 + t * 30)) if s == PELO else None)
    for y, f in ((-0.28, -1), (0.33, 1)):
        for x in (-1, 1):
            d = 0.09 * x * f
            a, b, c, e = V3(x * 0.11, y, z), V3(x * 0.14, y + f * 0.05 + d * 0.5, z - 0.22), V3(x * 0.13, y + f * 0.1 + d, 0.2), V3(x * 0.13, y - f * 0.0 + d, 0.04)
            if f > 0:
                b, c = V3(x * 0.14, y - 0.07 + d * 0.5, z - 0.2), V3(x * 0.13, y + 0.13 + d, 0.24)
            o.loft([a, b, c, e], [0.1, 0.075, 0.042, 0.045], s, n=14, suave=4)
            o.loft([e + V3(0, 0.03, 0), e + V3(0, -0.06, -0.01), e + V3(0, -0.1, -0.02)], [(0.05, 0.035), (0.052, 0.034), (0.035, 0.018)], s, n=10, suave=2, arriba=(0, 0, 1))
            for q in (-0.03, 0, 0.03):
                o.tubo([e + V3(q, -0.1, 0), e + V3(q, -0.145, -0.03)], [0.012, 0.002], HUESO, 5)
            if mec:
                o.torno([(0.06, 0), (0.06, 0.05)], LIBREA, 12, en(*(b + V3(x * 0.03, 0, 0)), ry=90))
    with o.grupo(en(0, -0.52, z + 0.22, rx=8)):
        if tipo == 'draco':
            K.lobo(o, k=1.05, s=PIEL)
            for q in (-1, 1):
                o.tubo([(q * 0.06, 0.05, 0.12), (q * 0.1, 0.2, 0.24), (q * 0.08, 0.34, 0.24)], [0.03, 0.022, 0.002], HUESO, 8)
        elif tipo == 'kroot':
            K.ave(o, True)
        else:
            K.lobo(o, mec, 1.1)
    o.tubo([(0, 0.44, z + 0.02), (0, 0.6, z + 0.02), (0, 0.76, z - 0.08), (0, 0.9, z + 0.0)], [0.055, 0.06 if s == PELO else 0.035, 0.05 if s == PELO else 0.025, 0.004], s, 10, 5)
    if tipo in ('lobo', 'perro'):
        for i in range(14):
            a = -70 + (i % 7) * 23
            o.tubo([(math.sin(math.radians(a)) * 0.1, -0.36 + (i // 7) * 0.12, z + 0.1 + math.cos(math.radians(a)) * 0.1), (math.sin(math.radians(a)) * 0.2, -0.24 + (i // 7) * 0.12, z + 0.1 + math.cos(math.radians(a)) * 0.2)], [0.045, 0.002], PELO, 6)
    if tipo == 'draco':
        for i in range(8):
            o.perfil([(-0.04, 0), (0.05, 0), (0.04, 0.12)], 0.02, LIBREA, en(0, -0.3 + i * 0.1, z + 0.17 - abs(i - 2) * 0.012, rz=90), b=0.006)
    if tipo in ('perro', 'mecanico', 'lobo'):
        o.loft([(0, -0.4, z + 0.04), (0, -0.44, z + 0.1)], [(0.135, 0.15), (0.13, 0.145)], LIBREA, n=18, arriba=(0, 0, 1))
        o.remaches([(x, -0.52 + abs(x), z + 0.0) for x in (-0.06, 0, 0.06)], 0.02, ORO)
        o.loft([(0, -0.12, z + 0.04), (0, 0.12, z + 0.02)], [(0.16, 0.2), (0.14, 0.17)], PLACA, n=18, e=2.5, arriba=(0, 0, 1))
        emblema(o, 'rueda', en(0, 0, z + 0.235, rx=-90), 0.9)
        for x in (-1, 1): o.calca('numeral', en(x * 0.16, 0, z + 0.06, rz=x * 90), 0.13, 0.13, 0.1)
    if s != METAL:
        # Masas de hombro y anca, costillar y tendones: el cuerpo deja de ser un tubo.
        for x in (-1, 1):
            o.bola(0.07, 0.11, 0.15, s, en(x * 0.105, -0.27, z - 0.02, rx=14), n=16); o.bola(0.075, 0.13, 0.15, s, en(x * 0.095, 0.32, z - 0.02, rx=-16), n=16)
            if o.fino and s == PIEL:
                for i in range(5): o.tubo([(x * 0.03, -0.14 + i * 0.07, z + 0.19 - i * 0.008), (x * 0.145, -0.12 + i * 0.07, z + 0.06), (x * 0.1, -0.1 + i * 0.07, z - 0.09)], 0.012, s, 6)
    if s == PELO and o.fino:
        for i in range(70):
            a, y = (i * 2.4) % 5.2 - 2.6, 0.42 - (i * 0.618 % 1) * 0.78
            p = V3(math.sin(a) * 0.13, y, z + 0.03 + math.cos(a) * 0.16)
            o.tubo([p, p + V3(math.sin(a) * 0.02, 0.05, math.cos(a) * 0.012), p + V3(math.sin(a) * 0.02, 0.105, math.cos(a) * 0.0 - 0.02)], [0.02, 0.015, 0.002], PELO, 5, 2)
    o.familia = 'cuadrupedo'; o.hueso = ('*',)
    o.registrar('pelvis', 'raiz', (0, 0.4, z), (0, 0.12, z + 0.03)); o.registrar('pecho', 'pelvis', (0, 0.1, z + 0.03), (0, -0.34, z + 0.07)); o.registrar('cabeza', 'pecho', (0, -0.44, z + 0.18), (0, -0.86, z + 0.27))
    o.registrar('cola1', 'pelvis', (0, 0.45, z + 0.02), (0, 0.66, z)); o.registrar('cola2', 'cola1', (0, 0.66, z), (0, 0.9, z))
    for x, l in ((-1, 'd'), (1, 'i')):
        d = 0.09 * x
        q = [V3(x * 0.11, -0.28, z), V3(x * 0.14, -0.33 - d * 0.5, z - 0.22), V3(x * 0.13, -0.38 - d, 0.2), V3(x * 0.13, -0.36 - d, 0.02)]
        for n, p, i in (('brazo', 'pecho', 0), ('ante', f'brazo_{l}', 1), ('mano', f'ante_{l}', 2)): o.registrar(f'{n}_{l}', p, q[i], q[i + 1])
        q = [V3(x * 0.11, 0.33, z), V3(x * 0.14, 0.26 + d * 0.5, z - 0.2), V3(x * 0.13, 0.46 + d, 0.24), V3(x * 0.13, 0.27 + d, 0.02)]
        for n, p, i in (('muslo', 'pelvis', 0), ('pierna', f'muslo_{l}', 1), ('pie', f'pierna_{l}', 2)): o.registrar(f'{n}_{l}', p, q[i], q[i + 1])
    return z + 0.3


def garrapato(o, bomba=False):
    """Todo boca, dos patas y mal genio."""
    o.familia, o.hueso = 'garrapato', ('*',)
    o.registrar('pelvis', 'raiz', (0, 0.02, 0.3), (0, 0.02, 0.6)); o.registrar('espalda', 'pelvis', (0, 0.14, 0.74), (0, 0.14, 1.1))
    for s, l in ((-1, 'd'), (1, 'i')): o.registrar(f'muslo_{l}', 'pelvis', (s * 0.14, 0.05, 0.25), (s * 0.19, -0.03, 0.12)); o.registrar(f'pie_{l}', f'muslo_{l}', (s * 0.19, -0.03, 0.12), (s * 0.18, -0.2, 0.01))
    o.bola(0.3, 0.3, 0.29, PIEL, en(0, 0.02, 0.42), n=26)
    if o.fino:
        for i in range(26):
            a, b = i * 2.4, 0.2 + (i % 7) * 0.17
            o.bola(0.02 + 0.008 * (i % 3), 0.02, 0.014, PIEL, en(math.cos(a) * 0.3 * math.cos(b), 0.02 + math.sin(a) * 0.3 * math.cos(b), 0.42 + 0.285 * math.sin(b)), n=7)
    o.loft([(-0.22, -0.16, 0.36), (-0.12, -0.27, 0.35), (0, -0.305, 0.345), (0.12, -0.27, 0.35), (0.22, -0.16, 0.36)], [(0.05, 0.03)] * 5, NEGRO, n=10, suave=3)
    for i in range(9):
        x = -0.2 + i * 0.05
        y = -math.sqrt(max(0, 0.31 ** 2 - x * x)) + 0.01
        for s in (-1, 1):
            o.torno([(0.025, 0), (0.002, 0.1 - abs(x) * 0.2)], HUESO, 7, en(x, y, 0.35 - s * 0.045, rx=90 - 90 * s))
    K._ojos(o, 0.1, -0.235, 0.56, 0.035, 0.028, 18)
    for s in (-1, 1):
        o.loft([(s * 0.14, 0.05, 0.25), (s * 0.19, -0.03, 0.12), (s * 0.18, -0.06, 0.04)], [0.08, 0.06, 0.06], PIEL, n=12, suave=3)
        for q in (-0.05, 0, 0.05):
            o.tubo([(s * 0.18 + q, -0.08, 0.04), (s * 0.18 + q * 1.5, -0.2, 0.01)], [0.03, 0.006], PIEL, 7)
        o.tubo([(s * 0.12, 0.05, 0.66), (s * 0.18, 0.06, 0.8), (s * 0.15, 0.0, 0.88)], [0.04, 0.03, 0.002], HUESO, 9)
    for i in range(7):
        a = i * 0.9
        o.bola(0.03, 0.03, 0.02, CARNE, en(math.cos(a) * 0.26, 0.05 + math.sin(a) * 0.22, 0.56), n=8)
    if bomba:
        with o.grupo(en(0, 0.14, 0.72, rx=-14)):
            for x in (-0.09, 0, 0.09):
                o.torno([(0.05, 0), (0.055, 0.01), (0.055, 0.3), (0.05, 0.31)], LIBREA, 14, en(x, 0, -0.03))
            o.caja(0.32, 0.13, 0.05, CUERO, en(0, 0, 0.08), r=0.012)
            o.tubo([(0, 0, 0.28), (0.03, 0.03, 0.42), (0.1, 0, 0.5)], 0.01, PAPEL, 6)
            o.bola(0.035, 0.035, 0.035, LUZ, en(0.1, 0, 0.51), n=9)
    return 0.56


def dron(o, tipo='disco'):
    """Plataforma antigrávida que flota sobre su varilla."""
    o.familia, o.hueso = 'flota', ('raiz',)
    o.registrar('pelvis', 'raiz', (0, 0, 0.72), (0, 0, 0.9)); o.registrar('arma_d', 'pelvis', (0, -0.1, 0.6), (0, -0.4, 0.6))
    o.tubo([(0, 0, 0), (0, 0, 0.62)], 0.014, CRISTAL, 8)
    o.hueso = ('pelvis',)
    with o.grupo(en(0, 0, 0.72, rx=7)):
        o.calca('emblema', en(0, 0.1, 0.08, rx=-90), 0.2, 0.2, 0.1); o.calca('numeral', en(-0.17, -0.02, 0.06, rx=-80), 0.09, 0.09, 0.1)
        if o.fino:
            for i in range(9): o.caja(0.02, 0.09, 0.012, NEGRO, en(rz=i * 40 + 10) @ en(0, -0.285, 0.046, rx=-22), r=0.004)
            for i in range(3): o.remaches([(math.cos(i * 2.094 + w) * 0.2, math.sin(i * 2.094 + w) * 0.2, 0.074) for w in (-0.3, 0.3)], 0.009, METAL, (0, 0, 1))
        o.torno([(0.1, -0.1), (0.27, -0.055), (0.335, -0.01), (0.335, 0.015), (0.28, 0.055), (0.13, 0.085), (0.001, 0.095)], PLACA, 36)
        o.aro(0.335, 0.014, LIBREA, n=40)
        o.torno([(0.08, -0.13), (0.1, -0.1), (0.1, -0.08)], LUZ, 18)
        for i in range(3):
            o.caja(0.12, 0.05, 0.03, NEGRO, en(rz=i * 120 + 60) @ en(0, -0.24, 0.058, rx=-14), r=0.01)
        o.bola(0.035, 0.02, 0.03, LUZ, en(0, -0.325, 0.01), n=12)
        o.tubo([(0.12, 0.12, 0.08), (0.14, 0.17, 0.36)], 0.007, METAL, 5)
        if tipo in ('combate', 'pesado'):
            for s in (-1, 1):
                with o.grupo(en(s * 0.13, -0.06, -0.14, k=0.8)):
                    (A.rotativo if tipo == 'pesado' and s < 0 else A.induccion)(o)
        elif tipo == 'escudo':
            o.aro(0.2, 0.03, LUZ, en(0, 0, 0.12), n=32)
            for i in range(4):
                o.perfil([(0.2, -0.02), (0.32, 0.06), (0.3, 0.2), (0.2, 0.12)], 0.03, LIBREA, en(rz=i * 90 + 45), b=0.008)
        elif tipo == 'telemetro':
            o.torno([(0.05, 0), (0.06, 0.02), (0.06, 0.16), (0.045, 0.18)], NEGRO, 16, en(0, 0.02, 0.16, rx=90))
            o.bola(0.045, 0.015, 0.045, LUZ, en(0, -0.16, 0.16), n=14)
            o.caja(0.1, 0.14, 0.08, LIBREA, en(0, 0.06, 0.13), r=0.02)
        elif tipo == 'acelerador':
            for s in (-1, 1):
                o.caja(0.06, 0.5, 0.06, LIBREA, en(s * 0.16, -0.05, 0.12), r=0.02)
                for i in range(4):
                    o.aro(0.05, 0.012, LUZ, en(s * 0.16, -0.22 + i * 0.11, 0.12, rx=90), n=16, k=6)
        elif tipo == 'gravedad':
            for i in range(3):
                o.aro(0.16 + i * 0.07, 0.014, LUZ, en(0, 0, -0.16 - i * 0.05), n=34)
            o.bola(0.11, 0.11, 0.08, LIBREA, en(0, 0, 0.1), n=20)
        elif tipo == 'sensor':
            o.aro(0.15, 0.016, METAL, en(0, 0.05, 0.2, rx=70), n=28)
            o.bola(0.06, 0.06, 0.06, LUZ, en(0, 0.02, 0.16), n=14)
            for s in (-1, 1):
                with o.grupo(en(s * 0.13, -0.06, -0.14, k=0.7)):
                    A.rotativo(o)
    return 0.72


def servocraneo(o, tipo='craneo'):
    o.familia, o.hueso = 'flota', ('raiz',)
    o.registrar('pelvis', 'raiz', (0, 0, 0.56), (0, 0, 0.8))
    o.tubo([(0, 0.02, 0), (0, 0.02, 0.5)], 0.012, CRISTAL, 8)
    o.hueso = ('pelvis',)
    with o.grupo(en(0, 0, 0.56, k=2.3)):
        A.craneo(o, None, HUESO)
        o.caja(0.13, 0.07, 0.05, METAL, en(0, 0.06, 0.1), r=0.014)
        o.torno([(0.026, 0), (0.028, 0.02), (0.018, 0.03)], ORO, 12, en(0.031, -0.066, 0.042, rx=90))
        o.bola(0.016, 0.01, 0.016, LUZ, en(0.031, -0.1, 0.042), n=10)
        for x in (-0.03, 0, 0.03):
            o.tubo([(x, 0.04, -0.01), (x * 1.5, 0.06, -0.08), (x, 0.03, -0.14)], [0.008, 0.007, 0.003], NEGRO, 6)
        if tipo == 'libro':
            o.caja(0.1, 0.05, 0.1, TELA2, en(0, 0.09, 0.16, rx=-15), r=0.008)
            o.caja(0.05, 0.004, 0.14, PAPEL, en(0.05, -0.02, -0.07), r=0.002)
        elif tipo == 'baliza':
            o.tubo([(0, 0.06, 0.13), (0, 0.07, 0.3)], 0.006, METAL, 6)
            o.aro(0.04, 0.007, ORO, en(0, 0.07, 0.3, rx=90), n=16)
            o.bola(0.014, 0.014, 0.014, LUZ, en(0, 0.07, 0.3), n=8)
        elif tipo == 'querubin':
            for s in (-1, 1):
                o.perfil([(0, 0), (0.1, 0.09), (0.2, 0.1), (0.16, 0.03), (0.17, -0.02), (0.08, -0.04)], 0.014, PAPEL, en(s * 0.05, 0.07, 0.05, rz=90 - 90 * s + s * 20), b=0.004)
            o.torno([(0.02, 0), (0.045, 0.02), (0.05, 0.06), (0.03, 0.08)], ORO, 14, en(0, 0.02, -0.16))
    return 0.66


def felino(o):
    """Unidad mecánica de exploración, baja y de cuatro patas."""
    with o.grupo(en(k=(0.62, 0.62, 0.62))):
        cuadrupedo(o, 'mecanico')
    o.tubo([(0, 0.28, 0.36), (0, 0.4, 0.6), (0, 0.36, 0.78)], [0.02, 0.014, 0.01], METAL, 7)
    o.bola(0.05, 0.05, 0.05, LUZ, en(0, 0.36, 0.8), n=12)
    return 0.5


def centinela(o):
    """Torreta sobre tres patas."""
    o.familia, o.hueso = 'torre', ('pelvis',)
    o.registrar('pelvis', 'raiz', (0, 0, 0.5), (0, 0, 0.7)); o.registrar('pecho', 'pelvis', (0, 0, 0.72), (0, 0, 1.0))
    for l, s in (('d', -1), ('i', 1)): o.registrar(f'arma_{l}', 'pecho', (s * 0.28, 0, 0.88), (s * 0.31, -0.4, 0.88))
    for i in range(3):
        with o.grupo(en(rz=i * 120 + 60)):
            o.loft([(0, -0.1, 0.62), (0, -0.34, 0.56), (0, -0.46, 0.06)], [(0.06, 0.06), (0.07, 0.06), (0.04, 0.04)], PLACA, n=12, e=3, suave=3)
            o.bola(0.07, 0.07, 0.07, METAL, en(0, -0.34, 0.56), n=14)
            o.caja(0.14, 0.2, 0.05, NEGRO, en(0, -0.49, 0.03), r=0.016)
    o.torno([(0.1, 0.5), (0.16, 0.56), (0.16, 0.68), (0.1, 0.72)], METAL, 20)
    o.hueso = ('pecho',)
    o.calca('emblema', en(0, 0.0, 1.03, rx=-90), 0.17, 0.17, 0.06); o.calca('numeral', en(0.16, 0.05, 0.9, rz=90), 0.14, 0.14, 0.06); o.calca('franja', en(-0.16, 0.05, 0.9, rz=-90), 0.2, 0.2, 0.06)
    o.caja(0.34, 0.42, 0.3, PLACA, en(0, 0.02, 0.88), r=0.05, t=(0.85, 0.85))
    o.caja(0.2, 0.05, 0.08, CRISTAL, en(0, -0.2, 0.93), r=0.016)
    o.bola(0.03, 0.02, 0.03, LUZ, en(0.05, -0.225, 0.93), n=10)
    for s in (-1, 1):
        o.torno([(0.07, 0), (0.07, 0.08)], ORO, 14, en(s * 0.17, 0, 0.88, ry=s * 90))
    o.hueso = ('arma_d',)
    with o.grupo(en(-0.31, -0.06, 0.88, k=1.1)):
        A.rotativo(o)
    o.hueso = ('arma_i',)
    with o.grupo(en(0.31, -0.06, 0.88, k=1.1)):
        A.lanzallamas(o)
    o.hueso = ('pecho',)
    o.tubo([(0.1, 0.16, 1.02), (0.12, 0.2, 1.4)], 0.008, METAL, 5)
    return 0.95


def aracnido(o, grande=True, tipo='trepa'):
    """Constructo de la necrópolis: caparazón segmentado, patas de aguja y ojos agrupados."""
    k = 1.0 if grande else 0.62
    with o.grupo(en(k=k)):
        z = 0.62 if grande else 0.52
        o.familia, o.hueso = 'aracnido', ('*',)
        o.registrar('pelvis', 'raiz', (0, 0.3, z), (0, -0.3, z + 0.05)); o.registrar('cabeza', 'pelvis', (0, -0.42, z), (0, -0.7, z)); o.registrar('cola1', 'pelvis', (0, 0.58, z - 0.06), (0, 0.84, z + 0.3)); o.registrar('cola2', 'cola1', (0, 0.84, z + 0.3), (0, 0.3, z + 0.68))
        for s, l in ((-1, 'd'), (1, 'i')):
            for i in range(3):
                y, f = 0.3 - i * 0.24, (0.5, 0.05, -0.5)[i]
                o.registrar(f'pata{i}_{l}', 'pelvis', (s * 0.22, y, z), (s * 0.56, y + f * 0.35, z + 0.26)); o.registrar(f'garra{i}_{l}', f'pata{i}_{l}', (s * 0.56, y + f * 0.35, z + 0.26), (s * 0.72, y + f * 0.8, 0))
            o.registrar(f'arma_{l}', 'pelvis', (s * 0.3, -0.05, z + 0.28), (s * 0.3, -0.7, z + 0.32))
        o.calca('emblema', en(0, 0.26, z + 0.2, rx=-90), 0.17, 0.17, 0.12)
        o.loft([(0, 0.62, z - 0.12), (0, 0.4, z + 0.05), (0, 0.1, z + 0.12), (0, -0.2, z + 0.1), (0, -0.42, z)], [(0.06, 0.04), (0.2, 0.13), (0.28, 0.17), (0.25, 0.15), (0.12, 0.09)], METAL, n=26, e=2.5, suave=5, arriba=(0, 0, 1))
        for i in range(5):
            y = 0.44 - i * 0.18
            w = (0.2, 0.27, 0.3, 0.28, 0.2)[i]
            funda(o, 0, 0.17, [(w, 0.19 + 0.02 * (i == 2)), (w * 1.07, 0.21 + 0.02 * (i == 2))], PLACA, 200, 0.022, 2.4, nz=4, m=en(0, y, z, rx=90) @ en(rz=180), slot2=NEGRO)
            o.caja(0.05, 0.13, 0.04, ORO, en(0, y - 0.085, z + 0.215 + 0.02 * (i == 2)), r=0.012)
        o.bola(0.07, 0.07, 0.03, LUZ, en(0, 0.08, z + 0.245), n=16)
        for s in (-1, 1):
            for i in range(3):
                y = 0.3 - i * 0.24
                f = (0.5, 0.05, -0.5)[i]
                a, b, c = V3(s * 0.22, y, z), V3(s * 0.56, y + f * 0.35, z + 0.26), V3(s * 0.72, y + f * 0.8, 0.0)
                o.loft([a, (a + b) / 2 + V3(0, 0, 0.03), b], [0.05, 0.055, 0.035], METAL, n=10, e=3)
                o.bola(0.055, 0.055, 0.055, ORO, en(*b), n=12)
                o.loft([b, b + (c - b) * 0.35, c], [(0.05, 0.05), (0.055, 0.065), (0.006, 0.006)], PLACA, n=10, e=2.6, suave=3)
        with o.grupo(en(0, -0.5, z + 0.02)):
            o.bola(0.13, 0.15, 0.1, PLACA, n=20, e=2.4)
            for i in range(5):
                a = -50 + i * 25
                o.bola(0.02 + 0.014 * (i == 2), 0.012, 0.02 + 0.014 * (i == 2), LUZ, en(math.sin(math.radians(a)) * 0.115, -math.cos(math.radians(a)) * 0.14, 0.02), n=9)
            for s in (-1, 1):
                o.tubo([(s * 0.07, -0.1, -0.04), (s * 0.14, -0.24, -0.1), (s * 0.03, -0.32, -0.16)], [0.03, 0.022, 0.002], HOJA, 8)
        if tipo in ('trepa', 'cola', 'rayo'):
            p = [(0, 0.58, z - 0.06), (0, 0.84, z + 0.14), (0, 0.78, z + 0.52), (0, 0.46, z + 0.68)]
            o.tubo(p, [0.07, 0.055, 0.045, 0.03], METAL, 10, 7)
            for q in curva(p, 4)[1:-1:2]:
                o.bola(0.07, 0.07, 0.05, PLACA, en(*q), n=10)
            if tipo == 'rayo':
                o.bola(0.09, 0.09, 0.09, LUZ, en(0, 0.4, z + 0.68), n=16)
                for i in range(3):
                    o.tubo([(0, 0.48, z + 0.68), (math.cos(i * 2.1) * 0.13, 0.4, z + 0.68 + math.sin(i * 2.1) * 0.13), (math.cos(i * 2.1) * 0.05, 0.24, z + 0.68 + math.sin(i * 2.1) * 0.05)], [0.02, 0.016, 0.003], ORO, 6)
            else:
                o.perfil([(0, -0.04), (0.16, -0.03), (0.34, -0.14), (0.2, 0.05), (0, 0.05)], 0.03, HOJA, en(0, 0.46, z + 0.68, rz=-90), b=0.01)
        if tipo in ('trepa', 'armado'):
            for s in (-1, 1):
                with o.grupo(en(s * 0.3, -0.25, z + 0.3, k=1.1)):
                    A.gauss(o)
                o.tubo([(s * 0.2, 0.0, z + 0.14), (s * 0.3, -0.12, z + 0.26)], 0.04, METAL, 9)
        if tipo == 'medico':
            for s in (-1, 1):
                o.tubo([(s * 0.1, 0.1, z + 0.2), (s * 0.26, -0.05, z + 0.5), (s * 0.12, -0.42, z + 0.42)], [0.03, 0.024, 0.012], METAL, 8)
                pon(o, en(s * 0.12, -0.42, z + 0.42, rx=100), A.jeringa)
        if tipo == 'chispa':
            for i in range(3):
                o.tubo([(0, 0.12, z + 0.2), (math.cos(i * 2.1) * 0.2, 0.12 + math.sin(i * 2.1) * 0.2, z + 0.5)], [0.03, 0.012], ORO, 8)
                o.bola(0.035, 0.035, 0.035, LUZ, en(math.cos(i * 2.1) * 0.2, 0.12 + math.sin(i * 2.1) * 0.2, z + 0.53), n=10)
    return (z + 0.05) * k


def serpiente(o, tipo='garra'):
    """Mántifex: cola enroscada, torso alzado y cuatro brazos."""
    cola = [(0.5, 0.5, 0.05), (0.1, 0.72, 0.07), (-0.42, 0.52, 0.09), (-0.5, 0.08, 0.11), (-0.16, -0.2, 0.15), (0.2, -0.02, 0.24), (0.16, 0.26, 0.5), (0.0, 0.22, 0.86), (0, 0.02, 1.15)]
    r = [0.012, 0.055, 0.095, 0.125, 0.15, 0.165, 0.165, 0.155, 0.15]
    o.familia, o.hueso = 'serpiente', ('*',)
    for i, (a, b) in enumerate(((1, 3), (3, 5), (5, 6), (6, 7), (7, 8))): o.registrar(('cola2', 'cola1', 'pelvis', 'lumbar', 'pecho0')[i], ('cola1', 'pelvis', 'raiz', 'pelvis', 'lumbar')[i], cola[b] if i < 2 else cola[a], cola[a] if i < 2 else cola[b])
    o.loft(cola, r, CARNE, n=24, suave=6, arriba=(0, 0, 1))
    P = curva(cola, 5)
    Rr = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(r)), r)
    for i in range(3, len(P) - 1, 1):
        t = normal(P[i + 1] - P[i - 1])
        # Placas dorsales: por fuera de la curva en la cola y por detrás en el torso.
        fuera = normal(P[i] * V3(1, 1, 0) - V3(0, 0.25, 0)) if P[i][2] < 0.3 else V3(0, 1, 0)
        h = normal(fuera * 0.8 + V3(0, 0, 1) * (1 if P[i][2] < 0.3 else 0))
        M = mirar(P[i], P[i] + t, -h)
        funda(o, -0.05, 0.055, [Rr[i] * 1.06, Rr[i] * 1.26], PLACA, 150, 0.02, m=M, nz=4, na=11, slot2=NEGRO)
        if i % 2 == 0 and o.fino:
            o.torno([(0.022, 0), (0.001, 0.1)], HUESO, 6, mirar(P[i] + h * Rr[i] * 1.15, P[i] + h * (Rr[i] + 1)))
    o.tubo([(0.5, 0.5, 0.05), (0.66, 0.42, 0.14), (0.74, 0.3, 0.34)], [0.03, 0.03, 0.004], HUESO, 8)
    with o.grupo(en(0, -0.02, 1.24, rx=24)):
        o.registrar('pecho', 'pecho0', (0, 0.05, -0.2), (0, 0.02, 0.16)); o.registrar('cabeza', 'pecho', (0, -0.1, 0.22), (0, -0.2, 0.5))
        for s, l in ((-1, 'd'), (1, 'i')):
            dd = {'mando': (s * 0.45, -0.25, 1), 'hoja': (s * -0.08, -1, 0.12), 'garra': (s * 1, -0.35, 0.3), 'ojo': (s * -0.1, -0.85, -0.5), 'escudo': (s * 0.3, -0.35, 0.9), 'fuego': (s * 0.35, 0.1, 1)}[tipo]
            b = V3(s * 0.52, 0.05, 0.36)
            o.registrar(f'brazo_{l}', 'pecho', (s * 0.22, 0.02, 0.1), b); o.registrar(f'ante_{l}', f'brazo_{l}', b, b + normal(dd) * 0.75)
            o.registrar(f'bajo_{l}', 'pecho', (s * 0.2, -0.06, -0.08), (s * 0.38, -0.12, -0.28)); o.registrar(f'zarpa_{l}', f'bajo_{l}', (s * 0.38, -0.12, -0.28), (s * 0.28, -0.75, -0.18))
        o.loft([(0, 0.05, -0.24), (0, 0.0, 0.0), (0, 0.02, 0.18)], [(0.14, 0.14), (0.24, 0.19), (0.13, 0.12)], CARNE, n=22, suave=4)
        funda(o, -0.2, 0.2, [(0.17, 0.17), (0.265, 0.215), (0.16, 0.15)], PLACA, 210, 0.03, giro=180, slot2=NEGRO, nz=8)
        for i in range(4):
            for s in (-1, 1):
                o.tubo([(0, -0.15 - 0.02 * i, -0.16 + i * 0.08), (s * 0.13, -0.14 - 0.01 * i, -0.15 + i * 0.085), (s * 0.2, -0.02, -0.11 + i * 0.085)], 0.018, PLACA, 7)
        with o.grupo(en(0, -0.13, 0.2, rx=-20, k=1.35)):
            K.quitina(o)
        for s in (-1, 1):
            a, b = V3(s * 0.22, 0.02, 0.1), V3(s * 0.52, 0.05, 0.36)
            o.loft([a, (a + b) / 2, b], [0.07, 0.08, 0.05], CARNE, n=14, suave=3)
            o.bola(0.11, 0.12, 0.1, PLACA, en(*a), n=16)
            o.bola(0.06, 0.06, 0.06, PLACA, en(*b), n=12)
            # Brazos altos: guadañas. Bajos: garras, pinzas o mazas según el papel.
            l = 0.95 if tipo in ('hoja', 'mando') else 0.78
            d = {'mando': (s * 0.45, -0.25, 1), 'hoja': (s * -0.08, -1, 0.12), 'garra': (s * 1, -0.35, 0.3), 'ojo': (s * -0.1, -0.85, -0.5), 'escudo': (s * 0.3, -0.35, 0.9), 'fuego': (s * 0.35, 0.1, 1)}[tipo]
            if tipo == 'escudo':
                # Mazas de quitina en alto.
                e = b + normal(d) * 0.42
                o.loft([b, (b + e) / 2, e], [0.05, 0.06, 0.07], CARNE, n=12)
                with o.grupo(marco_filo(e, d)):
                    o.bola(0.16, 0.15, 0.2, HUESO, en(0, 0, 0.1), n=18)
                    for i in range(8):
                        o.torno([(0.035, 0), (0.001, 0.13)], HUESO, 6, en(0, 0, 0.1, rx=i * 45, ry=i * 55) @ en(0, 0, 0.14))
            elif tipo == 'fuego':
                # Sacos de ácido con tobera en vez de guadañas.
                with o.grupo(marco_filo(b, d)):
                    o.loft([(0, 0, 0), (0, 0, 0.16), (0, 0, 0.36), (0, -0.06, 0.5)], [0.05, 0.13, 0.1, 0.05], CARNE, n=16, suave=4)
                    o.bola(0.06, 0.06, 0.05, LUZ, en(0, -0.06, 0.5), n=12)
                    for i in range(5):
                        o.bola(0.035, 0.035, 0.04, LUZ, en(math.cos(i * 1.26) * 0.11, math.sin(i * 1.26) * 0.11, 0.2), n=8)
            else:
                o.perfil([(-0.045, 0), (0.05, 0.0), (0.08, l * 0.35), (0.04, l * 0.75), (-0.06, l), (-0.03, l * 0.6), (-0.03, l * 0.3)], 0.034, HUESO, marco_filo(b, d, (0, -0.3, -1)) @ en(rz=90), b=0.013)
            a, b, m = V3(s * 0.2, -0.06, -0.08), V3(s * 0.38, -0.12, -0.28), V3(s * 0.28, -0.48, -0.2)
            o.loft([a, b], [0.055, 0.045], CARNE, n=12)
            o.loft([b, (b + m) / 2, m], [0.05, 0.065, 0.04], PLACA, n=12, suave=2)
            M = marco_filo(m, (0, -0.95, 0.15))
            if tipo == 'escudo':
                o.bola(0.13, 0.12, 0.15, HUESO, M @ en(0, 0, 0.1), n=16)
                for i in range(6):
                    o.torno([(0.03, 0), (0.001, 0.09)], HUESO, 6, M @ en(0, 0, 0.1, rx=i * 60, ry=i * 40) @ en(0, 0, 0.12))
            else:
                pon(o, M @ en(k=1.25), A.zarpa, 0.3 if tipo == 'garra' else 0.22)
        if tipo == 'mando':
            for i in range(7):
                o.torno([(0.035, 0), (0.002, 0.34 - abs(i - 3) * 0.05)], HUESO, 8, en((i - 3) * 0.055, 0.17, 0.16, rx=-38, ry=(i - 3) * 13))
        elif tipo == 'fuego':
            for s in (-1, 0, 1):
                o.bola(0.075, 0.09, 0.1, LUZ, en(s * 0.11, 0.2, 0.0 - abs(s) * 0.04), n=14)
            o.tubo([(0, 0.2, 0.06), (0, 0.16, 0.4), (0, -0.1, 0.5), (0, -0.34, 0.42)], [0.05, 0.045, 0.04, 0.055], CARNE, 10, 6)
            o.bola(0.05, 0.03, 0.05, LUZ, en(0, -0.36, 0.41), n=12)
        elif tipo == 'garra':
            for s in (-1, 1):
                for i in range(3):
                    o.torno([(0.05, 0), (0.06, 0.03), (0.035, 0.12), (0.045, 0.14)], CARNE, 12, en(s * (0.09 + i * 0.05), 0.2 - i * 0.03, 0.1 - i * 0.1, rx=-55, ry=s * 20))
        elif tipo == 'ojo':
            for s in (-1, 1):
                o.tubo([(s * 0.06, 0.1, 0.25), (s * 0.24, 0.16, 0.62), (s * 0.42, -0.08, 0.86)], [0.03, 0.02, 0.005], CARNE, 7)
        elif tipo == 'hoja':
            for i in range(5):
                o.perfil([(-0.05, 0), (0.06, 0), (0.1, 0.22 - i * 0.02)], 0.022, HUESO, en(0, 0.19, 0.2 - i * 0.1, rz=90, rx=-20), b=0.007)
    return 1.5


def patriarca(o):
    """Señor del culto: encorvado, de cuatro brazos y cráneo enorme."""
    c = {**H, **LINAJES['orko']}
    c.update(homb=0.3, muslo=0.42, tibia=0.46)
    J = esqueleto(c, 'zarpazo')
    o.hueso = TORSO
    for k in (0, 1):
        cabrio_pierna(o, J, k, c, CARNE, False, PLACA)
    with o.grupo(J['Mc']):
        o.loft([(0, 0.02, -0.4), (0, -0.02, -0.2), (0, 0.0, 0.0), (0, 0.06, 0.15)], [(0.13, 0.12), (0.17, 0.15), (0.28, 0.22), (0.2, 0.15)], CARNE, n=24, suave=5)
        for i in range(6):
            funda(o, 0, 0.09, [0.22 - i * 0.016, 0.255 - i * 0.016], PLACA, 150, 0.026, giro=180, m=en(0, 0.02, 0.12 - i * 0.09), nz=3, slot2=NEGRO)
            o.torno([(0.03, 0), (0.001, 0.15)], HUESO, 7, en(0, 0.26 - i * 0.016, 0.17 - i * 0.09, rx=-60))
        for i in range(4):
            for s in (-1, 1):
                o.tubo([(0, -0.18, -0.16 + i * 0.07), (s * 0.15, -0.15, -0.15 + i * 0.075), (s * 0.23, 0.0, -0.1 + i * 0.07)], 0.02, PLACA, 7)
    for k in (0, 1):
        s = (-1, 1)[k]
        a, b, m = J['hom'][k], J['cod'][k], J['man'][k]
        o.hueso = BRAZO(k)
        musculo(o, [a, (a + b) / 2, b], [0.1, 0.09, 0.06], CARNE)
        musculo(o, [b, (b + m) / 2, m], [0.065, 0.085, 0.05], PLACA)
        pon(o, marco_filo(m, (0, -0.8, 0.5)) @ en(k=1.7), A.zarpa, 0.26)
        o.hueso = (f'extra_{LADO[k]}',)
        a2 = (J['Mc'] @ np.array([s * 0.24, -0.04, -0.06, 1]))[:3]
        b2, m2 = a2 + V3(s * 0.24, 0.02, -0.2), a2 + V3(s * 0.12, -0.42, -0.2)
        musculo(o, [a2, b2], [0.065, 0.05], CARNE)
        musculo(o, [b2, (b2 + m2) / 2, m2], [0.05, 0.06, 0.04], PLACA)
        pon(o, marco_filo(m2, (0, -1, 0.1)) @ en(k=1.35), A.zarpa, 0.22)
    o.hueso = ('cabeza',)
    with o.grupo(J['Mk'] @ en(0, -0.02, 0, rx=0, k=1.45)):
        K.quitina(o)
    osamenta(o, J)
    for k, s in ((0, -1), (1, 1)): a2 = (J['Mc'] @ np.array([s * 0.24, -0.04, -0.06, 1]))[:3]; o.registrar(f'extra_{LADO[k]}', 'pecho', a2, a2 + V3(s * 0.24, -0.2, -0.2))
    return J['Mk'][2, 3] + 0.2


def bicho(o, tipo):
    """Plagas menores sobre una misma peana."""
    o.familia, o.hueso = 'bicho', ('pelvis',)
    o.registrar('pelvis', 'raiz', (0, 0, 0.02), (0, 0, 0.6))
    if tipo == 'pulga':
        for x, y, g, k in ((0, -0.05, 0, 1.0), (-0.28, 0.2, 40, 0.7), (0.27, 0.16, -50, 0.75)):
            with o.grupo(en(x, y, 0, rz=g, k=k)):
                o.loft([(0, 0.28, 0.24), (0, 0.1, 0.4), (0, -0.12, 0.36), (0, -0.24, 0.26)], [(0.03, 0.04), (0.14, 0.2), (0.12, 0.17), (0.06, 0.07)], PLACA, n=20, suave=5, arriba=(0, 0, 1))
                for i in range(4):
                    o.aro(0.15 - abs(i - 1.3) * 0.02, 0.018, LIBREA, en(0, 0.17 - i * 0.09, 0.37, rx=90, k=(0.95, 1.3, 1)), n=20, k=6)
                o.bola(0.07, 0.08, 0.08, CARNE, en(0, -0.27, 0.24), n=14)
                K._ojos(o, 0.05, -0.31, 0.27, 0.022, 0.022, 20)
                o.tubo([(0, -0.33, 0.2), (0, -0.4, 0.06)], [0.02, 0.003], HUESO, 7)
                for s in (-1, 1):
                    for i, (yy, f) in enumerate(((-0.12, -0.14), (0, 0.0), (0.12, 0.2))):
                        h = 0.5 if i == 2 else 0.32
                        o.tubo([(s * 0.08, yy, 0.26), (s * 0.24, yy + f, h), (s * 0.28, yy + f * 1.8, 0.0)], [0.03, 0.026, 0.008], PLACA, 7, 4)
        return 0.42
    if tipo == 'enjambre':
        for i in range(9):
            a = i * 2.4
            r = 0.08 + 0.04 * i
            z = 0.3 + (i * 0.37 % 1) * 0.75
            with o.grupo(en(math.cos(a) * r, math.sin(a) * r, z, rz=i * 53, rx=-15, k=0.75 + (i % 3) * 0.16)):
                o.loft([(0, 0.18, -0.03), (0, 0.05, 0.02), (0, -0.07, 0.01), (0, -0.14, 0)], [(0.01, 0.01), (0.065, 0.06), (0.06, 0.06), (0.03, 0.03)], PLACA, n=12, suave=3, arriba=(0, 0, 1))
                o.bola(0.045, 0.04, 0.04, LUZ, en(0, -0.15, 0.01), n=10)
                for s in (-1, 1):
                    o.perfil([(0, 0), (0.12, 0.07), (0.28, 0.08), (0.3, 0.02), (0.1, -0.03)], 0.008, CRISTAL, en(s * 0.02, 0, 0.05, rz=90 - 90 * s + s * 20, rx=-60 * s), b=0.002)
                o.tubo([(0, 0.17, -0.03), (0, 0.24, -0.1)], [0.012, 0.001], HUESO, 5)
            if i < 4:
                o.tubo([(math.cos(a) * r, math.sin(a) * r, 0), (math.cos(a) * r, math.sin(a) * r, z)], 0.008, CRISTAL, 6)
        return 0.7
    if tipo == 'gusano':
        for x, y, g, k in ((0.05, 0, 0, 1.0), (-0.28, 0.12, 30, 0.62), (0.3, 0.2, -35, 0.7)):
            with o.grupo(en(x, y, 0, rz=g, k=k)):
                o.loft([(0, 0.42, 0.03), (0.06, 0.26, 0.08), (-0.03, 0.08, 0.12), (0, 0.02, 0.36), (0, -0.1, 0.55), (0, -0.22, 0.56)], [0.03, 0.09, 0.13, 0.14, 0.13, 0.11], CARNE, n=22, suave=6, pliegue=lambda a, t: 1 + 0.07 * math.sin(t * 60))
                o.torno([(0.05, 0), (0.1, 0.0), (0.125, 0.04), (0.11, 0.07), (0.06, 0.03)], PIEL, 20, en(0, -0.22, 0.56, rx=95))
                for i in range(10):
                    o.torno([(0.014, 0), (0.001, 0.08)], HUESO, 5, en(0, -0.27, 0.56, rx=95) @ en(rz=i * 36) @ en(0.095, 0, 0, ry=-35))
                for i in range(6):
                    o.bola(0.03, 0.03, 0.03, LUZ if i % 3 == 0 else CARNE, en(0.1 * math.cos(i * 1.7), 0.02, 0.2 + i * 0.05), n=8)
        return 0.55
    # Engendro rechoncho con cuerno.
    o.bola(0.25, 0.24, 0.26, CARNE, en(0, 0.02, 0.3), n=24)
    o.bola(0.17, 0.16, 0.14, CARNE, en(0, -0.03, 0.54), n=20)
    o.loft([(-0.11, -0.13, 0.5), (0, -0.19, 0.47), (0.11, -0.13, 0.5)], [(0.03, 0.02)] * 3, NEGRO, n=8, suave=4)
    for i in range(6):
        o.torno([(0.012, 0), (0.001, 0.045)], HUESO, 5, en(-0.075 + i * 0.03, -0.175 + abs(i - 2.5) * 0.012, 0.49))
    K._ojos(o, 0.06, -0.155, 0.59, 0.03, 0.022, 14)
    for s in (-1, 1):
        o.tubo([(s * 0.1, 0, 0.65), (s * 0.17, 0.02, 0.76), (s * 0.13, -0.05, 0.86)], [0.035, 0.026, 0.002], HUESO, 8)
        o.loft([(s * 0.22, 0, 0.36), (s * 0.34, -0.06, 0.3), (s * 0.3, -0.22, 0.34)], [0.055, 0.045, 0.045], CARNE, n=10, suave=3)
        pon(o, marco_filo((s * 0.3, -0.24, 0.35), (0, -0.9, 0.3)) @ en(k=0.55), A.tenaza)
        o.loft([(s * 0.12, 0, 0.12), (s * 0.17, -0.06, 0.04)], [0.09, 0.08], CARNE, n=12)
    for i in range(5):
        o.bola(0.025, 0.02, 0.025, HUESO if i % 2 else LUZ, en(-0.1 + i * 0.05, -0.215, 0.26 + 0.05 * math.sin(i * 2)), n=8)
    return 0.6


def montura(o):
    """Corcel dracónico bípedo para jinete. Devuelve la altura de la silla."""
    z = 0.92
    o.hueso = ('m_cuerpo', 'm_cuello', 'm_cabeza', 'm_cola1', 'm_cola2') + tuple(f'm_{n}_{l}' for n in ('muslo', 'pierna', 'pie') for l in 'di')
    o.registrar('m_cuerpo', 'raiz', (0, 0.45, z), (0, -0.3, z + 0.08)); o.registrar('m_cuello', 'm_cuerpo', (0, -0.38, z + 0.12), (0, -0.66, z + 0.6)); o.registrar('m_cabeza', 'm_cuello', (0, -0.7, z + 0.7), (0, -1.2, z + 0.75))
    o.registrar('m_cola1', 'm_cuerpo', (0, 0.55, z), (0, 0.95, z)); o.registrar('m_cola2', 'm_cola1', (0, 0.95, z), (0.2, 1.42, z - 0.1))
    for s, l in ((-1, 'd'), (1, 'i')):
        q = [V3(s * 0.2, 0.18, z - 0.02), V3(s * 0.28, -0.14 - s * 0.08, z - 0.34), V3(s * 0.26, 0.24 - s * 0.1, 0.34), V3(s * 0.26, 0.04 - s * 0.14, 0.03)]
        for n, p, i in (('muslo', 'm_cuerpo', 0), ('pierna', f'm_muslo_{l}', 1), ('pie', f'm_pierna_{l}', 2)): o.registrar(f'm_{n}_{l}', p, q[i], q[i + 1])
    o.loft([(0, 0.55, z - 0.02), (0, 0.25, z + 0.02), (0, -0.1, z + 0.02), (0, -0.38, z + 0.12), (0, -0.58, z + 0.38), (0, -0.68, z + 0.66)], [(0.13, 0.14), (0.21, 0.23), (0.22, 0.25), (0.16, 0.19), (0.1, 0.11), (0.085, 0.09)], PIEL, n=28, suave=6, arriba=(0, 0, 1))
    o.tubo([(0, 0.52, z), (0, 0.9, z + 0.02), (0.06, 1.2, z - 0.16), (0.2, 1.42, z - 0.1)], [0.13, 0.09, 0.05, 0.004], PIEL, 14, 7)
    for i in range(12):
        t = i / 11
        y, zz = 0.95 - t * 1.45, z + 0.1 + (0.18 * math.sin(t * 2.6)) + max(0, t - 0.75) * 1.6
        o.perfil([(-0.05, 0), (0.07, 0), (0.07, 0.15)], 0.022, LIBREA, en(0, y, zz, rz=90, rx=max(0, t - 0.7) * 120), b=0.007)
    with o.grupo(en(0, -0.76, z + 0.72, rx=6, k=1.5)):
        K.lobo(o, s=PIEL)
        for s in (-1, 1):
            o.tubo([(s * 0.06, 0.04, 0.13), (s * 0.12, 0.2, 0.24), (s * 0.08, 0.36, 0.22)], [0.032, 0.024, 0.002], HUESO, 9)
        funda(o, -0.02, 0.2, [(0.07, 0.06), (0.1, 0.1)], PLACA, 150, 0.016, m=en(0, -0.16, 0.03, rx=-78), nz=5)
        o.tubo([(0.05, -0.2, -0.01), (0.12, 0.05, 0.0), (0.06, 0.3, 0.1)], 0.009, CUERO, 6)
    for s in (-1, 1):
        cad, rod, cor, pie = V3(s * 0.2, 0.18, z - 0.02), V3(s * 0.28, -0.14 - s * 0.08, z - 0.34), V3(s * 0.26, 0.24 - s * 0.1, 0.34), V3(s * 0.26, 0.04 - s * 0.14, 0.05)
        o.loft([cad, (cad + rod) / 2, rod], [0.18, 0.18, 0.1], PIEL, n=20, suave=5)
        o.loft([rod, (rod + cor) / 2, cor], [0.1, 0.095, 0.05], PIEL, n=16, suave=4)
        o.loft([cor, pie], [0.055, 0.055], PIEL, n=12)
        for g in (-26, 0, 26):
            with o.grupo(en(*pie, rz=g)):
                o.tubo([(0, 0, 0.02), (0, -0.14, 0.02), (0, -0.2, -0.01)], [0.045, 0.034, 0.024], PIEL, 9)
                o.tubo([(0, -0.19, 0.0), (0, -0.3, -0.04)], [0.024, 0.002], HUESO, 7)
        # Brazos atrofiados y faldón de barda.
        o.tubo([(s * 0.13, -0.38, z + 0.06), (s * 0.19, -0.48, z - 0.08), (s * 0.15, -0.6, z - 0.04)], [0.045, 0.03, 0.024], PIEL, 9)
        pon(o, marco_filo((s * 0.15, -0.6, z - 0.04), (0, -0.8, -0.3)) @ en(k=0.7), A.zarpa)
        funda(o, 0, 0.42, [(0.25, 0.27), (0.265, 0.29)], TELA2, 62, 0.02, giro=s * 92, m=en(0, 0.16, z - 0.02, rx=90), nz=5)
    funda(o, 0, 0.3, [(0.22, 0.24), (0.24, 0.265)], PLACA, 150, 0.026, m=en(0, -0.14, z, rx=90) @ en(rz=180), nz=6, slot2=NEGRO)
    o.caja(0.26, 0.4, 0.07, CUERO, en(0, 0.12, z + 0.26), r=0.03)
    o.caja(0.24, 0.06, 0.16, CUERO, en(0, 0.33, z + 0.32, rx=-14), r=0.025)
    o.caja(0.1, 0.07, 0.14, ORO, en(0, -0.07, z + 0.32, rx=14), r=0.02)
    return z + 0.3
