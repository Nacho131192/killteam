"""Animaciones reutilizables. Cada familia comparte nombres de hueso, y como ningún hueso nace girado, un clip vale para todas
sus figuras sea cual sea su postura: el giro se suma a la pose esculpida.

Ejes de la web: X a la izquierda de la figura, Y arriba, Z al frente. Giro positivo en X: inclinarse hacia delante.
  python herramientas/blender/clips.py [carpeta]
"""
import json
import math
import os
import struct
import sys
import numpy as np

s, c, pi = math.sin, math.cos, math.pi
L = ('d', 'i')
bulto = lambda t, a, b: s(pi * (t - a) / (b - a)) if a < t < b else 0.0
sube = lambda t, a, b: (lambda q: q * q * (3 - 2 * q))(min(1, max(0, (t - a) / (b - a))))
va = lambda t, a, b, e, f: sube(t, a, b) * (1 - sube(t, e, f))


def humano(pre=''):
    """Clip → (segundos, en bucle, función de tiempo 0..1 que da grados por hueso y desplazamiento de la raíz)."""
    def reposo(t):
        w = 2 * pi * t
        r = {'pecho': (1.5 * s(w) + 0.5, 1.2 * s(w + 0.7), 0.7 * s(w + 1)), 'pelvis': (0, 0.8 * s(w + 0.4), 0), 'cabeza': (-1.2 * s(w) + 1.5 * s(2 * w), 9 * s(w) * abs(s(w)), 0), 'capa1': (2 + 1.6 * s(w - 0.6), 0, 1.2 * s(w)), 'capa2': (2.4 * s(w - 1.2), 0, 1.6 * s(w - 0.8)), 'espalda': (0.5 * s(w), 0, 0)}
        for q, l in ((-1, 'd'), (1, 'i')): r[f'hombro_{l}'] = (0, 0, q * 1.1 * s(w)); r[f'brazo_{l}'] = (-1.5 * s(w - 0.3), 0, q * 0.8 * s(w)); r[f'ante_{l}'] = (-1.2 * s(w - 0.5), 0, 0)
        return r, (0, 0, 0)

    def apuntar(t):
        k = sube(t, 0, 1)
        return {'pelvis': (0, 0, 0), 'pecho': (4 * k, -4 * k, 0), 'cabeza': (3 * k, 2 * k, -5 * k), 'hombro_d': (-5 * k, 0, 0), 'brazo_d': (-21 * k, 0, 0), 'ante_d': (-6 * k, 0, 0), 'hombro_i': (-5 * k, 0, 0), 'brazo_i': (-19 * k, 0, 0), 'ante_i': (-6 * k, 0, 0), 'muslo_i': (-5 * k, 0, 0), 'pierna_i': (9 * k, 0, 0), 'pie_i': (-4 * k, 0, 0)}, (0, -0.018 * k, 0.02 * k)

    def disparo(t):
        k = math.exp(-t * 7) * min(1, t * 30); v = k * c(t * 16)
        return {'pelvis': (-1.5 * k, 0, 0), 'pecho': (-9 * k, 4 * v, 0), 'cabeza': (-6 * v, 0, 3 * k), 'hombro_d': (-6 * k, 0, 0), 'brazo_d': (-9 * k, 0, -3 * k), 'ante_d': (-8 * v, 0, 0), 'brazo_i': (-8 * k, 0, 3 * k), 'ante_i': (-6 * v, 0, 0), 'capa1': (9 * k, 0, 0), 'capa2': (12 * v, 0, 0), 'espalda': (4 * v, 0, 0)}, (0, -0.012 * k, -0.06 * k)

    def recarga(t):
        a, b, q = va(t, 0, 0.18, 0.84, 1), va(t, 0.16, 0.34, 0.5, 0.66), bulto(t, 0.6, 0.76)
        return {'pecho': (6 * a, 7 * a, 0), 'cabeza': (20 * a, -7 * a, 0), 'hombro_d': (-4 * a, 0, 0), 'brazo_d': (-13 * a, 0, -7 * a), 'ante_d': (-16 * a, 9 * a, 0), 'mano_d': (0, 0, 22 * a), 'brazo_i': (28 * b - 11 * q, 0, 11 * b), 'ante_i': (-32 * b - 10 * q, 0, 0), 'capa1': (-3 * a, 0, 0)}, (0, -0.02 * a, 0)

    def golpe(t):
        a, g, v = va(t, 0, 0.28, 0.36, 0.5), va(t, 0.38, 0.52, 0.66, 1), bulto(t, 0.36, 0.6)
        return {'pelvis': (0, 15 * a - 13 * g, 0), 'pecho': (-9 * a + 17 * g, 26 * a - 30 * g, 0), 'cabeza': (4 * g, -20 * a + 24 * g, 0), 'hombro_d': (-25 * a + 8 * g, 0, -9 * a), 'brazo_d': (-62 * a + 24 * g, 0, -18 * a), 'ante_d': (-38 * a + 14 * g, 0, 0), 'mano_d': (-16 * a + 34 * g, 0, 0), 'brazo_i': (20 * a - 26 * g, 0, 10 * a), 'ante_i': (-12 * g, 0, 0), 'muslo_i': (-22 * v - 9 * g, 0, 0), 'pierna_i': (26 * v + 12 * g, 0, 0), 'muslo_d': (10 * g, 0, 0), 'capa1': (-16 * g + 7 * a, 0, 0), 'capa2': (-20 * v, 0, 0)}, (0, -0.05 * g, -0.06 * a + 0.24 * g)

    def impacto(t):
        k = math.exp(-t * 4.6) * min(1, t * 20); v = k * c(t * 13)
        return {'pelvis': (-4 * k, 6 * v, 0), 'pecho': (-17 * k, 13 * v, 5 * k), 'cabeza': (-20 * v, 8 * k, 7 * k), 'hombro_d': (-8 * k, 0, -12 * k), 'brazo_d': (-19 * k, 0, -19 * k), 'hombro_i': (-6 * k, 0, 8 * k), 'brazo_i': (-14 * k, 0, 14 * k), 'muslo_d': (-10 * k, 0, 0), 'pierna_d': (19 * k, 0, 0), 'pie_d': (-9 * k, 0, 0), 'muslo_i': (-7 * k, 0, 0), 'pierna_i': (13 * k, 0, 0), 'pie_i': (-6 * k, 0, 0), 'capa1': (15 * k, 0, 0), 'capa2': (19 * v, 0, 0)}, (0, -0.04 * k, -0.11 * k)

    def caer(t):
        r, g, b = sube(t, 0.0, 0.34), (lambda q: q * q)(min(1, max(0, (t - 0.26) / 0.44))), bulto(t, 0.7, 0.86) * 0.05
        q = g - b
        return {'raiz': (-79 * q, 11 * g, 6 * g), 'pelvis': (-7 * r + 5 * g, 0, 0), 'pecho': (-16 * r + 12 * g, 15 * r, 0), 'cabeza': (-22 * r + 9 * g, 20 * g, 12 * g), 'hombro_d': (0, 0, -20 * g), 'brazo_d': (-32 * r - 30 * g, 0, -38 * g), 'ante_d': (-16 * r + 12 * g, 0, 0), 'hombro_i': (0, 0, 20 * g), 'brazo_i': (-24 * r - 22 * g, 0, 46 * g), 'ante_i': (-20 * r, 0, 0), 'muslo_d': (-34 * r + 13 * g, 0, -7 * g), 'pierna_d': (58 * r - 26 * g, 0, 0), 'pie_d': (-22 * r + 8 * g, 0, 0), 'muslo_i': (-27 * r + 22 * g, 0, 10 * g), 'pierna_i': (47 * r - 36 * g, 0, 0), 'pie_i': (-18 * r + 14 * g, 0, 0), 'capa1': (18 * r - 12 * g, 0, 0), 'capa2': (16 * r - 12 * g, 0, 0)}, (0, -0.13 * r + 0.2 * g, -0.12 * r + 0.1 * g)

    def celebrar(t):
        k = va(t, 0, 0.26, 0.76, 1); w = bulto(t, 0.26, 0.76) * s(t * 44) * 0.16
        return {'pecho': (-10 * k, 8 * k, 0), 'cabeza': (-15 * k, -6 * k, 0), 'hombro_d': (-34 * k, 0, -7 * k), 'brazo_d': (-96 * k + 40 * w, 0, -12 * k), 'ante_d': (-22 * k + 50 * w, 0, 0), 'hombro_i': (4 * k, 0, 5 * k), 'brazo_i': (16 * k, 0, 24 * k), 'ante_i': (-30 * k, 0, 0), 'muslo_i': (-7 * k, 0, 0), 'pierna_i': (9 * k, 0, 0), 'capa1': (8 * k, 0, 0), 'capa2': (7 * k + 20 * w, 0, 0)}, (0, 0.012 * k, 0)

    def mover(t):
        w = 2 * pi * t
        r = {'pelvis': (4, 7 * s(w), 2.5 * s(w)), 'pecho': (9, -11 * s(w), -2 * s(w)), 'cabeza': (-8, 5 * s(w), 0), 'capa1': (17 + 5 * s(2 * w), 0, 4 * s(w)), 'capa2': (11 + 8 * s(2 * w - 1), 0, 5 * s(w - 0.6)), 'espalda': (2.5 * s(2 * w), 0, 0)}
        for l, f in (('d', 0), ('i', pi)):
            a = w + f
            r[f'muslo_{l}'] = (-31 * s(a) - 4, 0, 0); r[f'pierna_{l}'] = (16 + 32 * max(0, c(a)) + 6 * s(a), 0, 0); r[f'pie_{l}'] = (-9 + 13 * s(a + 0.7), 0, 0)
            r[f'brazo_{l}'] = (7 * s(a), 0, 0); r[f'ante_{l}'] = (-5 + 3 * s(a), 0, 0)
        return r, (0, 0.035 * abs(s(w)) - 0.025, 0)
    fs = dict(reposo=(4.6, 1, reposo), apuntar=(0.42, 0, apuntar), disparo=(0.5, 0, disparo), recarga=(1.7, 0, recarga), golpe=(0.95, 0, golpe), impacto=(0.7, 0, impacto), caer=(1.25, 0, caer), celebrar=(2.3, 0, celebrar), mover=(0.72, 1, mover))
    return fs


