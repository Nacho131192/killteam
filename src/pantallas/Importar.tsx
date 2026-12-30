import { useRef, useState } from 'react'
import { catalogo, useEquipos } from '../estado/equipos'
import { importarArchivo } from '../importador/navegador'
import { sonar } from '../audio/sonido'
import type { Equipo } from '../tipos'
import { Emblema } from '../ui/emblemas'
import { Boton, Interruptor } from '../ui/piezas'

interface Fila { archivo: string; estado: 'espera' | 'leyendo' | 'ok' | 'mal'; equipo?: Equipo; error?: string }
export function Importar() {
  const [filas, setFilas] = useState<Fila[]>([]), [retratos, setRetratos] = useState(true), [encima, setEncima] = useState(false), f = useRef<HTMLInputElement>(null), eqs = useEquipos()
  const ocupado = filas.some((x) => x.estado === 'espera' || x.estado === 'leyendo')
  const procesar = async (fs: File[]) => {
    const validos = fs.filter((x) => /\.(pdf|json)$/i.test(x.name))
    if (!validos.length || ocupado) { if (!validos.length) setFilas([{ archivo: fs[0]?.name ?? 'Archivo', estado: 'mal', error: 'Solo se admiten archivos PDF o JSON.' }]); return }
    setFilas(validos.map((x) => ({ archivo: x.name, estado: 'espera' })))
    const poner = (i: number, c: Partial<Fila>) => setFilas((v) => v.map((x, j) => (j === i ? { ...x, ...c } : x)))
    for (const [i, x] of validos.entries()) {
      poner(i, { estado: 'leyendo' })
      try { poner(i, { estado: 'ok', equipo: await importarArchivo(x, retratos) }) } catch (e) { poner(i, { estado: 'mal', error: e instanceof Error ? e.message : 'No se ha podido leer.' }) }
    }
    sonar('guardar')
  }
  const hechos = filas.filter((x) => x.estado === 'ok' || x.estado === 'mal').length
  return (
    <main className="hoja-pagina">
      <div className="titular"><h1>Importar equipos</h1><p>Suelta los PDF oficiales que ya tengas, uno o los cincuenta a la vez. Se leen aquí mismo y nada sale de tu dispositivo.</p></div>
      <div className="soltar plancha" data-encima={encima || undefined} onDragOver={(e) => { e.preventDefault(); setEncima(true) }} onDragLeave={() => setEncima(false)} onDrop={(e) => { e.preventDefault(); setEncima(false); void procesar([...e.dataTransfer.files]) }}>
        <input ref={f} type="file" multiple accept=".pdf,.json,application/pdf,application/json" hidden onChange={(e) => { void procesar([...(e.target.files ?? [])]); e.target.value = '' }} />
        <button type="button" className="lingote" disabled={ocupado} onClick={() => f.current?.click()}>{ocupado ? `Leyendo ${hechos + 1} de ${filas.length}` : 'Elegir archivos'}</button>
        <p>También puedes arrastrarlos hasta aquí</p>
        <Interruptor activo={retratos} disabled={ocupado} onCambio={setRetratos} detalle="Los retratos pequeños de cada ficha pasan a los medallones y al tablero, solo en este dispositivo">Usar los retratos del PDF</Interruptor>
      </div>
      {filas.length > 0 && <ul className="lecturas" aria-live="polite">{filas.map((x) => (
        <li key={x.archivo} data-estado={x.estado}>
          {x.equipo ? <Emblema familia={x.equipo.familia} carga={x.equipo.emblema} tam={44} /> : <span className="hueco" />}
          <div className="crece"><strong>{x.equipo?.nombre ?? x.archivo}</strong><p>{x.estado === 'ok' ? `${x.equipo!.agentes.length} agentes, ${x.equipo!.ardides.length} ardides, ${x.equipo!.equipo.length} objetos` : x.estado === 'mal' ? x.error : x.estado === 'leyendo' ? 'Leyendo fichas…' : 'En espera'}</p>{x.equipo?.avisos?.map((a) => <p key={a} className="aviso">{a}</p>)}</div>
          {x.equipo && <a className="boton chico" href={`#/equipos/${x.equipo.id}`}>Revisar</a>}
        </li>))}</ul>}
      <section className="faltan"><h2>PDF que te faltan</h2><p className="apagado">Cada enlace abre el documento gratuito en la web oficial.</p><ul>{catalogo.filter((c) => !eqs.has(c.id)).map((c) => <li key={c.id}><a href={c.pdf} target="_blank" rel="noreferrer">{c.nombre}</a></li>)}</ul>{catalogo.every((c) => eqs.has(c.id)) && <p>Los tienes todos.</p>}</section>
      <Boton onClick={() => history.back()} icono="atras">Volver</Boton>
    </main>
  )
}
