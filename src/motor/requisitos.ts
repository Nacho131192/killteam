/** Condiciones de reglas, ardides y objetos que la app sabe comprobar sola. */
import type { Agente, Requisito } from '../tipos'
import { aTramo, cruzaPieza, dentro, distancia, distanciaPieza, enDescenso, enTerritorio, separacion, type Punto } from './geometria'
import { normal } from './reglasArma'
import { visionDe, type Asalto } from './asalto'
import { NEGATIVAS } from './usos'
import { agenteDe, armasDe, clases, controlDe, disco, enemigosEncima, escaneado, esLider, lesionado, listas, lpaDe, movDe, rasgo, otro, vivas, type Partida, type Unidad } from './partida'

/** Claves de una ficha: «!» excluye, «#id» es una ficha concreta y «lider», quien dirige. */
export function conClaves(a: Agente, claves?: string[]): boolean {
  if (!claves?.length) return true
  const suyas = a.palabras.map(normal)
  const una = (c: string) => (c[0] === '#' ? a.id === c.slice(1) : suyas.includes(normal(c)) || (normal(c) === 'lider' && !!a.lider))
  const cumple = (c: string) => (c[0] === '!' ? !una(c.slice(1)) : una(c)), no = claves.filter((c) => c[0] === '!'), si = claves.filter((c) => c[0] !== '!')
  return no.every(cumple) && (!si.length || si.some(cumple))
}
export interface Contexto {
  d?: number
  cubierto?: boolean
  /** Papel en el ataque en curso */
  papel?: 'dispara' | 'recibe' | 'combate' | 'contraataca'
  /** Qué contestar cuando la app no puede saberlo, como las distancias en mesa física */
  duda?: boolean
  /** Ha pasado o acaba de golpear un crítico */
  critico?: boolean
}
const DE_MESA = /^(libre|encima|cubierto|invisible|objetivo|territorio|territorio-rival|zona|lejos|cerca|solo|amigo|marca|marca-rival|junto|d|lejano|ve|visto|matriz|matriz-rival|matriz-tiro|alto|sombra|pesado|pesado-cerca|amparo|mismo-enemigo|no-me-ve|blanco-cubierto|cubierto-de-blanco|cerca-antes|oculto-lejos|controla|sermon|cerca-orador|tunel|borde|no-es-el-mas-cercano|dentro|enemigo-marca|blanco-de-otro|blanco-junto|ofuscado|visto-por|visto-de|me-ve|cerca-de|cruzado|libres|vive-libre)$/
/** Lo que ha hecho ese agente en este punto */
export const hoy = (p: Partida, u: Unidad) => (u.hoy?.punto === p.punto ? u.hoy : { punto: p.punto }) as NonNullable<Unidad['hoy']>
/** Todas las condiciones que entiende `cumpleReq`. Las fichas no pueden usar otra. */
export const CONDICIONES = new Set('acaba-de-entrar activo aguanta alto amigo amparo arma-nueva arma-ultima asalto-sin atacado bajo-tierra blanco-cubierto blanco-de-otro blanco-junto borde caidos cargo cayo-con cayo-listo cerca cerca-antes cerca-de cerca-orador clave combate combate-ultimo contraataca controla critico critico-ultimo cruzado cubierto cubierto-de-blanco cupo d dentro desde destino dispara disparo-ultimo disputados efecto elegido emboscado encima enemigo-marca escaneado estorbado ficha gambito gastado golpeo ha-matado hasta heridas herido hizo hizo-hoy hoy-no iniciativa intacto invisible junto lejano lejos lesionado libre libres listo lleva lleva-regla lpa marca marca-elegida marca-rival marcas mato-hoy matriz matriz-rival matriz-tiro me-ve mejor-ficha menos-listos menos-lpa mismo-enemigo mitad mov movio movio-punto no-es-el-mas-cercano no-me-ve objetivo oculto oculto-lejos ofuscado opcion opcion-arma opcion-rival orden-elegida pesado pesado-cerca piromortis-lpa pocos-exitos primario primera-accion primero primero-en-atacar puntos queda-critico quedan-listos quieto reaccion recibe recien-lesionado salv salv-mejor sermon sin-actuar solo solo-combate solo-hizo solo-rival sombra territorio territorio-rival tiene-exito tirado trabado tunel ultima ultimo un-listo usada usado usado-hoy usos-menos ve visto visto-de visto-por vive vive-libre zona'.split(' '))
const MOVER = ['reposicionarse', 'correr', 'cargar', 'retroceder']
/** ¿Lo tiene como blanco válido algún enemigo ahora mismo? */
export const aLaVista = (p: Partida, u: Unidad) => vivas(p, otro(u.lado)).some((e) => { const v = visionDe(p, e, u); return !!v && v.visible && !(u.orden === 'ocultar' && v.cubierto && !v.altura) })

