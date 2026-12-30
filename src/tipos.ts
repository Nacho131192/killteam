/** Modelo de datos compartido por la base de datos, el importador y el motor. */

export type Orden = 'ocultar' | 'trabar'
export type Lado = 0 | 1

export interface Arma {
  id: string
  nombre: string
  tipo: 'distancia' | 'cuerpo'
  ataques: number
  impactar: number
  dano: [number, number]
  /** Reglas tal y como se leen en mesa: "Alcance 8\"", "Letal 5+"… Las interpreta motor/reglasArma.ts */
  reglas: string[]
}

/**
 * Efecto automatizable. El asistente de tiradas lo ofrece como interruptor;
 * si `condicion` está vacío se activa solo.
 */
export interface Efecto {
  en: 'disparar' | 'combatir' | 'defender'
  /** Expresión regular (sin distinguir mayúsculas) que debe cumplir el nombre del arma */
  arma?: string
  tipo?: 'distancia' | 'cuerpo'
  reglas?: string[]
  ataques?: number
  /** Resta al primer dado normal de 3 o más */
  aguante?: number
  repetirDefensa?: number
  condicion?: string
}

export interface Habilidad {
  nombre: string
  texto: string
  efecto?: Efecto
}

export interface AccionUnica {
  nombre: string
  pa: number
  texto: string
  /** Cuenta como esta acción básica a efectos de restricciones */
  como?: string
  veces?: number
  vecesPorPunto?: number
  cercaDeEnemigo?: boolean
}

export interface OpcionArmas {
  id: string
  nombre: string
  armas: string[]
}

export type Cabeza = 'casco' | 'mascara' | 'yelmo' | 'capucha' | 'bestia' | 'cresta' | 'automata' | 'enjambre'
export type Atributo =
  | 'mando' | 'medico' | 'bomba' | 'mira' | 'fuego' | 'ojo' | 'voz' | 'estandarte' | 'hoja' | 'arcano' | 'escudo' | 'garra' | 'engranaje' | 'fusil'

export interface Agente {
  id: string
  nombre: string
  lider?: boolean
  lpa: number
  mov: number
  salv: number
  heridas: number
  /** Diámetro de peana en milímetros */
  peana: number
  cabeza: Cabeza
  atributo: Atributo
  palabras: string[]
  armas: Arma[]
  opciones?: OpcionArmas[]
  habilidades: Habilidad[]
  acciones: AccionUnica[]
  /** Copias permitidas en el comando */
  max: number
  /** Grupo con tope compartido (ver Composicion.cupos) */
  cupo?: string
}

export interface Composicion {
  total: number
  lideres: number
  cupos?: { id: string; nombre: string; max: number }[]
  notas: string[]
}

export interface Ardid {
  id: string
  nombre: string
  fase: 'estrategia' | 'tiroteo'
  pm: number
  texto: string
  efecto?: Efecto
}

export interface EquipoObjeto {
  id: string
  nombre: string
  texto: string
  efecto?: Efecto
  armas?: Arma[]
  usos?: number
}

export interface Gambito {
  id: string
  nombre: string
  texto: string
  efecto?: Efecto
}

export interface Equipo {
  /** Versión del formato; ver motor/versiones.ts */
  schemaVersion?: number
  id: string
  nombre: string
  familia: string
  emblema: string
  arquetipos: string[]
  actualizado: string
  /** integrado = en el código; importado = leído de un PDF en este navegador; propio = creado o importado en JSON */
  origen: 'integrado' | 'importado' | 'propio'
  composicion: Composicion
  reglas: Habilidad[]
  /** Gambitos estratégicos propios, de los que se elige uno por punto de inflexión */
  gambitos?: { nombre: string; opciones: Gambito[] }
  agentes: Agente[]
  ardides: Ardid[]
  equipo: EquipoObjeto[]
  avisos?: string[]
}

export interface FichaCatalogo {
  id: string
  nombre: string
  familia: string
  emblema: string
  actualizado: string
  pdf: string
}
