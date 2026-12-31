/**
 * Ardides y objetos con uso propio: cuándo se pueden usar, sobre quién y qué sucesos producen.
 * La mesa y la IA pasan por aquí; las fichas dicen qué hace cada uno (campo `uso`) y este archivo no conoce ningún equipo.
 */
import type { AccionUnica, Ardid, Arma, Destino, Equipo, EquipoObjeto, Habilidad, Lado, Libre, Paso, Tirada, Uso } from '../tipos'
import { armasLucha, calcularDisparo, calcularLucha, sirve, prepararDisparo, visionDe, type Asalto } from './asalto'
import { d3, d6, type Azar } from './dados'
import { distancia, distanciaPieza, enDescenso, enTablero, enTerritorio, separacion, type Punto } from './geometria'
import { especial } from './especiales'
import { normal } from './reglasArma'
import { conClaves, cumplen, type Contexto } from './requisitos'
import { agenteDe, armasDe, costeUnica, disco, esLider, idRegla, puede, enemigosEncima, limitePA, lpaDe, movDe, objetosDisponibles, otro, unidad, vivas, type EfectoVivo, type Oferta, type Partida, type Suceso, type Unidad } from './partida'

export interface Usable { id: string; nombre: string; texto: string; lado: Lado; pm: number; clase: 'ardid' | 'objeto' | 'regla' | 'accion'; fase?: Ardid['fase']; regla: Ardid | EquipoObjeto | Habilidad | AccionUnica; uso: Uso; k: number; /** Solo lo tiene esta ficha */ agente?: string; /** Lo que cuesta si es una acción */ accion?: AccionUnica; /** Clave con la que se cuentan sus usos, si la comparten varios */ cuenta?: string }
/** Todo lo que ese bando lleva y se usa en un momento concreto. */
export function usables(p: Partida, l: Lado): Usable[] {
  const b = p.bandos[l], e = p.equipos[l], k = `${l}`
  let m = listos.get(e)
  if (!m) listos.set(e, (m = {}))
  // La lista del equipo no cambia en la batalla; lo que varía es qué objetos lleva y qué agentes han ido.
  m[k] ??= usablesDe(e).map((x) => ({ ...x, lado: l }))
  const van = new Set(p.unidades.filter((u) => u.lado === l).map((u) => u.agente))
  return m[k].filter((x) => (x.clase === 'objeto' ? b.equipo.includes(x.id) : !x.agente || van.has(x.agente)))
}
const listos = new WeakMap<Equipo, Record<string, Usable[]>>(), todosDe = new WeakMap<Equipo, Usable[]>()
/** Lo que podría llegar a usar un equipo: ardides, objetos, reglas, habilidades y acciones de sus agentes. */
export function usablesDe(e: Equipo): Usable[] {
  const ya = todosDe.get(e)
  if (ya) return ya
  const de = (r: Usable['regla'], id: string, clase: Usable['clase'], pm = 0, mas: Partial<Usable> = {}): Usable[] => [...(r.uso ? [r.uso] : []), ...(r.usos2 ?? [])].map((uso, k) => ({ id, nombre: r.nombre, texto: r.texto, lado: 0 as Lado, pm, clase, fase: 'fase' in r ? r.fase : undefined, regla: r, uso, k, ...mas, ...(uso.comun ? { agente: undefined } : {}), ...(uso.comparte ? { cuenta: `*/${id.split('/').pop()}` } : {}), ...(uso.en !== 'accion' ? { accion: undefined, ...(clase === 'accion' ? { clase: 'regla' as const } : {}) } : {}) }))
  const xs = [
    ...e.ardides.flatMap((a) => de(a, a.id, 'ardid', a.pm)), ...objetosDisponibles(e).flatMap((o) => de(o, o.id, 'objeto')), ...e.reglas.flatMap((r) => de(r, idRegla(r, null), 'regla')),
    ...e.agentes.flatMap((a) => [...a.habilidades.flatMap((h) => de(h, idRegla(h, a), 'regla', 0, { agente: a.id })), ...a.acciones.flatMap((c) => de(c, idRegla(c, a), 'accion', 0, { agente: a.id, accion: c }))]),
  ]
  todosDe.set(e, xs)
  return xs
}
export const usable = (p: Partida, l: Lado, id: string, k = 0) => usables(p, l).find((x) => x.id === id && x.k === k)
export const cuantas = (p: Partida, l: Lado, clave: string) => p.bandos[l].usosEquipo[clave] ?? 0

