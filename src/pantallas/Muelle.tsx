import { Fragment, useEffect, useRef, useState } from 'react'
import misiones from '../data/misiones.json'
import type { AccionUnica, Lado } from '../tipos'
import { encadenar, hacer } from '../estado/partida'
import { mando } from '../red/sesion'
import { sonar } from '../audio/sonido'
import { d3, d6 } from '../motor/dados'
import { radioPeana, separacion } from '../motor/geometria'
import { normal } from '../motor/reglasArma'
import { GUIADAS } from '../motor/unicas'
import { accionMarcador } from '../motor/resolver'
import { esDeIA } from '../ia/piloto'
import { activables, activar, agenteDe, aunNoEntra, basicas, costeBasica, costeUnica, limitePA, reaccionOculta, disco, enemigosEncima, fuenteGranada, gradoBajas, motivoReserva, movDe, objetosDisponibles, otro, propuestaCritica, propuestaTactica, puede, puedenReaccionar, umbralesBajas, unidad, vivas, type Operacion, type Partida, type Suceso, type Unidad } from '../motor/partida'
import type { Colocable, Intencion } from '../tablero/intencion'
import { estiloTema } from '../ui/emblemas'
import { Icono, type NombreIcono } from '../ui/iconos'
import { Bandeja } from '../ui/Bandeja'
import { Boton, Contador, Dialogo } from '../ui/piezas'
import { apuntarVacio, PanelApuntar, PanelTrabar, trabarVacio } from './Apuntar'
import { Cara } from './Cara'
import { PanelIA } from './PanelIA'
import { conClaves } from '../motor/requisitos'
import { usable, usar } from '../motor/usos'
import { cuandoSeOfrece, MarcasPropias, PanelTanda, PanelUsos } from './Usos'

export interface PropsMuelle { p: Partida; sel: Unidad | null; elegida: string | null; intencion: Intencion; setIntencion: (i: Intencion) => void; onFicha: (id: string) => void; onElegir: (id: string | null) => void }
export function Muelle(m: PropsMuelle) {
  const { p, intencion: i } = m
  if (p.fase === 'tiroteo' && p.activa && !p.asalto) {
    if (i?.t === 'apuntar') return <PanelApuntar p={p} i={i} setI={m.setIntencion} elegida={m.elegida} onElegir={m.onElegir} />
    if (i?.t === 'trabar') return <PanelTrabar p={p} i={i} setI={m.setIntencion} elegida={m.elegida} onElegir={m.onElegir} />
  }
  if (p.activa?.libre && !p.asalto) return <Activacion {...m} />
  if (p.tanda) return <PanelTanda p={p} onElegir={m.onElegir} />
  switch (p.fase) {
    case 'despliegue': return <Despliegue {...m} />
    case 'iniciativa': return <Iniciativa key={p.punto} p={p} />
    case 'gambitos': return <Gambitos key={`${p.turno}-${p.punto}`} {...m} />
    case 'tiroteo': return p.activa ? <Activacion {...m} /> : <Turno {...m} />
    case 'puntuacion': return <Puntuacion p={p} />
    case 'fin': return null
  }
}
const Espera = ({ p, l, que }: { p: Partida; l: Lado; que: string }) => esDeIA(p, l) ? <PanelIA p={p} /> : <div className="pila espera" role="status" style={estiloTema(p.equipos[l].familia)}><h2>Turno de {p.bandos[l].nombre}</h2><p>{que}</p></div>

