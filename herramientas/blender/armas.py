"""Armería. Las de fuego apuntan a -Y con el puño en el origen; las de filo suben por +Z desde la mano."""
import math
from taller import *

# ── armas de fuego ──


def _culata(o, l=0.2, s=NEGRO, z=0.0):
    o.caja(0.035, l, 0.075, s, en(0, 0.06 + l / 2, z + 0.02, rx=-6), r=0.012, t=(1, 1))
    o.caja(0.045, 0.03, 0.12, NEGRO, en(0, 0.06 + l, z + 0.005), r=0.012)


def _puno(o):
    o.caja(0.036, 0.05, 0.12, NEGRO, en(0, 0.015, -0.055, rx=14), r=0.014)
    o.aro(0.032, 0.006, METAL, en(0, -0.055, -0.03, ry=90), n=12, k=5)


def _mira(o, y=-0.1, z=0.1, l=0.16, r=0.024):
    o.torno([(r * 1.25, 0), (r * 1.25, 0.03), (r, 0.045), (r, l - 0.045), (r * 1.4, l - 0.02), (r * 1.4, l)], NEGRO, 12, en(0, y + l / 2, z, rx=90))
    o.bola(r * 1.15, r * 1.15, 0.008, CRISTAL, en(0, y - l / 2 - 0.001, z, rx=90), n=10)
    for q in (-0.3, 0.3):
        o.caja(0.018, 0.022, 0.04, METAL, en(0, y + q * l, z - 0.028), r=0.004)


def _canon(o, y0, l, r, z=0.02, boca=True, s=METAL):
    P = [(r, 0), (r, l)]
    if boca:
        P = [(r, 0), (r, l * 0.78), (r * 1.55, l * 0.8), (r * 1.55, l * 0.97), (r * 1.3, l), (r * 0.7, l), (r * 0.6, l - 0.02)]
    o.torno(P, s, 12, en(0, y0, z, rx=90))


def rifle(o, l=1.0):
    """Fusil de línea: cajón estrecho, cargador curvo y bayoneta corta."""
    o.caja(0.052, 0.34 * l, 0.085, METAL, en(0, -0.09, 0.02), r=0.012)
    o.caja(0.058, 0.2 * l, 0.06, PLACA, en(0, -0.3 * l, 0.015), r=0.014)
    for i in range(4):
        o.caja(0.064, 0.012, 0.03, NEGRO, en(0, -0.24 * l - i * 0.035, 0.02), r=0.003)
    _canon(o, -0.36 * l, 0.26 * l, 0.013)
    o.loft([(0, -0.1, 0), (0, -0.115, -0.08), (0, -0.15, -0.15)], [(0.02, 0.035)] * 3, NEGRO, n=8, e=5)
    _culata(o); _puno(o)
    o.caja(0.016, 0.1, 0.02, NEGRO, en(0, -0.07, 0.075), r=0.004)


def bolter(o, l=1.0):
    """Arma pesada de mano: bloque macizo con cargador recto."""
    o.caja(0.085, 0.36 * l, 0.14, METAL, en(0, -0.1, 0.03), r=0.02)
    o.caja(0.094, 0.2 * l, 0.075, LIBREA, en(0, -0.15, 0.055), r=0.016)
    o.caja(0.07, 0.16 * l, 0.095, METAL, en(0, -0.34 * l, 0.03), r=0.016)
    _canon(o, -0.38 * l, 0.17, 0.027, 0.035)
    o.loft([(0, -0.14, -0.02), (0, -0.155, -0.12), (0, -0.19, -0.2)], [(0.03, 0.045)] * 3, NEGRO, n=10, e=5)
    _puno(o)
    o.caja(0.06, 0.12, 0.1, NEGRO, en(0, 0.13, 0.02), r=0.018)
    for i in range(3):
        o.caja(0.1, 0.014, 0.03, ORO, en(0, -0.06 - i * 0.04, 0.062), r=0.003)
    o.remaches([(-0.048, -0.02, 0), (-0.048, -0.24, 0), (-0.048, -0.02, 0.07)], 0.009, ORO, (-1, 0, 0))
    o.caja(0.024, 0.1, 0.03, NEGRO, en(0, -0.1, 0.115), r=0.006)


def carabina(o):
    with o.grupo(en(k=(1, 0.8, 1))):
        bolter(o)
    _mira(o, -0.06, 0.145, 0.15, 0.026)


def francotirador(o):
    o.caja(0.055, 0.42, 0.085, METAL, en(0, -0.12, 0.02), r=0.014)
    o.caja(0.06, 0.26, 0.05, PLACA, en(0, -0.42, 0.01), r=0.014)
    _canon(o, -0.5, 0.62, 0.016)
    for i in range(5):
        o.aro(0.02, 0.006, NEGRO, en(0, -0.62 - i * 0.05, 0.02, rx=90), n=10, k=5)
    _mira(o, -0.1, 0.125, 0.26, 0.032)
    o.caja(0.034, 0.05, 0.1, NEGRO, en(0, -0.14, -0.06), r=0.008)
    _culata(o, 0.26, PLACA); _puno(o)
    for s in (-1, 1):
        o.tubo([(0, -0.6, 0), (s * 0.07, -0.64, -0.17)], 0.008, METAL, 6)


def escopeta(o):
    o.caja(0.06, 0.24, 0.09, METAL, en(0, -0.06, 0.02), r=0.014)
    _canon(o, -0.16, 0.36, 0.024, 0.045, False)
    _canon(o, -0.16, 0.3, 0.02, -0.005, False)
    o.caja(0.066, 0.13, 0.06, CUERO, en(0, -0.32, -0.005), r=0.02)
    for i in range(4):
        o.torno([(0.013, 0), (0.013, 0.05)], TELA2 if i % 2 else ORO, 8, en(-0.042, -0.0 - i * 0.03, -0.005))
    _culata(o, 0.18, CUERO); _puno(o)