const dan = new WeakMap<Equipo, { id: string; agente?: string; gratis?: Habilidad['gratis'] }[]>()
/** Reglas y habilidades que abaratan ardides. */
const regalan = (e: Equipo) => { let xs = dan.get(e); if (!xs) dan.set(e, (xs = [...e.reglas.map((h) => ({ h, a: null })), ...e.agentes.flatMap((a) => a.habilidades.map((h) => ({ h, a })))].filter(({ h }) => h.gratis).map(({ h, a }) => ({ id: `${idRegla(h, a)}*`, agente: a?.id, gratis: h.gratis })))); return xs }
/** Objeto que deja gratis ese ardid ahora, si lo hay. */
export function regalo(p: Partida, x: Usable, u: Unidad | null): string | null {
  const b = p.bandos[x.lado]
  return x.clase !== 'ardid' || !x.pm ? null : [...objetosDisponibles(p.equipos[x.lado]).filter((o) => o.gratis && b.equipo.includes(o.id)), ...regalan(p.equipos[x.lado]).filter((h) => !h.agente || vivas(p, x.lado).some((o) => o.agente === h.agente))].find((o) => {
    const g = o.gratis, v = g?.veces
    if (!(g?.ardid.includes(x.id) || (g?.ardid.includes('*') && x.fase === 'tiroteo')) || !(u ? cumplen(p, u, null, g.si, { duda: true }) : !g.si?.length)) return false
    const tope = g.dado ? cuantas(p, x.lado, `cupo:${o.id}`) : v?.batalla
    return !(tope !== undefined && cuantas(p, x.lado, `uso:${o.id}`) >= tope) && !(v?.punto && cuantas(p, x.lado, `uso:${o.id}:${p.punto}`) >= v.punto) && !(v?.cada && cuantas(p, x.lado, `uso:${o.id}:${x.id}`) >= v.cada)
  })?.id ?? null
}
/** Un ardid de estrategia ya pagado que actúa cuando ocurre algo: no vuelve a costar ni se gasta. */
const derivado = (x: Usable) => !!x.uso.sinCoste || (x.fase === 'estrategia' && x.uso.en !== 'gambito')
/** Nombre interno con el que queda apuntada una acción de la ficha. */
export const nombreAccion = (c: { nombre: string }) => `u-${normal(c.nombre)}`
export const costeUso = (p: Partida, x: Usable, u: Unidad | null) => (derivado(x) || regalo(p, x, u) || (x.uso.repite && p.bandos[x.lado].ardides.includes(x.id)) ? 0 : x.pm)
/** Topes, mando y requisitos. Devuelve por qué no se puede, o null. */
export function vetoUso(p: Partida, x: Usable, u: Unidad | null, contra: Unidad | null = null, ctx: Contexto = {}): string | null {
  const b = p.bandos[x.lado], v = x.uso.veces, r = x.regla, unaVez = x.clase === 'ardid' && !derivado(x) && !v?.punto && !v?.activacion && !x.uso.repite
  if (derivado(x) && x.fase === 'estrategia' && !b.ardides.includes(x.id)) return 'Antes hay que usarlo como gambito'
  if (v?.exito && x.uso.en === 'gambito' && cuantas(p, x.lado, `intento:${x.id}:${p.punto}`)) return 'Ya intentado en este punto'
  if (unaVez && b.ardides.includes(x.id)) return 'Usado'
  const cl = x.cuenta ?? x.id
  if (v?.opcion && !opcionesDe(p, x).length) return 'Agotado'
  if (v?.tantos && cuantas(p, x.lado, `uso:${x.id}:${p.punto}`) > p.punto) return 'Ya no le queda ninguno'
  if (v?.punto && cuantas(p, x.lado, `uso:${cl}:${p.punto}`) >= v.punto) return 'Usado en este punto'
  if (v?.batalla && cuantas(p, x.lado, `uso:${cl}`) >= v.batalla) return 'Agotado'
  if (u && v?.activacion && p.activa?.usos?.filter((q) => q === x.id).length! >= v.activacion) return 'Ya usado en esta activación'
  if (u && v?.agente && (u.usos[`uso:${x.id}`] ?? 0) >= v.agente) return 'Este agente ya lo ha usado'
  if (u && v?.agentePunto && (u.usos[`uso:${x.id}:${p.punto}`] ?? 0) >= v.agentePunto) return 'Este agente ya lo ha usado en el punto'
  if (b.pm < costeUso(p, x, u)) return 'Sin PM'
  if (x.uso.cuesta && (b.puntos?.[x.uso.cuesta.id] ?? 0) < x.uso.cuesta.n) return 'No le quedan puntos'
  if (x.agente && u && u.agente !== x.agente) return 'No vale para este agente'
  if (x.agente && !u && !vivas(p, x.lado).some((o) => o.agente === x.agente) && !['baja', 'pisa'].includes(x.uso.en)) return 'Quien lo tenía ha caído'
  if (x.accion && u) { const c = x.accion, id = nombreAccion(c), n = p.activa?.unidad === u.id ? p.activa.hechas.filter((h) => h === id).length : 0; if (n >= (c.veces ?? 1)) return 'Ya la ha hecho'; if (c.vecesPorPunto && (u.usos[`uso:${x.id}:${p.punto}`] ?? 0) >= c.vecesPorPunto) return 'Una vez por punto'; if (!c.cercaDeEnemigo && enemigosEncima(p, u)?.length) return 'Tiene un enemigo encima'; const y = puede(p, c.como ?? (n ? `${id}-${n}` : id), costeUnica(p, u, c)); if (!y.ok) return y.motivo ?? 'No puede' }
  // Los topes de batalla y de punto se avisan aunque falte elegir al agente.
  const punto = (x.uso.si ?? []).find((q) => /^!?(desde|hasta):/.test(q) && !cumplen(p, u ?? p.unidades.find((o) => o.lado === x.lado)!, null, [q]))
  if (punto) return /^desde:|^!hasta:/.test(punto) ? `Desde el punto ${+punto.split(':')[1] + (punto[0] === '!' ? 1 : 0)}` : `Solo hasta el punto ${punto.split(':')[1]}`
  if (u && !(u.lado === x.lado && conClaves(agenteDe(p, u), x.uso.quien) && (!r.claves || x.uso.elige || conClaves(agenteDe(p, u), r.claves)))) return 'No vale para este agente'
  if (u && x.uso.haz?.some((h) => h.gasta) && (!p.activa || p.activa.libre || p.activa.pa + x.uso.haz.reduce((s, h) => s + (h.gasta ?? 0), 0) > limitePA(p))) return 'No le quedan PA'
  if (u && !cumplen(p, u, contra, x.uso.si, { duda: true, ...ctx })) return 'No se cumplen sus condiciones'
  if (x.uso.elige && !['sitio'].includes(x.uso.elige.que) && p.modo === 'tablero' && !elegibles(p, x, u, contra).length) return x.uso.elige.que === 'enemigo' ? 'Ningún enemigo cumple' : x.uso.elige.que === 'objetivo' ? 'Ningún objetivo cumple' : 'Nadie cumple las condiciones'
  if (x.uso.tanda && !tandables(p, { lado: x.lado, id: x.id, k: x.k, quedan: 1, hechos: [] }).length) return 'Nadie cumple las condiciones'
  return null
}
/** Quién puede ser el elegido. Los objetivos se devuelven por su id. */
export function elegibles(p: Partida, x: Usable, u: Unidad | null, contra: Unidad | null = null): string[] {
  const g = x.uso.elige
  if (!g || g.que === 'sitio') return []
  if (g.que === 'objetivo') return p.objetivos.map((o) => o.id)
  const lado = g.que === 'amigo' ? x.lado : otro(x.lado), de = g.desde === 'rival' ? contra : u, d = de && disco(p, de)
  return p.unidades.filter((o) => {
    if (o.caida || o.lado !== lado || (o.id === u?.id && g.otro !== false) || !conClaves(agenteDe(p, o), g.quien) || !cumplen(p, o, contra ?? u, g.si, { duda: true })) return false
    if (x.uso.ata && p.activa?.tiro && p.activa.tiro !== o.id) return false
    if (p.modo === 'mesa') return true
    const e = disco(p, o)
    if (!e) return false
    if (de && g.rango && (!d || separacion(d, e) > g.rango)) return false
    return !g.ve || !de || !!visionDe(p, de, o)?.visible
  }).map((o) => o.id)
}