def cuadrupedo():
    def base(f): return lambda t: (lambda r: (r[0], r[1]))(f(t))

    def reposo(t):
        w = 2 * pi * t
        return {'pecho': (1.5 * s(w), 0, 0), 'cabeza': (2 * s(w + 1), 13 * s(w) * abs(s(w)), 0), 'cola1': (3 * s(w), 9 * s(3 * w), 0), 'cola2': (0, 13 * s(3 * w - 0.7), 0)}, (0, 0, 0)

    def mover(t):
        w = 2 * pi * t
        r = {'pelvis': (6 * s(w), 0, 0), 'pecho': (-9 * s(w), 0, 0), 'cabeza': (6 * s(w + 0.4), 0, 0), 'cola1': (-16 + 9 * s(w), 0, 0), 'cola2': (9 * s(w - 1), 0, 0)}
        for l, f in (('d', 0), ('i', 0.7)):
            a, b = w + f, w + f + pi
            r.update({f'brazo_{l}': (-33 * s(a), 0, 0), f'ante_{l}': (16 + 24 * c(a), 0, 0), f'mano_{l}': (-9 * s(a), 0, 0), f'muslo_{l}': (-29 * s(b), 0, 0), f'pierna_{l}': (-11 + 22 * c(b), 0, 0), f'pie_{l}': (-16 * s(b), 0, 0)})
        return r, (0, 0.07 * max(0, s(w)), 0)

    def golpe(t):
        a, g = va(t, 0, 0.3, 0.36, 0.5), va(t, 0.36, 0.52, 0.64, 1)
        return {'pelvis': (9 * a - 15 * g, 0, 0), 'pecho': (11 * a - 11 * g, 0, 0), 'cabeza': (-24 * a + 26 * g, 9 * bulto(t, 0.5, 0.9) * s(t * 50), 0), 'brazo_d': (22 * a - 46 * g, 0, 0), 'brazo_i': (22 * a - 40 * g, 0, 0), 'muslo_d': (-26 * a + 19 * g, 0, 0), 'muslo_i': (-26 * a + 19 * g, 0, 0), 'cola1': (-28 * g, 0, 0)}, (0, -0.09 * a + 0.13 * g, -0.12 * a + 0.34 * g)

    def impacto(t):
        k = math.exp(-t * 4.6) * min(1, t * 20)
        return {'pecho': (-9 * k, 11 * k, 7 * k), 'cabeza': (-17 * k, 20 * k * c(t * 13), 0), 'cola1': (26 * k, 0, 0), 'muslo_d': (-15 * k, 0, 0), 'muslo_i': (-15 * k, 0, 0), 'pierna_d': (20 * k, 0, 0), 'pierna_i': (20 * k, 0, 0)}, (0, -0.07 * k, -0.12 * k)

    def caer(t):
        g = (lambda q: q * q)(min(1, t / 0.55))
        return {'raiz': (0, 0, 84 * g), 'pecho': (0, 0, 7 * g), 'cabeza': (15 * g, 0, 10 * g), 'brazo_d': (-24 * g, 0, 0), 'brazo_i': (13 * g, 0, 0), 'muslo_d': (20 * g, 0, 0), 'cola1': (18 * g, 0, 0)}, (0.1 * g, 0.12 * g, 0)

    def celebrar(t):
        k = va(t, 0, 0.2, 0.8, 1)
        return {'pecho': (-13 * k, 0, 0), 'cabeza': (-36 * k, 5 * k * s(t * 30), 0), 'cola1': (-20 * k, 20 * k * s(t * 44), 0)}, (0, 0.02 * k, 0)
    nada = lambda t: ({'pecho': (3 * sube(t, 0, 1), 0, 0), 'cabeza': (6 * sube(t, 0, 1), 0, 0)}, (0, -0.03 * sube(t, 0, 1), 0))
    return dict(reposo=(3.8, 1, reposo), apuntar=(0.4, 0, nada), disparo=(0.5, 0, lambda t: impacto(t)), golpe=(0.8, 0, golpe), impacto=(0.7, 0, impacto), caer=(1.1, 0, caer), celebrar=(2.0, 0, celebrar), mover=(0.56, 1, mover))


