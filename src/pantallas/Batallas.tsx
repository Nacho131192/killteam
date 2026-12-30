import { useRef, useState } from 'react'
import { archivadas, archivar, avisar, borrarArchivada, descargar, empezar, usePartida } from '../estado/partida'
import { ir } from '../estado/ruta'
import { sonar } from '../audio/sonido'
import { marcador, sanear, type Partida } from '../motor/partida'
import { BotonesResumen } from './Resumen'
import { Emblema } from '../ui/emblemas'
import { Boton, BotonSeguro } from '../ui/piezas'

/** Batalla en curso, copias archivadas e importación desde archivo. */
export function Batallas() {
  const { partida } = usePartida(), [lista, setLista] = useState(archivadas), f = useRef<HTMLInputElement>(null)
  const actual = partida && !partida.instruccion ? partida : null
  const abrir = (p: Partida) => {
    // La batalla en curso se archiva sola antes de cambiar, para no perderla.
    if (actual && actual.id !== p.id && !archivar(actual)) { avisar('No queda sitio para archivar la batalla en curso. Expórtala o borra copias antes de abrir otra.'); return }
    empezar(p); sonar('crear'); ir('partida')
  }
  const importar = async (x?: File) => {
    if (!x) return
    try {
      const p = sanear(JSON.parse(await x.text()))
      if (!p) throw new Error()
      abrir({ ...p, instruccion: undefined })
    } catch { sonar('error'); avisar('Ese archivo no es una batalla exportada desde esta app.') }
  }
  const Fila = ({ p, fecha, children }: { p: Partida; fecha?: string; children: React.ReactNode }) => (
    <li><span className="fila">{p.equipos.map((e, i) => <Emblema key={i} familia={e.familia} carga={e.emblema} tam={40} />)}</span>
      <div className="crece"><strong>{p.nombre}</strong><p>{p.bandos[0].nombre} {marcador(p, 0).total}, {p.bandos[1].nombre} {marcador(p, 1).total}. {p.fase === 'fin' ? 'Terminada' : `Punto ${p.punto} de 4`}{fecha ? `. ${new Date(fecha).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}</p></div><span className="fila envuelve">{children}</span></li>
  )
  return (
    <main className="hoja-pagina">
      <div className="titular"><h1>Batallas</h1><p>Se guardan en este navegador. Para jugar en otro dispositivo, exporta la batalla y ábrela allí.</p></div>
      <div className="fila envuelve"><input ref={f} type="file" accept=".json,application/json" hidden onChange={(e) => { void importar(e.target.files?.[0]); e.target.value = '' }} /><Boton tono="fuerte" icono="importar" onClick={() => f.current?.click()}>Abrir archivo de batalla</Boton><Boton onClick={() => ir('crear')}>Crear partida</Boton></div>
      {actual && <section className="pila"><h2>En curso</h2><ul className="lecturas"><Fila p={actual}><Boton chico tono="fuerte" onClick={() => ir('partida')}>Continuar</Boton><Boton chico icono="guardar" mudo onClick={() => { archivar(actual); setLista(archivadas()) }}>Archivar</Boton><Boton chico icono="exportar" onClick={() => descargar(actual.nombre, actual)}>Exportar</Boton></Fila></ul><BotonesResumen p={actual} /></section>}
      <section className="pila"><h2>Archivadas</h2>
        {lista.length ? <ul className="lecturas">{lista.map((a) => <Fila key={a.id} p={a.partida} fecha={a.fecha}><Boton chico onClick={() => abrir(a.partida)}>Abrir</Boton><Boton chico icono="exportar" aria-label={`Exportar ${a.nombre}`} onClick={() => descargar(a.nombre, a.partida)} /><BotonSeguro chico icono="basura" aria-label={`Borrar ${a.nombre}`} seguro="¿Borrar?" onConfirmar={() => { borrarArchivada(a.id); setLista(archivadas()) }}>{''}</BotonSeguro></Fila>)}</ul>
          : <p className="nota">Aún no hay copias. Durante una batalla, usa «Archivar una copia» en su menú.</p>}
      </section>
    </main>
  )
}
