import { useState } from 'react'
import misiones from '../data/misiones.json'
import { useEquipos } from '../estado/equipos'
import { empezar, usePartida } from '../estado/partida'
import { ajustes, cambiarAjustes } from '../estado/ajustes'
import { ir } from '../estado/ruta'
import { comandoIA } from '../ia/decidir'
import { NIVELES, ORDEN_NIVELES } from '../ia/niveles'
import { terrenoAlAzar } from '../motor/azar'
import { crearPartida, listaSugerida, validarLista, type Nivel } from '../motor/partida'
import { sonar } from '../audio/sonido'
import type { Equipo } from '../tipos'
import { MiniMapa } from '../tablero/Plano'
import { Emblema, estiloTema } from '../ui/emblemas'
import { Boton } from '../ui/piezas'

const criticas = misiones.criticas.filter((c) => c.auto !== 'manual'), de = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]
/** Equipos con los que se puede formar un comando legal: los que la app puede dirigir sola. */
export const jugables = (es: Iterable<Equipo>) => [...es].filter((e) => { const l = listaSugerida(e); return l.length > 0 && !validarLista(e, l, []).length })

export function SelectorNivel({ nivel, onNivel }: { nivel: Nivel; onNivel: (n: Nivel) => void }) {
  return (
    <div className="niveles" role="radiogroup" aria-label="Dificultad" data-guia="niveles">{ORDEN_NIVELES.map((id, i) => { const n = NIVELES[id]; return (
      <button key={id} type="button" role="radio" aria-checked={nivel === id} onClick={() => { sonar('seleccionar'); onNivel(id) }}>
        <span className="rombos" aria-hidden="true">{ORDEN_NIVELES.map((_, k) => <i key={k} data-lleno={k <= i || undefined} />)}</span><strong>{n.nombre}</strong><em>{n.lema}</em><span>{n.detalle}</span>
      </button>) })}</div>
  )
}
/** Batalla rápida contra la IA: con elegir dificultad y equipo basta; lo demás puede quedar al azar. */
export function Solo() {
  const eqs = useEquipos(), aptos = jugables(eqs.values()), { partida } = usePartida()
  const [nivel, setNivel] = useState<Nivel>(ajustes().nivelIA), [mio, setMio] = useState(aptos[0].id), [suyo, setSuyo] = useState<string | null>(null), [mapa, setMapa] = useState<string>('azar'), [critica, setCritica] = useState<string | null>(null), [muestra, setMuestra] = useState(() => terrenoAlAzar(Math.random))
  const empezarBatalla = () => {
    const a = eqs.get(mio)!, b = suyo ? eqs.get(suyo)! : de(aptos.filter((e) => e.id !== mio).length ? aptos.filter((e) => e.id !== mio) : aptos), propio = comandoIA(a, 'veterano')
    cambiarAjustes({ nivelIA: nivel })
    empezar(crearPartida({
      nombre: `${a.nombre} contra ${b.nombre}`, modo: 'tablero', mapa: mapa === 'azar' ? 'nave' : mapa, terreno: mapa === 'azar' ? muestra : undefined, critica: critica ?? de(criticas).id, ias: [null, nivel],
      bandos: [{ nombre: a.nombre, equipo: a, agentes: listaSugerida(a), objetos: propio.objetos, tactica: propio.tactica }, { nombre: `Rival ${NIVELES[nivel].nombre}`, equipo: b, ...comandoIA(b, nivel) }],
    }))
    sonar('crear')
    ir('partida')
  }
  const Equipos = ({ elegido, onElegir, azar }: { elegido: string | null; onElegir: (id: string | null) => void; azar?: boolean }) => (
    <div className="selector" role="radiogroup" aria-label={azar ? 'Equipo de la IA' : 'Tu equipo'}>
      {azar && <button type="button" role="radio" aria-checked={elegido === null} onClick={() => { sonar('dados'); onElegir(null) }}><Emblema familia="forja" carga="rueda" tam={48} /><span>Al azar</span></button>}
      {aptos.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x.id === elegido} style={estiloTema(x.familia)} onClick={() => { sonar('seleccionar'); onElegir(x.id) }}><Emblema familia={x.familia} carga={x.emblema} tam={48} /><span>{x.nombre}</span></button>)}
    </div>
  )
  return (
    <main className="hoja-pagina solo">
      <div className="titular"><h1>Un jugador</h1><p>Tú contra un comando que mide coberturas, pelea los objetivos y gasta su mando con tus mismas reglas y tus mismos dados.</p></div>
      <section className="pila"><h2>Dificultad</h2><SelectorNivel nivel={nivel} onNivel={setNivel} /></section>
      <div className="solo-bandos"><section className="pila"><h2>Tu equipo</h2><Equipos elegido={mio} onElegir={(id) => setMio(id!)} /></section><section className="pila"><h2>Equipo rival</h2><Equipos azar elegido={suyo} onElegir={setSuyo} /></section></div>
      {aptos.length < 4 && <p className="ayuda">¿Quieres más rivales? <a href="#/importar">Importa los PDF de otros equipos</a> y la IA también sabrá llevarlos.</p>}
      <section className="pila"><h2>Terreno</h2><div className="mapas" role="radiogroup" aria-label="Mapa">
        <button type="button" role="radio" aria-checked={mapa === 'azar'} onClick={() => { sonar('dados'); setMapa('azar'); if (mapa === 'azar') setMuestra(terrenoAlAzar(Math.random)) }}><MiniMapa mapa={muestra} /><strong>Terreno al azar</strong><span>{mapa === 'azar' ? 'Toca otra vez para barajarlo' : 'Un campo nuevo y equilibrado en cada batalla'}</span></button>
        {misiones.mapas.map((m) => <button key={m.id} type="button" role="radio" aria-checked={mapa === m.id} onClick={() => { sonar('seleccionar'); setMapa(m.id) }}><MiniMapa mapa={m as never} /><strong>{m.nombre}</strong><span>{m.texto}</span></button>)}</div></section>
      <section className="pila"><h2>Operación crítica</h2><div className="fila envuelve" role="radiogroup" aria-label="Operación crítica">{[{ id: null, nombre: 'Al azar' }, ...criticas].map((c) => <Boton key={c.nombre} role="radio" aria-checked={critica === c.id} onClick={() => setCritica(c.id)}>{c.nombre}</Boton>)}</div>{critica && <p className="ayuda">{criticas.find((c) => c.id === critica)!.texto}</p>}</section>
      {partida && !partida.instruccion && partida.fase !== 'fin' && <p className="nota mal">Hay una batalla en curso, «{partida.nombre}». Al empezar esta se sustituye. Si quieres conservarla, archívala antes desde su menú.</p>}
      <footer className="crear-pie fila entre"><Boton icono="ajustar" onClick={() => ir('crear/ia')}>Elegir agente por agente</Boton><button type="button" className="lingote" data-guia="empezar-solo" onClick={empezarBatalla}>Empezar batalla</button></footer>
    </main>
  )
}