def garrapato():
    def mover(t):
        w = 2 * pi * t
        return {'pelvis': (11 * s(w), 0, 5 * s(w)), 'muslo_d': (-30 * s(w), 0, 0), 'muslo_i': (30 * s(w), 0, 0), 'pie_d': (16 * c(w), 0, 0), 'pie_i': (-16 * c(w), 0, 0), 'espalda': (-7 * s(w - 1), 0, 0)}, (0, 0.11 * abs(s(w)), 0)
    gol = lambda t: ({'pelvis': (-26 * va(t, 0, 0.3, 0.36, 0.5) + 36 * va(t, 0.36, 0.5, 0.64, 1), 0, 0)}, (0, 0.16 * bulto(t, 0.3, 0.7), 0.3 * va(t, 0.36, 0.5, 0.64, 1)))
    imp = lambda t: (lambda k: ({'pelvis': (-20 * k, 14 * k * c(t * 13), 0), 'espalda': (-14 * k, 0, 0)}, (0, 0, -0.12 * k)))(math.exp(-t * 4.6) * min(1, t * 20))
    return dict(reposo=(2.4, 1, lambda t: ({'pelvis': (4 * s(2 * pi * t), 9 * s(2 * pi * t) * abs(s(2 * pi * t)), 2 * s(4 * pi * t)), 'espalda': (-3 * s(2 * pi * t - 0.8), 0, 0)}, (0, 0, 0))), apuntar=(0.3, 0, lambda t: ({'pelvis': (-8 * t, 0, 0)}, (0, 0, 0))), disparo=(0.5, 0, imp), golpe=(0.7, 0, gol), impacto=(0.7, 0, imp),
                caer=(1.0, 0, lambda t: (lambda g: ({'raiz': (-104 * g, 0, 0), 'muslo_d': (-28 * g * s(t * 30), 0, 0), 'muslo_i': (28 * g * s(t * 30), 0, 0)}, (0, 0.34 * g, 0)))(sube(t, 0, 0.55))), celebrar=(1.6, 0, lambda t: ({'pelvis': (0, 360 * sube(t, 0.1, 0.9), 0)}, (0, 0.2 * abs(s(3 * pi * t)) * (1 - t), 0))), mover=(0.5, 1, mover))


