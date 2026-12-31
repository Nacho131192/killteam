import { useEffect, useRef, useState } from 'react'
import type { Lado } from '../tipos'
import { encadenar, hacer } from '../estado/partida'
import { mando } from '../red/sesion'
import { sonar } from '../audio/sonido'
import { separacion } from '../motor/geometria'
import { agenteDe, disco, unidad, type Partida, type Suceso, type Unidad } from '../motor/partida'
import type { Asalto } from '../motor/asalto'
import { conClaves } from '../motor/requisitos'
import { costeUso, elegibles, MOMENTO, vetoSitio, opcionesDe, resolverOferta, tandables, usable, usableDe, usables, usar, usosAsalto, vetoUso, type Eleccion, type Usable } from '../motor/usos'
import { esDeIA } from '../ia/piloto'
import type { Intencion } from '../tablero/intencion'
import { estiloTema } from '../ui/emblemas'
import { Boton, Contador, Dialogo } from '../ui/piezas'
import { Cara } from './Cara'

type Poner = (i: Intencion) => void
/** Quién puede usar algo que exige elegir antes a uno de los tuyos. */
const actores = (p: Partida, x: Usable) => p.unidades.filter((u) => u.lado === x.lado && !u.caida && (p.modo === 'mesa' || u.pos) && !vetoUso(p, x, u))
const pideAlgo = (p: Partida, x: Usable) => !!x.uso.actor || !!x.uso.elige || opcionesDe(p, x).length > 0
const lejosDe = (p: Partida, a: Unidad | null, b: Unidad) => { const m = a && disco(p, a), n = disco(p, b); return m && n ? `, ${separacion(m, n).toFixed(1).replace('.', ',')}"` : '' }

/** Pasos para usar algo: a quién activa, qué opción y sobre quién. Con todo decidido, lo juega. */
export function ElegirUso({ p, x, u = null, contra = null, setIntencion, jugar, onCerrar, cancelar = 'Cancelar' }: { p: Partida; x: Usable; u?: Unidad | null; contra?: Unidad | null; setIntencion?: Poner; /** Qué hacer con lo elegido; por defecto, usarlo */ jugar?: (q: Omit<Eleccion, 'u' | 'contra'> & { actor?: string }) => void; onCerrar: () => void; cancelar?: string | null }) {
  const [actor, setActor] = useState<string | null>(null), [opcion, setOpcion] = useState<string | null>(null), yo = u ?? (actor ? unidad(p, actor) : null), ops = opcionesDe(p, x), g = x.uso.elige, faltaActor = !!x.uso.actor && !yo, faltaOpcion = ops.length > 0 && !opcion
  const lanzar = (elegido: string | null, sitio?: Eleccion['sitio']) => { const q = { elegido, sitio, opcion: opcion ?? undefined }; sonar('mando'); if (jugar) jugar({ ...q, actor: yo?.id }); else encadenar(usar(p, x, { u: yo, contra, ...q }).sucesos); onCerrar() }
  const cara = (o: Unidad, f: () => void) => <button key={o.id} type="button" className="blanco" onClick={() => { sonar('seleccionar'); f() }}><Cara p={p} u={o} tam={46} /><span><strong>{o.nombre}</strong><small className="cifra">{o.heridas}/{agenteDe(p, o).heridas} heridas{lejosDe(p, yo ?? contra, o)}</small></span></button>
  const candidatos = !faltaActor && g && g.que !== 'sitio' ? elegibles(p, x, yo, contra) : []
  return (
    <div className="pila elegir-uso">
      <p>{x.texto}</p>
      {faltaActor ? <><h4>¿Quién lo usa?</h4><div className="blancos">{actores(p, x).map((o) => cara(o, () => setActor(o.id)))}</div></>
        : faltaOpcion ? <><h4>Elige una opción</h4><div className="fila envuelve">{ops.map((o) => <Boton key={o.id} title={o.texto} onClick={() => setOpcion(o.id)}>{o.nombre}</Boton>)}</div></>
          : g?.que === 'sitio' ? <Boton tono="fuerte" onClick={() => { const m = x.uso.haz?.find((h) => h.marca)?.marca; if (p.modo === 'mesa' || !setIntencion) { lanzar(null, { x: 0, y: 0 }); return } setIntencion({ t: 'colocar', punto: null, que: { nombre: m?.nombre ?? x.nombre, tipo: m?.tipo ?? x.id, lado: x.lado, radio: Math.max(0.4, Math.min(3, m?.radio ?? 0.5)), max: g.rango && yo?.pos ? g.rango + agenteDe(p, yo).peana / 50.8 : null, desde: g.rango && yo?.pos ? yo.pos : null, unico: !m?.cuantos, ayuda: 'Toca dónde lo colocas.', pega: (q) => vetoSitio(p, x, yo, q), hace: jugar ? (q) => { jugar({ sitio: q, opcion: opcion ?? undefined, actor: yo?.id }); return [] } : (q) => usar(p, x, { u: yo, contra, sitio: q, opcion: opcion ?? undefined }).sucesos } }); onCerrar() }}>Elegir el sitio en el tablero</Boton>
            : g ? <><h4>{g.que === 'enemigo' ? 'Elige a un enemigo' : g.que === 'objetivo' ? 'Elige un objetivo' : 'Elige a uno de los tuyos'}</h4>
              {!candidatos.length && <p className="nota mal">Nadie cumple las condiciones.</p>}
              {g.que === 'objetivo' ? <div className="fila envuelve">{candidatos.map((id) => <Boton key={id} onClick={() => lanzar(id)}>Objetivo {p.objetivos.findIndex((o) => o.id === id) + 1}</Boton>)}</div> : <div className="blancos">{candidatos.map((id) => cara(unidad(p, id), () => lanzar(id)))}</div>}</>
              : <Boton tono="fuerte" onClick={() => lanzar(null)}>Usar{costeUso(p, x, yo) ? ` por ${costeUso(p, x, yo)} PM` : ''}</Boton>}
      {cancelar && <Boton chico onClick={onCerrar}>{cancelar}</Boton>}
    </div>
  )
}

