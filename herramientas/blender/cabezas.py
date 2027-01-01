"""Cabezas y cascos. Origen en la base del cráneo, mirando a -Y; una cabeza humana ocupa 0,25 de alto."""
import math
from taller import *
from armas import craneo


def _ojos(o, x=0.035, y=-0.088, z=0.125, rx=0.02, rz=0.013, giro=12, s=LUZ):
    for k in (-1, 1):
        o.bola(rx, 0.014, rz, s, en(k * x, y, z, ry=k * giro), n=10)


def tallar(o, slot, m, medidas, golpes, mandibula, n=(64, 52), surcos=None):
    """Cabeza esculpida de una sola malla: un ovoide de bucles limpios al que se le dan golpes de gubia.

    `golpes`: (x, z, hondura, ancho, alto) sobre la cara, en simetría si x no es 0. `mandibula(z)` estrecha el ancho.
    """
    rx, ry, rz, zc = medidas
    a_, b_ = (o.lados(n[0]), o.lados(n[1])) if o.fino else (o.lados(26), o.lados(20))
    # Más columnas delante que detrás: los rasgos están en la cara.
    t = np.linspace(-1, 1, a_ + 1)[:-1]; ang = math.pi * (0.45 * t + 0.55 * t ** 3)
    f = np.radians(np.linspace(-89, 89, b_))
    A_, F = np.meshgrid(ang, f)
    Z = zc + rz * np.sin(F)
    w = np.vectorize(mandibula)(Z)
    X = rx * np.cos(F) * np.sin(A_) * w
    Y = -ry * np.cos(F) * np.cos(A_) * np.where(np.cos(A_) > 0, 0.55 + 0.45 * w, 1.0)
    frente = np.clip(np.cos(A_) * 1.6, 0, 1)
    D = np.zeros_like(X)
    for x, z, h, sx, sz in golpes:
        for q in ((-1, 1) if x else (1,)): D += h * np.exp(-((X - q * x) / sx) ** 2 - ((Z - z) / sz) ** 2)
    if surcos is not None: D += surcos(X, Z)
    Y -= D * frente; X += D * 0.35 * np.sin(A_) * frente
    V = np.stack([X, Y, Z], 2).reshape(-1, 3)
    c = [(i * a_ + k, i * a_ + (k + 1) % a_, (i + 1) * a_ + (k + 1) % a_, (i + 1) * a_ + k) for i in range(b_ - 1) for k in range(a_)]
    uv, ca = tira(V.reshape(b_, a_, 3)); ta = [tuple(range(a_))[::-1], tuple((b_ - 1) * a_ + k for k in range(a_))]
    # La costura va en la nuca: la primera columna mira hacia atrás.
    o.mas(V, c + ta, slot, m, uv + [plana(V[list(t)]) for t in ta], ca + [1, 2])


