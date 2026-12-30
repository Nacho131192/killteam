import { useState } from 'react'
import misiones from '../data/misiones.json'
import { useEquipos } from '../estado/equipos'
import { borrarLista, empezar, guardarLista, listasGuardadas, usePartida } from '../estado/partida'
import { ir } from '../estado/ruta'
import { sonar } from '../audio/sonido'
import { crearPartida, listaSugerida, maximoObjetos, nuevoId, objetosDisponibles, validarLista, type Nivel, type SeleccionAgente } from '../motor/partida'
import type { Equipo } from '../tipos'
import { Emblema, estiloTema } from '../ui/emblemas'
import { Medallon } from '../ui/Retrato'
import { Boton, BotonSeguro, Interruptor } from '../ui/piezas'
import { MiniMapa } from '../tablero/Plano'
import { abrirSala } from '../red/sesion'
import { ajustes, cambiarAjustes } from '../estado/ajustes'
import { comandoIA } from '../ia/decidir'
import { NIVELES } from '../ia/niveles'
import { terrenoAlAzar } from '../motor/azar'
import { SelectorNivel } from './Solo'

export interface Borrador { nombre: string; equipo: string; agentes: SeleccionAgente[]; objetos: string[]; tactica: string }
export const borradorDe = (e: Equipo, nombre: string): Borrador => ({ nombre, equipo: e.id, agentes: listaSugerida(e), objetos: [], tactica: misiones.tacticas[0].id })

