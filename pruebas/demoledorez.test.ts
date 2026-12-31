import { describe, expect, it } from 'vitest'
import todos from '../src/estado/integrados'
import { crearCampo } from '../src/ia/campo'
import { decidir } from '../src/ia/decidir'
import { NIVELES } from '../src/ia/niveles'
import { planear, valorDetonar, type Plan } from '../src/ia/planes'
import { vetoArma, vetoBlanco } from '../src/motor/asalto'
import { semillado } from '../src/motor/azar'
import * as M from '../src/motor/partida'

/** Demoledorez contra Marines de Plaga, con todos lejos salvo los que cada prueba coloque. */
function mesa() {
  const [w, r] = ['wrecka-krew', 'plague-marines'].map((id) => todos.find((e) => e.id === id)!)
  const p = M.crearPartida({ nombre: 'Demoledorez', modo: 'tablero', mapa: 'nave', critica: 'faros', terreno: { suelo: 'nave', terreno: [], objetivos: [[15, 11]] }, ias: ['tactico', 'tactico'], bandos: [w, r].map((e) => ({ nombre: e.nombre, equipo: e, agentes: e.agentes.filter((a) => a.max > 0).map((a) => ({ agente: a.id, opcion: a.opciones?.[a.opciones.length - 1]?.id ?? null })), objetos: [], tactica: 'cuna' })) as unknown as [M.AltaBando, M.AltaBando] })
  p.fase = 'tiroteo'; p.punto = 2
  p.unidades.forEach((u, i) => { u.pos = { x: u.lado ? 28.5 : 1.5, y: 1.2 + (i % 8) * 2.7 }; u.orden = 'trabar'; u.lista = false })
  const yo = (id: string) => p.unidades.find((u) => u.agente === id)!, el = p.unidades.filter((u) => u.lado === 1), campo = () => crearCampo(p, 0, { ...NIVELES.tactico, ruido: 0 }, () => 0.5)
  const plan = (u: M.Unidad) => { u.lista = true; const c = campo(), f = c.mias.find((q) => q.id === u.id)!; return planear(c, f, f.lpa, [], 0, null)[0] }
  return { p, yo, el, campo, plan }
}
/** Deja jugar a la IA hasta que ese agente acabe su activación. */
function activa(p: M.Partida, u: M.Unidad, semilla = 4) {
  const r = semillado(semilla), planes: (Plan | null)[] = [null, null]
  for (let k = 0; k < 60; k++) { let hizo = false; for (const l of [0, 1] as const) { const d = decidir(p, l, 'tactico', planes[l], r); if (!d) continue; planes[l] = d.plan; for (const s of d.sucesos) if (!M.rechazo(p, s)) p = M.aplicar(p, s); hizo = true; break } if (!hizo || (!p.activa && !p.ofertas?.length && !M.unidad(p, u.id).lista)) break }
  return p
}