/** Franjas entre cada dos nodos propios a 6" o menos. Quien haga de nodo también cuenta. */
let tendiendo = false
const lados = (p: Partida, l: 0 | 1): [Punto, Punto][] => {
  // Hacer de nodo no depende de estar en la Matriz. Sin este corte, cada agente preguntaría por todos los demás, y estos por él.
  if (tendiendo) return []
  tendiendo = true
  let ns: Punto[]
  try { ns = [...p.marcadores.filter((m) => m.tipo === 'nodo' && m.lado === l), ...vivas(p, l).filter((u) => u.pos && u.efectos.length && rasgo(p, u, 'nodo')).map((u) => u.pos!)] } finally { tendiendo = false }
  return ns.flatMap((a, i) => ns.slice(i + 1).filter((b) => distancia(a, b) <= 6).map((b): [Punto, Punto] => [a, b]))
}
const aSegmento = aTramo
const lucha = (a: Asalto | null) => (a?.tipo === 'lucha' ? a.lucha : null)
/** Nivel que crece con el punto; quien dirige va uno por delante. */
export const nivelPunto = (p: Partida, u: Unidad) => Math.min(4, p.punto + (esLider(p, u) ? 1 : 0))
/** Éxitos de los dados que ese agente tiene ahora en la mesa. */
const exitosDe = (p: Partida, u: Unidad) => { const a = p.asalto, i = a?.atacante === u.id ? 0 : 1, ds = !a ? null : a.tipo === 'disparo' ? (i ? null : a.ataque) : a.dados[i], w = a && armasDe(p, u).find((q) => q.id === (a.tipo === 'disparo' ? a.arma : a.armas[i])); return ds ? ds.filter((d) => d.valor === null || d.valor >= (w?.impactar ?? 4)).length : 9 }
/** El Túnel son sus marcadores, en el orden en que se pusieron, y la franja entre cada dos seguidos. */
const enTunel = (p: Partida, l: 0 | 1, q: Punto, r: number) => { const ms = p.marcadores.filter((m) => m.tipo === 'tunel' && m.lado === l); return ms.some((m, i) => distancia(q, m) - r <= 0.8 || (i > 0 && aSegmento(q, ms[i - 1], m) - r <= 0.6)) }
export const enMatriz = (p: Partida, l: 0 | 1, q: Punto, r: number) => lados(p, l).some(([a, b]) => aSegmento(q, a, b) - r <= 0.394)
const corta = (a: Punto, b: Punto, c: Punto, d: Punto) => { const g = (o: Punto, p: Punto, q: Punto) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x); return g(a, b, c) * g(a, b, d) < 0 && g(c, d, a) * g(c, d, b) < 0 }
/** El arma que ha usado en el último ataque. */
function armaUltima(p: Partida, u: Unidad) { const a = p.asalto ?? p.ultimo, id = !a ? null : a.tipo === 'disparo' ? (a.atacante === u.id ? a.arma : null) : a.armas[a.atacante === u.id ? 0 : 1]; return id ? [...armasDe(p, u), ...agenteDe(p, u).armas].find((w) => w.id === id) : undefined }
export function cumpleReq(p: Partida, u: Unidad, contra: Unidad | null, req: Requisito, x: Contexto = {}): boolean {
  if (req[0] === '!') { const r = req.slice(1), base = r.replace(/^rival-/, '').split(':')[0]; return p.modo === 'mesa' && DE_MESA.test(base) ? !!x.duda : !cumpleReq(p, u, contra, r, x) }
  if (req.startsWith('rival-')) return !!contra && cumpleReq(p, contra, u, req.slice(6), { duda: x.duda })
  const [k, a = '', b = ''] = req.split(':'), d = disco(p, u), act = p.activa?.unidad === u.id ? p.activa : null, hizo = (...xs: string[]) => !!act?.hechas.some((h) => xs.includes(h))
  if (DE_MESA.test(k) && (p.modo === 'mesa' || !d)) return !!x.duda
  const lejos = (o: Unidad) => { const e = disco(p, o); return e ? separacion(d!, e) : Infinity }
  switch (k) {
    case 'listo': return u.lista && !act
    case 'usado': return !u.lista && !act
    case 'activo': return !!act
    case 'oculto': return u.orden === 'ocultar'
    case 'trabado': return u.orden === 'trabar'
    case 'libre': return !enemigosEncima(p, u)?.length
    case 'encima': return (enemigosEncima(p, u)?.length ?? 0) >= +(a || 1)
    case 'cargo': return hizo('cargar')
    case 'movio': return hizo(...MOVER) || (!act && hoy(p, u).movido === true)
    case 'quieto': return !!act && !hizo('reposicionarse', 'cargar', 'retroceder')
    case 'sin-actuar': return !act?.hechas.length
    case 'reaccion': return !!act?.reaccion
    case 'emboscado': return !!act && act.antes === 'ocultar' && u.orden === 'trabar'
    case 'lesionado': return lesionado(p, u)
    case 'herido': return u.heridas < agenteDe(p, u).heridas
    case 'combate': case 'contraataca': case 'dispara': case 'recibe': return x.papel === k
    case 'atacado': return x.papel === 'recibe' || x.papel === 'contraataca'
    case 'critico': return !!x.critico
    case 'cubierto': return x.cubierto ?? (contra ? !!visionDe(p, contra, u)?.cubierto : !!x.duda)
    case 'invisible': return !aLaVista(p, u)
    case 'visto': return vivas(p, otro(u.lado)).some((e) => visionDe(p, e, u)?.visible)
    case 'opcion': case 'opcion-rival': { const e = p.bandos[k === 'opcion' ? u.lado : otro(u.lado)].elegidos; return !!e && [`${a}#`, `${a}#1`, `${a}#2`, a].some((c) => e[c] === b) }
    case 'opcion-arma': return !!u.opcion && normal(u.opcion).includes(a)
    case 'estorbado': return u.efectos.some((e) => (e.lpa ?? 0) < 0 || (e.mov ?? 0) < 0 || (e.l !== undefined && e.l !== u.lado)) || NEGATIVAS.some((f) => u.fichas[f])
    case 'tiene-exito': { const l = lucha(p.asalto), i = p.asalto?.atacante === u.id ? 0 : 1, n = (j: 0 | 1) => l!.bandos[j].exitos.criticos + l!.bandos[j].exitos.normales; return !!l && !l.acabada && n(i) > 0 && n((1 - i) as 0 | 1) > 0 }
    case 'golpeo': return p.asalto?.tipo === 'lucha' && p.asalto.golpe?.de === u.id
    case 'combate-ultimo': return (p.asalto ?? p.ultimo)?.tipo === 'lucha'
    case 'disparo-ultimo': return (p.asalto ?? p.ultimo)?.tipo === 'disparo'
    case 'arma-ultima': { const w = armaUltima(p, u); return !!w && new RegExp(a.replace(/\//g, '|')).test(normal(`${w.nombre} [${w.reglas.join(', ')}]`)) }
    case 'critico-ultimo': return !!(p.asalto ?? p.ultimo)?.criticos?.includes(u.id)
    case 'recien-lesionado': return !!(p.asalto ?? p.ultimo)?.lesiona?.includes(u.id)
    case 'usos-menos': return (p.activa?.usos ?? []).filter((x) => a.split('/').some((q) => x.includes(q))).length < +b
    case 'asalto-sin': return !p.asalto?.usos?.some((x) => x.includes(u.id) && a.split('/').some((q) => x.includes(q)))
    case 'usado-hoy': return !!p.bandos[u.lado].usosEquipo[`uso:${a}:${p.punto}`]
    case 'caidos': return p.unidades.filter((o) => o.lado === u.lado && o.caida).length >= +a
    case 'libres': return vivas(p, u.lado).filter((o) => o.pos && !enemigosEncima(p, o)?.length).length >= +a
    case 'vive-libre': return vivas(p, u.lado).some((o) => o.pos && conClaves(agenteDe(p, o), [a]) && !enemigosEncima(p, o)?.length)
    case 'hizo-hoy': return !!hoy(p, u).hechas?.some((h) => a.split('/').includes(h))
    case 'mato-hoy': return !!hoy(p, u).mato
    case 'cayo-listo': return !!u.hoy?.cayoListo
    case 'quedan-listos': return listas(p, 0).length + listas(p, 1).length > 0
    case 'ultima': return !!act && a.split('/').includes(act.hechas[act.hechas.length - 1])
    case 'arma-nueva': return armasDe(p, u).some((w) => new RegExp(a).test(normal(w.nombre)) && !(u.usos[w.id] ?? 0))
    case 'salv-mejor': return agenteDe(p, u).salv < +a
    case 'lpa': return lpaDe(p, u) >= +a
    case 'visto-por': return !!contra && vivas(p, u.lado).some((o) => conClaves(agenteDe(p, o), [a]) && !!visionDe(p, o, contra)?.visible)
    case 'visto-de': return vivas(p, otro(u.lado)).some((o) => conClaves(agenteDe(p, o), [a]) && !!visionDe(p, o, u)?.visible)
    case 'me-ve': return vivas(p, u.lado).some((o) => conClaves(agenteDe(p, o), [a]) && (o.id === u.id || !!visionDe(p, o, u)?.visible))
    case 'cerca-de': return vivas(p, otro(u.lado)).some((o) => conClaves(agenteDe(p, o), [a]) && lejos(o) <= +b)
    case 'cruzado': { const r = p.rastro, m = r && p.unidades.find((o) => o.id === r.unidad), R = m ? agenteDe(p, m).peana / 50.8 : 0; return !!m && m.lado !== u.lado && r!.ruta.some((q, i) => i > 0 && aTramo(d!, r!.ruta[i - 1], q) <= d!.r + R) }
    case 'solo-rival': return true
    case 'puntos': return (p.bandos[u.lado].puntos?.[a] ?? 0) >= +(b || 1)
    case 'marcas': return p.marcadores.filter((m) => m.tipo === a && m.lado === u.lado).length >= +(b || 1)
    case 'hoy-no': return !(u.usos[`uso:${a}:${p.punto}`])
    case 'usada': return p.bandos[u.lado].ardides.includes(a)
    case 'cupo': return p.bandos[u.lado].usosEquipo[`cupo:${a}`] === p.punto
    case 'orden-elegida': return !!contra && p.bandos[u.lado].elegidos?.[a] === contra.orden
    case 'intacto': return !hoy(p, u).dolido
    case 'mismo-enemigo': { const e = contra ? enemigosEncima(p, contra) : null; return !!e?.some((o) => enemigosEncima(p, u)?.some((q) => q.id === o.id)) }
    case 'pesado': return !!contra && p.terreno.some((z) => clases[z.tipo]?.clase === 'pesado' && distanciaPieza(d!, z) - d!.r <= 1 && (dentro(d!, z) || !contra.pos || cruzaPieza(contra.pos, d!, z)))
    // Terreno Pesado a 1" sin contar el que pisa, o parte de la peana bajo uno Aventajado, o un portal al lado.
    case 'sombra': return p.terreno.some((z) => clases[z.tipo]?.clase === 'pesado' && !dentro(d!, z) && distanciaPieza(d!, z) - d!.r <= 1) || p.marcadores.some((m) => m.tipo === 'portal' && m.lado === u.lado && distancia(d!, m) - d!.r <= 1)
    case 'matriz': return enMatriz(p, u.lado, d!, d!.r)
    case 'matriz-rival': { const e = contra && disco(p, contra); return !!e && enMatriz(p, u.lado, e, e.r) }
    case 'matriz-tiro': { const e = contra && disco(p, contra), blanco = x.papel === 'recibe' ? d! : e; return !!e && !!blanco && (enMatriz(p, u.lado, blanco, blanco.r) || lados(p, u.lado).some(([m, n]) => corta(d!, e, m, n))) }
    case 'marca-rival': { const e = contra && disco(p, contra); return !!e && p.marcadores.some((m) => m.tipo === a && m.lado === u.lado && distancia(e, m) - e.r <= parseFloat(b)) }
    case 'objetivo': return p.objetivos.some((o) => o.portador === u.id || distancia(d!, o) - d!.r - 0.79 <= +(a || 1))
    case 'territorio': return enTerritorio(d!, u.lado)
    case 'territorio-rival': return enTerritorio(d!, otro(u.lado))
    case 'zona': return enDescenso(d!, u.lado)
    case 'primero': return !p.unidades.some((o) => o.lado === u.lado && o.id !== u.id && hoy(p, o).activado)
    case 'ultimo': return !vivas(p, u.lado).some((o) => o.id !== u.id && o.lista)
    case 'ficha': return a[0] === '-' ? !u.fichas[a.slice(1)] : (u.fichas[a] ?? 0) >= +(b || 1)
    case 'efecto': return u.efectos.some((e) => e.id === (b ? `${a}:${b}` : a))
    case 'clave': return a === 'lider' ? esLider(p, u) : conClaves(agenteDe(p, u), a.split('/'))
    case 'heridas': return agenteDe(p, u).heridas >= +a
    case 'salv': return agenteDe(p, u).salv >= +a
    case 'mejor-ficha': return !!contra && agenteDe(p, u).heridas > agenteDe(p, contra).heridas
    case 'menos-lpa': return !!contra && agenteDe(p, u).lpa < agenteDe(p, contra).lpa
    case 'lejos': return vivas(p, otro(u.lado)).every((o) => lejos(o) > +a)
    case 'cerca': return vivas(p, otro(u.lado)).some((o) => lejos(o) <= +a)
    case 'solo': return vivas(p, u.lado).every((o) => o.id === u.id || lejos(o) > +a)
    case 'amigo': return vivas(p, u.lado).some((o) => o.id !== u.id && (a === 'lider' ? esLider(p, o) : conClaves(agenteDe(p, o), a.split('/'))) && lejos(o) <= +b)
    case 'marca': return p.marcadores.some((m) => m.tipo === a && m.lado === u.lado && distancia(d!, m) + (b.endsWith('t') ? d!.r : -d!.r) <= parseFloat(b))
    case 'elegido': return p.bandos.some((b) => b.elegidos?.[a] === u.id)
    case 'junto': { const o = p.objetivos.find((q) => p.bandos.some((v) => v.elegidos?.[a] === q.id)); return !!o && distancia(d!, o) - d!.r - 0.79 <= +b }
    case 'alto': return p.terreno.some((z) => clases[z.tipo]?.aventajado && Math.hypot(z.x - d!.x, z.y - d!.y) < Math.max(z.an, z.al) / 2)
    case 'hizo': return hizo(...a.split('/'))
    case 'mov': return a === 'ficha' ? !act || act.movido <= movDe(p, u) : !!act && act.movido <= +a
    case 'desde': return p.punto >= +a
    case 'hasta': return p.punto <= +a
    case 'iniciativa': return p.iniciativa === u.lado
    case 'tirado': return !!contra && (hoy(p, contra).tiros ?? 0) >= +(a || 1)
    case 'movio-punto': return !!hoy(p, u).movido || hizo(...MOVER)
    case 'mitad': return p.unidades.filter((o) => o.lado === u.lado && o.id !== u.id && hoy(p, o).activado).length < p.bandos[u.lado].inicial / 2
    case 'solo-combate': return enemigosEncima(p, u)?.length === 1
    case 'd': { const q = x.d ?? (contra ? lejos(contra) : Infinity); return q <= +a }
    case 'lejano': { const q = x.d ?? (contra ? lejos(contra) : 0); return q > +a }
    case 've': return !contra || !!visionDe(p, u, contra)?.visible
    case 'amparo': return p.terreno.some((z) => ['ligero', 'pesado'].includes(clases[z.tipo]?.clase) && distanciaPieza(d!, z) - d!.r <= 1)
    case 'pesado-cerca': return p.terreno.some((z) => clases[z.tipo]?.clase === 'pesado' && distanciaPieza(d!, z) - d!.r <= 1)
    case 'no-me-ve': { const v = contra && visionDe(p, u, contra); return !v || !v.visible || (contra!.orden === 'ocultar' && v.cubierto) }
    case 'blanco-cubierto': return x.papel === 'dispara' && p.asalto?.tipo === 'disparo' ? p.asalto.cond.cubierto : !!contra && !!visionDe(p, u, contra)?.cubierto
    case 'cubierto-de-blanco': return !!contra && !!visionDe(p, contra, u)?.cubierto
    case 'cerca-antes': { const de = contra && p.rastro?.unidad === contra.id ? p.rastro.ruta[0] : null; return !!de && distancia(de, d!) - d!.r - agenteDe(p, contra!).peana / 50.8 <= +a }
    case 'oculto-lejos': return u.orden === 'ocultar' && vivas(p, otro(u.lado)).every((o) => lejos(o) > +a)
    case 'escaneado': return escaneado(p, u)
    case 'controla': return p.objetivos.some((o) => controlDe(p, o) === u.lado && (o.portador === u.id || distancia(d!, o) - d!.r - 0.79 <= 1))
    case 'disputados': return p.objetivos.filter((o) => vivas(p, u.lado).some((q) => { const e = disco(p, q); return e && distancia(e, o) - e.r - 0.79 <= 1 })).length >= +a
    case 'piromortis-lpa': return !!contra && nivelPunto(p, u) >= lpaDe(p, contra)
    case 'marca-elegida': return !!u.fichas[p.bandos[u.lado].elegidos?.[a] ?? '']
    case 'un-listo': return listas(p, u.lado).length === 1
    case 'menos-listos': return listas(p, u.lado).length < listas(p, otro(u.lado)).length
    case 'gastado': return !!p.asalto?.usos?.includes(`${u.id}|${a}`)
    case 'queda-critico': { const l = lucha(p.asalto); return !!l && !!l.bandos[l.turno].exitos.criticos && (l.turno ? p.asalto!.blanco : p.asalto!.atacante) === u.id }
    case 'pocos-exitos': return exitosDe(p, u) < nivelPunto(p, u)
    case 'primera-accion': return act?.hechas.length === 1
    case 'solo-hizo': return !!act && act.hechas.every((h) => a.split('/').includes(h))
    case 'ha-matado': return !!act?.mato
    case 'primero-en-atacar': return !p.unidades.some((o) => o.lado === u.lado && o.id !== u.id && hoy(p, o).ataco)
    case 'aguanta': return u.heridas > +a
    case 'vive': return vivas(p, u.lado).some((o) => conClaves(agenteDe(p, o), [a]))
    case 'cayo-con': return p.unidades.some((o) => o.lado === u.lado && o.caida && o.fichas[a])
    case 'acaba-de-entrar': return u.entro === p.punto && !!act
    case 'bajo-tierra': return p.unidades.some((o) => o.lado === u.lado && !o.caida && o.reserva)
    case 'destino': return !!p.bandos[u.lado].destino?.length && !!p.asalto
    case 'lleva': { const w = p.asalto && armasDe(p, u).find((q) => q.id === (p.asalto!.tipo === 'disparo' ? p.asalto!.arma : p.asalto!.armas[p.asalto!.atacante === u.id ? 0 : 1])); return !!w && new RegExp(a.replace(/\//g, '|')).test(normal(w.nombre)) }
    case 'lleva-regla': return armasDe(p, u).some((w) => w.reglas.some((r) => normal(r).startsWith(a)))
    case 'sermon': return !!u.fichas.orador || vivas(p, u.lado).some((o) => o.fichas.orador && lejos(o) <= (conClaves(agenteDe(p, o), ['confesor']) ? 6 : 3))
    case 'cerca-orador': { const e = contra && disco(p, contra); return !!e && vivas(p, u.lado).some((o) => { const q = o.fichas.orador ? disco(p, o) : null; return !!q && separacion(q, e) <= (conClaves(agenteDe(p, o), ['confesor']) ? 6 : 3) }) }
    case 'tunel': return enTunel(p, u.lado, d!, d!.r)
    case 'dentro': return p.marcadores.some((m) => m.tipo === a && m.lado === otro(u.lado) && distancia(d!, m) + d!.r <= +b)
    case 'gambito': return p.bandos[u.lado].gambitos.includes(a) || u.efectos.some((e) => e.id === `g-${a}`)
    case 'primario': return p.asalto?.tipo !== 'disparo' || !p.asalto.primario || p.asalto.primario.id === contra?.id
    case 'ofuscado': return p.asalto?.tipo === 'disparo' && p.asalto.cond.ofuscado
    case 'enemigo-marca': return p.marcadores.some((m) => m.tipo === a && m.lado === u.lado && vivas(p, otro(u.lado)).some((e) => { const q = disco(p, e); return !!q && distancia(q, m) - q.r <= +b }))
    case 'blanco-de-otro': return !!contra && vivas(p, u.lado).some((o) => { const v = o.id !== u.id && visionDe(p, o, contra); return !!v && v.visible && !(contra.orden === 'ocultar' && v.cubierto) })
    case 'blanco-junto': { const e = contra && disco(p, contra); return !!e && vivas(p, u.lado).some((o) => { const q = conClaves(agenteDe(p, o), [a]) ? disco(p, o) : null; return !!q && separacion(q, e) <= +b }) }
    case 'borde': return Math.min(d!.y, 22 - d!.y, u.lado === 0 ? 30 - d!.x : d!.x) - d!.r <= +a
    case 'no-es-el-mas-cercano': return !!contra && vivas(p, u.lado).some((o) => { if (o.id === u.id) return false; const v = visionDe(p, contra, o); return !!v && v.visible && !(o.orden === 'ocultar' && (v.cubierto || v.ofuscado)) && v.distancia < (visionDe(p, contra, u)?.distancia ?? 0) })
  }
  return false
}
export const cumplen = (p: Partida, u: Unidad, contra: Unidad | null, xs: Requisito[] | undefined, x: Contexto = {}) => !xs?.length || xs.every((r) => (r.includes('|') ? r.split('|').some((q) => cumpleReq(p, u, contra, q, x)) : cumpleReq(p, u, contra, r, x)))