export function Crear({ inicial }: { inicial?: string }) {
  // En una sala solo se monta el bando propio: el rival elige el suyo al entrar.
  const eqs = useEquipos(), { partida } = usePartida(), online = inicial === 'online', pasos = online ? ['Mi bando', 'Campo de batalla'] : ['Primer bando', 'Segundo bando', 'Campo de batalla'], ultimo = pasos.length - 1
  const [error, setError] = useState<string | null>(null), [abriendo, setAbriendo] = useState(false)
  const nuevo = (nombre: string, id: string) => borradorDe(eqs.get(id)!, nombre)
  const [paso, setPaso] = useState(0), [ia, setIa] = useState<Nivel | null>(inicial === 'ia' ? ajustes().nivelIA : null), [muestra, setMuestra] = useState(() => terrenoAlAzar(Math.random))
  const [bs, setBs] = useState<[Borrador, Borrador]>(() => {
    const ids = [...eqs.keys()], a = inicial && eqs.has(inicial) ? inicial : ids[0]
    const b = ids.find((x) => x !== a) ?? a
    return inicial === 'ia' ? [nuevo(eqs.get(a)!.nombre, a), { nombre: `Rival ${NIVELES[ajustes().nivelIA].nombre}`, equipo: b, ...comandoIA(eqs.get(b)!, ajustes().nivelIA) }] : [nuevo('Jugador 1', a), nuevo('Jugador 2', b)]
  })
  const [campo, setCampo] = useState({ nombre: '', mapa: 'nave', critica: 'faros', modo: 'tablero' as 'tablero' | 'mesa', cerrado: false })
  const cambiar = (i: number, c: Partial<Borrador>) => setBs((v) => v.map((b, j) => (j === i ? { ...b, ...c } : b)) as [Borrador, Borrador])
  // La IA elige sola su comando al darle el bando o cambiar de equipo o nivel; después se puede retocar.
  const ponerIA = (n: Nivel | null) => { setIa(n); if (n) { cambiarAjustes({ nivelIA: n }); setCampo((c) => ({ ...c, modo: 'tablero' })); cambiar(1, { nombre: `Rival ${NIVELES[n].nombre}`, ...comandoIA(eqs.get(bs[1].equipo)!, n) }) } else cambiar(1, { nombre: 'Jugador 2' }) }
  const fallos = bs.map((b) => validarLista(eqs.get(b.equipo)!, b.agentes, b.objetos))
  const mover = (n: number) => { sonar('fase'); setPaso(n); window.scrollTo(0, 0) }
  const abrirOnline = async () => {
    const b = bs[0]
    if (fallos[0].length) { setPaso(0); sonar('error'); return }
    setAbriendo(true); setError(null)
    try { await abrirSala({ v: 1, bando: { ...b, nombre: b.nombre.trim() || 'Jugador 1', equipo: eqs.get(b.equipo)! }, campo: { nombre: campo.nombre.trim(), mapa: campo.mapa, critica: campo.critica, cerrado: campo.cerrado, modo: 'tablero' } }); sonar('crear'); ir('sala') }
    catch (e) { setError((e as Error).message); setAbriendo(false); sonar('error') }
  }
  const abrir = () => {
    empezar(crearPartida({
      nombre: campo.nombre.trim() || `${eqs.get(bs[0].equipo)!.nombre} contra ${eqs.get(bs[1].equipo)!.nombre}`, modo: ia ? 'tablero' : campo.modo, mapa: campo.mapa, terreno: campo.mapa === 'azar' ? muestra : undefined, critica: campo.critica, cerrado: campo.cerrado, ias: ia ? [null, ia] : undefined,
      bandos: bs.map((b) => ({ ...b, nombre: b.nombre.trim() || 'Sin nombre', equipo: eqs.get(b.equipo)! })) as never,
    }))
    sonar('crear')
    ir('partida')
  }
  return (
    <main className="hoja-pagina crear">
      <h1>{online ? 'Preparar sala online' : 'Crear partida'}</h1>
      <ol className="pasos" data-guia="pasos">{pasos.map((t, i) => <li key={t}><button type="button" aria-current={paso === i ? 'step' : undefined} onClick={() => mover(i)}>{t}{i < ultimo && <small>{fallos[i].length ? 'Por completar' : eqs.get(bs[i].equipo)!.nombre}</small>}</button></li>)}</ol>
      {paso < ultimo ? <PasoBando key={paso} b={bs[paso]} fallos={fallos[paso]} onCambio={(c) => cambiar(paso, c)} nuevo={(id) => (paso === 1 && ia ? { nombre: bs[1].nombre, equipo: id, ...comandoIA(eqs.get(id)!, ia) } : nuevo(bs[paso].nombre, id))} ia={paso === 1 && !online ? { nivel: ia, poner: ponerIA } : undefined} /> : (
        <div className="campo-batalla">
          <section className="pila"><h2>Terreno</h2><div className="mapas" role="radiogroup" aria-label="Mapa">{!online && <button type="button" role="radio" aria-checked={campo.mapa === 'azar'} onClick={() => { sonar('dados'); if (campo.mapa === 'azar') setMuestra(terrenoAlAzar(Math.random)); setCampo({ ...campo, mapa: 'azar' }) }}><MiniMapa mapa={muestra} /><strong>Terreno al azar</strong><span>{campo.mapa === 'azar' ? 'Toca otra vez para barajarlo' : 'Un campo nuevo y equilibrado en cada batalla'}</span></button>}{misiones.mapas.map((m) => <button key={m.id} type="button" role="radio" aria-checked={campo.mapa === m.id} onClick={() => { sonar('seleccionar'); setCampo({ ...campo, mapa: m.id }) }}><MiniMapa mapa={m as never} /><strong>{m.nombre}</strong><span>{m.texto}</span></button>)}</div></section>
          <section className="pila"><h2>Operación crítica</h2><div className="opciones" role="radiogroup" aria-label="Operación crítica">{misiones.criticas.map((c) => <button key={c.id} type="button" role="radio" aria-checked={campo.critica === c.id} className="vitela" onClick={() => { sonar('seleccionar'); setCampo({ ...campo, critica: c.id }) }}><h3>{c.nombre}</h3><p><em>{c.lema}</em></p><p>{c.texto}</p></button>)}</div></section>
          <section className="pila losa">
            <h2>Cómo vais a jugar</h2>
            {ia && <p>La IA {NIVELES[ia].nombre} mueve en el tablero digital, así que la batalla se juega en pantalla.</p>}
            {!online && !ia && <Interruptor activo={campo.modo === 'tablero'} onCambio={(v) => setCampo({ ...campo, modo: v ? 'tablero' : 'mesa' })} detalle={campo.modo === 'tablero' ? 'Mide distancias, cobertura y línea de visión en pantalla' : 'Mides tú sobre la mesa; la app lleva turnos, dados, heridas y puntos'}>Usar el tablero digital</Interruptor>}
            <Interruptor activo={campo.cerrado} onCambio={(v) => setCampo({ ...campo, cerrado: v })} detalle="Pasillos y escotillas: activa la acción Ponerse en guardia">Zona de combate cerrado</Interruptor>
            <label className="campo">Nombre de la batalla<input value={campo.nombre} maxLength={60} placeholder="Opcional" onChange={(e) => setCampo({ ...campo, nombre: e.target.value })} /></label>
          </section>
          {error && <p className="nota mal" role="alert">{error}</p>}
          {!online && partida && !partida.instruccion && partida.fase !== 'fin' && <p className="nota mal">Hay una batalla en curso, «{partida.nombre}». Al abrir esta se sustituye. Si quieres conservarla, archívala antes desde su menú.</p>}
        </div>
      )}
      <footer className="crear-pie fila entre">
        <Boton icono="atras" onClick={() => (paso ? mover(paso - 1) : ir(online ? 'sala' : ''))}>{paso ? pasos[paso - 1] : online ? 'Partida para dos' : 'Inicio'}</Boton>
        {paso < ultimo ? <Boton tono="fuerte" onClick={() => mover(paso + 1)}>Seguir: {pasos[paso + 1].toLowerCase()}</Boton> : online ? <button type="button" className="lingote" disabled={abriendo} onClick={() => void abrirOnline()}>{abriendo ? 'Abriendo…' : 'Abrir sala'}</button> : <button type="button" className="lingote" onClick={abrir}>Abrir batalla</button>}
      </footer>
    </main>
  )
}

