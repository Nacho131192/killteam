/**
 * Asaltos: disparos y combates en curso. Viven dentro de la partida, así que sobreviven a una recarga,
 * se deshacen con ella y los ven a la vez los dos jugadores de una sala.
 */
import type { Arma, Efecto, Equipo, Lado, Resiste } from '../tipos'
import { conClaves, cumplen, type Contexto } from './requisitos'
import { aguantaCon, ajustarImpactar, contarDefensa, danosPorDado, type Retoques, guardarAtaque, leer, repartirDefensa, reservaDefensa, tirar, tirarAtaque, type Azar, type Dado, type OpcionesDefensa } from './dados'
import type { Lucha } from './combate'
import { enControl, evaluarVision, separacion, type Vision } from './geometria'
import { interpretarReglas, normal, type Reglas } from './reglasArma'
import { enAura, rasgo, agenteDe, agotada, armasDe, clases, disco, efectosDe, enemigosEncima, enOnda, escaneado, esSilenciosa, fuentesDe, granadero, objetosDisponibles, otro, paDe, penalizaImpactar, segundoDisparo, sirveA, tieneRegla, unidad, vivas, type Partida, type Unidad } from './partida'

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
  criticos?: string[]
  lesiona?: string[]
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
  /** Quien se defiende ya ha dicho si usa algo antes de los dados */
  visto?: boolean
  /** Ardides y objetos gastados en esta secuencia: «unidad|id» */
  usos?: string[]
  /** Daño que ha hecho hasta ahora, por agente */
  hirio?: Record<string, number>
  /** Dados que han herido a cada uno */
  impactos?: Record<string, number>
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
  usos?: string[]
  hirio?: Record<string, number>
  /** Dados que han herido a cada uno */
  impactos?: Record<string, number>
  /** Último golpe dado */
  golpe?: { de: string; critico: boolean; /** Quien golpeó no quiere añadirle nada */ visto?: boolean }
  visto?: boolean
  criticos?: string[]
  lesiona?: string[]
  /** Cada uno ha decidido ya si se protege de los golpes */
  armado?: [boolean, boolean]
}
export type Asalto = AsaltoDisparo | AsaltoLucha
export const sinRepetir = (): Repeticiones => ({ usada: false, sueltas: 0 })

