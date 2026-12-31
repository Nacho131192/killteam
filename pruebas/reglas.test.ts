import { describe, expect, it } from 'vitest'
import todos from '../src/estado/integrados'
import { prepararDisparo, secundarios } from '../src/motor/asalto'
import { jugadasPosibles } from '../src/motor/combate'
import * as M from '../src/motor/partida'
import { nuevoDisparo } from '../src/motor/partida'
import { resolverOferta, usables, usar, vetoSitio, vetoUso } from '../src/motor/usos'
import type { Lado } from '../src/tipos'

/** Mesa en pleno tiroteo sin terreno, con el agente pedido dentro del comando. */
function mesa(id: string, piden: string[] = [], rival = 'kasrkin') {
  const eq = (x: string) => todos.find((e) => e.id === x)!, A = eq(id), B = eq(rival), l = M.listaSugerida(A)
  piden.forEach((ag, i) => { if (!l.some((x) => x.agente === ag)) l[A.agentes.find((a) => a.id === ag)!.lider ? 0 : l.length - 1 - i] = { agente: ag, opcion: A.agentes.find((a) => a.id === ag)!.opciones?.[0]?.id ?? null } })
  let p = M.crearPartida({ nombre: 'Reglas', modo: 'tablero', mapa: 'nave', critica: 'faros', terreno: { suelo: 'nave', terreno: [], objetivos: [[15, 11], [8, 20], [22, 2]] }, bandos: [A, B].map((x, i) => ({ nombre: x.nombre, equipo: x, agentes: i ? M.listaSugerida(x) : l, objetos: [], tactica: 'cuna' })) as unknown as [M.AltaBando, M.AltaBando] })
  p.unidades.forEach((u) => { const i = +u.id.split('-')[1]; u.pos = { x: u.lado ? 27 : 3, y: 1.5 + i * 1.7 }; u.orden = 'trabar' })
  p = { ...p, punto: 2, fase: 'tiroteo', turno: 0, iniciativa: 0 }
  return { p, de: (ag: string, q = p) => q.unidades.find((u) => u.lado === 0 && u.agente === ag)!, el: (q = p, n = 0) => q.unidades.filter((u) => u.lado === 1)[n] }
}
const sigue = (p: M.Partida, xs: M.Suceso[]) => { for (const s of xs) { const no = M.rechazo(p, s); if (no) throw new Error(`${no}: ${JSON.stringify(s).slice(0, 160)}`); p = M.aplicar(p, s) } return p }
const cede = (p: M.Partida, si = true, azar = () => 0.9) => { while (p.ofertas?.length) p = sigue(p, resolverOferta(p, si, {}, azar)); return p }
const uso = (p: M.Partida, id: string, k = 0, l: Lado = 0) => usables(p, l).find((x) => x.id === id && x.k === k)!
const activa = (p: M.Partida, id: string) => sigue({ ...p, turno: M.unidad(p, id).lado }, [{ t: 'activar', unidad: id, orden: 'trabar' }])

