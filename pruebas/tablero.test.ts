import { describe, expect, it } from 'vitest'
import kasrkin from '../src/data/equipos/kasrkin.json'
import plaga from '../src/data/equipos/plague-marines.json'
import type { Equipo } from '../src/tipos'
import * as M from '../src/motor/partida'
import * as A from '../src/motor/asalto'
import * as V from '../src/motor/proyecciones'
import { compararPartidas, estiloArma } from '../src/motor/animaciones'
import { tirarAtaque } from '../src/motor/dados'

const K = kasrkin as unknown as Equipo, P = plaga as unknown as Equipo
/** Escena mínima: tirador en (5,11) y dos rivales donde se pida. */
function escena(agente: string, rivales: [number, number][], terreno: M.Partida['terreno'] = [], orden: 'trabar' | 'ocultar' = 'trabar') {
  let p = M.crearPartida({ nombre: 'x', modo: 'tablero', mapa: 'vacio', critica: 'faros', bandos: [
    { nombre: 'A', equipo: K, agentes: [{ agente, opcion: null }, { agente: 'soldado', opcion: null }], objetos: [], tactica: 'cuna' },
    { nombre: 'B', equipo: P, agentes: ['campeon', 'luchador', 'portaicono'].slice(0, rivales.length).map((x) => ({ agente: x, opcion: null })), objetos: [], tactica: 'cuna' }] })
  p = { ...p, terreno, fase: 'tiroteo', iniciativa: 0, turno: 0, unidades: p.unidades.map((u) => ({ ...u, orden: u.lado ? orden : u.orden, pos: u.lado ? { x: rivales[+u.id[2]][0], y: rivales[+u.id[2]][1] } : u.id === '0-0' ? { x: 5, y: 11 } : { x: 2, y: 20 } })) }
  return M.aplicar(p, { t: 'activar', unidad: '0-0', orden: 'trabar' })
}
const arma = (p: M.Partida, n: RegExp) => M.armasDe(p, M.unidad(p, '0-0')).find((w) => n.test(w.nombre))!
const muro = { id: 'm', tipo: 'muro', x: 8, y: 11, an: 0.6, al: 8, g: 0 }