export interface Mejora { id: string; nombre: string; efecto: Efecto }
/** Ardides en juego, gambitos y equipo que pueden afectar a una tirada. */
export function mejorasDe(p: Partida, u: Unidad, en: Efecto['en']): Mejora[] {
  return fuentesDe(p, u).flatMap((x) => efectosDe(x).flatMap((ef, k) => (ef.en === en ? [{ id: k ? `${x.id}~${k}` : x.id, nombre: x.nombre, efecto: ef }] : [])))
}
export const sirve = (m: Mejora, a: Arma) => sirveA(m.efecto, a)
/** Si una mejora está en vigor ahora: por lo que la app comprueba o porque alguien la acaba de gastar. */
export function vale(p: Partida, m: Mejora, u: Unidad, rival: Unidad | null, x: Contexto & { plantilla?: boolean } = {}): boolean {
  if (m.efecto.si && !cumplen(p, u, rival, m.efecto.si, x)) return false
  const gastado = p.asalto?.usos?.includes(`${u.id}|${m.id.split('~')[0]}`)
  return !m.efecto.condicion || !!m.efecto.si || !!gastado || seCumple(p, m.efecto.condicion, u, rival, { d: x.d, cubierto: x.cubierto, plantilla: x.plantilla, empieza: x.papel === 'combate' })
}
/** Las reglas del arma tras lo que le quiten, le añadan o le estropeen. */
function reglasFinales(textos: string[], mias: Mejora[], suyas: Mejora[]): Reglas {
  const fuera = [...mias.flatMap((m) => m.efecto.pierde ?? []), ...suyas.flatMap((m) => m.efecto.rival?.quita ?? [])].map(normal), t = fuera.length ? textos.filter((x) => { const n = normal(x); return !fuera.some((f) => n.startsWith(f) || (f === 'devastadora' && n.includes(f))) }) : textos
  const r = interpretarReglas([...t, ...suyas.flatMap((m) => m.efecto.rival?.reglas ?? [])]), menos = suyas.reduce((s, m) => s + (m.efecto.rival?.perfora ?? 0), 0)
  if (menos) r.penetracion = Math.max(0, r.penetracion - menos)
  if (r.penetracion === 1 && suyas.some((m) => m.efecto.rival?.perforaCrit)) { r.penetracion = 0; r.criticosPenetracion = Math.max(1, r.criticosPenetracion) }
  if (r.alcance) r.alcance += mias.reduce((s, m) => s + (m.efecto.alcance ?? 0), 0)
  const mas = mias.reduce((s, m) => s + (m.efecto.area ?? 0), 0)
  if (r.area) r.area += mas
  if (r.rafaga) r.rafaga += mas
  return r
}
/** Reglas con las que dispara a ese blanco, contando lo que está en vigor. */
export function reglasContra(p: Partida, yo: Unidad, w: Arma, u: Unidad | null): Reglas {
  const xs = mejorasDe(p, yo, 'disparar').filter((m) => sirve(m, w) && vale(p, m, yo, u, { papel: 'dispara' }))
  return reglasFinales([...w.reglas, ...xs.flatMap((m) => m.efecto.reglas ?? [])], xs, [])
}
/** Repeticiones que el contrario le impide. */
const sinRepetirDe = (p: Partida, u: Unidad, suyas: Mejora[]) => (suyas.some((m) => m.efecto.rival?.sinRepetir === 'todo') || enAura(p, u, 'sinRepetir') ? 'todo' : suyas.some((m) => m.efecto.rival?.sinRepetir === 'unos') ? 'unos' : null) as 'todo' | 'unos' | null
const retoquesDe = (mias: Mejora[], suyas: Mejora[], dano: [number, number], suerte = 0): Retoques => ({ mejoras: mias.flatMap((m) => m.efecto.mejora ?? []), suerte, critico: dano[1] - dano[0] > dano[0] ? 2 : 1, falla: suyas.map((m) => m.efecto.rival?.falla ?? (m.efecto.rival?.podrido ? 3 : undefined)).find((x) => x !== undefined), descarta: suyas.reduce((s, m) => s + (m.efecto.rival?.descarta ?? 0), 0), sinCriticos: suyas.some((m) => m.efecto.rival?.sinCriticos), menosCriticos: suyas.reduce((s, m) => s + (m.efecto.rival?.menosCriticos ?? 0), 0) })
/** Dados y daño tras lo que imponga el contrario. */
const conRivales = (x: { ataques: number; dano: [number, number] }, suyas: Mejora[], menos = 0) => {
  const a = suyas.reduce((s, m) => s + (m.efecto.rival?.ataques ?? 0), 0), min = Math.max(0, ...suyas.map((m) => (m.efecto.rival?.dano ? (m.efecto.minimo ?? 0) : 0)))
  return { ataques: Math.max(Math.min(1, x.ataques), (a ? Math.max(Math.min(3, x.ataques), x.ataques + a) : x.ataques) - menos), dano: [0, 1].map((i) => { const d = suyas.reduce((s, m) => s + (m.efecto.rival?.dano?.[i] ?? 0), 0); return d ? Math.max(Math.min(min, x.dano[i]), x.dano[i] + d) : x.dano[i] }) as [number, number] }
}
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