def cara(o, pelo='corto', barba=False, piel=PIEL, calva=False, parche=False):
    """Rostro humano tallado: cuencas, párpados, tabique, labios, pómulos y mandíbula. Cada agente tiene el suyo."""
    q = getattr(o, 'semilla', 7)
    az = lambda k, d: 1 + (((q * (k * 37 + 11)) % 100) / 50 - 1) * d
    fina = getattr(o, 'fina', False)
    o.loft([(0, 0.022, -0.07), (0, 0.016, 0.0), (0, 0.012, 0.06)], [(0.052, 0.054), (0.046, 0.05), (0.05, 0.056)], piel, n=20, suave=3, pliegue=lambda a, t: 1 + 0.035 * np.sin(a * 2 + 0.6) + 0.03 * np.abs(np.sin(a * 4)))
    recio = getattr(o, 'recio', False)
    nar, men, pom, cej = az(1, 0.3), az(2, 0.35) * (0.7 if fina else 1.05), az(3, 0.4), az(4, 0.35) * (0.45 if fina else 1.1)
    G = [(0.031, 0.131, -0.017, 0.0165, 0.0105), (0.03, 0.149, 0.0115 * cej, 0.021, 0.0062), (0, 0.145, 0.0045 * cej, 0.012, 0.009), (0, 0.13, 0.010, 0.0075, 0.014), (0, 0.115, 0.0185 * nar, 0.0078, 0.013), (0, 0.1015, 0.0235 * nar, 0.0098, 0.0078),
         (0.0115, 0.0985, 0.0125, 0.0062, 0.0055), (0, 0.0895, -0.0035, 0.004, 0.004), (0.006, 0.0895, 0.002, 0.003, 0.005), (0, 0.0815, 0.0125 * (1.25 if fina else 1), 0.0185, 0.0042), (0, 0.0765, -0.0085, 0.0215, 0.0018), (0, 0.0712, 0.0125 * (1.3 if fina else 1), 0.0155, 0.0044), (0, 0.0615, -0.0045, 0.02, 0.0045),
         (0, 0.047, 0.0145 * men, 0.0155 * az(5, 0.3), 0.0115), (0.051, 0.109, 0.0095 * pom, 0.015, 0.0115), (0.047, 0.08, -0.0085 * pom, 0.0135, 0.0165), (0.03, 0.0865, -0.0042, 0.0042, 0.011), (0.0245, 0.0765, 0.0035, 0.004, 0.005), (0.07, 0.158, -0.0065, 0.014, 0.019), (0.03, 0.178, 0.004, 0.022, 0.014),
         (0.031, 0.1385, 0.0098, 0.0145, 0.0028), (0.031, 0.1235, 0.0072, 0.0125, 0.0024), (0.031, 0.1165, -0.0028, 0.013, 0.0022), (0, 0.2, 0.004, 0.03, 0.02)]
    # Mirada dura: ceja caída hacia dentro y párpados entornados.
    if recio: G += [(0.024, 0.1405, 0.0105, 0.013, 0.0042), (0.031, 0.137, 0.006, 0.0165, 0.003), (0.031, 0.1232, 0.005, 0.014, 0.003), (0.012, 0.146, 0.005, 0.007, 0.006)]
    edad = az(6, 0.9)
    arr = lambda X, Z: 0.0011 * edad * np.sin(Z * 880) * np.exp(-((Z - 0.18) / 0.014) ** 2) * np.exp(-(X / 0.045) ** 2) + 0.0009 * edad * np.sin(Z * 1100 + np.abs(X) * 500) * np.exp(-((np.abs(X) - 0.062) / 0.007) ** 2 - ((Z - 0.128) / 0.011) ** 2)
    if q % 3 == 0:
        # Cicatriz que cruza la ceja y la mejilla.
        l = 1 if q % 2 else -1
        base_ = arr
        arr = lambda X, Z: base_(X, Z) + (lambda d: 0.0042 * np.exp(-((np.abs(d) - 0.0035) / 0.0022) ** 2) - 0.0055 * np.exp(-(d / 0.0024) ** 2))(X - l * (0.036 + (Z - 0.125) * 0.38)) * np.exp(-((Z - 0.122) / 0.034) ** 4)
    if recio: men, pom = men * 1.45, pom * 1.3
    ancho = lambda z: (0.60 if fina else 0.88 if recio else 0.74) * az(7, 0.06) + (0.40 if fina else 0.14 if recio else 0.26) * min(1, max(0, (z - 0.03) / 0.075)) ** 0.8
    tallar(o, piel, None, (0.079, 0.096, 0.116, 0.139), G, ancho, surcos=arr)
    for k in (-1, 1):
        o.bola(0.0132, 0.0132, 0.0132, PAPEL, en(k * 0.031, -0.0742 + (0.0035 if recio else 0), 0.1305), n=14)
        o.bola(0.0062 if not recio else 0.005, 0.0035, 0.0066 if not recio else 0.005, LUZ if parche and k > 0 else NEGRO, en(k * 0.0305, -0.0862 + (0.0038 if recio else 0), 0.1302), n=12)
        # Oreja con hélice y lóbulo.
        with o.grupo(en(k * 0.079, 0.012, 0.122, rz=k * 24, rx=-8)):
            o.bola(0.008, 0.017, 0.026, piel, n=14)
            o.loft([(k * 0.004, 0.006, -0.026), (k * 0.008, 0.017, -0.006), (k * 0.009, 0.015, 0.016), (k * 0.008, 0.0, 0.026), (k * 0.005, -0.012, 0.016)], [0.0045, 0.0052, 0.0055, 0.0052, 0.004], piel, n=8, suave=4)
        if o.fino and not fina: o.loft([(k * 0.013, -0.092, 0.1512), (k * 0.03, -0.0905, 0.1562), (k * 0.046, -0.079, 0.1518)], [(0.004, 0.0032), (0.005, 0.0036), (0.002, 0.002)], PELO, n=7, suave=3)
    if parche:
        o.torno([(0.024, 0), (0.024, 0.02), (0.016, 0.026)], METAL, 16, en(0.034, -0.076, 0.128, rx=90)); o.tubo([(0.055, -0.06, 0.13), (0.085, 0.0, 0.15), (0.07, 0.06, 0.12)], 0.007, METAL, 7)
    if not calva:
        if pelo == 'corto':
            o.bola(0.0895, 0.107, 0.116, PELO, en(0, 0.012, 0.148, rx=-20), n=26, lat=(14, 90))
            if o.fino:
                # Mechones cortos peinados hacia atrás.
                for i in range(64):
                    a, b = (i * 2.39996) % 6.283, 0.25 + (i * 0.618 % 1) * 1.15
                    p = V3(math.sin(a) * math.cos(b) * 0.088, 0.016 - math.cos(a) * math.cos(b) * 0.104, 0.15 + math.sin(b) * 0.112)
                    if p[1] < -0.055 and p[2] < 0.19: continue
                    o.tubo([p, p + V3(0, 0.014, 0.007), p + V3(0, 0.03, 0.001)], [0.0085, 0.0075, 0.001], PELO, 5, 2)
        elif pelo == 'cresta':
            o.perfil([(-0.075, 0.2), (-0.1, 0.27), (-0.03, 0.34), (0.05, 0.33), (0.11, 0.26), (0.12, 0.14), (0.09, 0.14), (0.06, 0.22)], 0.03, PELO, en(rz=90), b=0.01)
        elif pelo == 'largo':
            o.bola(0.093, 0.113, 0.121, PELO, en(0, 0.01, 0.146, rx=-17), n=28, lat=(10, 90))
            o.loft([(0, 0.06, 0.18), (0, 0.11, 0.08), (0, 0.11, -0.05), (0, 0.1, -0.2)], [(0.07, 0.05), (0.085, 0.045), (0.08, 0.035), (0.03, 0.012)], PELO, n=16, suave=3, pliegue=lambda a, t: 1 + 0.08 * np.sin(a * 9))
        elif pelo == 'melena':
            o.bola(0.093, 0.113, 0.121, PELO, en(0, 0.01, 0.146, rx=-17), n=28, lat=(10, 90))
            for k in range(9):
                a = -110 + k * 27.5
                o.tubo([(0.07 * math.sin(math.radians(a)), 0.03 + 0.06 * math.cos(math.radians(a)), 0.17), (0.1 * math.sin(math.radians(a)), 0.03 + 0.09 * math.cos(math.radians(a)), 0.06), (0.09 * math.sin(math.radians(a)), 0.05 + 0.09 * math.cos(math.radians(a)), -0.06)], [0.03, 0.03, 0.004], PELO, 7)
    if barba:
        o.loft([(0, -0.055, 0.085), (0, -0.085, 0.03), (0, -0.1, -0.05), (0, -0.08, -0.14)], [(0.066, 0.05), (0.07, 0.05), (0.05, 0.035), (0.008, 0.008)], PELO, n=16, suave=3, pliegue=lambda a, t: 1 + 0.07 * np.sin(a * 8))


