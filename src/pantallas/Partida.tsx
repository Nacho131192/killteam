import { useEffect, useMemo, useState } from 'react'
import misiones from '../data/misiones.json'
import type { Lado, Orden } from '../tipos'
import { abandonar, archivar, descargar, deshacer, hacer, terminarInstruccion, usePartida } from '../estado/partida'
import { ir } from '../estado/ruta'
import { sonar } from '../audio/sonido'
import { d3, d6 } from '../motor/dados'
import { normal } from '../motor/reglasArma'
import { agenteDe, armasDe, basicas, controlDe, enemigosEncima, gradoBajas, lesionado, listas, lpaDe, marcador, movDe, otro, penaliza, propuestaCritica, puede, puedenReaccionar, umbralesBajas, unidad, vivas, type Operacion, type Partida, type Unidad } from '../motor/partida'
import { Emblema, estiloTema } from '../ui/emblemas'
import { Ficha } from '../ui/Ficha'
import { Medallon } from '../ui/Retrato'
import { Icono, type NombreIcono } from '../ui/iconos'
import { Boton, BotonSeguro, Contador, Dado, Dialogo, Interruptor } from '../ui/piezas'
import { Combate } from './Combate'
import { ReglasEquipo } from './DetalleEquipo'
import { Disparo } from './Disparo'
import { Compendio } from './Reglas'
import { Tablero } from './Tablero'

const FASES: Record<Partida['fase'], string> = { despliegue: 'Despliegue', iniciativa: 'Iniciativa', gambitos: 'Gambitos', tiroteo: 'Tiroteo', puntuacion: 'Puntuación', fin: 'Final' }
const indice = (u: Unidad) => +u.id.split('-')[1]
export function Cara({ p, u, tam, sinOrden }: { p: Partida; u: Unidad; tam?: number; sinOrden?: boolean }) {
  const a = agenteDe(p, u), e = p.equipos[u.lado]
  return <Medallon equipo={e.id} agente={a.id} familia={e.familia} cabeza={a.cabeza} oficio={a.atributo} semilla={indice(u)} tam={tam} caida={u.caida} usado={p.fase === 'tiroteo' && !u.lista && !u.caida && p.activa?.unidad !== u.id} orden={sinOrden || u.caida ? undefined : u.orden} />
}