describe('acciones y reglas de equipo con su resultado exacto', () => {
  it('Una acción de la ficha gasta sus PA, no se repite y no vale con un enemigo encima', () => {
    const { p, de, el } = mesa('kommandos', ['teleko']), u = de('teleko'), q = activa(p, u.id), x = uso(q, 'teleko/ezkuchadme'), otro = p.unidades.find((o) => o.lado === 0 && o.id !== u.id && !/garrapato|noble/.test(o.agente))!
    const r = sigue(q, usar(q, x, { u: M.unidad(q, u.id), elegido: otro.id }).sucesos)
    expect([r.activa!.pa, M.lpaDe(r, M.unidad(r, otro.id)) - M.lpaDe(p, otro)]).toEqual([1, 1])
    expect(vetoUso(r, x, M.unidad(r, u.id))).toBe('Ya la ha hecho')
    const pegado = structuredClone(q); M.unidad(pegado, el().id).pos = { x: u.pos!.x + 1.4, y: u.pos!.y }
    expect(vetoUso(pegado, x, M.unidad(pegado, u.id))).toBe('Tiene un enemigo encima')
  })
  it('¡Sanitario! deja en pie con 1 herida, cansa a los dos y solo funciona una vez por punto', () => {
    const { p, de } = mesa('death-korps', ['medico-de-los-korps']), m = de('medico-de-los-korps'), us = p.unidades.filter((u) => u.lado === 0 && u.id !== m.id).slice(0, 2)
    us.forEach((u, i) => { u.pos = { x: m.pos!.x + 1.6 * (i ? -1 : 1) + (i ? 0.2 : 0), y: m.pos!.y } })
    const a = M.aplicar(p, { t: 'dano', unidad: us[0].id, dano: 50, fuente: 'prueba' }), s = M.unidad(a, us[0].id)
    expect([s.caida, s.heridas, M.lpaDe(a, s) - M.agenteDe(a, s).lpa, M.lpaDe(a, M.unidad(a, m.id)) - M.agenteDe(a, m).lpa]).toEqual([false, 1, -1, -1])
    expect(M.unidad(M.aplicar(cede(a, false), { t: 'dano', unidad: us[1].id, dano: 50, fuente: 'prueba' }), us[1].id).caida).toBe(true)
  })
  it('Marcar a un enemigo lo aprovechan los compañeros solo contra él y hasta que acaba el punto', () => {
    const { p, de, el } = mesa('scout-squad', ['rastreador-explorador']), u = de('rastreador-explorador')
    el().pos = { x: 9, y: u.pos!.y }
    const q = activa(p, u.id), r = sigue(q, usar(q, uso(q, 'rastreador-explorador/rastrear-enemigo'), { u: M.unidad(q, u.id), elegido: el().id }).sucesos)
    const tira = r.unidades.find((o) => o.lado === 0 && o.id !== u.id && M.armasDe(r, o).some((w) => w.tipo === 'distancia'))!, w = M.armasDe(r, tira).find((o) => o.tipo === 'distancia')!, on = (b: M.Unidad) => prepararDisparo(r, tira, w, b).activas['rastreador-explorador/rastrear-enemigo']
    expect([on(el(r)), on(el(r, 1))]).toEqual([true, false])
  })
  it('Un marcador hasta la próxima activación estorba alrededor y desaparece al activarse su dueño', () => {
    const { p, de, el } = mesa('hierotek-circle', ['cronomante']), u = de('cronomante'), q = activa(p, u.id), x = uso(q, 'cronomante/nanomina-contratemporal'), pos = { x: u.pos!.x + 7, y: u.pos!.y }
    el(q).pos = { ...pos }
    expect(vetoSitio(q, x, M.unidad(q, u.id), { x: 20, y: 11 })).toMatch(/8" o menos/)
    const r = sigue(q, usar(q, x, { u: M.unidad(q, u.id), sitio: pos }).sucesos)
    expect(M.movDe(r, el(r))).toBe(M.agenteDe(r, el(r)).mov - 2)
    const f = sigue({ ...cede(sigue(r, [{ t: 'terminarActivacion' }])), punto: 3, turno: 0 }, []); M.unidad(f, u.id).lista = true
    expect(activa(f, u.id).marcadores.some((m) => m.tipo === 'nanomina')).toBe(false)
  })
  it('Una mina salta sola en cuanto alguien la pisa', () => {
    const { p, el } = mesa('kasrkin', [], 'plague-marines'), a = M.aplicar(p, { t: 'marcador', tipo: 'minas', lado: 0, pos: { x: 24, y: el().pos!.y }, unico: true })
    a.bandos[0].equipo = ['u-minas']
    const q = activa(a, el().id), m = M.aplicar(q, { t: 'mover', id: 'reposicionarse', nombre: 'Reposicionarse', pa: 1, destino: { x: 25, y: el().pos!.y }, coste: 2 })
    expect(m.ofertas?.[0].id).toBe('u-minas')
    const r = sigue(m, resolverOferta(m, true, {}, () => 0))
    expect([r.marcadores.length, el(m).heridas - el(r).heridas]).toEqual([0, 4])
  })
  it('La fe se gana en la preparación, se gasta en un solo Acto por secuencia y no baja de cero', () => {
    const { p } = mesa('novitiates'), q = cede(M.aplicar({ ...p, fase: 'iniciativa' }, { t: 'iniciativa', ganador: 0 })), n = Math.ceil(M.vivas(q, 0).length / 2)
    expect(q.bandos[0].puntos!.fe).toBe(n)
    expect(vetoUso({ ...q, bandos: [{ ...q.bandos[0], puntos: { fe: 1 } }, q.bandos[1]] }, uso(q, 'equipo/bendicion-2-puntos-de-fe'), null)).toBe('No le quedan puntos')
  })
  it('La Furia asesina sostiene una vez, cuenta como baja y se apaga al acabar la activación', () => {
    const { p } = mesa('fellgor-ravagers'), u = p.unidades.find((o) => o.lado === 0)!, a = M.aplicar(p, { t: 'dano', unidad: u.id, dano: 50, fuente: 'prueba' })
    expect([M.unidad(a, u.id).caida, M.unidad(a, u.id).fichas.furia, M.unidad(a, u.id).orden]).toEqual([false, 1, 'trabar'])
    expect(M.gradoBajas(a, 1)).toBe(M.gradoBajas({ ...a, unidades: a.unidades.map((o) => (o.id === u.id ? { ...o, caida: true } : o)) }, 1))
    const f = M.aplicar(activa(a, u.id), { t: 'terminarActivacion' })
    expect(M.unidad(f, u.id).caida).toBe(true)
  })
  it('Los Protocolos de reanimación devuelven a quien cayó con 1 herida, junto a su marcador', () => {
    const { p } = mesa('hierotek-circle'), u = p.unidades.filter((o) => o.lado === 0)[3], a = cede(M.aplicar(p, { t: 'dano', unidad: u.id, dano: 50, fuente: 'prueba' }))
    expect(a.marcadores.map((m) => [m.tipo, m.por])).toEqual([['reanimacion', u.id]])
    const r = cede(M.aplicar({ ...a, fase: 'iniciativa', punto: 3 }, { t: 'iniciativa', ganador: 0 })), v = M.unidad(r, u.id)
    expect([v.caida, v.heridas, v.lista, r.marcadores.length]).toEqual([false, 1, true, 0])
  })
  it('Quien actúa justo antes de caer no se queda encima de un compañero que ocupó su sitio', () => {
    const { p } = mesa('kasrkin'), [u, o] = p.unidades
    u.caida = true; u.heridas = 0; u.lista = false; o.pos = { x: u.pos!.x + 0.4, y: u.pos!.y }
    const q = M.aplicar(p, { t: 'libre', unidad: u.id, libre: { acciones: ['disparar'] }, nombre: 'Prueba' }), a = M.disco(q, M.unidad(q, u.id))!, b = M.disco(q, M.unidad(q, o.id))!
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r - 0.02)
    expect(Math.hypot(a.x - u.pos!.x, a.y - u.pos!.y)).toBeLessThan(1.5)
    expect(b).toEqual(M.disco(p, o))
  })
  it('Preguntar por la Matriz no se dispara con muchos agentes bajo sus efectos', () => {
    const { p } = mesa('canoptek-circle')
    p.unidades.filter((u) => !u.lado).forEach((u) => { u.efectos = [{ id: 'a:manipulador-de-matriz', nombre: 'Prueba', caduca: 'punto' }] })
    const t = performance.now()
    for (const u of p.unidades) M.lpaDe(p, u)
    expect(performance.now() - t).toBeLessThan(500)
  })
  it('La activación en grupo obliga a seguir con otro igual, y nunca encadena a un tercero', () => {
    const { p } = mesa('blooded')
    // Tres soldados rasos en el comando.
    for (const u of p.unidades.filter((o) => o.lado === 0).slice(-3)) { u.agente = 'soldado-traidor'; u.opcion = null; u.heridas = M.agenteDe(p, u).heridas }
    const xs = p.unidades.filter((u) => u.agente === 'soldado-traidor')
    expect(xs.length).toBe(3)
    const a = cede(M.aplicar(activa(p, xs[0].id), { t: 'terminarActivacion' }), false), fuera = p.unidades.find((u) => u.lado === 0 && u.agente !== 'soldado-traidor')!
    expect([a.turno, M.rechazo(a, { t: 'activar', unidad: xs[1].id, orden: 'trabar' }), M.rechazo(a, { t: 'ceder', lado: 0 })]).toEqual([0, null, 'La activación en grupo no se puede dejar pasar'])
    expect(M.rechazo(a, { t: 'activar', unidad: fuera.id, orden: 'trabar' })).toMatch(/grupo/)
    expect(cede(M.aplicar(M.aplicar(a, { t: 'activar', unidad: xs[1].id, orden: 'trabar' }), { t: 'terminarActivacion' }), false).turno).toBe(1)
  })
  it('Un cambio de LPA nunca pasa de 1, se sumen las reglas que se sumen', () => {
    const { p } = mesa('kasrkin'), u = p.unidades[1]
    u.efectos = [1, 2, 3].map((k) => ({ id: `x${k}`, nombre: 'x', lpa: 1, caduca: 'punto' as const }))
    expect(M.lpaDe(p, u)).toBe(M.agenteDe(p, u).lpa + 1)
  })
  it('Volar no paga el terreno, pero Cargar volando no da pulgadas de más', () => {
    const { p } = mesa('murderwing'), u = p.unidades.find((o) => o.lado === 0)!, mov = M.movDe(p, u), muro = { id: 'c', tipo: 'contenedor', x: u.pos!.x + 3, y: u.pos!.y, an: 1.5, al: 1.5, g: 0 }, q = { ...p, terreno: [muro] }, fin = { x: u.pos!.x + mov + 1.5, y: u.pos!.y }
    expect(M.costeTerreno(q, u, [u.pos!, fin]).extra).toBe(0)
    const e = q.unidades.find((o) => o.lado === 1)!; e.pos = { x: fin.x + 1.6, y: fin.y }
    expect(M.validarDestino(q, 'cargar', u, fin, mov + 2, [u.pos!, fin]).motivo).toMatch(/Volando/)
  })
  it('Duelistas: un éxito normal bloquea un crítico, salvo contra Brutal', () => {
    const b = (x: object) => ({ exitos: { criticos: 0, normales: 1 }, dano: [3, 4] as [number, number], reglas: { brutal: false } as never, heridas: 9, ...x }), l = (brutal: boolean) => ({ turno: 0 as const, acabada: false, bandos: [b({ duelista: true }), b({ exitos: { criticos: 1, normales: 0 }, reglas: { brutal } })] as never })
    expect([l(false), l(true)].map((x) => jugadasPosibles(x).filter((j) => j.hace === 'bloquear').length)).toEqual([1, 0])
  })
})