def servo(o, hocico=True, s=PLACA, laurel=False):
    """Casco de servoarmadura con rejilla y visores."""
    o.bola(0.105, 0.12, 0.11, s, en(0, 0.005, 0.135), n=24, e=2.3)
    o.loft([(0, 0.0, 0.0), (0, 0.0, 0.07), (0, 0, 0.14)], [(0.085, 0.095), (0.1, 0.112), (0.104, 0.118)], s, n=22, e=2.6)
    o.caja(0.19, 0.04, 0.05, NEGRO, en(0, -0.102, 0.128), r=0.014)
    o.caja(0.2, 0.06, 0.028, s, en(0, -0.1, 0.163, rx=12), r=0.012)
    _ojos(o, 0.046, -0.122, 0.13, 0.03, 0.014, 14)
    if hocico:
        o.loft([(0, -0.08, 0.04), (0, -0.155, 0.045)], [(0.066, 0.055), (0.042, 0.04)], s, n=14, e=3.4)
        for i in range(4):
            o.caja(0.062 - i * 0.004, 0.008, 0.008, NEGRO, en(0, -0.157, 0.068 - i * 0.016), r=0.002)
    for k in (-1, 1):
        o.torno([(0.032, 0), (0.036, 0.01), (0.036, 0.025), (0.02, 0.03)], METAL, 12, en(k * 0.088, 0.01, 0.1, ry=k * 90))
        o.tubo([(k * 0.085, -0.04, 0.03), (k * 0.07, -0.12, 0.02), (k * 0.03, -0.14, 0.02)], 0.011, NEGRO, 7)
    o.caja(0.024, 0.2, 0.016, LIBREA, en(0, 0.0, 0.243), r=0.006)
    if laurel:
        for k in (-1, 1):
            for i in range(7):
                a = math.radians(20 + i * 20)
                o.bola(0.012, 0.03, 0.02, ORO, en(k * 0.11 * math.sin(a), -0.12 * math.cos(a), 0.185 + i * 0.004, rz=k * math.degrees(a), rx=30), n=7)


def servo_cresta(o):
    servo(o)
    o.perfil([(-0.13, 0.2), (-0.11, 0.31), (0, 0.37), (0.12, 0.34), (0.16, 0.2), (0.14, 0.1), (0.115, 0.1), (0.1, 0.2), (0, 0.24), (-0.1, 0.19)], 0.045, TELA2, en(rz=90), b=0.014)


def servo_caos(o, cuernos=True):
    servo(o)
    if cuernos:
        for k in (-1, 1):
            o.tubo([(k * 0.08, 0.01, 0.19), (k * 0.17, 0.02, 0.22), (k * 0.23, 0.0, 0.3), (k * 0.2, -0.03, 0.4)], [0.034, 0.03, 0.02, 0.002], HUESO, 10)
    for k in (-1, 0, 1):
        o.torno([(0.012, 0), (0.001, 0.06)], HOJA, 6, en(k * 0.035, -0.09, 0.235 - abs(k) * 0.008, rx=25))


def servo_alas(o):
    """Yelmo de noche: cráneo pintado y alas de murciélago."""
    servo(o, False, PLACA)
    o.caja(0.11, 0.05, 0.09, HUESO, en(0, -0.1, 0.045), r=0.02, t=(1.3, 1))
    for i in range(5):
        o.caja(0.012, 0.012, 0.03, HUESO, en(-0.032 + i * 0.016, -0.128, 0.02), r=0.003)
    for k in (-1, 1):
        o.perfil([(0, 0), (0.05, 0.12), (0.17, 0.26), (0.15, 0.13), (0.19, 0.09), (0.12, 0.04), (0.13, 0.0), (0.05, -0.02)], 0.016, LIBREA, en(k * 0.09, 0.03, 0.14, rz=90 - 90 * k + k * 35), b=0.005)


def servo_rubrica(o):
    """Yelmo de alta cresta dinástica."""
    servo(o, False, PLACA)
    o.caja(0.1, 0.03, 0.11, ORO, en(0, -0.108, 0.05), r=0.012, t=(1.2, 1))
    # Abanico plano de láminas con disco solar.
    for i in range(7):
        a = -54 + i * 18
        l = 0.3 - abs(i - 3) * 0.028
        o.perfil([(-0.02, 0), (0.02, 0), (0.034, l * 0.7), (0, l), (-0.034, l * 0.7)], 0.02, LIBREA if i % 2 else PLACA, en(0, 0.045 + (i % 2) * 0.008, 0.18, ry=a), b=0.006)
    o.aro(0.115, 0.012, ORO, en(0, 0.03, 0.2, rx=90) @ en(rz=20), n=22, k=6, arco=140)
    o.torno([(0.034, 0), (0.038, 0.008), (0.03, 0.02)], ORO, 16, en(0, 0.01, 0.262, rx=90))
    o.bola(0.02, 0.012, 0.02, LUZ, en(0, -0.014, 0.262), n=10)


def plaga(o, cuerno=True):
    o.bola(0.115, 0.125, 0.125, PLACA, en(0, 0.005, 0.13), n=22)
    o.caja(0.2, 0.045, 0.05, NEGRO, en(0, -0.1, 0.13), r=0.014)
    o.bola(0.05, 0.018, 0.022, LUZ, en(0, -0.118, 0.132), n=12)
    o.loft([(0, -0.09, 0.05), (0, -0.16, 0.03), (0, -0.19, -0.03)], [(0.06, 0.05), (0.05, 0.045), (0.04, 0.035)], METAL, n=14, suave=3)
    for k in (-1, 1):
        o.tubo([(k * 0.05, -0.15, 0.02), (k * 0.12, -0.14, -0.04), (k * 0.12, 0.0, -0.06)], 0.018, NEGRO, 8)
    if cuerno:
        o.tubo([(0, -0.1, 0.21), (0, -0.16, 0.28), (0, -0.14, 0.39)], [0.035, 0.026, 0.002], HUESO, 10)
    for x, y, z, r in ((0.08, -0.05, 0.22, 0.02), (0.1, 0.02, 0.19, 0.026), (-0.06, 0.04, 0.24, 0.022)):
        o.bola(r, r, r, CARNE, en(x, y, z), n=8)


