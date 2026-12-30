import { useState } from 'react'
import { catalogo, borrarEquipo, guardarEquipo, useEquipos } from '../estado/equipos'
import { descargar } from '../estado/partida'
import { ir } from '../estado/ruta'
import type { Equipo } from '../tipos'
import { Emblema, estiloTema, temaDe } from '../ui/emblemas'
import { Ficha } from '../ui/Ficha'
import { Boton, BotonSeguro, Contador, Dialogo } from '../ui/piezas'

export function DetalleEquipo({ id }: { id: string }) {
  const e = useEquipos().get(id), c = catalogo.find((x) => x.id === id), [vista, setVista] = useState<'agentes' | 'reglas'>('agentes'), [ajusta, setAjusta] = useState(false)
  if (!e) {
    if (!c) return <main className="hoja-pagina"><h1>Equipo desconocido</h1><p>No está en el catálogo. <a href="#/equipos">Ver todos los equipos</a></p></main>
    return (
      <main className="hoja-pagina" style={estiloTema(c.familia)}>
        <div className="equipo-cab"><Emblema familia={c.familia} carga={c.emblema} tam={120} /><div><h1>{c.nombre}</h1><p>{temaDe(c.familia).nombre}. PDF oficial del {c.actualizado}</p></div></div>
        <section className="plancha pasos-pdf">
          <h2>Actívalo en dos pasos</h2>
          <ol><li><p>Descarga su PDF gratuito desde la web oficial.</p><a className="boton" href={c.pdf} target="_blank" rel="noreferrer">Abrir el PDF oficial</a></li><li><p>Impórtalo aquí. Se leen las fichas, armas, ardides, equipo y retratos, y todo queda en este dispositivo.</p><Boton tono="fuerte" icono="importar" onClick={() => ir('importar')}>Importar el PDF</Boton></li></ol>
        </section>
      </main>
    )
  }
  return (
    <main className="hoja-pagina" style={estiloTema(e.familia)}>
      <div className="equipo-cab">
        <Emblema familia={e.familia} carga={e.emblema} tam={120} />
        <div className="crece"><h1>{e.nombre}</h1><p>{[temaDe(e.familia).nombre, e.arquetipos.length ? `Arquetipos: ${e.arquetipos.join(', ')}` : '', e.actualizado && `Reglas del ${e.actualizado}`].filter(Boolean).join('. ')}</p>
          <div className="fila envuelve">
            <Boton tono="fuerte" onClick={() => ir(`crear/${e.id}`)}>Jugar con este equipo</Boton>
            {e.origen !== 'integrado' && <Boton icono="ajustar" onClick={() => setAjusta(true)}>Ajustar comando</Boton>}
            <Boton icono="lupa" onClick={() => ir(`diagnostico/${e.id}`)}>Revisar datos</Boton>
            <Boton icono="exportar" onClick={() => descargar(`equipo-${e.id}`, e)}>Exportar</Boton>
            {e.origen !== 'integrado' && <BotonSeguro icono="basura" seguro="¿Borrar de este dispositivo?" onConfirmar={() => { void borrarEquipo(e.id); ir('equipos') }}>Borrar</BotonSeguro>}
          </div>
        </div>
      </div>
      {e.avisos?.map((a) => <p key={a} className="nota mal">{a}</p>)}
      {e.composicion.notas.length > 0 && <ul className="composicion">{e.composicion.notas.map((n) => <li key={n}>{n}</li>)}</ul>}
      <div className="pestanas" role="tablist"><button type="button" role="tab" aria-selected={vista === 'agentes'} onClick={() => setVista('agentes')}>Agentes</button><button type="button" role="tab" aria-selected={vista === 'reglas'} onClick={() => setVista('reglas')}>Reglas, ardides y equipo</button></div>
      {vista === 'agentes' ? <div className="fichas">{e.agentes.map((a) => <Ficha key={a.id} equipo={e} agente={a} editable />)}</div> : <ReglasEquipo e={e} />}
      {ajusta && <AjustarComando e={e} onCerrar={() => setAjusta(false)} />}
    </main>
  )
}
export function ReglasEquipo({ e }: { e: Equipo }) {
  const grupos = [
    ['Reglas del equipo', e.reglas.map((r) => ({ ...r, n: '' }))],
    [e.gambitos?.nombre ?? '', (e.gambitos?.opciones ?? []).map((g) => ({ ...g, n: 'Gambito' }))],
    ['Ardides de estrategia', e.ardides.filter((a) => a.fase === 'estrategia').map((a) => ({ ...a, n: `${a.pm} PM` }))],
    ['Ardides de tiroteo', e.ardides.filter((a) => a.fase === 'tiroteo').map((a) => ({ ...a, n: `${a.pm} PM` }))],
    ['Equipo propio', e.equipo.map((o) => ({ ...o, n: o.usos ? `${o.usos} usos` : '' }))],
  ] as const
  return <div className="cartas-grupos">{grupos.filter(([, xs]) => xs.length).map(([t, xs]) => <section key={t}><h2>{t}</h2><div className="cartas">{xs.map((x) => <article key={x.nombre} className="vitela carta"><h3>{x.nombre}</h3>{x.n && <span className="cifra carta-coste">{x.n}</span>}<p>{x.texto}</p></article>)}</div></section>)}</div>
}
/** El PDF no siempre deja claro el tamaño del comando ni qué agentes se repiten. */
function AjustarComando({ e, onCerrar }: { e: Equipo; onCerrar: () => void }) {
  const cambiar = (f: (x: Equipo) => void) => { const n = structuredClone(e); f(n); void guardarEquipo(n) }
  return (
    <Dialogo titulo="Ajustar comando" onCerrar={onCerrar} estrecho>
      <div className="pila">
        <p className="apagado">Corrige lo que el PDF no deja claro. Con 0 agentes, la app no comprueba el tamaño.</p>
        <div className="fila entre"><strong>Agentes en el comando</strong><Contador etiqueta="Agentes en el comando" valor={e.composicion.total} max={20} onCambio={(v) => cambiar((x) => { x.composicion.total = v })} /></div>
        {e.agentes.map((a, i) => <div key={a.id} className="fila entre"><span>{a.nombre}</span><span className="fila"><Boton chico aria-pressed={!!a.lider} onClick={() => cambiar((x) => { x.agentes[i].lider = !a.lider; x.composicion.lideres = x.agentes.some((y) => y.lider) ? 1 : 0 })}>Líder</Boton><Contador etiqueta={`Copias de ${a.nombre}`} min={1} max={14} valor={a.max} onCambio={(v) => cambiar((x) => { x.agentes[i].max = v })} /></span></div>)}
      </div>
    </Dialogo>
  )
}