/** Ardides y objetos de un bando que tocan en este momento, con el motivo de los que no se pueden usar. */
export function PanelUsos({ p, l, momentos, u = null, setIntencion, solo }: { p: Partida; l: Lado; momentos: Usable['uso']['en'][]; /** Quien lo usaría */ u?: Unidad | null; setIntencion: Poner; /** Solo los que se pueden usar ya */ solo?: boolean }) {
  const [abierto, setAbierto] = useState<string | null>(null), xs = usables(p, l).filter((x) => momentos.includes(x.uso.en) && !x.uso.fijo && (!u || (conClaves(agenteDe(p, u), x.uso.quien) && (!x.regla.claves || conClaves(agenteDe(p, u), x.regla.claves))))).map((x) => ({ x, no: x.uso.actor && !actores(p, x).length ? vetoUso(p, x, null) ?? 'Nadie cumple las condiciones' : vetoUso(p, x, x.uso.actor ? null : u) })).filter((q) => !solo || !q.no)
  // De las variantes de una misma regla solo se enseña la que vale ahora.
  const vistos = xs.filter((q, i) => !xs.some((o, k) => k !== i && o.x.id === q.x.id && ((q.no && !o.no) || (!!q.no === !!o.no && k < i)))), y = vistos.find((q) => q.x.id === abierto)
  if (!vistos.length) return null
  return <div className="ardides">{vistos.map(({ x, no }) => { const c = costeUso(p, x, u); return <article key={x.id} className="vitela carta" data-usado={(no && /^(Usado|Agotado)/.test(no)) || undefined}><h3>{x.nombre}</h3><p>{x.texto}</p><Boton chico mudo disabled={!mando(l) || !!no} onClick={() => { if (pideAlgo(p, x)) { sonar('pulsar'); setAbierto(x.id) } else { sonar('mando'); encadenar(usar(p, x, { u }).sucesos) } }}>{!mando(l) ? 'De tu rival' : no ?? (c ? `Usar por ${c} PM` : x.pm ? 'Usar gratis' : 'Usar')}</Boton></article> })}
    {y && !y.no && <Dialogo titulo={y.x.nombre} estrecho onCerrar={() => setAbierto(null)}><ElegirUso p={p} x={y.x} u={y.x.uso.actor ? null : u} setIntencion={setIntencion} onCerrar={() => setAbierto(null)} /></Dialogo>}</div>
}