def militar(o, visor=False, mascara=True, ala=True, s=PLACA):
    """Casco de campaña con careta antigás o gafas."""
    if mascara:
        o.bola(0.08, 0.095, 0.1, CUERO, en(0, 0.006, 0.12), n=18)
        _ojos(o, 0.036, -0.084, 0.125, 0.024, 0.024, 0)
        for k in (-1, 1):
            o.aro(0.026, 0.006, METAL, en(k * 0.036, -0.088, 0.125, rx=90, rz=k * 10), n=14, k=6)
        o.torno([(0.034, 0), (0.038, 0.012), (0.038, 0.05), (0.03, 0.055)], METAL, 14, en(0, -0.08, 0.06, rx=100))
        o.loft([(0, -0.1, 0.05), (0, -0.15, -0.01), (0, -0.13, -0.12), (0, -0.08, -0.18)], [0.024] * 4, NEGRO, n=9, suave=4, pliegue=None)
    else:
        cara(o, calva=True)
    o.bola(0.108, 0.125, 0.115, s, en(0, 0.008, 0.148), n=24, lat=(2, 90))
    if ala:
        o.torno([(0.1, 0.0), (0.138, -0.014), (0.142, -0.008), (0.108, 0.02)], s, 26, en(0, 0.008, 0.152, k=(1, 1.16, 1)))
    o.caja(0.026, 0.2, 0.018, LIBREA, en(0, 0.005, 0.262), r=0.006)
    o.perfil([(-0.03, 0), (0.03, 0), (0.036, 0.035), (0, 0.06), (-0.036, 0.035)], 0.012, ORO, en(0, -0.112, 0.175, rx=-18), b=0.004)
    if visor:
        o.loft([(-0.088, -0.05, 0.13), (-0.05, -0.108, 0.13), (0, -0.122, 0.13), (0.05, -0.108, 0.13), (0.088, -0.05, 0.13)], [(0.025, 0.012)] * 5, LUZ, n=8, e=3, arriba=(0, -1, 0), suave=2)


def cerrado(o, s=PLACA):
    """Casco táctico integral con visor corrido."""
    o.bola(0.098, 0.118, 0.115, s, en(0, 0.004, 0.14), n=22, e=2.4)
    o.loft([(0, -0.01, 0.0), (0, -0.01, 0.1)], [(0.08, 0.09), (0.095, 0.108)], s, n=18, e=2.6)
    o.caja(0.17, 0.05, 0.05, CRISTAL, en(0, -0.096, 0.135), r=0.02)
    o.caja(0.15, 0.03, 0.012, LUZ, en(0, -0.112, 0.135), r=0.005)
    o.caja(0.08, 0.06, 0.06, NEGRO, en(0, -0.1, 0.055), r=0.018)
    for k in (-1, 1):
        o.torno([(0.02, 0), (0.024, 0.02), (0.018, 0.045)], METAL, 10, en(k * 0.05, -0.115, 0.05, rx=75, rz=k * 25))
        o.caja(0.03, 0.08, 0.07, LIBREA, en(k * 0.095, 0.01, 0.12), r=0.012)
    o.tubo([(0.1, 0.03, 0.15), (0.11, 0.05, 0.26)], 0.005, METAL, 5)


def capucha(o, cara_='sombra', s=TELA):
    """Capucha honda. La cara queda en sombra, con ojos encendidos, máscara o rostro."""
    if cara_ == 'sombra':
        o.bola(0.075, 0.08, 0.1, NEGRO, en(0, 0.01, 0.12), n=16)
        _ojos(o, 0.03, -0.072, 0.125, 0.015, 0.01, 10)
    elif cara_ == 'mascara':
        o.bola(0.076, 0.085, 0.1, METAL, en(0, 0.005, 0.12), n=18)
        _ojos(o, 0.032, -0.078, 0.13, 0.017, 0.011, 14)
        for i in range(3):
            o.caja(0.05 - i * 0.008, 0.01, 0.007, NEGRO, en(0, -0.078, 0.082 - i * 0.015), r=0.002)
    elif cara_ == 'optica':
        o.bola(0.076, 0.085, 0.1, METAL, en(0, 0.005, 0.12), n=18)
        for x, r in ((-0.03, 0.028), (0.032, 0.02)):
            o.torno([(r, 0), (r * 1.1, 0.01), (r * 1.1, 0.04), (r * 0.8, 0.05)], NEGRO, 12, en(x, -0.06, 0.128, rx=90))
            o.bola(r * 0.75, 0.01, r * 0.75, LUZ, en(x, -0.108, 0.128), n=10)
        o.tubo([(0, -0.08, 0.06), (0.03, -0.11, 0.0), (0.02, -0.09, -0.07)], 0.014, NEGRO, 7)
    else:
        cara(o, calva=True)
    F = []
    for i, t in enumerate(np.linspace(0, 1, 9)):
        fila = []
        for a in np.linspace(math.pi * 0.80, -math.pi * 0.80, 15):
            r = 0.108 + 0.022 * math.sin(t * 3)
            y = 0.115 - t * 0.235
            alto = 0.118 + 0.018 * math.cos(a) * t
            k = 1 if abs(a) < 2 else 1 + 0.12 * (abs(a) - 2)
            fila.append((math.sin(a) * r * k * (0.35 + 0.65 * min(1, t * 2.4 + 0.2)), y - 0.02 * math.cos(a) * t, 0.13 + math.cos(a) * (alto + 0.02) * (0.5 + 0.5 * min(1, t * 2.4 + 0.15))))
        F.append(fila)
    o.lamina(np.array(F), 0.018, s, slot2=NEGRO)
    o.loft([(0, 0.03, -0.055), (0, 0.02, 0.0), (0, 0.02, 0.05)], [(0.17, 0.13), (0.14, 0.12), (0.1, 0.1)], s, n=22, pliegue=lambda a, t: 1 + 0.05 * np.sin(a * 7))


def gran_yelmo(o):
    """Yelmo cerrado de cruzada, con hendidura en cruz."""
    o.loft([(0, 0, -0.01), (0, -0.004, 0.1), (0, 0, 0.2), (0, 0.005, 0.25), (0, 0.01, 0.275)], [(0.09, 0.1), (0.104, 0.12), (0.104, 0.116), (0.085, 0.095), (0.04, 0.045)], PLACA, n=24, e=2.3, suave=2)
    o.caja(0.16, 0.02, 0.016, NEGRO, en(0, -0.118, 0.155), r=0.004)
    _ojos(o, 0.042, -0.117, 0.155, 0.022, 0.006, 0)
    o.caja(0.026, 0.024, 0.2, ORO, en(0, -0.12, 0.13), r=0.006)
    o.caja(0.17, 0.02, 0.02, ORO, en(0, -0.114, 0.18), r=0.006)
    for i in range(6):
        o.bola(0.006, 0.006, 0.006, NEGRO, en(-0.06 + (i % 3) * 0.016 + (0.088 if i > 2 else 0), -0.113, 0.075), n=6)
    o.aro(0.1, 0.01, ORO, en(0, 0, 0.0, k=(0.92, 1.05, 1)), n=24, k=6)


