import { describe, expect, it } from 'vitest'
import kasrkin from '../src/data/equipos/kasrkin.json'
import plaga from '../src/data/equipos/plague-marines.json'
import type { Equipo } from '../src/tipos'
import * as M from '../src/motor/partida'
import * as A from '../src/motor/asalto'
import * as V from '../src/motor/proyecciones'
import { compararPartidas, estiloArma } from '../src/motor/animaciones'
import { tirarAtaque } from '../src/motor/dados'
import { jugar } from './simulador'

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
    expect(q.schemaVersion).toBe(4)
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
describe('segunda acción en la misma activación', () => {
  const con = (reglas: string[], doble: object, extra: object = {}) => { const p = escena('soldado', [[12, 11]]), e = structuredClone(p.equipos[0]); e.reglas = [{ nombre: 'Prueba', texto: 'x', doble: doble as never, ...extra }]; const a = e.agentes.find((x) => x.id === M.unidad(p, '0-0').agente)!; a.armas = reglas.map((n, i) => ({ ...a.armas[0], id: `w${i}`, nombre: n, tipo: 'distancia' as const })); a.opciones = undefined; return { ...p, equipos: [e, p.equipos[1]], activa: { unidad: '0-0', pa: 1, hechas: ['disparar'], movido: 0, reaccion: false, armas: ['w0'] } } as M.Partida }
  const veto = (p: M.Partida, i: number) => { const u = M.unidad(p, '0-0'); return A.vetoArma(p, u, M.armasDe(p, u)[i]) }
  it('sin regla no se repite, y con ella manda la pareja de armas', () => {
    const p = con(['Rifle de plasma', 'Bólter', 'Rifle de fusión'], { disparar: { arma: 'bolter' } })
    expect(M.puede(p, 'disparar').ok).toBe(true)
    expect([veto(p, 0), veto(p, 1), veto(p, 2)].map(Boolean)).toEqual([true, false, true])
    expect(M.puede({ ...p, equipos: [{ ...p.equipos[0], reglas: [] }, p.equipos[1]] }, 'disparar').ok).toBe(false)
  })
  it('respeta claves, movimiento y el PA de más', () => {
    const p = con(['Bólter pesado'], { disparar: { paExtra: 'bolter pesado' } }), u = M.unidad(p, '0-0'), w = M.armasDe(p, u)[0]
    expect(M.paDisparo(p, u, w)).toBe(2)
    expect(veto(p, 0)).toMatch(/1 PA más/)
    expect(M.puede({ ...con(['Bólter'], { disparar: { sinMover: true } }), activa: { ...p.activa!, movido: 3 } }, 'disparar').ok).toBe(false)
    expect(M.puede(con(['Bólter'], { disparar: {} }, { claves: ['Inexistente'] }), 'disparar').ok).toBe(false)
    expect(M.puede(con(['Bólter'], { disparar: {} }, { claves: ['!Inexistente'] }), 'disparar').ok).toBe(true)
  })
})
describe('composición con plazas', () => {
  const e = (x: object[]) => ({ ...K, composicion: { total: 5, lideres: 1, notas: [], cupos: [{ id: 'q', nombre: 'Pesadas', max: 1, de: ['c/m', 'd'] }] }, agentes: x.map((a, i) => ({ ...K.agentes[1], opciones: undefined, lider: undefined, max: 1, ...a, id: (a as { id?: string }).id ?? `a${i}` })) }) as unknown as typeof K
  it('cuenta dobles, medias, obligatorios y cupos por arma', () => {
    const t = e([{ id: 'l', lider: true }, { id: 'doble', plazas: 2 }, { id: 'medio', plazas: 0.5, max: 2 }, { id: 'c', max: 3, opciones: [{ id: 'm', nombre: 'M', armas: [] }, { id: 'n', nombre: 'N', armas: [] }] }, { id: 'd', min: 1 }])
    const s = M.listaSugerida(t)
    expect(M.validarLista(t, s, [])).toEqual([])
    expect(s.some((x) => x.agente === 'd')).toBe(true)
    expect(M.validarLista(t, [...s.filter((x) => x.agente !== 'd'), { agente: 'c', opcion: 'n' }], []).join()).toMatch(/obligatorio/)
    expect(M.validarLista(t, [{ agente: 'l', opcion: null }, { agente: 'd', opcion: null }, { agente: 'c', opcion: 'm' }, { agente: 'doble', opcion: null }], []).join()).toMatch(/Pesadas/)
  })
})
describe('agentes que empiezan fuera de la mesa', () => {
  const con = (r: object) => ({ ...P, reserva: { nombre: 'En reserva', enMesa: 2, pa: 1, como: 'reposicionarse', entrada: 'zona', ...r } }) as typeof P
  it('la obligatoria aparta a los que sobran y pone tope por punto', () => {
    let p = M.crearPartida({ nombre: 'x', modo: 'tablero', mapa: 'nave', critica: 'faros', bandos: [{ nombre: 'A', equipo: con({ obligatoria: true, porPunto: 1, alFinal: true }), agentes: M.listaSugerida(P), objetos: [], tactica: 'cuna' }, { nombre: 'B', equipo: K, agentes: M.listaSugerida(K), objetos: [], tactica: 'cuna' }] })
    for (const l of [0, 1] as const) p = M.aplicar(p, { t: 'autodesplegar', lado: l })
    expect(M.vivas(p, 0).filter((u) => u.reserva)).toHaveLength(M.vivas(p, 0).length - 2)
    expect(M.vivas(p, 0).find((u) => M.agenteDe(p, u).lider)!.pos).toBeTruthy()
    expect(M.rechazo(p, { t: 'terminarDespliegue' })).toBeNull()
    p = { ...p, fase: 'tiroteo', turno: 0 }
    const fuera = M.vivas(p, 0).filter((u) => u.reserva)
    expect(M.rechazo(p, { t: 'activar', unidad: fuera[0].id, orden: 'trabar' })).toMatch(/en la mesa/)
    p = { ...p, unidades: p.unidades.map((u) => (u.lado === 0 && u.pos ? { ...u, lista: false } : u)) }
    p = M.aplicar(M.aplicar(p, { t: 'activar', unidad: fuera[0].id, orden: 'trabar' }), { t: 'colocar', unidad: fuera[0].id, pos: { x: 2, y: 20.5 } })
    p = M.aplicar(p, { t: 'terminarActivacion' })
    expect(M.listas(p, 0)).toHaveLength(0)
    expect(M.unidad(p, fuera[0].id).reserva).toBe(false)
  })
  it('la voluntaria respeta el mínimo en mesa', () => {
    let p = M.crearPartida({ nombre: 'x', modo: 'tablero', mapa: 'nave', critica: 'faros', bandos: [{ nombre: 'A', equipo: con({}), agentes: M.listaSugerida(P), objetos: [], tactica: 'cuna' }, { nombre: 'B', equipo: K, agentes: M.listaSugerida(K), objetos: [], tactica: 'cuna' }] })
    expect(M.enReserva(p, 0)).toEqual([])
    for (const u of M.vivas(p, 0)) if (!M.rechazo(p, { t: 'reserva', unidad: u.id, si: true })) p = M.aplicar(p, { t: 'reserva', unidad: u.id, si: true })
    expect(M.vivas(p, 0).filter((u) => !u.reserva)).toHaveLength(2)
    expect(M.rechazo(p, { t: 'reserva', unidad: M.vivas(p, 1)[0].id, si: true })).toMatch(/no despliega/)
  })
  it('la IA los trae a la mesa y termina la batalla', () => {
    for (const s of [3, 8]) { const r = jugar(s, ['tactico', 'elite'], [con({ obligatoria: true, porPunto: 2, alFinal: true }), con({ obligatoria: true, entrada: 'borde' })]); expect(r.p.fase).toBe('fin'); expect(r.p.unidades.filter((u) => u.entro).length).toBeGreaterThan(3) }
  })
  it('un arma puede cambiar los atributos', () => {
    const p = escena('soldado', [[12, 11]]), e = structuredClone(p.equipos[0]), u = M.unidad(p, '0-0'), a = e.agentes.find((x) => x.id === u.agente)!
    a.opciones = [{ id: 'escudo', nombre: 'Escudo', armas: [], atributos: { salv: 2 } }]
    const q = { ...p, equipos: [e, p.equipos[1]] } as M.Partida
    expect(M.agenteDe(q, { ...u, opcion: 'escudo' }).salv).toBe(2)
    expect(M.agenteDe(q, { ...u, opcion: null }).salv).toBe(a.salv)
  })
})
describe('reglas que son datos del equipo', () => {
  const con = (cambia: (e: typeof K, a: (typeof K)['agentes'][number]) => void, estado: object = {}) => { const p = escena('soldado', [[6.3, 11]]), e = structuredClone(p.equipos[0]); cambia(e, e.agentes.find((x) => x.id === M.unidad(p, '0-0').agente)!); return { ...p, equipos: [e, p.equipos[1]], ...estado } as M.Partida }
  const yo = (p: M.Partida) => M.unidad(p, '0-0')
  it('una ventaja puede llegar en un punto posterior', () => {
    const p = con((e) => e.reglas.push({ nombre: 'x', texto: 'x', desde: 3, lpa: 1, reacciona: true })), q = { ...p, punto: 3 }
    expect(M.lpaDe(q, yo(q)) - M.lpaDe(p, yo(p))).toBe(1)
  })
  it('se activa dos veces repartiendo sus PA y su movimiento', () => {
    let p = con((e, a) => { a.lpa = 4; a.mov = 12; e.reglas = [{ nombre: 'x', texto: 'x', activaciones: { veces: 2, pa: 3, mov: 12 } }] }, { terreno: [] })
    p = { ...p, unidades: p.unidades.map((u) => (u.lado ? { ...u, pos: { x: 28, y: 20 } } : u)) }
    expect(M.paDe(p, yo(p))).toBe(3)
    p = M.aplicar(p, { t: 'mover', id: 'reposicionarse', nombre: 'x', pa: 1, destino: { x: 14, y: 11 }, coste: 9 })
    p = M.aplicar(p, { t: 'accion', id: 'a', nombre: 'a', pa: 2 })
    p = M.aplicar(p, { t: 'terminarActivacion' })
    expect(yo(p).lista).toBe(true)
    expect(M.paDe(p, yo(p))).toBe(1)
    expect(M.alcanceDe(p, yo(p), 'reposicionarse')).toBe(3)
    p = M.aplicar({ ...p, turno: 0 }, { t: 'activar', unidad: '0-0', orden: 'ocultar' })
    p = M.aplicar(p, { t: 'terminarActivacion' })
    expect(yo(p).lista).toBe(false)
  })
  it('costes, vetos y movimiento propios', () => {
    const p = con((e) => { e.reglas = [{ nombre: 'x', texto: 'x', cuesta: { retroceder: 1 }, veta: ['correr'], mueve: [{ mas: -3, en: ['reposicionarse'] }, { mas: 1, en: ['cargar'] }] }] })
    expect(M.costeBasica(p, yo(p), 'retroceder')).toBe(1)
    expect(M.puede(p, 'correr').ok).toBe(false)
    expect(M.alcanceDe(p, yo(p), 'reposicionarse')).toBe(3)
    expect(M.alcanceDe(p, yo(p), 'cargar')).toBe(9)
  })
  it('las mejoras con condición esperan a que se cumpla', () => {
    const p = con((e) => { e.reglas = [{ nombre: 'x', texto: 'x', efectos: [{ en: 'combatir', dano: [1, 1], condicion: 'El blanco ya está herido' }, { en: 'combatir', impactar: -1 }, { en: 'combatir', ataques: 1, condicion: 'Algo que la app no sabe ver' }] }] })
    const l = (q: M.Partida, quita = {}) => A.calcularLucha(q, M.nuevaLucha(q, '1-0', { armas: [M.armasDe(q, yo(q)).find((w) => w.tipo === 'cuerpo')!.id, M.armasDe(q, M.unidad(q, '1-0')).find((w) => w.tipo === 'cuerpo')!.id], apoyo: [0, 0], quita, manual: false }), 0)
    const a = l(p), b = l(M.aplicar(p, { t: 'dano', unidad: '1-0', dano: 1, fuente: 'x' }))
    expect(b.dano[0] - a.dano[0]).toBe(1)
    expect(a.impactar).toBe(a.w.impactar + 1)
    expect(a.ataques).toBe(a.w.ataques)
    expect(l(p, { '0-x~2': false }).ataques).toBeGreaterThanOrEqual(a.ataques)
  })
  it('un arma del comando se agota para todos, y quien no lleva nada no combate', () => {
    let p = con((e, a) => { a.armas = []; a.opciones = undefined; e.reglas = [{ nombre: 'x', texto: 'x', armas: [{ id: 'obus', nombre: 'Obús', tipo: 'distancia', ataques: 4, impactar: 4, dano: [3, 4], reglas: [], limite: { grupo: 'g', porPunto: 1, porBatalla: 1 } }] }] })
    const w = M.armasDe(p, yo(p)).find((x) => x.id === 'obus')!
    expect(M.agotada(p, yo(p), w)).toBe(false)
    p = M.aplicar(p, { t: 'usarArma', unidad: '0-0', arma: 'obus' })
    expect(M.agotada(p, M.unidad(p, '0-1'), w)).toBe(true)
    expect(M.puede(p, 'combatir')).toMatchObject({ ok: false, motivo: 'No lleva armas de combate' })
    const l = A.calcularLucha(p, M.nuevaLucha(p, '1-0', { armas: ['sin-armas', M.armasDe(p, M.unidad(p, '1-0')).find((x) => x.tipo === 'cuerpo')!.id], apoyo: [0, 0], quita: {}, manual: false }), 0)
    expect(l.ataques).toBe(0)
  })
  it('el veneno de algunos equipos tira 1D3', () => {
    const p = con(() => {}), e1 = structuredClone(p.equipos[1]); e1.reglas.push({ nombre: 'Veneno', texto: 'x', veneno: '1D3' })
    const q = { ...p, activa: null, equipos: [p.equipos[0], e1], unidades: p.unidades.map((u) => (u.lado ? u : { ...u, fichas: { veneno: 1 } })) } as M.Partida
    expect(M.activar(q, yo(q), 'trabar', () => 0.99)).toMatchObject({ veneno: 3 })
    expect(M.activar({ ...q, equipos: p.equipos }, yo(q), 'trabar')).not.toHaveProperty('veneno')
  })
})
