/** Juega batallas de IA contra IA fuera de la app y devuelve cómo han ido. Lo usan el entrenamiento y las medidas. */
import todos from '../../src/estado/integrados'
import type { Ajuste } from '../../src/ia/niveles'
import { NIVELES } from '../../src/ia/niveles'
import { PESOS, type Pesos } from '../../src/ia/pesos'
import { simular } from '../../src/ia/simulador'
import { agenteDe, type Nivel } from '../../src/motor/partida'

export interface Encargo { semilla: number; a: string; b: string; ias: [Nivel, Nivel]; pesos: [Partial<Pesos> | null, Partial<Pesos> | null]; rapido?: boolean; cambios?: [Cambio | null, Cambio | null] }
/** `w` retoca solo algunos pesos */
export type Cambio = Partial<Ajuste> & { w?: Partial<Pesos> }
export interface Fin { pv: [number, number]; usos: [number, number]; ms: number; error?: string; usados?: [Record<string, number>, Record<string, number>]; heridas?: [number, number] }
/** Para entrenar basta con mirar menos casillas: se juega el triple y las decisiones son del mismo estilo. */
const LIGERO: Partial<Ajuste> = { casillas: 26, agentes: 6 }
export function jugar(e: Encargo): Fin {
  const eq = (id: string) => todos.find((x) => x.id === id)!, t = performance.now(), n = ([0, 1] as const).map((l) => ({ ...NIVELES[e.ias[l]], ...(e.rapido ? LIGERO : {}), ...e.cambios?.[l], ...(e.cambios?.[l]?.w ? { pesos: { ...PESOS, ...e.cambios[l]!.w } } : {}), ...(e.pesos[l] ? { pesos: { ...PESOS, ...e.pesos[l]! } } : {}) })) as [Ajuste, Ajuste]
  try { const r = simular(e.semilla, e.ias, [eq(e.a), eq(e.b)], n); return { pv: r.pv, usos: [r.porBando[0].usos ?? 0, r.porBando[1].usos ?? 0], ms: performance.now() - t, usados: r.usados, heridas: [0, 1].map((l) => r.p.unidades.filter((u) => u.lado === l && !u.caida).reduce((s, u) => s + u.heridas / agenteDe(r.p, u).heridas, 0) / r.p.bandos[l].inicial) as [number, number] } } catch (x) { return { pv: [0, 0], usos: [0, 0], ms: 0, error: `${(x as Error).message.slice(0, 260)}${/semilla/.test((x as Error).message) ? '' : (x as Error).stack!.split('\n').slice(1, 5).join(' <- ').replace(/\(?file:\S+/g, '')} [${e.a} contra ${e.b}, ${e.semilla}]` } }
}
export const equipos = todos.map((e) => e.id)
