import { agenteDe, type Partida, type Unidad } from '../motor/partida'
import { Medallon } from '../ui/Retrato'

export const indice = (u: Unidad) => +u.id.split('-')[1]
/** Medallón de un agente en partida, con su orden y su estado. */
export function Cara({ p, u, tam, sinOrden }: { p: Partida; u: Unidad; tam?: number; sinOrden?: boolean }) {
  const a = agenteDe(p, u), e = p.equipos[u.lado]
  return <Medallon equipo={e.id} agente={a.id} familia={e.familia} cabeza={a.cabeza} oficio={a.atributo} semilla={indice(u)} tam={tam} caida={u.caida} usado={p.fase === 'tiroteo' && !u.lista && !u.caida && p.activa?.unidad !== u.id} orden={sinOrden || u.caida ? undefined : u.orden} />
}