/** Algo ha pasado y una regla puede responder: se decide antes de seguir. */
export function OfertaPendiente({ p, setIntencion }: { p: Partida; setIntencion: Poner }) {
  const o = p.ofertas?.[0], x = o && usableDe(p, o)
  if (!o || p.asalto || p.activa?.libre) return null
  const u = o.unidad ? unidad(p, o.unidad) : null, contra = o.contra ? unidad(p, o.contra) : null, pasar = () => encadenar(resolverOferta(p, false))
  if (!mando(o.lado)) return <div className="oferta-espera losa" role="status" style={estiloTema(p.equipos[o.lado].familia)}><p><strong>{p.bandos[o.lado].nombre}</strong> {esDeIA(p, o.lado) ? 'está pensando' : 'decide'} si usa {x?.nombre ?? 'una regla'}.</p></div>
  if (!x) return <Dialogo titulo="Regla pendiente" estrecho onCerrar={pasar}><Boton onClick={pasar}>Seguir</Boton></Dialogo>
  const c = costeUso(p, x, u), va = vetoUso(p, x, null, contra)
  if (!va && x.uso.fijo && !pideAlgo(p, x)) return <Automatica key={`${o.id}${o.k}${p.rev}`} p={p} nombre={x.nombre} />
  return (
    <Dialogo key={`${o.id}${o.unidad}${p.rev}`} titulo={x.nombre} estrecho fijo onCerrar={() => {}}><div className="pila" style={estiloTema(p.equipos[o.lado].familia)}>
      <div className="fila entre envuelve">{u && <span className="fila"><Cara p={p} u={u} tam={52} /><strong>{u.nombre}</strong></span>}{contra && <span className="fila apagado">{x.uso.en === 'baja' ? 'contra' : 'ante'} <Cara p={p} u={contra} tam={40} /> {contra.nombre}</span>}</div>
      {va ? <><p className="nota">{va}.</p><Boton tono="fuerte" onClick={pasar}>Seguir</Boton></>
        : x.uso.fijo && !pideAlgo(p, x) ? <><p>{x.texto}</p><Boton tono="fuerte" icono="dados" onClick={() => encadenar(resolverOferta(p, true))}>Resolver</Boton></>
          : <><p className="cifra apagado">{c ? `Cuesta ${c} PM y tienes ${p.bandos[o.lado].pm}` : 'Sin coste'}</p><ElegirUso p={p} x={x} u={u} contra={contra} setIntencion={(i) => setIntencion(i)} jugar={(q) => encadenar(resolverOferta(p, true, q))} cancelar={null} onCerrar={() => {}} /><Boton onClick={pasar}>{x.uso.fijo ? 'Seguir sin resolverlo' : 'No usarlo'}</Boton></>}
    </div></Dialogo>
  )
}