export function PantallaPartida({ p, onAjustes, onTutorial }: { p: Partida; onAjustes: () => void; onTutorial: () => void }) {
  const { pasado } = usePartida()
  const [elegida, setElegida] = useState<string | null>(null), [accion, setAccion] = useState<string | null>(null), [pest, setPest] = useState<'mesa' | '0' | '1' | 'registro'>('mesa')
  // El asalto vive aparte de la activación: si el atacante cae, su desenlace sigue en pantalla.
  const [asalto, setAsalto] = useState<'disparar' | 'combatir' | null>(null)
  const [ficha, setFicha] = useState<string | null>(null), [menu, setMenu] = useState(false), [consulta, setConsulta] = useState<null | 'reglas' | 'equipo0' | 'equipo1'>(null), [editar, setEditar] = useState(false), [medir, setMedir] = useState(false), [registro, setRegistro] = useState(false)
  const sel = elegida ? p.unidades.find((u) => u.id === elegida) ?? null : null
  useEffect(() => { setAccion(null) }, [p.activa?.unidad, p.fase])
  useEffect(() => { if (accion === 'disparar' || accion === 'combatir') setAsalto(accion) }, [accion])
  const cerrarAsalto = () => { setAsalto(null); setAccion(null) }
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !document.querySelector('dialog[open]')) { e.preventDefault(); deshacer() } }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [])
  const elegir = (id: string | null) => { setElegida(id); if (id && accion !== 'disparar') setAccion((x) => (x === 'combatir' ? x : null)) }
  const salir = () => { if (p.instruccion) terminarInstruccion(); ir('') }
  return (
    <main className="mesa" data-pest={pest} data-modo={p.modo}>
      <header className="marcador" data-guia="marcador">
        {([0, 1] as Lado[]).map((l) => { const b = p.bandos[l], m = marcador(p, l), e = p.equipos[l]; return (
          <div key={l} className="lado" data-lado={l} data-turno={(['gambitos', 'tiroteo'].includes(p.fase) && p.turno === l) || undefined} style={estiloTema(e.familia)}>
            <Emblema familia={e.familia} carga={e.emblema} tam={44} />
            <div className="lado-nombre"><strong>{b.nombre}</strong><small>{p.iniciativa === l ? 'Tiene la iniciativa' : e.nombre}</small></div>
            <dl><div><dt><abbr title="Puntos de victoria">PV</abbr></dt><dd className="cifra">{m.total}</dd></div><div><dt><abbr title="Puntos de mando">PM</abbr></dt><dd className="cifra">{b.pm}</dd></div></dl>
          </div>) })}
        <div className="centro"><h1>{FASES[p.fase]}</h1><ol aria-label={`Punto de inflexión ${p.punto} de 4`}>{[1, 2, 3, 4].map((n) => <li key={n} data-pasado={n < p.punto || p.fase === 'fin' || undefined} data-actual={(n === p.punto && p.fase !== 'fin') || undefined} />)}</ol><small>Punto {p.punto} de 4</small></div>
      </header>
      <div className="util fila">
        <Boton chico icono="deshacer" data-guia="deshacer" disabled={!pasado.length} onClick={deshacer} mudo aria-label="Deshacer" title="Deshacer (Ctrl+Z)" />
        <Boton chico icono="libro" aria-label="Consultar reglas" title="Consultar reglas" onClick={() => setConsulta('reglas')} />
        {p.modo === 'tablero' && <><Boton chico icono="ajustar" aria-pressed={editar} aria-label="Editar tablero" title="Editar tablero" onClick={() => { setEditar(!editar); setMedir(false); setAccion(null) }} /><Boton chico icono="mapa" aria-pressed={medir} aria-label="Medir distancias" title="Medir distancias" onClick={() => { setMedir(!medir); setEditar(false); setAccion(null) }} /></>}
        <Boton chico icono="registro" className="solo-ancho" aria-pressed={registro} aria-label="Registro" title="Registro" onClick={() => setRegistro(!registro)} />
        <Boton chico icono="volumen" aria-label="Sonido y ajustes" title="Sonido y ajustes" onClick={onAjustes} />
        <Boton chico icono="menu" data-guia="menu" aria-label="Menú de la partida" title="Menú de la partida" onClick={() => setMenu(true)} />
      </div>
      {([0, 1] as Lado[]).map((l) => <Plantel key={l} p={p} l={l} elegida={elegida} onElegir={(id) => { elegir(id); if (innerWidth < 1000) setPest('mesa') }} onFicha={setFicha} onEquipo={() => setConsulta(l ? 'equipo1' : 'equipo0')} />)}
      <div className="centro-mesa">
        {p.modo === 'tablero' ? <Tablero p={p} elegida={elegida} onElegir={elegir} accion={accion} onAccion={setAccion} editar={editar} medir={medir} /> : <Fisica p={p} />}
      </div>
      <section className="muelle" aria-label="Acciones" data-guia="muelle">
        <Muelle p={p} sel={sel} accion={accion} onAccion={setAccion} onFicha={setFicha} onElegir={elegir} />
      </section>
      <Registro p={p} abierto={registro} />
      <nav className="pestanas-mesa" aria-label="Vistas">{([['mesa', 'Mesa', 'mapa'], ['0', p.bandos[0].nombre, 'escudo'], ['1', p.bandos[1].nombre, 'escudo'], ['registro', 'Registro', 'registro']] as [typeof pest, string, NombreIcono][]).map(([id, t, i]) => <button key={id} type="button" aria-current={pest === id || undefined} onClick={() => { sonar('pulsar'); setPest(id) }}><Icono n={i} tam={20} /><span>{t}</span></button>)}</nav>
      {asalto === 'disparar' && <Disparo p={p} sugerido={elegida} onCerrar={cerrarAsalto} />}
      {asalto === 'combatir' && <Combate p={p} sugerido={elegida} onCerrar={cerrarAsalto} />}
      {ficha && <FichaViva p={p} u={unidad(p, ficha)} onCerrar={() => setFicha(null)} />}
      {consulta === 'reglas' && <Dialogo titulo="Reglas en la mesa" onCerrar={() => setConsulta(null)}><Compendio /></Dialogo>}
      {(consulta === 'equipo0' || consulta === 'equipo1') && (() => { const l = consulta === 'equipo0' ? 0 : 1; return <Dialogo titulo={p.equipos[l].nombre} onCerrar={() => setConsulta(null)}><ReglasEquipo e={p.equipos[l]} /></Dialogo> })()}
      {menu && <Dialogo titulo={p.nombre} estrecho onCerrar={() => setMenu(false)} guia="menu-abierto"><div className="pila">
        <p className="apagado">{p.instruccion ? 'Es una batalla de instrucción: no se guarda.' : 'Se guarda sola en este navegador después de cada paso.'}</p>
        {!p.instruccion && <Boton icono="guardar" mudo onClick={() => { if (archivar(p)) setMenu(false) }}>Archivar una copia</Boton>}
        <Boton icono="exportar" onClick={() => { descargar(p.nombre, p); sonar('guardar') }}>Exportar a un archivo</Boton>
        <Boton icono="ayuda" onClick={() => { setMenu(false); onTutorial() }}>Tutorial</Boton>
        <Boton icono="atras" onClick={salir}>{p.instruccion ? 'Terminar la instrucción' : 'Salir a la portada'}</Boton>
        {!p.instruccion && <BotonSeguro icono="basura" seguro="Sí, abandonar y borrar" onConfirmar={() => { abandonar(); ir('') }}>Abandonar la batalla</BotonSeguro>}
      </div></Dialogo>}
    </main>
  )
}

