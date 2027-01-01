/**
 * Lo que ve un agente desde su peana, para la cámara de punto de vista. No calcula nada propio: reúne lo que ya dicen
 * `visionDe`, `vetoArma`, `vetoBlanco` y `lineasTiro`, que son los que resuelven el disparo de verdad.
 */
import type { Arma } from '../tipos'
import { vetoArma, vetoBlanco, visionDe } from './asalto'
import type { Vision } from './geometria'
import { agenteDe, armasDe, disco, otro, vivas, type Partida, type Unidad } from './partida'
import { lineasTiro } from './proyecciones'

/** `libre`: blanco sin estorbos. `parcial`: se ve a medias u ofuscado. `cubierto`: a cubierto. `vedado`: se ve, pero una regla impide apuntarle. `tapado`: no se ve. */
export type EstadoMirada = 'libre' | 'parcial' | 'cubierto' | 'vedado' | 'tapado'
export interface Avistado { u: Unidad; estado: EstadoMirada; /** Se le puede disparar ahora con el arma elegida */ valido: boolean; v: Vision; /** Lo que cuenta el motor, en una frase */ motivo: string }
export interface Mirada { arma: Arma | null; /** Por qué el arma no puede disparar ahora, aunque haya blancos */ pega: string | null; vistos: Avistado[] }

/** Arma con la que se mira: la que se está apuntando o la primera de fuego que pueda disparar. */
export function armaDeMirada(p: Partida, yo: Unidad, elegida?: string | null): Arma | null {
  const ws = armasDe(p, yo).filter((w) => w.tipo === 'distancia')
  return ws.find((w) => w.id === elegida) ?? ws.find((w) => !vetoArma(p, yo, w)) ?? ws[0] ?? null
}
export function mirar(p: Partida, yo: Unidad, elegida?: string | null): Mirada {
  const arma = armaDeMirada(p, yo, elegida), vistos: Avistado[] = []
  for (const u of vivas(p, otro(yo.lado))) {
    const v = visionDe(p, yo, u)
    if (!v) continue
    const veto = arma ? vetoBlanco(p, yo, arma, u) : null, medias = lineasTiro(p, yo, u).some((l) => !l.libre)
    const estado: EstadoMirada = !v.visible ? 'tapado' : veto ? 'vedado' : v.cubierto ? 'cubierto' : v.ofuscado || medias ? 'parcial' : 'libre'
    vistos.push({ u, estado, v, valido: !!arma && v.visible && !veto, motivo: !v.visible ? v.motivos[0] ?? 'No se le ve' : veto ?? v.motivos[0] ?? (medias ? 'Un muro tapa parte de su peana' : 'Línea limpia') })
  }
  return { arma, pega: arma ? vetoArma(p, yo, arma) : 'No lleva armas de fuego', vistos: vistos.sort((a, b) => a.v.distancia - b.v.distancia) }
}
export const ROTULO: Record<EstadoMirada, string> = { libre: 'Blanco limpio', parcial: 'Parcial u ofuscado', cubierto: 'A cubierto', vedado: 'Visible, no es blanco', tapado: 'Sin línea de visión' }
/** Se puede mirar desde quien está en la mesa. */
export const puedeMirar = (p: Partida, u: Unidad | null | undefined) => !!u && !u.caida && !!disco(p, u) && p.modo === 'tablero' && !!agenteDe(p, u)