const cubren = new WeakMap<Equipo, boolean>()
const daCobertura = (e: Equipo) => { if (!cubren.has(e)) cubren.set(e, [...e.ardides, ...e.equipo].some((x) => efectosDe(x).some((f) => f.cubre))); return cubren.get(e)! }
const quiza = new WeakMap<Equipo, boolean>()
const sombrio = (e: Equipo) => e.reglas.some((r) => r.rasgos?.includes('ofuscado-sombra'))
let ligerasYa: typeof clases | null = null, pesadasYa: typeof clases | null = null
const soloPesadas = () => (pesadasYa ??= Object.fromEntries(Object.entries(clases).map(([k, c]) => [k, c.clase === 'ligero' ? { ...c, clase: 'expuesto', tapa: false } : c])))
const ligeras = () => (ligerasYa ??= Object.fromEntries(Object.entries(clases).map(([k, c]) => [k, c.clase === 'ligero' ? { ...c, clase: 'pesado' } : c])))
const ofuscaLigero = (e: Equipo) => { if (!quiza.has(e)) quiza.set(e, [...e.ardides, ...e.equipo].some((x) => x.rasgos?.includes('ofuscado-ligero'))); return quiza.get(e)! }
export function visionDe(p: Partida, yo: Unidad, u: Unidad): Vision | null {
  const a = disco(p, yo), b = disco(p, u)
  if (p.modo === 'mesa' || !a || !b) return null
  const v = evaluarVision(a, b, p.terreno, ofuscaLigero(p.equipos[u.lado]) && u.orden === 'ocultar' && u.lado !== yo.lado && rasgo(p, u, 'ofuscado-ligero') ? ligeras() : clases, p.marcadores.filter((m) => m.tipo === 'humo'), p.marcadores.filter((m) => m.tipo === 'moscas' && m.lado === u.lado))
  if (v.visible && !v.cubierto && !v.ofuscado && v.distancia > 8 && u.lado !== yo.lado && sombrio(p.equipos[u.lado]) && cumplen(p, u, null, ['sombra']) && vivas(p, yo.lado).every((o) => { const d = disco(p, o); return !d || separacion(d, b) > 8 || !evaluarVision(d, b, p.terreno, clases).visible })) return { ...v, ofuscado: true, motivos: [...v.motivos, 'Una regla suya lo ofusca'] }
  // Hay sitios, como un túnel propio, que cubren por sí solos.
  return !v.cubierto && v.distancia > 2 && daCobertura(p.equipos[u.lado]) && fuentesDe(p, u).some((f) => efectosDe(f).some((e) => e.cubre && cumplen(p, u, null, e.si?.filter((r) => !/^lejano/.test(r))))) ? { ...v, cubierto: true, ofuscado: false, motivos: [...v.motivos, 'Una regla suya lo cubre'] } : v
}
/** Motivo por el que un arma no puede usarse ahora, o null. */
/** ¿Ve ese agente un punto del tablero? */
export function loVe(p: Partida, u: Unidad, q: { x: number; y: number }) { const a = disco(p, u); return !a || evaluarVision(a, { ...q, r: 0.4 }, p.terreno, clases).visible }
/** Reglas de arma que no hacen daño por dados, sino con su propio efecto. */
export const conRegla = (w: Arma, regla: 'detonar' | 'indukzion' | 'explosiva' | '¡boom!') => w.reglas.some((r) => normal(r) === regla)
/** Armas que no eligen blanco: estallan sobre quien las lleva o sobre su espectrocráneo. undefined si el arma apunta como todas. */
export function foco(p: Partida, yo: Unidad, w: Arma): Unidad | null | undefined {
  if (w.tipo !== 'distancia') return undefined
  if (conRegla(w, 'explosiva') || conRegla(w, '¡boom!')) return yo
  return conRegla(w, 'detonar') && p.equipos[yo.lado].agentes.some((a) => conClaves(a, ['espectrocraneo'])) ? vivas(p, yo.lado).find((u) => u.pos && conClaves(agenteDe(p, u), ['espectrocraneo'])) ?? null : undefined
}
/** Limitada, o de equipo sin usos: ya no se puede elegir. Vale para disparar y para combatir. */
export const gastada = (p: Partida, u: Unidad, w: Arma) => { const n = interpretarReglas(w.reglas).limitada; return (!!n && (u.usos[w.id] ?? 0) >= n) || agotada(p, u, w) }
/** Armas de cuerpo a cuerpo que aún se pueden usar. */
export const armasLucha = (p: Partida, u: Unidad) => {
  const xs = armasDe(p, u).filter((w) => w.tipo === 'cuerpo' && !gastada(p, u, w))
  // Alguna regla deja contraatacar a tiros: el arma pierde lo que solo vale al disparar.
  return p.activa?.unidad !== u.id && rasgo(p, u, 'tiro-al-contraatacar') ? [...xs, ...armasDe(p, u).filter((w) => w.tipo === 'distancia' && !/^granada/.test(normal(w.nombre)) && !gastada(p, u, w)).map((w) => ({ ...w, id: `${w.id}@cuerpo`, tipo: 'cuerpo' as const, reglas: w.reglas.filter((r) => !/devastadora|^penetracion|^rafaga|^alcance/.test(normal(r))) }))] : xs
}
/** El arma que lleva ahora con ese identificador, también si es de otro objeto o contraataca a tiros. */
const armaPuesta = (p: Partida, u: Unidad, id: string) => [...armasDe(p, u), ...agenteDe(p, u).armas].find((x) => x.id === id) ?? (id.endsWith('@cuerpo') ? (() => { const w = agenteDe(p, u).armas.find((x) => x.id === id.slice(0, -7)); return w && { ...w, id, tipo: 'cuerpo' as const, reglas: w.reglas.filter((r) => !/devastadora|^penetracion|^rafaga|^alcance/.test(normal(r))) } })() : undefined)
export function vetoArma(p: Partida, yo: Unidad, w: Arma): string | null {
  const r = interpretarReglas(w.reglas), a = p.activa
  if (conRegla(w, '¡boom!')) return 'Solo estalla al caer'
  if (foco(p, yo, w) === null) return 'Su Espectrocráneo ya no está'
  if (!conRegla(w, 'explosiva') && enemigosEncima(p, yo)?.length && yo.pos && !rasgo(p, yo, 'dispara-trabado')) return 'Tiene un enemigo encima'
  if (a?.unidad === yo.id && a.libre?.arma && !new RegExp(a.libre.arma).test(normal(w.nombre))) return `Con ${a.libre.nombre} no`
  if (yo.orden === 'ocultar' && !esSilenciosa(p, yo, w)) return 'Oculto: solo armas Silenciosas'
  if (a?.unidad === yo.id && a.libre?.otraArma && a.armas?.includes(w.id)) return 'Con esa ya ha disparado'
  if (r.limitada && (yo.usos[w.id] ?? 0) >= r.limitada) return 'Agotada'
  if (agotada(p, yo, w)) return 'Sin usos por ahora'
  const antes = a?.unidad === yo.id ? a.armas?.[0] : undefined, primera = antes && armasDe(p, yo).find((x) => x.id === antes)
  if (a && primera && !p.asalto) { const s = segundoDisparo(p, yo, primera, w, a.movido > 0); if (s.motivo) return s.motivo; if (s.pa && a.pa + 1 + s.pa > paDe(p, yo)) return 'El segundo disparo cuesta 1 PA más' }
  if (r.pesada && a?.hechas.some((h) => ['reposicionarse', 'correr', 'retroceder', 'cargar'].includes(h) && normal(h) !== r.pesada)) return 'Pesada: ya se ha movido'
  return null
}
/** Motivo por el que un enemigo no es blanco válido, o null. En mesa física no se sabe. */
export function vetoBlanco(p: Partida, yo: Unidad, w: Arma, u: Unidad): string | null {
  const f = foco(p, yo, w)
  if (f !== undefined) return f?.id === u.id ? null : 'Esta arma no elige blanco'
  const x = visionDe(p, yo, u), r = reglasContra(p, yo, w, u)
  if (!x) return null
  if (r.alcance && x.distancia > r.alcance) return `Fuera de alcance (${x.distancia.toFixed(1)}")`
  if (!x.visible) return 'No se le ve'
  const act = p.activa?.unidad === yo.id ? p.activa : null
  if (act?.libre?.contra && act.libre.contra !== u.id) return `Con ${act.libre.nombre} no`
  if (act?.atado && act.atado !== u.id && !act.libre) return 'Solo a quien ha marcado en esta activación'
  const encima = rasgo(p, yo, 'dispara-trabado') ? enemigosEncima(p, yo) : null
  if (encima?.length && !encima.some((e) => e.id === u.id)) return 'Solo a quien tiene encima'
  if (u.efectos.some((e) => e.id === 'cegador')) return 'Una regla suya impide apuntarle'
  if (u.orden === 'ocultar' && x.distancia > 3 && (rasgo(p, u, 'sigilo-3') || (x.distancia > 6 && rasgo(p, u, 'sigilo-6')))) return 'Oculto y demasiado lejos para descubrirlo'
  if (u.orden === 'ocultar' && x.cubierto) {
    if (x.distancia > 2 && rasgo(p, u, 'intocable')) return 'Oculto y a cubierto: una regla lo protege'
    if (r.buscadora !== 'todo' && !x.altura && !(rasgo(p, u, 'sin-ligero') && !evaluarVision(disco(p, yo)!, disco(p, u)!, p.terreno, soloPesadas()).cubierto) && !rasgo(p, yo, 'mira-alta') && !(x.distancia <= 4 && rasgo(p, yo, 'descubre-4'))) return 'Oculto y a cubierto'
  }
  const d = disco(p, u)!
  if (!encima?.length && !rasgo(p, yo, 'apunta-trabados') && !(x.distancia <= 6 && rasgo(p, yo, 'apunta-trabados-6')) && vivas(p, yo.lado).some((m) => { const o = m.id !== yo.id && disco(p, m); return o && enControl(o, d, p.terreno, clases) })) return 'Tiene encima a un amigo tuyo'
  return null
}
/** Con reflectores, un compañero cercano al blanco que lo vea y no tenga a nadie encima evita que esté ofuscado. */
const iluminado = (p: Partida, yo: Unidad, u: Unidad) => rasgo(p, yo, 'reflectores') && vivas(p, yo.lado).some((o) => { const v = conClaves(agenteDe(p, o), ['neofito']) ? visionDe(p, o, u) : null; return !!v?.visible && v.distancia <= 6 && !enemigosEncima(p, o)?.length })
/** Situación de partida: lo medible se activa solo; el resto lo decide la mesa. */
export function prepararDisparo(p: Partida, yo: Unidad, w: Arma, u: Unidad, previo?: Pick<AsaltoDisparo, 'primario' | 'cond'>): Pick<AsaltoDisparo, 'cond' | 'activas' | 'extras'> {
  const x = visionDe(p, yo, u), area = previo?.primario && interpretarReglas(w.reglas).area ? previo.primario : null
  if (foco(p, yo, w)?.id === u.id) return { cond: { cubierto: false, ofuscado: false, mejorada: false, mod: previo?.cond.mod ?? 0, defensa: 0 }, activas: Object.fromEntries(mejorasDe(p, yo, 'disparar').filter((m) => sirve(m, w)).map((m) => [m.id, vale(p, m, yo, u, { papel: 'dispara' })])), extras: [] }
  const alto = !!x?.altura || (!!x && !x.altura && rasgo(p, yo, 'mira-alta')), papel = { papel: 'dispara' as const, d: x?.distancia, cubierto: !!x?.cubierto && !escaneado(p, u) }
  const cond: Condiciones = {
    cubierto: area ? area.cubierto : !!x?.cubierto, ofuscado: !escaneado(p, u) && !rasgo(p, yo, 'sin-ofuscar') && !iluminado(p, yo, u) && (area ? area.ofuscado : !!x?.ofuscado && !x.cubierto),
    mejorada: alto && u.orden === 'ocultar' && x.cubierto ? 'extra' : false, mod: previo?.cond.mod ?? 0, defensa: 0,
  }
  const activas: Record<string, boolean> = {}, movido = p.activa?.movido ?? 0
  for (const m of mejorasDe(p, yo, 'disparar').filter((q) => sirve(q, w))) {
    const c = normal(m.efecto.condicion ?? '')
    const barrer = /^ambos a 5" o menos del marcador/.test(c) && p.marcadores.some((k) => k.tipo === 'barrer' && k.lado === yo.lado && [yo, u].every((q) => { const o = disco(p, q); return o && Math.hypot(o.x - k.x, o.y - k.y) - o.r <= 5 }))
    if (m.efecto.si) { activas[m.id] = vale(p, m, yo, u, papel); continue }
    activas[m.id] = !c || vale(p, m, yo, u, papel) || (/^no se ha movido mas de 3/.test(c) && movido <= 3 && p.modo === 'tablero') || (/^blanco sin cobertura/.test(c) && ((!!x && !x.cubierto) || escaneado(p, u))) || barrer
  }
  if (mejorasDe(p, yo, 'disparar').some((m) => m.efecto.aclara && activas[m.id])) cond.ofuscado = false
  const plantilla = interpretarReglas(w.reglas)
  for (const m of mejorasDe(p, u, 'defender')) activas[`d-${m.id}`] = m.efecto.si ? vale(p, m, u, yo, { papel: 'recibe', d: x?.distancia, cubierto: cond.cubierto, plantilla: !!(plantilla.area || plantilla.rafaga) }) : !m.efecto.condicion || (/^el blanco esta a cubierto/.test(normal(m.efecto.condicion)) && !!x?.cubierto) || seCumple(p, m.efecto.condicion, u, yo, { plantilla: !!(plantilla.area || plantilla.rafaga) })
  return { cond, activas, extras: alto && u.orden === 'trabar' ? ['Certera 1'] : [] }
}
export const resistenciaDe = (p: Partida, u: Unidad): Resiste | null => (!tieneRegla(p, u.lado, /^asquerosamente resistente/) ? null : p.bandos[u.lado].ardides.includes('robustez-enfermiza') ? 'seguro' : 'tirar')