function Plantel({ p, l, elegida, onElegir, onFicha, onEquipo }: { p: Partida; l: Lado; elegida: string | null; onElegir: (id: string) => void; onFicha: (id: string) => void; onEquipo: () => void }) {
  const us = p.unidades.filter((u) => u.lado === l), e = p.equipos[l], bajas = us.filter((u) => u.caida).length
  return (
    <aside className="plantel" data-lado={l} data-guia={`plantel${l}`} style={estiloTema(e.familia)} aria-label={`Comando de ${p.bandos[l].nombre}`}>
      <div className="fila entre"><h2>{e.nombre}</h2><Boton chico icono="libro" aria-label={`Reglas de ${e.nombre}`} onClick={onEquipo} /></div>
      <ul>{us.map((u) => { const a = agenteDe(p, u); return (
        <li key={u.id} data-elegida={elegida === u.id || undefined} data-activa={p.activa?.unidad === u.id || undefined} data-caida={u.caida || undefined}>
          <button type="button" className="unidad" aria-pressed={elegida === u.id} onClick={() => { sonar('seleccionar'); onElegir(u.id) }}>
            <Cara p={p} u={u} tam={50} />
            <span className="unidad-datos"><strong>{u.nombre}</strong><span className="vida" role="img" aria-label={`${u.heridas} de ${a.heridas} heridas`} data-mal={lesionado(p, u) || undefined}><i style={{ width: `${(u.heridas / a.heridas) * 100}%` }} /></span><small className="cifra">{u.caida ? 'Incapacitado' : `${u.heridas}/${a.heridas}`}{!u.caida && Object.entries(u.fichas).map(([k, n]) => <em key={k}>{k}{n > 1 ? ` ${n}` : ''}</em>)}{!u.caida && u.efectos.map((x) => <em key={x.id}>{x.lpa ? `${x.lpa > 0 ? '+' : '−'}1 LPA` : x.nombre}</em>)}</small></span>
          </button>
          <Boton chico icono="ojo" aria-label={`Ver ficha de ${u.nombre}`} onClick={() => onFicha(u.id)} />
        </li>) })}</ul>
      <p className="cifra apagado">{bajas} de {us.length} bajas. Grado {gradoBajas(p, otro(l))} para {p.bandos[otro(l)].nombre}</p>
    </aside>
  )
}
/** En mesa física no hay plano: solo se anota quién controla cada objetivo. */
function Fisica({ p }: { p: Partida }) {
  const mision = misiones.criticas.find((c) => c.id === p.critica)!
  return (
    <div className="fisica losa"><h2>{mision.nombre}</h2><p>{mision.texto}</p><p className="ayuda">Toca cada objetivo para apuntar quién lo controla.</p>
      <div className="fila envuelve">{p.objetivos.map((o, i) => <button key={o.id} type="button" className="objetivo-fisico" style={o.control === null ? undefined : estiloTema(p.equipos[o.control].familia)} data-control={o.control ?? undefined} onClick={() => { const c = o.control === null ? 0 : o.control === 0 ? 1 : null; hacer({ t: 'objetivo', id: o.id, cambio: { control: c } }) }}><span className="cifra">{i + 1}</span><small>{o.control === null ? 'Sin dueño' : p.bandos[o.control].nombre}</small></button>)}</div>
    </div>
  )
}
function Registro({ p, abierto }: { p: Partida; abierto: boolean }) {
  const puntos = [...new Set(p.registro.map((r) => r.punto))].reverse()
  return <aside className="registro" data-abierto={abierto || undefined} aria-label="Registro de la batalla"><h2>Registro</h2>{puntos.map((n) => <section key={n}><h3>Punto {n}</h3><ol reversed>{p.registro.filter((r) => r.punto === n).reverse().map((r) => <li key={r.n} data-tipo={r.tipo} style={r.lado === null ? undefined : estiloTema(p.equipos[r.lado].familia)} data-lado={r.lado ?? undefined}>{r.texto}</li>)}</ol></section>)}</aside>
}

