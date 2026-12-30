import type { Nivel } from '../motor/partida'

/**
 * Los cuatro niveles juegan con las mismas reglas, los mismos dados y la misma información.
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
  ardides: boolean
  repeticiones: boolean
  lucha: 'golpear' | 'optima'
  /** Entiende el ritmo del punto: golpear al principio, asegurar objetivos al final */
  tempo: boolean
  /** Cuánto prioriza a los enemigos que más daño pueden hacerle ahora */
  foco: number
  /** Planes a los que estudia la mejor respuesta rival */
  replica: number
}
export const NIVELES: Record<Nivel, Ajuste> = {
  recluta: { nombre: 'Recluta', lema: 'Fácil', detalle: 'Va de frente, calcula a ojo y se olvida de cubrirse.', casillas: 8, agentes: 3, ruido: 0.6, miedo: 0.15, mision: 0.5, agresion: 1.15, ardides: false, repeticiones: false, lucha: 'golpear', tempo: false, foco: 0, replica: 0 },
  veterano: { nombre: 'Veterano', lema: 'Normal', detalle: 'Busca cobertura, pelea los objetivos y usa sus ardides.', casillas: 18, agentes: 4, ruido: 0.32, miedo: 0.55, mision: 0.85, agresion: 1, ardides: true, repeticiones: true, lucha: 'optima', tempo: false, foco: 0, replica: 0 },
  tactico: { nombre: 'Táctico', lema: 'Difícil', detalle: 'Concentra el fuego, mide líneas de tiro y elige bien a quién activar.', casillas: 46, agentes: 9, ruido: 0.15, miedo: 0.8, mision: 1.3, agresion: 1.1, ardides: true, repeticiones: true, lucha: 'optima', tempo: true, foco: 0.3, replica: 0 },
  elite: { nombre: 'Élite', lema: 'Extremo', detalle: 'Estudia cada casilla y anticipa tu mejor respuesta antes de moverse.', casillas: 400, agentes: 14, ruido: 0, miedo: 0.9, mision: 1.4, agresion: 1.1, ardides: true, repeticiones: true, lucha: 'optima', tempo: true, foco: 0.8, replica: 5 },
}
export const ORDEN_NIVELES: Nivel[] = ['recluta', 'veterano', 'tactico', 'elite']
