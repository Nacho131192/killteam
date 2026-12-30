import { useState } from 'react'
import reglas from '../data/reglas.json'
import { normal } from '../motor/reglasArma'
import { Escena } from '../ui/escena'

export function Compendio() {
  const [q, setQ] = useState(''), f = normal(q), va = (...t: string[]) => !f || t.some((x) => normal(x).includes(f))
  const caps = reglas.capitulos.map((c) => ({ ...c, puntos: va(c.titulo) ? c.puntos : c.puntos.filter((p) => va(p)) })).filter((c) => c.puntos.length)
  const acc = reglas.acciones.filter((a) => va(a.nombre, a.texto, a.impide)), arm = reglas.armas.filter((a) => va(a.nombre, a.texto))
  return (
    <div className="compendio">
      <label className="buscador"><span className="oculto-visual">Buscar en las reglas</span><input className="entrada" type="search" placeholder="Buscar: cobertura, Letal, reaccionar…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      {!caps.length && !acc.length && !arm.length && <p className="nota">Nada coincide con «{q}». Prueba con una sola palabra.</p>}
      {caps.length > 0 && <div className="capitulos">{caps.map((c) => <section key={c.id} className="vitela"><h3>{c.titulo}</h3><ul>{c.puntos.map((p) => <li key={p}>{p}</li>)}</ul></section>)}</div>}
      {acc.length > 0 && <section><h2>Acciones</h2><dl className="glosario">{acc.map((a) => <div key={a.id}><dt>{a.nombre} <span className="cifra">{a.pa} PA</span></dt><dd>{a.texto} <em>No puede: {a.impide.charAt(0).toLowerCase() + a.impide.slice(1)}</em></dd></div>)}</dl></section>}
      {arm.length > 0 && <section><h2>Reglas de arma</h2><dl className="glosario">{arm.map((a) => <div key={a.id}><dt>{a.nombre}</dt><dd>{a.texto}</dd></div>)}</dl></section>}
    </div>
  )
}
export function Reglas() {
  return <Escena arte="archivo" titulo="Reglas en la mesa" dato="Resumen propio para consultar en plena partida, al día con las actualizaciones de diciembre de 2026. Ante una duda fina manda el reglamento oficial." volver={{ a: '', texto: 'Portada' }}><Compendio /></Escena>
}