/** Piezas de equipo que se colocan antes de la batalla, con cuántas quedan por poner. */
function porColocar(p: Partida, l: Lado): { que: Colocable; quedan: number }[] {
  const b = p.bandos[l], medidas: Record<string, [number, number]> = { alambre: [3, 0.5], barricada: [2.6, 0.6], 'barricada-pesada': [2.6, 0.8] }
  return objetosDisponibles(p.equipos[l]).filter((o) => b.equipo.includes(o.id) && (o.marcador || o.terreno)).map((o) => {
    const clave = `puesto:${o.id}`, n = (o.id === 'u-barricadas' ? 2 : 1) - (b.usosEquipo[clave] ?? 0), m = o.terreno ? medidas[o.terreno] : null
    return { quedan: n, que: { nombre: o.nombre.replace(/^\d+ /, ''), tipo: o.marcador ?? o.terreno!, lado: l, radio: m ? 1.3 : 0.6, max: null, desde: null, terreno: m ? { an: m[0], al: m[1] } : undefined, antes: [{ t: 'usarObjeto', lado: l, objeto: clave }] as Suceso[], ayuda: o.texto } }
  }).filter((x) => x.quedan > 0)
}
function Despliegue({ p, setIntencion }: PropsMuelle) {
  const faltan = p.unidades.filter((u) => !u.pos && !u.reserva).length, piezas = ([0, 1] as Lado[]).filter(mando).flatMap((l) => porColocar(p, l))
  return (
    <div className="pila"><h2>{p.ias ? 'Despliega tu comando' : 'Desplegad los comandos'}</h2><p>{p.ias ? 'Coloca un tercio de tus agentes en tu franja de color y la IA responderá con el suyo, y así hasta terminar. Todos empiezan ocultos.' : 'Por turnos, un tercio cada vez, dentro de vuestra franja de color. Todos empiezan ocultos.'} Arrastra los medallones para colocarlos.</p>
      <div className="fila envuelve">{([0, 1] as Lado[]).filter(mando).map((l) => { const us = vivas(p, l), hay = us.some((u) => !u.pos && !u.reserva); return <Fragment key={l}>{p.ias && <Boton mudo tono={hay ? 'fuerte' : undefined} disabled={!hay} data-guia="tercio" onClick={() => hacer({ t: 'autodesplegar', lado: l, cuantos: Math.ceil(us.length / 3) })}>Colocar un tercio</Boton>}<Boton disabled={!hay} style={estiloTema(p.equipos[l].familia)} onClick={() => hacer({ t: 'autodesplegar', lado: l })} mudo>{p.ias ? 'Colocarlos todos' : `Colocar a ${p.bandos[l].nombre}`}</Boton></Fragment> })}<Boton mudo tono={faltan ? undefined : 'fuerte'} disabled={faltan > 0} onClick={() => hacer({ t: 'terminarDespliegue' })}>{faltan ? `Faltan ${faltan} por colocar` : 'Terminar despliegue'}</Boton></div>
      {([0, 1] as Lado[]).filter(mando).map((l) => { const r = p.equipos[l].reserva, us = r ? vivas(p, l).filter((u) => !u.pos && (u.reserva || !motivoReserva(p, u))) : []; return r && us.length > 0 && <div key={`r${l}`} className="losa pila"><h3>{r.nombre}</h3><p className="ayuda">{r.obligatoria ? 'Estos agentes esperan fuera y entran al activarse.' : 'Pueden esperar fuera y entrar al activarse.'} Cómo y por dónde entran está en las reglas del equipo.</p><div className="fila envuelve">{us.map((u) => <Boton key={u.id} chico aria-pressed={!!u.reserva} onClick={() => hacer({ t: 'reserva', unidad: u.id, si: !u.reserva })}>{u.nombre}</Boton>)}</div></div> })}
      {piezas.length > 0 && <div className="losa pila"><h3>Equipo por colocar</h3><div className="fila envuelve">{piezas.map(({ que, quedan }) => <Boton key={`${que.lado}${que.nombre}`} chico icono="mas" title={que.ayuda} style={estiloTema(p.equipos[que.lado].familia)} onClick={() => setIntencion({ t: 'colocar', que, punto: null })}>{que.nombre}{quedan > 1 ? ` (${quedan})` : ''}</Boton>)}</div></div>}
    </div>
  )
}
function Iniciativa({ p }: { p: Partida }) {
  const t = p.tirada, empate = t && t[0] === t[1], gana = t && !empate ? ((t[0] > t[1] ? 0 : 1) as Lado) : null
  const decide = empate ? (p.iniciativa === null ? null : otro(p.iniciativa)) : gana
  const elige = decide !== null && esDeIA(p, decide), rodada = useRef(!t), [quieta, setQuieta] = useState(!!t)
  const tirar = () => { rodada.current = true; setQuieta(false); hacer({ t: 'tirada', valores: [d6(), d6()] }) }
  const elegir = (l: Lado) => hacer({ t: 'iniciativa', ganador: l, humos: p.marcadores.filter((m) => m.tipo === 'humo').map(() => d3()) })
  return (
    <div className="pila"><h2>¿Quién toma la iniciativa?</h2>
      {!t ? <><p>Cada jugador tira un dado. El más alto decide quién empieza.</p><div className="fila envuelve"><Boton mudo tono="fuerte" icono="dados" data-guia="tirar-iniciativa" onClick={tirar}>Tirar por los dos</Boton>{([0, 1] as Lado[]).filter(() => mando(0) && mando(1)).map((l) => <Boton key={l} mudo onClick={() => elegir(l)}>Empieza {p.bandos[l].nombre}</Boton>)}</div></>
        : <><div className="duelo-dados"><strong>{p.bandos[0].nombre}</strong><Bandeja key={t.join()+p.punto+p.rev} dados={t.map((valor) => ({ valor, repetido: false }))} objetivo={2} resultados={gana === null ? ['normal', 'normal'] : gana ? ['fallo', 'critico'] : ['critico', 'fallo']} familias={p.equipos.map((e) => e.familia)} etiquetas={p.bandos.map((b) => b.nombre)} animar={rodada.current} ordena={false} onQuieta={setQuieta} /><strong>{p.bandos[1].nombre}</strong></div>
          {quieta && <><p>{decide === null ? 'Empate en el primer punto: repetid la tirada.' : `${empate ? 'Empate. ' : ''}${elige ? `${p.bandos[decide].nombre} está decidiendo…` : `Decide ${p.bandos[decide].nombre}.`}`}</p>
          <div className="fila envuelve">{decide === null ? <Boton mudo tono="fuerte" icono="dados" onClick={tirar}>Repetir</Boton> : ([0, 1] as Lado[]).map((l) => <Boton key={l} mudo disabled={!mando(decide)} tono={l === decide ? 'fuerte' : undefined} onClick={() => elegir(l)}>Empieza {p.bandos[l].nombre}</Boton>)}</div></>}</>}
    </div>
  )
}
/** Coste real de un ardid según lo que haya en mesa. */
function costeArdid(p: Partida, l: Lado, id: string, pm: number) {
  const icono = vivas(p, l).some((u) => u.pos && (l === 0 ? u.pos.x > 15 : u.pos.x < 15) && agenteDe(p, u).habilidades.some((h) => /^icono del contagio/.test(normal(h.nombre))))
  return id === 'contagio' && icono ? 0 : pm
}
/** Ardides que dejan un marcador en mesa: al usarlos se elige dónde. */
const CON_MARCADOR: Record<string, { tipo: string; radio: number; nombre: string }> = { 'barrer-area': { tipo: 'barrer', radio: 5, nombre: 'Barrer área' }, 'nube-de-moscas': { tipo: 'moscas', radio: 1, nombre: 'Nube de moscas' } }
function Ardides({ p, l, fase, setIntencion }: { p: Partida; l: Lado; fase: 'estrategia' | 'tiroteo'; setIntencion: (i: Intencion) => void }) {
  // Los que se gastan desde el panel como siempre; el resto se ofrece en su momento o desde sus tarjetas.
  const b = p.bandos[l], xs = p.equipos[l].ardides.filter((a) => a.fase === fase), propio = (id: string) => usable(p, l, id)
  const usar = (id: string, pm: number) => { const m = CON_MARCADOR[id], s: Suceso = { t: 'ardid', lado: l, id, pm }; if (m && p.modo === 'tablero') setIntencion({ t: 'colocar', que: { ...m, lado: l, max: null, desde: null, unico: true, antes: [s] }, punto: null }); else hacer(s) }
  const suyos = xs.filter((a) => !(fase === 'estrategia' && propio(a.id)?.uso.en === 'gambito') && !['turno', 'activacion'].includes(propio(a.id)?.uso.en ?? ''))
  return <div className="ardides"><PanelUsos p={p} l={l} momentos={fase === 'estrategia' ? ['gambito'] : ['turno']} setIntencion={setIntencion} />{suyos.map((a) => { const espera = fase === 'tiroteo' && propio(a.id), c = costeArdid(p, l, a.id, a.pm), usado = b.ardides.includes(a.id), no = !mando(l) ? 'De tu rival' : usado ? 'Usado' : espera ? cuandoSeOfrece(espera) : b.pm < c ? 'Sin PM' : a.id === 'reubicarse' && p.punto === 1 ? 'No en el punto 1' : a.id === 'tomar-la-iniciativa' && p.iniciativa === l ? 'Tienes la iniciativa' : null; return <article key={a.id} className="vitela carta" data-usado={usado || undefined}><h3>{a.nombre}</h3><p>{a.texto || 'Texto en el PDF de este equipo. Impórtalo para leerlo aquí.'}</p><Boton chico mudo disabled={!!no} onClick={() => usar(a.id, c)}>{no ?? `Usar por ${c} PM`}</Boton></article> })}</div>
}
function Gambitos({ p, setIntencion }: PropsMuelle) {
  const l = p.turno, b = p.bandos[l], e = p.equipos[l], [ids, setIds] = useState<string[]>([]), [secreto, setSecreto] = useState(false)
  if (!mando(l)) return <Espera p={p} l={l} que="Está eligiendo un gambito o pasando." />
  const veterano = vivas(p, l).some((u) => agenteDe(p, u).habilidades.some((h) => /^liderazgo veterano/.test(normal(h.nombre)))), max = veterano ? 2 : 1
  return (
    <div className="pila" style={estiloTema(e.familia)}>
      <div className="fila entre envuelve"><h2>{b.nombre}: gambito o pasar</h2><Boton mudo tono="fuerte" data-guia="pasar" onClick={() => hacer({ t: 'pasar', lado: l })}>{p.pases ? 'Pasar y empezar el tiroteo' : 'Pasar'}</Boton></div>
      {p.punto === 1 && !b.primaria && (secreto ? <div className="losa pila"><p>Elige tu operación primaria. Al final sumarás la mitad de lo que saques con ella.</p><div className="fila envuelve">{([['critica', 'Crítica'], ['tactica', 'Táctica'], ['bajas', 'Bajas']] as [Operacion, string][]).map(([o, t]) => <Boton key={o} mudo onClick={() => { hacer({ t: 'primaria', lado: l, op: o }); setSecreto(false) }}>{t}</Boton>)}</div></div> : <Boton icono="ocultar" onClick={() => setSecreto(true)}>Elegir operación primaria en secreto</Boton>)}
      {e.gambitos && !b.gambitos.length && <div className="losa pila"><div className="fila entre envuelve"><h3>{e.gambitos.nombre}</h3><span className="apagado">Elige {max === 2 ? 'hasta 2, sin coste' : '1, sin coste'}</span></div><div className="fila envuelve">{e.gambitos.opciones.map((g) => <Boton key={g.id} chico aria-pressed={ids.includes(g.id)} title={g.texto} onClick={() => setIds(ids.includes(g.id) ? ids.filter((x) => x !== g.id) : [...ids, g.id].slice(-max))}>{g.nombre}</Boton>)}</div>{ids.map((i) => <p key={i} className="ayuda">{e.gambitos!.opciones.find((g) => g.id === i)!.texto}</p>)}<Boton mudo tono="fuerte" disabled={!ids.length} onClick={() => hacer({ t: 'gambito', lado: l, ids })}>Aplicar</Boton></div>}
      <MarcasPropias p={p} l={l} setIntencion={setIntencion} />
      <Ardides p={p} l={l} fase="estrategia" setIntencion={setIntencion} />
    </div>
  )
}
function Turno({ p, sel, onFicha, onElegir, setIntencion }: PropsMuelle) {
  const l = p.turno, b = p.bandos[l], quedan = activables(p, l), reac = puedenReaccionar(p, l), suya = sel && sel.lado === l && !sel.caida ? sel : null
  const ardides = ([l, otro(l)] as Lado[]).filter(mando).map((x) => <details key={x}><summary>Ardides de tiroteo de {p.bandos[x].nombre} ({p.bandos[x].pm} PM)</summary><Ardides p={p} l={x} fase="tiroteo" setIntencion={setIntencion} /></details>)
  if (!mando(l)) return <><Espera p={p} l={l} que={quedan.length ? 'Está eligiendo a quién activar.' : 'Está decidiendo si reacciona.'} />{ardides}</>
  if (!quedan.length) return (
    <div className="pila" style={estiloTema(p.equipos[l].familia)}><h2>{b.nombre} puede reaccionar</h2><p>Ya ha usado a todos. Un agente puede hacer gratis una acción de 1 PA, sin mover más de 2".</p>
      <div className="fila envuelve">{reac.map((u) => <button key={u.id} type="button" className="blanco" onClick={() => { onElegir(u.id); const x = reaccionOculta(p, u); encadenar([...(x ? usar(p, x, { u }).sucesos : []), { t: 'reaccionar', unidad: u.id }]) }}><Cara p={p} u={u} tam={46} /><span><strong>{u.nombre}</strong><small>{reaccionOculta(p, u) ? `Reaccionar con ${reaccionOculta(p, u)!.nombre}` : 'Reaccionar'}</small></span></button>)}<Boton onClick={() => hacer({ t: 'sinReaccion' })}>No reaccionar</Boton></div></div>)
  return (
    <div className="pila" style={estiloTema(p.equipos[l].familia)}>
      <div className="fila entre envuelve"><h2>Turno de {b.nombre}</h2><span className="cifra apagado">{quedan.length} listos</span></div>
      {p.siguiente?.ya && <div className="losa fila entre envuelve"><p>Ahora le toca a <strong>{unidad(p, p.siguiente.unidad).nombre}</strong>, antes que al rival.</p><Boton chico onClick={() => hacer({ t: 'ceder', lado: l })}>Dejar que siga el rival</Boton></div>}
      {suya?.lista ? <div className="activar fila envuelve"><Cara p={p} u={suya} tam={76} sinOrden /><div className="crece"><h3>{suya.nombre}</h3><p>Dale una orden para activarlo.{suya.fichas.veneno ? ' El veneno le hará 1 de daño.' : ''}</p></div>
        <div className="fila envuelve" data-guia="ordenes"><Boton mudo tono="fuerte" icono="trabar" onClick={() => hacer(activar(p, suya, 'trabar'))}>Trabarse</Boton><Boton mudo icono="ocultar" onClick={() => hacer(activar(p, suya, 'ocultar'))}>Ocultarse</Boton><Boton icono="ojo" aria-label="Ver ficha" onClick={() => onFicha(suya.id)} /></div></div>
        : <><p>{suya ? `${suya.nombre} ya se ha activado. Elige a otro.` : 'Elige a un agente listo, aquí o en el tablero.'}</p><div className="tira" data-guia="listos">{quedan.map((u) => <button key={u.id} type="button" onClick={() => { sonar('seleccionar'); onElegir(u.id) }}><Cara p={p} u={u} tam={62} /><span>{u.nombre}</span></button>)}</div></>}
      {ardides}
      {p.ias && <PanelIA p={p} />}
    </div>
  )
}
/** Acciones que el teclado y los botones comparten. */
export function usarAccion(p: Partida, id: string, intencion: Intencion, setIntencion: (i: Intencion) => void) {
  const b = basicas.find((x) => x.id === id), a = p.activa
  if (!b || !a || p.asalto) return
  const u = unidad(p, a.unidad), x = puede(p, id), mesa = p.modo === 'mesa'
  if (!mando(u.lado) || !x.ok) { sonar('error'); return }
  if (id === 'disparar') { sonar('pulsar'); setIntencion(apuntarVacio(null)); return }
  if (id === 'combatir') { sonar('pulsar'); setIntencion(trabarVacio()); return }
  if (b.mueve && !mesa && u.pos) { sonar('pulsar'); setIntencion(intencion?.t === 'mover' && intencion.accion === id ? null : { t: 'mover', accion: id, ruta: [u.pos] }); return }
  setIntencion(null)
  if (id === 'recoger' || id === 'colocar' || id === 'mision') { const xs = accionMarcador(p, id); if (xs) encadenar(xs); else sonar('error'); return }
  if (hacer({ t: 'accion', id, nombre: b.nombre, pa: costeBasica(p, u, id) }) && b.mueve) sonar('mover')
}

