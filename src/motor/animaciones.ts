/** Compara dos estados y dice qué debe verse. Vale igual para jugadas propias, deshechas o llegadas de la red. */
import type { Partida } from './partida'
import type { Punto } from './geometria'
import { interpretarReglas, normal } from './reglasArma'
import { calcularDisparo } from './asalto'

export type Proyectil = 'bala' | 'laser' | 'plasma' | 'fuego' | 'explosion' | 'psi'
export type Animacion =
  | { t: 'mover'; id: string; ruta: Punto[] }
  | { t: 'dano'; id: string; n: number }
  | { t: 'curar'; id: string; n: number }
  | { t: 'caer'; id: string }
  | { t: 'orden'; id: string }
  | { t: 'activar'; id: string }
  | { t: 'disparo'; de: string; a: string; estilo: Proyectil; radio: number }
  | { t: 'golpe'; de: string; a: string }

export function estiloArma(nombre: string, reglas: string[]): Proyectil {
  const n = normal(nombre), r = interpretarReglas(reglas)
  if (/granada|frag|explosi|misil|mortero|dinamit/.test(n) || r.area) return 'explosion'
  if (/plasma/.test(n)) return 'plasma'
  if (/lanzallamas|fusion|fundid|flam|regurgit|incinera/.test(n)) return 'fuego'
  if (/laser|haz|gauss|ion/.test(n)) return 'laser'
  if (reglas.some((x) => /^psiqui/i.test(normal(x)))) return 'psi'
  return 'bala'
}
export function compararPartidas(a: Partida, b: Partida): Animacion[] {
  if (a.id !== b.id) return []
  const xs: Animacion[] = [], antes = new Map(a.unidades.map((u) => [u.id, u]))
  for (const u of b.unidades) {
    const v = antes.get(u.id)
    if (!v) continue
    if (u.pos && v.pos && (u.pos.x !== v.pos.x || u.pos.y !== v.pos.y)) {
      const r = b.rastro !== a.rastro && b.rastro?.unidad === u.id ? b.rastro.ruta : null
      xs.push({ t: 'mover', id: u.id, ruta: r && b.rev > a.rev ? r : [v.pos, u.pos] })
    }
    if (u.heridas < v.heridas) xs.push({ t: 'dano', id: u.id, n: v.heridas - u.heridas })
    if (u.heridas > v.heridas) xs.push({ t: 'curar', id: u.id, n: u.heridas - v.heridas })
    if (u.caida && !v.caida) xs.push({ t: 'caer', id: u.id })
    if (u.orden !== v.orden) xs.push({ t: 'orden', id: u.id })
  }
  if (b.activa && b.activa.unidad !== a.activa?.unidad) xs.push({ t: 'activar', id: b.activa.unidad })
  const x = b.asalto, y = a.asalto
  if (x?.tipo === 'disparo' && x.ataque && x.blanco && !(y?.tipo === 'disparo' && y.ataque && y.blanco === x.blanco)) {
    const c = calcularDisparo(b, x), r = interpretarReglas(c.arma.reglas)
    xs.unshift({ t: 'disparo', de: x.atacante, a: x.blanco, estilo: estiloArma(c.arma.nombre, c.arma.reglas), radio: r.area ?? r.rafaga ?? 0 })
  }
  if (x?.tipo === 'lucha' && x.lucha && y?.tipo === 'lucha' && y.lucha && x.cronica.length > y.cronica.length && y.lucha.bandos.some((l, i) => x.lucha!.bandos[i].heridas < l.heridas)) {
    const de = y.lucha.turno === 0 ? x.atacante : x.blanco
    xs.unshift({ t: 'golpe', de, a: de === x.atacante ? x.blanco : x.atacante })
  }
  return xs
}
