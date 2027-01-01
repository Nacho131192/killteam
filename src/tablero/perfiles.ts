/** Presupuesto gráfico de cada nivel del tablero 3D. Es solo aspecto: ninguna regla depende de él. */
export type Nivel3D = 'ultra' | 'alta' | 'media' | 'baja'

export interface Perfil {
  /** Densidad de piezas pequeñas: 0 solo volúmenes, 1 detalle medio, 2 todo */
  detalle: 0 | 1 | 2
  /** Lado del mapa de sombras; 0 sin sombras proyectadas */
  sombra: number
  /** Puntos de pantalla por píxel, como mucho */
  densidad: number
  aniso: number
  /** Suelo a 80 puntos por pulgada en lugar de 40 */
  hd: boolean
  /** Desgaste, óxido, hollín y polvo calculados en cada superficie */
  envejece: boolean
  post: boolean
  /** Oclusión ambiental en tiempo real y profundidad de campo */
  oclusion: boolean
  /** Muestras de luz por rayo en el aire: haces que el terreno recorta de verdad. 0 lo apaga */
  volumen: number
  /** Nitidez y dispersión de lente en el revelado final */
  lente: boolean
  /** Refracción real en cristales y acrílicos */
  refracta: boolean
  /** Luces de brasero que además iluminan */
  luces: boolean
  /** Nave alrededor de la mesa */
  nave: boolean
  /** Motas de ceniza en suspensión */
  motas: number
  /** Multiplica las partículas de cada impacto */
  chispas: number
}
export const PERFILES: Record<Nivel3D, Perfil> = {
  ultra: { detalle: 2, sombra: 4096, densidad: 2, aniso: 16, hd: true, envejece: true, post: true, oclusion: true, volumen: 22, lente: true, refracta: true, luces: true, nave: true, motas: 560, chispas: 1.7 },
  alta: { detalle: 2, sombra: 2048, densidad: 2, aniso: 8, hd: true, envejece: true, post: true, oclusion: false, volumen: 10, lente: true, refracta: false, luces: true, nave: true, motas: 220, chispas: 1 },
  media: { detalle: 1, sombra: 1024, densidad: 1.5, aniso: 4, hd: false, envejece: true, post: false, oclusion: false, volumen: 0, lente: false, refracta: false, luces: false, nave: false, motas: 70, chispas: 0.6 },
  baja: { detalle: 0, sombra: 0, densidad: 1, aniso: 1, hd: false, envejece: false, post: false, oclusion: false, volumen: 0, lente: false, refracta: false, luces: false, nave: false, motas: 0, chispas: 0.35 },
}
/** Capas visuales que se encienden y apagan por separado en los ajustes. */
export interface CapasVisuales { /** Esculturas de Blender en lugar de recortes. Si falta, encendidas */ minis?: boolean; standees: boolean; atmosfera: boolean; post: boolean; cine: boolean; /** Encuadra a quien ataca y a su blanco */ accion?: boolean }