def plasma(o, l=1.0):
    o.caja(0.07, 0.3 * l, 0.12, METAL, en(0, -0.07, 0.03), r=0.02)
    o.torno([(0.05, 0), (0.05, 0.3 * l)], NEGRO, 14, en(0, -0.16, 0.055, rx=90))
    for i in range(5):
        o.aro(0.052, 0.013, LUZ, en(0, -0.2 - i * 0.052 * l, 0.055, rx=90), n=16, k=6)
    o.torno([(0.032, 0), (0.05, 0.05), (0.05, 0.09), (0.03, 0.1), (0.02, 0.08)], ORO, 14, en(0, -0.45 * l, 0.055, rx=90))
    o.bola(0.045, 0.06, 0.045, LUZ, en(0, 0.02, 0.125), n=12)
    o.aro(0.05, 0.01, ORO, en(0, 0.02, 0.125, rx=90), n=14, k=5)
    o.tubo([(0.04, 0.06, 0.03), (0.09, -0.02, 0.0), (0.05, -0.18, 0.02)], 0.012, NEGRO, 7)
    _puno(o)
    if l > 0.8:
        _culata(o, 0.16)


def fusion(o, l=1.0):
    o.caja(0.085, 0.26 * l, 0.11, METAL, en(0, -0.06, 0.03), r=0.02)
    o.torno([(0.05, 0), (0.05, 0.2 * l), (0.062, 0.21 * l), (0.062, 0.3 * l), (0.045, 0.31 * l), (0.04, 0.26 * l)], METAL, 14, en(0, -0.17 * l, 0.035, rx=90))
    for i in range(4):
        o.aro(0.056, 0.008, LIBREA if i % 2 else NEGRO, en(0, -0.22 * l - i * 0.035, 0.035, rx=90), n=14, k=5)
    o.bola(0.036, 0.036, 0.01, LUZ, en(0, -0.455 * l, 0.035, rx=90), n=12)
    for s in (-1, 1):
        o.torno([(0.022, 0), (0.026, 0.02), (0.026, 0.14), (0.015, 0.16)], ORO, 10, en(s * 0.045, 0.06, 0.07, rx=90))
    _puno(o)
    if l > 0.8:
        _culata(o, 0.15)


def lanzallamas(o, l=1.0):
    o.caja(0.06, 0.28 * l, 0.085, METAL, en(0, -0.08, 0.02), r=0.014)
    o.torno([(0.025, 0), (0.025, 0.3 * l), (0.045, 0.32 * l), (0.055, 0.4 * l), (0.04, 0.41 * l), (0.03, 0.36 * l)], NEGRO, 12, en(0, -0.2 * l, 0.03, rx=90))
    o.torno([(0.008, 0), (0.008, 0.26 * l)], ORO, 7, en(0, -0.3 * l, -0.03, rx=90))
    o.bola(0.016, 0.03, 0.02, LUZ, en(0, -0.58 * l, -0.015), n=8)
    o.torno([(0.02, 0), (0.05, 0.015), (0.055, 0.04), (0.055, 0.16), (0.045, 0.19), (0.015, 0.2)], LIBREA, 14, en(0, -0.17, -0.19 * l))
    o.tubo([(0, -0.16, -0.02), (0.06, -0.12, -0.05), (0.05, -0.17, -0.1)], 0.01, NEGRO, 6)
    _puno(o)
    if l > 0.8:
        _culata(o, 0.15)


def lanzagranadas(o):
    o.caja(0.06, 0.26, 0.08, METAL, en(0, -0.05, 0.02), r=0.014)
    o.torno([(0.075, 0), (0.08, 0.01), (0.08, 0.1), (0.075, 0.11)], LIBREA, 16, en(0, -0.15, 0.0, rx=90))
    for i in range(6):
        a = i * math.pi / 3
        o.torno([(0.02, 0), (0.02, 0.012)], NEGRO, 8, en(math.cos(a) * 0.05, -0.256, math.sin(a) * 0.05, rx=90))
    _canon(o, -0.26, 0.24, 0.036, 0.045)
    _culata(o); _puno(o)


def pesado(o):
    """Arma pesada de cadera con cinta de munición y escudo térmico."""
    o.caja(0.13, 0.42, 0.18, METAL, en(0, -0.06, 0.03), r=0.025)
    o.caja(0.14, 0.22, 0.09, LIBREA, en(0, -0.02, 0.08), r=0.02)
    o.torno([(0.055, 0), (0.055, 0.34), (0.045, 0.36)], METAL, 14, en(0, -0.26, 0.04, rx=90))
    for i in range(6):
        o.aro(0.058, 0.01, NEGRO, en(0, -0.3 - i * 0.05, 0.04, rx=90), n=14, k=5)
    _canon(o, -0.58, 0.2, 0.04, 0.04)
    o.tubo([(0, 0.05, 0.11), (0, 0.04, 0.2), (0, -0.14, 0.2), (0, -0.15, 0.11)], 0.016, NEGRO, 7)
    o.caja(0.13, 0.17, 0.15, NEGRO, en(0.1, 0.02, -0.11), r=0.02)
    o.caja(0.135, 0.06, 0.155, ORO, en(0.1, 0.02, -0.11), r=0.01)
    for i in range(8):
        q = i / 7
        o.torno([(0.012, 0), (0.012, 0.05), (0.004, 0.07)], ORO, 7, en(0.1 - q * 0.05, -0.02 - 0.06 * math.sin(q * 3), -0.03 + q * 0.06, ry=-90))
    _puno(o)