/** Resistencia de ese agente contando reglas de equipo y las que estén en vigor. */
const resisteCon = (p: Partida, u: Unidad, on: Mejora[]) => { const m = on.map((x) => x.efecto.resiste).filter(Boolean); return m.includes('seguro') ? 'seguro' : (resistenciaDe(p, u) ?? m[0] ?? null) }
/** Todo lo que se deduce de un disparo según lo que ya se haya tirado. */
/** Dados y daño de un arma con las mejoras activas. */
/** Lo que cambian el Impactar las mejoras activas. Empeorarlo no se suma a estar lesionado. */
const cambioImpactar = (lesion: boolean, on: Mejora[], base = 0) => { const xs = on.map((m) => (m.efecto.topeImpactar && base ? Math.min(m.efecto.impactar ?? 0, Math.max(0, base - m.efecto.topeImpactar)) : (m.efecto.impactar ?? 0))); return Math.max(lesion ? 1 : 0, xs.reduce((s, x) => s + (x < 0 ? -x : 0), 0)) - xs.reduce((s, x) => s + (x > 0 ? x : 0), 0) }
/** Con ciertas reglas nunca impacta peor que a 5+. */
const topeImp = (p: Partida, u: Unidad, cambio: number, w: Arma) => (cambio > 0 && w.impactar + cambio > 5 && rasgo(p, u, 'impactar-5') ? Math.max(0, 5 - w.impactar) : cambio)
export const conMejoras = (w: Arma, on: Mejora[]) => ({
  ataques: !w.ataques ? 0 : Math.max(w.ataques, Math.min(Math.max(4, ...on.map((m) => m.efecto.tope ?? 0)), w.ataques + on.reduce((s, m) => s + (m.efecto.ataques ?? 0), 0))),
  dano: [0, 1].map((i) => w.dano[i] + on.reduce((s, m) => s + (m.efecto.dano?.[i] ?? 0), 0)) as [number, number],
})
export function calcularDisparo(p: Partida, a: AsaltoDisparo) {
  const yo = unidad(p, a.atacante), ag = agenteDe(p, yo), arma = [...armasDe(p, yo), ...ag.armas, ...objetosDisponibles(p.equipos[yo.lado]).flatMap((o) => o.armas ?? [])].find((w) => w.id === a.arma)!
  const obj = a.blanco ? unidad(p, a.blanco) : null, agObj = obj && agenteDe(p, obj)
  const mias = mejorasDe(p, yo, 'disparar').filter((m) => sirve(m, arma)), suyas = obj ? mejorasDe(p, obj, 'defender') : [], si = (m: Mejora, k: string, u: Unidad, o: Unidad | null, papel: 'dispara' | 'recibe') => a.activas[k] ?? vale(p, m, u, o, { papel, cubierto: a.cond.cubierto })
  const on = mias.filter((m) => si(m, m.id, yo, obj, 'dispara')), vigentes = obj ? suyas.filter((m) => si(m, `d-${m.id}`, obj, yo, 'recibe')) : [], mejor = conRivales(conMejoras(arma, on), vigentes, Number(enAura(p, yo, 'menosDados')))
  const reglas: Reglas = reglasFinales([...arma.reglas, ...on.flatMap((m) => m.efecto.reglas ?? []), ...a.extras], on, vigentes)
  const deOficio = ['plaga', 'frag', 'perforante'].some((t) => normal(arma.nombre).startsWith('granada') && normal(arma.nombre).includes(t) && granadero(p, yo, t))
  const toxica = !!obj?.fichas.veneno && (reglas.toxica || (deOficio && /plaga/.test(normal(arma.nombre))))
  const impactar = ajustarImpactar(arma.impactar, topeImp(p, yo, cambioImpactar(penalizaImpactar(p, yo) || vigentes.some((m) => m.efecto.rival?.impactar), on, arma.impactar) + Number(enOnda(p, yo)), arma) + a.cond.mod - (deOficio ? 1 : 0))
  const dano: [number, number] = [mejor.dano[0] + (toxica ? 1 : 0), mejor.dano[1] + (toxica ? 1 : 0)]
  const camuflaje = !!agObj?.habilidades.some((h) => /^capa de camuflaje/.test(normal(h.nombre)))
  const od: OpcionesDefensa = { salvacion: Math.max(2, Math.min(6, Math.min(agObj?.salv ?? 4, ...vigentes.map((m) => m.efecto.salv ?? 7)) - vigentes.reduce((s, m) => s + (m.efecto.salvMas ?? 0), 0))), critico: Math.min(agObj?.habilidades.some((h) => /^fortaleza repugnante/.test(normal(h.nombre))) ? 5 : 6, ...vigentes.map((m) => m.efecto.critDef ?? 6)), fijo: vigentes.reduce((s, m) => s + (m.efecto.fijo ?? 0), 0), valeDe: vigentes.find((m) => m.efecto.valeDe)?.efecto.valeDe, mejoras: vigentes.flatMap((m) => m.efecto.mejora ?? []), cobertura: a.cond.cubierto, mejorada: a.cond.mejorada || ((camuflaje || vigentes.some((m) => m.efecto.cobertura)) && a.cond.cubierto ? 'extra' : false) }
  const rd = camuflaje && agObj!.habilidades.some((h) => /^capa de camuflaje/.test(normal(h.nombre)) && /saturacion/.test(normal(h.texto))) ? { ...reglas, saturacion: false } : reglas
  const dadosDef = 3 + a.cond.defensa + vigentes.reduce((n, m) => n + (m.efecto.defensas ?? 0), 0)
  const suerte = Math.max(0, ...[...(a.ataque ?? []), ...(a.defensa ?? [])].map((d) => d.valor ?? 5)), retoques = retoquesDe(on, vigentes, dano, suerte), podrido = vigentes.some((m) => m.efecto.rival?.podrido), guardado = a.ataque && guardarAtaque(a.ataque, impactar, reglas, a.cond.ofuscado, retoques)
  // Hay defensores que copian lo que haga el rival con sus dados.
  if (vigentes.some((m) => m.efecto.copia) && a.ataque) { const fijos = a.ataque.filter((d) => d.valor === null).length; od.fijo = (od.fijo ?? 0) + Math.max(0, fijos - (a.cond.cubierto ? 1 : 0)); if (guardado!.notas.some((n) => /fallo/.test(n))) od.mejoras = [...(od.mejoras ?? []), 'fallo'] }
  if (od.mejoras?.length) od.suerte = suerte
  const reserva = guardado && reservaDefensa(rd, guardado.exitos, od, dadosDef)
  const nDef = reserva ? Math.max(0, reserva.total - reserva.guardados) : 0
  const exDef = a.defensa && reserva ? contarDefensa(a.defensa, od, reserva) : null
  // Un dado de defensa que bloquea por número quita de golpe todos los iguales.
  const espejo = vigentes.some((m) => m.efecto.espejo) && a.ataque && a.defensa ? Math.max(0, ...a.defensa.filter((d) => leer(d, od.salvacion, od.critico) !== 'fallo').map((d) => a.ataque!.filter((x) => x.valor === d.valor && leer(x, impactar, reglas.letal ?? 6) !== 'fallo').length)) : 0
  const reparto = guardado && exDef ? repartirDefensa(guardado.exitos, exDef, dano, vigentes.some((m) => m.efecto.bloqueoMejor)) : null
  if (reparto && espejo > 1) for (let k = espejo - 1; k > 0; k--) if (reparto.criticos) { reparto.criticos--; reparto.dano -= dano[1] } else if (reparto.normales) { reparto.normales--; reparto.dano -= dano[0] }
  const devasta = guardado && reglas.devastadora ? guardado.exitos.criticos * reglas.devastadora : 0
  const aguante = vigentes.reduce((s, m) => s + (m.efecto.aguante ?? 0), 0)
  const porDado = reparto ? danosPorDado(reparto, dano) : []
  const cada = vigentes.some((m) => m.efecto.cada), umbral = Math.max(3, ...vigentes.map((m) => m.efecto.umbral ?? 3)), minimo = Math.max(0, ...vigentes.map((m) => (m.efecto.aguante ? (m.efecto.minimo ?? 0) : 0))), hasta = vigentes.some((m) => m.efecto.aguanteCrit) ? 0 : (reparto?.criticos ?? 0)
  // Críticos que hacen su daño normal y normales que no hacen nada.
  if (reparto) for (let k = 0, n = vigentes.reduce((s, m) => s + (m.efecto.rebajaCritico ?? 0), 0); k < reparto.criticos && n > 0; k++, n--) porDado[k] = Math.min(porDado[k], dano[0])
  if (reparto) for (let k = reparto.criticos, n = vigentes.reduce((s, m) => s + (m.efecto.anula ?? 0), 0); k < porDado.length && n > 0; k++, n--) porDado[k] = 0
  if (reparto) for (let n = vigentes.reduce((s, m) => s + (m.efecto.anulaMayor ?? 0), 0); n > 0; n--) { const k = porDado.indexOf(Math.max(...porDado)); if (k >= 0) porDado[k] = 0 }
  const quita = (n: number) => Math.max(Math.min(n, minimo), n - aguante)
  if (aguante && cada && reparto) porDado.forEach((n, k) => { if (k >= hasta && n >= umbral) porDado[k] = quita(n) })
  else if (aguante && reparto) { const i = porDado.findIndex((n, k) => k >= hasta && n >= umbral); if (i >= 0) porDado[i] = quita(porDado[i]) }
  if (reparto && vigentes.some((m) => m.efecto.mitad)) { const i = porDado.indexOf(Math.max(...porDado)); if (porDado[i] > 0) porDado[i] = Math.max(Math.min(2, porDado[i]), Math.ceil(porDado[i] / 2)) }
  const mas = vigentes.reduce((s, m) => s + (m.efecto.sufreMas ?? 0), 0), techo = Math.min(Infinity, ...vigentes.map((m) => m.efecto.techo ?? Infinity))
  if (mas) porDado.forEach((n, k) => { if (n >= 3) porDado[k] = n + mas })
  const bruto = porDado.reduce((s, x) => s + x, 0), modo = obj ? resisteCon(p, obj, vigentes) : null
  const faltaResistir = !!modo && !a.resistencia && porDado.some((x) => x >= 3)
  return {
    on, vigentes, dadosDef, retoques, podridos: podrido ? (a.ataque ?? []).filter((d) => d.valor === 3).length : 0, sinRepetir: sinRepetirDe(p, yo, vigentes), repAta: on.reduce((s, m) => s + (m.efecto.repite ?? 0), 0), repTodo: on.some((m) => m.efecto.repiteTodo), repIguales: vigentes.some((m) => m.efecto.repiteIguales), primerGolpe: on.reduce((s, m) => s + (m.efecto.primerGolpe ?? 0), 0),
    yo, arma, ataques: mejor.ataques, obj, agObj, mias, suyas, reglas, impactar, dano, od, rd, camuflaje, guardado, reserva, nDef, exDef, reparto, devasta, porDado, bruto, modo, faltaResistir, aguante, cada, umbral,
    repDef: vigentes.reduce((s, m) => s + (m.efecto.repetirDefensa ?? 0) + (m.efecto.copia ? (a.ataque ?? []).filter((d) => d.repetido).length : 0), 0),
    total: Math.min(techo, Math.max(0, (a.resistencia ? a.resistencia.total : bruto) + devasta + a.ajuste)),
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
    if (c.sinRepetir === 'todo') repite = []
    else if (c.sinRepetir === 'unos') repite = repite.filter((k) => at[k].valor !== 1)
    if (repite.length) at = at.map((d, k) => (repite.includes(k) ? tirar(1, azar)[0] : d))
    const g = guardarAtaque(at, c.impactar, c.reglas, a.cond.ofuscado, c.retoques), r = reservaDefensa(c.rd, g.exitos, c.od, c.dadosDef)
    const e = contarDefensa(tirar(Math.max(0, r.total - r.guardados), azar), c.od, r), q = repartirDefensa(g.exitos, e, c.dano)
    let t = danosPorDado(q, c.dano).reduce((s, x) => s + (c.modo && x >= 3 ? (c.modo === 'seguro' || azar() >= (aguantaCon(c.modo) - 1) / 6 ? x - 1 : x) : x), 0)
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
  const yo = unidad(p, a.atacante), c = calcularDisparo(p, a), r = c.reglas, prim = a.primario && disco(p, unidad(p, a.primario.id))
  return p.unidades.filter((u) => !u.caida && (u.id !== yo.id || (!!r.area && p.modo === 'tablero')) && !a.hechos.includes(u.id) && u.id !== a.primario?.id && (r.area ? true : u.lado !== yo.lado)).filter((u) => {
    if (p.modo === 'mesa') return true
    const d = disco(p, u)
    return !!prim && !!d && separacion(prim, d) <= (r.area ?? r.rafaga ?? 0) && (r.area ? evaluarVision(prim, d, p.terreno, clases).visible : !vetoBlanco(p, yo, c.arma, u))
  })
}

/** Amigos que tienen encima a ese enemigo y a ningún otro. */
export const apoyosDe = (p: Partida, de: Unidad, contra: Unidad) => (p.modo === 'mesa' ? 0 : vivas(p, de.lado).filter((u) => { const a = disco(p, u), b = disco(p, contra); return u.id !== de.id && a && b && enControl(a, b, p.terreno, clases) && (enemigosEncima(p, u)?.length ?? 0) === 1 }).length)
export function calcularLucha(p: Partida, a: AsaltoLucha, i: 0 | 1) {
  const par = [unidad(p, a.atacante), unidad(p, a.blanco)], u = par[i], rival = par[1 - i], w = armaPuesta(p, u, a.armas[i]) ?? agenteDe(p, u).armas.find((x) => x.tipo === 'cuerpo') ?? armasDe(p, u).find((x) => x.tipo === 'cuerpo')!
  const todas = mejorasDe(p, u, 'combatir').filter((m) => sirve(m, w))
  // Lentos y mortíferos también vale en combate, y siempre al contraatacar.
  if (p.bandos[u.lado].ardides.includes('lentos-y-mortiferos')) todas.push({ id: 'lentos', nombre: 'Lentos y mortíferos', efecto: { en: 'combatir', reglas: ['Incesante'], condicion: i ? 'Siempre al contraatacar' : 'No se ha movido más de 3"' } })
  // Una mejora con condición empieza apagada salvo que la app vea que se cumple; siempre se puede cambiar a mano.
  const on = todas.filter((m) => !(a.quita[`${i}-${m.id}`] ?? (m.id === 'lentos' ? i === 0 && a.movido > 3 : !vale(p, m, u, rival, { papel: i ? 'contraataca' : 'combate' }))))
  const suW = armaPuesta(p, rival, a.armas[1 - i]), suyas = mejorasDe(p, rival, 'combatir').filter((m) => m.efecto.rival && (!suW || sirve(m, suW)) && !(a.quita[`${1 - i}-${m.id}`] ?? !vale(p, m, rival, u, { papel: i ? 'combate' : 'contraataca' })))
  const reglas = reglasFinales([...w.reglas, ...on.flatMap((m) => m.efecto.reglas ?? [])], on, suyas), tox = reglas.toxica && rival.fichas.veneno ? 1 : 0, mejor = conRivales(conMejoras(w, on), suyas, Number(enAura(p, u, 'menosDados'))), ayuda = a.apoyo[i] + apoyosDe(p, u, rival)
  return {
    u, w, reglas, todas, on, ayuda, suyas,
    retoques: retoquesDe(on, suyas, mejor.dano, Math.max(0, ...a.dados.flatMap((ds) => (ds ?? []).map((d) => d.valor ?? 5)))), podridos: suyas.some((m) => m.efecto.rival?.podrido) ? (a.dados[i] ?? []).filter((d) => d.valor === 3).length : 0,
    sinRepetir: sinRepetirDe(p, u, suyas), repAta: on.reduce((s, m) => s + (m.efecto.repite ?? 0), 0), repTodo: on.some((m) => m.efecto.repiteTodo),
    orden: on.map((m) => m.efecto.lucha).filter(Boolean),
    resiste: resisteCon(p, u, on),
    ataques: mejor.ataques,
    dano: [mejor.dano[0] + tox, mejor.dano[1] + tox] as [number, number],
    impactar: ajustarImpactar(w.impactar, topeImp(p, u, cambioImpactar(penalizaImpactar(p, u) || suyas.some((m) => m.efecto.rival?.impactar), on) + Number(enOnda(p, u)), w) - ayuda),
  }
}
export const ladoDe = (p: Partida, id: string): Lado => unidad(p, id).lado
export const rivalDe = (p: Partida, id: string): Lado => otro(ladoDe(p, id))
