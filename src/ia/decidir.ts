import type { Equipo, Lado, Orden } from '../tipos'
import { armasLucha, calcularDisparo, calcularLucha, conRegla, foco, prepararDisparo, secundarios, vetoArma, vetoBlanco, type AsaltoDisparo, type AsaltoLucha } from '../motor/asalto'
import { d3, d6, leer, resistir, tirar, tirarAtaque, type Azar, type Dado } from '../motor/dados'
import { costeRuta, distanciaPieza, radioPeana } from '../motor/geometria'
import { interpretarReglas, normal } from '../motor/reglasArma'
import { abrirLucha, accionMarcador, aplicarDisparo, cerrarLucha, indukzion, jugarLucha, terminarDisparo } from '../motor/resolver'
import { activables, activar, agenteDe, armarComando, aunNoEntra, armasDe, basicas, clases, costeBasica, costeTerreno, disco, efectosDe, enReserva, entradas, enemigosEncima, fuenteGranada, limitePA, listaSugerida, listas, maximoObjetos, nuevaLucha, nuevoDisparo, objetosDisponibles, otro, paCombate, paDisparo, propuestaTactica, puede, puedenReaccionar, reaccionOculta, rechazo, unidad, validarDestino, validarLista, vivas, type AltaBando, type Nivel, type Partida, type Suceso, type Unidad } from '../motor/partida'
import { conClaves } from '../motor/requisitos'
import { elegibles, usable, usar, usosAsalto, vetoSitio, vetoUso } from '../motor/usos'
import { alcanzaAturdidora } from './acciones'
import { equipar } from './equipar'
import { preverPlanes } from './futuro'
import { crearCampo, fichaIA, mirar, type Campo } from './campo'
import { decidirOferta, decidirTanda, mejorUso, pasoLibre, usoEnAsalto } from './usos'
import { mejorJugada } from './expectativa'
import { NIVELES, type Ajuste } from './niveles'
import { mejorTiro, planear, posicion, valorDetonar, type Motivo, type PasoPlan, type Plan } from './planes'

export interface Decision { sucesos: Suceso[]; plan: Plan | null; motivo: Motivo | null; /** Tiempo de lectura sugerido, en milisegundos */ pausa: number }
const nada = (sucesos: Suceso[], pausa = 500, motivo: Motivo | null = null, plan: Plan | null = null): Decision => ({ sucesos, plan, motivo, pausa })
const esIA = (p: Partida, l: Lado) => !!p.ias?.[l]

/** ¿Le toca decidir algo a la IA de ese bando? Devuelve qué hacer, o null si debe esperar. */
export function decidir(p: Partida, yo: Lado, nivel: Nivel, plan: Plan | null, azar: Azar = Math.random, n: Ajuste = NIVELES[nivel]): Decision | null {
  const rival = otro(yo)
  if (!p.asalto && !p.activa?.libre) {
    if (p.ofertas?.length) return p.ofertas[0].lado === yo ? nada(decidirOferta(p, yo, n, azar), 700) : null
    if (p.tanda) return p.tanda.lado === yo ? nada(decidirTanda(p, yo, n, azar), 700, { tipo: 'avanzar', texto: 'Mueve gratis a los suyos' }) : null
  }
  if (!p.asalto && p.activa?.libre) {
    if (unidad(p, p.activa.unidad).lado !== yo) return null
    const paso = pasoLibre(p, yo, n, azar), xs = paso && ejecutar(p, paso, azar)
    return nada(xs ?? [{ t: 'terminarActivacion' }], 800)
  }
  if (p.asalto) return p.asalto.tipo === 'disparo' ? enDisparo(p, p.asalto, yo, nivel, azar, n) : enLucha(p, p.asalto, yo, nivel, azar, n)
  switch (p.fase) {
    case 'despliegue': return desplegar(p, yo, nivel, azar, n)
    case 'iniciativa': {
      if (!p.tirada) return yo === 0 && esIA(p, rival) ? nada([{ t: 'tirada', valores: [d6(azar), d6(azar)] }]) : null
      const [a, b] = p.tirada, decide = a !== b ? ((a > b ? 0 : 1) as Lado) : p.iniciativa !== null ? otro(p.iniciativa) : null
      if (decide === null) return yo === 0 && esIA(p, rival) ? nada([{ t: 'tirada', valores: [d6(azar), d6(azar)] }]) : null
      if (decide !== yo) return null
      // En la batalla de instrucción cede la salida, para que la persona practique primero.
      if (p.instruccion) return nada([{ t: 'iniciativa', ganador: rival, humos: [] }], 900, { tipo: 'apoyar', texto: 'Te cede la salida' })
      // Empezar conviene si puede golpear más de lo que recibiría esperando.
      const fuerza = (l: Lado) => { const c = crearCampo(p, l, { ...n, ruido: 0 }, azar); return Math.max(0, ...c.mias.map((f) => mejorTiro(c, f, f.x, f.y, false, 'trabar')?.valor ?? 0)) }
      const primero = nivel === 'recluta' || fuerza(yo) + 0.5 >= fuerza(rival) || vivas(p, yo).length < vivas(p, rival).length
      return nada([{ t: 'iniciativa', ganador: primero ? yo : rival, humos: p.marcadores.filter((m) => m.tipo === 'humo').map(() => d3(azar)) }], 900, { tipo: 'apoyar', texto: primero ? 'Quiere golpear primero' : 'Prefiere responder y reservarse la última activación' })
    }
    case 'gambitos': return p.turno === yo ? gambito(p, yo, azar, n) : null
    case 'tiroteo': return tiroteo(p, yo, nivel, plan, azar, n)
    case 'puntuacion': {
      const t = propuestaTactica(p, yo), b = p.bandos[yo]
      if (t !== null && b.pv.tactica[p.punto - 1] !== t) return nada([{ t: 'puntuar', lado: yo, op: 'tactica', punto: p.punto, pv: t }], 300)
      return yo === 0 && esIA(p, rival) ? (() => { const r = propuestaTactica(p, rival); return r === null || p.bandos[rival].pv.tactica[p.punto - 1] === r ? nada([{ t: 'cerrarPunto' }], 300) : null })() : null
    }
    default: return null
  }
}

