/**
 * Una persona de mentira contra la IA. Solo hace lo que la interfaz le dejaría hacer en cada momento, así que si en algún
 * instante no puede actuar ninguno de los dos, la batalla se habría quedado colgada en pantalla.
 */
import todos from '../../src/estado/integrados'
import { comandoIA, decidir, eligeContraataque } from '../../src/ia/decidir'
import { invariantes } from '../../src/ia/simulador'
import type { Plan } from '../../src/ia/planes'
import { armasLucha, calcularDisparo, calcularLucha, prepararDisparo, secundarios, vetoArma, vetoBlanco, type AsaltoDisparo, type AsaltoLucha } from '../../src/motor/asalto'
import { semillado, terrenoAlAzar } from '../../src/motor/azar'
import { jugadasPosibles } from '../../src/motor/combate'
import { resistir, tirar, tirarAtaque } from '../../src/motor/dados'
import * as M from '../../src/motor/partida'
import { abrirLucha, accionMarcador, aplicarDisparo, cerrarLucha, jugarLucha, terminarDisparo } from '../../src/motor/resolver'
import { elegibles, opcionesDe, resolverOferta, tandables, usable, usableDe, usables, usar, usosAsalto, vetoUso, type Usable } from '../../src/motor/usos'

export function contraPersona(semilla: number, ids: [number, number]) {
  const r = semillado(semilla), eqs = [...todos].sort((a, b) => a.id.localeCompare(b.id)), de = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)], nivel = 'veterano' as const
  let p = M.crearPartida({ nombre: 'Persona', modo: 'tablero', mapa: 'nave', critica: de(['faros', 'ceniza', 'cierre']), terreno: terrenoAlAzar(r), ias: [null, nivel], bandos: ids.map((i) => ({ nombre: eqs[i].nombre, equipo: eqs[i], ...comandoIA(eqs[i], nivel, r) })) as [M.AltaBando, M.AltaBando] }), plan: Plan | null = null, n = 0
  const falla = (x: string) => new Error(`semilla ${semilla}, ${eqs[ids[0]].id} contra ${eqs[ids[1]].id}, paso ${n}, ${p.fase} ${p.punto}: ${x}; asalto ${p.asalto?.tipo} ${JSON.stringify(p.asalto && { ...p.asalto, cond: 0, activas: 0 }).slice(0, 400)}; activa ${JSON.stringify(p.activa)}`)
  const juega = (xs: M.Suceso[], quien: string) => { let k = 0; for (const s of xs) { if (s.t === 'dano' && M.unidad(p, s.unidad).caida) continue; const no = M.rechazo(p, s); if (no) { if (!k) throw falla(`${quien}: ${no} en ${JSON.stringify(s).slice(0, 200)}`); break } p = M.aplicar(p, s); k++; const f = invariantes(p); if (f.length) throw falla(`${quien}, tras ${s.t}: ${f.join('; ')}`) } return true }
  const cambia = (cambio: object) => juega([{ t: 'asalto', cambio } as M.Suceso], 'persona')
  /** Usa algo con una elección cualquiera de las válidas; falso si no hay ninguna. */
  const gasta = (x: Usable, u: M.Unidad | null, contra: M.Unidad | null, hecho: (q: { elegido?: string; opcion?: string; actor?: string; sitio?: { x: number; y: number } }) => M.Suceso[] = (q) => usar(p, x, { u, contra, ...q }, r).sucesos) => {
    const ops = opcionesDe(p, x), actores = x.uso.actor && !u ? p.unidades.filter((o) => o.lado === x.lado && !o.caida && o.pos && !vetoUso(p, x, o)) : [], a = actores.length ? de(actores) : u
    if (x.uso.actor && !a) return false
    const es = x.uso.elige && x.uso.elige.que !== 'sitio' ? elegibles(p, x, a, contra) : []
    if (x.uso.elige && x.uso.elige.que !== 'sitio' && !es.length) return false
    return juega(hecho({ elegido: es.length ? de(es) : undefined, opcion: ops.length ? de(ops).id : undefined, actor: a?.id, sitio: { x: 5 + r() * 20, y: 3 + r() * 16 } }), `persona usa ${x.id}`)
  }
  const espera = (l: 0 | 1, hecho?: boolean) => !hecho && l === 1 && usosAsalto(p, p.asalto!, 1).length > 0
  const mios = () => usosAsalto(p, p.asalto!, 0)
  const disparo = (a: AsaltoDisparo): boolean => {
    const c = calcularDisparo(p, a), mia = c.yo.lado === 0, suya = c.obj ? c.obj.lado === 0 : true
    if (mios().length && r() < 0.4) { const q = de(mios()); if (gasta(q.x, q.u, q.contra)) return true }
    if (!c.obj) { if (!mia) return false; const s = secundarios(p, a); return !a.calor && s.length && (c.reglas.area || r() < 0.5) ? (() => { const u = de(s); return cambia({ blanco: u.id, ...prepararDisparo(p, c.yo, c.arma, u, a) }) })() : juega(a.calor ? [{ t: 'finAsalto' }] : terminarDisparo(p, a, a.hechos, r), 'persona') }
    if (!a.ataque) { if (mia) return espera(c.obj.lado, a.visto) ? false : cambia({ ataque: tirarAtaque(c.ataques, c.reglas, r) }); return mios().length && !a.visto ? cambia({ visto: true }) : false }
    if (!a.defensa) return !(!mia && !a.listoA) && (suya || (!suya && mia)) ? cambia({ listoA: true, defensa: tirar(c.nDef, r) }) : false
    if (c.faltaResistir) return suya ? cambia({ resistencia: resistir(c.porDado, c.modo ?? 'tirar', r) }) : false
    return (!suya && !a.listoD) || !(mia || suya) ? false : juega(aplicarDisparo(p, a, r), 'persona')
  }
  const lucha = (a: AsaltoLucha): boolean => {
    const par = [M.unidad(p, a.atacante), M.unidad(p, a.blanco)], yo = (par[0].lado === 0 ? 0 : 1) as 0 | 1, l = a.lucha
    if (eligeContraataque(p, a)) return cambia({ armas: [a.armas[0], de(armasLucha(p, par[1])).id], listos: [false, true] })
    if (mios().length && r() < 0.4) { const q = de(mios()); if (gasta(q.x, q.u, q.contra)) return true }
    if (!a.dados[0]) { if (yo === 0) { if (espera(1, a.visto)) return false; const c = [calcularLucha(p, a, 0), calcularLucha(p, a, 1)]; return cambia({ dados: c.map((q) => tirarAtaque(q.ataques, q.reglas, r)) }) } return mios().length && !a.visto ? cambia({ visto: true }) : false }
    if (!l) return a.listos?.[1 - yo] ? juega([abrirLucha(p, a)], 'persona') : false
    if (l.acabada) return juega(cerrarLucha(p, a), 'persona')
    const critico = a.golpe?.critico && !a.golpe.visto && a.golpe.de === par[yo].id
    if (mios().length && (!a.armado?.[yo] || critico)) return cambia({ armado: yo ? [a.armado?.[0] ?? false, true] : [true, a.armado?.[1] ?? false], ...(critico ? { golpe: { ...a.golpe!, visto: true } } : {}) })
    if (l.turno !== yo || espera(1, a.armado?.[1 - yo])) return false
    const js = jugadasPosibles(l)
    return js.length ? juega(jugarLucha(p, a, de(js), r), 'persona') : false
  }
  /** Un movimiento legal cualquiera, como el que se marcaría en el tablero. */
  const mueve = (ids: string[]) => { const u = M.unidad(p, p.activa!.unidad); if (u.pos) for (let k = 0; k < 25; k++) { const id = de(ids), t = M.alcanceDe(p, u, id, p.activa!.reaccion), g = r() * 6.283, d = 0.6 + r() * Math.max(0, t - 0.6), q = { x: u.pos.x + Math.cos(g) * d, y: u.pos.y + Math.sin(g) * d }; if (!M.puede(p, id).ok) continue; const ruta = [u.pos, q], coste = Math.ceil(d) + M.costeTerreno(p, u, ruta).extra; if (M.validarDestino(p, id, u, q, coste, ruta).ok) return juega([{ t: 'mover', id, nombre: id, pa: M.costeBasica(p, u, id), destino: q, coste, ruta }], 'persona') } return false }
  const MOV = ['reposicionarse', 'correr', 'cargar', 'retroceder'], suelto = (en: Usable['uso']['en'][], u: M.Unidad | null) => { const xs = usables(p, 0).filter((x) => en.includes(x.uso.en) && !x.uso.fijo && !vetoUso(p, x, x.uso.actor ? null : u)); return xs.length > 0 && gasta(de(xs), u, null) }
  const turno = (): boolean => {
    if (p.ofertas?.length && !p.activa?.libre) { const o = p.ofertas[0], x = usableDe(p, o); if (o.lado) return false; if (x && r() < 0.75 && !vetoUso(p, x, null, o.contra ? M.unidad(p, o.contra) : null) && gasta(x, o.unidad ? M.unidad(p, o.unidad) : null, o.contra ? M.unidad(p, o.contra) : null, (q) => resolverOferta(p, true, q, r))) return true; return juega(resolverOferta(p, false, {}, r), 'persona') }
    if (p.tanda && !p.activa?.libre) { const t = p.tanda, x = usable(p, t.lado, t.id, t.k)!; if (t.lado) return false; const us = tandables(p, t); if (!us.length || r() < 0.2) return juega([{ t: 'finTanda' }], 'persona'); const u = de(us); return juega(x.uso.tanda!.libre.acciones.includes('orden') ? [{ t: 'orden', unidad: u.id, orden: 'trabar' }, { t: 'tanda', tanda: { ...t, quedan: t.quedan - 1, hechos: [...t.hechos, u.id] } }] : [{ t: 'libre', unidad: u.id, libre: x.uso.tanda!.libre, nombre: x.nombre }], 'persona') }
    if (p.activa) {
      const a = p.activa, u = M.unidad(p, a.unidad), fin = () => juega([{ t: 'terminarActivacion' }], 'persona')
      if (u.lado) return false
      if (!u.pos) return fin()
      const z = r()
      if (z < 0.2 && !a.libre && suelto(['activacion'], u)) return true
      if (z < 0.5 && mueve(a.libre ? a.libre.acciones.filter((x) => MOV.includes(x)).concat('correr') : MOV)) return true
      const w = M.armasDe(p, u).filter((x) => x.tipo === 'distancia' && !vetoArma(p, u, x) && M.puede(p, 'disparar', M.paDisparo(p, u, x)).ok).flatMap((x) => M.vivas(p, 1).filter((e) => !vetoBlanco(p, u, x, e)).map((e) => [x, e] as const))
      if (w.length && z < 0.85) { const [x, e] = de(w); return juega([{ t: 'accion', id: 'disparar', nombre: 'Disparar', pa: M.paDisparo(p, u, x) }, { t: 'usarArma', unidad: u.id, arma: x.id }, { t: 'asaltar', asalto: M.nuevoDisparo(p, x.id, e.id, { ...prepararDisparo(p, u, x, e), manual: false }) }], 'persona') }
      const encima = M.enemigosEncima(p, u) ?? [], mias = armasLucha(p, u)
      if (encima.length && mias.length && M.puede(p, 'combatir').ok) { const e = de(encima), s = armasLucha(p, e)[0]; if (s) return juega([{ t: 'accion', id: 'combatir', nombre: 'Combatir', pa: M.paCombate(p, u) }, { t: 'asaltar', asalto: M.nuevaLucha(p, e.id, { armas: [de(mias).id, s.id], apoyo: [0, 0], quita: {}, manual: false }) }], 'persona') }
      if (z < 0.95) for (const id of ['mision', 'recoger', 'colocar'] as const) if (M.puede(p, id).ok) { const xs = accionMarcador(p, id); if (xs) return juega(xs, 'persona') }
      return fin()
    }
    switch (p.fase) {
      case 'despliegue': return p.unidades.some((u) => !u.lado && !u.pos && !u.reserva) ? juega([{ t: 'autodesplegar', lado: 0, cuantos: Math.ceil(M.vivas(p, 0).length / 3) }], 'persona') : p.unidades.every((u) => u.pos || u.reserva) ? juega([{ t: 'terminarDespliegue' }], 'persona') : false
      case 'iniciativa': { const t = p.tirada; if (!t || (t[0] === t[1] && p.iniciativa === null)) return juega([{ t: 'tirada', valores: [1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6)] }], 'persona'); return (t[0] === t[1] ? M.otro(p.iniciativa!) : t[0] > t[1] ? 0 : 1) === 0 ? juega([{ t: 'iniciativa', ganador: de([0, 1]) as 0 | 1, humos: [] }], 'persona') : false }
      case 'gambitos': { if (p.turno) return false; if (r() < 0.5 && suelto(['gambito'], null)) return true; const xs = p.equipos[0].ardides.filter((a) => a.fase === 'estrategia' && a.uso?.en !== 'gambito' && !p.bandos[0].ardides.includes(a.id) && a.pm <= p.bandos[0].pm); return r() < 0.4 && xs.length ? juega([{ t: 'ardid', lado: 0, id: de(xs).id, pm: 1 }], 'persona') : juega([{ t: 'pasar', lado: 0 }], 'persona') }
      case 'puntuacion': return juega([{ t: 'cerrarPunto' }], 'persona')
      case 'tiroteo': { if (p.turno) return false; if (r() < 0.1 && suelto(['turno'], null)) return true; const todos0 = M.activables(p, 0), xs = M.entradas(p, 0).pueden ? todos0 : todos0.filter((u) => !u.reserva), s = p.siguiente?.ya ? M.unidad(p, p.siguiente.unidad) : null; if (xs.length) return juega([M.activar(p, s ?? de(xs), r() < 0.65 ? 'trabar' : 'ocultar', r)], 'persona'); const re = M.puedenReaccionar(p, 0); if (re.length && r() < 0.6) { const u = de(re), x = M.reaccionOculta(p, u); return juega([...(x ? usar(p, x, { u }, r).sucesos : []), { t: 'reaccionar', unidad: u.id }], 'persona') } return juega([{ t: 'sinReaccion' }], 'persona') }
    }
    return false
  }
  while (p.fase !== 'fin') {
    if (n++ > 6000) throw falla('no termina')
    const hace = () => (p.asalto ? (p.asalto.tipo === 'disparo' ? disparo(p.asalto) : lucha(p.asalto)) : turno()), ia = () => { const d = decidir(p, 1, nivel, plan, r); if (!d) return false; plan = d.plan; return juega(d.sucesos, 'IA') }
    // Unas veces se adelanta una y otras la otra, como en la mesa.
    if (r() < 0.5 ? !(hace() || ia()) : !(ia() || hace())) throw falla('nadie puede actuar')
  }
  return p
}
