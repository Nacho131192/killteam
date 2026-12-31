import { useEffect, useRef, useState } from 'react'
import type { Partida } from '../motor/partida'
import { marcador } from '../motor/partida'
import { miLado, useSesion } from '../red/sesion'
import { estiloTema } from '../ui/emblemas'

const TEXTO: Partial<Record<Partida['fase'], string>> = { iniciativa: 'Iniciativa', gambitos: 'Fase de estrategia', tiroteo: 'Fase de tiroteo', puntuacion: 'Recuento' }
/** Cambio de fase: un rótulo cruza la mesa y se va solo. No bloquea nada y se puede jugar por debajo. */
export function Telon({ p }: { p: Partida }) {
  const clave = `${p.id}/${p.punto}/${p.fase}`, antes = useRef(clave), [ver, setVer] = useState<string | null>(null)
  useEffect(() => {
    if (antes.current === clave) return
    const misma = antes.current.split('/')[0] === p.id
    antes.current = clave
    if (!misma || !TEXTO[p.fase]) { setVer(null); return }
    setVer(clave)
    const t = setTimeout(() => setVer(null), 1700)
    return () => clearTimeout(t)
  }, [clave])
  if (!ver) return null
  const l = p.fase === 'iniciativa' || p.fase === 'puntuacion' ? null : p.iniciativa, pv = ([0, 1] as const).map((x) => marcador(p, x).total)
  return <div key={ver} className="telon" role="status" style={l === null ? undefined : estiloTema(p.equipos[l].familia)}><span className="telon-hoja" aria-hidden="true" /><strong>{TEXTO[p.fase]}</strong><small>Punto {p.punto} de 4{l === null ? '' : `. Iniciativa de ${p.bandos[l].nombre}`}{pv[0] + pv[1] ? `. Marcador ${pv[0]} a ${pv[1]}` : ''}</small></div>
}
/** En una batalla a distancia, el título de la pestaña avisa cuando te toca y estás mirando otra cosa. */
export function AvisoTurno({ p }: { p: Partida }) {
  const s = useSesion(), yo = s.tipo === 'jugando' ? miLado() : null
  const toca = yo !== null && p.fase !== 'fin' && (p.ofertas?.length ? p.ofertas[0].lado === yo : ['gambitos', 'tiroteo'].includes(p.fase) ? p.turno === yo : false)
  useEffect(() => {
    if (!toca) return
    const antes = document.title, pon = () => { document.title = document.hidden ? '● Te toca · Hierro y Ceniza' : antes }
    pon(); document.addEventListener('visibilitychange', pon)
    return () => { document.removeEventListener('visibilitychange', pon); document.title = antes }
  }, [toca])
  return null
}
