import { describe, expect, it } from 'vitest'
import kasrkin from '../src/data/equipos/kasrkin.json'
import plaga from '../src/data/equipos/plague-marines.json'
import type { Equipo } from '../src/tipos'
import { interpretarReglas } from '../src/motor/reglasArma'
import { ajustarImpactar, contarDefensa, guardarAtaque, leer, repartirDefensa, reservaDefensa, resistir, tirarAtaque, type Dado } from '../src/motor/dados'
import { jugadasPosibles, resolverJugada, type Lucha } from '../src/motor/combate'
import { costeRuta, evaluarVision } from '../src/motor/geometria'
import * as M from '../src/motor/partida'

const K = kasrkin as unknown as Equipo, P = plaga as unknown as Equipo
const dados = (...v: (number | null)[]): Dado[] => v.map((valor) => ({ valor, repetido: false }))
const R = (...t: string[]) => interpretarReglas(t)

describe('reglas de arma', () => {
  it('interpreta los textos en español', () => {
    const r = R('Alcance 8"', 'Letal 5+', 'Penetración 1', 'Sobrecalentamiento', '1" Devastadora 3', 'Pesada (solo Correr)', 'Veneno*')
    expect(r).toMatchObject({ alcance: 8, letal: 5, penetracion: 1, sobrecalentamiento: true, devastadora: 3, devastadoraRadio: 1, pesada: 'correr', veneno: true })
    expect(R('Críticos de penetración 1')).toMatchObject({ penetracion: 0, criticosPenetracion: 1 })
    expect(R('Certera 1', 'Certera 1').certera).toBe(2)
    expect(R('Algo raro').otras).toEqual(['Algo raro'])
  })
  it('todas las reglas de los equipos integrados se entienden', () => {
    const sueltas = [...K.agentes, ...P.agentes].flatMap((a) => a.armas).flatMap((w) => interpretarReglas(w.reglas).otras)
    expect([...new Set(sueltas)]).toEqual(['Psíquica'])
  })
})

describe('disparo', () => {
  it('6 siempre crítico, 1 siempre falla', () => {
    expect(leer({ valor: 1, repetido: false }, 2)).toBe('fallo')
    expect(leer({ valor: 6, repetido: false }, 6)).toBe('critico')
    expect(leer({ valor: 5, repetido: false }, 3, 5)).toBe('critico')
    expect(ajustarImpactar(6, 1)).toBe(6)
  })
  it('Certera guarda sin tirar', () => expect(tirarAtaque(4, R('Certera 1'), () => 0).filter((d) => d.valor === null)).toHaveLength(1))
  it('Severa, Desgarradora y Castigadora', () => {
    expect(guardarAtaque(dados(3, 4, 1, 2), 3, R('Severa')).exitos).toEqual({ criticos: 1, normales: 1 })
    expect(guardarAtaque(dados(6, 4, 1, 2), 3, R('Desgarradora')).exitos).toEqual({ criticos: 2, normales: 0 })
    expect(guardarAtaque(dados(6, 4, 1, 2), 3, R('Castigadora')).exitos).toEqual({ criticos: 1, normales: 2 })
    // Severa no activa las otras dos
    expect(guardarAtaque(dados(3, 4, 1, 2), 3, R('Severa', 'Castigadora', 'Desgarradora')).exitos).toEqual({ criticos: 1, normales: 1 })
  })
  it('ofuscado: sin críticos y un éxito menos', () => expect(guardarAtaque(dados(6, 6, 4, 1), 3, R('Severa'), true).exitos).toEqual({ criticos: 0, normales: 2 }))
  it('Penetración y cobertura', () => {
    expect(reservaDefensa(R('Penetración 1'), { criticos: 0, normales: 2 }, { salvacion: 4, cobertura: true })).toMatchObject({ total: 2, guardados: 1 })
    expect(reservaDefensa(R('Críticos de penetración 1'), { criticos: 0, normales: 2 }, { salvacion: 4 }).total).toBe(3)
    expect(reservaDefensa(R('Críticos de penetración 1'), { criticos: 1, normales: 2 }, { salvacion: 4 }).total).toBe(2)
    expect(reservaDefensa(R('Saturación'), { criticos: 0, normales: 2 }, { salvacion: 4, cobertura: true }).guardados).toBe(0)
  })
  it('reparte la defensa minimizando el daño', () => {
    expect(repartirDefensa({ criticos: 1, normales: 2 }, { criticos: 0, normales: 2 }, [3, 4])).toMatchObject({ dano: 4, criticos: 1, normales: 0 })
    expect(repartirDefensa({ criticos: 1, normales: 1 }, { criticos: 0, normales: 2 }, [2, 9])).toMatchObject({ dano: 2 })
    expect(repartirDefensa({ criticos: 1, normales: 1 }, { criticos: 1, normales: 0 }, [3, 4]).dano).toBe(3)
    expect(contarDefensa(dados(6, 4), { salvacion: 4 }, { guardados: 1, critica: false })).toEqual({ criticos: 1, normales: 2 })
  })
  it('resistencia solo reduce dados de 3 o más', () => {
    expect(resistir([4, 3, 2], 'tirar', () => 0.99).finales).toEqual([3, 2, 2])
    expect(resistir([4, 3, 2], 'tirar', () => 0).total).toBe(9)
    expect(resistir([3], 'seguro').total).toBe(2)
  })
})

