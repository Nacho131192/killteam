import type { AsaltoDisparo, AsaltoLucha } from '../motor/asalto'
import type { Punto } from '../motor/geometria'
import type { Suceso } from '../motor/partida'
import type { Marca } from './pov3d'

/** Algo que se va a colocar en el tablero: marcadores de equipo, granadas, ardides o terreno propio. */
export interface Colocable { nombre: string; tipo: string; lado: 0 | 1; radio: number; max: number | null; desde: Punto | null; terreno?: { an: number; al: number }; unico?: boolean; antes?: Suceso[]; ayuda?: string; /** Agente que vuelve a la mesa, en lugar de un marcador */ unidad?: string; /** Por qué no vale ese punto, o null si vale. Avisa, pero la mesa decide */ pega?: (pos: Punto) => string | null; /** Sucesos de un efecto propio, en lugar de dejar solo el marcador */ hace?: (pos: Punto) => Suceso[] }
/** Lo que la persona está preparando. Todavía no ha cambiado la partida. */
export type Intencion =
  | { t: 'mover'; accion: string; ruta: Punto[] }
  | ({ t: 'apuntar'; arma: string | null; blanco: string | null } & Pick<AsaltoDisparo, 'cond' | 'activas' | 'extras' | 'manual'>)
  | ({ t: 'trabar'; blanco: string | null; armas: [string | null, string | null] } & Pick<AsaltoLucha, 'apoyo' | 'quita' | 'manual'>)
  | { t: 'colocar'; que: Colocable; punto: Punto | null }
  | { t: 'medir'; pts: Punto[] }
  | { t: 'editar'; pieza: string | null }
  | null
export interface Camara { acercar(k: number): void; vista(v: 'inclinada' | 'cenital' | 'girar'): void; desplazar(x: number, z: number): void; enfocar(id: string, /** Distancia máxima de la cámara, en pulgadas */ cerca?: number): void; enPantalla(p: Punto): { x: number; y: number }; /** Punto de vista de un agente, solo en el tablero 3D. Con null vuelve a la mesa */ puntoDeVista?(id: string | null, hacia?: string | null): void; marcar?(ms: Marca[]): void; mirarA?(id: string): void; girarVista?(dx: number, dy: number): void; optica?(k: number): void }