/* ───────── despliegue ───────── */
function desplegar(p: Partida, yo: Lado, nivel: Nivel, azar: Azar, n: Ajuste): Decision | null {
  const rival = otro(yo), mias = vivas(p, yo), suyas = vivas(p, rival), puestas = mias.filter((u) => u.pos || u.reserva).length, suyasPuestas = suyas.filter((u) => u.pos || u.reserva).length, tercio = Math.ceil(mias.length / 3), tercioRival = Math.ceil(suyas.length / 3), k = Math.floor(puestas / tercio)
  if (puestas === mias.length) { const e = equipar(p, yo, n, azar); if (e) return nada(e, 700, { tipo: 'cubrirse', texto: 'Coloca su equipo' }) }
  if (puestas === mias.length) return yo === 0 && esIA(p, rival) && suyasPuestas === suyas.length ? nada([{ t: 'terminarDespliegue' }], 300) : null
  // Por tercios y alternando: empieza la persona, o el primer bando si las dos son IA.
  const primero = esIA(p, rival) ? yo === 0 : false
  if (suyasPuestas < Math.min(suyas.length, tercioRival * (primero ? k : k + 1))) return null
  const xs: Suceso[] = [], q: Partida = { ...p, unidades: p.unidades.map((u) => ({ ...u })) }
  const fuera = enReserva(p, yo)
  for (const u of fuera) xs.push({ t: 'reserva', unidad: u.id, si: true })
  // Primero los de peana grande y corto movimiento, que necesitan mejor sitio.
  for (const u of mias.filter((x) => !x.pos && !x.reserva && !fuera.includes(x)).sort((a, b) => agenteDe(p, a).mov - agenteDe(p, b).mov).slice(0, tercio)) {
    const a = agenteDe(p, u), r = radioPeana(a.peana), c = crearCampo(q, yo, n, azar), v = q.unidades.find((x) => x.id === u.id)!
    let mejor = -Infinity, sitio = { x: yo === 0 ? r + 0.1 : 30 - r - 0.1, y: 11 }
    for (let x = r + 0.05; x <= 3 - r; x += 0.6) for (let y = r + 0.1; y <= 22 - r; y += nivel === 'recluta' ? 1.7 : 0.8) {
      const px = yo === 0 ? x : 30 - x
      if (q.unidades.some((o) => { const d = o.id !== u.id && disco(q, o); return d && Math.hypot(d.x - px, d.y - y) < d.r + r + 0.12 })) continue
      v.pos = { x: px, y }
      const f = fichaIA(q, v)!, tapado = [18, 24].reduce((s, dx) => s + [4, 11, 18].reduce((t, ey) => { const m = mirar(c, yo === 0 ? dx : 30 - dx, ey, 0.6, px, y, r); return t + (!m.visible ? 1 : m.cubierto ? 0.8 : m.ofuscado ? 0.4 : 0) }, 0), 0)
      const nota = posicion({ ...c, mias: [...c.mias.filter((m) => m.id !== u.id), f] }, f, px, y, 'ocultar').valor * 1.2 + tapado * 0.7 * n.miedo - Math.abs(y - 11) * 0.05 + (azar() - 0.5) * (1 + n.ruido * 8)
      if (nota > mejor) { mejor = nota; sitio = { x: px, y } }
    }
    v.pos = sitio
    // Lo que se elige por agente antes de empezar, como las marcas: Khorne a quien pega y Tzeentch a quien dispara.
    const grupo = (p.equipos[yo].fichas ?? []).filter((g) => g.grupo && conClaves(a, g.claves) && !(g.grupo === 'don' && (mias.some((o) => o.fichas[g.id]) || xs.some((x) => x.t === 'ficha' && x.ficha === g.id))))
    if (grupo.length && !grupo.some((g) => u.fichas[g.id])) { const peso = (t: 'distancia' | 'cuerpo') => Math.max(0, ...armasDe(p, u).filter((w) => w.tipo === t).map((w) => w.ataques * (7 - w.impactar) * (w.dano[0] + w.dano[1]))), quiere = peso('cuerpo') >= peso('distancia') && !a.palabras.some((k) => /ps[ií]quico/i.test(k)) ? 'khorne' : 'tzeentch', g = grupo.find((k) => k.id === quiere && azar() < 0.8) ?? grupo[Math.floor(azar() * grupo.length)]; xs.push({ t: 'ficha', unidad: u.id, ficha: g.id === 'khorne' && quiere !== 'khorne' ? quiere : g.id, cambio: 1 }) }
    xs.push({ t: 'colocar', unidad: u.id, pos: sitio })
  }
  return nada(xs, 700, { tipo: 'cubrirse', texto: 'Despliega a cubierto de tus líneas de tiro' })
}

