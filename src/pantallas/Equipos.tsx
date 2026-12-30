import { useMemo, useState } from 'react'
import temas from '../data/temas.json'
import { catalogo, useEquipos } from '../estado/equipos'
import { ir } from '../estado/ruta'
import { normal } from '../motor/reglasArma'
import { Emblema, estiloTema } from '../ui/emblemas'
import { Escena } from '../ui/escena'
import { Boton } from '../ui/piezas'

export function Equipos() {
  const eqs = useEquipos(), [q, setQ] = useState(''), [solo, setSolo] = useState(false)
  const lista = useMemo(() => {
    const propios = [...eqs.values()].filter((e) => !catalogo.some((c) => c.id === e.id)).map((e) => ({ id: e.id, nombre: e.nombre, familia: e.familia, emblema: e.emblema }))
    return [...catalogo, ...propios].filter((e) => normal(e.nombre).includes(normal(q)) && (!solo || eqs.has(e.id)))
  }, [q, solo, eqs])
  const familias = Object.entries(temas).map(([id, t]) => ({ id, t, es: lista.filter((e) => e.familia === id) })).filter((f) => f.es.length)
  return (
    <Escena arte="armeria" titulo="Equipos" dato={catalogo.every((c) => eqs.has(c.id)) ? `Los ${eqs.size} están listos para jugar. Si importas el PDF de alguno, tus agentes llevarán sus retratos.` : `${eqs.size} listos para jugar. Los demás se activan con su PDF oficial, que se lee en tu navegador y no sale de aquí.`} volver={{ a: '', texto: 'Portada' }} pie={<Boton tono="fuerte" icono="importar" onClick={() => ir('importar')}>Importar PDF</Boton>}>
      <div className="fila envuelve filtros">
        <label className="crece"><span className="oculto-visual">Buscar equipo</span><input className="entrada" type="search" placeholder="Buscar equipo" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        {catalogo.some((c) => !eqs.has(c.id)) && <Boton aria-pressed={solo} onClick={() => setSolo(!solo)}>Solo los listos</Boton>}
        <Boton icono="lupa" onClick={() => ir('diagnostico')}>Revisar datos</Boton>
      </div>
      {!familias.length && <p className="nota">Ningún equipo coincide con «{q}». Prueba con menos letras o quita el filtro.</p>}
      {familias.map(({ id, t, es }) => (
        <section key={id} className="familia" style={estiloTema(id)}>
          <h2>{t.nombre}</h2>
          <ul>{es.map((e) => <li key={e.id}><a href={`#/equipos/${e.id}`} data-falta={!eqs.has(e.id) || undefined}><Emblema familia={e.familia} carga={e.emblema} tam={60} /><span><strong>{e.nombre}</strong><small>{eqs.has(e.id) ? (eqs.get(e.id)!.origen === 'integrado' ? `${eqs.get(e.id)!.composicion.total || eqs.get(e.id)!.agentes.length} agentes` : 'Importado por ti') : 'Falta su PDF'}</small></span></a></li>)}</ul>
        </section>
      ))}
    </Escena>
  )
}