def rotativo(o):
    o.caja(0.13, 0.3, 0.17, METAL, en(0, 0.0, 0.03), r=0.03)
    o.torno([(0.08, 0), (0.085, 0.02), (0.085, 0.09), (0.07, 0.11)], LIBREA, 16, en(0, -0.14, 0.03, rx=90))
    for i in range(6):
        a = i * math.pi / 3
        o.torno([(0.017, 0), (0.017, 0.44)], METAL, 8, en(math.cos(a) * 0.05, -0.24, 0.03 + math.sin(a) * 0.05, rx=90))
    for q in (0.16, 0.38):
        o.torno([(0.074, 0), (0.074, 0.03)], NEGRO, 16, en(0, -0.24 - q, 0.03, rx=90))
    o.tubo([(0, 0.06, 0.1), (0, 0.04, 0.2), (0, -0.1, 0.2), (0, -0.12, 0.1)], 0.016, NEGRO, 7)
    o.tubo([(0.07, 0.05, 0.02), (0.18, 0.1, -0.1), (0.14, 0.3, 0.0)], 0.03, ORO, 8)
    _puno(o)


def misiles(o):
    """Tubo al hombro."""
    o.torno([(0.075, 0), (0.085, 0.01), (0.085, 0.06), (0.068, 0.08), (0.068, 0.74), (0.08, 0.76), (0.09, 0.86), (0.07, 0.86), (0.06, 0.8)], PLACA, 16, en(0, 0.42, 0.14, rx=90))
    for y in (0.24, -0.1, -0.28):
        o.torno([(0.074, 0), (0.074, 0.03)], LIBREA, 16, en(0, y, 0.14, rx=90))
    o.torno([(0.001, 0), (0.03, 0.05), (0.045, 0.12), (0.045, 0.2)], TELA2, 12, en(0, -0.5, 0.14, rx=-90))
    _mira(o, -0.12, 0.25, 0.14, 0.026)
    o.caja(0.05, 0.14, 0.06, NEGRO, en(0, -0.02, 0.05), r=0.014)
    _puno(o)


def pistola(o):
    o.caja(0.045, 0.2, 0.065, METAL, en(0, -0.07, 0.03), r=0.012)
    o.caja(0.05, 0.11, 0.03, LIBREA, en(0, -0.06, 0.055), r=0.008)
    _canon(o, -0.16, 0.09, 0.016, 0.035)
    _puno(o)


def pistolon(o):
    o.caja(0.075, 0.24, 0.1, METAL, en(0, -0.08, 0.035), r=0.016)
    o.caja(0.084, 0.13, 0.05, LIBREA, en(0, -0.07, 0.06), r=0.012)
    _canon(o, -0.19, 0.11, 0.026, 0.04)
    o.caja(0.045, 0.055, 0.1, NEGRO, en(0, -0.1, -0.05), r=0.01)
    _puno(o)


def pistola_plasma(o):
    with o.grupo(en(k=(0.85, 0.66, 0.85))):
        plasma(o, 0.75)


def pistola_fuego(o):
    with o.grupo(en(k=(0.9, 0.75, 0.85))):
        lanzallamas(o, 0.75)


def shuriken(o):
    """Arma élfica: curvas de concha y disco de munición."""
    o.loft([(0, 0.2, -0.02), (0, 0.06, 0.03), (0, -0.14, 0.05), (0, -0.34, 0.03), (0, -0.46, 0.0)], [(0.012, 0.03), (0.035, 0.05), (0.045, 0.055), (0.035, 0.03), (0.008, 0.012)], PLACA, n=12, suave=4, arriba=(0, 0, 1))
    o.loft([(0, 0.02, -0.02), (0, -0.16, -0.01), (0, -0.4, -0.05)], [(0.02, 0.02), (0.028, 0.02), (0.008, 0.008)], METAL, n=10, suave=4, arriba=(0, 0, 1))
    o.torno([(0.07, 0), (0.085, 0.012), (0.085, 0.026), (0.07, 0.038)], ORO, 18, en(0, -0.11, 0.07))
    o.bola(0.03, 0.03, 0.02, LUZ, en(0, -0.11, 0.108), n=12)
    _puno(o)


def cristal(o):
    """Fusil de astillas: hojas largas y depósito de cristal."""
    o.loft([(0, 0.24, 0), (0, 0.05, 0.03), (0, -0.2, 0.03), (0, -0.62, 0.02)], [(0.01, 0.05), (0.03, 0.045), (0.028, 0.035), (0.006, 0.008)], METAL, n=10, e=1.5, suave=4, arriba=(0, 0, 1))
    o.perfil([(-0.02, 0), (0.2, 0.0), (0.42, 0.05), (0.2, 0.06), (-0.02, 0.05)], 0.014, HOJA, en(0, -0.2, -0.06, rz=-90))
    o.bola(0.022, 0.09, 0.03, LUZ, en(0, -0.08, 0.075), n=12)
    for i in range(3):
        o.perfil([(0, 0), (0.05, 0.0), (-0.03, 0.1)], 0.012, HOJA, en(0, 0.0 - i * 0.07, 0.07, rz=-90))
    _puno(o)


def gauss(o):
    """Bláster de la necrópolis: varilla de energía entre dos hojas."""
    o.caja(0.07, 0.24, 0.1, METAL, en(0, -0.02, 0.02), r=0.014)
    o.torno([(0.022, 0), (0.022, 0.52)], LUZ, 10, en(0, -0.12, 0.04, rx=90))
    for s in (-1, 1):
        o.perfil([(0, -0.05), (0.5, -0.02), (0.62, 0.05), (0.5, 0.045), (0, 0.06)], 0.018, METAL, en(s * 0.045, -0.1, 0.02, rz=-90))
    for i in range(5):
        o.aro(0.034, 0.008, ORO, en(0, -0.18 - i * 0.085, 0.04, rx=90), n=12, k=5)
    o.perfil([(0, 0), (0.18, -0.08), (0.26, -0.06), (0.12, 0.05)], 0.02, HOJA, en(0, -0.4, -0.06, rz=-90))
    o.caja(0.05, 0.12, 0.05, NEGRO, en(0, 0.16, 0.0), r=0.012)
    _puno(o)