def halo(o):
    o.aro(0.19, 0.013, ORO, en(0, 0.08, 0.17, rx=90), n=34)
    for i in range(16):
        l = 0.07 if i % 2 else 0.11
        o.perfil([(0.19, -0.013), (0.19 + l, 0), (0.19, 0.013)], 0.012, ORO, en(0, 0.08, 0.17, ry=i * 22.5), b=0.003)


def orko(o, casco=None):
    """Cabezota hundida entre los hombros: mandíbula enorme, colmillos y ceño."""
    q = getattr(o, 'semilla', 5)
    tallar(o, PIEL, None, (0.132, 0.15, 0.13, 0.145), [(0.052, 0.143, -0.026, 0.024, 0.013), (0.05, 0.172, 0.024, 0.034, 0.012), (0, 0.168, 0.018, 0.02, 0.013), (0, 0.128, 0.03, 0.02, 0.013), (0.017, 0.12, 0.016, 0.011, 0.009), (0.085, 0.115, 0.016, 0.024, 0.02), (0.05, 0.1, -0.012, 0.008, 0.024), (0.06, 0.205, 0.008, 0.03, 0.02)], lambda z: 1.0, (56, 44),
           lambda X, Z: 0.0032 * np.sin(Z * 420 + np.abs(X) * 30) * np.exp(-((Z - 0.2) / 0.024) ** 2) + 0.0026 * np.sin(Z * 520) * np.exp(-((np.abs(X) - 0.1) / 0.02) ** 2 - ((Z - 0.14) / 0.03) ** 2) - (0.006 * np.exp(-((X + 0.04 - Z * 0.5 + 0.07) / 0.005) ** 2) if q % 2 else 0))
    o.loft([(0, -0.02, 0.02), (0, -0.08, 0.02), (0, -0.155, 0.045)], [(0.13, 0.065), (0.14, 0.07), (0.105, 0.05)], PIEL, n=20, e=2.8, suave=3)
    o.caja(0.2, 0.05, 0.035, PIEL, en(0, -0.115, 0.165, rx=14), r=0.016)
    o.bola(0.026, 0.03, 0.022, PIEL, en(0, -0.145, 0.122), n=10)
    _ojos(o, 0.052, -0.128, 0.142, 0.018, 0.011, 16)
    o.caja(0.17, 0.02, 0.018, NEGRO, en(0, -0.152, 0.082), r=0.006)
    for x, l in ((-0.085, 0.08), (0.085, 0.09), (-0.045, 0.045), (0.045, 0.04), (0, 0.035)):
        o.tubo([(x, -0.155, 0.065), (x * 1.08, -0.175, 0.065 + l * 0.6), (x, -0.16, 0.065 + l)], [0.017, 0.014, 0.001], HUESO, 7)
    for k in (-1, 1):
        o.perfil([(0, 0), (0.12, 0.06), (0.09, 0.0), (0.02, -0.05)], 0.02, PIEL, en(k * 0.115, 0.02, 0.13, rz=90 - 90 * k + k * 25), b=0.007)
    if casco == 'cresta':
        for i in range(6):
            o.torno([(0.035, 0), (0.004, 0.16)], PELO, 7, en(0, -0.08 + i * 0.045, 0.225 - abs(i - 2) * 0.012, rx=-10 - i * 9))
    elif casco == 'chapa':
        o.bola(0.142, 0.165, 0.13, METAL, en(0, 0.02, 0.155), n=20, lat=(8, 90))
        for k in (-1, 1):
            o.tubo([(k * 0.11, 0, 0.22), (k * 0.2, 0, 0.26), (k * 0.22, -0.02, 0.37)], [0.035, 0.03, 0.002], HUESO, 9)
        o.caja(0.05, 0.03, 0.14, LIBREA, en(0, -0.14, 0.215, rx=-16), r=0.008)
    elif casco == 'gafas':
        o.caja(0.25, 0.03, 0.03, CUERO, en(0, -0.1, 0.19), r=0.01)
        for k in (-1, 1):
            o.torno([(0.04, 0), (0.044, 0.01), (0.044, 0.035), (0.03, 0.035)], METAL, 12, en(k * 0.052, -0.115, 0.185, rx=90))
            o.bola(0.032, 0.012, 0.032, LUZ, en(k * 0.052, -0.143, 0.185), n=10)
        o.bola(0.137, 0.158, 0.12, CUERO, en(0, 0.025, 0.155), n=18, lat=(18, 90))
    elif casco == 'quijada':
        o.loft([(-0.155, -0.03, 0.03), (-0.13, -0.15, 0.03), (0, -0.2, 0.035), (0.13, -0.15, 0.03), (0.155, -0.03, 0.03)], [(0.045, 0.014)] * 5, METAL, n=8, e=4, suave=3)
        for i in range(7):
            x = -0.12 + i * 0.04
            o.perfil([(-0.018, 0), (0.018, 0), (0, 0.06)], 0.014, HOJA, en(x, -0.2 + abs(x) * 0.5, 0.06), b=0.004)
    elif casco == 'capucha':
        o.bola(0.145, 0.17, 0.14, TELA, en(0, 0.03, 0.15), n=20, lat=(4, 90))
        o.loft([(0, 0.05, -0.04), (0, 0.04, 0.05)], [(0.2, 0.17), (0.15, 0.15)], TELA, n=20, pliegue=lambda a, t: 1 + 0.06 * np.sin(a * 8))


def ogrete(o, casco=False):
    """Bruto humano: cabeza pequeña, mandíbula ancha."""
    with o.grupo(en(k=(1.35, 1.25, 1.15))):
        cara(o, calva=True)
    o.caja(0.15, 0.06, 0.05, PIEL, en(0, -0.09, 0.06), r=0.02)
    if casco:
        o.bola(0.135, 0.15, 0.13, METAL, en(0, 0.01, 0.17), n=20, lat=(0, 90))
        o.caja(0.24, 0.03, 0.04, NEGRO, en(0, -0.13, 0.16), r=0.01)
    else:
        o.caja(0.05, 0.03, 0.09, METAL, en(0.08, -0.07, 0.2, ry=20), r=0.008)


