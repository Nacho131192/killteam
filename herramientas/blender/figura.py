"""Monta la miniatura completa a partir de su receta."""
import math
from taller import *
import armas as A
import cabezas as K
import cuerpos as C
from recetas import DOS_MANOS

# Pulgadas finales por unidad de modelo: un soldado de 1,75 queda en 1,55" y un guerrero acorazado en 2".
ESCALA = dict(servo=0.95, plaga=0.97, soldado=0.88, manto=0.92, monja=0.94, barbaro=0.98, agil=0.92, sombra=0.94, orko=1.1, ogro=1.16, cabrio=1.0, ave=0.96, enano=0.98, necro=0.98, traje=1.02, insecto=0.98, mutante=1.12, jinete=1.02,
              serpiente=1.2, patriarca=1.16, garrapato=0.95, dron=1.15, servocraneo=1.15, felino=1.0, centinela=1.25, aracnido=1.15, cuadrupedo=0.92, bicho=1.05)
LARGO = dict(servo=1.22, plaga=1.22, orko=1.35, ogro=1.45, traje=1.15, mutante=1.35, necro=1.12, cabrio=1.1, enano=0.95, barbaro=1.05)

VARIAS = {
    'servo': lambda o: K.servo(o), 'servo_liso': lambda o: K.servo(o, False), 'servo_laurel': lambda o: K.servo(o, laurel=True), 'servo_cresta': K.servo_cresta, 'servo_caos': K.servo_caos, 'servo_alas': K.servo_alas, 'servo_rubrica': K.servo_rubrica,
    'plaga': K.plaga, 'plaga_lisa': lambda o: K.plaga(o, False), 'calavera': K.calavera, 'calavera_llamas': lambda o: K.calavera(o, True),
    'militar': lambda o: K.militar(o), 'militar_gafas': lambda o: K.militar(o, False, False), 'militar_visor': lambda o: K.militar(o, True, False, False), 'militar_progenie': lambda o: (K.progenie(o), o.bola(0.11, 0.128, 0.115, PLACA, en(0, 0.008, 0.155), n=22, lat=(4, 90))),
    'militar_penacho': lambda o: (K.militar(o), o.torno([(0.02, 0), (0.028, 0.05), (0.002, 0.16)], HOJA, 8, en(0, 0, 0.25))), 'cerrado': K.cerrado, 'gran_yelmo': K.gran_yelmo,
    'capucha_sombra': lambda o: K.capucha(o), 'capucha_mascara': lambda o: K.capucha(o, 'mascara'), 'capucha_optica': lambda o: K.capucha(o, 'optica'), 'capucha_cara': lambda o: K.capucha(o, 'cara'), 'capucha_barba': lambda o: (K.capucha(o, 'cara'), K.cara(o, calva=True, barba=True)),
    'capucha_arlequin': lambda o: (K.capucha(o, 'nada'), K.arlequin(o, False)), 'arlequin': K.arlequin,
    'cara_corto': lambda o: K.cara(o), 'cara_cresta': lambda o: K.cara(o, 'cresta'), 'cara_largo': lambda o: K.cara(o, 'largo'), 'cara_melena': lambda o: K.cara(o, 'melena', True), 'cara_barba': lambda o: K.cara(o, 'corto', True), 'cara_halo': lambda o: (K.cara(o, 'largo'), K.halo(o)),
    'cara_gorra': lambda o: (K.cara(o), gorra(o)), 'progenie': K.progenie, 'progenie_gorra': lambda o: (K.progenie(o), gorra(o)),
    'orko': lambda o: K.orko(o), **{f'orko_{t}': (lambda t: lambda o: K.orko(o, t))(t) for t in ('cresta', 'chapa', 'gafas', 'quijada', 'capucha')}, 'ogrete': lambda o: K.ogrete(o), 'ogrete_casco': lambda o: K.ogrete(o, True),
    'cabra': lambda o: K.cabra(o), 'cabra_rectos': lambda o: K.cabra(o, 'rectos'), 'cabra_anchos': lambda o: K.cabra(o, 'anchos'), 'cabra_mascara': lambda o: K.cabra(o, 'curvos', True), 'cabra_casco': lambda o: K.servo_caos(o), 'ave': lambda o: K.ave(o), 'ave_capucha': lambda o: K.ave(o, True, True),
    'elfo': lambda o: K.elfo(o), **{f'elfo_{t}': (lambda t: lambda o: K.elfo(o, t))(t) for t in ('melena', 'aletas', 'pinzas', 'cuernos')}, 'necron': lambda o: K.necron(o), **{f'necron_{t}': (lambda t: lambda o: K.necron(o, t))(t) for t in ('nemes', 'disco', 'cresta', 'ojo')},
    'automata': lambda o: K.automata(o), 'automata_antena': lambda o: (K.automata(o), o.tubo([(0.08, 0.04, 0.18), (0.1, 0.08, 0.42)], 0.007, METAL, 5), o.aro(0.05, 0.008, ORO, en(0.1, 0.08, 0.44, rx=90), n=16)), 'casta': K.casta, 'enano': lambda o: K.enano(o, True, False), 'enano_visor': lambda o: K.enano(o, True, True), 'insecto': K.insecto, 'quitina': K.quitina, 'lobo': lambda o: (K.lobo(o, k=0.9), [o.tubo([(s * 0.07, 0.03, 0.13), (s * 0.18, 0.08, 0.24), (s * 0.17, 0.0, 0.38)], [0.03, 0.024, 0.002], HUESO, 9) for s in (-1, 1)]),
}


