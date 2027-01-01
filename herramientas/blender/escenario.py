"""Piezas focales de la nave que rodea la mesa. Son decorado: quedan fuera del tablero y no cuentan para las reglas.

  blender -b --factory-startup -P herramientas/blender/escenario.py -- [pieza ...]
"""
import math
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import forjar as F
from taller import *
import armas as A
import cabezas as K
import cuerpos as C

PIEDRA, TALLA, BRONCE, HIERRO = PLACA, HUESO, ORO, METAL


def ojiva(an, recta, n=12):
    """Contorno de arco apuntado en XZ, de izquierda a derecha."""
    a = np.linspace(0, math.pi / 3, n)
    iz = [(an / 2 - math.cos(q) * an, recta + math.sin(q) * an) for q in a]
    return [(-an / 2, 0)] + iz + [(-x, z) for x, z in iz[-2::-1]] + [(an / 2, 0)]


def arco(o, an, recta, r, slot, y=0, x=0, z=0, n=8):
    o.loft([(x + a, y, z + b) for a, b in ojiva(an, recta)], [r] * 27, slot, n=n, e=3)


def coloso(o):
    """Guardián de piedra con las manos sobre el pomo, de doce pulgadas, entre dos braseros."""
    for i, (w, h) in enumerate(((5.2, 0.5), (4.6, 0.45), (4.0, 1.5), (4.4, 0.35))):
        o.caja(w, w * 0.86, h, PIEDRA, en(0, 0, sum((0.5, 0.45, 1.5, 0.35)[:i]) + h / 2), r=0.07)
    for s in (-1, 1):
        for x in (-1.2, 0, 1.2):
            o.perfil(ojiva(0.8, 0.5), 0.1, TALLA, en(x, s * 1.74, 1.1, rz=0 if s < 0 else 180), b=0.03)
            A.craneo(o, en(x, -1.84 * (1 if s < 0 else -1), 1.45, k=2.0, rz=0 if s < 0 else 180), TALLA)
    with o.grupo(en(0, 0, 2.8, k=4.6)):
        J = C.esqueleto(C.LINAJES['servo'], 'dosmanos')
        # Firme, con los pies juntos y la espada clavada ante sí.
        pz = J['pelvis'][2]
        J['Mc'] = en(0, 0, pz) @ en(0, 0, J['c']['torso']); J['M0'] = en(0, 0, pz)
        for k, s in ((0, -1), (1, 1)):
            J['cad'][k] = V3(s * 0.13, 0, pz); J['pies'][k] = V3(s * 0.2, -0.02, J['c']['tob']); J['rod'][k] = codo(J['cad'][k], J['pies'][k], 0.41, 0.43, (s * 0.2, -1, 0))[0]
            J['hom'][k] = (J['Mc'] @ np.array([s * 0.335, 0, 0.13, 1]))[:3]; J['man'][k] = V3(s * 0.04, -0.4, pz + 0.16 + k * 0.05)
            J['cod'][k] = codo(J['hom'][k], J['man'][k], 0.28, 0.28, (s, 0.1, -0.5))[0]
        for k in (0, 1):
            C.servo_pierna(o, J, k, J['c']); C.servo_brazo(o, J, k, J['c']); C.hombrera(o, J, k, 0.2, 'lisa'); C.dedos(o, en(*J['man'][k]), 1.35, PIEDRA, True)
        C.servo_torso(o, J, J['c'], 'ala')
        C.falda(o, J['M0'], 0.07, -0.72, (0.17, 0.155), (0.3, 0.32), PIEDRA, 10, 0.07, 60, 50, 0.05)
        C.capa(o, J, 0.36, 1.28, PIEDRA, PIEDRA, 0.16, 0.36)
        with o.grupo(en(0, -0.4, pz + 0.22, rx=180, k=(1.9, 1.9, 1.35))): A.espada(o, 0.66, 0.05)
        with o.grupo(J['Mc'] @ en(0, -0.03, 0.2, k=1.05)): K.gran_yelmo(o); K.halo(o)
    for s in (-1, 1):
        o.torno([(0.5, 0), (0.42, 0.3), (0.2, 0.5), (0.16, 1.9), (0.3, 2.1), (0.62, 2.5), (0.66, 2.62), (0.5, 2.56), (0.01, 2.4)], BRONCE, 22, en(s * 2.9, -1.3, 0))
        for i in range(9):
            a = i * 2.4
            o.bola(0.16, 0.16, 0.12, LUZ, en(s * 2.9 + math.cos(a) * 0.3, -1.3 + math.sin(a) * 0.3, 2.55), n=8)