describe('la IA de los Demoledorez', () => {
  it('detona cuando el golpe alcanza a varios, y daña también a quien la lleva', () => {
    const { p, yo, el, plan } = mesa(), t = yo('tronchademoledor')
    t.pos = { x: 10, y: 11 }; el[0].pos = { x: 11.6, y: 11 }; el[1].pos = { x: 13.1, y: 10.6 }; el[2].pos = { x: 11.8, y: 12.6 }
    expect(plan(t).pasos).toEqual([{ t: 'combatir', blanco: el[0].id, arma: 'palokabum-detonar' }])
    const q = activa(p, t)
    expect(q.registro.some((x) => /^Detonar da/.test(x.texto))).toBe(true)
    expect([t, ...el.slice(0, 3)].every((u) => M.unidad(q, u.id).heridas < u.heridas)).toBe(true)
    // Solo sirve la primera vez en toda la batalla.
    expect(M.unidad(q, t.id).usos['palokabum-detonar']).toBe(1)
  })
  it('no detona si eso le cuesta más a los suyos que al enemigo', () => {
    const { p, yo, el, campo } = mesa(), t = yo('tronchademoledor'), w = M.armasDe(p, t).find((x) => x.id === 'palokabum-detonar')!, nota = () => { const c = campo(); return valorDetonar(c, c.mias.find((q) => q.id === t.id)!, c.suyas.find((q) => q.id === el[0].id)!, w).valor }
    t.pos = { x: 10, y: 11 }; el[0].pos = { x: 11.6, y: 11 }
    const solo = nota()
    yo('noble-jefazo-demoledorez').pos = { x: 13.3, y: 11 }; yo('tronchapeleon').pos = { x: 11.6, y: 12.8 }
    expect(nota()).toBeLessThan(solo - 10)
    expect(nota()).toBeLessThan(0)
  })
  it('con poca vida prefiere el éxito normal si el crítico lo tumbaría para nada', () => {
    const { p, yo, el, campo } = mesa(), t = yo('tronchademoledor'), w = M.armasDe(p, t).find((x) => x.id === 'palokabum-detonar')!
    t.pos = { x: 10, y: 11 }; el[0].pos = { x: 11.6, y: 11 }; el[0].heridas = 6
    const c = campo(), v = valorDetonar(c, c.mias.find((q) => q.id === t.id)!, c.suyas.find((q) => q.id === el[0].id)!, w)
    // A un enemigo con 6 heridas ya lo mata cualquiera de los dos.
    expect(v.normal).toBeGreaterThan(v.critico)
  })
  it('lanza el induktor donde más enemigos estorba y lejos de los suyos', () => {
    const { p, yo, el, plan } = mesa(), k = yo('kobeteador-petatankez')
    // Solo con el induktor, para mirar si sabe usarlo y dónde.
    p.equipos = structuredClone(p.equipos)
    for (const o of p.equipos[0].agentes.find((a) => a.id === k.agente)!.opciones!) o.armas = o.armas.filter((a) => a !== 'lanzakobetez')
    k.opcion = 'induktor'; k.pos = { x: 6, y: 11 }; el[0].pos = { x: 17, y: 10 }; el[1].pos = { x: 18.8, y: 11 }; el[2].pos = { x: 17, y: 12.2 }
    const paso = plan(k).pasos.find((x) => x.t === 'indukzion')
    expect(paso?.t === 'indukzion' && el.slice(0, 3).every((e) => Math.hypot(e.pos!.x - paso.pos.x, e.pos!.y - paso.pos.y) < 3.5)).toBe(true)
    const q = activa(p, k), m = q.marcadores.find((x) => x.tipo === 'indukzion')
    expect(m?.puntos).toBeGreaterThanOrEqual(1)
    expect(M.unidad(q, k.id).usos['kobete-induktor']).toBe(1)
    // Con los suyos rodeando a un enemigo, ahí no lo lanza.
    const z = mesa(), v = z.yo('kobeteador-petatankez')
    z.p.equipos = p.equipos; v.opcion = 'induktor'; v.pos = { x: 6, y: 11 }; z.el[0].pos = { x: 17, y: 11 }
    z.yo('noble-jefazo-demoledorez').pos = { x: 15.2, y: 11 }; z.yo('tronchapeleon').pos = { x: 17, y: 9.2 }; z.yo('tronchademoledor').pos = { x: 17, y: 12.8 }
    const otro = z.plan(v).pasos.find((x) => x.t === 'indukzion')
    if (otro?.t === 'indukzion') expect(Math.hypot(otro.pos.x - 17, otro.pos.y - 11)).toBeGreaterThan(6)
  })
  it('el Garrapato bomba no dispara de lejos: carga y estalla sobre sí mismo', () => {
    const { p, yo, el, plan } = mesa(), g = yo('garrapato-bomba-demoledorez'), w = M.armasDe(p, g).find((x) => x.id === 'explozivoz')!
    g.pos = { x: 10, y: 11 }; el[0].pos = { x: 15, y: 9.9 }; el[1].pos = { x: 15, y: 12.5 }; el[2].pos = { x: 16.9, y: 11.2 }
    for (const e of el.slice(0, 3)) e.heridas = 7
    expect([vetoBlanco(p, g, w, el[0]), vetoBlanco(p, g, w, g)]).toEqual(['Esta arma no elige blanco', null])
    expect(plan(g).pasos.map((x) => x.t)).toEqual(['mover', 'estallar'])
    const q = activa(p, g)
    expect(q.registro.filter((x) => /con Explozivoz/.test(x.texto)).length).toBeGreaterThanOrEqual(2)
  })
  it('con un enemigo encima solo puede disparar lo que estalla', () => {
    const { p, yo, el } = mesa(), g = yo('garrapato-bomba-demoledorez'), a = yo('artillero-petatankez'), w = (u: M.Unidad) => M.armasDe(p, u).find((x) => x.tipo === 'distancia')!
    g.pos = { x: 10, y: 11 }; el[0].pos = { x: 11.6, y: 11 }; a.pos = { x: 10, y: 5 }; el[1].pos = { x: 11.6, y: 5 }
    expect([vetoArma(p, g, w(g)), vetoArma(p, a, w(a))]).toEqual([null, 'Tiene un enemigo encima'])
    g.lista = a.lista = true
    expect([M.puede(M.aplicar(p, { t: 'activar', unidad: g.id, orden: 'trabar' }), 'disparar').ok, M.puede(M.aplicar(p, { t: 'activar', unidad: a.id, orden: 'trabar' }), 'disparar').ok]).toEqual([true, false])
  })
})
