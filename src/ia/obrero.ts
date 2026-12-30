/// <reference lib="webworker" />
import type { Lado } from '../tipos'
import type { Nivel, Partida } from '../motor/partida'
import { decidir } from './decidir'
import type { Plan } from './planes'

/** La IA piensa en un hilo aparte: la mesa sigue fluida aunque estudie cientos de casillas. */
export interface Pregunta { id: number; p: Partida; lado: Lado; nivel: Nivel; plan: Plan | null }
self.onmessage = (e: MessageEvent<Pregunta>) => {
  const { id, p, lado, nivel, plan } = e.data
  try { self.postMessage({ id, d: decidir(p, lado, nivel, plan) }) } catch (x) { self.postMessage({ id, error: x instanceof Error ? x.message : String(x) }) }
}