/** Por qué no se puede poner ahí el marcador de esa regla, o null. */
export function vetoSitio(p: Partida, x: Usable, u: Unidad | null, q: Punto): string | null {
  const g = x.uso.elige, m = x.uso.haz?.find((h) => h.marca)?.marca, d = { ...q, r: 0.4 }, yo = u && disco(p, u)
  if (g?.que !== 'sitio' || p.modo === 'mesa') return null
  if (!enTablero(d)) return 'Se sale del tablero'
  if (g.rango && yo && distancia(yo, q) - yo.r > g.rango) return `Tiene que quedar a ${g.rango}" o menos`
  switch (g.zona) {
    case 'zona': return enDescenso(d, x.lado) ? null : 'Tiene que quedar en tu zona de descenso'
    case 'territorio': return enTerritorio(d, x.lado) ? null : 'Tiene que quedar en tu territorio'
    case 'punto': return enDescenso(d, x.lado, 3 + 2 * p.punto + 0.8) ? null : `Como mucho a ${2 * p.punto}" de tu zona de descenso`
    case 'descenso': return enDescenso(d, x.lado, 3 + 4 * p.punto + 0.8) ? null : `Como mucho a ${4 * p.punto}" de tu zona de descenso`
    case 'lejos': return enDescenso({ ...q, r: -0.4 }, otro(x.lado), 9) ? 'Tiene que quedar a más de 6" de la zona de descenso rival' : null
    case 'cadena': { const ya = p.marcadores.filter((o) => o.tipo === m?.tipo && o.lado === x.lado).pop(); return ya && distancia(ya, q) > (m?.paso ?? 5) ? `Como mucho a ${m?.paso ?? 5}" del anterior` : null }
  }
  return null
}

/* ───────── tiradas ───────── */
/** «2D3+1», «4», «dado» (lo que ya ha salido), «mitad» (la mitad de eso, hacia arriba). */
export function tirarTirada(t: Tirada, azar: Azar | undefined, previo = 0, u?: Unidad, p?: Partida): number {
  if (t === 'dado') return previo
  if (t === 'mitad') return Math.ceil(previo / 2)
  if (t === 'punto') return Math.min(4, (p?.punto ?? 1) + (p && u && esLider(p, u) ? 1 : 0))
  if (t === 'medio-comando') return Math.ceil(vivas(p!, u!.lado).length / 2)
  if (t.startsWith('vivas:')) return vivas(p!, u!.lado).filter((o) => conClaves(agenteDe(p!, o), [t.slice(6)])).length
  const m = t.match(/^(?:(\d+)?D([36]))?([+-]?\d+)?$/)!, n = m[2] ? +(m[1] ?? 1) : 0
  let s = m[3] ? +m[3] : 0
  for (let i = 0; i < n; i++) s += m[2] === '3' ? d3(azar) : d6(azar)
  return s
}
/** Media de una tirada, para que la IA la valore. */
export const media = (t: Tirada | undefined) => { const m = (t ?? '0').match(/^(?:(\d+)?D([36]))?([+-]?\d+)?$/); return m ? (m[2] ? +(m[1] ?? 1) * (m[2] === '3' ? 2 : 3.5) : 0) + (m[3] ? +m[3] : 0) : 2 }

