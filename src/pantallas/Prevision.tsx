import type { Comparado } from '../motor/comparar'
import { cubierta } from '../motor/comparar'
import { agenteDe, type Partida, type Unidad } from '../motor/partida'
import { Icono, type NombreIcono } from '../ui/iconos'

const num = (n: number) => n.toFixed(1).replace('.', ',')
const COBERTURA: Record<NonNullable<ReturnType<typeof cubierta>>, [string, NombreIcono]> = { limpio: ['A tiro limpio', 'disparar'], ofuscado: ['Ofuscado', 'ocultar'], cubierto: ['A cubierto', 'escudo'], oculto: ['A cubierto y oculto', 'escudo'] }
/** Cobertura con icono y palabra: se distingue sin depender del color. */
export function Cobertura({ c }: { c: Comparado }) { const k = cubierta(c.v, c.u); return k && <span className="cobertura" data-c={k}><Icono n={COBERTURA[k][1]} tam={16} />{COBERTURA[k][0]}</span> }

/** Vida del blanco con la mordida del daño medio: se ve cuánto quedaría antes de gastar la acción. */
export function VidaPrevista({ p, u, medio }: { p: Partida; u: Unidad; medio: number }) {
  const max = agenteDe(p, u).heridas, queda = Math.max(0, u.heridas - medio)
  return <span className="vida prevista" role="img" aria-label={`${u.heridas} de ${max} heridas; quedaría con ${num(queda)} de media`}><i style={{ width: `${(queda / max) * 100}%` }} /><i data-muerde style={{ left: `${(queda / max) * 100}%`, width: `${((u.heridas - queda) / max) * 100}%` }} /></span>
}

/** Reparto de resultados: cada barra es una cantidad de daño y las rojas incapacitan. */
export function Reparto({ reparto, heridas }: { reparto: number[]; heridas: number }) {
  // Lo que pasa de sobra se junta en la última barra, para que quepa en cualquier pantalla.
  const tope = Math.min(heridas, Math.max(6, reparto.length - 1)), xs = Array.from({ length: tope + 1 }, (_, i) => (i < tope ? reparto[i] ?? 0 : reparto.slice(tope).reduce((s, x) => s + (x ?? 0), 0))), alto = Math.max(0.01, ...xs)
  return (
    <div className="reparto" role="img" aria-label={`Sin daño ${Math.round((reparto[0] ?? 0) * 100)} %. ${heridas} o más de daño, ${Math.round(reparto.slice(heridas).reduce((s, x) => s + (x ?? 0), 0) * 100)} %.`}>
      {xs.map((x, i) => <span key={i} data-baja={i >= heridas || undefined} data-nada={!i || undefined}><i style={{ height: `${Math.max(x ? 4 : 0, (x / alto) * 100)}%` }} /><small className="cifra">{i === tope && reparto.length - 1 > tope ? `${i}+` : i}</small></span>)}
    </div>
  )
}