/** Lo que ocurre siempre no se pregunta: se enseña un momento y se resuelve solo. */
function Automatica({ p, nombre }: { p: Partida; nombre: string }) {
  const hecha = useRef(false)
  useEffect(() => { const t = setTimeout(() => { if (hecha.current) return; hecha.current = true; encadenar(resolverOferta(p, true), { agrupar: true }) }, 450); return () => clearTimeout(t) }, [])
  return <div className="oferta-espera losa" role="status"><p><strong>{nombre}</strong></p></div>
}
/** Puntos que lleva la cuenta del comando: fe, comunión, demolición… Se pueden corregir a mano. */
export function Contadores({ p, l }: { p: Partida; l: Lado }) {
  const cs = p.equipos[l].contadores ?? []
  if (!cs.length) return null
  return <div className="fila envuelve contadores">{cs.map((c) => { const n = p.bandos[l].puntos?.[c.id] ?? 0; return <span key={c.id} className="fila"><strong>{c.nombre}</strong><Contador etiqueta={c.nombre} valor={n} min={mando(l) ? 0 : n} max={mando(l) ? (c.max ?? 20) : n} onCambio={(v) => hacer({ t: 'puntos', lado: l, id: c.id, cambio: v - n, motivo: 'Corregido a mano' })} /></span> })}</div>
}
/** Acciones gratis por turnos: se elige a cada agente, actúa y se sigue con el siguiente. */
export function PanelTanda({ p, onElegir }: { p: Partida; onElegir: (id: string | null) => void }) {
  const t = p.tanda!, x = usable(p, t.lado, t.id, t.k), us = tandables(p, t)
  if (!x?.uso.tanda) return <Boton onClick={() => hacer({ t: 'finTanda' })}>Terminar</Boton>
  if (!mando(t.lado)) return <div className="pila espera" role="status" style={estiloTema(p.equipos[t.lado].familia)}><h2>{x.nombre}</h2><p>{p.bandos[t.lado].nombre} mueve gratis a los suyos.</p></div>
  const elige = (u: Unidad, orden = false) => { onElegir(u.id); sonar('seleccionar'); if (orden) encadenar([{ t: 'orden', unidad: u.id, orden: u.orden === 'ocultar' ? 'trabar' : 'ocultar' }, { t: 'tanda', tanda: { ...t, quedan: t.quedan - 1, hechos: [...t.hechos, u.id] } }]); else hacer({ t: 'libre', unidad: u.id, libre: x.uso.tanda!.libre, nombre: x.nombre }) }
  const deOrden = x.uso.tanda.libre.acciones.includes('orden')
  return <div className="pila" style={estiloTema(p.equipos[t.lado].familia)}><div className="fila entre envuelve"><h2>{x.nombre}</h2><Boton tono="fuerte" onClick={() => hacer({ t: 'finTanda' })}>Terminar</Boton></div>
    <p>{x.texto}</p><p className="cifra apagado">{t.quedan > 90 ? 'Sin límite de agentes' : `${t.quedan === 1 ? 'Queda 1 agente' : `Quedan ${t.quedan} agentes`}`}</p>
    <div className="blancos">{us.map((u) => <button key={u.id} type="button" className="blanco" onClick={() => elige(u, deOrden)}><Cara p={p} u={u} tam={46} /><span><strong>{u.nombre}</strong><small>{deOrden ? `Pasar a ${u.orden === 'ocultar' ? 'Trabado' : 'Oculto'}` : 'Moverlo gratis'}</small></span></button>)}</div>
    {!us.length && <p className="nota">No queda nadie que cumpla las condiciones.</p>}</div>
}

