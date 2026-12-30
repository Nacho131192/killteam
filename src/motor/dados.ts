import type { Reglas } from './reglasArma'

export type Azar = () => number
export const d6 = (azar: Azar = Math.random) => 1 + Math.floor(azar() * 6)
export const d3 = (azar: Azar = Math.random) => Math.ceil(d6(azar) / 2)

export interface Dado {
  /** null = guardado sin tirar (Certera, cobertura) */
  valor: number | null
  repetido: boolean
}

export type Resultado = 'critico' | 'normal' | 'fallo'
export interface Exitos { criticos: number; normales: number }

export const tirar = (n: number, azar?: Azar): Dado[] =>
  Array.from({ length: Math.max(0, n) }, () => ({ valor: d6(azar), repetido: false }))

/** Dados de ataque: los de Certera se guardan sin tirar. */
export function tirarAtaque(ataques: number, reglas: Reglas, azar?: Azar): Dado[] {
  const seguros = Math.min(reglas.certera, ataques)
  return [...Array.from({ length: seguros }, () => ({ valor: null, repetido: false })), ...tirar(ataques - seguros, azar)]
}

export function leer(d: Dado, objetivo: number, critico = 6): Resultado {
  if (d.valor === null) return 'normal'
  if (d.valor === 1) return 'fallo'
  if (d.valor === 6) return 'critico'
  if (d.valor < objetivo) return 'fallo'
  return d.valor >= critico ? 'critico' : 'normal'
}

/** Impactar efectivo: entre 2+ y 6+. */
export const ajustarImpactar = (base: number, modificador: number) => Math.min(6, Math.max(2, base + modificador))

export interface PasoGuardado { exitos: Exitos; notas: string[] }

/** Aplica Castigadora, Desgarradora, Severa y ofuscación al resultado de los dados de ataque. */
export function guardarAtaque(dados: Dado[], impactar: number, reglas: Reglas, ofuscado = false): PasoGuardado {
  let criticos = 0, normales = 0, fallos = 0
  for (const d of dados) {
    const r = leer(d, impactar, reglas.letal ?? 6)
    if (r === 'critico') criticos++
    else if (r === 'normal') normales++
    else fallos++
  }
  const notas: string[] = []
  if (ofuscado) {
    // Con el blanco ofuscado los críticos se guardan como normales y no hay forma de convertirlos.
    normales += criticos
    criticos = 0
    if (normales > 0) { normales--; notas.push('Ofuscado: descarta un éxito y los críticos cuentan como normales') }
    return { exitos: { criticos, normales }, notas }
  }
  const habiaCritico = criticos > 0
  if (habiaCritico && reglas.castigadora && fallos > 0) { fallos--; normales++; notas.push('Castigadora: un fallo pasa a normal') }
  if (habiaCritico && reglas.desgarradora && normales > 0) { normales--; criticos++; notas.push('Desgarradora: un normal pasa a crítico') }
  if (!habiaCritico && reglas.severa && normales > 0) { normales--; criticos++; notas.push('Severa: un normal pasa a crítico') }
  return { exitos: { criticos, normales }, notas }
}

export interface OpcionesDefensa {
  salvacion: number
  /** Valor desde el que la defensa es crítica (6 salvo reglas) */
  critico?: number
  cobertura?: boolean
  /** Cobertura mejorada: 'extra' guarda una más, 'critica' la convierte en crítica */
  mejorada?: false | 'extra' | 'critica'
}

/** Cuántos dados de defensa se reúnen y cuántos se guardan sin tirar. */
export function reservaDefensa(reglas: Reglas, ataque: Exitos, o: OpcionesDefensa, base = 3) {
  const perfora = Math.max(reglas.penetracion, ataque.criticos > 0 ? reglas.criticosPenetracion : 0)
  const total = Math.max(0, base - perfora)
  const hay = !!o.cobertura && !reglas.saturacion
  const guardados = Math.min(total, hay ? (o.mejorada === 'extra' ? 2 : 1) : 0)
  return { total, guardados, critica: hay && o.mejorada === 'critica' && guardados > 0, perfora }
}

export function contarDefensa(dados: Dado[], o: OpcionesDefensa, cobertura: { guardados: number; critica: boolean }): Exitos {
  const e = { criticos: 0, normales: 0 }
  for (const d of dados) {
    const r = leer(d, o.salvacion, o.critico ?? 6)
    if (r === 'critico') e.criticos++
    else if (r === 'normal') e.normales++
  }
  if (cobertura.critica) { e.criticos++; e.normales += cobertura.guardados - 1 } else e.normales += cobertura.guardados
  return e
}

export interface Reparto extends Exitos {
  dano: number
  bloqueos: { criticoConCritico: number; criticoConNormales: number; normalConNormal: number; normalConCritico: number }
}

/** Reparte los bloqueos de la forma que menos daño deja pasar. */
export function repartirDefensa(ataque: Exitos, defensa: Exitos, dano: [number, number]): Reparto {
  let mejor: Reparto | null = null
  for (let cc = 0; cc <= Math.min(ataque.criticos, defensa.criticos); cc++)
    for (let cn = 0; cn <= Math.min(ataque.criticos - cc, Math.floor(defensa.normales / 2)); cn++) {
      const nc = Math.min(ataque.normales, defensa.criticos - cc)
      const nn = Math.min(ataque.normales - nc, defensa.normales - cn * 2)
      const criticos = ataque.criticos - cc - cn
      const normales = ataque.normales - nc - nn
      const total = criticos * dano[1] + normales * dano[0]
      if (!mejor || total < mejor.dano)
        mejor = { criticos, normales, dano: total, bloqueos: { criticoConCritico: cc, criticoConNormales: cn, normalConNormal: nn, normalConCritico: nc } }
    }
  return mejor!
}

/** Daño dado a dado, para aplicar reducciones como la resistencia. */
export const danosPorDado = (e: Exitos, dano: [number, number]) => [
  ...Array<number>(e.criticos).fill(dano[1]),
  ...Array<number>(e.normales).fill(dano[0]),
]

/** Reduce 1 en cada dado de 3 o más cuya tirada de resistencia sea 4+. */
export function resistir(danos: number[], modo: 'tirar' | 'seguro', azar?: Azar) {
  const tiradas: (number | null)[] = []
  const finales = danos.map((x) => {
    if (x < 3) { tiradas.push(null); return x }
    if (modo === 'seguro') { tiradas.push(null); return Math.max(2, x - 1) }
    const t = d6(azar)
    tiradas.push(t)
    return t >= 4 ? x - 1 : x
  })
  return { finales, tiradas, total: finales.reduce((a, b) => a + b, 0) }
}

/** «1 crítico y 2 normales», sin nombrar lo que no hay. */
export function contar(e: Exitos): string {
  const p = [e.criticos && `${e.criticos} ${e.criticos === 1 ? 'crítico' : 'críticos'}`, e.normales && `${e.normales} ${e.normales === 1 ? 'normal' : 'normales'}`].filter(Boolean)
  return p.length ? p.join(' y ') : 'ningún éxito'
}