def gorra(o):
    """Gorra de oficial de plato ancho."""
    o.torno([(0.095, 0), (0.1, 0.03), (0.135, 0.07), (0.13, 0.085), (0.001, 0.1)], PLACA, 26, en(0, 0.008, 0.185, rx=6, k=(1, 1.12, 1)))
    o.torno([(0.098, 0), (0.104, 0.006), (0.104, 0.03), (0.098, 0.034)], LIBREA, 26, en(0, 0.008, 0.185, rx=6, k=(1, 1.12, 1)))
    C.funda(o, 0, 0.05, [(0.1, 0.112), (0.108, 0.155)], NEGRO, 130, 0.01, m=en(0, 0.0, 0.215, rx=180), nz=4)
    o.perfil([(-0.03, 0), (0.03, 0), (0.04, 0.03), (0, 0.055), (-0.04, 0.03)], 0.014, ORO, en(0, -0.125, 0.215, rx=-8), b=0.004)


def vestir(o, J, R):
    c, cu, E = J['c'], R['c'], R['E']
    emb = R['emb']
    J['emb'] = emb
    ly = (0, 1)
    if cu in ('servo', 'plaga'):
        for k in ly:
            C.servo_pierna(o, J, k, c)
            C.servo_brazo(o, J, k, c)
        salto = R['espalda'] in ('salto', 'servobrazos') or E.get('ligera')
        C.servo_torso(o, J, c, emb, not salto, cu == 'plaga')
        r = 0.155 if E.get('ligera') else 0.18
        C.hombrera(o, J, 0, r, 'pergamino' if R['heroe'] else 'franja' if R['hombro'] in ('emblema', 'lisa') else R['hombro'], PLACA)
        C.hombrera(o, J, 1, r, R['hombro'], LIBREA)
        if R['heroe'] or R['oficio'] in ('arcano', 'estandarte', 'hoja'):
            C.falda(o, J['M0'], 0.07, -0.5, (0.17, 0.155), (0.2, 0.22), TELA2, 4, 0.05, 268 if not R['oficio'] == 'arcano' else 70, 20 if R['oficio'] != 'arcano' else 44, -0.02, slot2=TELA)
        if E.get('pieles'):
            with o.grupo(J['Mc']):
                for i in range(18):
                    a = math.radians(-150 + i * 17.6)
                    p = V3(math.sin(a) * 0.25, -math.cos(a) * 0.2, 0.19)
                    o.tubo([p, p * V3(1.35, 1.35, 1) + V3(0, 0, -0.04), p * V3(1.5, 1.5, 1) + V3(0, 0, -0.17)], [0.055, 0.05, 0.004], PELO, 7)
    elif cu in ('soldado', 'enano'):
        g = PLACA if E.get('grueso') or cu == 'enano' else CUERO
        forja = E.get('forja')
        for k in ly:
            C.tela_pierna(o, J, k, c, TELA, METAL if forja else PLACA if E.get('grueso') or cu == 'enano' or E.get('casco') == 'casta' else None)
            C.tela_brazo(o, J, k, c, TELA, METAL if forja else g, 1.25 if cu == 'enano' else 1.1)
            C.placa_hombro(o, J, k, 0.125 if cu == 'enano' else 0.105 if E.get('grueso') else 0.09, LIBREA if k else PLACA, ORO, 2 if E.get('grueso') else 1)
        C.torso_soldado(o, J, c, TELA, PLACA, emb, 1.05 if cu == 'enano' else 1.0)
        C.petate(o, J)
        if E.get('gaban'): C.falda(o, J['M0'], 0.1, -0.52 if cu == 'soldado' else -0.3, (0.14, 0.12), (0.25, 0.25) if cu == 'soldado' else (0.27, 0.25), TELA, 9, 0.06, 64, 44, 0.06, slot2=CUERO)
        if E.get('toga'): C.falda(o, J['M0'], 0.1, -0.62, (0.14, 0.12), (0.27, 0.27), TELA, 9, 0.07, 46, 46, 0.05, slot2=NEGRO)
    elif cu == 'monja':
        for k in ly:
            C.tela_pierna(o, J, k, c, NEGRO, PLACA, True, 0)
            C.tela_brazo(o, J, k, c, NEGRO, PLACA, 1.1)
            C.hombrera(o, J, k, 0.13, 'lisa', LIBREA if k else PLACA)
        C.torso_soldado(o, J, c, NEGRO, PLACA, emb, 0.98, False)
        C.falda(o, J['M0'], 0.11, -0.72, (0.135, 0.115), (0.3, 0.32), TELA, 10, 0.075, 88, 46, 0.08, slot2=TELA2)
        C.petate(o, J)
    elif cu == 'manto':
        for k in ly:
            C._bota(o, J['pies'][k], 1.0, CUERO, NEGRO, (-1, 1)[k] * 12)
            C.mangas(o, J, k, TELA)
        C.torso_soldado(o, J, c, TELA, PLACA if R['heroe'] else None, emb, 1.0, not R['heroe'])
        C.toga(o, J, c, TELA)
        with o.grupo(J['M0']):
            o.loft([(0, 0, 0.06), (0, 0, 0.115)], [(0.145, 0.122), (0.147, 0.124)], CUERO, n=20)
            o.tubo([(0.06, -0.12, 0.08), (0.08, -0.17, -0.1), (0.07, -0.2, -0.3)], 0.014, ORO, 7)
            A.craneo(o, en(0.07, -0.21, -0.38, k=0.5), HUESO)
            # Estola sobre la toga.
            for s in (-1, 1):
                G = [[(s * 0.085 + x * 0.038, -0.13 - t * 0.155 - 0.01 * math.sin(t * 9), 0.1 - t * 0.68) for x in np.linspace(-1, 1, 4)] for t in np.linspace(0, 1, 9)]
                o.lamina(np.array(G), 0.014, PAPEL if s > 0 else TELA2)
    elif cu in ('barbaro', 'sombra'):
        for k in ly:
            C.tela_pierna(o, J, k, c, TELA, METAL if cu == 'barbaro' else None, True)
            C.tela_brazo(o, J, k, c, TELA, METAL if cu == 'barbaro' else CUERO, 1.25 if cu == 'barbaro' else 0.95, True)
        with o.grupo(J['Mc']):
            w = c['homb']
            o.loft([(0, 0, -c['torso'] + 0.05), (0, -0.004, -0.17), (0, -0.01, 0.0), (0, 0.004, 0.1), (0, 0.01, 0.18)], [(0.115, 0.095), (0.118, 0.1), (w * 0.88, 0.135), (w * 0.85, 0.11), (0.065, 0.062)], PIEL, n=24, e=2.3, suave=5)
            for s in (-1, 1):
                o.bola(0.08, 0.045, 0.058, PIEL, en(s * 0.073, -0.11, 0.03, rz=s * 14), n=16)
                for i in range(3):
                    o.bola(0.036, 0.022, 0.026, PIEL, en(s * 0.034, -0.1, -0.09 - i * 0.055), n=10)
            o.loft([(-0.17, -0.1, 0.1), (-0.05, -0.155, 0.0), (0.1, -0.12, -0.16), (0.12, 0.03, -0.2)], [(0.032, 0.012)] * 4, CUERO, n=8, e=4, suave=4, arriba=(0, -1, 0))
            C.emblema(o, emb, en(-0.02, -0.165, -0.01), 0.8)
        C.petate(o, J)
        C.falda(o, J['M0'], 0.09, -0.42 if cu == 'barbaro' else -0.55, (0.14, 0.12), (0.19, 0.2), TELA2 if cu == 'barbaro' else TELA, 7, 0.09, 200, 24, 0.05)
        if cu == 'barbaro':
            C.placa_hombro(o, J, 0, 0.13, METAL, ORO, 2)
            with o.grupo(J['Mc'] @ en(-c['homb'] - 0.06, 0, c['hz'] + 0.1, ry=-38)):
                for y in (-0.06, 0.06):
                    o.torno([(0.022, 0), (0.001, 0.13)], HUESO, 7, en(0, y, 0))
            if R.get('E', {}).get('c') == 'mutante' or 'mutante' in R['agente']: o.bola(0.13, 0.12, 0.12, CARNE, en(*(J['hom'][1] + V3(0.02, 0.03, 0.03))), n=14)
    elif cu == 'agil':
        for k in ly:
            C.tela_pierna(o, J, k, c, NEGRO, PLACA, True, 0)
            C.tela_brazo(o, J, k, c, NEGRO, PLACA, 0.95)
            C.placa_hombro(o, J, k, 0.1, LIBREA if k else PLACA, ORO, 3)
            with C.tramo(o, J['cad'][k], J['rod'][k]):
                C.funda(o, 0.06, c['muslo'] * 0.85, [(0.098, 0.106), (0.1, 0.108), (0.075, 0.08)], PLACA, 170, 0.016)
        C.torso_soldado(o, J, c, NEGRO, PLACA, emb, 1.0, False)
        for i in range(3):
            with o.grupo(J['Mc']): C.funda(o, -0.34 + i * 0.05, -0.28 + i * 0.05, [(0.13, 0.108), (0.137, 0.115)], PLACA, 200, 0.014, nz=3)
        C.falda(o, J['M0'], 0.08, -0.56, (0.135, 0.115), (0.16, 0.19), TELA2, 4, 0.05, 282, 16, -0.03, slot2=TELA)
        if E.get('gaban'): C.falda(o, J['M0'], 0.1, -0.6, (0.14, 0.12), (0.3, 0.32), TELA, 8, 0.06, 130, 40, 0.14, slot2=TELA2)
        if E.get('arlequin'): C.falda(o, J['M0'], 0.1, -0.42, (0.14, 0.12), (0.36, 0.38), TELA, 13, 0.1, 110, 44, 0.16, slot2=LIBREA)
        if E.get('puas'):
            for k in ly:
                for p, q in ((J['cod'][k], (0, 1, 0.5)), (J['rod'][k], (0, -1, 0.6)), (J['hom'][k] + V3(0, 0, 0.08), ((-1, 1)[k] * 0.8, 0.2, 1))):
                    o.torno([(0.022, 0), (0.001, 0.17)], HOJA, 6, mirar(p, p + np.array(q)))
    elif cu in ('orko', 'ogro'):
        C.orko_cuerpo(o, J, c, E.get('armado', 1) if not R.get('kanijo') else 1)
        if not R.get('kanijo'):
            C.chapa_hombro(o, J, 0, 0.2, cu == 'orko')
            if E.get('armado') == 2 or cu == 'ogro': C.chapa_hombro(o, J, 1, 0.2, False)
    elif cu == 'cabrio':
        for k in ly:
            C.cabrio_pierna(o, J, k, c, PELO, True, METAL if R['heroe'] else None)
            a, b, m = J['hom'][k], J['cod'][k], J['man'][k]
            C.musculo(o, [a, a + (b - a) * 0.4, b], [0.095, 0.105, 0.068])
            C.musculo(o, [b, (b + m) / 2, m], [0.07, 0.085, 0.055])
            with C.tramo(o, b, m):
                o.torno([(0.084, 0), (0.094, 0.01), (0.09, 0.1), (0.076, 0.11)], METAL, 16, en(0, 0, 0.1))
        C.placa_hombro(o, J, 0, 0.15, METAL, LIBREA, 2)
        with o.grupo(J['Mc']):
            o.loft([(0, 0, -0.33), (0, -0.01, -0.16), (0, -0.01, 0.0), (0, 0.03, 0.13), (0, 0.02, 0.2)], [(0.15, 0.12), (0.16, 0.13), (0.26, 0.17), (0.22, 0.14), (0.09, 0.09)], PIEL, n=24, suave=5)
            for s in (-1, 1):
                o.bola(0.1, 0.055, 0.07, PIEL, en(s * 0.1, -0.135, 0.02, rz=s * 14), n=16)
                o.loft([(s * 0.13, -0.13, -0.2), (s * 0.13, -0.19, 0.0), (s * 0.12, 0, 0.18), (s * 0.12, 0.15, -0.05)], [(0.028, 0.012)] * 4, CUERO, n=8, e=4, suave=4, arriba=(0, -1, 0))
            for i in range(22):
                a = math.radians(-120 + i * 11.4)
                p = V3(math.sin(a) * 0.15, 0.04 - math.cos(a) * 0.12, 0.17)
                o.tubo([p, p + V3(math.sin(a) * 0.08, -math.cos(a) * 0.07, -0.03), p + V3(math.sin(a) * 0.12, -math.cos(a) * 0.1, -0.16)], [0.045, 0.04, 0.003], PELO, 6)
            C.emblema(o, emb, en(0, -0.2, -0.03), 1.1)
        C.petate(o, J)
        C.falda(o, J['M0'], 0.08, -0.42, (0.15, 0.125), (0.2, 0.2), TELA2, 6, 0.08, 230, 22, 0, slot2=CUERO)
    elif cu in ('ave', 'insecto'):
        pi = PLACA if cu == 'insecto' else PIEL
        for k in ly:
            C.cabrio_pierna(o, J, k, c, pi, False, None if cu == 'insecto' else CUERO)
            a, b, m = J['hom'][k], J['cod'][k], J['man'][k]
            C.musculo(o, [a, (a + b) / 2, b], [0.065, 0.062, 0.044], pi)
            C.musculo(o, [b, (b + m) / 2, m], [0.045, 0.056, 0.036], pi)
            with C.tramo(o, b, m): C.funda(o, 0.06, 0.2, [0.062, 0.058], CUERO, 300, 0.016)
            C.placa_hombro(o, J, k, 0.09, LIBREA if k else CUERO, ORO, 2)
        with o.grupo(J['Mc']):
            o.loft([(0, 0, -0.32), (0, -0.01, -0.16), (0, -0.01, 0.0), (0, 0.03, 0.12), (0, 0.01, 0.19)], [(0.105, 0.09), (0.11, 0.1), (0.18, 0.13), (0.16, 0.105), (0.06, 0.06)], pi, n=22, suave=5)
            if cu == 'insecto':
                for i in range(4): C.funda(o, -0.3 + i * 0.1, -0.2 + i * 0.1, [(0.125 + i * 0.016, 0.108 + i * 0.012), (0.14 + i * 0.018, 0.124 + i * 0.012)], LIBREA if i % 2 else PLACA, 330, 0.018, nz=3)
                o.loft([(0, 0.08, -0.34), (0, 0.24, -0.5), (0, 0.34, -0.74), (0, 0.26, -0.92)], [0.1, 0.13, 0.09, 0.004], PLACA, n=18, suave=5, pliegue=lambda a, t: 1 + 0.06 * math.sin(t * 40))
            else:
                C.funda(o, -0.18, 0.08, [(0.125, 0.115), (0.19, 0.14), (0.17, 0.12)], CUERO, 190, 0.022)
                o.tubo([(-0.12, -0.08, 0.13), (0, -0.16, 0.04), (0.12, -0.08, 0.13)], 0.01, HUESO, 6)
                for i in range(5): o.torno([(0.014, 0), (0.001, 0.06)], HUESO, 6, en(-0.06 + i * 0.03, -0.155 + abs(i - 2) * 0.016, 0.045 + abs(i - 2) * 0.02, rx=180))
                C.emblema(o, emb, en(0, -0.16, -0.06), 0.6)
        C.petate(o, J)
        C.falda(o, J['M0'], 0.08, -0.36, (0.14, 0.12), (0.17, 0.18), TELA2, 5, 0.08, 250, 18, 0, slot2=CUERO)
        if cu == 'insecto': C.alas(o, J, 'insecto')
    elif cu == 'necro':
        C.necro_cuerpo(o, J, c, R['heroe'] or R.get('tecno'))
        if R.get('tecno'):
            C.falda(o, J['M0'], 0.05, -0.66, (0.13, 0.1), (0.25, 0.25), PLACA, 12, 0.05, 110, 40, 0.06, slot2=METAL)
            with o.grupo(J['Mc']):
                C.funda(o, 0.1, 0.34, [(0.17, 0.15), (0.24, 0.22)], ORO, 200, 0.022, giro=180, nz=5, m=en(0, -0.02, 0))
        if R.get('sicario'): C.falda(o, J['M0'], 0.05, -0.5, (0.13, 0.1), (0.15, 0.17), TELA, 4, 0.05, 280, 16, -0.02)
    elif cu == 'traje':
        C.traje_cuerpo(o, J, c)
    elif cu == 'mutante':
        C.orko_cuerpo(o, J, c, 0)
        o.bola(0.27, 0.25, 0.25, CARNE, en(*(J['pelvis'] + V3(0.02, -0.06, 0.2))), n=24)
        for i in range(16):
            a, z = i * 2.4, (i * 0.37) % 1
            p = J['pelvis'] + V3(math.sin(a) * 0.28, -math.cos(a) * 0.26 - 0.03, 0.08 + z * 0.5)
            o.bola(0.03 + 0.02 * (i % 3) / 2, 0.03, 0.03, LUZ if i % 5 == 0 else CARNE, en(*p), n=9)
        for s in (-1, 1):
            o.torno([(0.06, 0), (0.075, 0.02), (0.07, 0.3), (0.05, 0.32)], METAL, 14, J['Mc'] @ en(s * 0.18, 0.2, 0.0, rx=-16))
            o.tubo([(J['Mc'] @ np.array(q))[:3] for q in ((s * 0.18, 0.2, 0.3, 1), (s * 0.3, 0.05, 0.36, 1), (s * 0.24, -0.2, 0.1, 1))], 0.03, NEGRO, 8)