/* ───────── gambitos y mando ───────── */
function gambito(p: Partida, yo: Lado, azar: Azar, n: Ajuste): Decision {
  const b = p.bandos[yo], e = p.equipos[yo], c = crearCampo(p, yo, n, azar), rival = otro(yo)
  if (p.punto === 1 && !b.primaria) return nada([{ t: 'primaria', lado: yo, op: azar() < 0.65 ? 'critica' : p.bandos[rival].inicial <= 7 ? 'bajas' : 'tactica' }], 400)
  const tiros = c.mias.map((f) => mejorTiro(c, f, f.x, f.y, false, 'trabar')).filter(Boolean).length, cerca = c.mias.filter((f) => c.suyas.some((s) => Math.hypot(s.x - f.x, s.y - f.y) - s.r - f.r <= f.mov + 3)).length
  // Sin nadie a tiro todavía, se cuenta con lo que podrá alcanzarse tras mover.
  const fuego = tiros + (p.punto > 1 ? 1.5 : 0.8)
  if (e.gambitos && !b.gambitos.length) {
    const max = vivas(p, yo).some((u) => agenteDe(p, u).habilidades.some((h) => /^liderazgo veterano/.test(normal(h.nombre)))) ? 2 : 1
    const nota = (g: NonNullable<Equipo['gambitos']>['opciones'][number]) => { const f = efectosDe(g)[0]; return (f?.en === 'disparar' ? fuego * 1.6 : f?.en === 'combatir' ? cerca * 1.5 : f?.en === 'defender' ? 2 + p.punto * 0.6 : p.punto === 1 ? 4 : 1.2) + azar() * (0.4 + n.ruido * 8) }
    return nada([{ t: 'gambito', lado: yo, ids: [...e.gambitos.opciones].sort((x, y) => nota(y) - nota(x)).slice(0, max).map((g) => g.id) }], 1100, { tipo: 'apoyar', texto: `Elige ${e.gambitos.nombre.toLowerCase()}` })
  }
  const reserva = n.repeticiones && p.punto < 4 ? 1 : 0
  if ((n.usa >= 1 || azar() < n.usa) && b.pm > reserva) {
    const op: { v: number; xs: Suceso[]; texto: string }[] = [], usa = (id: string): Suceso => ({ t: 'ardid', lado: yo, id, pm: 1 })
    for (const a of e.ardides) {
      if (a.fase !== 'estrategia' || b.ardides.includes(a.id) || a.pm > b.pm || a.uso?.en === 'gambito') continue
      let v = 0
      const xs: Suceso[] = [usa(a.id)]
      if (a.id === 'contagio') v = c.suyas.filter((s) => s.u.fichas.veneno && c.mias.some((f) => Math.hypot(s.x - f.x, s.y - f.y) - s.r - f.r <= f.mov + 2)).length * 1.7 + cerca * 0.3
      else if (a.id === 'nurgletes') { const o = c.suyas.filter((s) => c.mias.some((f) => { const d = Math.hypot(s.x - f.x, s.y - f.y) - s.r - f.r; return d <= 3 || (s.u.fichas.veneno && d <= 7) })).sort((x, y) => y.valor - x.valor)[0]; if (o) { v = 4; xs.push({ t: 'efecto', unidad: o.id, efecto: { id: 'nurgletes', nombre: 'Nurgletes: −1 LPA', lpa: -1, caduca: 'activacion' } }) } }
      else if (a.id === 'barrer-area') { const o = [...c.suyas].sort((x, y) => c.mias.reduce((s, f) => s + Math.hypot(f.x - x.x, f.y - x.y) - Math.hypot(f.x - y.x, f.y - y.y), 0))[0], f = o && [...c.mias].sort((x, y) => Math.hypot(x.x - o.x, x.y - o.y) - Math.hypot(y.x - o.x, y.y - o.y))[0]; if (o && f && Math.hypot(o.x - f.x, o.y - f.y) < 14) { v = fuego * 0.7; xs.push({ t: 'marcador', tipo: 'barrer', lado: yo, unico: true, pos: { x: (o.x + f.x) / 2, y: (o.y + f.y) / 2 } }) } }
      else if (a.id === 'nube-de-moscas') { const f = [...c.mias].sort((x, y) => y.valor - x.valor)[0]; if (f) { v = p.punto > 1 ? 1.6 : 0.6; xs.push({ t: 'marcador', tipo: 'moscas', lado: yo, unico: true, pos: { x: f.x, y: f.y } }) } }
      else if (a.rasgos?.length || a.aura || a.doble || a.usos2?.length || a.uso) v = 1.5 + p.punto * 0.3 + (a.doble ? cerca * 0.4 : 0)
      else if (efectosDe(a).length) v = Math.max(...efectosDe(a).map((f) => (f.en === 'defender' ? 1.4 + p.punto * 0.35 : f.en === 'disparar' ? fuego * 0.85 : cerca * 0.9)))
      if (v) op.push({ v: v * (0.85 + azar() * 0.3) + (azar() - 0.5) * n.ruido * 4, xs, texto: a.nombre })
    }
    const u = mejorUso(p, yo, ['gambito'], null, n, azar)
    if (u) op.push({ v: u.v * 0.9 + (u.x.pm ? 1 : 2.5), xs: u.sucesos, texto: u.x.nombre })
    const m = op.sort((x, y) => y.v - x.v)[0]
    if (m && m.v > c.w.gambito + (b.pm <= 2 ? 0.8 : 0)) return nada(m.xs, 1300, { tipo: 'apoyar', texto: `Gasta mando en ${m.texto}` })
  }
  // Sin mando de sobra, los objetos que no cuestan nada siguen valiendo.
  if (b.pm <= reserva) { const u = mejorUso(p, yo, ['gambito'], null, n, azar); if (u && !u.x.pm) return nada(u.sucesos, 1100, { tipo: 'apoyar', texto: `Usa ${u.x.nombre}` }) }
  return nada([{ t: 'pasar', lado: yo }], 600)
}

