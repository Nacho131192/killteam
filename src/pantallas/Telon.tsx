import { useEffect, useRef, useState } from 'react'
import type { Partida } from '../motor/partida'
import { estiloTema } from '../ui/emblemas'

const TEXTO: Partial<Record<Partida['fase'], string>> = { iniciativa: 'Iniciativa', gambitos: 'Fase de estrategia', tiroteo: 'Fase de tiroteo' }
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
  const l = p.fase === 'iniciativa' ? null : p.iniciativa
  return <div key={ver} className="telon" role="status" style={l === null ? undefined : estiloTema(p.equipos[l].familia)}><span className="telon-hoja" aria-hidden="true" /><strong>{TEXTO[p.fase]}</strong><small>Punto {p.punto} de 4{l === null ? '' : `. Iniciativa de ${p.bandos[l].nombre}`}</small></div>
}