def cabra(o, cuernos='curvos', mascara=False):
    """Testa de hombre bestia con hocico y cornamenta."""
    o.bola(0.09, 0.12, 0.1, PELO, en(0, 0.02, 0.14), n=18)
    o.loft([(0, -0.04, 0.14), (0, -0.14, 0.1), (0, -0.215, 0.07)], [(0.075, 0.07), (0.05, 0.05), (0.04, 0.036)], METAL if mascara else PIEL, n=16, suave=3, e=2.3)
    _ojos(o, 0.06, -0.085, 0.155, 0.015, 0.011, 20)
    o.bola(0.03, 0.02, 0.018, NEGRO, en(0, -0.25, 0.082), n=10)
    o.tubo([(0, -0.16, 0.05), (0, -0.17, -0.03), (0, -0.13, -0.1)], [0.03, 0.026, 0.003], PELO, 8)
    for k in (-1, 1):
        o.perfil([(0, 0), (0.1, 0.02), (0.13, -0.03), (0.04, -0.035)], 0.016, PIEL, en(k * 0.08, 0.02, 0.15, rz=90 - 90 * k + k * 20), b=0.006)
        if cuernos == 'curvos':
            o.tubo([(k * 0.05, 0.0, 0.21), (k * 0.14, 0.07, 0.28), (k * 0.24, 0.07, 0.22), (k * 0.25, -0.03, 0.13), (k * 0.19, -0.1, 0.14)], [0.04, 0.038, 0.032, 0.022, 0.003], HUESO, 10, 5)
        elif cuernos == 'rectos':
            o.tubo([(k * 0.05, 0.0, 0.21), (k * 0.12, 0.04, 0.33), (k * 0.1, 0.02, 0.48), (k * 0.14, 0.0, 0.58)], [0.036, 0.032, 0.022, 0.002], HUESO, 10, 5)
        else:
            o.tubo([(k * 0.06, 0.0, 0.2), (k * 0.2, 0.02, 0.22), (k * 0.33, -0.03, 0.3), (k * 0.34, -0.08, 0.42)], [0.04, 0.036, 0.026, 0.002], HUESO, 10, 5)


def ave(o, puas=True, capucha_=False):
    """Cráneo picudo y púas de cazador."""
    o.bola(0.075, 0.1, 0.09, PIEL, en(0, 0.02, 0.13), n=18)
    o.loft([(0, -0.03, 0.13), (0, -0.13, 0.12), (0, -0.2, 0.08), (0, -0.21, 0.04)], [(0.062, 0.06), (0.045, 0.045), (0.025, 0.026), (0.004, 0.004)], HUESO, n=14, suave=4)
    o.loft([(0, -0.04, 0.08), (0, -0.14, 0.06)], [(0.05, 0.025), (0.02, 0.012)], PIEL, n=12)
    _ojos(o, 0.05, -0.05, 0.15, 0.016, 0.014, 25)
    if puas:
        for i in range(11):
            a = math.radians(-70 + i * 14)
            l = 0.3 + 0.08 * (i % 3)
            o.tubo([(math.sin(a) * 0.06, 0.06, 0.15 + math.cos(a) * 0.06), (math.sin(a) * 0.12, 0.16, 0.16 + math.cos(a) * 0.13), (math.sin(a) * 0.14, 0.1 + l * 0.9, 0.05 + math.cos(a) * 0.14)], [0.016, 0.014, 0.002], LIBREA if i % 3 == 0 else PELO, 6, 4)
    if capucha_:
        o.bola(0.095, 0.12, 0.105, TELA, en(0, 0.035, 0.135), n=18, lat=(5, 90))


def elfo(o, penacho='alto'):
    """Yelmo alto y estrecho de líneas limpias."""
    o.loft([(0, -0.005, 0.0), (0, -0.012, 0.07), (0, -0.002, 0.15), (0, 0.035, 0.225), (0, 0.11, 0.275), (0, 0.2, 0.29)], [(0.05, 0.065), (0.07, 0.09), (0.083, 0.104), (0.07, 0.078), (0.04, 0.045), (0.004, 0.004)], PLACA, n=20, suave=4)
    for k in (-1, 1):
        o.perfil([(0, 0.0), (0.05, 0.015), (0.13, 0.11), (0.05, 0.1)], 0.014, LIBREA, en(k * 0.075, 0.02, 0.09, rz=90 - 90 * k + k * 62), b=0.005)
    _ojos(o, 0.036, -0.088, 0.13, 0.027, 0.011, 24)
    o.perfil([(-0.016, 0.02), (0.016, 0.02), (0.008, 0.11), (0, 0.19), (-0.008, 0.11)], 0.016, ORO, en(0, -0.102, 0, rx=-3), b=0.004)
    o.bola(0.014, 0.01, 0.02, LUZ, en(0, -0.098, 0.2, rx=-20), n=8)
    if penacho == 'alto':
        o.perfil([(-0.03, 0.22), (0.0, 0.34), (0.12, 0.44), (0.27, 0.42), (0.38, 0.28), (0.4, 0.06), (0.32, 0.12), (0.26, 0.24), (0.16, 0.28), (0.06, 0.2)], 0.03, TELA2, en(rz=90), b=0.011)
    elif penacho == 'melena':
        o.loft([(0, 0.08, 0.26), (0, 0.18, 0.31), (0, 0.25, 0.2), (0, 0.24, 0.0), (0, 0.2, -0.2)], [(0.02, 0.02), (0.05, 0.04), (0.075, 0.045), (0.07, 0.035), (0.01, 0.01)], PELO, n=14, suave=4, pliegue=lambda a, t: 1 + 0.1 * np.sin(a * 7))
    elif penacho == 'aletas':
        for k in (-1, 1):
            o.perfil([(0, 0), (0.08, 0.05), (0.2, 0.2), (0.24, 0.34), (0.12, 0.2), (0, 0.1)], 0.018, LIBREA, en(k * 0.07, 0.03, 0.14, rz=90 - 90 * k + k * 50), b=0.006)
    elif penacho == 'pinzas':
        for k in (-1, 1):
            o.tubo([(k * 0.06, -0.05, 0.06), (k * 0.1, -0.12, 0.04), (k * 0.05, -0.18, 0.02)], [0.022, 0.018, 0.003], ORO, 8)
            o.tubo([(k * 0.05, 0.03, 0.2), (k * 0.09, 0.14, 0.32), (k * 0.1, 0.26, 0.1)], [0.016, 0.018, 0.003], PELO, 7)
    elif penacho == 'cuernos':
        for k in (-1, 1):
            o.perfil([(0, 0), (0.05, 0.08), (0.06, 0.34), (0.0, 0.16)], 0.02, HOJA, en(k * 0.06, 0.02, 0.2, ry=k * 14), b=0.007)