def flota():
    imp = lambda t: (lambda k: ({'pelvis': (-17 * k * c(t * 14), 0, 17 * k)}, (0, 0.05 * k, -0.13 * k)))(math.exp(-t * 4) * min(1, t * 20))
    return dict(reposo=(4.2, 1, lambda t: ({'pelvis': (2.4 * s(2 * pi * t), 15 * s(2 * pi * t) * abs(s(2 * pi * t)), 2 * c(2 * pi * t))}, (0, 0.035 * s(2 * pi * t), 0))), apuntar=(0.4, 0, lambda t: ({'pelvis': (9 * sube(t, 0, 1), 0, 0)}, (0, 0, 0))), disparo=(0.4, 0, lambda t: (lambda k: ({'pelvis': (-10 * k, 0, 0)}, (0, 0, -0.07 * k)))(math.exp(-t * 7) * min(1, t * 30))),
                golpe=(0.7, 0, lambda t: ({'pelvis': (-12 * va(t, 0, 0.3, 0.36, 0.5) + 30 * va(t, 0.36, 0.5, 0.6, 1), 0, 0)}, (0, 0, -0.1 * va(t, 0, 0.3, 0.36, 0.5) + 0.34 * va(t, 0.36, 0.5, 0.6, 1)))), impacto=(0.8, 0, imp), caer=(1.1, 0, lambda t: (lambda g: ({'pelvis': (68 * g, 210 * g, 34 * g)}, (0, -0.5 * g + 0.07 * bulto(t, 0.62, 0.85), 0.12 * g)))(min(1, (t / 0.6) ** 2))),
                celebrar=(1.6, 0, lambda t: ({'pelvis': (0, 360 * sube(t, 0, 1), 0)}, (0, 0.15 * bulto(t, 0, 1), 0))), mover=(0.9, 1, lambda t: ({'pelvis': (14, 0, 3 * s(2 * pi * t))}, (0, 0.03 * s(2 * pi * t), 0))))