def induccion(o, l=1.0):
    """Carabina limpia de la casta: prisma largo con aceleradores."""
    o.caja(0.065, 0.52 * l, 0.1, PLACA, en(0, -0.16 * l, 0.03), r=0.022)
    o.caja(0.05, 0.3 * l, 0.06, NEGRO, en(0, -0.34 * l, 0.02), r=0.014)
    o.torno([(0.026, 0), (0.026, 0.16 * l), (0.034, 0.17 * l), (0.034, 0.21 * l), (0.02, 0.21 * l)], METAL, 12, en(0, -0.46 * l, 0.03, rx=90))
    o.caja(0.068, 0.05, 0.03, LUZ, en(0, -0.2 * l, 0.045), r=0.008)
    o.caja(0.04, 0.12, 0.05, LIBREA, en(0, 0.02, 0.1), r=0.012)
    o.caja(0.045, 0.1, 0.06, NEGRO, en(0, 0.13, 0.0), r=0.016)
    _puno(o)


def dakka(o, l=1.0):
    """Chatarra que dispara: tres cañones de distinto grosor y chapas torcidas."""
    o.caja(0.13, 0.32 * l, 0.18, METAL, en(0, -0.05, 0.02, rz=2), r=0.014)
    o.caja(0.15, 0.18, 0.1, LIBREA, en(0, -0.03, 0.08, ry=4, rz=-3), r=0.012)
    for x, z, r, k in ((0, 0.05, 0.04, 0.34), (0.05, -0.02, 0.026, 0.28), (-0.05, -0.02, 0.022, 0.38)):
        o.torno([(r, 0), (r, k * l), (r * 1.4, k * l), (r * 1.4, (k + 0.05) * l), (r * 0.8, (k + 0.05) * l), (r * 0.7, k * l)], METAL, 10, en(x, -0.19 * l, z, rx=90))
    o.torno([(0.09, 0), (0.1, 0.01), (0.1, 0.07), (0.09, 0.08)], ORO, 14, en(0.05, -0.08, -0.13, ry=90))
    o.remaches([(-0.078, 0.02, 0.1), (-0.078, -0.08, 0.06), (-0.078, 0.0, 0.05)], 0.014, ORO, (-1, 0, 0))
    o.perfil([(0, 0), (0.1, 0.02), (0.05, 0.05), (0.14, 0.09), (0, 0.06)], 0.02, HOJA, en(0, -0.36 * l, 0.1, rz=-90))
    _puno(o)


def piztola(o):
    with o.grupo(en(k=(0.8, 0.66, 0.8))):
        dakka(o, 0.9)


def kobetes(o):
    o.torno([(0.085, 0), (0.095, 0.02), (0.085, 0.05), (0.08, 0.6), (0.1, 0.63), (0.1, 0.68), (0.08, 0.66)], METAL, 14, en(0, 0.3, 0.14, rx=90))
    o.torno([(0.001, 0), (0.05, 0.06), (0.075, 0.16), (0.075, 0.24)], LIBREA, 12, en(0, -0.56, 0.14, rx=-90))
    for i in range(3):
        o.perfil([(0, 0), (0.07, 0.03), (0.04, 0.07), (0, 0.08)], 0.012, HOJA, en(0, 0, 0.14, ry=i * 120) @ en(0.08, 0.3, 0))
    o.caja(0.11, 0.1, 0.12, LIBREA, en(0, 0.02, 0.06, ry=5), r=0.012)
    _puno(o)


def arco(o):
    """Arco acelerador, en vertical ante la mano."""
    o.tubo([(0, 0.16, 0.56), (0, -0.02, 0.44), (0, -0.07, 0.14), (0, -0.04, 0), (0, -0.07, -0.14), (0, -0.02, -0.44), (0, 0.16, -0.56)], [0.006, 0.014, 0.022, 0.018, 0.022, 0.014, 0.006], CUERO, 8, 5)
    for s in (-1, 1):
        o.torno([(0.035, 0), (0.035, 0.02)], METAL, 12, en(-0.01, -0.02, s * 0.42, ry=90))
        o.tubo([(0, 0.16, s * 0.56), (0, 0.3, 0)], 0.004, PAPEL, 5)
    o.tubo([(0, 0.3, 0), (0, -0.3, 0)], 0.007, HUESO, 6)
    o.perfil([(0, -0.03), (0.09, 0), (0, 0.03)], 0.01, HOJA, en(0, -0.3, 0, rz=-90))


def ballesta(o):
    o.caja(0.06, 0.4, 0.07, CUERO, en(0, -0.1, 0.01), r=0.014)
    o.tubo([(-0.24, -0.14, 0.05), (-0.12, -0.26, 0.05), (0, -0.3, 0.05), (0.12, -0.26, 0.05), (0.24, -0.14, 0.05)], [0.008, 0.016, 0.02, 0.016, 0.008], ORO, 8)
    for s in (-1, 1):
        o.tubo([(s * 0.24, -0.14, 0.05), (0, 0.0, 0.055)], 0.004, PAPEL, 5)
    for x in (-0.022, 0, 0.022):
        o.tubo([(x, 0.0, 0.06), (x, -0.38, 0.06)], 0.008, HOJA, 6)
    o.caja(0.08, 0.1, 0.09, METAL, en(0, 0.03, 0.05), r=0.014)
    _culata(o, 0.14, CUERO); _puno(o)