/* ───────── tiroteo ───────── */
function tiroteo(p: Partida, yo: Lado, nivel: Nivel, plan: Plan | null, azar: Azar, n: Ajuste): Decision | null {
  if (p.siguiente?.ya && p.siguiente.lado === yo && !p.activa) {
    const u = unidad(p, p.siguiente.unidad), c = crearCampo(p, yo, n, azar), f = c.mias.find((q) => q.id === u.id), m = f && planear(c, f, f.lpa, [], 0, null)[0]
    return m ? nada([activar(p, u, m.orden, azar)], 900, m.motivo, m) : nada([{ t: 'ceder', lado: yo }], 500)
  }
  if (p.activa) {
    const u = unidad(p, p.activa.unidad)
    if (u.lado !== yo) return null
    const quedan = limitePA(p) - p.activa.pa
    // Al empezar, y tras cada acción, mira si algún ardid u objeto mejora lo que le queda por hacer.
    if ((p.activa.usos?.length ?? 0) < 6) {
      const m = mejorUso(p, yo, ['activacion'], u, n, azar)
      if (m) return nada(m.sucesos, 1100, { tipo: 'apoyar', texto: `Usa ${m.x.nombre}` })
    }
    if (quedan <= 0 && !plan?.pasos.length) return nada([{ t: 'terminarActivacion' }], 450, plan?.motivo ?? null)
    // Se sigue el plan mientras sus pasos sean legales; si algo ha cambiado, se piensa otra vez.
    if (plan?.unidad === u.id) {
      if (!plan.pasos.length) { if (quedan <= 0 || p.activa.reaccion) return nada([{ t: 'terminarActivacion' }], 450, plan.motivo) } else { const xs = ejecutar(p, plan.pasos[0], azar); if (xs) return nada(xs, 850, plan.motivo, { ...plan, pasos: plan.pasos.slice(1) }) }
    }
    const c = crearCampo(p, yo, n, azar), f = c.mias.find((q) => q.id === u.id)
    if (f && quedan > 0) for (const m of planear(c, f, quedan, p.activa.hechas, p.activa.movido, u.orden, p.activa.reaccion)) {
      if (!m.pasos.length || m.ganancia < 0.15) break
      const xs = ejecutar(p, m.pasos[0], azar)
      if (xs) return nada(xs, 850, m.motivo, { ...m, pasos: m.pasos.slice(1) })
    }
    return nada([{ t: 'terminarActivacion' }], 450, plan?.motivo ?? null)
  }
  if (p.turno !== yo) return null
  { const m = listas(p, yo).length ? mejorUso(p, yo, ['turno'], null, n, azar) : null; if (m) return nada(m.sucesos, 1000, { tipo: 'apoyar', texto: `Usa ${m.x.nombre}` }) }
  const c = crearCampo(p, yo, n, azar), mias = activables(p, yo)
  if (!mias.length) {
    const rs = puedenReaccionar(p, yo).filter((u) => c.mias.some((q) => q.id === u.id)).map((u) => ({ u, m: planear(c, c.mias.find((q) => q.id === u.id)!, 1, [], 0, u.orden, true).find((m) => m.pasos.length) })).filter((x) => x.m && x.m.ganancia > 0.6).sort((a, b) => b.m!.ganancia - a.m!.ganancia)
    if (rs[0] && nivel !== 'recluta') return nada([...ocultaDe(p, rs[0].u, azar), { t: 'reaccionar', unidad: rs[0].u.id }], 700, rs[0].m!.motivo, rs[0].m!)
    return nada([{ t: 'sinReaccion' }], 500)
  }
  // Se compara a varios agentes: activa quien más gana haciéndolo ahora.
  const orden = [...mias].sort(() => azar() - 0.5).slice(0, n.agentes)
  let ps = orden.flatMap((u) => { const f = c.mias.find((q) => q.id === u.id); return f ? planear(c, f, f.lpa, [], 0, null).slice(0, 1) : [] })
  // Quien peor lo pasaría esperando tiene prisa.
  ps = ps.map((m) => { const f = c.mias.find((q) => q.id === m.unidad)!; return { ...m, ganancia: m.ganancia + (n.miedo >= 1 ? posicion(c, f, f.x, f.y, f.u.orden).peligro * c.w.prisa : 0) } }).sort((a, b) => b.ganancia - a.ganancia)
  // Con los mejores en la mano, el nivel más alto los juega en su cabeza antes de decidir.
  if (n.futuro && ps.length) {
    const otros = orden.flatMap((u) => { const f = c.mias.find((q) => q.id === u.id); return f && ps.slice(0, 3).some((q) => q.unidad === u.id) ? planear(c, f, f.lpa, [], 0, null).slice(1, 3) : [] })
    ps = [...preverPlanes(p, yo, [...ps.slice(0, Math.ceil(n.futuro.planes * 0.6)), ...otros].slice(0, n.futuro.planes), n.futuro, azar), ...ps]
  }
  const m = ps[0], e = entradas(p, yo)
  // Los que esperan fuera entran cuando su regla lo permite y nadie en la mesa tiene nada mejor que hacer.
  if (e.pueden && (!m || m.ganancia < 1.5)) { const xs = entrar(p, c, yo, e.fuera[0]); if (xs) return nada(xs, 1000, { tipo: 'avanzar', texto: 'Trae a la mesa a un agente que esperaba fuera' }) }
  if (!m) return nada([activar(p, mias[0], 'ocultar', azar)], 600)
  return nada([activar(p, unidad(p, m.unidad), m.orden, azar)], 900, m.motivo, m)
}
/** Reaccionar estando Oculto puede exigir gastar antes un ardid. */
const ocultaDe = (p: Partida, u: Unidad, azar: Azar): Suceso[] => { const x = reaccionOculta(p, u); return x ? usar(p, x, { u }, azar).sucesos : [] }
/** Hace entrar a un agente por un sitio que su regla siempre admite: la zona propia, o el borde propio de la mesa. */
function entrar(p: Partida, c: Campo, yo: Lado, u: Unidad): Suceso[] | null {
  // Si aún no le toca entrar, activarlo solo lo deja usado, como manda su regla.
  if (aunNoEntra(p, u)) return [{ t: 'activar', unidad: u.id, orden: 'ocultar' }, { t: 'terminarActivacion' }]
  const r = p.equipos[yo].reserva!, a = agenteDe(p, u), R = radioPeana(a.peana), xs = r.entrada === 'borde' ? [R + 0.01] : [R + 0.05, 1.5, 3 - R - 0.01].filter((x) => x >= R && x <= 3 - R)
  let mejor: { v: number; x: number; y: number; orden: Orden } | null = null
  // Por su zona, o junto a los marcadores que su regla admite.
  const sitios = xs.flatMap((bx) => Array.from({ length: Math.floor((22 - 2 * R) / 0.7) }, (_, k) => ({ x: yo === 0 ? bx : 30 - bx, y: R + 0.1 + k * 0.7, marca: false }))), ms = r.marcas ? p.marcadores.filter((m) => m.tipo === r.marcas!.tipo && m.lado === yo) : []
  for (const m of ms) for (let k = 0; k < 12; k++) for (const d of [0, 0.5, 1]) { const q = { x: m.x + Math.cos(k * 0.5236) * d * r.marcas!.radio, y: m.y + Math.sin(k * 0.5236) * d * r.marcas!.radio, marca: true }; if (q.x >= R && q.y >= R && q.x <= 30 - R && q.y <= 22 - R) sitios.push(q) }
  for (const { x, y, marca } of sitios) {
    if (p.unidades.some((o) => { const d = o.id !== u.id && !o.caida && disco(p, o); return d && Math.hypot(d.x - x, d.y - y) < d.r + R + (o.lado === yo ? 0.12 : 1.05) }) || p.terreno.some((z) => clases[z.tipo] && distanciaPieza({ x, y }, z) < R)) continue
    const f = fichaIA({ ...p, unidades: p.unidades.map((o) => (o.id === u.id ? { ...o, pos: { x, y } } : o)) }, { ...u, pos: { x, y } })
    if (!f) continue
    const t = mejorTiro(c, f, x, y, true, 'trabar'), orden: Orden = t || (marca && r.obligatoria) ? 'trabar' : 'ocultar', v = posicion({ ...c, mias: [...c.mias, f] }, f, x, y, orden).valor + (t ? t.valor : 0)
    if (!mejor || v > mejor.v) mejor = { v, x, y, orden }
  }
  return mejor && [{ t: 'activar', unidad: u.id, orden: mejor.orden }, { t: 'colocar', unidad: u.id, pos: { x: mejor.x, y: mejor.y } }, { t: 'accion', id: 'entrar', nombre: 'Entrar en la mesa', pa: r.pa, como: r.como }]
}
const mele = armasLucha
/** El arma de cuerpo a cuerpo con más daño esperado. */
export const mejorMele = (p: Partida, u: Unidad) => mele(p, u).sort((x, y) => y.ataques * (7 - y.impactar) * (y.dano[0] + y.dano[1]) - x.ataques * (7 - x.impactar) * (x.dano[0] + x.dano[1]))[0]
/** Contra una persona con varias armas de cuerpo a cuerpo, la IA espera a que elija con cuál contraataca. */
/** La persona todavía puede gastar algo antes de que caigan los dados. */
const puedeAntes = (p: Partida, a: AsaltoDisparo | AsaltoLucha, l: Lado) => !esIA(p, l) && !a.visto && usosAsalto(p, a, l).length > 0
export const eligeContraataque = (p: Partida, a: AsaltoLucha) => { const u = unidad(p, a.blanco); return !a.dados[0] && !a.listos?.[1] && esIA(p, unidad(p, a.atacante).lado) && !esIA(p, u.lado) && mele(p, u).length > 1 }
/** Convierte un paso del plan en sucesos del motor, o null si ya no es legal. */
function ejecutar(p: Partida, paso: PasoPlan, azar: Azar): Suceso[] | null {
  const u = unidad(p, p.activa!.unidad), b = (id: string) => basicas.find((x) => x.id === id)!
  let xs: Suceso[] | null = null
  switch (paso.t) {
    case 'mover': {
      if (!u.pos || !puede(p, paso.accion).ok) return null
      const ruta = [u.pos, ...paso.ruta.slice(1)], coste = costeRuta(ruta) + costeTerreno(p, u, ruta).extra
      if (!validarDestino(p, paso.accion, u, ruta[ruta.length - 1], coste, ruta).ok) return null
      xs = [{ t: 'mover', id: paso.accion, nombre: b(paso.accion).nombre, pa: costeBasica(p, u, paso.accion), destino: ruta[ruta.length - 1], coste, ruta }]
      break
    }
    case 'disparar': {
      const w = armasDe(p, u).find((x) => x.id === paso.arma), o = p.unidades.find((x) => x.id === paso.blanco)
      if (!w || !o || o.caida || !puede(p, 'disparar', paDisparo(p, u, w)).ok || vetoArma(p, u, w) || vetoBlanco(p, u, w, o)) return null
      xs = [{ t: 'accion', id: 'disparar', nombre: `Disparar con ${w.nombre}`, pa: paDisparo(p, u, w) }, { t: 'usarArma', unidad: u.id, arma: w.id }, { t: 'asaltar', asalto: nuevoDisparo(p, w.id, o.id, { ...prepararDisparo(p, u, w, o), manual: false }) }]
      break
    }
    case 'combatir': {
      const o = enemigosEncima(p, u)?.find((x) => x.id === paso.blanco) ?? enemigosEncima(p, u)?.[0], mia = (paso.arma && mele(p, u).find((w) => w.id === paso.arma)) || mejorMele(p, u), suya = o && mejorMele(p, o)
      if (!o || !puede(p, 'combatir').ok || !mia || !suya) return null
      xs = [{ t: 'accion', id: 'combatir', nombre: `Combatir contra ${o.nombre}`, pa: paCombate(p, u) }, { t: 'asaltar', asalto: nuevaLucha(p, o.id, { armas: [mia.id, suya.id], apoyo: [0, 0], quita: {}, manual: false }) }]
      break
    }
    case 'estallar': {
      const w = armasDe(p, u).find((x) => x.id === paso.arma), o = w && foco(p, u, w)
      if (!w || !o || !puede(p, 'disparar', paDisparo(p, u, w)).ok || vetoArma(p, u, w)) return null
      xs = [{ t: 'accion', id: 'disparar', nombre: `Estallar ${w.nombre}`, pa: paDisparo(p, u, w) }, { t: 'usarArma', unidad: u.id, arma: w.id }, { t: 'asaltar', asalto: nuevoDisparo(p, w.id, o.id, { ...prepararDisparo(p, u, w, o), manual: false }) }]
      break
    }
    case 'indukzion': {
      const w = armasDe(p, u).find((x) => x.id === paso.arma)
      xs = w && puede(p, 'disparar', paDisparo(p, u, w)).ok && !vetoArma(p, u, w) ? indukzion(p, w, paso.pos, paDisparo(p, u, w)) : null
      break
    }
    case 'mision': xs = puede(p, 'mision').ok ? accionMarcador(p, 'mision') : null; if (xs && xs.length < 2) return null; break
    // Con el plan ya en marcha, las reglas deciden si aún se puede.
    case 'usar': {
      const x = usable(p, u.lado, paso.id, paso.k), e = paso.elegido ? unidad(p, paso.elegido) : null, g = x?.uso.elige
      if (!x || vetoUso(p, x, u) || (g && g.que !== 'sitio' && !elegibles(p, x, u).includes(paso.elegido ?? '')) || (g?.que === 'sitio' && (!paso.sitio || vetoSitio(p, x, u, paso.sitio))) || (e?.caida && g)) return null
      xs = usar(p, x, { u, elegido: paso.elegido, opcion: paso.opcion, sitio: paso.sitio }, azar).sucesos
      break
    }
    case 'granada': {
      const f = fuenteGranada(p, u, paso.tipo), id = paso.tipo === 'humo' ? 'granada' : 'aturdidora'
      if (!f || !puede(p, id, 1).ok || enemigosEncima(p, u)?.length) return null
      xs = [{ t: 'accion', id, nombre: paso.tipo === 'humo' ? 'Granada de humo' : 'Granada aturdidora', pa: 1 }, { t: 'usarObjeto', lado: u.lado, ...f }]
      if (paso.tipo === 'humo') { if (!paso.sitio) return null; xs.push({ t: 'marcador', tipo: 'humo', lado: u.lado, pos: paso.sitio }) }
      else {
        const hiere = p.equipos[u.lado].equipo.find((o) => f.objeto?.startsWith(`${o.id}:`))?.granadas?.hiere
        for (const e of alcanzaAturdidora(p, u)) { const t = d6(azar), cae = t >= (e.orden === 'trabar' ? 2 : 3); xs.push(cae ? { t: 'efecto', unidad: e.id, efecto: { id: 'aturdido', nombre: `Aturdido (${t}): −1 LPA`, lpa: -1, caduca: 'activacion' } } : { t: 'nota', texto: `${e.nombre} aguanta la aturdidora (${t})` }); if (hiere && t >= 3) xs.push({ t: 'dano', unidad: e.id, dano: conClaves(agenteDe(p, e), [hiere]) ? t : Math.ceil(t / 2), fuente: 'granada antipsíquicos' }) }
      }
    }
  }
  return xs && !rechazo(p, xs[0]) ? xs : null
}