MANO = dict(servo=(1.35, NEGRO), plaga=(1.35, NEGRO), orko=(1.75, PIEL), ogro=(1.6, PIEL), mutante=(1.6, CARNE), cabrio=(1.25, PIEL), ave=(1.0, PIEL), insecto=(1.0, PLACA), necro=(1.0, METAL), traje=(1.2, NEGRO), enano=(1.15, CUERO), barbaro=(1.1, PIEL), sombra=(1.0, PIEL), jinete=(1.0, CUERO))


def armar(o, J, R):
    cu, L = R['c'], LARGO.get(R['c'], 1.0) * (1.25 if R.get('kanijo') else 1)
    km, sm = MANO.get(cu, (1.0, CUERO))
    if R.get('sicario'): km = 0.95
    d, i = R['d'], R['i']
    fijos = {'puno_energia', 'garras', 'zarpa', 'tenaza'}
    escudos = {'escudo', 'escudo_asalto', 'paves', 'rodela'}
    fn = lambda n: (lambda ob: A.baculo(ob, baculo(R))) if n == 'baculo' else getattr(A, n)
    FUEGO_CORTO = {'pistola', 'pistolon', 'pistola_plasma', 'pistola_fuego', 'piztola'}
    for k, w in ((0, d), (1, i)):
        man, cod = J['man'][k], J['cod'][k]
        M = J['Md'] if k == 0 else J['Mi']
        if w in fijos:
            kk = {'puno_energia': 1.25, 'garras': 1.15, 'zarpa': 1.15, 'tenaza': 1.0}[w] * (L if cu != 'servo' else 1.08)
            C.pon(o, marco_mano(cod, man) @ en(k=kk), getattr(A, w))
            continue
        arma_fuego = w in DOS_MANOS or w in FUEGO_CORTO
        if k == 0 and arma_fuego and 'gd' not in J['pose']: M = J['Mpg']
        if k == 1 and arma_fuego and 'Mig' in J: M = J['Mig']
        C.dedos(o, M, km, sm, not arma_fuego and 'gd' not in J['pose'])
        if w in escudos:
            C.pon(o, en(man[0] + 0.02, man[1] - 0.09, man[2] + 0.06, rz=12, k=L), fn(w))
        elif w:
            C.pon(o, M @ en(k=L), fn(w))
    if 'auspex' in R['extra']:
        C.pon(o, J['M0'] @ en(0.2, -0.05, -0.06, rz=-70, k=0.9), A.auspex)


