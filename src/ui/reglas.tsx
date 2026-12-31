import { useState } from 'react'
import { explicarRegla, type Explicacion } from '../motor/glosario'
import { sonar } from '../audio/sonido'

/** Reglas de un arma como fichas: al tocarlas se explican ahí mismo, sin salir de la jugada. */
export function ReglasArma({ reglas: rs, propias }: { reglas: string[]; propias?: Explicacion[] }) {
  const [ver, setVer] = useState<string | null>(null), x = ver && explicarRegla(ver, propias)
  return (
    <span className="reglas-arma">
      {rs.map((r) => (explicarRegla(r, propias) ? <button key={r} type="button" className="regla-chip" aria-expanded={ver === r} onClick={(e) => { e.stopPropagation(); sonar('pulsar'); setVer(ver === r ? null : r) }}>{r}</button> : <span key={r}>{r}</span>))}
      {x && <span className="regla-texto" role="note"><b>{ver}.</b> {x.texto}</span>}
    </span>
  )
}