function AccionGuiada({ p, u, c, onCerrar }: { p: Partida; u: Unidad; c: AccionUnica; onCerrar: () => void }) {
  const g = GUIADAS[normal(c.nombre)], [opcion, setOpcion] = useState(''), d = disco(p, u), ops = g.opciones?.(p, u.lado) ?? []
  const candidatos = p.unidades.filter((o) => !o.caida && (g.quien === 'amigo' ? o.lado === u.lado && !(g.otro && o.id === u.id) : g.quien === 'enemigo' ? o.lado !== u.lado : g.quien === 'cerca' ? o.id !== u.id : false)).filter((o) => { const e = disco(p, o); return g.rango === null || p.modo === 'mesa' || !d || !e || separacion(d, e) <= g.rango }), [marcados, setMarcados] = useState<string[]>(() => (g.quien === 'cerca' && p.modo === 'tablero' ? candidatos.map((x) => x.id) : []))
  const lanzar = (os: Unidad[]) => { if (!hacer({ t: 'accion', id: `u-${normal(c.nombre)}`, nombre: c.nombre, pa: c.pa, como: c.como })) return; sonar('dados'); g.hace(p, u, os, opcion).forEach((s) => hacer(s, { agrupar: true, mudo: s.t !== 'dano' })); onCerrar() }
  return (
    <Dialogo titulo={c.nombre} estrecho onCerrar={onCerrar}><div className="pila">
      <p>{c.texto}</p>
      {ops.length > 0 && <div className="fila envuelve">{ops.map((o) => <Boton key={o.id} chico aria-pressed={opcion === o.id} onClick={() => setOpcion(o.id)}>{o.nombre}</Boton>)}</div>}
      {g.quien !== 'si' && !candidatos.length && <p className="nota mal">No hay nadie a {g.rango}" o menos.</p>}
      {g.quien !== 'si' && <div className="blancos">{candidatos.map((o) => <button key={o.id} type="button" className="blanco" aria-pressed={marcados.includes(o.id) || undefined} disabled={ops.length > 0 && !opcion} onClick={() => (g.quien === 'cerca' ? setMarcados((v) => (v.includes(o.id) ? v.filter((x) => x !== o.id) : [...v, o.id])) : lanzar([o]))}><Cara p={p} u={o} tam={46} /><span><strong>{o.nombre}</strong><small className="cifra">{o.heridas}/{agenteDe(p, o).heridas} heridas</small></span></button>)}</div>}
      {(g.quien === 'si' || g.quien === 'cerca') && <Boton tono="fuerte" mudo disabled={g.quien === 'cerca' && !marcados.length} onClick={() => lanzar(candidatos.filter((o) => marcados.includes(o.id)))}>Hacer por {c.pa} PA</Boton>}
    </div></Dialogo>
  )
}
function Activacion({ p, intencion, setIntencion, onFicha }: PropsMuelle) {
  const a = p.activa!, u = unidad(p, a.unidad), ag = agenteDe(p, u), lpa = a.libre ? 0 : limitePA(p), encima = enemigosEncima(p, u), [guiada, setGuiada] = useState<AccionUnica | null>(null), [aturde, setAturde] = useState(false)
  const cabecera = <div className="crece"><h2>{u.nombre}</h2><p className="fila envuelve"><span>{a.libre ? a.libre.nombre : a.reaccion ? 'Reacciona' : u.orden === 'trabar' ? 'Trabado' : 'Oculto'}</span><span className="cifra">{u.heridas}/{ag.heridas} heridas</span><span className="cifra">{movDe(p, u)}" mov.</span>{!!encima?.length && <span className="alerta">Enemigo encima</span>}</p>
    <span className="pas" role="img" aria-label={`${Math.max(0, lpa - a.pa)} de ${lpa} puntos de acción`}>{Array.from({ length: Math.max(lpa, a.pa) }, (_, i) => <i key={i} data-gastado={i < a.pa || undefined} />)}<small>PA</small></span></div>
  if (esDeIA(p, u.lado)) return <PanelIA p={p}>{cabecera}</PanelIA>
  if (!mando(u.lado)) return <div className="pila" style={estiloTema(p.equipos[u.lado].familia)}><div className="activa-cab fila envuelve"><Cara p={p} u={u} tam={78} />{cabecera}<Boton icono="ojo" onClick={() => onFicha(u.id)}>Ficha</Boton></div><p className="apagado">Juega {p.bandos[u.lado].nombre}. Verás cada acción en cuanto la haga.</p><Ardides p={p} l={otro(u.lado)} fase="tiroteo" setIntencion={setIntencion} /></div>
  if (p.modo === 'tablero' && !u.pos) {
    const r = p.equipos[u.lado].reserva, pronto = u.reserva ? aunNoEntra(p, u) : null, puesto = !!r?.marca && p.marcadores.some((m) => m.tipo === r.marca!.tipo && m.lado === u.lado), mitad = (q: { x: number }) => ((u.lado ? q.x - 0.4 < 15 : q.x + 0.4 > 15) ? 'Tiene que quedar entero en tu territorio' : null), antes: Suceso[] = r && u.reserva && r.pa ? [{ t: 'accion', id: 'entrar', nombre: 'Entrar en la mesa', pa: r.pa, como: r.como }] : []
    return <div className="pila" style={estiloTema(p.equipos[u.lado].familia)}><div className="activa-cab fila envuelve"><Cara p={p} u={u} tam={72} />{cabecera}<Boton icono="ojo" onClick={() => onFicha(u.id)}>Ficha</Boton></div>
      {pronto ? <><p>{pronto}. {r?.marca && !puesto ? `Coloca tu ${r.marca.nombre.toLowerCase()} entero en tu territorio y termina: quedará usado.` : 'Termina: quedará usado.'}</p>
        <div className="fila envuelve">{r?.marca && !puesto && <Boton tono="fuerte" aria-pressed={intencion?.t === 'colocar'} onClick={() => setIntencion({ t: 'colocar', punto: null, que: { nombre: r.marca!.nombre, tipo: r.marca!.tipo, lado: u.lado, radio: 0.4, max: null, desde: null, unico: true, pega: mitad, ayuda: 'Toca un punto de tu territorio.' } })}>Colocar el marcador</Boton>}<Boton mudo tono={!r?.marca || puesto ? 'fuerte' : undefined} onClick={() => { setIntencion(null); if (hacer({ t: 'terminarActivacion' }, { mudo: true })) sonar('fase') }}>Terminar</Boton></div></> : <>
      <p>Espera fuera de la mesa. Si entra ahora, colócalo donde permita su regla; si no, termina y quedará usado.{r?.tope ? ` En esta activación gasta ${r.tope.pa} PA y mueve ${r.tope.mov}" como mucho.` : ''}</p>
      <div className="fila envuelve"><Boton tono="fuerte" aria-pressed={intencion?.t === 'colocar'} onClick={() => setIntencion({ t: 'colocar', punto: null, que: { nombre: u.nombre, tipo: 'agente', lado: u.lado, radio: radioPeana(ag.peana), max: null, desde: null, unidad: u.id, antes, ayuda: 'Toca dónde entra en la mesa.' } })}>Entrar en la mesa{r?.pa ? ` (${r.pa} PA)` : ''}</Boton><Boton mudo onClick={() => { setIntencion(null); if (hacer({ t: 'terminarActivacion' }, { mudo: true })) sonar('fase') }}>Terminar</Boton></div></>}</div>
  }
  const humo = fuenteGranada(p, u, 'humo'), aturdidora = fuenteGranada(p, u, 'aturdidora'), libre = !encima?.length, granada = puede(p, 'granada', 1), motivo = (x: { ok: boolean; motivo?: string }) => (!libre ? 'Tiene un enemigo encima' : x.motivo ?? '1 PA')
  const lanzarHumo = () => { const s: Suceso[] = [{ t: 'accion', id: 'granada', nombre: 'Granada de humo', pa: 1 }, { t: 'usarObjeto', lado: u.lado, ...humo! }]; if (p.modo === 'mesa') s.forEach((x, k) => hacer(x, { agrupar: k > 0 })); else setIntencion({ t: 'colocar', punto: null, que: { nombre: 'Humo', tipo: 'humo', lado: u.lado, radio: 1, max: 6 + radioPeana(ag.peana), desde: u.pos, antes: s, ayuda: 'Toca un punto a 6" o menos: el humo ocupará 1" alrededor.' } }) }
  const mina = ag.habilidades.some((h) => /^mina de fusion/.test(normal(h.nombre))) && !p.marcadores.some((m) => m.tipo === 'mina-fusion' && m.lado === u.lado) && !u.usos['mina-fusion']
  return (
    <div className="pila" style={estiloTema(p.equipos[u.lado].familia)}>
      <div className="activa-cab fila envuelve"><Cara p={p} u={u} tam={72} />{cabecera}<div className="fila envuelve"><Boton icono="ojo" onClick={() => onFicha(u.id)}>Ficha</Boton><Boton mudo tono={a.pa >= lpa ? 'fuerte' : undefined} icono="check" data-guia="terminar" onClick={() => { setIntencion(null); if (hacer({ t: 'terminarActivacion' }, { mudo: true })) sonar('fase') }}>Terminar</Boton></div></div>
      {a.libre && <p className="ayuda">Acción gratis{a.libre.max ? `, ${a.libre.max}" como mucho` : ''}. Hazla o termina.</p>}
      <div className="acciones" data-guia="acciones">{basicas.filter((b) => (b.id !== 'guardia' || p.cerrado) && (!a.libre || a.libre.acciones.includes(b.id))).map((b) => { const x = puede(p, b.id); return <button key={b.id} type="button" className="accion" aria-pressed={intencion?.t === 'mover' && intencion.accion === b.id} disabled={!x.ok} title={b.texto} onClick={() => usarAccion(p, b.id, intencion, setIntencion)}><Icono n={b.id as NombreIcono} tam={26} /><strong>{b.nombre}</strong><small className="cifra">{x.ok ? `${costeBasica(p, u, b.id)} PA` : x.motivo}</small></button> })}
        {(a.libre ? [] : ag.acciones).map((c0) => { const c = { ...c0, pa: costeUnica(p, u, c0) }; const id = `u-${normal(c.nombre)}`, veces = a.hechas.filter((h) => h === id).length, enPunto = p.registro.some((r) => c.vecesPorPunto && r.punto === p.punto && r.lado === u.lado && r.texto.startsWith(`${u.nombre}: ${c.nombre}`)), x = veces >= (c.veces ?? 1) ? { ok: false, motivo: 'Ya la ha hecho' } : enPunto ? { ok: false, motivo: 'Una vez por punto' } : !c.cercaDeEnemigo && !libre ? { ok: false, motivo: 'Tiene un enemigo encima' } : puede(p, c.como ?? (c.veces ? `${id}-${veces}` : id), c.pa); return <button key={c.nombre} type="button" className="accion unica" disabled={!x.ok} title={c.texto} onClick={() => { if (GUIADAS[normal(c.nombre)]) { sonar('pulsar'); setGuiada(c) } else if (hacer({ t: 'accion', id, nombre: c.nombre, pa: c.pa, como: c.como })) onFicha(u.id) }}><Icono n="unica" tam={26} /><strong>{c.nombre}</strong><small className="cifra">{x.ok ? `${c.pa} PA` : x.motivo}</small></button> })}
        {humo && !a.libre && <button type="button" className="accion" disabled={!granada.ok || !libre} onClick={lanzarHumo}><Icono n="gota" tam={26} /><strong>Granada de humo</strong><small className="cifra">{motivo(granada)}</small></button>}
        {aturdidora && !a.libre && <button type="button" className="accion" disabled={!puede(p, 'aturdidora', 1).ok || !libre} onClick={() => { sonar('pulsar'); setAturde(true) }}><Icono n="unica" tam={26} /><strong>Granada aturdidora</strong><small className="cifra">{motivo(puede(p, 'aturdidora', 1))}</small></button>}
        {mina && !a.libre && <button type="button" className="accion unica" disabled={!puede(p, 'colocar-mina', 1).ok || !libre} onClick={() => setIntencion({ t: 'colocar', punto: null, que: { nombre: 'Mina de fusión', tipo: 'mina-fusion', lado: u.lado, radio: 0.8, max: 1 + radioPeana(ag.peana) + 0.8, desde: u.pos, antes: [{ t: 'accion', id: 'colocar-mina', nombre: 'Colocar mina de fusión', pa: 1 }, { t: 'usarArma', unidad: u.id, arma: 'mina-fusion' }], ayuda: 'Toca un punto junto al agente. Después puede Correr gratis.' } })}><Icono n="colocar" tam={26} /><strong>Mina de fusión</strong><small className="cifra">1 PA</small></button>}
      </div>
      {!a.libre && <PanelUsos p={p} l={u.lado} momentos={['activacion']} u={u} setIntencion={setIntencion} solo />}
      <MarcasPropias p={p} l={u.lado} setIntencion={setIntencion} />
      {!a.libre && ([u.lado, otro(u.lado)] as Lado[]).filter(mando).map((l) => <details key={l} style={estiloTema(p.equipos[l].familia)}><summary>Ardides de tiroteo de {p.bandos[l].nombre} ({p.bandos[l].pm} PM)</summary><Ardides p={p} l={l} fase="tiroteo" setIntencion={setIntencion} /></details>)}
      {guiada && <AccionGuiada p={p} u={u} c={guiada} onCerrar={() => setGuiada(null)} />}
      {aturde && <Aturdidora p={p} u={u} fuente={aturdidora!} onCerrar={() => setAturde(false)} />}
    </div>
  )
}
/** Cada enemigo a 3" o menos tira 1D6: 3+ lo aturde, o 2+ si es blanco válido. */
function Aturdidora({ p, u, fuente, onCerrar }: { p: Partida; u: Unidad; fuente: { objeto?: string; clave?: string }; onCerrar: () => void }) {
  const d = disco(p, u), rivales = vivas(p, otro(u.lado)).filter((e) => { const x = disco(p, e); return p.modo === 'mesa' || (d && x && separacion(d, x) <= 3) }), [marcados, setMarcados] = useState<string[]>(() => (p.modo === 'tablero' ? rivales.map((e) => e.id) : []))
  const lanzar = () => {
    if (!hacer({ t: 'accion', id: 'aturdidora', nombre: 'Granada aturdidora', pa: 1 })) return
    sonar('dados')
    const g = { agrupar: true, mudo: true }
    hacer({ t: 'usarObjeto', lado: u.lado, ...fuente }, g)
    for (const id of marcados) { const e = unidad(p, id), t = d6(), valido = e.orden === 'trabar', cae = t >= (valido ? 2 : 3); hacer(cae ? { t: 'efecto', unidad: id, efecto: { id: 'aturdido', nombre: `Aturdido (${t}): −1 LPA`, lpa: -1, caduca: 'activacion' } } : { t: 'nota', texto: `${e.nombre} aguanta la aturdidora (${t})` }, g); const hiere = p.equipos[u.lado].equipo.find((o) => fuente.objeto?.startsWith(`${o.id}:`))?.granadas?.hiere; if (hiere && t >= 3) hacer({ t: 'dano', unidad: id, dano: conClaves(agenteDe(p, e), [hiere]) ? t : Math.ceil(t / 2), fuente: 'granada antipsíquicos' }, { agrupar: true }) }
    onCerrar()
  }
  return <Dialogo titulo="Granada aturdidora" estrecho onCerrar={onCerrar}><div className="pila"><p>Cada enemigo a 3" o menos tira 1D6: con 3 o más pierde 1 LPA (con 2 o más si está Trabado y a la vista).</p>{!rivales.length && <p className="nota mal">No hay enemigos a 3" o menos.</p>}<div className="blancos">{rivales.map((e) => <button key={e.id} type="button" className="blanco" aria-pressed={marcados.includes(e.id)} onClick={() => setMarcados((v) => (v.includes(e.id) ? v.filter((x) => x !== e.id) : [...v, e.id]))}><Cara p={p} u={e} tam={46} /><span><strong>{e.nombre}</strong></span></button>)}</div><Boton tono="fuerte" mudo disabled={!marcados.length} onClick={lanzar}>Lanzar</Boton></div></Dialogo>
}
export function Puntuacion({ p }: { p: Partida }) {
  const mision = misiones.criticas.find((c) => c.id === p.critica)!, i = p.punto - 1
  // Contra la IA, la propuesta táctica de la persona se apunta sola al llegar; se puede corregir.
  useEffect(() => { const l = ([0, 1] as Lado[]).find((x) => p.ias && mando(x)), t = l === undefined ? null : propuestaTactica(p, l); if (l !== undefined && t && !p.bandos[l].pv.tactica[i]) hacer({ t: 'puntuar', lado: l, op: 'tactica', punto: p.punto, pv: t }, { mudo: true, agrupar: true }) }, [p.id, p.punto])
  // Antes de cerrar se apunta lo que le corresponda a la IA, aunque la persona vaya más deprisa que ella.
  const cerrar = () => {
    const l = ([0, 1] as Lado[]).find((x) => esDeIA(p, x)), t = l === undefined ? null : propuestaTactica(p, l), apunta = l !== undefined && t !== null && p.bandos[l].pv.tactica[i] !== t
    if (apunta) hacer({ t: 'puntuar', lado: l!, op: 'tactica', punto: p.punto, pv: t! }, { ia: true, mudo: true })
    hacer({ t: 'cerrarPunto' }, { agrupar: apunta })
  }
  return (
    <div className="pila"><h2>Puntuad el punto {p.punto}</h2><p>{p.punto < 2 ? 'En el primer punto casi nada puntúa. Revisadlo y seguid.' : `${mision.nombre}: ${mision.texto}`}</p>
      <div className="puntuar">{([0, 1] as Lado[]).map((l) => { const b = p.bandos[l], t = misiones.tacticas.find((x) => x.id === b.tactica)!; return (
        <section key={l} className="losa pila" style={estiloTema(p.equipos[l].familia)}><h3>{b.nombre}</h3>
          <div className="fila entre"><span>Operación crítica{p.punto > 1 && mision.auto !== 'manual' && <small className="ayuda"> (propuesta: {propuestaCritica(p, l)})</small>}</span><Contador etiqueta={`PV críticos de ${b.nombre}`} valor={b.pv.critica[i]} max={mando(l) ? 6 : b.pv.critica[i]} min={mando(l) ? 0 : b.pv.critica[i]} onCambio={(v) => hacer({ t: 'puntuar', lado: l, op: 'critica', punto: p.punto, pv: v })} /></div>
          <div className="fila entre"><span>Operación táctica{mando(l) && propuestaTactica(p, l) !== null && <small className="ayuda"> (propuesta: {propuestaTactica(p, l)})</small>}</span><Contador etiqueta={`PV tácticos de ${b.nombre}`} valor={b.pv.tactica[i]} max={mando(l) ? 6 : b.pv.tactica[i]} min={mando(l) ? 0 : b.pv.tactica[i]} onCambio={(v) => hacer({ t: 'puntuar', lado: l, op: 'tactica', punto: p.punto, pv: v })} /></div>
          {mando(l) && <details><summary>Ver mi táctica secreta</summary><p><strong>{t.nombre}.</strong> {t.texto}</p></details>}
          <p className="ayuda">Bajas: grado {gradoBajas(p, l)}. Umbrales: {umbralesBajas(p.bandos[otro(l)].inicial).join(', ')}.</p>
        </section>) })}</div>
      <Boton mudo tono="fuerte" onClick={cerrar}>{p.punto >= 4 ? 'Terminar la batalla' : `Empezar el punto ${p.punto + 1}`}</Boton></div>
  )
}