def marco_mano(cod, man):
    return C.marco_filo(man, man - cod, (0, -0.3, -1))


def baculo(R):
    return {'necro': 'orbe', 'cabrio': 'totem', 'orko': 'totem', 'jinete': 'luna', 'agil': 'luna', 'ave': 'totem'}.get(R['c']) or ('craneo' if R['emb'] in ('craneo', 'moscas') else 'cuernos' if R['emb'] in ('estrella', 'gema') else 'engranaje' if R['E'].get('forja') else 'orbe' if R['oficio'] == 'mando' else 'rueda')


def humano(o, R):
    cu = R['c']
    lin = {'plaga': 'servo', 'monja': 'agil', 'barbaro': 'cabrio', 'sombra': 'agil', 'mutante': 'ogro'}.get(cu, cu)
    J = C.esqueleto(C.LINAJES[lin], R['pose'], R['rodilla'])
    if R.get('kanijo'): J['c']['kc'] *= 1.25
    vestir(o, J, R)
    armar(o, J, R)
    with o.grupo(J['Mk'] @ en(k=1.16 if cu in ('soldado', 'manto', 'monja', 'agil', 'sombra', 'barbaro', 'enano') else 1.25 if R.get('kanijo') else 1.06)):
        VARIAS[R['cabeza']](o)
    w = J['c']['homb']
    if R['capa'] and cu not in ('traje', 'insecto', 'necro') and R['espalda'] not in ('salto',):
        alto = J['pelvis'][2] + J['c']['torso']
        y = 0.34 if cu in ('servo', 'plaga') and not R['E'].get('ligera') else 0.17
        if cu == 'orko' or cu == 'ogro': y = 0.24
        C.capa(o, J, w * (0.95 if R['capa'] == 'mando' else 1.05), alto * (0.94 if R['capa'] == 'mando' else 0.72), TELA2 if R['capa'] == 'mando' else TELA, TELA if R['capa'] == 'mando' else CUERO, 0.2, y, R['capa'] == 'mando')
    if R['espalda']: C.espalda(o, J, R['espalda'], 1.25 if cu in ('servo', 'plaga', 'orko', 'ogro', 'mutante') else 1.0)
    if cu == 'servo' and R['equipo'] == 'murderwing' and R['oficio'] in ('garra', 'arcano'): C.alas(o, J, 'pluma')
    return J['Mk'][2, 3] + 0.13 * J['c']['kc'] * 1.1