def torre():
    imp = lambda t: (lambda k: ({'pecho': (-8 * k, 12 * k * c(t * 12), 0)}, (0, 0, -0.05 * k)))(math.exp(-t * 4.6) * min(1, t * 20))
    return dict(reposo=(6.0, 1, lambda t: ({'pecho': (0, 26 * s(2 * pi * t) * abs(s(2 * pi * t)), 0)}, (0, 0, 0))), apuntar=(0.4, 0, lambda t: ({'pecho': (3 * t, 0, 0)}, (0, 0, 0))), disparo=(0.5, 0, lambda t: (lambda k: ({'pecho': (-5 * k, 0, 0), 'arma_d': (-7 * k, 0, 0), 'arma_i': (-5 * k, 0, 0)}, (0, 0, -0.02 * k)))(math.exp(-t * 7) * min(1, t * 30))), golpe=(0.7, 0, imp), impacto=(0.7, 0, imp),
                caer=(1.2, 0, lambda t: (lambda g: ({'raiz': (-17 * g, 0, 12 * g), 'pecho': (36 * g, 24 * g, 0), 'arma_d': (28 * g, 0, 0), 'arma_i': (20 * g, 0, 0)}, (0, -0.06 * g, 0)))(sube(t, 0, 0.6))), celebrar=(1.8, 0, lambda t: ({'pecho': (0, 360 * sube(t, 0, 1), 0)}, (0, 0, 0))), mover=(0.6, 1, lambda t: ({'pelvis': (2 * s(2 * pi * t), 0, 3 * c(2 * pi * t))}, (0, 0.03 * abs(s(2 * pi * t)), 0))))


def aracnido():
    def patas(f, am=20, lev=16):
        r = {}
        for i in range(3):
            for l, q in (('d', -1), ('i', 1)):
                a = f + (pi if (i + (l == 'i')) % 2 else 0); r[f'pata{i}_{l}'] = (0, q * am * s(a), q * lev * max(0, c(a))); r[f'garra{i}_{l}'] = (0, 0, -q * lev * 0.6 * max(0, c(a)))
        return r

    def reposo(t):
        w = 2 * pi * t
        return {'pelvis': (1.5 * s(w), 0, 0), 'cabeza': (4 * s(w), 15 * s(w) * abs(s(w)), 0), 'cola1': (5 * s(w), 4 * c(w), 0), 'cola2': (7 * s(w - 0.8), 0, 0), **{f'pata{i}_{l}': (0, 0, (1, -1)[l == 'd'] * 1.5 * s(w + i)) for i in range(3) for l in L}}, (0, 0, 0)

    def golpe(t):
        a, g = va(t, 0, 0.3, 0.36, 0.5), va(t, 0.36, 0.52, 0.64, 1)
        return {'pelvis': (-15 * a + 9 * g, 0, 0), 'cabeza': (-15 * a + 15 * g, 0, 0), 'cola1': (-20 * a + 36 * g, 0, 0), 'cola2': (-15 * a + 32 * g, 0, 0), 'pata2_d': (-26 * a, 18 * g, 0), 'pata2_i': (-26 * a, -18 * g, 0)}, (0, 0.04 * a, -0.08 * a + 0.22 * g)

    def impacto(t):
        k = math.exp(-t * 4.6) * min(1, t * 20)
        return {'pelvis': (-9 * k, 8 * k * c(t * 14), 7 * k), 'cola1': (18 * k, 0, 0), **{f'pata{i}_{l}': (0, 0, (1, -1)[l == 'd'] * -11 * k) for i in range(3) for l in L}}, (0, -0.06 * k, -0.09 * k)

    def caer(t):
        g = sube(t, 0, 0.5)
        return {'raiz': (0, 0, 168 * g), 'cola1': (-38 * g, 0, 0), **{f'pata{i}_{l}': (0, 0, (1, -1)[l == 'd'] * 34 * g) for i in range(3) for l in L}, **{f'garra{i}_{l}': (0, 0, (1, -1)[l == 'd'] * -62 * g) for i in range(3) for l in L}}, (0, 0.62 * g + 0.24 * bulto(t, 0, 0.5), 0)
    kick = lambda t: (lambda k: ({'pelvis': (-5 * k, 0, 0), 'arma_d': (-9 * k, 0, 0), 'arma_i': (-9 * k, 0, 0), 'cola1': (-9 * k, 0, 0)}, (0, 0, -0.05 * k)))(math.exp(-t * 7) * min(1, t * 30))
    return dict(reposo=(3.6, 1, reposo), apuntar=(0.4, 0, lambda t: ({'pelvis': (-4 * t, 0, 0), 'cola2': (9 * t, 0, 0)}, (0, 0, 0))), disparo=(0.5, 0, kick), golpe=(0.8, 0, golpe), impacto=(0.7, 0, impacto), caer=(1.2, 0, caer), celebrar=(1.8, 0, lambda t: ({'pelvis': (-17 * va(t, 0, 0.3, 0.7, 1), 0, 0), 'pata2_d': (-34 * va(t, 0, 0.3, 0.7, 1), 0, 9 * s(t * 40) * va(t, 0, 0.3, 0.7, 1)), 'pata2_i': (-34 * va(t, 0, 0.3, 0.7, 1), 0, -9 * s(t * 40) * va(t, 0, 0.3, 0.7, 1))}, (0, 0.05 * va(t, 0, 0.3, 0.7, 1), 0))),
                mover=(0.5, 1, lambda t: ({'pelvis': (1.5 * s(4 * pi * t), 0, 1.5 * s(2 * pi * t)), 'cola1': (4 * s(2 * pi * t), 0, 0), **patas(2 * pi * t)}, (0, 0.014 * s(4 * pi * t), 0))))