interface PropsMuelle { p: Partida; sel: Unidad | null; accion: string | null; onAccion: (a: string | null) => void; onFicha: (id: string) => void; onElegir: (id: string | null) => void }
function Muelle(m: PropsMuelle) {
  const { p } = m
  switch (p.fase) {
    case 'despliegue': return <Despliegue p={p} />
    case 'iniciativa': return <Iniciativa key={p.punto} p={p} />
    case 'gambitos': return <Gambitos key={`${p.turno}-${p.punto}`} p={p} />
    case 'tiroteo': return p.activa ? <Activacion {...m} /> : <Turno {...m} />
    case 'puntuacion': return <Puntuacion p={p} />
    case 'fin': return <Final p={p} />
  }
}
function Despliegue({ p }: { p: Partida }) {
  const faltan = p.unidades.filter((u) => !u.pos).length
  return <div className="pila"><h2>Desplegad los comandos</h2><p>Por turnos, un tercio cada vez, dentro de vuestra franja de color. Todos empiezan ocultos. Arrastra los medallones para colocarlos.</p><div className="fila envuelve">{([0, 1] as Lado[]).map((l) => <Boton key={l} disabled={!vivas(p, l).some((u) => !u.pos)} style={estiloTema(p.equipos[l].familia)} onClick={() => hacer({ t: 'autodesplegar', lado: l })} mudo>Colocar a {p.bandos[l].nombre}</Boton>)}<Boton mudo tono="fuerte" disabled={faltan > 0} onClick={() => hacer({ t: 'terminarDespliegue' })}>{faltan ? `Faltan ${faltan} por colocar` : 'Terminar despliegue'}</Boton></div></div>
}
function Iniciativa({ p }: { p: Partida }) {
  const [t, setT] = useState<[number, number] | null>(null), empate = t && t[0] === t[1], gana = t && !empate ? ((t[0] > t[1] ? 0 : 1) as Lado) : null
  const decide = empate ? (p.iniciativa === null ? null : otro(p.iniciativa)) : gana
  return (
    <div className="pila"><h2>¿Quién toma la iniciativa?</h2>
      {!t ? <><p>Cada jugador tira un dado. El más alto decide quién empieza.</p><div className="fila envuelve"><Boton mudo tono="fuerte" icono="dados" data-guia="tirar-iniciativa" onClick={() => { sonar('dados'); setT([d6(), d6()]) }}>Tirar por los dos</Boton>{([0, 1] as Lado[]).map((l) => <Boton key={l} mudo onClick={() => hacer({ t: 'iniciativa', ganador: l })}>Empieza {p.bandos[l].nombre}</Boton>)}</div></>
        : <><div className="fila envuelve duelo-dados">{([0, 1] as Lado[]).map((l) => <span key={l} className="fila"><Dado dado={{ valor: t[l], repetido: false }} objetivo={2} retraso={l * 120} etiqueta={p.bandos[l].nombre} /><strong>{p.bandos[l].nombre}</strong></span>)}</div>
          <p>{decide === null ? 'Empate en el primer punto: repetid la tirada.' : `${empate ? 'Empate. ' : ''}Decide ${p.bandos[decide].nombre}.`}</p>
          <div className="fila envuelve">{decide === null ? <Boton mudo tono="fuerte" icono="dados" onClick={() => { sonar('dados'); setT([d6(), d6()]) }}>Repetir</Boton> : ([0, 1] as Lado[]).map((l) => <Boton key={l} mudo tono={l === decide ? 'fuerte' : undefined} data-guia={l === decide ? 'elegir-iniciativa' : undefined} onClick={() => hacer({ t: 'iniciativa', ganador: l, tiradas: t })}>Empieza {p.bandos[l].nombre}</Boton>)}</div></>}
    </div>
  )
}
/** Coste real de un ardid según lo que haya en mesa. */
function costeArdid(p: Partida, l: Lado, id: string, pm: number) {
  const hay = (patron: RegExp) => vivas(p, l).filter((u) => agenteDe(p, u).habilidades.some((h) => patron.test(normal(h.nombre))))
  if (id === 'contagio' && hay(/^icono del contagio/).some((u) => u.pos && (l === 0 ? u.pos.x > 15 : u.pos.x < 15))) return 0
  return pm
}
function Ardides({ p, l, fase }: { p: Partida; l: Lado; fase: 'estrategia' | 'tiroteo' }) {
  const b = p.bandos[l], xs = p.equipos[l].ardides.filter((a) => a.fase === fase)
  return <div className="ardides">{xs.map((a) => { const c = costeArdid(p, l, a.id, a.pm), usado = b.ardides.includes(a.id), no = usado ? 'Usado' : b.pm < c ? 'Sin PM' : a.id === 'reubicarse' && p.punto === 1 ? 'No en el punto 1' : a.id === 'tomar-la-iniciativa' && p.iniciativa === l ? 'Tienes la iniciativa' : null; return <article key={a.id} className="vitela carta" data-usado={usado || undefined}><h3>{a.nombre}</h3><p>{a.texto}</p><Boton chico mudo disabled={!!no} onClick={() => hacer({ t: 'ardid', lado: l, id: a.id, pm: c })}>{no ?? `Usar por ${c} PM`}</Boton></article> })}</div>
}
function Gambitos({ p }: { p: Partida }) {
  const l = p.turno, b = p.bandos[l], e = p.equipos[l], [ids, setIds] = useState<string[]>([]), [secreto, setSecreto] = useState(false)
  const veterano = vivas(p, l).some((u) => agenteDe(p, u).habilidades.some((h) => /^liderazgo veterano/.test(normal(h.nombre)))), max = veterano ? 2 : 1
  return (
    <div className="pila" style={estiloTema(e.familia)}>
      <div className="fila entre envuelve"><h2>{b.nombre}: gambito o pasar</h2><Boton mudo tono="fuerte" data-guia="pasar" onClick={() => hacer({ t: 'pasar', lado: l })}>{p.pases ? 'Pasar y empezar el tiroteo' : 'Pasar'}</Boton></div>
      {p.punto === 1 && !b.primaria && (secreto ? <div className="losa pila"><p>Elige tu operación primaria. Al final sumarás la mitad de lo que saques con ella.</p><div className="fila envuelve">{([['critica', 'Crítica'], ['tactica', 'Táctica'], ['bajas', 'Bajas']] as [Operacion, string][]).map(([o, t]) => <Boton key={o} mudo onClick={() => { hacer({ t: 'primaria', lado: l, op: o }); setSecreto(false) }}>{t}</Boton>)}</div></div> : <Boton icono="ocultar" onClick={() => setSecreto(true)}>Elegir operación primaria en secreto</Boton>)}
      {e.gambitos && !b.gambitos.length && <div className="losa pila"><div className="fila entre envuelve"><h3>{e.gambitos.nombre}</h3><span className="apagado">Elige {max === 2 ? 'hasta 2, sin coste' : '1, sin coste'}</span></div><div className="fila envuelve">{e.gambitos.opciones.map((g) => <Boton key={g.id} chico aria-pressed={ids.includes(g.id)} title={g.texto} onClick={() => setIds(ids.includes(g.id) ? ids.filter((x) => x !== g.id) : [...ids, g.id].slice(-max))}>{g.nombre}</Boton>)}</div>{ids.map((i) => <p key={i} className="ayuda">{e.gambitos!.opciones.find((g) => g.id === i)!.texto}</p>)}<Boton mudo tono="fuerte" disabled={!ids.length} onClick={() => hacer({ t: 'gambito', lado: l, ids })}>Aplicar</Boton></div>}
      <Ardides p={p} l={l} fase="estrategia" />
    </div>
  )
}
function Turno({ p, sel, onFicha, onElegir }: PropsMuelle) {
  const l = p.turno, b = p.bandos[l], quedan = listas(p, l), reac = puedenReaccionar(p, l)
  const suya = sel && sel.lado === l && !sel.caida ? sel : null
  const activar = (orden: Orden) => { hacer({ t: 'activar', unidad: suya!.id, orden }) }
  if (!quedan.length) return (
    <div className="pila" style={estiloTema(p.equipos[l].familia)}><h2>{b.nombre} puede reaccionar</h2><p>Ya ha usado a todos. Un agente puede hacer gratis una acción de 1 PA, sin mover más de 2".</p>
      <div className="fila envuelve">{reac.map((u) => <button key={u.id} type="button" className="blanco" onClick={() => { onElegir(u.id); hacer({ t: 'reaccionar', unidad: u.id }) }}><Cara p={p} u={u} tam={46} /><span><strong>{u.nombre}</strong><small>Reaccionar</small></span></button>)}<Boton onClick={() => hacer({ t: 'sinReaccion' })}>No reaccionar</Boton></div></div>)
  return (
    <div className="pila" style={estiloTema(p.equipos[l].familia)}>
      <div className="fila entre envuelve"><h2>Turno de {b.nombre}</h2><span className="cifra apagado">{quedan.length} listos</span></div>
      {suya?.lista ? <div className="activar fila envuelve"><Cara p={p} u={suya} tam={76} sinOrden /><div className="crece"><h3>{suya.nombre}</h3><p>Dale una orden para activarlo.{suya.fichas.veneno ? ' El veneno le hará 1 de daño.' : ''}</p></div>
        <div className="fila envuelve" data-guia="ordenes"><Boton mudo tono="fuerte" icono="trabar" onClick={() => activar('trabar')}>Trabarse</Boton><Boton mudo icono="ocultar" onClick={() => activar('ocultar')}>Ocultarse</Boton><Boton icono="ojo" aria-label="Ver ficha" onClick={() => onFicha(suya.id)} /></div></div>
        : <><p>{suya ? `${suya.nombre} ya se ha activado. Elige a otro.` : 'Elige a un agente listo, aquí o en el tablero.'}</p><div className="tira" data-guia="listos">{quedan.map((u) => <button key={u.id} type="button" onClick={() => { sonar('seleccionar'); onElegir(u.id) }}><Cara p={p} u={u} tam={62} /><span>{u.nombre}</span></button>)}</div></>}
      <details><summary>Ardides de tiroteo ({b.pm} PM)</summary><Ardides p={p} l={l} fase="tiroteo" /></details>
    </div>
  )
}
function Activacion({ p, accion, onAccion, onFicha }: PropsMuelle) {
  const a = p.activa!, u = unidad(p, a.unidad), ag = agenteDe(p, u), lpa = a.reaccion ? 1 : lpaDe(p, u), mesa = p.modo === 'mesa', encima = enemigosEncima(p, u)
  const [granada, setGranada] = useState(false)
  const usar = (id: string) => {
    const b = basicas.find((x) => x.id === id)!
    if (id === 'disparar' || id === 'combatir') { sonar('pulsar'); onAccion(id); return }
    if (b.mueve && !mesa) { sonar('pulsar'); onAccion(accion === id ? null : id); return }
    if (id === 'recoger' && !mesa) { const o = p.objetivos.filter((x) => !x.portador && u.pos).sort((x, y) => Math.hypot(x.x - u.pos!.x, x.y - u.pos!.y) - Math.hypot(y.x - u.pos!.x, y.y - u.pos!.y))[0]; hacer({ t: 'accion', id, nombre: b.nombre, pa: b.pa }); if (o) hacer({ t: 'objetivo', id: o.id, cambio: { portador: u.id, x: u.pos!.x, y: u.pos!.y }, texto: `${u.nombre} recoge el objetivo ${p.objetivos.indexOf(o) + 1}` }, { agrupar: true, mudo: true }); return }
    if (id === 'colocar') { const o = p.objetivos.find((x) => x.portador === u.id); hacer({ t: 'accion', id, nombre: b.nombre, pa: b.pa }); if (o) hacer({ t: 'objetivo', id: o.id, cambio: { portador: null }, texto: `${u.nombre} suelta el objetivo ${p.objetivos.indexOf(o) + 1}` }, { agrupar: true, mudo: true }); return }
    if (id === 'mision' && p.critica === 'ceniza') { const o = p.objetivos.find((x) => controlDe(p, x) === u.lado && (mesa || (u.pos && Math.hypot(x.x - u.pos.x, x.y - u.pos.y) < 2.6))); if (o) { hacer({ t: 'accion', id, nombre: b.nombre, pa: b.pa }); hacer({ t: 'objetivo', id: o.id, cambio: { marca: u.lado }, texto: `${u.nombre} marca el objetivo ${p.objetivos.indexOf(o) + 1}` }, { agrupar: true }); return } }
    hacer({ t: 'accion', id, nombre: b.nombre, pa: b.pa })
    if (b.mueve) sonar('mover')
  }
  const objetos = p.bandos[u.lado].equipo, humo = objetos.some((o) => /humo|mixtas$/.test(o) && !/explosivas/.test(o)) || ag.habilidades.some((h) => /^equipo adaptable/.test(normal(h.nombre)))
  const aturde = objetos.some((o) => /aturdidoras|granadas-mixtas/.test(o)) || ag.habilidades.some((h) => /^equipo adaptable/.test(normal(h.nombre)))
  const visibles = basicas.filter((b) => (b.id !== 'guardia' || p.cerrado))
  return (
    <div className="pila" style={estiloTema(p.equipos[u.lado].familia)}>
      <div className="activa-cab fila envuelve">
        <Cara p={p} u={u} tam={78} />
        <div className="crece"><h2>{u.nombre}</h2><p className="fila envuelve"><span>{a.reaccion ? 'Reacciona' : u.orden === 'trabar' ? 'Trabado' : 'Oculto'}</span><span className="cifra">{u.heridas}/{ag.heridas} heridas</span><span className="cifra">{movDe(p, u)}" mov.</span>{!!encima?.length && <span className="alerta">Enemigo encima</span>}</p>
          <span className="pas" role="img" aria-label={`${lpa - a.pa} de ${lpa} puntos de acción`}>{Array.from({ length: Math.max(lpa, a.pa) }, (_, i) => <i key={i} data-gastado={i < a.pa || undefined} />)}<small>PA</small></span></div>
        <div className="fila envuelve"><Boton icono="ojo" onClick={() => onFicha(u.id)}>Ficha</Boton><Boton mudo tono={a.pa >= lpa ? 'fuerte' : undefined} icono="check" data-guia="terminar" onClick={() => { sonar('fase'); hacer({ t: 'terminarActivacion' }, { mudo: true }) }}>Terminar</Boton></div>
      </div>
      <div className="acciones" data-guia="acciones">{visibles.map((b) => { const x = puede(p, b.id, b.pa); return <button key={b.id} type="button" className="accion" aria-pressed={accion === b.id} disabled={!x.ok} title={b.texto} onClick={() => usar(b.id)}><Icono n={b.id as NombreIcono} tam={26} /><strong>{b.nombre}</strong><small className="cifra">{x.ok ? `${b.pa} PA` : x.motivo}</small></button> })}
        {ag.acciones.map((c) => { const id = `u-${normal(c.nombre)}`, veces = a.hechas.filter((h) => h === id).length, x = veces >= (c.veces ?? 1) ? { ok: false, motivo: 'Ya la ha hecho' } : !c.cercaDeEnemigo && encima?.length ? { ok: false, motivo: 'Tiene un enemigo encima' } : puede(p, c.como ?? (c.veces ? `${id}-${veces}` : id), c.pa); return <button key={c.nombre} type="button" className="accion unica" disabled={!x.ok} title={c.texto} onClick={() => { hacer({ t: 'accion', id, nombre: c.nombre, pa: c.pa, como: c.como }); onFicha(u.id) }}><Icono n="unica" tam={26} /><strong>{c.nombre}</strong><small className="cifra">{x.ok ? `${c.pa} PA` : x.motivo}</small></button> })}
        {(humo || aturde) && <button type="button" className="accion" disabled={!puede(p, 'granada', 1).ok || !!encima?.length} onClick={() => setGranada(true)}><Icono n="unica" tam={26} /><strong>Granada especial</strong><small className="cifra">{puede(p, 'granada', 1).motivo ?? '1 PA'}</small></button>}
      </div>
      <details><summary>Ardides de tiroteo: {([u.lado, otro(u.lado)] as Lado[]).map((l) => `${p.bandos[l].nombre} ${p.bandos[l].pm} PM`).join(', ')}</summary>{([u.lado, otro(u.lado)] as Lado[]).map((l) => <div key={l} className="pila" style={estiloTema(p.equipos[l].familia)}><h3>{p.bandos[l].nombre}</h3><Ardides p={p} l={l} fase="tiroteo" /></div>)}</details>
      {granada && <Granada p={p} u={u} humo={humo} aturde={aturde} onCerrar={() => setGranada(false)} />}
    </div>
  )
}
function Granada({ p, u, humo, aturde, onCerrar }: { p: Partida; u: Unidad; humo: boolean; aturde: boolean; onCerrar: () => void }) {
  const [dist, setDist] = useState(4), rivales = vivas(p, otro(u.lado)), [marcadas, setMarcadas] = useState<string[]>(() => (u.pos ? rivales.filter((e) => e.pos && Math.hypot(e.pos.x - u.pos!.x, e.pos.y - u.pos!.y) <= 4.2).map((e) => e.id) : []))
  const gastar = (n: string) => hacer({ t: 'accion', id: 'granada', nombre: n, pa: 1 })
  return (
    <Dialogo titulo="Granada especial" estrecho onCerrar={onCerrar}><div className="pila">
      {humo && <section className="losa pila"><h3>De humo</h3><p>Se coloca a 6" o menos y ofusca a quien esté dentro por completo.</p>{u.pos && <div className="fila entre"><span>Distancia hacia el rival</span><Contador etiqueta="Distancia" valor={dist} min={1} max={6} onCambio={setDist} /></div>}<Boton tono="fuerte" onClick={() => { gastar('Granada de humo'); if (u.pos) hacer({ t: 'marcador', tipo: 'humo', lado: u.lado, pos: { x: Math.max(1, Math.min(29, u.pos.x + (u.lado ? -dist : dist))), y: u.pos.y } }, { agrupar: true }); onCerrar() }}>Lanzar humo</Boton><p className="ayuda">Después puedes quitar el marcador desde Editar tablero.</p></section>}
      {aturde && <section className="losa pila"><h3>Aturdidora</h3><p>Marca a los enemigos que estén a 3" o menos. Cada uno tira 1D6 y con 3+ pierde 1 LPA.</p>{rivales.map((e) => <Interruptor key={e.id} activo={marcadas.includes(e.id)} onCambio={(v) => setMarcadas(v ? [...marcadas, e.id] : marcadas.filter((x) => x !== e.id))}>{e.nombre}</Interruptor>)}<Boton tono="fuerte" mudo disabled={!marcadas.length} onClick={() => { sonar('dados'); gastar('Granada aturdidora'); for (const id of marcadas) { const t = d6(); if (t >= 3) hacer({ t: 'efecto', unidad: id, efecto: { id: 'aturdido', nombre: `Aturdido (${t}): −1 LPA`, lpa: -1, caduca: 'activacion' } }, { agrupar: true, mudo: true }); else hacer({ t: 'nota', texto: `${unidad(p, id).nombre} aguanta la aturdidora (${t})` }, { agrupar: true, mudo: true }) } onCerrar() }}>Lanzar aturdidora</Boton></section>}
    </div></Dialogo>
  )
}
function Puntuacion({ p }: { p: Partida }) {
  const mision = misiones.criticas.find((c) => c.id === p.critica)!, i = p.punto - 1
  return (
    <div className="pila"><h2>Puntuad el punto {p.punto}</h2><p>{p.punto < 2 ? 'En el primer punto casi nada puntúa. Revisadlo y seguid.' : `${mision.nombre}: ${mision.texto}`}</p>
      <div className="puntuar">{([0, 1] as Lado[]).map((l) => { const b = p.bandos[l], t = misiones.tacticas.find((x) => x.id === b.tactica)!; return (
        <section key={l} className="losa pila" style={estiloTema(p.equipos[l].familia)}><h3>{b.nombre}</h3>
          <div className="fila entre"><span>Operación crítica{p.punto > 1 && mision.auto !== 'manual' && <small className="ayuda"> (propuesta: {propuestaCritica(p, l)})</small>}</span><Contador etiqueta={`PV críticos de ${b.nombre}`} valor={b.pv.critica[i]} max={6} onCambio={(v) => hacer({ t: 'puntuar', lado: l, op: 'critica', punto: p.punto, pv: v })} /></div>
          <div className="fila entre"><span>Operación táctica</span><Contador etiqueta={`PV tácticos de ${b.nombre}`} valor={b.pv.tactica[i]} max={6} onCambio={(v) => hacer({ t: 'puntuar', lado: l, op: 'tactica', punto: p.punto, pv: v })} /></div>
          <details><summary>Ver mi táctica secreta</summary><p><strong>{t.nombre}.</strong> {t.texto}</p></details>
          <p className="ayuda">Bajas: grado {gradoBajas(p, l)}. Umbrales: {umbralesBajas(p.bandos[otro(l)].inicial).join(', ')}.</p>
        </section>) })}</div>
      <Boton mudo tono="fuerte" onClick={() => hacer({ t: 'cerrarPunto' })}>{p.punto >= 4 ? 'Terminar la batalla' : `Empezar el punto ${p.punto + 1}`}</Boton></div>
  )
}
function Final({ p }: { p: Partida }) {
  const m = [marcador(p, 0), marcador(p, 1)], g = m[0].total === m[1].total ? null : m[0].total > m[1].total ? 0 : 1
  const nombres: Record<Operacion, string> = { critica: 'crítica', tactica: 'táctica', bajas: 'bajas' }
  return (
    <div className="vitela final"><h2>{g === null ? 'Empate: la ceniza no elige' : `Victoria de ${p.bandos[g].nombre}`}</h2>
      <table><thead><tr><th scope="col">Operación</th>{p.bandos.map((b, l) => <th key={l} scope="col">{b.nombre}</th>)}</tr></thead><tbody>{([['critica', 'Crítica'], ['tactica', 'Táctica'], ['bajas', 'Bajas'], ['primaria', 'Primaria'], ['total', 'Total']] as const).map(([k, t]) => <tr key={k} data-total={k === 'total' || undefined}><th scope="row">{t}</th>{m.map((x, l) => <td key={l} className="cifra">{x[k]}{k === 'primaria' && p.bandos[l].primaria && <small> ({nombres[p.bandos[l].primaria!]})</small>}</td>)}</tr>)}</tbody></table>
      <div className="fila envuelve"><Boton mudo icono="guardar" onClick={() => archivar(p)}>Archivar</Boton><Boton icono="exportar" onClick={() => descargar(p.nombre, p)}>Exportar</Boton><Boton tono="fuerte" onClick={() => { if (p.instruccion) terminarInstruccion(); ir('crear') }}>Otra batalla</Boton></div></div>
  )
}
/** Ficha dentro de la partida, con sus heridas, fichas y efectos. */
function FichaViva({ p, u, onCerrar }: { p: Partida; u: Unidad; onCerrar: () => void }) {
  const a = agenteDe(p, u), e = p.equipos[u.lado], [n, setN] = useState(1), armas = useMemo(() => armasDe(p, u), [p, u]), lpaMod = u.efectos.some((x) => x.id === 'lpa+') ? 1 : 0
  const herir = (x: number) => hacer({ t: 'dano', unidad: u.id, dano: x, fuente: 'a mano' }), curar = (x: number, f = 'a mano') => hacer({ t: 'curar', unidad: u.id, heridas: x, fuente: f })
  return (
    <Dialogo titulo={u.nombre} onCerrar={onCerrar} guia="ficha">
      <div className="pila" style={estiloTema(e.familia)}>
        <div className="losa controles">
          <div className="fila envuelve" data-guia="heridas"><strong className="cifra vidas">{u.heridas}/{a.heridas}</strong><Contador etiqueta="Cantidad" valor={n} min={1} max={30} onCambio={setN} /><Boton mudo tono="peligro" icono="gota" disabled={u.caida} onClick={() => herir(n)}>Herir {n}</Boton><Boton mudo icono="corazon" disabled={u.heridas >= a.heridas} onClick={() => curar(n)}>Curar {n}</Boton>{/botiquin/.test(e.agentes.flatMap((x) => x.acciones).map((x) => normal(x.nombre)).join()) && !u.caida && u.heridas < a.heridas && <Boton mudo icono="dados" onClick={() => curar(d3() + d3(), 'botiquín, 2D3')}>Curar 2D3</Boton>}</div>
          <div className="fila envuelve">
            <Boton chico mudo aria-pressed={u.orden === 'trabar'} onClick={() => hacer({ t: 'orden', unidad: u.id, orden: 'trabar' })}>Trabarse</Boton><Boton chico mudo aria-pressed={u.orden === 'ocultar'} onClick={() => hacer({ t: 'orden', unidad: u.id, orden: 'ocultar' })}>Ocultarse</Boton>
            <Boton chico mudo aria-pressed={!!u.fichas.veneno} onClick={() => hacer({ t: 'ficha', unidad: u.id, ficha: 'veneno', cambio: u.fichas.veneno ? -1 : 1 })}>Veneno</Boton>
            <Boton chico mudo aria-pressed={!!u.fichas.escaneado} onClick={() => hacer({ t: 'ficha', unidad: u.id, ficha: 'escaneado', cambio: u.fichas.escaneado ? -1 : 1 })}>Escaneado</Boton>
            <Boton chico mudo aria-pressed={!!lpaMod} onClick={() => hacer(lpaMod ? { t: 'quitarEfecto', unidad: u.id, id: 'lpa+' } : { t: 'efecto', unidad: u.id, efecto: { id: 'lpa+', nombre: '+1 LPA', lpa: 1, caduca: 'activacion' } })}>+1 LPA</Boton>
            <Boton chico mudo aria-pressed={u.efectos.some((x) => x.id === 'aturdido')} onClick={() => hacer(u.efectos.some((x) => x.id === 'aturdido') ? { t: 'quitarEfecto', unidad: u.id, id: 'aturdido' } : { t: 'efecto', unidad: u.id, efecto: { id: 'aturdido', nombre: '−1 LPA', lpa: -1, caduca: 'activacion' } })}>−1 LPA</Boton>
            {e.gambitos?.opciones.map((g) => { const id = `g-${g.id}`, si = u.efectos.some((x) => x.id === id); return <Boton key={id} chico mudo aria-pressed={si} title="Orden táctica: solo para este agente" onClick={() => hacer(si ? { t: 'quitarEfecto', unidad: u.id, id } : { t: 'efecto', unidad: u.id, efecto: { id, nombre: g.nombre, caduca: 'punto' } })}>{g.nombre}</Boton> })}
          </div>
        </div>
        <Ficha equipo={e} agente={a} armas={armas} titulo={u.nombre === a.nombre ? undefined : `${u.nombre}, ${a.nombre.toLowerCase()}`} lpa={lpaDe(p, u)} mov={movDe(p, u)} heridas={`${u.heridas}/${a.heridas}`} penaliza={penaliza(p, u)} editable />
      </div>
    </Dialogo>
  )
}