def arlequin(o, gorro=True):
    """Máscara sonriente de teatro con cresta de colores."""
    o.bola(0.078, 0.09, 0.105, PAPEL, en(0, 0.0, 0.125), n=20)
    _ojos(o, 0.033, -0.08, 0.14, 0.02, 0.011, 20)
    o.tubo([(-0.042, -0.076, 0.085), (0, -0.09, 0.062), (0.042, -0.076, 0.085)], 0.006, NEGRO, 6)
    o.perfil([(-0.012, 0), (0.012, 0), (0, 0.04)], 0.012, LIBREA, en(0.035, -0.082, 0.095), b=0.003)
    if gorro:
        for i in range(7):
            o.tubo([(0, -0.02 + i * 0.02, 0.21), (0, 0.0 + i * 0.05, 0.36 - i * 0.015), (0, 0.1 + i * 0.05, 0.38 - i * 0.05)], [0.024, 0.02, 0.002], (LIBREA, TELA2, ORO)[i % 3], 7, 4)
    o.bola(0.086, 0.1, 0.1, TELA, en(0, 0.02, 0.14), n=18, lat=(14, 90))


def necron(o, tocado=None):
    """Cráneo de metal vivo."""
    o.bola(0.086, 0.11, 0.095, METAL, en(0, 0.01, 0.155), n=20)
    o.loft([(0, -0.05, 0.015), (0, -0.05, 0.07), (0, -0.03, 0.13)], [(0.036, 0.04), (0.05, 0.055), (0.07, 0.07)], METAL, n=14, e=3.2)
    o.caja(0.125, 0.03, 0.03, METAL, en(0, -0.082, 0.165), r=0.01)
    _ojos(o, 0.034, -0.088, 0.135, 0.02, 0.014, 14)
    for i in range(3):
        o.caja(0.054, 0.008, 0.007, NEGRO, en(0, -0.09, 0.075 - i * 0.016), r=0.002)
    o.loft([(0, 0.02, -0.08), (0, 0.015, 0.05)], [0.028, 0.032], NEGRO, n=10)
    if tocado == 'nemes':
        for k in (-1, 1):
            o.perfil([(0, 0), (0.09, -0.02), (0.15, -0.2), (0.08, -0.24), (0.0, -0.1)], 0.03, ORO, en(k * 0.06, 0.02, 0.2, rz=0 if k > 0 else 180), b=0.01)
        o.loft([(0, 0.02, 0.22), (0, 0.06, 0.32), (0, 0.12, 0.38)], [(0.085, 0.08), (0.06, 0.05), (0.01, 0.01)], ORO, n=14, suave=3)
    elif tocado == 'disco':
        o.aro(0.16, 0.018, ORO, en(0, 0.1, 0.22, rx=90), n=28, arco=360)
        for k in (-1, 1):
            o.perfil([(0, 0), (0.05, 0.1), (0.04, 0.28), (-0.01, 0.12)], 0.02, ORO, en(k * 0.1, 0.06, 0.2, ry=k * 30), b=0.006)
    elif tocado == 'cresta':
        o.perfil([(-0.06, 0.22), (-0.03, 0.4), (0.06, 0.44), (0.12, 0.3), (0.1, 0.18)], 0.03, ORO, en(rz=90), b=0.01)
    elif tocado == 'ojo':
        o.torno([(0.05, 0), (0.055, 0.01), (0.055, 0.04), (0.03, 0.05)], ORO, 16, en(0, -0.08, 0.14, rx=90))
        o.bola(0.034, 0.012, 0.034, LUZ, en(0, -0.13, 0.14), n=12)


def automata(o, tipo='ojo'):
    """Rostro augmético: medio cráneo de carne y óptica única."""
    o.bola(0.078, 0.098, 0.1, PIEL, en(0, 0.01, 0.135), n=18)
    o.loft([(0, -0.02, 0.0), (0, -0.03, 0.07)], [(0.05, 0.055), (0.062, 0.068)], METAL, n=14, e=3)
    o.caja(0.15, 0.06, 0.055, METAL, en(0, -0.065, 0.14), r=0.015)
    o.torno([(0.03, 0), (0.034, 0.01), (0.034, 0.035), (0.022, 0.045)], NEGRO, 12, en(0.03, -0.085, 0.14, rx=90))
    o.bola(0.022, 0.01, 0.022, LUZ, en(0.03, -0.128, 0.14), n=10)
    o.bola(0.01, 0.01, 0.01, LUZ, en(-0.035, -0.096, 0.143), n=8)
    for k in (-1, 1):
        o.tubo([(k * 0.04, -0.06, 0.03), (k * 0.09, -0.03, -0.02), (k * 0.08, 0.08, -0.04)], 0.011, NEGRO, 7)
    o.caja(0.05, 0.1, 0.04, METAL, en(0, 0.06, 0.21, rx=-25), r=0.012)


def casta(o, antena=True):
    """Casco plano de la casta con óptica descentrada."""
    o.loft([(0, 0.0, 0.0), (0, -0.005, 0.07), (0, 0.0, 0.16), (0, 0.02, 0.23), (0, 0.04, 0.255)], [(0.07, 0.085), (0.092, 0.115), (0.1, 0.125), (0.08, 0.1), (0.03, 0.04)], PLACA, n=22, e=2.7, suave=3)
    o.caja(0.13, 0.03, 0.09, NEGRO, en(0, -0.112, 0.11), r=0.012)
    o.bola(0.026, 0.014, 0.026, LUZ, en(-0.025, -0.13, 0.13), n=12)
    o.bola(0.013, 0.01, 0.013, LUZ, en(0.032, -0.13, 0.1), n=8)
    o.caja(0.05, 0.03, 0.11, LIBREA, en(0.085, -0.02, 0.19, ry=-8), r=0.01)
    if antena:
        o.tubo([(0.1, 0.03, 0.18), (0.11, 0.07, 0.38)], 0.006, METAL, 5)