export interface Eleccion { /** Daño de un éxito que quedaba por resolver */ golpe?: number; u: Unidad | null; contra?: Unidad | null; elegido?: string | null; sitio?: Punto | null; opcion?: string }
/** A quiénes afecta un paso, con las posiciones de ahora mismo. */
export function afectados(p: Partida, x: Usable, h: Paso, q: Eleccion): Unidad[] {
  const a: Destino = h.a ?? 'yo', uno = (o?: Unidad | null) => (o ? [o] : [])
  if (a === 'yo') return uno(q.u)
  if (a === 'rival') return uno(q.contra)
  if (a === 'elegido') return uno(p.unidades.find((o) => o.id === q.elegido))
  if (a === 'amigos') { const d = q.u && disco(p, q.u); return vivas(p, x.lado).filter((o) => { const e = disco(p, o); return p.modo === 'mesa' ? o.id === q.u?.id : !!d && !!e && separacion(d, e) <= (h.radio ?? 1) && conClaves(agenteDe(p, o), h.claves) }) }
  if (h.marcaDe) { const m = p.marcadores.filter((o) => o.tipo === h.marcaDe && o.lado === x.lado).pop(); return !m || p.modo === 'mesa' ? [] : p.unidades.filter((o) => { const d = o.caida ? null : disco(p, o); return !!d && (h.de === 'todos' || o.lado !== x.lado) && separacion({ ...m, r: 0 }, d) <= (h.radio ?? 1) }) }
  const otroCentro = h.desde === 'elegido' ? p.unidades.find((o) => o.id === q.elegido) : h.desde === 'rival' ? q.contra : null
  const centro = otroCentro ? disco(p, otroCentro) : q.sitio ? { ...q.sitio, r: 0 } : q.elegido && p.objetivos.some((o) => o.id === q.elegido) ? { ...p.objetivos.find((o) => o.id === q.elegido)!, r: 0.79 } : q.u && disco(p, q.u)
  if (!centro || p.modo === 'mesa') return []
  return p.unidades.filter((o) => { const d = o.caida || o.id === q.u?.id || (h.menosRival && o.id === q.contra?.id) || o.id === otroCentro?.id ? null : disco(p, o); return !!d && (h.de === 'todos' || o.lado !== x.lado) && separacion(centro, d) <= (h.radio ?? 1) && conClaves(agenteDe(p, o), h.claves) && (!h.ve || !q.u || !!visionDe(p, q.u, o)?.visible) })
}
export const NEGATIVAS = ['veneno', 'escaneado', 'cruzado', 'neutron', 'inmolacion', 'empapado', 'llamarada', 'telemetrico', 'terrotoxina', 'sospecha', 'agravio', 'irradiado', 'tormento', 'fragmento']
const CADUCA = { ataque: 'ataque', dueno: 'dueno', asalto: 'ahora', ahora: 'ahora', propia: 'propia', activacion: 'activacion', punto: 'punto', partida: 'partida' } as const
/** Los sucesos de usar algo. `impide` dice si la acción del rival que lo provocó ya no ocurre. */
export function usar(p: Partida, x: Usable, q: Eleccion, azar?: Azar): { sucesos: Suceso[]; impide: boolean } {
  const vale0 = regalo(p, x, q.u), en = p.asalto && ['antes', 'guarda', 'tirada', 'dano', 'critico'].includes(x.uso.en), dura = x.uso.dura ?? (en ? 'asalto' : 'ahora')
  const hay = [...(x.regla.efecto ? [1] : []), ...(x.regla.efectos ?? [])].length || x.regla.mueve || x.regla.doble || x.regla.rasgos || x.regla.rebaja || x.regla.cuesta || x.regla.lpa || x.regla.control || x.regla.aura || x.regla.alReaccionar || x.regla.cerca
  const pone = x.uso.haz?.some((h) => h.pone), para = hay && x.uso.en !== 'gambito' && (en || !derivado(x)) && !pone && !x.uso.todos && q.u ? q.u.id : undefined
  const xs: Suceso[] = [{ t: 'usar', lado: x.lado, id: x.id, nombre: x.nombre, pm: costeUso(p, x, q.u), clase: x.clase, deriva: derivado(x) || undefined, puntos: x.uso.cuesta, gambito: x.uso.en === 'gambito' || undefined, unidad: q.u?.id, para, dura: CADUCA[dura], asalto: (en && dura === 'asalto') || undefined, vale: vale0 ?? undefined, elegido: x.uso.elige && q.elegido ? q.elegido : x.uso.opciones && q.opcion && !x.uso.haz?.some((h) => h.reelige || h.ardid || h.da) ? q.opcion : undefined, ...(x.uso.opciones && q.opcion && !x.uso.haz?.some((h) => h.reelige || h.ardid || h.da) ? { opcion: q.opcion, ...(x.k ? { k: x.k } : {}) } : {}), ...(x.cuenta ? { cuenta: x.cuenta } : {}), ...(x.uso.ata && q.elegido ? { ata: q.elegido } : {}) }]
  if (x.accion && q.u) xs.unshift({ t: 'accion', id: nombreAccion(x.accion), nombre: x.nombre, pa: costeUnica(p, q.u, x.accion), como: x.accion.como })
  const suyo = xs.findIndex((s) => s.t === 'usar')
  let previo = 0, impide = false
  const nota = (texto: string) => xs.push({ t: 'nota', lado: x.lado, tipo: 'dados', texto })
  for (const h of x.uso.haz ?? []) {
    if (h.opcion && h.opcion !== q.opcion) continue
    if (h.siPrevio !== undefined && previo < h.siPrevio) continue
    if (h.si && q.u && !cumplen(p, q.u, q.contra ?? null, h.si, { duda: true })) continue
    if (h.borra) for (const m of p.marcadores) if (m.lado === x.lado && h.borra.includes(m.tipo)) xs.push({ t: 'quitarMarcador', id: m.id })
    if (h.tira) {
      const rival = q.contra ?? p.unidades.find((o) => o.id === q.elegido), t = h.tira, menos = t.grande && q.u && rival && agenteDe(p, rival).heridas > agenteDe(p, q.u).heridas ? 1 : 0, m = t.dado.match(/^(\d+)?D([36])$/)
      const dados = t.dado === 'dado' ? [previo] : m ? Array.from({ length: Math.max(1, +(m[1] ?? 1) - menos) }, () => (m[2] === '3' ? d3(azar) : d6(azar))) : [tirarTirada(t.dado, azar)], cuenta = (cs?: string[]) => (cs && q.u ? cs.filter((c) => cumplen(p, q.u!, rival ?? null, [c], { duda: false })).length : 0), suma = dados.reduce((s, v) => s + v, 0) + cuenta(t.mas) - cuenta(t.menos), pide = t.con === 'lpa' ? (rival ? lpaDe(p, rival) : 2) + 1 : t.con === 'lpa-igual' ? (rival ? lpaDe(p, rival) : 2) : t.con === 'heridas' ? (rival ? rival.heridas : 9) + 1 : t.con === 'punto' ? p.punto + 1 : t.con === 'impactar' ? Math.min(6, ...(q.u ? armasDe(p, q.u).filter((w) => w.tipo === 'cuerpo').map((w) => w.impactar) : [])) : t.con
      previo = suma
      const ok = t.alguno ? dados.some((v) => v >= pide) : suma >= pide
      nota(`${x.nombre}: ${dados.join(' y ')}${pide > 1 ? (ok ? ', lo consigue' : ', no lo consigue') : ''}`)
      if (!ok && t.devuelve && x.pm) xs.push({ t: 'pm', lado: x.lado, cambio: x.pm, motivo: `${x.nombre} falla` })
      if (!ok) { if (x.uso.veces?.exito) xs[suyo] = { ...xs[suyo], falla: true } as Suceso; xs[suyo] = { ...xs[suyo], para: undefined } as Suceso; break }
    }
    if (h.gasta) xs.push({ t: 'gastaPA', n: h.gasta })
    if (h.especial) { const e = especial(p, x, h, q, azar); xs.push(...e.sucesos); if (!e.sigue) { if (x.uso.veces?.exito) xs[suyo] = { ...xs[suyo], falla: true } as Suceso; break } continue }
    if (h.pasa) xs.push({ t: 'ceder', lado: x.lado })
    if (h.puntos) xs.push({ t: 'puntos', lado: x.lado, id: h.puntos.id, cambio: h.puntos.n === 'punto' ? p.punto : tirarTirada(h.puntos.n, azar, previo, q.u ?? vivas(p, x.lado)[0], p), motivo: x.nombre })
    if (h.quita && !q.contra?.pos) { const m = p.marcadores.filter((o) => o.tipo === h.quita && o.lado === x.lado).pop(); if (m) xs.push({ t: 'quitarMarcador', id: m.id }) }
    if (h.quita && q.contra?.pos) { const m = p.marcadores.filter((o) => o.tipo === h.quita && o.lado === x.lado).sort((a, b) => distancia(a, q.contra!.pos!) - distancia(b, q.contra!.pos!))[0]; if (m) xs.push({ t: 'quitarMarcador', id: m.id }) }
    if (h.pm) xs.push({ t: 'pm', lado: x.lado, cambio: h.pm, motivo: x.nombre })
    if (h.impide) { impide = true }
    if (h.extra) xs.push({ t: 'retocar', cambio: { extra: h.extra } })
    if (h.iniciativa && p.tirada) { const v = [...p.tirada] as [number, number]; if (h.iniciativa === 'repite') v[x.lado] = d6(azar); else { const n = tirarTirada(h.iniciativa, azar); v[x.lado] += q.opcion === 'resta' ? -n : n } xs.push({ t: 'tirada', valores: v }) }
    if (h.sigue && q.elegido) xs.push({ t: 'siguiente', lado: x.lado, unidad: q.elegido })
    if (h.intercambia && q.u?.pos && q.elegido) { const o = unidad(p, q.elegido); if (o.pos) xs.push({ t: 'colocar', unidad: q.u.id, pos: null }, { t: 'colocar', unidad: o.id, pos: q.u.pos }, { t: 'colocar', unidad: q.u.id, pos: o.pos }) }
    if (h.cubre && p.asalto && q.elegido) xs.push(sustituir(p, p.asalto, unidad(p, q.elegido)), { t: 'nota', lado: x.lado, tipo: 'nota', texto: `${unidad(p, q.elegido).nombre} ocupa el sitio de ${q.u?.nombre ?? 'su compañero'}` })
    if (h.marca && q.sitio) xs.push({ t: 'marcador', tipo: h.marca.tipo, lado: x.lado, pos: q.sitio, ...(h.marca.cuantos ? { cuantos: h.marca.cuantos } : { unico: true }), hasta: h.marca.dura ?? 'punto', por: q.u?.id })
    if (h.reelige && q.opcion) xs.push({ t: 'elegir', lado: x.lado, id: h.reelige, elegido: q.opcion })
    if (h.ardid && q.opcion) { const o = p.equipos[x.lado].ardides.find((a) => a.id === q.opcion); if (o) xs.push({ t: 'usar', lado: x.lado, id: o.id, nombre: o.nombre, pm: o.pm, clase: 'ardid', dura: 'punto' }) }
    if (h.mira && p.asalto?.tipo === 'disparo' && q.elegido && q.contra) { const v = visionDe(p, unidad(p, q.elegido), q.contra); if (v) xs.push({ t: 'asalto', cambio: { cond: { ...p.asalto.cond, cubierto: v.cubierto, ofuscado: v.ofuscado && !v.cubierto, mejorada: false } } }) }
    if (h.acaba && p.asalto?.tipo === 'lucha' && p.asalto.lucha) xs.push({ t: 'asalto', cambio: { lucha: { ...p.asalto.lucha, acabada: true } } })
    if (h.firme && q.elegido) xs.push({ t: 'objetivo', id: q.elegido, cambio: { firme: x.lado }, texto: `${x.nombre}: en caso de empate, ese objetivo es suyo` })
    if (h.controla && q.elegido) xs.push({ t: 'objetivo', id: q.elegido, cambio: {}, texto: `${x.nombre}: tu LPA cuenta ${h.controla} más para controlar el objetivo ${p.objetivos.findIndex((o) => o.id === q.elegido) + 1}` })
    if (h.cupo) xs.push({ t: 'cupo', lado: x.lado, objeto: x.id, n: tirarTirada(h.cupo, azar) })
    if (h.nota) nota(h.nota)
    if (!(h.cura || h.dano || h.ficha || h.lpa || h.mov || h.orden || h.limpia || h.libre || h.pone || h.da || h.efecto || h.veta || h.retiene)) continue
    const quienes = afectados(p, x, h, q)
    if (!quienes.length && p.modo === 'mesa' && h.a === 'cerca') nota(`${x.nombre}: apuntad a mano a quién alcanza${h.dano ? ` (${h.dano} de daño a cada uno)` : ''}`)
    for (const o of quienes) {
      if (h.siEl && !cumplen(p, o, q.u, h.siEl)) continue
      if ((h.siFicha && !o.fichas[h.siFicha]) || (h.siOrden && o.orden !== h.siOrden)) continue
      if (h.cadaUno) { const t = tirarTirada(h.cadaUno.dado, azar), va = t + (h.cadaUno.mas ?? []).filter((c) => cumplen(p, o, q.u, [c])).length >= (h.cadaUno.con === 'lpa' ? lpaDe(p, o) + 1 : h.cadaUno.con); nota(`${x.nombre} contra ${o.nombre}: ${t}${va ? '' : ', aguanta'}`); if (!va) continue; if (t === 6 && h.cadaUno.seis) xs.push({ t: 'dano', unidad: o.id, dano: tirarTirada(h.cadaUno.seis, azar), fuente: x.nombre.toLowerCase() }) }
      if (h.retiene) xs.push({ t: 'efecto', unidad: o.id, efecto: { id: `espera:${x.id}`, nombre: x.nombre, espera: tirarTirada(h.retiene, azar, 0, q.u ?? vivas(p, x.lado)[0], p), caduca: 'punto' } })
      if (h.cura && !o.caida) xs.push({ t: 'curar', unidad: o.id, heridas: h.cura === 'golpe' ? Math.max(1, q.golpe ?? 1) : tirarTirada(h.cura, azar, previo, o, p), fuente: x.nombre.toLowerCase() })
      const veces = h.porEncima ? Math.max(1, vivas(p, x.lado).filter((m) => { const d = disco(p, m), e = disco(p, o); return d && e && separacion(d, e) <= 1 }).length) : 1
      for (let k = 0; k < veces; k++) if (h.dano && !o.caida) xs.push({ t: 'dano', unidad: o.id, dano: h.dano === 'golpe' ? (q.golpe ?? 0) : tirarTirada(h.dano, azar, previo, o, p), fuente: x.nombre.toLowerCase() })
      if (h.ficha && !o.caida && !((h.cambio ?? 1) > 0 && o.fichas[h.ficha] && h.ficha !== 'ungido' && !h.apila)) xs.push({ t: 'ficha', unidad: o.id, ficha: h.ficha, cambio: h.cambio ?? 1 })
      if ((h.lpa || h.mov) && !o.caida) xs.push({ t: 'efecto', unidad: o.id, efecto: { id: `${h.lpa && h.lpa > 0 ? 'lpa+' : 'lpa-'}${x.id}`, nombre: `${x.nombre}${h.lpa ? `: ${h.lpa > 0 ? '+' : '−'}1 LPA` : ''}`, ...(h.lpa ? { lpa: h.lpa } : {}), ...(h.mov ? { mov: tirarTirada(h.mov, azar) } : {}), caduca: x.uso.dura ? CADUCA[x.uso.dura] : (h.lpa ?? h.mov?.[0] === '-' ? -1 : 1) < 0 ? 'activacion' : 'ahora' } })
      if (h.orden && !o.caida) xs.push({ t: 'orden', unidad: o.id, orden: h.orden === 'otra' ? (o.orden === 'ocultar' ? 'trabar' : 'ocultar') : h.orden })
      if (h.limpia) { for (const e of o.efectos) if ((e.lpa ?? 0) < 0 || (e.mov ?? 0) < 0) xs.push({ t: 'quitarEfecto', unidad: o.id, id: e.id }); for (const f of NEGATIVAS) if (o.fichas[f]) xs.push({ t: 'ficha', unidad: o.id, ficha: f, cambio: -o.fichas[f] }) }
      if (h.pone) xs.push({ t: 'efecto', unidad: o.id, efecto: { id: `a:${x.id}`, nombre: `${x.nombre}${x.uso.haz!.filter((k) => k.pone).length > 1 || h.a === 'cerca' || h.a === 'amigos' ? '·' : ''}`, caduca: CADUCA[x.uso.dura ?? 'punto'], l: x.lado, ...(x.uso.dura === 'dueno' ? { por: q.u?.id } : {}) } as EfectoVivo })
      if (h.da) { for (const g of p.equipos[x.lado].gambitos?.opciones ?? []) { if (h.da === 'opcion' && o.efectos.some((e) => e.id === `g-${g.id}`)) xs.push({ t: 'quitarEfecto', unidad: o.id, id: `g-${g.id}` }); if (h.da === 'todos' || g.id === q.opcion) xs.push({ t: 'efecto', unidad: o.id, efecto: { id: `g-${g.id}`, nombre: g.nombre, caduca: 'punto' } }) } }
      if (h.efecto) xs.push({ t: 'efecto', unidad: o.id, efecto: { id: h.efecto, nombre: x.nombre, caduca: CADUCA[x.uso.dura ?? 'ahora'] } })
      if (h.veta) xs.push({ t: 'efecto', unidad: o.id, efecto: { id: `veta:${x.nombre}`, nombre: x.nombre, veta: h.veta, caduca: 'punto' } })
      if (h.libre) xs.push({ t: 'libre', unidad: o.id, libre: { ...h.libre, ...(h.libre.resto && p.activa ? { max: Math.max(1, movDe(p, o) + (h.libre.acciones.includes('cargar') ? 2 : 0) - p.activa.movido) } : {}), ...(h.libre.contra ? { contra: h.libre.contra === 'rival' ? q.contra?.id : q.elegido ?? undefined } : {}), ...(h.libre.menos ? { menos: q.contra?.id } : {}) } as Libre, nombre: x.nombre })
    }
  }
  if (x.uso.tanda) { const t = x.uso.tanda, us = vivas(p, x.lado).length; xs.push({ t: 'tanda', tanda: { lado: x.lado, id: x.id, k: x.k, quedan: t.cuantos === 'tercio' ? Math.max(1, Math.floor(us / 3)) : t.cuantos ? tirarTirada(t.cuantos, azar) : 99, hechos: [], elegido: q.elegido ?? undefined, borde: q.opcion } }) }
  // Con el combate ya abierto, la protección se suma a la de quien la gasta.
  const l = p.asalto?.tipo === 'lucha' ? p.asalto.lucha : null
  if (l && q.u && (xs[suyo] as { para?: string }).para && !l.acabada) {
    const i = q.u.id === p.asalto!.atacante ? 0 : 1, ef = [...(x.regla.efecto ? [x.regla.efecto] : []), ...(x.regla.efectos ?? [])].filter((f) => f.en === 'combatir'), b = structuredClone(l.bandos), y = b[i]
    for (const f of ef) { y.anula = (y.anula ?? 0) + (f.anula ?? 0); y.anulaMayor = (y.anulaMayor ?? 0) + (f.anulaMayor ?? 0); y.rebaja = (y.rebaja ?? 0) + (f.rebajaCritico ?? 0); if (f.aguante) { y.aguante = (y.aguante ?? 0) + f.aguante; y.cada = f.cada; y.minimo = f.minimo } }
    if (ef.length) xs.push({ t: 'asalto', cambio: { lucha: { ...l, bandos: b } } })
  }
  // Quien ya ha caído no vuelve a sufrir: se quitan los golpes que sobran.
  return { sucesos: xs, impide }
}
/** El sustituto recibe el ataque con la cobertura que tuviera el original. */
function sustituir(p: Partida, a: Asalto, e: Unidad): Suceso {
  if (a.tipo === 'lucha') { const w = armasLucha(p, e).sort((m, n) => fuerza(n) - fuerza(m))[0]; return { t: 'asalto', cambio: { blanco: e.id, armas: [a.armas[0], w.id] } } }
  const yo = unidad(p, a.atacante), w = armasDe(p, yo).find((q) => q.id === a.arma)
  return { t: 'asalto', cambio: { blanco: e.id, primario: { id: e.id, cubierto: a.cond.cubierto, ofuscado: a.cond.ofuscado }, ...(w ? { activas: prepararDisparo(p, yo, w, e).activas } : {}), cond: a.cond } }
}
const fuerza = (w: Arma) => w.ataques * (7 - w.impactar) * (w.dano[0] + w.dano[1])

