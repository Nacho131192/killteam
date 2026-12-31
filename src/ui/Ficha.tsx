import { useRef, type ReactNode } from 'react'
import type { Agente, Arma, Equipo } from '../tipos'
import { propiasDe } from '../motor/glosario'
import { borrarRetrato, guardarRetrato, reducirImagen, useRetrato } from '../estado/retratos'
import { avisar } from '../estado/partida'
import { sonar } from '../audio/sonido'
import { Medallon } from './Retrato'
import { Armas, Boton } from './piezas'

export function Atributos({ a, lpa = a.lpa, mov = a.mov, heridas }: { a: Agente; lpa?: number; mov?: number; heridas?: ReactNode }) {
  return (
    <dl className="atributos">
      <div data-cambia={lpa !== a.lpa || undefined}><dt><abbr title="Límite de puntos de acción">LPA</abbr></dt><dd className="cifra">{lpa}</dd></div>
      <div data-cambia={mov !== a.mov || undefined}><dt>Mov.</dt><dd className="cifra">{mov}"</dd></div>
      <div><dt>Salv.</dt><dd className="cifra">{a.salv}+</dd></div>
      <div><dt>Heridas</dt><dd className="cifra">{heridas ?? a.heridas}</dd></div>
    </dl>
  )
}
/** Ficha de vitela de un agente. `extra` permite añadir controles de partida. */
export function Ficha({ equipo: e, agente: a, armas = a.armas, lpa, mov, heridas, penaliza, titulo, extra, editable }: { equipo: Equipo; agente: Agente; armas?: Arma[]; lpa?: number; mov?: number; heridas?: ReactNode; penaliza?: boolean; titulo?: string; extra?: ReactNode; editable?: boolean }) {
  const f = useRef<HTMLInputElement>(null), url = useRetrato(e.id, a.id)
  const cargar = async (x?: File) => {
    if (!x) return
    try { await guardarRetrato(e.id, a.id, await reducirImagen(x)); sonar('guardar') } catch { sonar('error'); avisar('Esa imagen no se puede leer. Prueba con un JPG, PNG o WebP.') }
  }
  return (
    <article className="vitela ficha">
      <header>
        <Medallon equipo={e.id} agente={a.id} familia={e.familia} cabeza={a.cabeza} oficio={a.atributo} tam={92} />
        <div className="crece"><h3>{titulo ?? a.nombre}</h3><p className="claves">{a.palabras.join(', ') || e.nombre}. Peana de {a.peana} mm</p></div>
        <Atributos a={a} lpa={lpa} mov={mov} heridas={heridas} />
      </header>
      {extra}
      {armas.length > 0 && <Armas armas={armas} propias={propiasDe(e, a)} penaliza={penaliza} />}
      {(a.habilidades.length > 0 || a.acciones.length > 0) && (
        <div className="ficha-reglas">
          {a.habilidades.map((h) => <p key={h.nombre}><strong>{h.nombre}.</strong> {h.texto}</p>)}
          {a.acciones.map((x) => <div key={x.nombre} className="accion-unica"><h4>{x.nombre}<span className="cifra">{x.pa} PA</span></h4><p>{x.texto}</p></div>)}
        </div>
      )}
      {editable && (
        <footer className="fila envuelve">
          <input ref={f} type="file" accept="image/*" hidden onChange={(ev) => { void cargar(ev.target.files?.[0]); ev.target.value = '' }} />
          <Boton chico icono="foto" onClick={() => f.current?.click()}>{url ? 'Cambiar retrato' : 'Poner mi imagen'}</Boton>
          {url && <Boton chico onClick={() => borrarRetrato(e.id, a.id)}>Volver al grabado</Boton>}
        </footer>
      )}
    </article>
  )
}