describe('cuerpo a cuerpo', () => {
  const l = (a: [number, number], b: [number, number], ra = R(), rb = R(), ha = 8, hb = 8): Lucha => ({
    turno: 0, acabada: false,
    bandos: [
      { exitos: { criticos: a[0], normales: a[1] }, dano: [3, 4], reglas: ra, heridas: ha },
      { exitos: { criticos: b[0], normales: b[1] }, dano: [2, 3], reglas: rb, heridas: hb },
    ],
  })
  it('Brutal impide bloquear con normales', () => {
    const x = { ...l([1, 1], [0, 1], R('Brutal')), turno: 1 as const }
    expect(jugadasPosibles(x)).toEqual([{ dado: 'normal', hace: 'golpear' }])
  })
  it('Choque descarta un éxito rival', () => {
    const s = resolverJugada(l([1, 0], [0, 2], R('Choque')), { dado: 'critico', hace: 'golpear' })
    expect(s.choque).toBe('normal')
    expect(s.lucha.bandos[1].exitos.normales).toBe(1)
    expect(s.lucha.turno).toBe(1)
  })
  it('acaba al caer un agente', () => {
    const s = resolverJugada(l([1, 1], [0, 2], R(), R(), 8, 4), { dado: 'critico', hace: 'golpear' })
    expect(s.lucha.acabada).toBe(true)
  })
  it('si el rival no tiene dados, sigue el mismo bando', () => expect(resolverJugada(l([0, 2], [0, 0]), { dado: 'normal', hace: 'golpear' }).lucha.turno).toBe(0))
})

describe('línea de visión', () => {
  const a = { x: 5, y: 11, r: 0.55 }, b = { x: 15, y: 11, r: 0.55 }
  const z = (tipo: string, x: number, al = 3) => ({ id: 'z', tipo, x, y: 11, an: 0.6, al, g: 0 })
  it('campo abierto', () => expect(evaluarVision(a, b, [], M.clases)).toMatchObject({ visible: true, cubierto: false, ofuscado: false }))
  it('cobertura a 1" del blanco', () => expect(evaluarVision(a, b, [z('ruina', 13.6)], M.clases)).toMatchObject({ visible: true, cubierto: true, ofuscado: false }))
  it('terreno pesado lejano ofusca', () => expect(evaluarVision(a, b, [z('contenedor', 10)], M.clases)).toMatchObject({ cubierto: false, ofuscado: true }))
  it('un muro ancho tapa', () => expect(evaluarVision(a, b, [z('muro', 10, 12)], M.clases).visible).toBe(false))
  it('no hay cobertura a 2" o menos', () => expect(evaluarVision({ ...a, x: 12.2 }, b, [z('ruina', 13.9)], M.clases).cubierto).toBe(false))
  it('redondea cada tramo', () => expect(costeRuta([{ x: 0, y: 0 }, { x: 2.3, y: 0 }, { x: 2.3, y: 1.2 }])).toBe(5))
})