/** Lo que se puede elegir al usarlo. */
export function opcionesDe(p: Partida, x: Usable): { id: string; nombre: string; texto?: string }[] {
  const o = x.uso.opciones, e = p.equipos[x.lado], b = p.bandos[x.lado]
  if (Array.isArray(o) && x.uso.veces?.opcion) return o.filter((k) => cuantas(p, x.lado, `uso:${x.id}#${k.id}`) < x.uso.veces!.opcion!)
  return !o ? [] : o === 'gambitos' ? (e.gambitos?.opciones ?? []) : o === 'ardides' ? e.ardides.filter((a) => a.fase === 'estrategia' && !b.ardides.includes(a.id) && a.pm + costeUso(p, x, null) <= b.pm && !(a.uso?.en === 'gambito' && (a.uso.elige || a.uso.tanda || a.uso.opciones))) : o
}

/* ───────── durante un ataque ───────── */
export type FaseAsalto = 'antes' | 'guarda' | 'tirada' | 'dano'
export function faseAsalto(a: Asalto): FaseAsalto { return a.tipo === 'disparo' ? (!a.ataque ? 'antes' : !a.defensa ? 'guarda' : 'dano') : !a.dados[0] ? 'antes' : !a.lucha ? 'tirada' : 'dano' }
export function papeles(p: Partida, a: Asalto, l: Lado): { u: Unidad; contra: Unidad | null; ctx: Contexto }[] {
  const at = unidad(p, a.atacante), bl = a.blanco ? unidad(p, a.blanco) : null, xs: { u: Unidad; contra: Unidad | null; ctx: Contexto }[] = []
  const v = bl && visionDe(p, at, bl), d = v?.distancia
  if (at.lado === l && bl) xs.push({ u: at, contra: bl, ctx: { papel: a.tipo === 'lucha' ? 'combate' : 'dispara', d } })
  if (bl?.lado === l) xs.push({ u: bl, contra: at, ctx: { papel: a.tipo === 'lucha' ? 'contraataca' : 'recibe', d, ...(a.tipo === 'disparo' ? { cubierto: a.cond.cubierto } : {}) } })
  return xs
}
const EN = { dispara: 'disparar', recibe: 'defender', combate: 'combatir', contraataca: 'combatir' } as const
/** Lo que puede usar ese bando en este momento del ataque. */
export function usosAsalto(p: Partida, a: Asalto, l: Lado): { x: Usable; u: Unidad; contra: Unidad | null }[] {
  const fase = faseAsalto(a), xs = usables(p, l).filter((x) => { const en = x.uso.en; return en === fase || (en === 'critico' && fase === 'dano') || (a.tipo === 'disparo' ? (en === 'tirada' && fase !== 'antes') || (en === 'guarda' && fase === 'guarda') : en === 'guarda' && fase === 'tirada') })
  if (!xs.length || !a.blanco) return []
  const critico = a.tipo === 'disparo' && fase === 'dano' ? !!calcularDisparo(p, a).reparto?.criticos : a.tipo === 'lucha' && !!a.golpe?.critico
  return papeles(p, a, l).map((q) => ({ ...q, ctx: { ...q.ctx, critico } })).flatMap(({ u, contra, ctx }) => xs.flatMap((x) => {
    const mia = ctx.papel === 'dispara', usado = !x.uso.veces?.tantos && a.usos?.some((q) => q === `${u.id}|${x.id}` || q === `-${u.id}|${x.id}`)
    // Quien dispara cierra sus dados al empezar la defensa.
    if (usado || u.caida || (a.tipo === 'disparo' && mia && fase === 'dano' && x.uso.en !== 'dano')) return []
    if (x.uso.en === 'critico' && !(a.tipo === 'lucha' && a.golpe?.de === u.id && a.golpe.critico)) return []
    if (vetoUso(p, x, u, contra, ctx)) return []
    const ef = [...(x.regla.efecto ? [x.regla.efecto] : []), ...(x.regla.efectos ?? [])]
    if (x.uso.haz?.some((h) => h.cubre)) { if (ctx.papel !== 'recibe' && ctx.papel !== 'contraataca') return []; if (a.tipo === 'disparo') { const r = calcularDisparo(p, a).reglas; if (r.area || r.rafaga) return [] } }
    else if (ef.length) {
      const arma = a.tipo === 'lucha' ? calcularLucha(p, a, u.id === a.atacante ? 0 : 1).w : armasDe(p, u).find((q) => q.id === a.arma)
      if (!ef.some((f) => f.en === EN[ctx.papel!] && (f.en === 'defender' || !arma || sirve({ id: x.id, nombre: x.nombre, efecto: f }, arma)) && (!f.si || cumplen(p, u, contra, f.si, { duda: true, ...ctx })))) return []
    }
    return [{ x, u, contra }]
  }))
}

