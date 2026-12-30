import { useEffect, useMemo, useRef, useState } from 'react'
import misiones from '../data/misiones.json'
import { useEquipos } from '../estado/equipos'
import { empezar, usePartida } from '../estado/partida'
import { ajustes, cambiarAjustes } from '../estado/ajustes'
import { ir } from '../estado/ruta'
import { comandoIA } from '../ia/decidir'
import { NIVELES, ORDEN_NIVELES } from '../ia/niveles'
import { terrenoAlAzar } from '../motor/azar'
import { preajustes, type Preajuste } from '../motor/preajustes'
import { useHistorial, visible } from '../estado/historial'
import { useCuenta } from '../cuenta/cuenta'
import { crearPartida, listaSugerida, validarLista, type Nivel } from '../motor/partida'
import { sonar } from '../audio/sonido'
import { normal } from '../motor/reglasArma'
import type { Equipo } from '../tipos'
import { MiniMapa } from '../tablero/Plano'
import { Emblema, estiloTema, temaDe } from '../ui/emblemas'
import { Escena, Lingote, useEquipoVisto } from '../ui/escena'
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
/** Emblemas para elegir equipo. Con muchos equipos aparece un buscador. */
export function SelectorEquipo({ equipos, elegido, onElegir, azar, etiqueta }: { equipos: Equipo[]; elegido: string | null; onElegir: (id: string | null) => void; azar?: boolean; etiqueta: string }) {
  const [q, setQ] = useState(''), muchos = equipos.length > 10, f = normal(q), xs = equipos.filter((x) => !f || normal(x.nombre).includes(f) || normal(temaDe(x.familia).nombre).includes(f)), caja = useRef<HTMLDivElement>(null)
  // El elegido siempre a la vista al abrir.
  useEffect(() => { const c = caja.current, b = c?.querySelector<HTMLElement>('[aria-checked="true"]'); if (c && b) c.scrollTop = b.offsetTop - c.clientHeight / 2 + b.clientHeight / 2 }, [])
  return (
    <div className="pila">
      {muchos && <label><span className="oculto-visual">Buscar equipo</span><input className="entrada" type="search" placeholder={`Buscar entre ${equipos.length} equipos, por nombre o familia`} value={q} onChange={(e) => setQ(e.target.value)} /></label>}
      <div ref={caja} className="selector" data-muchos={muchos || undefined} role="radiogroup" aria-label={etiqueta}>
        {azar && !f && <button type="button" role="radio" aria-checked={elegido === null} onClick={() => { sonar('dados'); onElegir(null) }}><Emblema familia="forja" carga="rueda" tam={48} /><span>Al azar</span></button>}
        {xs.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x.id === elegido} style={estiloTema(x.familia)} onClick={() => { sonar('seleccionar'); onElegir(x.id) }}><Emblema familia={x.familia} carga={x.emblema} tam={48} /><span>{x.nombre}</span></button>)}
        {!xs.length && <p className="nota">Ningún equipo coincide con «{q}».</p>}
      </div>
    </div>
  )
}
/** Listas rápidas del equipo y las que haya guardado esta persona. */
export function SelectorLista({ equipo, elegida, onElegir }: { equipo: Equipo; elegida: string; onElegir: (id: string, l: Pick<Preajuste, 'agentes' | 'objetos' | 'tactica'>) => void }) {
  const h = useHistorial(), mias = h.listas.filter((l) => l.equipo === equipo.id && visible(l, h.dueno) && !validarLista(equipo, l.agentes.filter((s) => equipo.agentes.some((a) => a.id === s.agente)), l.objetos).length)
  return (
    <div className="listas-rapidas" role="radiogroup" aria-label="Lista">
      {preajustes(equipo).map((x) => <button key={x.id} type="button" role="radio" aria-checked={elegida === x.id} onClick={() => { sonar('seleccionar'); onElegir(x.id, x) }}><strong>{x.nombre}</strong><span>{x.texto}</span></button>)}
      {mias.map((l) => <button key={l.id} type="button" role="radio" aria-checked={elegida === l.id} onClick={() => { sonar('seleccionar'); onElegir(l.id, { agentes: l.agentes, objetos: l.objetos, tactica: l.tactica ?? preajustes(equipo)[0].tactica }) }}><strong>{l.nombre}</strong><span>Tu lista: {l.agentes.length} agentes, {l.objetos.length} objetos.</span></button>)}
    </div>
  )
}
/** Batalla rápida contra la IA: con elegir dificultad y equipo basta; lo demás puede quedar al azar. */
export function Solo() {
  const eqs = useEquipos(), aptos = useMemo(() => jugables(eqs.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [eqs]), { partida } = usePartida(), c = useCuenta(), ver = useEquipoVisto()
  const [nivel, setNivel] = useState<Nivel>(ajustes().nivelIA), [mio, setMio] = useState(() => ajustes().equipo && eqs.has(ajustes().equipo!) ? ajustes().equipo! : 'kasrkin'), [suyo, setSuyo] = useState<string | null>(null), [mapa, setMapa] = useState<string>('azar'), [critica, setCritica] = useState<string | null>(null), [muestra, setMuestra] = useState(() => terrenoAlAzar(Math.random)), [lista, setLista] = useState(() => preajustes(eqs.get(mio) ?? aptos[0])[0]), [lado, setLado] = useState<'mio' | 'suyo'>('mio')
  const a = eqs.get(mio) ?? aptos[0], b = suyo ? eqs.get(suyo)! : null, viva = partida && !partida.instruccion && partida.fase !== 'fin' ? partida : null, nombre = c.perfil?.alias ?? a.nombre
  const elegirMio = (id: string) => { setMio(id); setLista(preajustes(eqs.get(id)!)[0]) }
  const empezarBatalla = () => {
    const otros = aptos.filter((e) => e.id !== a.id), r = b ?? de(otros.length ? otros : aptos)
    cambiarAjustes({ nivelIA: nivel, equipo: a.id })
    empezar(crearPartida({
      nombre: `${a.nombre} contra ${r.nombre}`, modo: 'tablero', mapa: mapa === 'azar' ? 'nave' : mapa, terreno: mapa === 'azar' ? muestra : undefined, critica: critica ?? de(criticas).id, ias: [null, nivel],
      bandos: [{ nombre, equipo: a, agentes: lista.agentes, objetos: lista.objetos, tactica: lista.tactica }, { nombre: `Rival ${NIVELES[nivel].nombre}`, equipo: r, ...comandoIA(r, nivel) }],
    }))
    sonar('crear')
    ir('partida')
  }
  return (
    <Escena arte="estrategia" clase="solo" titulo="Un jugador" dato="Contra la IA, con las mismas reglas y los mismos dados para los dos." volver={{ a: 'jugar', texto: 'Modos' }} pie={<Lingote data-guia="empezar-solo" onClick={empezarBatalla}>Empezar batalla</Lingote>}>
      <section className="enfrentados-grandes" aria-label="Quién contra quién">
        <button type="button" aria-expanded={lado === 'mio'} style={estiloTema(a.familia)} onClick={() => { sonar('pulsar'); setLado('mio') }}><Emblema familia={a.familia} carga={a.emblema} tam={104} /><span><strong>{a.nombre}</strong><small>Tu equipo</small></span></button>
        <span className="contra" aria-hidden="true">contra</span>
        <button type="button" aria-expanded={lado === 'suyo'} style={estiloTema(b?.familia ?? 'forja')} onClick={() => { sonar('pulsar'); setLado('suyo') }}><Emblema familia={b ? ver(b.id).familia : 'forja'} carga={b ? b.emblema : 'rueda'} tam={104} /><span><strong>{b?.nombre ?? 'Al azar'}</strong><small>Rival {NIVELES[nivel].nombre}</small></span></button>
        <div className="losa">{lado === 'mio' ? <SelectorEquipo etiqueta="Tu equipo" equipos={aptos} elegido={a.id} onElegir={(id) => elegirMio(id!)} /> : <SelectorEquipo etiqueta="Equipo rival" azar equipos={aptos} elegido={suyo} onElegir={setSuyo} />}</div>
      </section>
      <section className="pila"><h2>Dificultad</h2><SelectorNivel nivel={nivel} onNivel={setNivel} /></section>
      <section className="pila"><h2>Tu lista</h2><SelectorLista equipo={a} elegida={lista.id} onElegir={(id, l) => setLista({ ...lista, ...l, id })} /></section>
      <section className="pila"><h2>Terreno</h2><div className="mapas" role="radiogroup" aria-label="Mapa">
        <button type="button" role="radio" aria-checked={mapa === 'azar'} onClick={() => { sonar('dados'); setMapa('azar'); if (mapa === 'azar') setMuestra(terrenoAlAzar(Math.random)) }}><MiniMapa mapa={muestra} /><strong>Terreno al azar</strong><span>{mapa === 'azar' ? 'Toca otra vez para barajarlo' : 'Un campo nuevo y equilibrado en cada batalla'}</span></button>
        {misiones.mapas.filter((m) => m.terreno.length > 0).map((m) => <button key={m.id} type="button" role="radio" aria-checked={mapa === m.id} onClick={() => { sonar('seleccionar'); setMapa(m.id) }}><MiniMapa mapa={m as never} /><strong>{m.nombre}</strong><span>{m.texto}</span></button>)}</div></section>
      <section className="pila"><h2>Operación crítica</h2><div className="fila envuelve" role="radiogroup" aria-label="Operación crítica">{[{ id: null, nombre: 'Al azar' }, ...criticas].map((x) => <Boton key={x.nombre} role="radio" aria-checked={critica === x.id} onClick={() => setCritica(x.id)}>{x.nombre}</Boton>)}</div>{critica && <p className="nota">{criticas.find((x) => x.id === critica)!.texto}</p>}</section>
      <div className="fila entre envuelve">{viva ? <p className="ayuda">«{viva.nombre}» sigue a medias. Al empezar esta se archivará para que puedas retomarla.</p> : <span />}<Boton icono="ajustar" onClick={() => ir('crear/ia')}>Elegir agente por agente</Boton></div>
    </Escena>
  )
}