def serpiente():
    def reposo(t):
        w = 2 * pi * t
        r = {'pelvis': (2 * s(w), 3 * s(w), 0), 'lumbar': (2.5 * s(w - 0.5), 0, 3 * s(w)), 'pecho0': (2 * s(w - 1), 0, -2 * s(w)), 'pecho': (-3 * s(w - 1.2), 4 * s(w), 0), 'cabeza': (4 * s(w + 0.5), 11 * s(w) * abs(s(w)), 0), 'cola2': (0, 5 * s(w), 0)}
        for l, q in (('d', -1), ('i', 1)): r.update({f'brazo_{l}': (4 * s(w), 0, q * 4 * s(w + 0.5)), f'ante_{l}': (6 * s(w - 0.6), 0, 0), f'bajo_{l}': (5 * s(w + 1), 0, 0), f'zarpa_{l}': (8 * s(w + 1.5), 0, 0)})
        return r, (0, 0, 0)

    def golpe(t):
        a, g = va(t, 0, 0.3, 0.36, 0.48), va(t, 0.36, 0.5, 0.64, 1)
        return {'lumbar': (-13 * a + 17 * g, 0, 0), 'pecho0': (-9 * a + 14 * g, 0, 0), 'pecho': (-9 * a + 15 * g, 0, 0), 'cabeza': (9 * a - 26 * g, 0, 0), 'brazo_d': (-46 * a + 42 * g, 0, 0), 'brazo_i': (-46 * a + 36 * g, 0, 0), 'ante_d': (-32 * a + 40 * g, 0, 0), 'ante_i': (-32 * a + 46 * g, 0, 0), 'bajo_d': (-28 * g, 0, 0), 'bajo_i': (-28 * g, 0, 0)}, (0, 0, 0.1 * g)
    imp = lambda t: (lambda k: ({'lumbar': (-11 * k, 9 * k * c(t * 13), 5 * k), 'pecho0': (-9 * k, 0, 0), 'pecho': (-9 * k, 0, 0), 'cabeza': (-18 * k, 15 * k * c(t * 15), 0), 'brazo_d': (-20 * k, 0, -18 * k), 'brazo_i': (-20 * k, 0, 18 * k)}, (0, 0, -0.05 * k)))(math.exp(-t * 4.6) * min(1, t * 20))
    caer = lambda t: (lambda g: ({'pelvis': (22 * g, 0, 26 * g), 'lumbar': (30 * g, 0, 30 * g), 'pecho0': (18 * g, 0, 26 * g), 'pecho': (11 * g, 0, 16 * g), 'cabeza': (18 * g, 20 * g, 0), 'brazo_d': (36 * g, 0, 0), 'brazo_i': (36 * g, 0, 0)}, (0, 0, 0)))(sube(t, 0, 0.7) - 0.06 * bulto(t, 0.7, 0.9))
    cel = lambda t: (lambda k: ({'lumbar': (-9 * k, 0, 0), 'pecho': (-13 * k, 0, 0), 'cabeza': (-25 * k, 5 * k * s(t * 40), 0), 'brazo_d': (-20 * k, 0, -25 * k), 'brazo_i': (-20 * k, 0, 25 * k), 'bajo_d': (0, 0, -25 * k), 'bajo_i': (0, 0, 25 * k)}, (0, 0, 0)))(va(t, 0, 0.25, 0.75, 1))
    def mover(t):
        w = 2 * pi * t
        return {'cola1': (0, 12 * s(w), 0), 'cola2': (0, 18 * s(w - 1), 0), 'pelvis': (0, 6 * s(w + 1), 6 * s(w)), 'lumbar': (9, 0, 7 * s(w + 0.6)), 'pecho': (7, 0, -6 * s(w)), 'cabeza': (-9, 0, 0)}, (0.05 * s(w), 0, 0)
    return dict(reposo=(4.2, 1, reposo), apuntar=(0.4, 0, lambda t: ({'lumbar': (-5 * t, 0, 0), 'cabeza': (6 * t, 0, 0)}, (0, 0, 0))), disparo=(0.6, 0, imp), golpe=(0.85, 0, golpe), impacto=(0.7, 0, imp), caer=(1.3, 0, caer), celebrar=(2.0, 0, cel), mover=(0.8, 1, mover))