/* ───────── ofertas: algo ha pasado y alguien puede responder ───────── */
/** Busca reglas que respondan a un suceso y las deja pendientes de decidir. */
export function ofrecer(p: Partida, en: Uso['en'], l: Lado, u: Unidad | null, contra: Unidad | null, luego?: Suceso[], golpe?: number, marca?: string): boolean {
  let hay = false
  for (const x of usables(p, l)) {
    if (x.uso.en !== en || (marca && !x.uso.haz?.some((h) => h.quita === marca))) continue
    // Una mina salta aunque quien la puso ya no esté.
    if (en === 'pisa') { if (contra && !(conClaves(agenteDe(p, contra), x.uso.quien) && !(x.uso.si?.includes('solo-rival') && contra.lado === l))) continue; (p.ofertas ??= []).push({ lado: l, id: x.id, k: x.k, contra: contra?.id }); hay = true; continue }
    if (u && x.agente && u.agente !== x.agente) continue
    const quien = u ?? vivas(p, l).filter((o) => (p.modo === 'mesa' || o.pos) && !vetoUso(p, x, o, contra)).sort((a, b) => cercania(p, a, contra) - cercania(p, b, contra))[0] ?? null
    if (!quien || vetoUso(p, x, quien, contra)) continue
    ;(p.ofertas ??= []).push({ lado: l, id: x.id, k: x.k, ...(x.uso.actor && !u ? {} : { unidad: quien.id }), ...(golpe ? { golpe } : {}), ...(contra ? { contra: contra.id } : {}), ...(luego && !hay ? { luego } : {}) })
    hay = true
  }
  return hay
}
const cercania = (p: Partida, a: Unidad, b: Unidad | null) => { const m = disco(p, a), n = b && disco(p, b); return m && n ? separacion(m, n) : 0 }
export const usableDe = (p: Partida, o: Oferta) => usable(p, o.lado, o.id, o.k)
/** Resuelve la primera oferta pendiente: la usa o la deja pasar, y sigue con lo que estuviera esperando. */
export function resolverOferta(p: Partida, si: boolean, q: Omit<Eleccion, 'u' | 'contra'> & { actor?: string } = {}, azar?: Azar): Suceso[] {
  const o = p.ofertas![0], x = usableDe(p, o), u = o.unidad ?? q.actor ? unidad(p, (o.unidad ?? q.actor)!) : null, contra = o.contra ? unidad(p, o.contra) : null, xs: Suceso[] = [{ t: 'resuelta' }]
  if (si && x) { const r = usar(p, x, { u, contra, golpe: o.golpe, ...q }, azar); xs.push(...r.sucesos.map((s) => (s.t === 'usar' ? { ...s, oferta: true } : s))); if (r.impide) { if (x.uso.en === 'activa-rival' && contra) xs.push({ t: 'anular', unidad: contra.id }); else if (contra) xs.push({ t: 'retocar', cambio: { veta: [o.luego?.[0]?.t === 'mover' ? 'retroceder' : 'mision'] } }); return xs } }
  // Hay reglas que no impiden la acción, solo la encarecen.
  if (si && x?.uso.haz?.some((h) => h.especial === 'encarece') && o.luego) {
    const [a, ...resto] = o.luego, sobra = p.activa && a.t === 'accion' && p.activa.pa + a.pa + 1 <= limitePA(p)
    return sobra ? [...xs, { t: 'prosigue', luego: [{ ...a, pa: (a as { pa: number }).pa + 1 } as Suceso, ...resto] }] : [...xs, { t: 'pm', lado: x.lado, cambio: x.pm, motivo: `${x.nombre}: no puede pagarlo` }, { t: 'retocar', cambio: { veta: ['mision', 'recoger'] } }]
  }
  return [...xs, ...(o.luego ? [{ t: 'prosigue', luego: o.luego } as Suceso] : [])]
}

