import { describe, expect, it } from 'vitest'
import todos from '../src/estado/integrados'
import { nuevaLucha, nuevoDisparo } from '../src/motor/partida'
import * as M from '../src/motor/partida'
import { calcularDisparo, calcularLucha, prepararDisparo } from '../src/motor/asalto'
import { abrirLucha } from '../src/motor/resolver'
import { semillado } from '../src/motor/azar'
import { elegibles, opcionesDe, resolverOferta, tandables, usables, usar, usosAsalto, vetoUso, type Usable } from '../src/motor/usos'
import { invariantes } from '../src/ia/simulador'
import type { Equipo, Lado } from '../src/tipos'

const equipo = (id: string) => todos.find((e) => e.id === id)!
/** Mesa en pleno tiroteo, con los dos comandos enteros y todos sus objetos a mano. */
function mesa(e: Equipo, r: Equipo, punto = 2): M.Partida {
  let p = M.crearPartida({ nombre: 'Usos', modo: 'tablero', mapa: 'nave', critica: 'faros', terreno: { suelo: 'nave', terreno: [], objetivos: [[15, 11], [8, 6], [22, 16]] }, bandos: [e, r].map((x) => ({ nombre: x.nombre, equipo: x, agentes: M.listaSugerida(x), objetos: x.equipo.map((o) => o.id), tactica: 'cuna' })) as [M.AltaBando, M.AltaBando] })
  p.unidades.forEach((u) => { const i = +u.id.split('-')[1]; u.pos = u.lado ? { x: 25 - (i % 2) * 3, y: 1.6 + i * 1.4 } : { x: 5 + (i % 2) * 3, y: 1.6 + i * 1.4 }; u.orden = 'trabar' })
  p.punto = punto; p.fase = 'tiroteo'; p.turno = 0; p.iniciativa = 0
  for (const b of p.bandos) b.pm = 9
  return p
}
const sigue = (p: M.Partida, xs: M.Suceso[]) => { for (const s of xs) { if (s.t === 'dano' && M.unidad(p, s.unidad).caida) continue; const no = M.rechazo(p, s); if (no) throw new Error(`${no}: ${JSON.stringify(s).slice(0, 160)}`); p = M.aplicar(p, s) } return p }
const junta = (p: M.Partida, a: M.Unidad, b: M.Unidad, d = 0.4) => { const r = M.disco(p, a)!.r + M.disco(p, b)!.r; b.pos = { x: a.pos!.x + r + d, y: a.pos!.y } }

describe('todos los usos de los 50 equipos', () => {
  const fijos = semillado(5)
  it.each(todos.map((e) => [e.nombre, e] as const))('%s: cada uso produce sucesos legales y deja la mesa entera', (_, e) => {
    const r = equipo(e.id === 'kasrkin' ? 'plague-marines' : 'kasrkin')
    for (const x of usables(mesa(e, r), 0)) for (const op of [undefined, ...opcionesDe(mesa(e, r), x).map((o) => o.id)]) {
      let p = mesa(e, r)
      // Se le dan las condiciones más favorables; lo que se mira es que nada se rompa.
      const u = p.unidades.find((o) => o.lado === 0 && !vetoSinCondiciones(p, x, o)) ?? p.unidades[0], contra = p.unidades.find((o) => o.lado === 1)!
      junta(p, u, contra)
      for (const f of e.fichas ?? []) if (!f.rival) u.fichas[f.id] = 1
      if (x.uso.en === 'gambito') p.fase = 'gambitos'
      if (['activacion', 'accion', 'antes', 'guarda', 'tirada', 'dano', 'critico'].includes(x.uso.en)) p = M.aplicar(p, { t: 'activar', unidad: u.id, orden: 'trabar' })
      p.ofertas = []
      const g = x.uso.elige, elegido = g?.que === 'objetivo' ? 'o0' : g?.que === 'enemigo' ? contra.id : g ? (p.unidades.find((o) => o.lado === 0 && o.id !== u.id) ?? u).id : null
      const { sucesos } = usar(p, x, { u: M.unidad(p, u.id), contra: M.unidad(p, contra.id), elegido, sitio: { x: 10, y: 10 }, opcion: op, golpe: 3 }, fijos)
      for (const s of sucesos) { if ((s.t === 'dano' && M.unidad(p, s.unidad).caida) || ['ceder', 'siguiente', 'gastaPA'].includes(s.t) || (s.t === 'colocar' && !s.pos)) continue; p = M.aplicar(p, s) }
      expect([x.id, invariantes(p).filter((m) => !/solapan/.test(m))]).toEqual([x.id, []])
      expect(M.leerPartida(JSON.parse(JSON.stringify(p))).ok).toBe(true)
    }
  })
  /** Quién puede usarlo por sus claves, sin mirar el resto. */
  const vetoSinCondiciones = (p: M.Partida, x: Usable, u: M.Unidad) => vetoUso(p, { ...x, uso: { ...x.uso, si: undefined, elige: undefined, tanda: undefined, haz: undefined } }, u)
})