def gran_canon(o):
    """Cañón de energía para los grandes: dos raíles y condensadores."""
    o.caja(0.15, 0.36, 0.17, METAL, en(0, 0, 0.03), r=0.03)
    for s in (-1, 1):
        o.caja(0.035, 0.52, 0.11, PLACA, en(s * 0.06, -0.42, 0.03), r=0.014, t=(1, 1))
    o.torno([(0.03, 0), (0.03, 0.46)], LUZ, 12, en(0, -0.16, 0.03, rx=90))
    for i in range(4):
        o.torno([(0.024, 0), (0.03, 0.01), (0.03, 0.07), (0.02, 0.085)], ORO, 10, en(-0.05 + (i % 2) * 0.1, 0.03 + (i // 2) * 0.08, 0.11))
    o.tubo([(0.07, 0.1, 0.0), (0.18, 0.14, -0.08), (0.12, 0.28, 0.02)], 0.022, NEGRO, 8)
    _puno(o)

# ── cuerpo a cuerpo ──


def _mango(o, l=0.2, s=CUERO, r=0.018):
    o.torno([(r, 0), (r, l)], s, 9, en(0, 0, -l / 2))
    for i in range(4):
        o.aro(r * 1.05, 0.004, NEGRO, en(0, 0, -l / 2 + (i + 0.5) * l / 4), n=10, k=4)
    o.bola(r * 1.6, r * 1.6, r * 1.3, ORO, en(0, 0, -l / 2 - 0.01), n=10)


def espada(o, l=0.72, a=0.042):
    _mango(o)
    o.caja(0.05, 0.2, 0.035, ORO, en(0, 0, 0.11), r=0.012)
    o.bola(0.024, 0.03, 0.03, LUZ, en(0, 0, 0.115), n=10)
    o.perfil([(-a, 0.12), (a, 0.12), (a * 0.86, 0.12 + l * 0.8), (0, 0.14 + l), (-a * 0.86, 0.12 + l * 0.8)], 0.026, HOJA, en(rz=90), b=0.011)
    o.perfil([(-a * 0.25, 0.13), (a * 0.25, 0.13), (a * 0.12, 0.12 + l * 0.74), (-a * 0.12, 0.12 + l * 0.74)], 0.032, LUZ, en(rz=90), b=0.004)


def sable(o, l=0.7):
    """Hoja curva, élfica o de duelista."""
    _mango(o, 0.18, NEGRO)
    o.aro(0.05, 0.008, ORO, en(0, -0.03, 0.02, ry=90), n=14, k=6)
    c = lambda t: -0.10 * math.sin(t * 1.5)
    f = [(c(t) - 0.032 * (1 - t ** 3), 0.1 + t * l) for t in np.linspace(0, 1, 9)]
    d = [(c(t) + 0.02 * (1 - t ** 2), 0.1 + t * l) for t in np.linspace(0.96, 0, 8)]
    o.perfil(f + d, 0.02, HOJA, en(rz=90), b=0.008)


def sierra(o, l=0.66, a=0.06):
    """Espada sierra: carenado, cadena y dientes."""
    _mango(o, 0.2, NEGRO)
    o.caja(0.07, 0.17, 0.12, LIBREA, en(0, 0, 0.16), r=0.02)
    o.perfil([(-a, 0.2), (a, 0.2), (a, 0.2 + l * 0.9), (a * 0.4, 0.2 + l), (-a * 0.6, 0.2 + l), (-a, 0.2 + l * 0.9)], 0.042, METAL, en(rz=90), b=0.01)
    o.perfil([(-a * 0.55, 0.24), (a * 0.5, 0.24), (a * 0.5, 0.2 + l * 0.82), (-a * 0.55, 0.2 + l * 0.82)], 0.056, LIBREA, en(rz=90), b=0.008)
    n = 11 if o.fino else 7
    for i in range(n):
        z = 0.22 + i / n * l * 0.9
        for s in (-1, 1):
            o.perfil([(s * a * 0.95, z), (s * (a + 0.035), z + 0.018 * s + 0.014), (s * a * 0.95, z + 0.04)], 0.018, HOJA, en(rz=90), b=0.003)
    for q in (0.34, 0.5, 0.66):
        o.torno([(0.016, 0), (0.016, 0.07)], ORO, 8, en(-0.035, 0, 0.2 + q * l, ry=90))


def eviscerador(o):
    with o.grupo(en(k=(1.15, 1.25, 1.3))):
        sierra(o, 0.8, 0.075)
    o.tubo([(0, 0, -0.1), (0, 0, -0.34)], 0.022, CUERO, 8)


def cuchillo(o, l=0.26):
    _mango(o, 0.13)
    o.caja(0.03, 0.09, 0.02, METAL, en(0, 0, 0.07), r=0.006)
    o.perfil([(-0.025, 0.08), (0.025, 0.08), (0.03, 0.08 + l * 0.6), (-0.01, 0.08 + l)], 0.016, HOJA, en(rz=-90), b=0.007)


def espadon(o):
    with o.grupo(en(k=(1.2, 1.2, 1.25))):
        espada(o, 0.95, 0.055)
    o.tubo([(0, 0, -0.1), (0, 0, -0.3)], 0.022, CUERO, 8)
    o.bola(0.035, 0.035, 0.035, ORO, en(0, 0, -0.32), n=10)


def _asta(o, abajo, arriba_, r=0.018, s=CUERO):
    o.tubo([(0, 0, -abajo), (0, 0, arriba_)], r, s, 9)
    o.torno([(r * 1.3, 0), (r * 1.5, 0.02), (r * 1.3, 0.05)], METAL, 9, en(0, 0, -abajo))


def hacha(o, l=0.5, k=1.0, doble=False):
    _asta(o, 0.14, l)
    for s in ((-1, 1) if doble else (-1,)):
        o.perfil([(s * 0.0, l - 0.16 * k), (s * 0.06 * k, l - 0.12 * k), (s * 0.19 * k, l - 0.24 * k), (s * 0.235 * k, l - 0.08 * k), (s * 0.2 * k, l + 0.09 * k), (s * 0.06 * k, l - 0.01), (0, l + 0.02)], 0.036, HOJA, en(rz=90), b=0.014)
    if not doble:
        o.perfil([(0.0, l - 0.1), (0.12 * k, l - 0.05), (0.0, l - 0.02)], 0.03, METAL, en(rz=90))
    o.caja(0.05, 0.06, 0.2 * k, METAL, en(0, 0, l - 0.06), r=0.012)


def hacha_grande(o):
    with o.grupo(en(k=1.05)):
        _asta(o, 0.45, 0.62, 0.022)
        hacha(o, 0.62, 1.25, True)


def hacha_sierra(o):
    _asta(o, 0.45, 0.55, 0.022, NEGRO)
    with o.grupo(en(0, -0.02, 0.2, k=(1.2, 1.4, 0.72))):
        sierra(o, 0.6, 0.085)


def martillo(o, k=1.0, l=0.52):
    _asta(o, 0.3, l, 0.022)
    o.caja(0.15 * k, 0.32 * k, 0.17 * k, METAL, en(0, 0, l), r=0.025)
    for s in (-1, 1):
        o.caja(0.18 * k, 0.07 * k, 0.2 * k, PLACA, en(0, s * 0.16 * k, l), r=0.02)
        o.caja(0.11 * k, 0.012, 0.11 * k, LUZ, en(0, s * 0.2 * k, l), r=0.004)
    o.torno([(0.05 * k, 0), (0.03 * k, 0.05), (0.001, 0.1)], ORO, 10, en(0, 0, l + 0.08 * k))


def maza(o, l=0.42):
    _asta(o, 0.14, l, 0.019, NEGRO)
    o.bola(0.07, 0.07, 0.085, METAL, en(0, 0, l + 0.03), n=14)
    for i in range(6):
        o.perfil([(0.05, l - 0.07), (0.125, l - 0.01), (0.125, l + 0.06), (0.05, l + 0.12)], 0.022, ORO, en(rz=i * 60), b=0.006)
    o.bola(0.03, 0.03, 0.05, LUZ, en(0, 0, l + 0.13), n=10)


def porra(o):
    _asta(o, 0.1, 0.42, 0.02, NEGRO)
    o.torno([(0.032, 0), (0.036, 0.02), (0.036, 0.2), (0.03, 0.22)], METAL, 12, en(0, 0, 0.22))
    for i in range(4):
        o.aro(0.037, 0.007, LUZ, en(0, 0, 0.25 + i * 0.05), n=12, k=5)


def garrote(o):
    o.tubo([(0, 0, -0.12), (0, 0, 0.2), (0, 0.0, 0.55)], [0.02, 0.03, 0.065], CUERO, 9)
    for i in range(10):
        a = i * 2.4
        o.torno([(0.013, 0), (0.0015, 0.06)], METAL, 6, en(0, 0, 0.3 + i * 0.027) @ en(rz=math.degrees(a)) @ en(0.045, 0, 0, ry=90))


def lanza(o, l=0.85):
    _asta(o, 0.72, l, 0.017)
    o.perfil([(-0.045, l), (0, l - 0.05), (0.045, l), (0.03, l + 0.16), (0, l + 0.3), (-0.03, l + 0.16)], 0.022, HOJA, en(rz=90), b=0.009)
    o.torno([(0.03, 0), (0.035, 0.03), (0.022, 0.08)], ORO, 10, en(0, 0, l - 0.08))


def archa(o):
    _asta(o, 0.7, 0.6, 0.019, NEGRO)
    o.perfil([(0.03, 0.5), (-0.1, 0.62), (-0.13, 0.85), (-0.03, 1.12), (0.0, 0.9), (0.03, 0.75)], 0.03, HOJA, en(rz=90), b=0.012)
    o.caja(0.06, 0.07, 0.1, LIBREA, en(0, 0, 0.55), r=0.014)


def baculo(o, tipo='rueda'):
    l = 0.78
    _asta(o, 0.8, l, 0.019, ORO if tipo == 'aguila' else NEGRO)
    if tipo == 'rueda':
        o.aro(0.11, 0.018, ORO, en(0, 0, l + 0.12, rx=90), n=24)
        for i in range(8):
            o.perfil([(0.11, -0.02), (0.165, 0), (0.11, 0.02)], 0.022, ORO, en(0, 0, l + 0.12, ry=i * 45))
        o.bola(0.05, 0.05, 0.05, LUZ, en(0, 0, l + 0.12), n=12)
    elif tipo == 'cuernos':
        for s in (-1, 1):
            o.tubo([(0, 0, l), (s * 0.12, 0, l + 0.06), (s * 0.15, 0, l + 0.2), (s * 0.06, 0, l + 0.3)], [0.03, 0.03, 0.02, 0.004], HUESO, 9)
        o.bola(0.05, 0.05, 0.06, LUZ, en(0, 0, l + 0.14), n=12)
    elif tipo == 'luna':
        o.aro(0.13, 0.02, HOJA, en(0, 0, l + 0.14, rx=90) @ en(rz=120), n=26, arco=300)
        o.bola(0.035, 0.035, 0.07, LUZ, en(0, 0, l + 0.14), n=8, e=1.4)
    elif tipo == 'craneo':
        craneo(o, en(0, 0, l + 0.08, k=0.95), HUESO)
        o.aro(0.14, 0.01, ORO, en(0, 0.03, l + 0.1, rx=90), n=24)
    elif tipo == 'totem':
        craneo(o, en(0, 0, l + 0.06, k=0.9), HUESO)
        for i in range(5):
            o.loft([(0, 0, 0), (0, 0, 0.14), (0, 0, 0.28)], [(0.008, 0.004), (0.03, 0.006), (0.002, 0.002)], TELA2, n=6, m=en(0, 0.02, l + 0.1, ry=-50 + i * 25))
    elif tipo == 'orbe':
        for i in range(3):
            o.tubo([(0, 0, l - 0.04), (0.09, 0, l + 0.08), (0.03, 0, l + 0.24)], [0.014, 0.012, 0.003], METAL, 7, 5, en(rz=i * 120))
        o.bola(0.055, 0.055, 0.055, LUZ, en(0, 0, l + 0.1), n=14)
    elif tipo == 'engranaje':
        o.aro(0.09, 0.024, METAL, en(0, 0, l + 0.1, rx=90), n=20)
        for i in range(10):
            o.caja(0.035, 0.035, 0.04, METAL, en(0, 0, l + 0.1, ry=i * 36) @ en(0.12), r=0.006)
        o.perfil([(0.1, l + 0.02), (0.28, l - 0.04), (0.3, l + 0.1), (0.1, l + 0.18)], 0.03, HOJA, b=0.012)


def latigo(o):
    _mango(o, 0.18)
    o.tubo([(0, 0, 0.08), (0, -0.1, 0.3), (0.06, -0.34, 0.34), (0.1, -0.5, 0.12), (0.02, -0.62, -0.1), (-0.1, -0.56, -0.2), (-0.14, -0.7, -0.1)], [0.018, 0.016, 0.014, 0.012, 0.01, 0.008, 0.003], NEGRO, 7, 6)


def mayal(o):
    _asta(o, 0.14, 0.3, 0.02)
    for x, y, z in ((0.1, -0.16, 0.36), (-0.06, -0.22, 0.24), (0.02, -0.1, 0.1)):
        o.tubo([(0, 0, 0.3), (x * 0.5, y * 0.5, 0.42), (x, y, z)], 0.009, METAL, 6)
        o.bola(0.05, 0.05, 0.05, METAL, en(x, y, z), n=10)
        for i in range(6):
            o.torno([(0.012, 0), (0.001, 0.04)], HUESO, 5, en(x, y, z, rx=i * 60, ry=i * 97) @ en(0, 0, 0.045))


def puno_energia(o):
    """Guantelete sobredimensionado. Sustituye a la mano; los dedos van hacia +Z."""
    o.caja(0.2, 0.2, 0.2, PLACA, en(0, 0, 0.02), r=0.045, t=(1.1, 1.1))
    o.torno([(0.085, -0.02), (0.11, 0.0), (0.11, 0.06), (0.095, 0.08)], ORO, 16, en(0, 0, -0.13))
    for i in range(4):
        x = -0.078 + i * 0.052
        o.caja(0.046, 0.06, 0.1, METAL, en(x, -0.05, 0.17, rx=-18), r=0.014)
        o.caja(0.042, 0.055, 0.09, PLACA, en(x, -0.105, 0.22, rx=-75), r=0.014)
    o.caja(0.055, 0.06, 0.12, METAL, en(0.12, -0.05, 0.08, ry=30), r=0.016)
    for x in (-0.06, 0, 0.06):
        o.torno([(0.014, 0), (0.014, 0.1)], LUZ, 8, en(x, 0.105, -0.04))


def garras(o, n=4, l=0.42):
    """Cuchillas largas que nacen del dorso de la mano."""
    o.caja(0.17, 0.13, 0.14, METAL, en(0, 0, 0), r=0.03)
    for i in range(n):
        x = (i - (n - 1) / 2) * 0.048
        o.perfil([(-0.016, 0.05), (0.02, 0.05), (0.028, l * 0.6), (-0.02, l + 0.06), (-0.002, l * 0.6)], 0.014, HOJA, en(x, -0.02, 0, rz=-90, ry=x * 120), b=0.006)
    o.caja(0.18, 0.05, 0.05, LUZ, en(0, 0.06, 0.02), r=0.012)


def zarpa(o, l=0.2):
    """Garra natural."""
    o.bola(0.06, 0.05, 0.07, CARNE, n=12)
    for i in range(4):
        o.tubo([(-0.045 + i * 0.03, 0, 0.03), (-0.06 + i * 0.04, -0.04, 0.03 + l * 0.5), (-0.05 + i * 0.034, 0.02, 0.03 + l)], [0.02, 0.016, 0.002], HUESO, 7)


def tenaza(o):
    """Servogarra de tres dedos."""
    o.torno([(0.05, -0.08), (0.075, -0.04), (0.075, 0.03), (0.05, 0.06)], METAL, 14)
    for i in range(3):
        with o.grupo(en(rz=i * 120)):
            o.loft([(0.05, 0, 0.04), (0.13, 0, 0.1), (0.13, 0, 0.2), (0.05, 0, 0.3)], [(0.024, 0.024), (0.026, 0.024), (0.02, 0.02), (0.006, 0.006)], LIBREA, n=8, e=4)
    o.bola(0.03, 0.03, 0.03, LUZ, en(0, 0, 0.07), n=10)


def jeringa(o):
    o.torno([(0.035, 0), (0.04, 0.02), (0.04, 0.16), (0.03, 0.18)], CRISTAL, 12, en(0, 0, -0.02))
    o.torno([(0.032, 0), (0.032, 0.1)], LUZ, 12, en(0, 0, 0.0))
    o.tubo([(0, 0, 0.16), (0, 0, 0.34)], [0.008, 0.002], HOJA, 6)
    for z in (-0.03, 0.15):
        o.torno([(0.045, 0), (0.045, 0.02)], METAL, 12, en(0, 0, z))


def bomba(o):
    """Carga de demolición en la mano."""
    o.caja(0.2, 0.13, 0.2, NEGRO, en(0, 0, 0.05), r=0.025)
    for x in (-0.06, 0, 0.06):
        o.torno([(0.028, 0), (0.028, 0.22)], LIBREA, 10, en(x, -0.07, -0.05))
    o.caja(0.1, 0.04, 0.06, METAL, en(0, -0.1, 0.07), r=0.008)
    o.bola(0.016, 0.016, 0.016, LUZ, en(0.03, -0.125, 0.08), n=8)


def granada(o):
    o.bola(0.05, 0.05, 0.065, LIBREA, en(0, 0, 0.04), n=12)
    o.torno([(0.02, 0), (0.02, 0.04)], METAL, 8, en(0, 0, 0.09))
    o.aro(0.024, 0.005, ORO, en(0.02, 0, 0.14, rx=90), n=10, k=4)


def auspex(o):
    """Escáner de mano con pantalla."""
    o.caja(0.15, 0.04, 0.2, NEGRO, en(0, 0, 0.1), r=0.016)
    o.caja(0.11, 0.012, 0.1, LUZ, en(0, 0.022, 0.13), r=0.006)
    o.tubo([(0.05, 0, 0.2), (0.05, 0, 0.3)], 0.006, METAL, 5)
    o.aro(0.04, 0.006, ORO, en(-0.03, 0, 0.24, rx=90), n=12, k=5)


def libro(o):
    with o.grupo(en(0, 0, 0.1, rx=-25)):
        o.caja(0.24, 0.05, 0.26, TELA2, r=0.014)
        o.caja(0.22, 0.06, 0.235, PAPEL, en(0.008), r=0.006)
        o.caja(0.07, 0.066, 0.07, ORO, r=0.01)


def orbe(o):
    """Energía en la palma abierta: llama de lenguas retorcidas."""
    for i in range(7):
        a = i * 0.9
        r = 0.05 if i else 0
        h = 0.34 - 0.035 * i
        o.loft([(math.cos(a) * r, math.sin(a) * r, 0.03), (math.cos(a + 0.7) * (r + 0.05), math.sin(a + 0.7) * (r + 0.05), 0.03 + h * 0.4), (math.cos(a + 1.6) * (r + 0.02), math.sin(a + 1.6) * (r + 0.02), 0.03 + h * 0.75), (math.cos(a + 2.2) * r, math.sin(a + 2.2) * r, 0.03 + h)], [0.03, 0.04, 0.02, 0.002], LUZ, n=7, suave=3)


def antorcha(o):
    _asta(o, 0.3, 0.3, 0.018)
    o.torno([(0.03, 0), (0.09, 0.08), (0.095, 0.12), (0.075, 0.12)], ORO, 14, en(0, 0, 0.26))
    with o.grupo(en(0, 0, 0.32)):
        orbe(o)


def triskelion(o):
    o.aro(0.05, 0.016, ORO, en(rx=90), n=16)
    for i in range(3):
        o.perfil([(0.04, -0.03), (0.2, 0.02), (0.3, 0.12), (0.18, 0.09), (0.04, 0.05)], 0.02, HOJA, en(ry=i * 120), b=0.008)

# ── escudos (en el antebrazo; miran a -Y, centro en el origen) ──


def _escudo(o, pts, ancho, alto, curva_, slot, borde=ORO):
    n = 9
    G = []
    for i in range(n):
        v = i / (n - 1)
        w = np.interp(v, [p[0] for p in pts], [p[1] for p in pts]) * ancho / 2
        G.append([(x * w, -curva_ * (1 - x * x) * (w / ancho * 2), (v - 0.5) * alto) for x in np.linspace(-1, 1, 11)])
    G = np.array(G)
    o.lamina(G, 0.035, slot, slot2=NEGRO)
    b = np.concatenate([G[0], G[1:, -1], G[-1, ::-1][1:], G[::-1, 0][1:]])
    o.loft(b, [0.014] * len(b), borde, n=7)
    return G


def escudo(o):
    _escudo(o, [(0, 0.55), (0.15, 0.9), (0.5, 1), (1, 1)], 0.52, 0.95, 0.09, PLACA)
    o.caja(0.05, 0.04, 0.6, ORO, en(0, -0.1, 0.02), r=0.014)
    o.caja(0.34, 0.04, 0.05, ORO, en(0, -0.095, 0.14), r=0.014)
    o.bola(0.06, 0.03, 0.06, LUZ, en(0, -0.125, 0.14), n=14)


def escudo_asalto(o):
    _escudo(o, [(0, 1), (1, 1)], 0.5, 0.86, 0.1, NEGRO, METAL)
    o.caja(0.26, 0.03, 0.09, CRISTAL, en(0, -0.11, 0.26), r=0.01)
    o.caja(0.42, 0.02, 0.07, LIBREA, en(0, -0.1, -0.05), r=0.008)
    o.remaches([(x, -0.085, z) for x in (-0.18, 0.18) for z in (-0.34, -0.2, 0.1, 0.36)], 0.014, ORO)


def paves(o):
    with o.grupo(en(k=1.35)):
        _escudo(o, [(0, 0.9), (0.1, 1), (0.9, 1), (1, 0.9)], 0.62, 1.0, 0.05, METAL, NEGRO)
        for z in (-0.3, 0, 0.3):
            o.caja(0.56, 0.04, 0.07, LIBREA, en(0, -0.065, z, ry=z * 6), r=0.01)
        o.remaches([(x, -0.07, z) for x in (-0.25, 0.25) for z in (-0.4, -0.15, 0.15, 0.4)], 0.02, ORO)


def rodela(o):
    o.torno([(0.001, 0.07), (0.1, 0.06), (0.2, 0.03), (0.25, 0), (0.25, -0.02), (0.001, -0.01)][::-1], LIBREA, 24, en(rx=90))
    o.aro(0.25, 0.016, ORO, en(rx=90), n=28)
    for i in range(3):
        o.tubo([(0, -0.06, 0), (0.1, -0.06, 0.08), (0.2, -0.03, 0.04)], 0.012, ORO, 6, 4, en(ry=i * 120))
    o.torno([(0.05, 0), (0.03, 0.05), (0.002, 0.1)], HOJA, 12, en(0, -0.05, 0, rx=90))


def craneo(o, m=None, s=HUESO):
    """Cráneo de adorno, de unos 0,2 de alto."""
    with o.grupo(np.eye(4) if m is None else m):
        o.bola(0.075, 0.09, 0.08, s, en(0, 0.01, 0.06), n=14)
        o.caja(0.085, 0.07, 0.07, s, en(0, -0.045, -0.01), r=0.02, t=(1.25, 1))
        for x in (-1, 1):
            o.bola(0.023, 0.02, 0.024, NEGRO, en(x * 0.031, -0.074, 0.042), n=9)
            o.bola(0.02, 0.022, 0.014, s, en(x * 0.052, -0.055, 0.012), n=8)
        o.perfil([(-0.01, 0), (0.01, 0), (0, 0.024)], 0.01, NEGRO, en(0, -0.082, 0.004), b=0.001)
        for i in range(5):
            o.caja(0.011, 0.012, 0.022, s, en(-0.026 + i * 0.013, -0.078, -0.03), r=0.003)