/** Lo que dicen las Reglas breves oficiales, punto por punto. Es la auditoría de la versión 3.0. */
describe('reglamento: zona de control, movimiento y armas', () => {
  const muro = (x: number, y: number) => ({ id: 'm', tipo: 'muro', x, y, an: 0.3, al: 4, g: 0 })
  it('Un muro entre dos agentes corta la zona de control', () => {
    const { p, el } = mesa('kasrkin', [], 'plague-marines'), u = p.unidades[0]; el().pos = { x: u.pos!.x + 1.9, y: u.pos!.y }
    expect(M.enemigosEncima(p, u)!.length).toBe(1)
    const q = { ...p, terreno: [muro(u.pos!.x + 0.95, u.pos!.y)] }
    expect([M.enemigosEncima(q, u)!.length, M.enemigosEncima(q, el(q))!.length]).toEqual([0, 0])
  })
  it('Tras disparar un arma Pesada no se mueve, salvo con la acción que ella permita', () => {
    const { p } = mesa('kasrkin'), u = p.unidades[0], con = (regla: string) => { const e = structuredClone(p.equipos[0]), a = e.agentes.find((x) => x.id === u.agente)!; a.armas = [{ id: 'mole', nombre: 'Mole', tipo: 'distancia', ataques: 4, impactar: 3, dano: [3, 4], reglas: [regla] }]; a.opciones = undefined; return { ...activa({ ...p, equipos: [e, p.equipos[1]] }, u.id) } }
    const tras = (regla: string, id: string) => { const q = con(regla); q.activa!.armas = ['mole']; q.activa!.hechas = ['disparar']; return M.puede(q, id).ok }
    expect([tras('Pesada', 'correr'), tras('Pesada', 'reposicionarse'), tras('Pesada (solo Correr)', 'correr'), tras('Pesada (solo Correr)', 'reposicionarse'), tras('Silenciosa', 'reposicionarse')]).toEqual([false, false, true, false, true])
  })
  it('Área solo alcanza a quien ve el blanco primario, también a quien dispara si está cerca', () => {
    const { p, el } = mesa('kasrkin', [], 'plague-marines'), u = p.unidades[0], b = el(), c = el(p, 1)
    b.pos = { x: 15, y: 11 }; c.pos = { x: 15, y: 12.9 }; u.pos = { x: 12.9, y: 11 }
    const e = structuredClone(p.equipos[0]), a = e.agentes.find((x) => x.id === u.agente)!; a.armas = [{ id: 'bum', nombre: 'Bum', tipo: 'distancia', ataques: 4, impactar: 3, dano: [3, 4], reglas: ['Área 2"'] }]; a.opciones = undefined
    const q = activa({ ...p, equipos: [e, p.equipos[1]] }, u.id), w = a.armas[0], tiro = (t: M.Partida) => secundarios(t, { ...nuevoDisparo(t, 'bum', b.id, { ...prepararDisparo(t, M.unidad(t, u.id), w, M.unidad(t, b.id)), manual: false }), hechos: [b.id] }).map((x) => x.id).sort()
    expect(tiro(q)).toEqual([u.id, c.id].sort())
    expect(tiro({ ...q, terreno: [{ id: 'm', tipo: 'muro', x: 15, y: 11.95, an: 4, al: 0.2, g: 0 }] })).toEqual([u.id])
  })
  it('Quien Carga no puede pasar por la zona de control de un enemigo libre y acabar lejos de él', () => {
    const { p, el } = mesa('kasrkin', [], 'plague-marines'), u = p.unidades[0]
    u.pos = { x: 10, y: 11 }; el().pos = { x: 13, y: 12.6 }; el(p, 1).pos = { x: 17.6, y: 11 }
    const fin = { x: 16.1, y: 11 }, va = (q: M.Partida) => M.validarDestino(q, 'cargar', M.unidad(q, u.id), fin, 7, [{ x: 10, y: 11 }, fin])
    expect(va(p).motivo).toMatch(/ya no puede alejarse/)
    const amigo = p.unidades[1]; amigo.pos = { x: 13, y: 14 }
    expect(va(p).ok).toBe(true)
  })
})