def figura(R, seg=1.0, fino=True):
    """Devuelve la obra, ya en pulgadas, y la altura de los ojos sobre la peana."""
    o = Obra(seg, fino)
    cu, t = R['c'], R.get('tipo')
    k = ESCALA[cu] * R['k'] * (1.06 if R['heroe'] and cu in ('servo', 'plaga', 'soldado', 'orko', 'cabrio') else 1)
    if cu == 'servo' and R['peana'] >= 40: k *= 1.1
    if cu == 'orko' and R['peana'] >= 40: k *= 1.1
    if cu == 'cuadrupedo': k *= {50: 1.55, 32: 1.05, 28: 1.05}.get(R['peana'], 0.84)
    if cu == 'aracnido' and R['peana'] < 28: k *= 0.72
    if cu == 'aracnido' and R['peana'] == 28: k *= 0.86
    if cu == 'bicho' and R['peana'] <= 25: k *= 0.86
    with o.grupo(en(k=k)):
        if cu == 'garrapato': ojo = C.garrapato(o, True)
        elif cu == 'dron': ojo = C.dron(o, t)
        elif cu == 'servocraneo': ojo = C.servocraneo(o, t)
        elif cu == 'felino': ojo = C.felino(o)
        elif cu == 'centinela': ojo = C.centinela(o)
        elif cu == 'aracnido': ojo = C.aracnido(o, R['peana'] >= 40, t)
        elif cu == 'cuadrupedo': ojo = C.cuadrupedo(o, t)
        elif cu == 'bicho': ojo = C.bicho(o, t)
        elif cu == 'patriarca': ojo = C.patriarca(o)
        elif cu == 'serpiente': ojo = C.serpiente(o, t)
        elif cu == 'jinete':
            silla = C.montura(o)
            with o.grupo(en(0, 0.12, silla - 0.9 + 0.02)):
                # Jinete a horcajadas: se abren las piernas hacia los flancos.
                J = C.esqueleto(C.LINAJES['agil'], R['pose'] if R['pose'] != 'apunta' else 'porte')
                for q, s in ((0, -1), (1, 1)):
                    J['rod'][q] = J['cad'][q] + V3(s * 0.24, -0.3, -0.14)
                    J['pies'][q] = J['rod'][q] + V3(s * 0.06, 0.1, -0.44)
                J['c']['muslo'] = float(np.linalg.norm(J['rod'][0] - J['cad'][0]))
                R2 = {**R, 'c': 'agil'}
                vestir(o, J, {**R2, 'E': {}})
                armar(o, J, R2)
                with o.grupo(J['Mk'] @ en(k=1.15)): VARIAS[R['cabeza']](o)
                C.capa(o, J, 0.2, 0.8, TELA2, TELA, 0.34, 0.16)
            ojo = silla - 0.88 + J['Mk'][2, 3] + 0.13
        else: ojo = humano(o, R)
    # Nada atraviesa la peana: faldones y capas se posan en ella.
    for v in o.v: np.maximum(v[:, 2], 0.004, out=v[:, 2])
    return o, ojo * k