/* ───────── asaltos ───────── */
/** Qué dados repetiría y con qué regla. */
function repetir(ds: Dado[], imp: number, crit: number, o: { implacable: boolean; incesante: boolean; sueltas: number; usada: boolean; mando: boolean; no?: 'todo' | 'unos' | null }, azar: Azar): { dados: Dado[]; gasta: 'regla' | 'suelta' | 'mando' } | null {
  const mal = ds.map((d, i) => (d.valor !== null && !d.repetido && leer(d, imp, crit) === 'fallo' ? i : -1)).filter((i) => i >= 0)
  if (o.no === 'unos') { const xs = mal.filter((i) => ds[i].valor !== 1); mal.length = 0; mal.push(...xs) }
  if (!mal.length || o.no === 'todo') return null
  const cambia = (is: number[]) => ds.map((d, i) => (is.includes(i) ? { valor: d6(azar), repetido: true } : d))
  if (o.implacable && !o.usada) return { dados: cambia(mal), gasta: 'regla' }
  if (o.incesante && !o.usada) { const v = mal.map((i) => ds[i].valor!), top = [...new Set(v)].sort((a, b) => v.filter((x) => x === b).length - v.filter((x) => x === a).length)[0]; return { dados: cambia(mal.filter((i) => ds[i].valor === top)), gasta: 'regla' } }
  if (o.sueltas > 0) return { dados: cambia(mal.slice(0, 1)), gasta: 'suelta' }
  return o.mando ? { dados: cambia(mal.slice(0, 1)), gasta: 'mando' } : null
}
function enDisparo(p: Partida, a: AsaltoDisparo, yo: Lado, nivel: Nivel, azar: Azar, n: Ajuste): Decision | null {
  const c = calcularDisparo(p, a), ataco = c.yo.lado === yo, rivalIA = esIA(p, otro(yo)), cambio = (x: Partial<AsaltoDisparo>): Suceso => ({ t: 'asalto', cambio: x }), mando: Suceso = { t: 'ardid', lado: yo, id: 'repeticion', pm: 1 }
  if (!c.obj) {
    if (!ataco) return null
    if (a.calor) return nada([{ t: 'finAsalto' }], 900)
    // Área obliga a atacar a todos los alcanzados; con Ráfaga solo se eligen enemigos.
    const r = interpretarReglas(c.arma.reglas), s = secundarios(p, a).filter((u) => r.area || u.lado !== yo)[0]
    return s ? nada([cambio({ blanco: s.id, ...prepararDisparo(p, c.yo, c.arma, s, a) })], 700) : nada(terminarDisparo(p, a, a.hechos, azar), 500)
  }
  const defiendo = c.obj.lado === yo
  // Cada uno gasta lo suyo antes de que sigan los dados; contra una persona se la espera.
  if (defiendo && !a.ataque && !a.visto && !ataco) { const xs = usoEnAsalto(p, a, yo, n, azar, true); return xs ? nada(xs, 900) : nada([cambio({ visto: true })], 150) }
  if (ataco && !defiendo && !a.ataque && puedeAntes(p, a, c.obj.lado)) return null
  if (ataco && !a.ataque) { const xs = usoEnAsalto(p, a, yo, n, azar); if (xs) return nada(xs, 900) }
  if (ataco && a.ataque && !a.defensa) { const xs = a.listoA ? null : usoEnAsalto(p, a, yo, n, azar); if (xs) return nada(xs, 900) }
  if (defiendo && a.ataque && (a.listoA || !rivalIA) && !a.listoD) { const xs = a.defensa || a.listoA ? usoEnAsalto(p, a, yo, n, azar, true) : null; if (xs) return nada(xs, 900) }
  if (ataco && a.defensa && !c.faltaResistir) { const xs = usoEnAsalto(p, a, yo, n, azar); if (xs) return nada(xs, 900) }
  if (ataco && !a.ataque) return nada([cambio({ ataque: tirarAtaque(c.ataques, c.reglas, azar) })], 900)
  if (ataco && a.ataque && !a.defensa && !a.listoA) {
    const vale = n.repeticiones && p.bandos[yo].pm > (p.punto < 4 ? 1 : 0) && c.obj.heridas <= c.arma.dano[1] * 2 + 3, x = repetir(a.ataque, c.impactar, c.reglas.letal ?? 6, { no: c.sinRepetir, implacable: c.reglas.implacable, incesante: c.reglas.incesante, sueltas: (c.reglas.equilibrada ? 1 : 0) + c.repAta - a.repA.sueltas, usada: a.repA.usada, mando: vale && !a.ataque.some((d) => d.repetido) }, azar)
    if (!x || nivel === 'recluta' && azar() < 0.5) return nada([cambio({ listoA: true })], 350)
    return nada([...(x.gasta === 'mando' ? [mando] : []), cambio({ ataque: x.dados, repA: { usada: a.repA.usada || x.gasta === 'regla', sueltas: a.repA.sueltas + +(x.gasta === 'suelta') } })], 900)
  }
  // Contra una persona, es ella quien da paso a la defensa; así puede usar antes sus repeticiones.
  if (defiendo && a.ataque && !a.defensa && (rivalIA || ataco) && a.listoA) return nada([cambio({ defensa: tirar(c.nDef, azar) })], 800)
  if (defiendo && a.defensa && !a.listoD) {
    const grave = c.total >= Math.min(c.obj.heridas, 5), x = repetir(a.defensa, c.od.salvacion, c.od.critico ?? 6, { implacable: false, incesante: c.repIguales, sueltas: c.repDef - a.repD.sueltas, usada: a.repD.usada, mando: n.repeticiones && grave && p.bandos[yo].pm > 0 && !a.defensa.some((d) => d.repetido) }, azar)
    if (x && c.bruto > 0) return nada([...(x.gasta === 'mando' ? [mando] : []), cambio({ defensa: x.dados, repD: { usada: a.repD.usada || x.gasta === 'regla', sueltas: a.repD.sueltas + +(x.gasta === 'suelta') } })], 800)
    if (c.faltaResistir) return nada([cambio({ resistencia: resistir(c.porDado, c.modo ?? 'tirar', azar) })], 800)
    return nada([cambio({ listoD: true })], 250)
  }
  if (ataco && a.defensa && !c.faltaResistir && (defiendo || (rivalIA && a.listoD))) return nada(aplicarDisparo(p, a, azar), 1000)
  return null
}
function enLucha(p: Partida, a: AsaltoLucha, yo: Lado, _nivel: Nivel, azar: Azar, n: Ajuste): Decision | null {
  const i = (unidad(p, a.atacante).lado === yo ? 0 : 1) as 0 | 1, rivalIA = esIA(p, otro(yo)), D = [calcularLucha(p, a, 0), calcularLucha(p, a, 1)] as const, l = a.lucha, listos = a.listos ?? [false, false], cambio = (x: Partial<AsaltoLucha>): Suceso => ({ t: 'asalto', cambio: x })
  if (eligeContraataque(p, a)) return null
  if (!a.dados[0] && i === 1 && !a.visto) { const xs = usoEnAsalto(p, a, yo, n, azar); return xs ? nada(xs, 900) : nada([cambio({ visto: true })], 150) }
  if (!a.dados[0] && i === 0 && puedeAntes(p, a, otro(yo))) return null
  // Si va a detonar ya, protegerse no sirve: ese daño no se puede quitar y ahí acaba el combate.
  const detona = l?.turno === i && conRegla(D[i].w, 'detonar') && !D[i].u.usos[D[i].w.id]
  if (!detona && !l?.acabada && !(l && l.turno !== i && a.armado?.[i]) && (!listos[i] || !a.dados[0] || l)) { const xs = usoEnAsalto(p, a, yo, n, azar); if (xs) return nada(xs, 900) }
  if (!a.dados[0]) return i === 0 ? nada([cambio({ dados: [tirarAtaque(D[0].ataques, D[0].reglas, azar), tirarAtaque(D[1].ataques, D[1].reglas, azar)] })], 900) : null
  if (!l) {
    if (!listos[i]) {
      const d = D[i], r = a.rep[i], x = repetir(a.dados[i]!, d.impactar, d.reglas.letal ?? 6, { no: d.sinRepetir, implacable: d.reglas.implacable, incesante: d.reglas.incesante, sueltas: (d.reglas.equilibrada ? 1 : 0) + d.repAta - r.sueltas, usada: r.usada, mando: n.repeticiones && p.bandos[yo].pm > 1 && !a.dados[i]!.some((q) => q.repetido) }, azar), pon = <T,>(xs: [T, T], v: T): [T, T] => (i ? [xs[0], v] : [v, xs[1]])
      if (x) return nada([...(x.gasta === 'mando' ? [{ t: 'ardid', lado: yo, id: 'repeticion', pm: 1 } as Suceso] : []), cambio({ dados: pon(a.dados, x.dados), rep: pon(a.rep, { usada: r.usada || x.gasta === 'regla', sueltas: r.sueltas + +(x.gasta === 'suelta') }) })], 800)
      return nada([cambio({ listos: pon(listos, true) })], 250)
    }
    return i === 0 && rivalIA && listos[1] ? nada([abrirLucha(p, a)], 500) : null
  }
  if (l.acabada) return i === 0 && rivalIA ? nada(cerrarLucha(p, a), 500) : null
  // Protegerse de los golpes se decide antes de que lleguen.
  if (!a.armado?.[i] && !rivalIA) return nada([cambio({ armado: i ? [a.armado?.[0] ?? false, true] : [true, a.armado?.[1] ?? false] })], 120)
  if (l.turno !== i) return null
  // Si la persona acaba de golpear con un crítico y puede añadirle algo, se le da tiempo.
  if (!rivalIA && a.golpe?.critico && !a.golpe.visto && a.golpe.de === (i ? a.atacante : a.blanco) && usosAsalto(p, a, otro(yo)).length) return null
  // Con el arma que detona, el primer éxito golpea: con un crítico hace más daño, pero también a quien la lleva.
  if (conRegla(D[i].w, 'detonar') && !D[i].u.usos[D[i].w.id]) {
    const c = crearCampo(p, yo, { ...n, ruido: 0 }, azar), f = c.mias.find((q) => q.id === D[i].u.id), e = c.suyas.find((q) => q.id === D[1 - i].u.id), v = f && e && valorDetonar(c, f, e, D[i].w), g = l.bandos[i].exitos
    return nada(jugarLucha(p, a, { dado: g.criticos && (!g.normales || !v || v.critico >= v.normal) ? 'critico' : 'normal', hace: 'golpear' }, azar), 1000)
  }
  const js = mejorJugada(l, i, { mio: 1, suyo: 1.05 }).jugada
  if (!js) return nada([cambio({ lucha: { ...l, turno: (1 - l.turno) as 0 | 1 } })], 200)
  // El recluta golpea siempre que puede, sin pensar en defenderse.
  const j = n.lucha === 'golpear' ? { dado: (l.bandos[i].exitos.criticos ? 'critico' : 'normal') as 'critico' | 'normal', hace: 'golpear' as const } : js
  return nada(jugarLucha(p, a, j, azar), 1000)
}