def bicho():
    imp = lambda t: (lambda k: ({'pelvis': (-22 * k, 20 * k * c(t * 14), 0)}, (0, 0, -0.09 * k)))(math.exp(-t * 4.6) * min(1, t * 20))
    return dict(reposo=(2.2, 1, lambda t: ({'pelvis': (2.5 * s(2 * pi * t), 7 * s(2 * pi * t) * abs(s(2 * pi * t)), 2.5 * s(4 * pi * t))}, (0, 0.012 * (1 + s(4 * pi * t)), 0))), apuntar=(0.3, 0, lambda t: ({'pelvis': (-6 * t, 0, 0)}, (0, 0, 0))), disparo=(0.5, 0, imp), golpe=(0.6, 0, lambda t: ({'pelvis': (-18 * va(t, 0, 0.3, 0.36, 0.5) + 28 * va(t, 0.36, 0.5, 0.6, 1), 0, 0)}, (0, 0.18 * bulto(t, 0.3, 0.7), 0.26 * va(t, 0.36, 0.5, 0.6, 1)))), impacto=(0.6, 0, imp),
                caer=(0.9, 0, lambda t: (lambda g: ({'pelvis': (0, 20 * g, 172 * g)}, (0, 0.5 * g + 0.2 * bulto(t, 0, 0.5), 0)))(sube(t, 0, 0.55))), celebrar=(1.4, 0, lambda t: ({'pelvis': (0, 30 * s(t * 20) * (1 - t), 0)}, (0, 0.14 * abs(s(4 * pi * t)) * (1 - t), 0))), mover=(0.36, 1, lambda t: ({'pelvis': (9 * s(2 * pi * t), 0, 6 * c(2 * pi * t))}, (0, 0.09 * abs(s(2 * pi * t)), 0))))


def jinete():
    h = humano()
    def con(nombre, extra, quita=('muslo', 'pierna', 'pie', 'raiz')):
        d, b, f = h[nombre]
        def g(t):
            r, p = f(t); r = {k: v for k, v in r.items() if not k.startswith(quita)}; e, q = extra(t)
            r.update(e); return r, q
        return d, b, g

    def andar(t):
        w = 2 * pi * t
        r = {'m_cuerpo': (3 * s(2 * w), 3 * s(w), 2.5 * s(w)), 'm_cuello': (-6 * s(2 * w + 0.5), 0, 0), 'm_cabeza': (6 * s(2 * w), 0, 0), 'm_cola1': (0, 9 * s(w), 0), 'm_cola2': (0, 14 * s(w - 1), 0), 'pelvis': (-3 * s(2 * w), 0, 0)}
        for l, q in (('d', 0), ('i', pi)): r.update({f'm_muslo_{l}': (-27 * s(w + q), 0, 0), f'm_pierna_{l}': (-9 + 22 * c(w + q), 0, 0), f'm_pie_{l}': (-18 * c(w + q) + 13 * s(w + q), 0, 0)})
        return r, (0, 0.06 * abs(s(w)), 0)
    quieto = lambda t: (lambda w: ({'m_cuello': (3 * s(w), 5 * s(w), 0), 'm_cabeza': (4 * s(w + 1), 9 * s(w) * abs(s(w)), 0), 'm_cola1': (0, 7 * s(w), 0), 'm_cola2': (0, 11 * s(w - 0.8), 0), 'm_cuerpo': (0.8 * s(w), 0, 0)}, (0, 0, 0)))(2 * pi * t)
    golpe = lambda t: (lambda a, g: ({'m_cuerpo': (-11 * a + 7 * g, 0, 0), 'm_cuello': (-17 * a + 32 * g, 0, 0), 'm_cabeza': (-18 * a + 9 * g, 0, 0), 'm_cola1': (-18 * g, 0, 0), 'm_muslo_i': (-17 * a, 0, 0)}, (0, 0, 0.18 * g - 0.08 * a)))(va(t, 0, 0.3, 0.36, 0.5), va(t, 0.36, 0.52, 0.66, 1))
    imp = lambda t: (lambda k: ({'m_cuerpo': (-7 * k, 7 * k * c(t * 12), 0), 'm_cuello': (-16 * k, 13 * k, 0), 'm_cabeza': (-15 * k, 0, 0)}, (0, -0.05 * k, -0.1 * k)))(math.exp(-t * 4.6) * min(1, t * 20))
    caer = lambda t: (lambda g: ({'raiz': (0, 0, 78 * g), 'm_cuello': (18 * g, 0, 15 * g), 'm_cabeza': (20 * g, 0, 0), 'm_muslo_d': (-28 * g, 0, 0), 'm_muslo_i': (16 * g, 0, 0), 'm_cola1': (-15 * g, 0, 0)}, (0.25 * g, 0.2 * g, 0)))((lambda q: q * q)(min(1, t / 0.6)))
    cel = lambda t: (lambda k: ({'m_cuerpo': (-13 * k, 0, 0), 'm_cuello': (-17 * k, 0, 0), 'm_cabeza': (-20 * k, 5 * k * s(t * 40), 0)}, (0, 0, 0)))(va(t, 0, 0.25, 0.75, 1))
    return dict(reposo=con('reposo', quieto), apuntar=con('apuntar', lambda t: ({}, (0, 0, 0))), disparo=con('disparo', lambda t: ({}, (0, 0, 0))), recarga=con('recarga', lambda t: ({}, (0, 0, 0))), golpe=con('golpe', golpe), impacto=con('impacto', imp), caer=(1.4, 0, con('caer', caer)[2]), celebrar=con('celebrar', cel), mover=(0.72, 1, andar))


