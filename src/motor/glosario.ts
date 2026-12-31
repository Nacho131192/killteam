import reglas from '../data/reglas.json'
import type { Agente, Equipo } from '../tipos'
import { normal } from './reglasArma'

export interface Explicacion { nombre: string; texto: string }
const limpia = (s: string) => normal(s).replace(/[*¡!]/g, '').replace(/^[\d,.]+"\s*/, '').trim()
const indice = reglas.armas.map((r) => ({ clave: limpia(r.nombre).replace(/\s+x\b.*$/, ''), nombre: r.nombre, texto: r.texto })).sort((a, b) => b.clave.length - a.clave.length)
/** Dónde se explican las reglas que solo tiene un arma concreta: en la propia ficha del agente o de su equipo. */
export const propiasDe = (e: Equipo, a: Agente): Explicacion[] => [...a.habilidades, ...a.acciones, ...e.reglas]
/** Explicación resumida de una regla de arma tal como aparece en la ficha: «Penetración 1», «1" Devastadora 3»… */
export function explicarRegla(texto: string, propias: Explicacion[] = []): Explicacion | null {
  const t = limpia(texto)
  return indice.find((r) => t.startsWith(r.clave)) ?? propias.find((h) => { const n = limpia(h.nombre); return !!h.texto && (n.includes(t) || t.includes(n)) }) ?? null
}