/* ───────── comando de la IA ───────── */
/** Comando legal y variado para la IA: siempre distinto, y mejor equipado cuanto mayor es el nivel. */
export function comandoIA(e: Equipo, nivel: Nivel, azar: Azar = Math.random): Pick<AltaBando, 'agentes' | 'objetos' | 'tactica'> {
  const barajar = <T,>(xs: T[]) => xs.map((x) => ({ x, v: azar() })).sort((x, y) => x.v - y.v).map((x) => x.x)
  const al = armarComando(e, barajar(e.agentes), (a) => barajar(a.opciones ?? [])), agentes = validarLista(e, al, []).length ? listaSugerida(e) : al
  const util = objetosDisponibles(e).filter((o) => (efectosDe(o).length || o.armas || o.uso || o.gratis || o.rasgos || o.aura || o.mueve || o.granadas || o.terreno || o.marcador || /^u-granadas/.test(o.id) || o.id === 'campanas') && o.id !== 'u-explosivas-mixtas').map((o) => ({ id: o.id, v: (e.equipo.some((q) => q.id === o.id) ? 1 : 0.4) + azar() })).sort((x, y) => y.v - x.v)
  const afin = (n: string) => e.arquetipos.some((a) => normal(a) === n), tacticas = [...(afin('seguridad') ? ['muralla'] : []), ...(afin('buscar y destruir') ? ['cabeza'] : []), ...(afin('infiltracion') ? ['cuna'] : []), ...(afin('reconocimiento') ? ['ojos'] : [])]
  return { agentes, objetos: util.slice(0, nivel === 'recluta' ? 1 : maximoObjetos).map((o) => o.id), tactica: tacticas.length ? tacticas[Math.floor(azar() * tacticas.length)] : ['cuna', 'ojos', 'muralla', 'cabeza'][Math.floor(azar() * 4)] }
}