def enano(o, barba=True, visor=True):
    """Casco minero ancho; la barba asoma por debajo."""
    cara(o, calva=True, barba=barba)
    o.bola(0.115, 0.125, 0.11, PLACA, en(0, 0.005, 0.155), n=22, lat=(-8, 90), e=2.6)
    o.torno([(0.105, 0), (0.126, 0.005), (0.126, 0.03), (0.105, 0.035)], ORO, 24, en(0, 0.005, 0.14, k=(1, 1.08, 1)))
    o.caja(0.06, 0.05, 0.05, METAL, en(0, -0.115, 0.21, rx=-20), r=0.012)
    o.bola(0.02, 0.012, 0.02, LUZ, en(0, -0.145, 0.212), n=10)
    if visor:
        o.caja(0.17, 0.04, 0.04, CRISTAL, en(0, -0.1, 0.125), r=0.016)
    for k in (-1, 1):
        o.caja(0.03, 0.09, 0.1, PLACA, en(k * 0.1, -0.02, 0.09), r=0.012)


def insecto(o):
    """Cabeza de avispa con ojos compuestos."""
    o.bola(0.085, 0.1, 0.085, PLACA, en(0, 0.01, 0.13), n=18)
    for k in (-1, 1):
        o.bola(0.04, 0.05, 0.055, LUZ, en(k * 0.062, -0.05, 0.145, rz=k * 20), n=14)
        o.tubo([(k * 0.03, -0.07, 0.07), (k * 0.06, -0.13, 0.04), (k * 0.015, -0.17, 0.03)], [0.022, 0.016, 0.002], HUESO, 8)
        o.tubo([(k * 0.03, -0.05, 0.2), (k * 0.08, -0.14, 0.32), (k * 0.14, -0.1, 0.42)], [0.01, 0.007, 0.003], NEGRO, 6)
    o.perfil([(-0.02, 0.2), (0.03, 0.3), (0.14, 0.3), (0.1, 0.2)], 0.03, LIBREA, en(rz=90), b=0.01)


def quitina(o, k=1.0):
    """Cráneo alargado del enjambre."""
    with o.grupo(en(k=k)):
        o.loft([(0, -0.12, 0.06), (0, -0.04, 0.12), (0, 0.08, 0.17), (0, 0.2, 0.18), (0, 0.32, 0.14)], [(0.045, 0.04), (0.085, 0.075), (0.11, 0.09), (0.09, 0.07), (0.01, 0.01)], PLACA, n=20, suave=4, arriba=(0, 0, 1))
        for i in range(4):
            o.aro(0.1 - i * 0.008, 0.014, LIBREA, en(0, 0.03 + i * 0.075, 0.165 + i * 0.005, rx=78, k=(1, 0.8, 1)) @ en(rz=180), n=18, k=6, arco=-180)
        o.loft([(0, -0.1, 0.05), (0, -0.17, 0.03), (0, -0.2, 0.04)], [(0.05, 0.035), (0.04, 0.03), (0.02, 0.015)], CARNE, n=12)
        _ojos(o, 0.06, -0.095, 0.095, 0.02, 0.01, 25)
        for i in range(8):
            x = -0.035 + i * 0.01
            o.torno([(0.006, 0), (0.001, 0.035)], HUESO, 5, en(x, -0.185 + abs(x) * 0.6, 0.05))
        for s in (-1, 1):
            o.tubo([(s * 0.06, -0.06, 0.03), (s * 0.09, -0.16, -0.02), (s * 0.04, -0.2, -0.03)], [0.02, 0.014, 0.002], HUESO, 7)


def progenie(o, calva=True):
    """Frente abultada del culto, con crestas óseas."""
    cara(o, calva=True, piel=CARNE)
    for i in range(3):
        o.loft([(-0.05 + i * 0.01, -0.07 + i * 0.03, 0.19 + i * 0.03), (0, -0.088 + i * 0.03, 0.2 + i * 0.032), (0.05 - i * 0.01, -0.07 + i * 0.03, 0.19 + i * 0.03)], [(0.016, 0.014)] * 3, CARNE, n=8, suave=3)


def calavera(o, llamas=False):
    with o.grupo(en(0, 0.0, 0.06, k=1.25)):
        craneo(o)
    o.bola(0.02, 0.014, 0.02, LUZ, en(0.038, -0.088, 0.115), n=8)
    o.bola(0.02, 0.014, 0.02, LUZ, en(-0.038, -0.088, 0.115), n=8)
    o.loft([(0, 0.02, -0.06), (0, 0.01, 0.05)], [0.03, 0.035], HUESO, n=8)
    if llamas:
        for i in range(8):
            a = i * 0.8
            h = 0.3 - 0.02 * i
            o.loft([(math.cos(a) * 0.05, math.sin(a) * 0.06 + 0.02, 0.17), (math.cos(a + 0.6) * 0.09, math.sin(a + 0.6) * 0.09 + 0.05, 0.17 + h * 0.4), (math.cos(a + 1.2) * 0.05, 0.1, 0.17 + h)], [0.04, 0.036, 0.002], LUZ, n=7, suave=3)


def lobo(o, mecanico=False, k=1.0, s=None):
    """Cabeza de can. Vale para mastines, lobos y bestias de presa."""
    p = s if s is not None else (METAL if mecanico else PELO)
    with o.grupo(en(k=k)):
        o.bola(0.11, 0.13, 0.11, p, en(0, 0.02, 0.06), n=18)
        o.loft([(0, -0.06, 0.06), (0, -0.16, 0.035), (0, -0.27, 0.02)], [(0.08, 0.07), (0.055, 0.045), (0.042, 0.032)], p, n=14, suave=3, e=2.4)
        o.loft([(0, -0.06, -0.01), (0, -0.16, -0.035), (0, -0.25, -0.04)], [(0.06, 0.03), (0.042, 0.02), (0.028, 0.014)], p, n=12, suave=2)
        o.bola(0.024, 0.02, 0.018, NEGRO, en(0, -0.28, 0.035), n=9)
        _ojos(o, 0.06, -0.085, 0.09, 0.016, 0.011, 25)
        for i in range(5):
            for q in (-1, 1):
                o.torno([(0.008, 0), (0.001, 0.035)], HUESO, 5, en(q * (0.044 - i * 0.003), -0.13 - i * 0.03, 0.01, rx=180))
        for q in (-1, 1):
            o.perfil([(-0.03, 0), (0.035, 0), (0.0, 0.12)], 0.02, p, en(q * 0.07, 0.04, 0.14, ry=q * 14, rz=q * 15), b=0.007)