def reactor(o):
    """Generador de plasma con anillos, tuberías, válvulas y pasarela."""
    o.caja(7.2, 4.6, 0.5, HIERRO, en(0, 0, 0.25), r=0.08)
    o.caja(6.6, 4.1, 0.3, NEGRO, en(0, 0, 0.62), r=0.05)
    o.torno([(1.7, 0), (1.9, 0.2), (1.9, 0.9), (1.55, 1.2), (1.3, 1.3), (1.3, 5.6), (1.55, 5.8), (1.9, 6.1), (1.9, 6.9), (1.4, 7.5), (0.6, 7.8), (0.5, 8.6), (0.62, 8.7), (0.62, 9.0), (0.3, 9.0)], HIERRO, 40, en(0, 0, 0.75))
    o.torno([(1.02, 0), (1.02, 4.1)], LUZ, 32, en(0, 0, 2.15))
    for i in range(8):
        a = i * 45
        with o.grupo(en(0, 0, 0, rz=a)):
            o.caja(0.34, 0.5, 4.5, PIEDRA, en(0, -1.42, 4.3), r=0.06)
            o.caja(0.2, 0.2, 4.2, BRONCE, en(0, -1.72, 4.3), r=0.04)
            o.remaches([(x, -1.68, z) for x in (-0.11, 0.11) for z in np.linspace(2.4, 6.2, 9)], 0.04, BRONCE)
    for z in (2.5, 3.6, 4.7, 5.8):
        o.aro(1.62, 0.17, HIERRO, en(0, 0, z), n=44, k=10)
        o.aro(1.62, 0.05, LUZ, en(0, 0, z + 0.24), n=44, k=6)
    for s in (-1, 1):
        # Depósitos, conducciones con bridas y ruedas de válvula.
        o.torno([(0.1, 0), (0.55, 0.1), (0.72, 0.4), (0.72, 3.2), (0.55, 3.5), (0.1, 3.6)], PIEDRA, 26, en(s * 2.75, 0.9, 0.75))
        for z in (1.5, 2.7, 3.7): o.torno([(0.74, 0), (0.78, 0.03), (0.78, 0.13), (0.74, 0.16)], BRONCE, 26, en(s * 2.75, 0.9, z))
        o.tubo([(s * 2.75, 0.9, 4.3), (s * 2.75, 0.9, 5.3), (s * 2.2, 0.5, 6.5), (s * 1.6, 0.2, 6.9)], 0.24, HIERRO, 14, 6)
        o.tubo([(s * 2.75, -1.3, 0.7), (s * 2.75, -1.3, 2.0), (s * 2.4, -1.1, 2.6), (s * 1.5, -0.6, 2.7)], 0.2, BRONCE, 12, 6)
        o.tubo([(s * 3.2, -0.4, 0.7), (s * 3.25, -0.4, 4.4), (s * 2.5, -0.2, 6.0), (s * 1.7, 0, 6.3)], 0.11, NEGRO, 10, 6)
        for p, g in (((s * 2.75, -1.62, 1.55), 90), ((s * 2.75, 0.12, 2.3), 90)):
            o.torno([(0.05, 0), (0.05, 0.3)], HIERRO, 8, en(*p, rx=g))
            o.aro(0.34, 0.045, LIBREA, en(p[0], p[1] - 0.26, p[2], rx=90), n=24)
            for i in range(3): o.caja(0.6, 0.04, 0.05, LIBREA, en(p[0], p[1] - 0.26, p[2], ry=i * 60), r=0.01)
        # Armario de mando con esferas y pantalla tenue.
        with o.grupo(en(s * 1.55, -2.0, 0.77, rz=s * 10)):
            o.caja(1.2, 0.6, 1.6, HIERRO, en(0, 0, 0.8), r=0.05); o.caja(1.24, 0.7, 0.12, BRONCE, en(0, 0, 1.62), r=0.03)
            o.caja(1.1, 0.5, 0.08, HIERRO, en(0, -0.42, 0.95, rx=24), r=0.02); o.caja(0.5, 0.04, 0.34, LUZ, en(-0.24, -0.3, 1.33), r=0.02)
            for i in range(3):
                o.torno([(0.11, 0), (0.13, 0.03), (0.11, 0.05)], BRONCE, 16, en(0.14 + (i % 2) * 0.27, -0.3, 1.45 - (i // 2) * 0.27, rx=90)); o.bola(0.09, 0.02, 0.09, PAPEL, en(0.14 + (i % 2) * 0.27, -0.35, 1.45 - (i // 2) * 0.27), n=12)
            for i in range(8): o.torno([(0.03, 0), (0.03, 0.05)], LIBREA if i % 3 == 0 else BRONCE, 8, en(-0.4 + i * 0.115, -0.44, 0.99, rx=24))
            for i in range(5): o.caja(0.9, 0.03, 0.04, NEGRO, en(0, -0.31, 0.22 + i * 0.1), r=0.005)
    # Pasarela con barandilla y escalera.
    for a in range(-60, 241, 20):
        with o.grupo(en(0, 0, 3.2, rz=a)):
            o.caja(0.98, 0.9, 0.06, HIERRO, en(0, 2.55, 0), r=0.015)
            for i in range(6): o.caja(0.98, 0.03, 0.09, NEGRO, en(0, 2.16 + i * 0.15, 0.02), r=0.005)
            o.tubo([(0, 2.96, 0), (0, 2.96, 0.95)], 0.035, BRONCE, 7); o.caja(0.12, 1.1, 0.14, PIEDRA, en(0, 2.1, -0.14, rx=18), r=0.02)
    for z in (0.5, 0.92): o.loft([(math.cos(math.radians(a)) * 2.96, math.sin(math.radians(a)) * 2.96, 3.2 + z) for a in range(30, 331, 10)], [0.03] * 31, BRONCE, n=7, arriba=(0, 0, 1))
    for s in (-1, 1): o.caja(0.07, 0.07, 4.2, HIERRO, en(s * 0.28, 3.12, 2.1), r=0.015)
    for i in range(12): o.tubo([(-0.28, 3.12, 0.3 + i * 0.32), (0.28, 3.12, 0.3 + i * 0.32)], 0.028, HIERRO, 6)


def roseton(o):
    """Pórtico gótico con vidriera de rosa, arbotantes y pináculos."""
    for s in (-1, 1):
        o.caja(1.7, 1.9, 0.9, PIEDRA, en(s * 4.1, 0, 0.45), r=0.08); o.caja(1.35, 1.5, 8.6, PIEDRA, en(s * 4.1, 0, 5.2), r=0.07)
        for z in (2.6, 5.4, 8.2): o.caja(1.6, 1.75, 0.24, TALLA, en(s * 4.1, 0, z), r=0.07)
        for q in (-1, 1):
            for x in (-0.5, 0.5): o.torno([(0.17, 0), (0.15, 0.1), (0.15, 8.2), (0.2, 8.35)], TALLA, 12, en(s * 4.1 + x, q * 0.72, 0.9))
        # Pináculo con frondas.
        o.torno([(0.85, 0), (0.75, 0.2), (0.001, 3.2)], PIEDRA, 4, en(s * 4.1, 0, 9.5, rz=45))
        for i in range(6):
            for a in range(4):
                with o.grupo(en(s * 4.1, 0, 9.8 + i * 0.45, rz=a * 90 + 45)): o.bola(0.11, 0.15, 0.09, TALLA, en(0, -0.72 * (1 - i / 7.2), 0), n=8)
        o.bola(0.16, 0.16, 0.24, BRONCE, en(s * 4.1, 0, 12.8), n=12)
        # Arbotante calado.
        with o.grupo(en(s * 4.1, 0, 0, rz=0 if s > 0 else 180)):
            a = np.radians(np.linspace(0, 88, 12)); o.loft([(0.5 + 3.4 * math.sin(q), 0, 8.2 - 3.4 * (1 - math.cos(q)) * 1.5) for q in a], [(0.24, 0.42)] * 12, PIEDRA, n=8, e=5, arriba=(0, 1, 0))
            o.caja(0.95, 1.1, 5.4, PIEDRA, en(3.95, 0, 2.7), r=0.06, t=(0.8, 0.85)); o.torno([(0.55, 0), (0.001, 1.6)], TALLA, 4, en(3.95, 0, 5.4, rz=45))
        for z in (3.9, 6.8):
            o.perfil(ojiva(0.7, 0.9), 0.08, TALLA, en(s * 4.1, -0.78, z), b=0.02); A.craneo(o, en(s * 4.1, -0.84, z + 0.55, k=2.4), TALLA)
    for i, (r, sl) in enumerate(((0.34, PIEDRA), (0.24, TALLA), (0.16, PIEDRA), (0.1, BRONCE))): arco(o, 6.8 - i * 0.5, 4.3, r, sl, -0.3 - i * 0.12)
    for i, (r, sl) in enumerate(((0.3, PIEDRA), (0.2, TALLA))): arco(o, 6.8 - i * 0.5, 4.3, r, sl, 0.4 + i * 0.12)
    # Rosa de doce pétalos.
    zc, R = 7.0, 1.95
    o.torno([(R - 0.05, 0), (R - 0.05, 0.04)], LUZ, 48, en(0, 0.03, zc, rx=90))
    o.aro(R, 0.17, PIEDRA, en(0, -0.02, zc, rx=90), n=56); o.aro(R * 0.34, 0.1, TALLA, en(0, -0.05, zc, rx=90), n=30)
    for i in range(12):
        with o.grupo(en(0, -0.05, zc, ry=i * 30)):
            o.caja(0.1, 0.16, R * 0.66, TALLA, en(0, 0, R * 0.67), r=0.03); o.aro(0.27, 0.05, TALLA, en(0, 0, 0, ry=15) @ en(0, 0, R * 0.77, rx=90), n=16, k=6)
    for i in range(6): o.aro(0.19, 0.04, BRONCE, en(0, -0.06, zc, ry=i * 60) @ en(0, 0, 0.36, rx=90), n=14, k=6)
    # Tres lancetas con luz detrás.
    for x in (-1.9, 0, 1.9):
        P = ojiva(1.45, 2.3); o.perfil(P, 0.05, LUZ, en(x, 0.05, 0.9), b=0.01); arco(o, 1.5, 2.3, 0.1, TALLA, -0.05, x, 0.9); o.caja(0.07, 0.14, 3.3, TALLA, en(x, -0.03, 2.5), r=0.02)
        for z in (1.6, 2.3, 3.0): o.caja(1.4, 0.1, 0.06, HIERRO, en(x, -0.03, z), r=0.015)
    o.caja(7.0, 1.0, 0.9, PIEDRA, en(0, 0, 0.45), r=0.06)


def grua(o):
    """Pórtico de carga con cadena, gancho y un contenedor suspendido."""
    for s in (-1, 1):
        for y in (-1, 1):
            o.caja(0.5, 0.5, 9, HIERRO, en(s * 4, y * 1.3, 4.6, rx=-y * 5), r=0.04); o.caja(0.9, 0.9, 0.3, NEGRO, en(s * 4, y * 1.7, 0.15), r=0.05)
            o.remaches([(s * 4 - 0.16, y * 1.3 - 0.27, z) for z in np.linspace(1, 8, 12)], 0.045, BRONCE)
        for i in range(5):
            z = 1.0 + i * 1.6
            o.tubo([(s * 4, -1.5 + i * 0.1, z), (s * 4, 1.5 - i * 0.1, z + 1.4)], 0.08, HIERRO, 7); o.tubo([(s * 4, 1.5 - i * 0.1, z), (s * 4, -1.5 + i * 0.1, z + 1.4)], 0.08, HIERRO, 7)
    for y in (-0.8, 0.8):
        o.caja(10.4, 0.2, 0.16, LIBREA, en(0, y, 9.0), r=0.03); o.caja(10.4, 0.2, 0.16, LIBREA, en(0, y, 9.9), r=0.03)
        for i in range(13): o.tubo([(-5 + i * 0.8, y, 9.05), (-4.6 + i * 0.8, y, 9.85), (-4.2 + i * 0.8, y, 9.05)], 0.05, HIERRO, 6, 1)
    o.caja(1.7, 2.1, 0.8, HIERRO, en(0.8, 0, 10.3), r=0.07); o.caja(0.9, 0.7, 0.7, NEGRO, en(0.8, -1.0, 10.9), r=0.05); o.caja(0.5, 0.06, 0.3, LUZ, en(0.8, -1.37, 10.95), r=0.02)
    for x in (0.35, 1.25):
        o.torno([(0.34, 0), (0.4, 0.05), (0.3, 0.1), (0.3, 0.3), (0.4, 0.35), (0.34, 0.4)], BRONCE, 22, en(x - 0.2, 0, 9.55, ry=90))
        for i in range(15): o.aro(0.1, 0.032, HIERRO, en(x, 0, 9.2 - i * 0.16, rz=(i % 2) * 90) @ en(rx=90), n=12, k=6, escala=(0.75, 1.15))
    o.caja(1.3, 0.3, 0.4, LIBREA, en(0.8, 0, 6.75), r=0.06); o.loft([(0.8, 0, 6.5), (0.8, 0, 6.2), (1.1, 0, 5.9), (0.8, 0, 5.62), (0.5, 0, 5.85)], [0.12, 0.12, 0.12, 0.1, 0.03], HIERRO, n=12, suave=5)
    with o.grupo(en(0.8, 0, 3.9, rz=14, ry=3)):
        o.caja(3.2, 1.7, 1.7, LIBREA, r=0.05)
        for i in range(14):
            for s in (-1, 1): o.caja(0.11, 0.07, 1.5, LIBREA, en(-1.43 + i * 0.22, s * 0.87, 0), r=0.02)
        for x in (-1, 1):
            for y in (-1, 1):
                o.caja(0.18, 0.18, 1.8, NEGRO, en(x * 1.55, y * 0.82, 0), r=0.03); o.tubo([(x * 1.5, y * 0.8, 0.85), (0, 0, 1.75)], 0.03, HIERRO, 6)
        o.caja(0.8, 0.03, 0.5, BRONCE, en(-0.6, -0.92, 0.1), r=0.02)


PIEZAS = dict(coloso=coloso, reactor=reactor, roseton=roseton, grua=grua)

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    salida = os.path.join(F.RAIZ, 'forja', 'escenario')
    os.makedirs(salida, exist_ok=True)
    for n, f in PIEZAS.items():
        if args and n not in args: continue
        F.limpiar()
        niveles, cifras = [], []
        for meta, seg, fino in ((30000, 1.0, True), (12000, 0.6, True), (4500, 0.42, False)):
            o = Obra(seg, fino); f(o); ob = F.malla(o, n); densos = F.tris(ob)
            F.reducir(ob, meta * 1.3); F.podar(ob, F.oclusion(ob, 10, 2.0)); F.reducir(ob, meta)
            niveles.append(F.extraer(ob, F.oclusion(ob, 20, 3.0))); cifras.append(F.tris(ob))
        P = niveles[0][0][:, :3]
        F.guardar(os.path.join(salida, f'{n}.glb'), niveles, dict(pieza=n, clase='focal', alto=round(float(P[:, 1].max()), 2), tris=cifras))
        print('FORJA', n, densos, cifras, flush=True)