/** Lo que cada jugador puede gastar en este momento de un disparo o un combate. */
export function BotonesAsalto({ p, a }: { p: Partida; a: Asalto }) {
  const [abierto, setAbierto] = useState<string | null>(null), xs = ([0, 1] as Lado[]).filter(mando).flatMap((l) => usosAsalto(p, a, l)), y = xs.find((q) => `${q.x.id}${q.x.k}${q.u.id}` === abierto)
  if (!xs.length) return null
  if (y) return <section className="losa pila"><h3>{y.x.nombre}</h3><ElegirUso p={p} x={y.x} u={y.u} contra={y.contra} onCerrar={() => setAbierto(null)} /></section>
  return <section className="usos-asalto losa" aria-label="Ardides y equipo que puedes usar ahora"><h3>Puedes usar ahora</h3><div className="fila envuelve">{xs.map(({ x, u, contra }) => { const c = costeUso(p, x, u); return <Boton key={`${x.id}${x.k}${u.id}`} chico mudo title={x.texto} style={estiloTema(p.equipos[u.lado].familia)} onClick={() => { if (pideAlgo(p, x)) { sonar('pulsar'); setAbierto(`${x.id}${x.k}${u.id}`) } else { sonar('mando'); encadenar(usar(p, x, { u, contra }).sucesos, { agrupar: true }) } }}>{x.nombre}{c ? ` (${c} PM)` : x.pm ? ' (gratis)' : ''}</Boton> })}</div></section>
}
/** El contrario, si juega en otro sitio o es la IA, tiene algo que decidir antes de que sigan los dados. */
export const esperaA = (p: Partida, a: Asalto, l: Lado, hecho: boolean | undefined) => !hecho && !mando(l) && usosAsalto(p, a, l).length > 0
/** Quien juega aquí puede cortar la espera del otro. */
export const debeAvisar = (p: Partida, a: Asalto, l: Lado, hecho: boolean | undefined) => !hecho && mando(l) && !mando((1 - l) as Lado) && usosAsalto(p, a, l).length > 0

/** Marcadores propios del equipo y fichas que se ponen a mano. */
export function MarcasPropias({ p, l, setIntencion }: { p: Partida; l: Lado; setIntencion: Poner }) {
  const ms = p.equipos[l].marcas ?? []
  if (!ms.length || p.modo === 'mesa' || !mando(l)) return null
  return <details><summary>Marcadores de {p.equipos[l].nombre}</summary><div className="fila envuelve">{ms.map((m) => { const hay = p.marcadores.filter((q) => q.tipo === m.tipo && q.lado === l), tope = m.cuantos ?? 1, antes: Suceso[] = hay.length >= tope ? [{ t: 'quitarMarcador', id: hay[0].id }] : []; return <span key={m.tipo} className="fila"><Boton chico icono="mas" onClick={() => setIntencion({ t: 'colocar', punto: null, que: { nombre: m.nombre, tipo: m.tipo, lado: l, radio: m.radio, max: null, desde: null, antes, ayuda: tope > 1 ? `Hay ${hay.length} de ${tope}. Con todos puestos, mueve el más antiguo.` : 'Toca dónde va. Si ya estaba, se mueve.' } })}>{m.nombre}{tope > 1 ? ` ${hay.length}/${tope}` : hay.length ? ' (mover)' : ''}</Boton>{hay.length > 0 && <Boton chico icono="basura" aria-label={`Retirar ${m.nombre}`} onClick={() => hacer({ t: 'quitarMarcador', id: hay[hay.length - 1].id })} />}</span> })}</div></details>
}
export function FichasPropias({ p, u }: { p: Partida; u: Unidad }) {
  const mias = (p.equipos[u.lado].fichas ?? []).filter((f) => !f.rival && conClaves(agenteDe(p, u), f.claves)), suyas = (p.equipos[1 - u.lado].fichas ?? []).filter((f) => f.rival), xs = [...mias, ...suyas]
  return <>{xs.map((f) => { const n = u.fichas[f.id] ?? 0, max = f.max ?? 1; return <Boton key={f.id} chico mudo aria-pressed={n > 0} onClick={() => { const quita: Suceso[] = f.grupo ? xs.filter((o) => o.grupo === f.grupo && o.id !== f.id && u.fichas[o.id]).map((o) => ({ t: 'ficha', unidad: u.id, ficha: o.id, cambio: -u.fichas[o.id] })) : []; encadenar([...quita, { t: 'ficha', unidad: u.id, ficha: f.id, cambio: n >= max ? -n : 1 }]) }}>{f.nombre}{max > 1 ? ` ${n}/${max}` : ''}</Boton> })}</>
}
/** Dónde se ofrece cada ardid que no se gasta desde el panel. */
export const cuandoSeOfrece = (x: Usable) => MOMENTO[x.uso.en]