describe('movimiento', () => {
  it('el alcance sigue el perfil y el estado del agente', () => {
    let p = escena('soldado', [[25, 11]])
    expect(M.alcanceMovimiento(p, 'reposicionarse')).toBe(6)
    expect(M.alcanceMovimiento(p, 'cargar')).toBe(8)
    p = M.aplicar(p, { t: 'dano', unidad: '0-0', dano: 5, fuente: 'x' })
    expect(M.alcanceMovimiento(p, 'reposicionarse')).toBe(4)
  })
  it('la zona alcanzable rodea los muros y no los atraviesa', () => {
    const p = escena('soldado', [[25, 11]], [muro]), m = V.mascaraMovimiento(p, 'reposicionarse')!, en = (x: number, y: number) => m.datos[Math.round(y / m.celda) * m.n + Math.round(x / m.celda)]
    expect(en(6.5, 11)).toBe(1)
    expect(en(9.5, 11)).toBe(0)
    expect(V.mascaraMovimiento({ ...p, terreno: [] }, 'reposicionarse')!.datos[Math.round(11 / m.celda) * m.n + 19]).toBe(1)
  })
  it('trepar cuesta 2" como mínimo, y al Correr no se puede', () => {
    const p = escena('soldado', [[25, 11]], [{ id: 'r', tipo: 'ruina', x: 6.5, y: 11, an: 0.6, al: 3, g: 0 }]), u = M.unidad(p, '0-0'), ruta = [{ x: 5, y: 11 }, { x: 8, y: 11 }]
    expect(M.costeTerreno(p, u, ruta).extra).toBe(2)
    expect(M.validarDestino(p, 'correr', u, ruta[1], 3, ruta).motivo).toMatch(/trepar/)
    expect(V.vectorMovimiento(p, 'reposicionarse', ruta, null).coste).toBe(5)
  })
  it('Reposicionarse no cruza zonas de control, Cargar debe acabar en una', () => {
    const p = escena('soldado', [[8, 12.5]]), u = M.unidad(p, '0-0'), ruta = [{ x: 5, y: 11 }, { x: 11, y: 11 }]
    expect(M.validarDestino(p, 'reposicionarse', u, ruta[1], 6, ruta).motivo).toMatch(/control/)
    expect(M.validarDestino(p, 'cargar', u, { x: 7, y: 11.4 }, 3, [ruta[0], { x: 7, y: 11.4 }]).ok).toBe(true)
  })
})
describe('plantillas de arma', () => {
  it('lanzallamas: alcance, franja hasta el blanco y Ráfaga medida desde él', () => {
    const p = escena('tirador-lanzallamas', [[10, 11], [11.5, 12.5]]), ps = V.plantillaArma(p, M.unidad(p, '0-0'), arma(p, /Lanzallamas/), M.unidad(p, '1-0')), b = M.disco(p, M.unidad(p, '1-0'))!
    expect(ps.find((x) => x.t === 'franja')).toBeTruthy()
    expect(ps.find((x) => x.t === 'circulo' && x.e === 'rafaga')).toMatchObject({ x: 10, y: 11, r: b.r + 2 })
    expect(ps.find((x) => x.t === 'circulo' && x.e === 'alcance')).toMatchObject({ x: 5, y: 11 })
    expect(ps.filter((x) => x.t === 'circulo' && x.e === 'area')).toHaveLength(1)
  })
  it('una línea cortada señala el punto exacto del muro', () => {
    const p = escena('soldado', [[15, 11]], [muro]), l = V.lineasTiro(p, M.unidad(p, '0-0'), M.unidad(p, '1-0'))
    expect(l.every((x) => !x.libre)).toBe(true)
    expect(l[0].corte.x).toBeCloseTo(7.7, 1)
    expect(A.vetoBlanco(p, M.unidad(p, '0-0'), arma(p, /Rifle/), M.unidad(p, '1-0'))).toBe('No se le ve')
  })
})
describe('cobertura', () => {
  it('el terreno que queda detrás del blanco no lo cubre', () => {
    const p = escena('soldado', [[12, 11]], [{ id: 'r', tipo: 'ruina', x: 13, y: 11, an: 0.6, al: 3, g: 0 }]), v = A.visionDe(p, M.unidad(p, '0-0'), M.unidad(p, '1-0'))!
    expect(v).toMatchObject({ visible: true, cubierto: false })
    const q = escena('soldado', [[12, 11]], [{ id: 'r', tipo: 'ruina', x: 11, y: 11, an: 0.6, al: 3, g: 0 }])
    expect(A.visionDe(q, M.unidad(q, '0-0'), M.unidad(q, '1-0'))!.cubierto).toBe(true)
  })
})
describe('asaltos dentro del motor', () => {
  it('sobreviven a guardar y cargar, y bloquean otras acciones', () => {
    let p = escena('soldado', [[12, 11]])
    const yo = M.unidad(p, '0-0'), w = arma(p, /Rifle/)
    p = M.aplicar(p, { t: 'accion', id: 'disparar', nombre: 'Disparar', pa: 1 })
    p = M.aplicar(p, { t: 'asaltar', asalto: M.nuevoDisparo(p, w.id, '1-0', { ...A.prepararDisparo(p, yo, w, M.unidad(p, '1-0')), manual: false }) })
    p = M.aplicar(p, { t: 'asalto', cambio: { ataque: tirarAtaque(4, A.calcularDisparo(p, p.asalto as A.AsaltoDisparo).reglas, () => 0.6) } })
    const q = M.sanear(JSON.parse(JSON.stringify(p)))!
    expect(q.asalto).toEqual(p.asalto)
    expect(M.rechazo(q, { t: 'terminarActivacion' })).toMatch(/ataque en curso/)
    expect(compararPartidas({ ...p, asalto: null }, p)[0]).toMatchObject({ t: 'disparo', de: '0-0', a: '1-0' })
  })
  it('el pronóstico cuadra con el arma', () => {
    const p = escena('soldado', [[12, 11]]), w = arma(p, /Rifle/), d = M.nuevoDisparo(p, w.id, '1-0', { ...A.prepararDisparo(p, M.unidad(p, '0-0'), w, M.unidad(p, '1-0')), manual: false }), r = A.pronosticar(p, d, 3000)!
    expect(r.medio).toBeGreaterThan(1)
    expect(r.medio).toBeLessThan(6)
    expect(r.baja).toBeLessThan(0.01)
  })
  it('estilos de proyectil', () => { expect(estiloArma('Rifle láser potenciado', [])).toBe('laser'); expect(estiloArma('Granada frag', ['Área 2"'])).toBe('explosion'); expect(estiloArma('Bólter', [])).toBe('bala') })
})
describe('validación y estados', () => {
  it('rechaza sucesos fuera de fase o de turno', () => {
    const p = escena('soldado', [[12, 11]])
    expect(M.rechazo(p, { t: 'pasar', lado: 0 })).toBeTruthy()
    expect(M.rechazo(p, { t: 'activar', unidad: '1-0', orden: 'trabar' })).toBeTruthy()
    expect(M.rechazo(p, { t: 'mover', id: 'correr', nombre: 'Correr', pa: 5, destino: { x: 1, y: 1 }, coste: 1 })).toMatch(/puntos de acción/)
  })
  it('migra partidas de la versión 1 y repara incoherencias', () => {
    const p = escena('soldado', [[12, 11]]), v1 = JSON.parse(JSON.stringify(p))
    v1.version = 1; delete v1.schemaVersion; delete v1.asalto; delete v1.rev; delete v1.rastro; delete v1.tirada
    v1.unidades[0].heridas = 0
    const q = M.sanear(v1)!
    expect(q.schemaVersion).toBe(3)
    expect(M.unidad(q, '0-0').caida).toBe(true)
    expect(q.activa).toBeNull()
    expect(M.sanear({ hola: 1 })).toBeNull()
  })
  it('Contagio resta 2" y empeora Impactar cerca del Portaicono', () => {
    let p = escena('soldado', [[20, 5], [21, 8], [8, 11]])
    expect(M.movDe(p, M.unidad(p, '0-0'))).toBe(6)
    p = { ...p, bandos: [p.bandos[0], { ...p.bandos[1], ardides: ['contagio'] }] }
    expect(M.movDe(p, M.unidad(p, '0-0'))).toBe(4)
    expect(M.penalizaImpactar(p, M.unidad(p, '0-0'))).toBe(true)
  })
  it('el humo se disipa tras sus activaciones', () => {
    let p = escena('soldado', [[12, 11]])
    p = M.aplicar(p, { t: 'marcador', tipo: 'humo', lado: 0, pos: { x: 9, y: 9 } })
    p = { ...p, marcadores: p.marcadores.map((m) => ({ ...m, dura: 1 })) }
    expect(M.aplicar(p, { t: 'terminarActivacion' }).marcadores).toHaveLength(0)
  })
})
