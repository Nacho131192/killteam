"""Pintura de exposición con nodos de Cycles. Un material por ranura, con tres salidas que se hornean por separado:

  albedo  color pintado, con huecos sucios, cantos gastados, calcas y barro;
  orm     R oclusión, G rugosidad, B metal, con los mismos desconchones que el color;
  normal  microrrelieve: trama, grano, grietas, arañazos y golpes.

El tono del bando no se conoce al hornear, porque una misma figura sirve para los dos lados. Las ranuras LIBREA y TELA2 se
pintan en gris y la web las tiñe: el gris medio es 0,35 lineal y lo que pasa de 0,7 queda como heráldica clara sin teñir.
"""
import math
import bpy
import numpy as np
from taller import *

GRIS = (0.35, 0.35, 0.35)
lin = lambda h: tuple(((int(h[i:i + 2], 16) / 255) + 0.055) ** 2.4 / 1.055 ** 2.4 if int(h[i:i + 2], 16) > 10 else int(h[i:i + 2], 16) / 255 / 12.92 for i in (1, 3, 5))


class Red:
    """Atajos para encadenar nodos como si fueran cuentas."""

    def __init__(s, m):
        m.use_nodes = True
        s.t = m.node_tree
        s.t.nodes.clear()
        s.sal = s.t.nodes.new('ShaderNodeOutputMaterial')
        g = s.t.nodes.new('ShaderNodeNewGeometry')
        s.pos, s.nor = g.outputs['Position'], g.outputs['Normal']

    def pon(s, x, v):
        if hasattr(v, 'is_output') or isinstance(v, bpy.types.NodeSocket): s.t.links.new(v, x)
        else:
            try: x.default_value = v
            except (TypeError, ValueError): x.default_value = (v, v, v, 1) if isinstance(v, (int, float)) else (*v, 1)

    def mat(s, op, a, b=0.0, c=0.0, tope=False):
        n = s.t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = tope
        for i, v in enumerate((a, b, c)): s.pon(n.inputs[i], v)
        return n.outputs[0]

    def mas(s, a, b): return s.mat('ADD', a, b)
    def por(s, a, b): return s.mat('MULTIPLY', a, b)
    def menos(s, a, b): return s.mat('SUBTRACT', a, b)
    def uno(s, a): return s.mat('SUBTRACT', 1.0, a)

    def rampa(s, x, a, b):
        n = s.t.nodes.new('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'
        for i, v in enumerate((x, a, b, 0.0, 1.0)): s.pon(n.inputs[i], v)
        return n.outputs[0]

    def mezcla(s, f, a, b, modo='MIX'):
        n = s.t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = modo; n.clamp_factor = True
        e = [i for i in n.inputs if i.enabled]
        s.pon(e[0], f); s.pon(e[1], a); s.pon(e[2], b)
        return next(o for o in n.outputs if o.enabled)

    def escala(s, v):
        n = s.t.nodes.new('ShaderNodeVectorMath'); n.operation = 'MULTIPLY'; s.pon(n.inputs[0], s.pos); n.inputs[1].default_value = v
        return n.outputs[0]

    def ruido(s, e, d=4.0, v=None, dist=0.0):
        n = s.t.nodes.new('ShaderNodeTexNoise'); s.pon(n.inputs['Vector'], v or s.pos)
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Distortion'].default_value = e, d, dist
        return n.outputs[0]

    def celdas(s, e, borde=True):
        n = s.t.nodes.new('ShaderNodeTexVoronoi'); n.feature = 'DISTANCE_TO_EDGE' if borde else 'F1'; s.pon(n.inputs['Vector'], s.pos); n.inputs['Scale'].default_value = e
        return n.outputs['Distance']

    def ejes(s, v=None):
        n = s.t.nodes.new('ShaderNodeSeparateXYZ'); s.pon(n.inputs[0], v or s.pos)
        return n.outputs

    def punto(s, v, w):
        n = s.t.nodes.new('ShaderNodeVectorMath'); n.operation = 'DOT_PRODUCT'; s.pon(n.inputs[0], v)
        if isinstance(w, tuple): n.inputs[1].default_value = w
        else: s.pon(n.inputs[1], w)
        return n.outputs['Value']

    def hueco(s, d, m=6):
        n = s.t.nodes.new('ShaderNodeAmbientOcclusion'); n.samples = m; s.pon(n.inputs['Distance'], d)
        return n.outputs['AO']

    def rgb(s, r, g, b):
        n = s.t.nodes.new('ShaderNodeCombineColor')
        for i, v in enumerate((r, g, b)): s.pon(n.inputs[i], v)
        return n.outputs[0]


def _calcas(r, calcas, hoja, orden, R):
    """Máscara de todos los dibujos proyectados sobre la figura."""
    total = None
    oficio = R['oficio']
    num = f"n{R.get('orden', 1)}"
    for tipo, M, an, al, hondo in calcas:
        n = {'numeral': num, 'oficio': oficio}.get(tipo, tipo)
        if n not in orden: continue
        k = orden.index(n)
        ex, ey, ez = (M[:3, i] for i in range(3))
        e = [float(np.linalg.norm(v)) for v in (ex, ey, ez)]
        u = [v / max(1e-9, l) for v, l in zip((ex, ey, ez), e)]
        o = M[:3, 3]
        co = [r.mas(r.punto(r.pos, tuple(float(x) for x in u[i])), -float(u[i] @ o)) for i in range(3)]
        x = r.mas(r.por(co[0], 1 / (an * e[0])), 0.5)
        z = r.mas(r.por(co[2], 1 / (al * e[2])), 0.5)
        dentro = r.por(r.por(r.mat('COMPARE', x, 0.5, 0.49), r.mat('COMPARE', z, 0.5, 0.49)), r.mat('COMPARE', co[1], 0.0, hondo * e[1]))
        cara = r.rampa(r.punto(r.nor, tuple(float(-v) for v in u[1])), 0.15, 0.4)
        v = r.t.nodes.new('ShaderNodeCombineXYZ')
        r.pon(v.inputs[0], r.por(r.mas(x, k % 6), 1 / 6)); r.pon(v.inputs[1], r.mas(r.por(z, 1 / 6), 1 - (k // 6 + 1) / 6))
        t = r.t.nodes.new('ShaderNodeTexImage'); t.image = hoja; t.extension = 'CLIP'; r.pon(t.inputs[0], v.outputs[0])
        m = r.por(r.por(dentro, cara), t.outputs['Color'])
        total = m if total is None else r.mat('MAXIMUM', total, m)
    return total


CLASE = {PLACA: 'pintura', LIBREA: 'pintura', METAL: 'acero', ORO: 'laton', TELA: 'tela', TELA2: 'gala', CUERO: 'cuero', PIEL: 'piel', HUESO: 'hueso', NEGRO: 'goma', LUZ: 'luz', PAPEL: 'papel', CARNE: 'carne', HOJA: 'filo', PELO: 'pelo', CRISTAL: 'cristal'}
FIJOS = {HUESO: '#d9ccab', NEGRO: '#1b1d21', PAPEL: '#d9cba6', HOJA: '#aab3bb', CRISTAL: '#7fa6b8'}


def material(slot, P, R, calcas, hoja, orden, alto):
    m = bpy.data.materials.new(f'pintura-{slot}')
    r = Red(m)
    cl = CLASE[slot]
    if slot == PLACA and R['c'] in ('serpiente', 'insecto', 'patriarca', 'bicho'): cl = 'quitina'
    if slot == PLACA and R['c'] in ('necro', 'aracnido') and not R.get('sicario'): cl = 'vivo'
    base = {PLACA: P['placa'], METAL: P['metal'], ORO: P['oro'], TELA: P['tela'], CUERO: P['cuero'], PIEL: P['piel'], LUZ: P['luz'], CARNE: P['carne'], PELO: P['pelo'], **FIJOS}.get(slot)
    base = GRIS if slot in (LIBREA, TELA2) else lin(base)
    astartes = bool(R.get('real')) and R['c'] in ('servo', 'plaga', 'soldado')
    tenue = lambda k: tuple(min(1, c * k) for c in base)
    g1, g2, g3 = r.ruido(2.6, 5), r.ruido(17, 6), r.ruido(95, 3)
    z = r.ejes()
    hondo = r.hueco(0.07, 8)
    cav = r.uno(r.rampa(hondo, 0.3, 0.92))
    b = r.t.nodes.new('ShaderNodeBevel'); b.samples = 6; b.inputs['Radius'].default_value = 0.014
    canto = r.por(r.rampa(r.uno(r.punto(b.outputs[0], r.nor)), 0.012, 0.16), r.rampa(hondo, 0.55, 0.85))
    gasto = r.rampa(r.mas(canto, r.por(r.menos(g2, 0.5), 0.9)), 0.3, 0.75)
    barro = r.por(r.uno(r.rampa(r.mas(z[2], r.por(r.menos(g1, 0.5), 0.4)), 0.02, alto * 0.2)), r.rampa(g2, 0.35, 0.7))
    chorro = r.por(r.rampa(r.ruido(1, 4, r.escala((19, 19, 1.7))), 0.52, 0.72), r.rampa(g1, 0.35, 0.65))
    tono = r.mezcla(g1, tenue(0.72), tenue(1.18))
    rug, met, alt = 0.5, 0.0, r.por(g2, 0.0)
    plaga = R['c'] == 'plaga'
    oscuro = (0.085, 0.036, 0.014) if plaga else tuple(x * 0.13 + 0.004 for x in base) if astartes and cl == 'pintura' else (0.05, 0.032, 0.022)

    if cl in ('pintura', 'quitina', 'vivo'):
        # Veladuras: más claro arriba, más frío abajo y moteado de pincel seco.
        c = r.mezcla(r.por(r.menos(g2, 0.3), 0.5), tono, tenue(0.8)); arriba = r.rampa(r.ejes(r.nor)[2], -0.5, 0.9); c = r.mezcla(r.por(arriba, 0.3), r.mezcla(r.por(r.uno(arriba), 0.3), c, tuple(x * k for x, k in zip(base, (0.55, 0.6, 0.78)))), tuple(min(1, x * 1.45 + 0.02) for x in base)); c = r.mezcla(r.por(r.rampa(g3, 0.55, 0.8), 0.16), c, tenue(1.5))
        if cl == 'quitina':
            v = r.ruido(1, 5, r.escala((26, 26, 5)), 1.2)
            c = r.mezcla(r.rampa(v, 0.42, 0.62), c, tenue(1.9)); c = r.mezcla(r.por(canto, 0.9), c, (0.62, 0.5, 0.36)); alt = r.mas(r.por(v, 0.7), r.por(g3, 0.1)); rug = r.mas(0.26, r.por(g2, 0.2))
        elif cl == 'vivo':
            v = r.celdas(13); linea = r.uno(r.rampa(v, 0.004, 0.02))
            c = r.mezcla(r.por(linea, 0.75), c, tuple(x * 0.5 for x in lin(P['luz']))); alt = r.por(linea, -0.7); rug, met = r.mas(0.28, r.por(g2, 0.25)), 0.75
        else:
            alt = r.mas(r.por(g3, 0.12), r.por(r.rampa(r.ruido(7, 2), 0.3, 0.34), 0.0)); rug = r.mas(0.36, r.por(g2, 0.22)); met = 0.12
        cal = _calcas(r, calcas, hoja, orden, R)
        if cal is not None:
            # La calca se cuartea donde la pintura ya no agarra.
            cal = r.por(cal, r.rampa(r.mas(g2, r.por(g3, 0.25)), 0.38, 0.5))
            clara = sum(base) / 3 > 0.42 and slot == PLACA
            c = r.mezcla(cal, c, (0.035, 0.03, 0.03) if clara else (0.86, 0.8, 0.66)); rug = r.mas(rug, r.por(cal, 0.14))
        if astartes:
            # Ceramita de vitrina: sombras frías bajo cada placa, luz en las caras altas, filo claro y arañazos de pincel fino.
            lado_ = r.rampa(r.punto(r.nor, (-0.35, -0.55, 0.75)), -0.55, 0.95); fondo_ = tuple(x * k for x, k in zip(base, (0.34, 0.26, 0.2) if plaga else (0.2, 0.24, 0.4))); c = r.mezcla(r.por(r.uno(lado_), 0.9), c, fondo_); c = r.mezcla(r.por(r.rampa(lado_, 0.6, 1.0), 0.55), c, tuple(min(1, x * 2.1 + 0.06) for x in base)); c = r.mezcla(r.por(r.uno(r.rampa(r.hueco(0.3, 8), 0.35, 0.85)), 0.7), c, fondo_)
            if plaga: c = r.mezcla(r.por(r.rampa(r.ruido(6, 5, None, 0.6), 0.5, 0.66), 0.5), c, (0.16, 0.062, 0.022))
            ray = None
            for v, e in (((7, 7, 150), 1.0), ((130, 9, 9), 1.3), ((9, 120, 40), 0.9)):
                n = r.ruido(e, 2, r.escala(v), 0.25); x = r.por(r.uno(r.rampa(r.mat('ABSOLUTE', r.menos(n, 0.5)), 0.0, 0.016)), r.rampa(r.ruido(5.5, 3, None, 0.4), 0.52, 0.66)); ray = x if ray is None else r.mat('MAXIMUM', ray, x)
            c = r.mezcla(r.por(ray, 0.3), c, tuple(min(1, x * 2.6 + 0.1) for x in base)); alt = r.menos(alt, r.por(ray, 0.22)); rug = r.mas(0.25, r.por(g2, 0.2)); met = 0.3 if slot == PLACA else 0.15
        c = r.mezcla(r.por(canto, 0.85 if astartes else 0.42), c, tuple(min(1, x * 2.9 + 0.2) for x in base) if astartes else r.mezcla(0.5, tenue(1.6), (0.75, 0.75, 0.75)) if slot == PLACA else (0.6, 0.6, 0.6))
        if cl == 'pintura':
            # Desconchón: borde de imprimación oscura y acero vivo dentro.
            pico = r.mas(r.por(canto, 0.95 if astartes else 1.15), r.menos(r.ruido(34, 4), 0.5)); impr, acero = r.rampa(pico, 0.55 if astartes else 0.4, 0.62 if astartes else 0.47), r.rampa(pico, 0.64 if astartes else 0.5, 0.7 if astartes else 0.56)
            suelto = r.por(r.rampa(r.ruido(14 if astartes else 9, 6), 0.69 if astartes else 0.655, 0.705 if astartes else 0.675), r.rampa(g1, 0.47, 0.55)); impr, acero = r.mat('MAXIMUM', impr, suelto), r.mat('MAXIMUM', acero, r.por(suelto, 0.55))
            c = r.mezcla(impr, c, (0.055, 0.045, 0.042)); c = r.mezcla(acero, c, (0.4, 0.4, 0.41)); met = r.mat('MAXIMUM', met, acero); rug = r.mezcla(acero, rug, 0.33); alt = r.menos(alt, r.por(impr, 0.5))
        c = r.mezcla(r.por(chorro, 0.42), c, oscuro); c = r.mezcla(r.por(cav, 0.82), c, oscuro)
    elif cl in ('acero', 'filo'):
        ray = r.ruido(1, 4, r.escala((60, 60, 9)))
        c = r.mezcla(r.rampa(g1, 0.35, 0.7), tenue(0.6), tenue(1.05)) if cl == 'filo' else r.mezcla(r.rampa(g1, 0.3, 0.7), (base[0] * 0.36, base[1] * 0.42, base[2] * 0.56), tenue(0.62))
        c = r.mezcla(r.por(canto, 0.85), c, (0.66, 0.67, 0.69)); oxido = r.por(r.rampa(r.mas(r.por(cav, 0.6), g2), 0.72, 0.95), 0.8 if cl == 'acero' else 0.35)
        c = r.mezcla(oxido, c, r.mezcla(g3, (0.16, 0.055, 0.02), (0.34, 0.13, 0.045))); c = r.mezcla(r.por(cav, 0.6), c, (0.02, 0.018, 0.018))
        rug = r.mezcla(oxido, r.mas(0.22 if cl == 'filo' else 0.3, r.por(ray, 0.3)), 0.88); met = r.por(r.uno(r.por(oxido, 0.9)), 0.97); alt = r.mas(r.por(ray, 0.25), r.por(oxido, 0.4))
    elif cl == 'laton':
        c = r.mezcla(g1, tenue(0.7), tenue(1.2)); verde = r.por(r.rampa(r.mas(r.por(cav, 0.8), r.por(g2, 0.5)), 0.5, 0.85), 0.75)
        c = r.mezcla(r.por(canto, 0.8), c, (0.86, 0.66, 0.34)); c = r.mezcla(r.por(cav, 0.7), c, (0.07, 0.035, 0.015)); c = r.mezcla(r.por(verde, 0.5), c, (0.07, 0.2, 0.15))
        rug = r.mas(r.por(g2, 0.25), r.mas(0.24, r.por(verde, 0.4))); met = r.uno(r.por(verde, 0.65)); alt = r.por(g3, 0.16)
    elif cl in ('tela', 'gala'):
        w = r.mas(r.mat('SINE', r.por(r.mas(z[0], z[1]), 420)), r.mat('SINE', r.por(z[2], 420)))
        arruga = r.ruido(1, 5, r.escala((9, 9, 3.4)), 0.8)
        c = r.mezcla(r.rampa(arruga, 0.35, 0.68), tenue(0.55), tenue(1.25)); c = r.mezcla(r.por(r.rampa(g2, 0.55, 0.75), 0.25), c, tenue(0.5)); c = r.mezcla(r.por(canto, 0.55), c, tenue(1.9))
        cal = _calcas(r, [q for q in calcas if q[0] in ('emblema', 'numeral')], hoja, orden, R) if cl == 'gala' else None
        if cal is not None: c = r.mezcla(r.por(cal, r.rampa(g2, 0.3, 0.42)), c, (0.84, 0.76, 0.58))
        c = r.mezcla(r.por(cav, 0.75), c, tenue(0.14)); rug = r.mas(0.84, r.por(g2, 0.14)); alt = r.mas(r.por(w, 0.16), r.por(arruga, 2.6))
    elif cl == 'cuero':
        v = r.celdas(30); gr = r.uno(r.rampa(v, 0.0, 0.03))
        c = r.mezcla(r.por(gr, 0.7), tono, tenue(0.3)); c = r.mezcla(r.por(gasto, 0.6), c, (min(1, base[0] * 2.3 + 0.07), base[1] * 2.1 + 0.05, base[2] * 1.9 + 0.03)); c = r.mezcla(r.por(cav, 0.8), c, tenue(0.15)); rug = r.mas(0.44, r.por(g2, 0.35)); alt = r.menos(r.por(g3, 0.3), r.por(gr, 0.7))
    elif cl in ('piel', 'carne'):
        v = r.ruido(1, 4, r.escala((9, 9, 9)), 2.5); vena = r.uno(r.rampa(r.mat('ABSOLUTE', r.menos(v, 0.5)), 0.0, 0.035))
        c = r.mezcla(r.rampa(g1, 0.35, 0.7), tenue(0.8), (min(1, base[0] * 1.3), base[1] * 1.08, base[2] * 1.02)); c = r.mezcla(r.por(r.rampa(g2, 0.56, 0.74), 0.4), c, (min(1, base[0] * 1.25 + 0.05), base[1] * 0.6, base[2] * 0.5))
        c = r.mezcla(r.por(vena, 0.5 if cl == 'carne' else 0.16), c, (base[0] * 0.5, base[1] * 0.35, base[2] * 0.5)); c = r.mezcla(r.por(canto, 0.5), c, tenue(1.5)); c = r.mezcla(r.por(cav, 0.8), c, (base[0] * 0.28, base[1] * 0.14, base[2] * 0.12))
        rug = r.mas(0.32 if cl == 'carne' else 0.46, r.por(g2, 0.25)); alt = r.mas(r.por(r.celdas(75, False), 0.35), r.mas(r.por(vena, 0.6 if cl == 'carne' else 0.2), r.por(g2, 0.35)))
    elif cl == 'hueso':
        gr = r.uno(r.rampa(r.celdas(15), 0.0, 0.016)); vt = r.ruido(1, 4, r.escala((40, 40, 6)))
        c = r.mezcla(vt, tenue(0.66), tenue(1.1)); c = r.mezcla(r.por(gr, 0.7), c, (0.13, 0.08, 0.04)); c = r.mezcla(r.por(cav, 0.85), c, (0.11, 0.06, 0.03)); rug = r.mas(0.5, r.por(g2, 0.25)); alt = r.menos(r.por(vt, 0.5), r.por(gr, 0.8))
    elif cl == 'goma':
        c = r.mezcla(gasto, tono, (0.1, 0.1, 0.11)); c = r.mezcla(r.por(cav, 0.6), c, (0.004, 0.004, 0.005)); rug = r.mas(0.5, r.por(g2, 0.3)); alt = r.por(g3, 0.25)
    elif cl == 'papel':
        reng = r.por(z[2], 1 / 0.0165); pal = r.ruido(1, 2, r.escala((95, 95, 60))); tinta = r.por(r.mat('COMPARE', r.mat('FRACT', reng), 0.5, 0.2), r.rampa(pal, 0.43, 0.5))
        c = r.mezcla(g1, tenue(0.7), tenue(1.05)); c = r.mezcla(r.por(tinta, 0.85), c, (0.07, 0.03, 0.02)); c = r.mezcla(r.por(canto, 0.6), c, (0.26, 0.14, 0.06)); rug = 0.88; alt = r.por(g2, 0.4)
    elif cl == 'pelo':
        h = r.ruido(1, 4, r.escala((170, 170, 17)), 0.7); c = r.mezcla(r.rampa(h, 0.3, 0.7), tenue(0.66), tenue(1.35)); c = r.mezcla(r.por(r.rampa(g1, 0.4, 0.65), 0.35), c, tenue(0.55)); c = r.mezcla(r.por(cav, 0.8), c, tenue(0.16)); rug = 0.68; alt = r.por(h, 1.2)
    elif cl == 'luz':
        c = r.mezcla(r.rampa(g2, 0.3, 0.75), tenue(0.75), tuple(x * 0.5 + 0.5 for x in base)); c = r.mezcla(r.por(cav, 0.35), c, tenue(0.35)); rug = 0.25
    else:
        c = r.mezcla(r.rampa(z[2], 0, alto), tenue(0.5), tenue(1.3)); c = r.mezcla(r.por(canto, 0.7), c, (0.9, 0.95, 1)); rug = r.mas(0.06, r.por(r.rampa(g2, 0.55, 0.8), 0.25))
    if cl not in ('luz', 'cristal'):
        c = r.mezcla(r.por(barro, 0.66), c, r.mezcla(g2, (0.06, 0.045, 0.03), (0.15, 0.118, 0.082))); rug = r.mezcla(r.por(barro, 0.8), rug, 0.93); met = r.por(met, r.uno(r.por(barro, 0.8)))

    al = r.t.nodes.new('ShaderNodeEmission'); r.pon(al.inputs[0], c)
    orm = r.t.nodes.new('ShaderNodeEmission'); r.pon(orm.inputs[0], r.rgb(r.hueco(0.6, 12), rug, met))
    bu = r.t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = 0.55; bu.inputs['Distance'].default_value = 0.006; r.pon(bu.inputs['Height'], alt)
    dif = r.t.nodes.new('ShaderNodeBsdfDiffuse'); r.pon(dif.inputs['Normal'], bu.outputs[0])
    m['salidas'] = [al.name, orm.name, dif.name]
    # Para las láminas de revisión: el material completo, con dispersión bajo la superficie en piel, cera y tela.
    bs = r.t.nodes.new('ShaderNodeBsdfPrincipled'); r.pon(bs.inputs['Base Color'], c if slot not in (LIBREA, TELA2) else r.mezcla(1.0, c, (2.6, 1.75, 0.55), 'MULTIPLY')); r.pon(bs.inputs['Roughness'], rug); r.pon(bs.inputs['Metallic'], met); r.pon(bs.inputs['Normal'], bu.outputs[0])
    if cl in ('piel', 'carne'): bs.inputs['Subsurface Weight'].default_value = 0.35; bs.inputs['Subsurface Radius'].default_value = (0.05, 0.02, 0.012)
    if cl == 'luz': r.pon(bs.inputs['Emission Color'], c); bs.inputs['Emission Strength'].default_value = 3
    r.t.links.new(bs.outputs[0], r.sal.inputs[0]); m['completo'] = bs.name
    return m


def salida(mats, cual):
    """Conecta en todos los materiales la salida que toca hornear: 0 albedo, 1 orm, 2 normal."""
    for m in mats:
        t = m.node_tree
        t.links.new(t.nodes[m['salidas'][cual]].outputs[0], next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