describe('usos con su resultado exacto', () => {
  const con = (id: string, rival = 'kasrkin') => { const p = mesa(equipo(id), equipo(rival)), yo = (clave: string) => p.unidades.find((u) => u.lado === 0 && (u.agente.includes(clave) || clave === '*'))!, el = p.unidades.find((u) => u.lado === 1)!; return { p, yo, el } }
  const de = (p: M.Partida, id: string, k = 0, l: Lado = 0) => usables(p, l).find((x) => x.id === id && x.k === k)!
  const dados = (...v: number[]) => v.map((valor) => ({ valor, repetido: false }))
  /** Un disparo ya tirado, con lo que haya gastado cada uno. */
  const disparo = (p: M.Partida, a: M.Unidad, b: M.Unidad, at: number[], def: number[] | null, usos: string[] = []) => {
    const w = M.armasDe(p, a).find((x) => x.tipo === 'distancia' && !/granada/i.test(x.nombre))!, q = { ...p, activa: { unidad: a.id, pa: 0, hechas: [], movido: 0, reaccion: false } }
    const s = { ...nuevoDisparo(q, w.id, b.id, { ...prepararDisparo(q, a, w, b), manual: false }), ataque: dados(...at), defensa: def && dados(...def), usos }
    return { q: { ...q, asalto: s }, s, c: calcularDisparo({ ...q, asalto: s }, s) }
  }

  it('Sellos de pureza: dos fallos se quedan en un fallo menos y un normal más, una vez por punto', () => {
    const { p, yo, el } = con('angels-of-death'), a = yo('*'), x = de(p, 'sellos-de-pureza')
    const sin = disparo(p, a, el, [1, 1, 5, 5], null), ya = disparo(p, a, el, [1, 1, 5, 5], null, [`${a.id}|${x.id}`])
    expect([sin.c.guardado!.exitos, ya.c.guardado!.exitos]).toEqual([{ criticos: 0, normales: 2 }, { criticos: 0, normales: 3 }])
    expect(usosAsalto(sin.q, sin.s, 0).map((o) => o.x.id)).toContain('sellos-de-pureza')
    const q = sigue(sin.q, usar(sin.q, x, { u: a }).sucesos)
    expect(usosAsalto(q, q.asalto!, 0).map((o) => o.x.id)).not.toContain('sellos-de-pureza')
    expect(vetoUso(q, x, a)).toBe('Usado en este punto')
  })
  it('Fisiología transhumana sube un éxito de defensa a crítico y cuesta 1 PM', () => {
    const { p, yo, el } = con('angels-of-death'), b = yo('*'), d = disparo({ ...p, turno: 1 }, el, b, [6, 1, 1, 1], [5, 1, 1])
    expect(d.c.exDef).toEqual({ criticos: 0, normales: 1 })
    const q = sigue(d.q, usar(d.q, de(p, 'fisiologia-transhumana'), { u: b, contra: el }).sucesos)
    expect(calcularDisparo(q, q.asalto as typeof d.s).exDef).toEqual({ criticos: 1, normales: 0 })
    expect([q.bandos[0].pm, q.bandos[0].ardides]).toEqual([8, ['fisiologia-transhumana']])
  })
  it('Un fiel seguidor ocupa el sitio del Demagogo y conserva la cobertura que tuviera él', () => {
    const { p, yo, el } = con('chaos-cult'), b = yo('demagogo'), s = yo('devoto')
    s.pos = { x: b.pos!.x, y: b.pos!.y + 1.6 }
    const d = disparo({ ...p, turno: 1 }, el, b, [5, 5], null), x = de(p, 'fiel-seguidor'), a = { ...d.s, ataque: null, cond: { ...d.s.cond, cubierto: true } }, q0 = { ...d.q, asalto: a }
    expect(usosAsalto(q0, a, 0).map((o) => o.x.id)).toContain('fiel-seguidor')
    expect(elegibles(q0, x, b, el)).toContain(s.id)
    const q = sigue(q0, usar(q0, x, { u: b, contra: el, elegido: s.id }).sucesos), z = q.asalto as typeof d.s
    expect([z.blanco, z.cond.cubierto]).toEqual([s.id, true])
  })
  it('¡Ezto ez un razguño! solo sirve durante el daño y borra un dado normal', () => {
    const { p, yo, el } = con('kommandos'), b = yo('orkorraso') ?? yo('noble'), x = de(p, 'zolo-ez-un-razguno'), d = disparo({ ...p, turno: 1 }, el, b, [5, 5, 1, 1], [1, 1, 1])
    const q = sigue(d.q, usar(d.q, x, { u: b, contra: el }).sucesos), c = calcularDisparo(q, q.asalto as typeof d.s)
    expect(d.c.bruto - c.bruto).toBe(d.c.dano[0])
  })
  it('Muerte y frenesí: al caer un Mutante se ofrece, y no se sigue sin decidirlo', () => {
    const { p, yo, el } = con('chaos-cult'), m = yo('devoto')
    m.agente = 'mutante-del-caos'
    junta(p, m, el)
    let q = M.aplicar({ ...p, turno: 1 }, { t: 'activar', unidad: el.id, orden: 'trabar' })
    q = M.aplicar(q, { t: 'dano', unidad: m.id, dano: 99, fuente: 'prueba' })
    expect(q.ofertas?.map((o) => [o.id, o.lado])).toEqual([['muerte-y-frenesi', 0]])
    expect(M.rechazo(q, { t: 'terminarActivacion' })).toMatch(/Muerte y frenesí/)
    const antes = M.unidad(q, el.id).heridas, f = sigue(q, resolverOferta(q, true, { elegido: el.id }, () => 0.9))
    expect([antes - M.unidad(f, el.id).heridas, f.ofertas?.length, f.bandos[0].pm]).toEqual([3, 0, 8])
  })
  it('El cepo solo se gasta si atrapa, y entonces el enemigo no puede Retroceder', () => {
    const { p, yo, el } = con('mandrakes'), m = yo('*')
    junta(p, m, el)
    // Los susurros y demás respuestas al activarse no vienen al caso.
    const q = { ...M.aplicar({ ...p, turno: 1 }, { t: 'activar', unidad: el.id, orden: 'trabar' }), ofertas: [] }, mover: M.Suceso = { t: 'mover', id: 'retroceder', nombre: 'Retroceder', pa: 2, destino: { x: 20, y: 20 }, coste: 4 }
    const o = M.aplicar(q, mover)
    expect([o.ofertas?.[0].id, M.unidad(o, el.id).pos]).toEqual(['cepo-de-cadena', el.pos])
    const falla = sigue(o, resolverOferta(o, true, {}, () => 0)), atrapa = sigue(o, resolverOferta(o, true, {}, () => 0.9))
    expect(M.unidad(falla, el.id).pos).toEqual({ x: 20, y: 20 })
    expect(falla.bandos[0].usosEquipo['uso:cepo-de-cadena:2']).toBeUndefined()
    expect([M.unidad(atrapa, el.id).pos, M.puede(atrapa, 'retroceder').motivo]).toEqual([el.pos, 'Una regla rival se lo impide'])
  })
  it('Una tanda reparte acciones gratis sin gastar activaciones y bloquea el resto hasta acabar', () => {
    const { p } = con('kommandos')
    p.fase = 'gambitos'
    for (const u of p.unidades) u.orden = 'ocultar'
    const x = de(p, 'sssshhhh'), q = sigue(p, usar(p, x, { u: null }).sucesos), us = tandables(q, q.tanda!)
    expect(us.length).toBeGreaterThan(3)
    expect(M.rechazo(q, { t: 'pasar', lado: 1 })).toMatch(/acciones gratis/)
    let c = sigue(q, [{ t: 'libre', unidad: us[0].id, libre: x.uso.tanda!.libre, nombre: x.nombre }])
    expect([M.puede(c, 'correr').ok, M.puede(c, 'disparar').ok, M.costeBasica(c, us[0], 'correr')]).toEqual([true, false, 0])
    const de0 = us[0].pos!
    c = sigue(c, [{ t: 'mover', id: 'correr', nombre: 'Correr', pa: 0, destino: { x: de0.x, y: de0.y + 0.4 }, coste: 1 }])
    expect([c.activa, M.unidad(c, us[0].id).lista, tandables(c, c.tanda!).some((u) => u.id === us[0].id)]).toEqual([null, true, false])
    expect(sigue(c, [{ t: 'finTanda' }]).tanda).toBeNull()
  })
  it('Bien adiestrados: el segundo va justo después, antes que el rival', () => {
    const { p } = con('elucidian-starstriders'), [a, b] = p.unidades.filter((u) => u.lado === 0 && /infante/.test(u.agente))
    b.pos = { x: a.pos!.x + 1.5, y: a.pos!.y }
    let q = M.aplicar(p, { t: 'activar', unidad: a.id, orden: 'trabar' })
    q = sigue(q, usar(q, de(q, 'bien-adiestrados'), { u: M.unidad(q, a.id), elegido: b.id }).sucesos)
    q = M.aplicar(q, { t: 'terminarActivacion' })
    expect([q.turno, q.siguiente?.unidad]).toEqual([0, b.id])
    const otra = M.listas(q, 0).find((u) => u.id !== b.id)!
    expect(M.rechazo(q, { t: 'activar', unidad: otra.id, orden: 'trabar' })).toMatch(/le toca a/)
    q = sigue(q, [{ t: 'activar', unidad: b.id, orden: 'trabar' }, { t: 'terminarActivacion' }])
    expect(q.turno).toBe(1)
  })
  it('Emboscada salvaje: quien contraataca golpea primero', () => {
    const { p, yo, el } = con('farstalker-kinband'), b = yo('*')
    p.terreno = [{ id: 'z', tipo: Object.keys(M.clases).find((k) => M.clases[k].clase === 'ligero')!, x: b.pos!.x - 1, y: b.pos!.y, an: 0.5, al: 1, g: 0 }]
    junta(p, b, el)
    const q0 = M.aplicar({ ...p, turno: 1 }, { t: 'activar', unidad: el.id, orden: 'trabar' }), w = (u: M.Unidad) => M.armasDe(q0, u).find((x) => x.tipo === 'cuerpo')!.id, a = nuevaLucha(q0, b.id, { armas: [w(el), w(b)], apoyo: [0, 0], quita: {}, manual: false }), q1 = { ...q0, asalto: a }
    expect(usosAsalto(q1, a, 0).map((o) => o.x.id)).toContain('emboscada-salvaje')
    const q = sigue(q1, [...usar(q1, de(q1, 'emboscada-salvaje'), { u: M.unidad(q1, b.id), contra: M.unidad(q1, el.id) }).sucesos, { t: 'asalto', cambio: { dados: [dados(5, 5, 5), dados(5, 5, 5)] } }]), l = (abrirLucha(q, q.asalto as typeof a) as { cambio: { lucha: { turno: number } } }).cambio.lucha
    expect(l.turno).toBe(1)
  })
  it('El aura de los infectados y la lesión no se suman, y el gas quita LPA a todos', () => {
    const { p, yo, el } = con('chaos-cult'), m = yo('devoto')
    m.agente = 'mutante-del-caos'
    junta(p, m, el)
    p.bandos[0].ardides = ['aura-enfermiza']
    expect(M.peorImpactar(p, el)).toBe(1)
    el.heridas = 1
    expect(M.peorImpactar(p, el)).toBe(1)
    const antes = M.lpaDe(p, el)
    p.marcadores.push({ id: 'g', tipo: 'gas', lado: 0, x: el.pos!.x, y: el.pos!.y })
    expect([antes - M.lpaDe(p, el), M.agenteDe(p, m).lpa - M.lpaDe(p, m)]).toEqual([1, 1])
  })
  it('Un objetivo elegido suma 1 LPA para controlarlo y se olvida al punto siguiente', () => {
    const { p, yo, el } = con('battleclade'), a = yo('servidor')
    a.pos = { x: 15, y: 12.8 }; el.pos = { x: 15, y: 9.2 }
    for (const u of p.unidades) if (u !== a && u !== el) u.pos = { x: u.lado ? 28 : 2, y: 1 + +u.id.split('-')[1] * 1.9 }
    expect(M.controlDe(p, p.objetivos[0])).toBeNull()
    p.fase = 'gambitos'
    let q = sigue(p, usar(p, de(p, 'adquisicion-priorizada'), { u: null, elegido: 'o0' }).sucesos)
    expect(M.controlDe(q, q.objetivos[0])).toBe(0)
    q = M.aplicar({ ...q, fase: 'iniciativa', punto: 3 }, { t: 'iniciativa', ganador: 0, humos: [] })
    expect(M.controlDe(q, q.objetivos[0])).toBeNull()
  })
  it('Un combate con la mitad del primer golpe y con aguante contra críticos', () => {
    const { p, yo, el } = con('goremongers'), b = yo('*')
    junta(p, b, el)
    p.bandos[0].ardides = ['tenacidad-sangrienta']
    const q = M.aplicar({ ...p, turno: 1 }, { t: 'activar', unidad: el.id, orden: 'trabar' }), w = (u: M.Unidad) => M.armasDe(q, u).find((x) => x.tipo === 'cuerpo')!.id, a = { ...nuevaLucha(q, b.id, { armas: [w(el), w(b)], apoyo: [0, 0] as [number, number], quita: {}, manual: false }), dados: [dados(6, 6), dados(1)] as [ReturnType<typeof dados>, ReturnType<typeof dados>] }
    const l = (abrirLucha({ ...q, asalto: a }, a) as { cambio: { lucha: { bandos: { mitad?: boolean }[] } } }).cambio.lucha
    expect(l.bandos.map((x) => !!x.mitad)).toEqual([false, true])
    expect(calcularLucha(q, a, 0).dano[1]).toBeGreaterThan(2)
  })
})