/* ───────── tandas: varios agentes, una acción gratis cada uno ───────── */
export interface Tanda { lado: Lado; id: string; k: number; quedan: number; hechos: string[]; elegido?: string; borde?: string }
export function tandables(p: Partida, t: Tanda): Unidad[] {
  const x = usable(p, t.lado, t.id, t.k), g = x?.uso.tanda
  if (!g) return []
  const centro = t.elegido ? p.unidades.find((u) => u.id === t.elegido) : null, c = centro && disco(p, centro)
  return vivas(p, t.lado).filter((u) => {
    const d = disco(p, u)
    if ((p.modo === 'tablero' && !d) || t.hechos.includes(u.id) || !conClaves(agenteDe(p, u), g.quien) || !cumplen(p, u, null, g.si, { duda: true })) return false
    if (g.del && c && d && ((u.id === centro!.id && !g.conElegido) || (u.id !== centro!.id && separacion(c, d) > g.del))) return false
    return Object.entries(g.pesa ?? {}).every(([k, n]) => !conClaves(agenteDe(p, u), [k]) || n <= t.quedan)
  })
}
export const pesoTanda = (p: Partida, t: Tanda, u: Unidad) => Object.entries(usable(p, t.lado, t.id, t.k)?.uso.tanda?.pesa ?? {}).find(([k]) => conClaves(agenteDe(p, u), [k]))?.[1] ?? 1
/** Lo que se le exige al sitio donde acaba una acción gratis. */
export function pegaAcaba(p: Partida, u: Unidad, libre: Libre, q: Punto): string | null {
  const d = disco(p, u)
  if (!d) return null
  const n = { ...q, r: d.r }, enemigos = vivas(p, otro(u.lado)).map((e) => disco(p, e)!).filter(Boolean), acerca = (o: Punto) => distancia(n, o) < distancia(d, o) - 0.05, fondo = (z: Punto) => (u.lado === 0 ? 30 - z.x : z.x)
  const pega: Record<string, () => string | null> = {
    rival: () => (fondo(n) < fondo(d) - 0.05 ? null : 'Tiene que acabar más cerca de la zona rival'),
    zona: () => (enDescenso(n, u.lado, 6) ? null : 'Tiene que quedar a 3" o menos de tu zona de descenso'),
    'no-cerca': () => (enemigos.some((e) => separacion(n, e) < separacion(d, e) - 0.05) ? 'No puede acabar más cerca de ningún enemigo' : null),
    'no-zona': () => (fondo(n) < fondo(d) - 0.05 && !enDescenso(n, u.lado) ? 'No puede acabar más cerca de la zona rival' : null),
    enemigo: () => { const e = [...enemigos].sort((a, b) => distancia(a, d) - distancia(b, d))[0], o = [...p.objetivos].sort((a, b) => distancia(a, d) - distancia(b, d))[0]; return (e && acerca(e)) || (o && acerca(o)) || fondo(n) < fondo(d) - 0.05 ? null : 'Tiene que acercarse a un enemigo, a un objetivo o a la zona rival' },
    elegido: () => { const c = p.tanda?.elegido ? disco(p, unidad(p, p.tanda.elegido)) : null; return !c || acerca(c) ? null : 'Tiene que acabar más cerca del elegido' },
    sombra: () => { const v = { ...u, pos: q }; return cumplen({ ...p, unidades: p.unidades.map((o) => (o.id === u.id ? v : o)) }, v, null, ['sombra']) ? null : 'Tiene que acabar junto a terreno Pesado' },
    borde: () => (Math.min(n.y, 22 - n.y, fondo(n)) + n.r <= 6 ? null : 'Tiene que quedar entero a 6" o menos de un borde que no sea el tuyo'),
    junto: () => (Object.values(p.bandos[u.lado].elegidos ?? {}).some((id) => { const o = p.objetivos.find((k) => k.id === id); return o && distancia(n, o) - n.r - 0.79 <= 2 }) ? null : 'Tiene que acabar a 2" o menos del marcador elegido'),
    terreno: () => (p.terreno.some((z) => distanciaPieza(n, z) - n.r <= 1) ? null : 'Tiene que reaparecer a 1" o menos de un elemento de terreno'),
    discreto: () => { if (enemigos.every((e) => separacion(n, e) > 3)) return null; const v = { ...u, pos: q }; return cumplen({ ...p, unidades: p.unidades.map((o) => (o.id === u.id ? v : o)) }, v, null, ['!visto']) ? null : 'Tiene que acabar a más de 3" de todo enemigo o sin que lo vean' },
    refugio: () => { const v = { ...u, pos: q }; return cumplen({ ...p, unidades: p.unidades.map((o) => (o.id === u.id ? v : o)) }, v, null, ['invisible']) ? null : 'Ningún enemigo puede tenerlo como blanco al acabar' },
  }
  for (const k of libre.acaba ?? []) { const x = pega[k]?.(); if (x) return x }
  return null
}

