import { useEffect, useMemo, useState } from 'react'
import { mirar, ROTULO, type EstadoMirada } from '../motor/mirada'
import { unidad, type Partida } from '../motor/partida'
import { pulgadas } from '../motor/proyecciones'
import type { Camara } from '../tablero/intencion'
import { estiloTema } from '../ui/emblemas'
import { Boton } from '../ui/piezas'
import { Cara } from './Cara'

const ORDEN: EstadoMirada[] = ['libre', 'parcial', 'cubierto', 'vedado', 'tapado']
const CORTO: Record<EstadoMirada, string> = { libre: 'Limpio', parcial: 'Parcial', cubierto: 'A cubierto', vedado: 'Vedado', tapado: 'Tapado' }

/**
 * Óptica del agente: lo que rodea a la cámara de punto de vista. Solo enseña lo que responde el motor de reglas; mirar no
 * gasta nada ni cambia la partida.
 */
export function Visor({ p, quien, arma, elegido, camara, onSalir }: { p: Partida; quien: string; /** Arma que se está apuntando */ arma: string | null; /** Blanco marcado en la mesa o en el panel */ elegido: string | null; camara: Camara | null; onSalir: () => void }) {
  const yo = unidad(p, quien), m = useMemo(() => mirar(p, yo, arma), [p, quien, arma]), [foco, setFoco] = useState<string | null>(null)
  const visto = m.vistos.find((x) => x.u.id === foco) ?? null
  useEffect(() => { setFoco(null) }, [quien])
  // Tocar a un enemigo, en la mesa o en la lista, lo pone en el centro.
  useEffect(() => { if (elegido && m.vistos.some((x) => x.u.id === elegido)) { setFoco(elegido); camara?.mirarA?.(elegido) } }, [elegido])
  useEffect(() => {
    camara?.marcar?.(m.vistos.map((x) => ({ id: x.u.id, estado: x.estado, titulo: x.u.nombre, detalle: `${pulgadas(Math.round(x.v.distancia * 10) / 10)} · ${CORTO[x.estado]}`, elegido: x.u.id === foco })))
    camara?.puntoDeVista?.(quien, m.vistos.some((x) => x.u.id === elegido) ? elegido : null)
  }, [m, foco, quien, camara])
  useEffect(() => () => { camara?.marcar?.([]); camara?.puntoDeVista?.(null) }, [camara])
  const pasar = (d: number) => { const xs = m.vistos; if (!xs.length) return; const n = xs[(Math.max(-1, xs.findIndex((x) => x.u.id === foco)) + d + xs.length) % xs.length] ?? xs[0]; setFoco(n.u.id); camara?.mirarA?.(n.u.id) }
  useEffect(() => { const f = (e: Event) => pasar((e as CustomEvent<number>).detail); addEventListener('visor-pasar', f); return () => removeEventListener('visor-pasar', f) })
  return (
    <div className="visor" style={estiloTema(p.equipos[yo.lado].familia)} role="group" aria-label={`Vista de ${yo.nombre}`}>
      <div className="visor-marco" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="visor-quien"><Cara p={p} u={yo} tam={44} /><p><strong>{yo.nombre}</strong><small>{m.arma ? m.arma.nombre : 'Sin arma de fuego'}</small>{m.pega && m.arma && <small className="alerta">{m.pega}</small>}</p></div>
      <Boton tono="fuerte" icono="mapa" className="visor-salir" onClick={onSalir} title="Volver a la mesa (P o Esc)">Volver a la mesa</Boton>
      <div className="visor-pie">
        <ul className="visor-cuenta" aria-label="Enemigos según la línea de visión">{ORDEN.map((e) => { const n = m.vistos.filter((x) => x.estado === e).length; return n ? <li key={e} data-e={e} title={ROTULO[e]}><b className="cifra">{n}</b> {CORTO[e]}</li> : null })}</ul>
        <div className="visor-blanco">
          <Boton icono="atras" aria-label="Enemigo anterior" onClick={() => pasar(-1)} disabled={!m.vistos.length} />
          <p role="status" data-e={visto?.estado}>{visto ? <><strong>{visto.u.nombre}</strong><span>{ROTULO[visto.estado]}, {pulgadas(Math.round(visto.v.distancia * 10) / 10)}</span><small>{visto.motivo}{visto.v.altura ? '. Le disparas desde arriba' : ''}</small></> : m.vistos.length ? <><strong>Arrastra para mirar</strong><small>Toca una marca para ver qué dice la regla</small></> : <strong>No queda nadie a quien mirar</strong>}</p>
          <Boton icono="siguiente" aria-label="Enemigo siguiente" onClick={() => pasar(1)} disabled={!m.vistos.length} />
        </div>
      </div>
      <div className="visor-optica"><Boton icono="mas" aria-label="Aumentar la óptica" onClick={() => camara?.optica?.(1.25)} /><Boton icono="menos" aria-label="Reducir la óptica" onClick={() => camara?.optica?.(0.8)} /></div>
    </div>
  )
}