FAMILIAS = dict(humano=humano, cuadrupedo=cuadrupedo, garrapato=garrapato, flota=flota, torre=torre, aracnido=aracnido, serpiente=serpiente, bicho=bicho, jinete=jinete)


def cuat(g):
    """Grados XYZ a cuaternión, girando primero en X, luego en Y y por último en Z."""
    a, b, d = (math.radians(v) / 2 for v in g)
    x = np.array([s(a), 0, 0, c(a)]); y = np.array([0, s(b), 0, c(b)]); z = np.array([0, 0, s(d), c(d)])
    m = lambda p, q: np.array([p[3] * q[0] + p[0] * q[3] + p[1] * q[2] - p[2] * q[1], p[3] * q[1] - p[0] * q[2] + p[1] * q[3] + p[2] * q[0], p[3] * q[2] + p[0] * q[1] - p[1] * q[0] + p[2] * q[3], p[3] * q[3] - p[0] * q[0] - p[1] * q[1] - p[2] * q[2]])
    return m(z, m(y, x))


def muestras(clip, fps=24):
    """Un clip muestreado: tiempos, cuaterniones por hueso y desplazamiento de la raíz."""
    d, bucle, f = clip
    n = max(6, int(round(d * (fps if d < 3 else 9))))
    hs = sorted({h for i in range(n + 1) for h in f(i / n)[0]})
    Q = {h: np.array([cuat(f(i / n)[0].get(h, (0, 0, 0))) for i in range(n + 1)], np.float32) for h in hs}
    for q in Q.values():
        for i in range(1, len(q)):
            if q[i] @ q[i - 1] < 0: q[i] *= -1
    return np.linspace(0, d, n + 1, dtype=np.float32), Q, np.array([f(i / n)[1] for i in range(n + 1)], np.float32)


def escribir(ruta, clips):
    """GLB con una osamenta sin malla y sus animaciones: se puede abrir en cualquier programa."""
    datos = {k: muestras(v) for k, v in clips.items()}
    hs = ['raiz'] + sorted({h for _, Q, _ in datos.values() for h in Q} - {'raiz'})
    b, vistas, acc, an = b'', [], [], []

    def mete(a, t, lim=False):
        nonlocal b
        vistas.append(dict(buffer=0, byteOffset=len(b), byteLength=a.nbytes)); b += a.tobytes()
        acc.append(dict(bufferView=len(vistas) - 1, componentType=5126, count=len(a), type=t, **(dict(min=[float(a.min())], max=[float(a.max())]) if lim else {})))
        return len(acc) - 1
    for k, (T, Q, P) in datos.items():
        t = mete(T, 'SCALAR', True); ss, cs = [], []
        for h, q in Q.items(): ss.append(dict(input=t, output=mete(q, 'VEC4'), interpolation='LINEAR')); cs.append(dict(sampler=len(ss) - 1, target=dict(node=hs.index(h), path='rotation')))
        ss.append(dict(input=t, output=mete(P, 'VEC3'), interpolation='LINEAR')); cs.append(dict(sampler=len(ss) - 1, target=dict(node=0, path='translation')))
        an.append(dict(name=k, samplers=ss, channels=cs, extras=dict(bucle=bool(clips[k][1]))))
    j = json.dumps(dict(asset=dict(version='2.0', generator='Hierro y Ceniza, clips'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(name='raiz', **(dict(children=list(range(1, len(hs)))) if len(hs) > 1 else {}))] + [dict(name=h) for h in hs[1:]], animations=an, accessors=acc, bufferViews=vistas, buffers=[dict(byteLength=len(b))])).encode()
    j += b' ' * (-len(j) % 4)
    with open(ruta, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(b)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(b), 0x004E4942) + b)


if __name__ == '__main__':
    d = sys.argv[1] if len(sys.argv) > 1 else os.path.join('public', 'miniaturas', 'clips')
    os.makedirs(d, exist_ok=True)
    for n, f in FAMILIAS.items(): escribir(os.path.join(d, f'{n}.glb'), f()); print(n, os.path.getsize(os.path.join(d, f'{n}.glb')) // 1024, 'KB')
