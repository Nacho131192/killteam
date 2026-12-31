import type { Nivel } from '../motor/partida'
import type { Pesos } from './pesos'

/**
 * Los cinco niveles juegan con las mismas reglas, los mismos dados y la misma información.
 * Solo cambia cuánto miran, cuánto valoran el riesgo y si anticipan la respuesta.
 */
export interface Ajuste {
  nombre: string
  lema: string
  detalle: string
  /** Casillas que estudia por agente y orden */
  casillas: number
  /** Agentes que compara antes de elegir a quién activar */
  agentes: number
  /** Error de apreciación, de 0 a 1 */
  ruido: number
  /** Cuánto le pesa quedar expuesto */
  miedo: number
  /** Cuánto le pesan los objetivos y la misión */
  mision: number
  agresion: number
  /** Con qué frecuencia se acuerda de ardides, objetos, acciones únicas y granadas: 1 es siempre */
  usa: number
  repeticiones: boolean
  lucha: 'golpear' | 'optima'
  /** Entiende el ritmo del punto: golpear al principio, asegurar objetivos al final */
  tempo: boolean
  /** Cuánto prioriza a los enemigos que más daño pueden hacerle ahora */
  foco: number
  /** Juega en su cabeza cada plan antes de elegir: cuántos, con cuántas tiradas distintas, cuántas activaciones por delante y milisegundos como mucho */
  futuro?: { planes: number; muestras: number; activaciones: number; tope: number; /** Cuánto pesa todavía la primera impresión */ fe: number }
  /** Pesos con los que valora; si no se dicen, los aprendidos */
  pesos?: Pesos
}
export const NIVELES: Record<Nivel, Ajuste> = {
  recluta: { nombre: 'Recluta', lema: 'Fácil', detalle: 'Va de frente, calcula a ojo y casi nunca se acuerda de sus reglas.', casillas: 8, agentes: 2, ruido: 0.75, miedo: 0.15, mision: 0.5, agresion: 1.15, usa: 0.35, repeticiones: false, lucha: 'golpear', tempo: false, foco: 0 },
  veterano: { nombre: 'Veterano', lema: 'Normal', detalle: 'Busca cobertura, pelea los objetivos y usa buena parte de lo que sabe hacer su equipo.', casillas: 14, agentes: 3, ruido: 0.5, miedo: 0.55, mision: 0.85, agresion: 1, usa: 0.6, repeticiones: true, lucha: 'optima', tempo: false, foco: 0 },
  tactico: { nombre: 'Táctico', lema: 'Difícil', detalle: 'Usa todo lo que tiene cada agente, concentra el fuego y elige bien a quién activar.', casillas: 28, agentes: 6, ruido: 0.28, miedo: 0.8, mision: 1.3, agresion: 1.1, usa: 1, repeticiones: true, lucha: 'optima', tempo: true, foco: 0.3 },
  elite: { nombre: 'Élite', lema: 'Muy difícil', detalle: 'Exprime cada regla, compara a todos sus agentes, estudia cada casilla y no se equivoca al calcular.', casillas: 400, agentes: 14, ruido: 0, miedo: 0.9, mision: 1.4, agresion: 1.1, usa: 1, repeticiones: true, lucha: 'optima', tempo: true, foco: 0.8 },
  leyenda: { nombre: 'Leyenda', lema: 'Máximo desafío', detalle: 'Juega decenas de veces cada situación en su cabeza, con tus respuestas y más planes, antes de mover a nadie. Sin trampas.', casillas: 400, agentes: 14, ruido: 0, miedo: 0.9, mision: 1.4, agresion: 1.1, usa: 1, repeticiones: true, lucha: 'optima', tempo: true, foco: 0.8, futuro: { planes: 7, muestras: 8, activaciones: 3, tope: 2200, fe: 0.7 } },
}
export const ORDEN_NIVELES: Nivel[] = ['recluta', 'veterano', 'tactico', 'elite', 'leyenda']
/** El mismo nivel sin apenas pararse a pensar. Para las pruebas que solo comprueban que nada se bloquea: el camino es el mismo. */
export const ligero = (n: Nivel): Ajuste => { const a = NIVELES[n]; return a.futuro ? { ...a, casillas: 60, futuro: { ...a.futuro, planes: 3, muestras: 1, activaciones: 2, tope: 150 } } : a }