/* ───────── frases para los botones ───────── */
export const MOMENTO: Record<Uso['en'], string> = {
  gambito: 'Como gambito', turno: 'En tu turno, sin nadie activo', activacion: 'En la activación de uno de los tuyos', antes: 'Se ofrece antes de tirar el ataque', guarda: 'Se ofrece antes de tirar la defensa', tirada: 'Se ofrece tras los dados', dano: 'Se ofrece al hacer daño', critico: 'Se ofrece al golpear con un crítico',
  baja: 'Se ofrece cuando cae uno de los tuyos', mata: 'Se ofrece al incapacitar a un enemigo', herido: 'Se ofrece al resultar herido', fin: 'Se ofrece al acabar una activación tuya', 'fin-rival': 'Se ofrece al acabar una activación rival', activa: 'Al activarse uno de los tuyos', 'activa-rival': 'Se ofrece al activarse un enemigo',
  'carga-rival': 'Se ofrece cuando te cargan', 'mueve-rival': 'Se ofrece cuando se mueve un enemigo', 'retrocede-rival': 'Se ofrece cuando un enemigo va a Retroceder', 'mision-rival': 'Se ofrece cuando un enemigo va a hacer una misión', combatio: 'Se ofrece al acabar de Combatir', 'combatio-rival': 'Se ofrece tras contraatacar', atacado: 'Se ofrece tras sobrevivir a un ataque', hiere: 'Al herir a un enemigo', iniciativa: 'Al tirar la iniciativa', preparacion: 'En cada preparación', revela: 'Antes de empezar', reaccion: 'Al reaccionar estando Oculto', empieza: 'Se ofrece al empezar el tiroteo', cierre: 'Se ofrece al acabar el tiroteo', retirada: 'Se ofrece cuando uno de los tuyos Retrocede', accion: 'Es una acción suya', cargo: 'Al acabar una Carga', 'baja-amigo': 'Cuando cae un compañero', 'carga-amigo': 'Cuando cargan a un compañero', ataco: 'Tras cada ataque suyo', salvado: 'Tras salvar a un compañero', pisa: 'Cuando alguien la pisa',
}
