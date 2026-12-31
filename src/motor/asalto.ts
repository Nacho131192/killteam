/**
 * Asaltos: disparos y combates en curso. Viven dentro de la partida, así que sobreviven a una recarga,
 * se deshacen con ella y los ven a la vez los dos jugadores de una sala.
 */
import type { Arma, Efecto, Lado } from '../tipos'
import { ajustarImpactar, contarDefensa, danosPorDado, guardarAtaque, repartirDefensa, reservaDefensa, tirar, tirarAtaque, type Azar, type Dado, type OpcionesDefensa } from './dados'
import type { Lucha } from './combate'
import { evaluarVision, separacion, type Vision } from './geometria'
import { interpretarReglas, normal, type Reglas } from './reglasArma'
import { agenteDe, agotada, armasDe, clases, disco, efectosDe, enemigosEncima, enOnda, escaneado, esSilenciosa, fuentesDe, granadero, objetosDisponibles, otro, paDe, penalizaImpactar, segundoDisparo, sirveA, tieneRegla, unidad, vivas, type Partida, type Unidad } from './partida'

export interface Condiciones { cubierto: boolean; ofuscado: boolean; mejorada: false | 'extra' | 'critica'; mod: number; defensa: number }
export interface Repeticiones { usada: boolean; sueltas: number }
export interface Resistencia { finales: number[]; tiradas: (number | null)[]; total: number }
export interface AsaltoDisparo {
  tipo: 'disparo'
  atacante: string
  arma: string
  blanco: string | null
  primario: { id: string; cubierto: boolean; ofuscado: boolean } | null
  hechos: string[]
  cond: Condiciones
  activas: Record<string, boolean>
  extras: string[]
  manual: boolean
  ataque: Dado[] | null
  defensa: Dado[] | null
  repA: Repeticiones
  repD: Repeticiones
  resistencia: Resistencia | null
  ajuste: number
  calor: { valor: number; dano: number } | null
  movido: number
  /** La IA ya ha decidido sus repeticiones y espera a la persona */
  listoA?: boolean
  listoD?: boolean
}
export interface AsaltoLucha {
  tipo: 'lucha'
  atacante: string
  blanco: string
  armas: [string, string]
  apoyo: [number, number]
  quita: Record<string, boolean>
  manual: boolean
  dados: [Dado[] | null, Dado[] | null]
  rep: [Repeticiones, Repeticiones]
  lucha: Lucha | null
  cronica: string[]
  movido: number
  listos?: [boolean, boolean]
}
export type Asalto = AsaltoDisparo | AsaltoLucha
export const sinRepetir = (): Repeticiones => ({ usada: false, sueltas: 0 })

