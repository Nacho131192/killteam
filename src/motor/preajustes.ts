/** Listas rápidas de cada equipo: siempre legales, con un reparto de agentes y armas distinto. */
import type { Agente, Arma, Equipo } from '../tipos'
import { listaSugerida, maximoObjetos, objetosDisponibles, type Alta, type AltaBando, type Partida, type SeleccionAgente } from './partida'
import { interpretarReglas, normal } from './reglasArma'
import { terrenoAlAzar } from './azar'
import type { Azar } from './dados'
import { comandoIA } from '../ia/decidir'
import type { Lado } from '../tipos'

export interface Preajuste { id: string; nombre: string; texto: string; agentes: SeleccionAgente[]; objetos: string[]; tactica: string }
const pegada = (w: Arma) => { const r = interpretarReglas(w.reglas); return (w.ataques * (7 - w.impactar) * (w.dano[0] * 2 + w.dano[1])) / 18 + (r.penetracion + r.criticosPenetracion) * 1.5 + ((r.area ?? 0) + (r.rafaga ?? 0)) * 1.2 - (r.alcance && r.alcance < 8 ? 1.5 : 0) }
const mejor = (a: Agente, tipo: Arma['tipo'], opcion: string | null) => { const o = a.opciones?.find((x) => x.id === opcion); return Math.max(0, ...a.armas.filter((w) => w.tipo === tipo && (!o || o.armas.includes(w.id) || !a.opciones!.some((x) => x.armas.includes(w.id)))).map(pegada)) }
/** Elige agentes por nota, respetando líder, copias, cupos y tamaño. */
function armar(e: Equipo, nota: (a: Agente, opcion: string | null) => number): SeleccionAgente[] {
  const total = e.composicion.total || Math.min(10, e.agentes.length), r: SeleccionAgente[] = []
  const opcion = (a: Agente) => (a.opciones?.length ? [...a.opciones].sort((x, y) => nota(a, y.id) - nota(a, x.id))[0].id : null), n = (a: Agente) => nota(a, opcion(a))
  const cabe = (a: Agente) => { const q = e.composicion.cupos?.find((x) => x.id === a.cupo); return r.filter((s) => s.agente === a.id).length < a.max && (!q || r.filter((s) => e.agentes.find((x) => x.id === s.agente)?.cupo === q.id).length < q.max) }
  const lider = e.agentes.filter((a) => a.lider).sort((a, b) => n(b) - n(a))[0], orden = e.agentes.filter((a) => !a.lider).sort((a, b) => n(b) - n(a))
  if (lider) r.push({ agente: lider.id, opcion: opcion(lider) })
  // Primero uno de cada, y luego se repite a los mejores: variedad sin renunciar al plan.
  for (let v = 0; v < total && r.length < total; v++) for (const a of orden) if (r.length < total && cabe(a)) r.push({ agente: a.id, opcion: opcion(a) })
  return r
}
export function preajustes(e: Equipo): Preajuste[] {
  const objetos = (en: string) => objetosDisponibles(e).map((o) => ({ id: o.id, v: (o.efecto?.en === en ? 3 : 0) + (e.equipo.some((x) => x.id === o.id) ? 1 : 0) + (o.armas ? 0.5 : 0) + (o.efecto?.en === 'defender' ? 0.8 : 0) })).sort((a, b) => b.v - a.v).slice(0, maximoObjetos).map((o) => o.id)
  const afin = (n: string) => e.arquetipos.some((a) => normal(a) === n), tactica = (...xs: string[]) => xs.find((t) => ({ muralla: 'seguridad', cabeza: 'buscar y destruir', cuna: 'infiltracion', ojos: 'reconocimiento' })[t] && afin(({ muralla: 'seguridad', cabeza: 'buscar y destruir', cuna: 'infiltracion', ojos: 'reconocimiento' } as Record<string, string>)[t])) ?? 'cuna'
  return [
    { id: 'equilibrado', nombre: 'Equilibrado', texto: 'Uno de cada especialista. Sirve para cualquier misión.', agentes: listaSugerida(e), objetos: objetos('defender'), tactica: tactica('muralla', 'ojos', 'cuna', 'cabeza') },
    { id: 'fuego', nombre: 'Línea de fuego', texto: 'Las armas a distancia que más pegan, para dominar los pasillos largos.', agentes: armar(e, (a, o) => mejor(a, 'distancia', o) + mejor(a, 'cuerpo', o) * 0.1), objetos: objetos('disparar'), tactica: tactica('muralla', 'cabeza', 'ojos', 'cuna') },
    { id: 'asalto', nombre: 'Asalto', texto: 'Los que mejor pelean de cerca, para tomar objetivos y no soltarlos.', agentes: armar(e, (a, o) => mejor(a, 'cuerpo', o) + a.mov * 0.25 + a.heridas * 0.08 + mejor(a, 'distancia', o) * 0.1), objetos: objetos('combatir'), tactica: tactica('cabeza', 'cuna', 'muralla', 'ojos') },
  ]
}
/** Otra batalla con los mismos comandos y la misma misión. Si el terreno era al azar, se baraja de nuevo. */
export function revancha(p: Partida, azar: Azar = Math.random): Alta {
  const bandos = ([0, 1] as Lado[]).map((l) => {
    const ia = p.ias?.[l], b = p.bandos[l], e = p.equipos[l]
    return { nombre: b.nombre, equipo: e, agentes: p.unidades.filter((u) => u.lado === l).map((u) => ({ agente: u.agente, opcion: u.opcion, nombre: u.nombre })), objetos: b.equipo, tactica: ia ? comandoIA(e, ia, azar).tactica : b.tactica }
  }) as [AltaBando, AltaBando]
  return { nombre: p.nombre, modo: p.modo, mapa: p.mapa === 'azar' ? 'nave' : p.mapa, terreno: p.mapa === 'azar' ? terrenoAlAzar(azar) : undefined, critica: p.critica, cerrado: p.cerrado, ias: p.ias, cuenta: p.cuenta, bandos }
}