export function PasoBando({ b, fallos, onCambio, nuevo, ia }: { ia?: { nivel: Nivel | null; poner: (n: Nivel | null) => void }; b: Borrador; fallos: string[]; onCambio: (c: Partial<Borrador>) => void; nuevo: (id: string) => Borrador }) {
  const eqs = useEquipos(), e = eqs.get(b.equipo)!, [listas, setListas] = useState(listasGuardadas), total = e.composicion.total
  const suyas = listas.filter((l) => l.equipo === e.id), objs = objetosDisponibles(e)
  const poner = (agente: string) => { sonar('seleccionar'); onCambio({ agentes: [...b.agentes, { agente, opcion: e.agentes.find((a) => a.id === agente)!.opciones?.[0]?.id ?? null }] }) }
  const quitar = (i: number) => { sonar('deshacer'); onCambio({ agentes: b.agentes.filter((_, j) => j !== i) }) }
  const guardar = () => { if (guardarLista({ id: nuevoId('lista'), nombre: `${e.nombre}, ${new Date().toLocaleDateString('es')}`, equipo: e.id, agentes: b.agentes, objetos: b.objetos })) setListas(listasGuardadas()) }
  return (
    <div className="bando" style={estiloTema(e.familia)}>
      <section className="pila" data-guia="equipo">
        {ia && <><div className="fila envuelve" role="radiogroup" aria-label="Quién juega este bando"><Boton role="radio" aria-checked={!ia.nivel} onClick={() => ia.poner(null)}>Lo lleva una persona</Boton><Boton role="radio" icono="disparar" aria-checked={!!ia.nivel} onClick={() => ia.poner(ia.nivel ?? ajustes().nivelIA)}>Lo lleva la IA</Boton></div>{ia.nivel && <SelectorNivel nivel={ia.nivel} onNivel={ia.poner} />}</>}
        <label className="campo">Quién lo dirige<input value={b.nombre} maxLength={24} onChange={(x) => onCambio({ nombre: x.target.value })} /></label>
        <div className="selector" role="radiogroup" aria-label="Equipo">{[...eqs.values()].map((x: Equipo) => <button key={x.id} type="button" role="radio" aria-checked={x.id === e.id} style={estiloTema(x.familia)} onClick={() => { if (x.id !== e.id) { sonar('seleccionar'); onCambio(nuevo(x.id)) } }}><Emblema familia={x.familia} carga={x.emblema} tam={48} /><span>{x.nombre}</span></button>)}</div>
        <p className="ayuda">¿Falta el tuyo? <a href="#/importar">Importa su PDF</a> y aparecerá aquí.</p>
      </section>
      <section className="pila" data-guia="comando">
        <div className="fila entre envuelve"><h2>Comando</h2><span className="cifra recuento" data-ok={!fallos.length || undefined}>{b.agentes.length}{total ? ` de ${total}` : ''}</span></div>
        {fallos.length > 0 ? <ul className="nota mal lista-fallos">{fallos.map((f) => <li key={f}>{f}</li>)}</ul> : <p className="nota bien">Comando válido.</p>}
        <ul className="elegidos">{b.agentes.map((s, i) => { const a = e.agentes.find((x) => x.id === s.agente)!; return (
          <li key={`${s.agente}-${i}`}>
            <Medallon equipo={e.id} agente={a.id} familia={e.familia} cabeza={a.cabeza} oficio={a.atributo} semilla={i} tam={58} />
            <div className="crece"><input aria-label={`Nombre de ${a.nombre}`} value={s.nombre ?? ''} placeholder={a.nombre} maxLength={28} onChange={(x) => onCambio({ agentes: b.agentes.map((y, j) => (j === i ? { ...y, nombre: x.target.value } : y)) })} />
              {a.opciones ? <select aria-label={`Armas de ${a.nombre}`} value={s.opcion ?? ''} onChange={(x) => onCambio({ agentes: b.agentes.map((y, j) => (j === i ? { ...y, opcion: x.target.value } : y)) })}>{a.opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}</select> : <small>{a.lider ? 'Líder. ' : ''}{a.armas.slice(0, 2).map((w) => w.nombre).join(', ')}</small>}</div>
            <Boton chico icono="cerrar" aria-label={`Quitar a ${a.nombre}`} onClick={() => quitar(i)} />
          </li>) })}</ul>
        <div className="fila envuelve"><Boton chico icono="dados" onClick={() => { sonar('dados'); onCambio({ agentes: listaSugerida(e) }) }}>Comando sugerido</Boton><Boton chico onClick={() => onCambio({ agentes: [] })}>Vaciar</Boton><Boton chico icono="guardar" disabled={fallos.length > 0} onClick={guardar}>Guardar lista</Boton></div>
        {suyas.length > 0 && <ul className="listas">{suyas.map((l) => <li key={l.id} className="fila entre"><button type="button" className="enlace" onClick={() => onCambio({ agentes: l.agentes.filter((s) => e.agentes.some((a) => a.id === s.agente)), objetos: l.objetos })}>{l.nombre}</button><BotonSeguro chico icono="basura" aria-label={`Borrar ${l.nombre}`} seguro="¿Borrar?" onConfirmar={() => { borrarLista(l.id); setListas(listasGuardadas()) }}>{''}</BotonSeguro></li>)}</ul>}
      </section>
      <section className="pila">
        <h2>Reclutar</h2>
        <ul className="recluta">{e.agentes.map((a) => { const n = b.agentes.filter((s) => s.agente === a.id).length, q = e.composicion.cupos?.find((x) => x.id === a.cupo), lleno = !!q && b.agentes.filter((s) => e.agentes.find((y) => y.id === s.agente)?.cupo === q.id).length >= q.max
          const no = n >= a.max ? (a.max === 1 ? 'Ya está' : 'Máximo') : lleno ? 'Cupo lleno' : total && b.agentes.length >= total ? 'Completo' : null
          return <li key={a.id}><Medallon equipo={e.id} agente={a.id} familia={e.familia} cabeza={a.cabeza} oficio={a.atributo} tam={48} /><div className="crece"><strong>{a.nombre}</strong><small className="cifra">LPA {a.lpa}, mov. {a.mov}", salv. {a.salv}+, {a.heridas} heridas</small></div><Boton chico icono={no ? undefined : 'mas'} disabled={!!no} aria-label={`Añadir ${a.nombre}`} onClick={() => poner(a.id)}>{no}</Boton></li> })}</ul>
      </section>
      <section className="pila">
        <div className="fila entre"><h2>Equipo</h2><span className="cifra recuento">{b.objetos.length} de {maximoObjetos}</span></div>
        <div className="objetos">{objs.map((o) => { const si = b.objetos.includes(o.id); return <button key={o.id} type="button" role="checkbox" aria-checked={si} className="vitela" disabled={!si && b.objetos.length >= maximoObjetos} onClick={() => { sonar('seleccionar'); onCambio({ objetos: si ? b.objetos.filter((x) => x !== o.id) : [...b.objetos, o.id] }) }}><strong>{o.nombre}</strong><span>{o.texto}</span></button> })}</div>
      </section>
      {ia?.nivel ? <p className="nota">La IA ya ha elegido su operación táctica en secreto. La verás al terminar la batalla.</p> : <section className="pila">
        <h2>Operación táctica</h2><p className="ayuda">Es secreta: elígela sin que mire tu rival.</p>
        <div className="opciones" role="radiogroup" aria-label="Operación táctica">{misiones.tacticas.map((t) => <button key={t.id} type="button" role="radio" aria-checked={b.tactica === t.id} className="vitela" onClick={() => { sonar('seleccionar'); onCambio({ tactica: t.id }) }}><h3>{t.nombre}</h3><p><em>{t.arquetipo}{e.arquetipos.length > 0 && t.arquetipo !== 'Cualquiera' && !e.arquetipos.some((x) => x.toLowerCase() === t.arquetipo.toLowerCase()) ? ' (fuera de tus arquetipos)' : ''}</em></p><p>{t.texto}</p></button>)}</div>
      </section>}
    </div>
  )
}