export interface Mejora { id: string; nombre: string; efecto: Efecto }
/** Ardides en juego, gambitos y equipo que pueden afectar a una tirada. */
export function mejorasDe(p: Partida, u: Unidad, en: Efecto['en']): Mejora[] {
  return fuentesDe(p, u).flatMap((x) => efectosDe(x).flatMap((ef, k) => (ef.en === en ? [{ id: k ? `${x.id}~${k}` : x.id, nombre: x.nombre, efecto: ef }] : [])))
}
export const sirve = (m: Mejora, a: Arma) => sirveA(m.efecto, a)
/** Condiciones que la app sabe comprobar por su cuenta. Las demás esperan a que alguien las marque. */
export function seCumple(p: Partida, condicion: string, u: Unidad, rival: Unidad | null, x: { d?: number; cubierto?: boolean; plantilla?: boolean; empieza?: boolean } = {}): boolean {
  const a = p.activa?.unidad === u.id ? p.activa : null, hizo = (...xs: string[]) => !!a?.hechas.some((h) => xs.includes(h))
  const c = normal(condicion), reacciona = /, o (esta reaccionando|reacciona)$/.test(c) && !!a?.reaccion, k = c.replace(/, o (esta reaccionando|reacciona)$/, '').replace(/^aun /, '').replace(/ en esta activacion$/, ''), n = k.match(/^blanco (?:ya activado, )?a (mas de )?(\d+)"( o menos)?( de quien dispara)?$/)
  if (n && (n[1] || n[3])) return x.d !== undefined && (n[1] ? x.d > +n[2] : x.d <= +n[2]) && (!/ya activado/.test(k) || (!!rival && !rival.lista))
  if (reacciona) return true
  if (k === 'no se ha movido') return !!a && !hizo('reposicionarse', 'correr', 'cargar', 'retroceder') && a.movido === 0
  if (/^no (ha cargado, retrocedido ni se ha reposicionado|se ha reposicionado, cargado ni retrocedido|ha hecho cargar ni reposicionarse)$/.test(k)) return !!a && !hizo('reposicionarse', 'cargar', 'retroceder')
  if (k === 'ha cargado') return hizo('cargar')
  if (/^el blanco (ya )?est(a|aba) (ya )?herido( al empezar la accion)?$/.test(k)) return !!rival && rival.heridas < agenteDe(p, rival).heridas
  if (k === 'el blanco sigue listo') return !!rival?.lista
  if (/^el blanco ya se ha activado( en este punto)?$/.test(k)) return !!rival && !rival.lista
  if (k === 'el blanco tiene cobertura') return !!x.cubierto
  if (k === 'el arma tiene area o rafaga') return !!x.plantilla
  if (/^(esta combatiendo|combate), no contraataca$/.test(k)) return !!x.empieza
  return false
}

export function visionDe(p: Partida, yo: Unidad, u: Unidad): Vision | null {
  const a = disco(p, yo), b = disco(p, u)
  if (p.modo === 'mesa' || !a || !b) return null
  return evaluarVision(a, b, p.terreno, clases, p.marcadores.filter((m) => m.tipo === 'humo'), p.marcadores.filter((m) => m.tipo === 'moscas' && m.lado === u.lado))
}
/** Motivo por el que un arma no puede usarse ahora, o null. */
/** ¿Ve ese agente un punto del tablero? */
export function loVe(p: Partida, u: Unidad, q: { x: number; y: number }) { const a = disco(p, u); return !a || evaluarVision(a, { ...q, r: 0.4 }, p.terreno, clases).visible }
/** Reglas de arma que no hacen daño por dados, sino con su propio efecto. */
export const conRegla = (w: Arma, regla: 'detonar' | 'indukzion') => w.reglas.some((r) => normal(r) === regla)
/** Limitada, o de equipo sin usos: ya no se puede elegir. Vale para disparar y para combatir. */
export const gastada = (p: Partida, u: Unidad, w: Arma) => { const n = interpretarReglas(w.reglas).limitada; return (!!n && (u.usos[w.id] ?? 0) >= n) || agotada(p, u, w) }
/** Armas de cuerpo a cuerpo que aún se pueden usar. */
export const armasLucha = (p: Partida, u: Unidad) => armasDe(p, u).filter((w) => w.tipo === 'cuerpo' && !gastada(p, u, w))
export function vetoArma(p: Partida, yo: Unidad, w: Arma): string | null {
  const r = interpretarReglas(w.reglas), a = p.activa
  if (yo.orden === 'ocultar' && !esSilenciosa(p, yo, w)) return 'Oculto: solo armas Silenciosas'
  if (r.limitada && (yo.usos[w.id] ?? 0) >= r.limitada) return 'Agotada'
  if (agotada(p, yo, w)) return 'Sin usos por ahora'
  const antes = a?.unidad === yo.id ? a.armas?.[0] : undefined, primera = antes && armasDe(p, yo).find((x) => x.id === antes)
  if (a && primera && !p.asalto) { const s = segundoDisparo(p, yo, primera, w, a.movido > 0); if (s.motivo) return s.motivo; if (s.pa && a.pa + 1 + s.pa > paDe(p, yo)) return 'El segundo disparo cuesta 1 PA más' }
  if (r.pesada && a?.hechas.some((h) => ['reposicionarse', 'correr', 'retroceder', 'cargar'].includes(h) && normal(h) !== r.pesada)) return 'Pesada: ya se ha movido'
  return null
}
/** Motivo por el que un enemigo no es blanco válido, o null. En mesa física no se sabe. */
export function vetoBlanco(p: Partida, yo: Unidad, w: Arma, u: Unidad): string | null {
  const x = visionDe(p, yo, u), r = interpretarReglas(w.reglas)
  if (!x) return null
  if (r.alcance && x.distancia > r.alcance) return `Fuera de alcance (${x.distancia.toFixed(1)}")`
  if (!x.visible) return 'No se le ve'
  if (u.orden === 'ocultar' && x.cubierto && r.buscadora !== 'todo' && !x.altura) return 'Oculto y a cubierto'
  const d = disco(p, u)!
  if (vivas(p, yo.lado).some((m) => { const o = m.id !== yo.id && disco(p, m); return o && separacion(o, d) <= 1 })) return 'Tiene encima a un amigo tuyo'
  return null
}
/** Situación de partida: lo medible se activa solo; el resto lo decide la mesa. */
export function prepararDisparo(p: Partida, yo: Unidad, w: Arma, u: Unidad, previo?: Pick<AsaltoDisparo, 'primario' | 'cond'>): Pick<AsaltoDisparo, 'cond' | 'activas' | 'extras'> {
  const x = visionDe(p, yo, u), area = previo?.primario && interpretarReglas(w.reglas).area ? previo.primario : null
  const cond: Condiciones = {
    cubierto: area ? area.cubierto : !!x?.cubierto, ofuscado: !escaneado(p, u) && (area ? area.ofuscado : !!x?.ofuscado && !x.cubierto),
    mejorada: x?.altura && u.orden === 'ocultar' && x.cubierto ? 'extra' : false, mod: previo?.cond.mod ?? 0, defensa: 0,
  }
  const activas: Record<string, boolean> = {}, movido = p.activa?.movido ?? 0
  for (const m of mejorasDe(p, yo, 'disparar').filter((q) => sirve(q, w))) {
    const c = normal(m.efecto.condicion ?? ''), d = x?.distancia
    const barrer = /^ambos a 5" o menos del marcador/.test(c) && p.marcadores.some((k) => k.tipo === 'barrer' && k.lado === yo.lado && [yo, u].every((q) => { const o = disco(p, q); return o && Math.hypot(o.x - k.x, o.y - k.y) - o.r <= 5 }))
    activas[m.id] = !c || seCumple(p, m.efecto.condicion!, yo, u, { d, cubierto: !!x?.cubierto && !escaneado(p, u) }) || (/^no se ha movido mas de 3/.test(c) && movido <= 3 && p.modo === 'tablero') || (/^blanco sin cobertura/.test(c) && ((!!x && !x.cubierto) || escaneado(p, u))) || barrer
  }
  const plantilla = interpretarReglas(w.reglas)
  for (const m of mejorasDe(p, u, 'defender')) activas[`d-${m.id}`] = !m.efecto.condicion || (/^el blanco esta a cubierto/.test(normal(m.efecto.condicion)) && !!x?.cubierto) || seCumple(p, m.efecto.condicion, u, yo, { plantilla: !!(plantilla.area || plantilla.rafaga) })
  return { cond, activas, extras: x?.altura && u.orden === 'trabar' ? ['Certera 1'] : [] }
}
export const resistenciaDe = (p: Partida, u: Unidad): 'tirar' | 'seguro' | null => (!tieneRegla(p, u.lado, /^asquerosamente resistente/) ? null : p.bandos[u.lado].ardides.includes('robustez-enfermiza') ? 'seguro' : 'tirar')

/** Todo lo que se deduce de un disparo según lo que ya se haya tirado. */
/** Dados y daño de un arma con las mejoras activas. */
/** Lo que cambian el Impactar las mejoras activas. Empeorarlo no se suma a estar lesionado. */
const cambioImpactar = (lesion: boolean, on: Mejora[]) => { const xs = on.map((m) => m.efecto.impactar ?? 0); return Math.max(lesion ? 1 : 0, xs.reduce((s, x) => s + (x < 0 ? -x : 0), 0)) - xs.reduce((s, x) => s + (x > 0 ? x : 0), 0) }
export const conMejoras = (w: Arma, on: Mejora[]) => ({
  ataques: !w.ataques ? 0 : Math.max(w.ataques, Math.min(Math.max(4, ...on.map((m) => m.efecto.tope ?? 0)), w.ataques + on.reduce((s, m) => s + (m.efecto.ataques ?? 0), 0))),
  dano: [0, 1].map((i) => w.dano[i] + on.reduce((s, m) => s + (m.efecto.dano?.[i] ?? 0), 0)) as [number, number],
})
export function calcularDisparo(p: Partida, a: AsaltoDisparo) {
  const yo = unidad(p, a.atacante), ag = agenteDe(p, yo), arma = [...armasDe(p, yo), ...ag.armas, ...objetosDisponibles(p.equipos[yo.lado]).flatMap((o) => o.armas ?? [])].find((w) => w.id === a.arma)!
  const obj = a.blanco ? unidad(p, a.blanco) : null, agObj = obj && agenteDe(p, obj)
  const mias = mejorasDe(p, yo, 'disparar').filter((m) => sirve(m, arma)), suyas = obj ? mejorasDe(p, obj, 'defender') : [], vigentes = suyas.filter((m) => a.activas[`d-${m.id}`]), mejor = conMejoras(arma, mias.filter((m) => a.activas[m.id]))
  const reglas: Reglas = interpretarReglas([...arma.reglas, ...mias.filter((m) => a.activas[m.id]).flatMap((m) => m.efecto.reglas ?? []), ...a.extras])
  const deOficio = ['plaga', 'frag', 'perforante'].some((t) => normal(arma.nombre).startsWith('granada') && normal(arma.nombre).includes(t) && granadero(p, yo, t))
  const toxica = !!obj?.fichas.veneno && (reglas.toxica || (deOficio && /plaga/.test(normal(arma.nombre))))
  const impactar = ajustarImpactar(arma.impactar, cambioImpactar(penalizaImpactar(p, yo), mias.filter((m) => a.activas[m.id])) + Number(enOnda(p, yo)) + a.cond.mod - (deOficio ? 1 : 0))
  const dano: [number, number] = [mejor.dano[0] + (toxica ? 1 : 0), mejor.dano[1] + (toxica ? 1 : 0)]
  const camuflaje = !!agObj?.habilidades.some((h) => /^capa de camuflaje/.test(normal(h.nombre)))
  const od: OpcionesDefensa = { salvacion: Math.max(2, Math.min(6, Math.min(agObj?.salv ?? 4, ...vigentes.map((m) => m.efecto.salv ?? 7)) - vigentes.reduce((s, m) => s + (m.efecto.salvMas ?? 0), 0))), critico: agObj?.habilidades.some((h) => /^fortaleza repugnante/.test(normal(h.nombre))) ? 5 : 6, cobertura: a.cond.cubierto, mejorada: a.cond.mejorada || ((camuflaje || vigentes.some((m) => m.efecto.cobertura)) && a.cond.cubierto ? 'extra' : false) }
  const rd = camuflaje && agObj!.habilidades.some((h) => /^capa de camuflaje/.test(normal(h.nombre)) && /saturacion/.test(normal(h.texto))) ? { ...reglas, saturacion: false } : reglas
  const guardado = a.ataque && guardarAtaque(a.ataque, impactar, reglas, a.cond.ofuscado)
  const reserva = guardado && reservaDefensa(rd, guardado.exitos, od, 3 + a.cond.defensa)
  const nDef = reserva ? Math.max(0, reserva.total - reserva.guardados) : 0
  const exDef = a.defensa && reserva ? contarDefensa(a.defensa, od, reserva) : null
  const reparto = guardado && exDef ? repartirDefensa(guardado.exitos, exDef, dano) : null
  const devasta = guardado && reglas.devastadora ? guardado.exitos.criticos * reglas.devastadora : 0
  const aguante = vigentes.reduce((s, m) => s + (m.efecto.aguante ?? 0), 0)
  const porDado = reparto ? danosPorDado(reparto, dano) : []
  const cada = vigentes.some((m) => m.efecto.cada), umbral = Math.max(3, ...vigentes.map((m) => m.efecto.umbral ?? 3))
  if (aguante && cada && reparto) porDado.forEach((n, k) => { if (k >= reparto.criticos && n >= umbral) porDado[k] -= aguante })
  else if (aguante && reparto) { const i = porDado.findIndex((n, k) => k >= reparto.criticos && n >= umbral); if (i >= 0) porDado[i] -= aguante }
  const bruto = porDado.reduce((s, x) => s + x, 0), modo = obj ? resistenciaDe(p, obj) : null
  const faltaResistir = !!modo && !a.resistencia && porDado.some((x) => x >= 3)
  return {
    yo, arma, ataques: mejor.ataques, obj, agObj, mias, suyas, reglas, impactar, dano, od, rd, camuflaje, guardado, reserva, nDef, exDef, reparto, devasta, porDado, bruto, modo, faltaResistir, aguante, cada, umbral,
    repDef: vigentes.reduce((s, m) => s + (m.efecto.repetirDefensa ?? 0), 0),
    total: Math.max(0, (a.resistencia ? a.resistencia.total : bruto) + devasta + a.ajuste),
  }
}
export type Calculo = ReturnType<typeof calcularDisparo>

/** Simula la tirada para orientar: daño medio y probabilidad de incapacitar. No cambia nada en juego. */
export function pronosticar(p: Partida, a: AsaltoDisparo, n = 500, azar: Azar = Math.random) {
  let suma = 0, bajas = 0
  const reparto: number[] = []
  const c = calcularDisparo(p, a)
  if (!c.obj) return null
  for (let i = 0; i < n; i++) {
    let at = tirarAtaque(c.ataques, c.reglas, azar)
    // Repeticiones con criterio sencillo: se repiten los fallos que la regla permita.
    const fallos = at.map((d, k) => (d.valor !== null && d.valor < c.impactar ? k : -1)).filter((k) => k >= 0)
    let repite: number[] = c.reglas.implacable ? fallos : []
    if (!repite.length && c.reglas.incesante && fallos.length) { const v = fallos.map((k) => at[k].valor!), comun = [...v].sort((x, y) => v.filter((q) => q === y).length - v.filter((q) => q === x).length)[0]; repite = fallos.filter((k) => at[k].valor === comun) }
    else if (!repite.length && c.reglas.equilibrada) repite = fallos.slice(0, 1)
    if (repite.length) at = at.map((d, k) => (repite.includes(k) ? tirar(1, azar)[0] : d))
    const g = guardarAtaque(at, c.impactar, c.reglas, a.cond.ofuscado), r = reservaDefensa(c.rd, g.exitos, c.od, 3 + a.cond.defensa)
    const e = contarDefensa(tirar(Math.max(0, r.total - r.guardados), azar), c.od, r), q = repartirDefensa(g.exitos, e, c.dano)
    let t = danosPorDado(q, c.dano).reduce((s, x) => s + (c.modo && x >= 3 ? (c.modo === 'seguro' || azar() >= 0.5 ? x - 1 : x) : x), 0)
    if (c.aguante && q.normales && c.dano[0] >= c.umbral) t -= c.aguante * (c.cada ? q.normales : 1)
    t += c.reglas.devastadora * g.exitos.criticos
    suma += t
    reparto[Math.max(0, t)] = (reparto[Math.max(0, t)] ?? 0) + 1
    if (t >= c.obj.heridas) bajas++
  }
  return { medio: suma / n, baja: bajas / n, reparto: Array.from(reparto, (x) => (x ?? 0) / n) }
}
/** Blancos secundarios que alcanzan Área o Ráfaga desde el primario. */
export function secundarios(p: Partida, a: AsaltoDisparo): Unidad[] {
  const yo = unidad(p, a.atacante), c = calcularDisparo(p, a), r = interpretarReglas(c.arma.reglas), prim = a.primario && disco(p, unidad(p, a.primario.id))
  return p.unidades.filter((u) => !u.caida && u.id !== yo.id && !a.hechos.includes(u.id) && u.id !== a.primario?.id && (r.area ? true : u.lado !== yo.lado)).filter((u) => {
    if (p.modo === 'mesa') return true
    const d = disco(p, u)
    return !!prim && !!d && separacion(prim, d) <= (r.area ?? r.rafaga ?? 0) && (r.area ? true : !vetoBlanco(p, yo, c.arma, u))
  })
}

/** Amigos que tienen encima a ese enemigo y a ningún otro. */
export const apoyosDe = (p: Partida, de: Unidad, contra: Unidad) => (p.modo === 'mesa' ? 0 : vivas(p, de.lado).filter((u) => { const a = disco(p, u), b = disco(p, contra); return u.id !== de.id && a && b && separacion(a, b) <= 1 && (enemigosEncima(p, u)?.length ?? 0) === 1 }).length)
export function calcularLucha(p: Partida, a: AsaltoLucha, i: 0 | 1) {
  const par = [unidad(p, a.atacante), unidad(p, a.blanco)], u = par[i], rival = par[1 - i], w = armasDe(p, u).find((x) => x.id === a.armas[i]) ?? agenteDe(p, u).armas.find((x) => x.tipo === 'cuerpo')!
  const todas = mejorasDe(p, u, 'combatir').filter((m) => sirve(m, w))
  // Lentos y mortíferos también vale en combate, y siempre al contraatacar.
  if (p.bandos[u.lado].ardides.includes('lentos-y-mortiferos')) todas.push({ id: 'lentos', nombre: 'Lentos y mortíferos', efecto: { en: 'combatir', reglas: ['Incesante'], condicion: i ? 'Siempre al contraatacar' : 'No se ha movido más de 3"' } })
  // Una mejora con condición empieza apagada salvo que la app vea que se cumple; siempre se puede cambiar a mano.
  const on = todas.filter((m) => !(a.quita[`${i}-${m.id}`] ?? (m.id === 'lentos' ? i === 0 && a.movido > 3 : !!m.efecto.condicion && !seCumple(p, m.efecto.condicion, u, rival, { empieza: i === 0 }))))
  const reglas = interpretarReglas([...w.reglas, ...on.flatMap((m) => m.efecto.reglas ?? [])]), tox = reglas.toxica && rival.fichas.veneno ? 1 : 0, mejor = conMejoras(w, on), ayuda = a.apoyo[i] + apoyosDe(p, u, rival)
  return {
    u, w, reglas, todas, on, ayuda,
    ataques: mejor.ataques,
    dano: [mejor.dano[0] + tox, mejor.dano[1] + tox] as [number, number],
    impactar: ajustarImpactar(w.impactar, cambioImpactar(penalizaImpactar(p, u), on) + Number(enOnda(p, u)) - ayuda),
  }
}
export const ladoDe = (p: Partida, id: string): Lado => unidad(p, id).lado
export const rivalDe = (p: Partida, id: string): Lado => otro(ladoDe(p, id))