describe('partida', () => {
  const nueva = (modo: 'tablero' | 'mesa' = 'tablero') => M.crearPartida({
    nombre: 'Prueba', modo, mapa: 'nave', critica: 'faros',
    bandos: [
      { nombre: 'Ana', equipo: K, agentes: M.listaSugerida(K), objetos: [], tactica: 'cuna' },
      { nombre: 'Luis', equipo: P, agentes: M.listaSugerida(P), objetos: ['granadas-de-plaga'], tactica: 'muralla' },
    ],
  })
  const enTiroteo = () => {
    let p = nueva()
    p = M.aplicar(p, { t: 'autodesplegar', lado: 0 })
    p = M.aplicar(p, { t: 'autodesplegar', lado: 1 })
    p = M.aplicar(p, { t: 'terminarDespliegue' })
    p = M.aplicar(p, { t: 'iniciativa', ganador: 0 })
    p = M.aplicar(p, { t: 'pasar', lado: 0 })
    return M.aplicar(p, { t: 'pasar', lado: 1 })
  }
  it('las listas sugeridas son válidas', () => {
    expect(M.validarLista(K, M.listaSugerida(K), [])).toEqual([])
    expect(M.validarLista(P, M.listaSugerida(P), [])).toEqual([])
    expect(M.listaSugerida(K)).toHaveLength(10)
  })
  it('rechaza listas ilegales', () => {
    const cinco = K.agentes.filter((a) => a.cupo).slice(0, 5).map((a) => ({ agente: a.id, opcion: null }))
    expect(M.validarLista(K, cinco, []).join()).toMatch(/máximo 4/)
    expect(M.validarLista(P, [], ['a', 'b', 'c', 'd', 'e']).join()).toMatch(/Máximo 4/)
  })
  it('mando: 2 iniciales, +1 a ambos, y luego 1 y 2', () => {
    let p = enTiroteo()
    expect(p.fase).toBe('tiroteo')
    expect(p.bandos.map((b) => b.pm)).toEqual([3, 3])
    p = { ...p, punto: 2, fase: 'iniciativa' }
    p = M.aplicar(p, { t: 'iniciativa', ganador: 1 })
    expect(p.bandos.map((b) => b.pm)).toEqual([5, 4])
  })
  it('restringe acciones según orden y PA', () => {
    let p = enTiroteo()
    p = M.aplicar(p, { t: 'activar', unidad: '0-1', orden: 'ocultar' })
    expect(M.puede(p, 'cargar').ok).toBe(false)
    expect(M.puede(p, 'disparar').ok).toBe(false)
    p = M.aplicar(p, { t: 'accion', id: 'reposicionarse', nombre: 'Reposicionarse', pa: 1 })
    expect(M.puede(p, 'reposicionarse').ok).toBe(false)
    expect(M.puede(p, 'correr').ok).toBe(true)
    expect(M.puede(p, 'retroceder').ok).toBe(false)
  })
  it('Astartes dispara dos veces pero no tres', () => {
    let p = enTiroteo()
    p = M.aplicar(p, { t: 'activar', unidad: '1-0', orden: 'trabar' })
    p = M.aplicar(p, { t: 'accion', id: 'disparar', nombre: 'Disparar', pa: 1 })
    expect(M.puede(p, 'disparar').ok).toBe(true)
    p = M.aplicar(p, { t: 'accion', id: 'disparar', nombre: 'Disparar', pa: 1 })
    expect(M.puede(p, 'disparar').ok).toBe(false)
  })
  it('alterna turnos, permite reaccionar y llega al final', () => {
    let p = enTiroteo(), pasos = 0, reacciones = 0
    while (p.fase !== 'fin' && pasos++ < 400) {
      if (p.fase === 'iniciativa') p = M.aplicar(p, { t: 'iniciativa', ganador: 0 })
      else if (p.fase === 'gambitos') p = M.aplicar(p, { t: 'pasar', lado: p.turno })
      else if (p.fase === 'puntuacion') p = M.aplicar(p, { t: 'cerrarPunto' })
      else {
        const lista = M.listas(p, p.turno)[0]
        if (lista) { p = M.aplicar(p, { t: 'activar', unidad: lista.id, orden: 'trabar' }); p = M.aplicar(p, { t: 'terminarActivacion' }) }
        else {
          const r = M.puedenReaccionar(p, p.turno)
          expect(r.length).toBeGreaterThan(0)
          reacciones++
          p = M.aplicar(p, { t: 'reaccionar', unidad: r[0].id })
          p = M.aplicar(p, { t: 'terminarActivacion' })
        }
      }
    }
    expect(p.fase).toBe('fin')
    expect(p.punto).toBe(4)
    expect(reacciones).toBeGreaterThan(0)
  })
  it('daño, lesión, baja y grado de bajas', () => {
    let p = enTiroteo()
    p = M.aplicar(p, { t: 'dano', unidad: '0-1', dano: 5, fuente: 'prueba' })
    expect(M.lesionado(p, M.unidad(p, '0-1'))).toBe(true)
    expect(M.movDe(p, M.unidad(p, '0-1'))).toBe(4)
    p = M.aplicar(p, { t: 'dano', unidad: '0-1', dano: 5, fuente: 'prueba' })
    p = M.aplicar(p, { t: 'dano', unidad: '0-2', dano: 50, fuente: 'prueba' })
    expect(M.gradoBajas(p, 1)).toBe(1)
    expect(M.umbralesBajas(10)).toEqual([2, 4, 6, 8, 10])
    expect(M.umbralesBajas(6)).toEqual([1, 2, 4, 5, 6])
  })
  it('el LPA nunca cambia más de 1', () => {
    let p = enTiroteo()
    for (const id of ['a', 'b']) p = M.aplicar(p, { t: 'efecto', unidad: '0-1', efecto: { id, nombre: id, lpa: -1, caduca: 'activacion' } })
    expect(M.lpaDe(p, M.unidad(p, '0-1'))).toBe(1)
  })
  it('el veneno hiere al activarse y puede cerrar la activación', () => {
    let p = enTiroteo()
    p = M.aplicar(p, { t: 'ficha', unidad: '0-1', ficha: 'veneno', cambio: 1 })
    p = M.aplicar(p, { t: 'dano', unidad: '0-1', dano: 7, fuente: 'prueba' })
    p = M.aplicar(p, { t: 'activar', unidad: '0-1', orden: 'trabar' })
    expect(M.unidad(p, '0-1').caida).toBe(true)
    expect(p.activa).toBeNull()
    expect(p.turno).toBe(1)
  })
  it('primaria: mitad redondeada hacia arriba', () => {
    let p = enTiroteo()
    p = M.aplicar(p, { t: 'primaria', lado: 0, op: 'critica' })
    p = M.aplicar(p, { t: 'puntuar', lado: 0, op: 'critica', punto: 2, pv: 3 })
    expect(M.marcador(p, 0, true)).toMatchObject({ critica: 3, primaria: 2, total: 5 })
  })
  it('no modifica la partida original', () => {
    const p = enTiroteo(), copia = JSON.stringify(p)
    M.aplicar(p, { t: 'dano', unidad: '0-1', dano: 5, fuente: 'x' })
    expect(JSON.stringify(p)).toBe(copia)
  })
  it('sobrevive a exportar e importar', () => { const p = enTiroteo(); expect(JSON.parse(JSON.stringify(p))).toEqual(p) })
})
