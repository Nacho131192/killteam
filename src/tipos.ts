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
  /** Tope de usos entre todo el comando. Con `grupo`, el de cada punto se comparte con las armas del mismo grupo */
  limite?: { grupo?: string; porPunto?: number; porBatalla?: number }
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
  /** Hasta cuántos dados pueden subir con `ataques`; 4 si no se dice */
  tope?: number
  /** Suma al daño normal y al crítico */
  dano?: [number, number]
  /** Resta al primer dado normal de 3 o más */
  aguante?: number
  /** El aguante vale para todos los dados normales, no solo para el primero */
  cada?: boolean
  /** Daño desde el que cuenta el aguante; 3 si no se dice */
  umbral?: number
  repetirDefensa?: number
  /** Mejora el Impactar en tantos puntos (negativo, lo empeora) */
  impactar?: number
  /** Al defender, suma a la Salvación: 1 la mejora un punto y -1 la empeora */
  salvMas?: number
  /** Al defender, la Salvación pasa a ser esta si es mejor que la suya */
  salv?: number
  /** Al defender a cubierto, guarda un éxito más o convierte uno en crítico */
  cobertura?: 'extra'
  condicion?: string
}

/** Pulgadas de más al moverse. Sin `en`, valen para Reposicionarse, Cargar y Retroceder */
export interface Mueve { mas: number; en?: ('reposicionarse' | 'correr' | 'cargar' | 'retroceder')[] }

/**
 * Dos acciones de Disparar o de Combatir en la misma activación. Los patrones se prueban, sin tildes, contra
 * el nombre del arma seguido de sus reglas entre corchetes: «bolter» o «psiquica».
 */
export interface Doble {
  combatir?: boolean
  disparar?: {
    /** Al menos una de las dos armas tiene que cumplirlo */
    arma?: string
    /** Las dos tienen que cumplirlo */
    ambas?: string
    /** Exactamente una */
    una?: string
    /** Estas no pueden repetirse */
    distintas?: string
    /** Si las dos lo cumplen, la segunda cuesta 1 PA más */
    paExtra?: string
    sinMover?: boolean
  }
}
export interface Habilidad {
  nombre: string
  texto: string
  efecto?: Efecto
  /** Cuando la regla mejora varias cosas a la vez */
  efectos?: Efecto[]
  mueve?: Mueve | Mueve[]
  doble?: Doble
  /** Puede reaccionar con cualquier orden */
  reacciona?: boolean
  /** Punto de inflexión a partir del que vale */
  desde?: number
  /** Cambia la LPA de la ficha mientras vale */
  lpa?: number
  /** Cuenta con tanta LPA de más al decidir quién controla un marcador */
  control?: number
  /** Armas que da la regla a quien la tiene, además de las de su ficha */
  armas?: Arma[]
  /** Se activa varias veces por punto: PA como mucho en cada una y pulgadas en total. Entre todas no gasta más que su LPA */
  activaciones?: { veces: number; pa: number; mov?: number }
  /** PA que le cuestan ciertas acciones básicas, si no es lo normal */
  cuesta?: Record<string, number>
  /** Acciones básicas que no puede hacer */
  veta?: string[]
  /** En la regla Veneno: cada activación hace 1D3 en lugar de 1 */
  veneno?: '1D3'
  /** En reglas de equipo: solo para agentes con alguna de estas claves, o sin ellas si empiezan por «!» */
  claves?: string[]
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
  /** Cuántos agentes del comando pueden llevar esta opción */
  max?: number
  /** Atributos que cambian al llevarla, como la Salvación con un escudo */
  atributos?: Partial<Pick<Agente, 'mov' | 'salv' | 'heridas' | 'peana'>>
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
  /** Copias permitidas en el comando. Con 0 no se recluta: aparece durante la batalla */
  max: number
  /** Copias obligatorias */
  min?: number
  /** Puede convertirse en las fichas de `max: 0` durante la batalla */
  transforma?: boolean
  /** Selecciones que ocupa: 2 si «cuenta como dos», 0.5 si dos cuentan como una */
  plazas?: number
  /** Solo puede ir si el comando incluye también a este otro agente */
  requiere?: string
  /** La ficha oficial no trae armas: no es un fallo de lectura */
  desarmado?: boolean
  /** Grupo con tope compartido (ver Composicion.cupos) */
  cupo?: string
}

export interface Composicion {
  /** Selecciones del comando, contando las plazas de cada agente */
  total: number
  lideres: number
  /** Fichas que pasan a ser el líder si van en el comando: quien lo dirigía deja de serlo durante la batalla */
  relevo?: string[]
  /** Topes compartidos. `de` lista agentes («tirador») u opciones concretas («tirador/fusion»); sin él, cuentan los que llevan ese `cupo` */
  cupos?: { id: string; nombre: string; max: number; min?: number; de?: string[] }[]
  notas: string[]
}

export interface Ardid {
  id: string
  nombre: string
  fase: 'estrategia' | 'tiroteo'
  pm: number
  texto: string
  efecto?: Efecto
  /** Cuando la regla mejora varias cosas a la vez */
  efectos?: Efecto[]
  mueve?: Mueve | Mueve[]
}

export interface EquipoObjeto {
  id: string
  nombre: string
  texto: string
  efecto?: Efecto
  /** Cuando la regla mejora varias cosas a la vez */
  efectos?: Efecto[]
  mueve?: Mueve | Mueve[]
  armas?: Arma[]
  usos?: number
  /** Quién puede llevar sus armas: alguna de estas claves, o todos menos ellas si empiezan por «!» */
  claves?: string[]
}

export interface Gambito {
  id: string
  nombre: string
  texto: string
  efecto?: Efecto
  /** Cuando la regla mejora varias cosas a la vez */
  efectos?: Efecto[]
  mueve?: Mueve | Mueve[]
}

/** Agentes que empiezan la batalla fuera de la mesa y entran al activarse. */
export interface Reserva {
  /** Cómo lo llama el equipo: «En reserva», «Bajo tierra» */
  nombre: string
  /** Cuántos se despliegan de forma normal, como mínimo */
  enMesa: number
  /** Fichas que pueden esperar fuera; sin indicarlo, cualquiera */
  de?: string[]
  /** El tope es un tercio del comando, redondeando al alza, en lugar de `enMesa` */
  tercio?: boolean
  /** Primer punto en el que pueden entrar. Antes se les puede activar, pero solo quedan usados */
  desde?: number
  /** Marcador que se deja en el territorio propio al activarlos antes de `desde` */
  marca?: { tipo: string; nombre: string }
  /** Límites de la activación en la que entran: PA y pulgadas */
  tope?: { pa: number; mov: number }
  /** Todos los que pasen de `enMesa` tienen que esperar fuera */
  obligatoria?: boolean
  /** Cuántos pueden entrar en cada punto; los demás quedan usados */
  porPunto?: number
  /** Solo entran cuando no queda nadie listo en la mesa */
  alFinal?: boolean
  /** PA que cuesta entrar y acción básica por la que cuenta */
  pa: number
  como?: string
  /** Por dónde los hace entrar la IA: su zona de descenso o el borde de la mesa */
  entrada: 'zona' | 'borde'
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
  reserva?: Reserva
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
