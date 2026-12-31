import { Component, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { compararBlancos } from '../motor/comparar'
import type { Capas } from '../motor/proyecciones'
import { mascaraMovimiento, mascaraTiro, despejar, plantillaArma, plantillaColocar, plantillaIntencion, plantillaLucha, pulgadas, vectorMovimiento, zonasDe, type Mascara, type Primitiva } from '../motor/proyecciones'
import { costeRuta, distancia, enTablero, radioPeana, type Punto } from '../motor/geometria'
import { costeBasica, agenteDe, armasDe, clases, enemigosEncima, unidad, type Partida } from '../motor/partida'
import { encadenar, hacer } from '../estado/partida'
import { mando, miLado } from '../red/sesion'
import { useAjustes } from '../estado/ajustes'
import { esDeIA, useIA } from '../ia/piloto'
import { sonar } from '../audio/sonido'
import { Boton } from '../ui/piezas'
import type { Camara, Intencion } from './intencion'
import type { Nivel3D } from './perfiles'
import Plano from './Plano'

const Tablero3D = lazy(() => import('./Tablero3D'))
export type Arrastre = { tipo: 'u' | 'z' | 'o'; id: string; pos: Punto } | null
export interface OyentesTablero { onToque(t: { punto: Punto; unidad: string | null; pieza: string | null; objetivo: string | null }): void; onCursor(p: Punto | null, unidad: string | null): void; agarrable(t: { unidad: string | null; pieza: string | null; objetivo: string | null }): { tipo: 'u' | 'z' | 'o'; id: string } | null; onArrastre(a: { tipo: 'u' | 'z' | 'o'; id: string }, p: Punto): void; onPerdido?(): void; /** Clic derecho o pulsación larga */ onMenu(unidad: string | null, x: number, y: number): void }
/** Blanco elegido y blancos posibles mientras se apunta */
export interface Mira { blanco: string | null; posibles: string[] }
export interface PropsVista { p: Partida; ps: Primitiva[]; mascara: Mascara | null; elegida: string | null; arrastre: Arrastre; pieza: string | null; mira?: Mira; oyentes: OyentesTablero; onCamara: (c: Camara | null) => void; enfoque: string | null }

/** Si el 3D falla (controlador, memoria), la partida sigue en el plano sin perder nada. */
class Red3D extends Component<{ children: ReactNode; alFallar: () => void; plan: ReactNode }, { mal: boolean }> {
  state = { mal: false }
  static getDerivedStateFromError() { return { mal: true } }
  componentDidCatch() { this.props.alFallar() }
  render() { return this.state.mal ? this.props.plan : this.props.children }
}

export function Tablero({ p, elegida, onElegir, intencion, setIntencion, capas, calidad, onCamara, enfoque, onMenu }: { onMenu: (unidad: string | null, x: number, y: number) => void; p: Partida; elegida: string | null; onElegir: (id: string | null) => void; intencion: Intencion; setIntencion: (i: Intencion) => void; capas: Capas; calidad: Nivel3D | 'plano'; onCamara: (c: Camara | null) => void; enfoque: string | null }) {
  const [cursor, setCursor] = useState<Punto | null>(null), [sobre, setSobre] = useState<string | null>(null), [arrastre, setArrastre] = useState<Arrastre>(null), [fallo, setFallo] = useState(false)
  const a = useAjustes(), ia = useIA(), i = intencion, activa = p.activa ? unidad(p, p.activa.unidad) : null
  useEffect(() => { setCursor(null) }, [i?.t])

  /* ── qué se dibuja ── */
  const asalto = p.asalto
  const lee = a.intenciones && p.ias && ia.plan && !ia.pensando ? ia : null
  // A quién se puede atacar ahora: el tablero lo marca antes de gastar la acción.
  const mira = useMemo<(Mira & { bajas: Map<string, number> }) | undefined>(() => {
    if (!activa || !activa.pos) return
    if (i?.t === 'apuntar') { const w = armasDe(p, activa).find((x) => x.id === i.arma), xs = w ? compararBlancos(p, activa, w).filter((x) => !x.no) : []; return { blanco: i.blanco, posibles: xs.map((x) => x.u.id), bajas: new Map(xs.map((x) => [x.u.id, x.baja])) } }
    if (i?.t === 'trabar') return { blanco: i.blanco, posibles: (enemigosEncima(p, activa) ?? []).map((u) => u.id), bajas: new Map() }
    if (asalto) return { blanco: asalto.blanco, posibles: [], bajas: new Map() }
  }, [p, i?.t, i?.t === 'apuntar' ? i.arma : null, i?.t === 'apuntar' || i?.t === 'trabar' ? i.blanco : null])
  const ps = useMemo<Primitiva[]>(() => {
    const xs: Primitiva[] = [], enemigo = (l: 0 | 1) => (activa ? l !== activa.lado : false)
    if (capas.rastro && p.rastro && p.rastro.ruta.length > 1 && i?.t !== 'mover') { const u = p.unidades.find((x) => x.id === p.rastro!.unidad); if (u && !u.caida) xs.push({ t: 'linea', pts: p.rastro.ruta, e: 'rastro', trazos: true, flecha: true, ancho: 0.06 }, { t: 'circulo', x: p.rastro.ruta[0].x, y: p.rastro.ruta[0].y, r: radioPeana(agenteDe(p, u).peana), e: 'rastro', trazos: true }) }
    const foco = sobre ?? elegida ?? activa?.id ?? null
    for (const u of p.unidades) {
      if (u.caida || !u.pos) continue
      const vista = u.id === foco || (i?.t === 'mover' && enemigo(u.lado))
      if (vista || (capas.control && p.fase === 'tiroteo')) xs.push(...zonasDe(p, u, { ...capas, control: capas.control || vista, amenaza: capas.amenaza && vista }))
    }
    if (i?.t === 'mover') xs.push(...vectorMovimiento(p, i.accion, i.ruta, cursor).ps)
    else if (i?.t === 'apuntar' && activa) { const w = armasDe(p, activa).find((x) => x.id === i.arma), b = i.blanco ?? (sobre && unidad(p, sobre).lado !== activa.lado ? sobre : null); if (w) xs.push(...plantillaArma(p, activa, w, b ? unidad(p, b) : null)) }
    else if (i?.t === 'trabar' && activa) xs.push(...plantillaLucha(p, activa, i.blanco ? unidad(p, i.blanco) : null))
    else if (i?.t === 'colocar') xs.push(...plantillaColocar(i.que.desde, i.que.max, i.punto ?? cursor, i.que.radio, i.que.nombre).ps)
    else if (i?.t === 'medir') { const q = i.pts.length === 1 && cursor ? [i.pts[0], cursor] : i.pts; if (q.length === 2) { const d = distancia(q[0], q[1]); xs.push({ t: 'linea', pts: q, e: 'regla', ancho: 0.08 }, { t: 'texto', x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 - 0.4, s: pulgadas(Math.round(d * 10) / 10), e: 'regla' }) } else if (q.length) xs.push({ t: 'circulo', ...q[0], r: 0.18, e: 'regla', relleno: true }) }
    else if (asalto?.tipo === 'disparo' && asalto.blanco) { const yo = unidad(p, asalto.atacante), w = [...armasDe(p, yo), ...agenteDe(p, yo).armas].find((x) => x.id === asalto.arma); if (w) xs.push(...plantillaArma(p, yo, w, unidad(p, asalto.primario?.id ?? asalto.blanco))) }
    else if (asalto?.tipo === 'lucha') xs.push(...plantillaLucha(p, unidad(p, asalto.atacante), unidad(p, asalto.blanco)))
    if (lee?.plan && !asalto && !i && esDeIA(p, unidad(p, lee.plan.unidad).lado) && (!activa || activa.id === lee.plan.unidad)) xs.push(...plantillaIntencion(p, lee.plan.unidad, lee.plan.pasos, lee.motivo?.meta))
    // Al apuntar, cada blanco posible lleva su probabilidad de caer junto a la peana.
    if (mira && i?.t === 'apuntar') for (const [id, k] of mira.bajas) { const u = unidad(p, id); if (u.pos && id !== i.blanco) xs.push({ t: 'texto', x: u.pos.x, y: u.pos.y + radioPeana(agenteDe(p, u).peana) + 0.5, s: `${Math.round(k * 100)} %`, e: 'tiro' }) }
    // Los marcadores con puntos enseñan hasta dónde alcanzan.
    for (const m of p.marcadores) if (m.puntos) xs.push({ t: 'circulo', x: m.x, y: m.y, r: m.puntos, e: 'area', trazos: true }, { t: 'texto', x: m.x, y: m.y - 0.7, s: `Indukzión ${m.puntos}`, e: 'area' })
    // A distancia, las heridas se leen encima de cada medallón.
    if (a.distancia) for (const u of p.unidades) { const d = !u.caida && u.pos; if (d) xs.push({ t: 'texto', x: d.x, y: d.y - radioPeana(agenteDe(p, u).peana) - 0.45, s: String(u.heridas), e: 'vida' }) }
    return despejar(xs, p.objetivos.filter((o) => !o.portador))
  }, [p, i, cursor, sobre, elegida, capas, activa, lee, a.distancia, mira])
  const mascara = useMemo<Mascara | null>(() => {
    if (i?.t === 'mover') return mascaraMovimiento(p, i.accion)
    if (i?.t === 'apuntar' && capas.alcance && activa) { const w = armasDe(p, activa).find((x) => x.id === i.arma); return w ? mascaraTiro(p, activa, w) : null }
    return null
  }, [p, i?.t, i?.t === 'mover' ? i.accion : i?.t === 'apuntar' ? i.arma : null, capas.alcance])

  /* ── qué hace cada toque ── */
  const oyentes: OyentesTablero = {
    onPerdido: () => setFallo(true),
    onMenu: (u, x, y) => { if (!arrastre) onMenu(u, x, y) },
    onCursor: (q, u) => { if (i && (i.t === 'mover' || i.t === 'colocar' || (i.t === 'medir' && i.pts.length === 1))) setCursor(q); else if (cursor) setCursor(null); if (u !== sobre) setSobre(u) },
    agarrable: (t) => {
      if (i?.t === 'editar') return t.unidad ? { tipo: 'u', id: t.unidad } : t.objetivo ? { tipo: 'o', id: t.objetivo } : t.pieza ? { tipo: 'z', id: t.pieza } : null
      return p.fase === 'despliegue' && !i && t.unidad && mando(unidad(p, t.unidad).lado) ? { tipo: 'u', id: t.unidad } : null
    },
    onArrastre: (a, q) => {
      if (!Number.isNaN(q.x)) { setArrastre({ ...a, pos: q }); return }
      const f = arrastre
      setArrastre(null)
      if (!f) return
      if (f.tipo === 'u') { if (enTablero({ ...f.pos, r: radioPeana(agenteDe(p, unidad(p, f.id)).peana) })) hacer({ t: 'colocar', unidad: f.id, pos: f.pos }); else sonar('error') }
      else if (f.tipo === 'z') hacer({ t: 'pieza', pieza: { ...p.terreno.find((z) => z.id === f.id)!, ...f.pos } })
      else hacer({ t: 'objetivo', id: f.id, cambio: f.pos })
    },
    onToque: (t) => {
      setCursor(null)
      switch (i?.t) {
        case 'mover': sonar('pulsar'); setIntencion({ ...i, ruta: [...i.ruta, t.punto] }); return
        case 'colocar': sonar('pulsar'); setIntencion({ ...i, punto: t.punto }); return
        case 'medir': sonar('pulsar'); setIntencion({ ...i, pts: i.pts.length === 1 ? [i.pts[0], t.punto] : [t.punto] }); return
        case 'editar': setIntencion({ ...i, pieza: t.unidad || t.objetivo ? null : t.pieza }); return
        case 'apuntar': case 'trabar': if (t.unidad && activa && unidad(p, t.unidad).lado !== activa.lado) { sonar('seleccionar'); onElegir(t.unidad) } return
      }
      if (t.unidad) sonar('seleccionar')
      onElegir(t.unidad)
    },
  }
  const vista: PropsVista = { p, ps, mascara, elegida, arrastre, mira, pieza: i?.t === 'editar' ? i.pieza : null, oyentes, onCamara, enfoque }
  return calidad === 'plano' || fallo ? <Plano {...vista} /> : (
    <Red3D alFallar={() => setFallo(true)} plan={<Plano {...vista} />}><Suspense fallback={<div className="escena cargando" role="status">Encendiendo los braseros…</div>}><Tablero3D key={calidad} {...vista} nivel={calidad} adapta={a.calidad === 'auto' || calidad === 'baja'} /></Suspense></Red3D>
  )
}

/** Franja de ayuda con lo que falta por decidir en el tablero. */
export function AvisoTablero({ p, intencion: i, setIntencion }: { p: Partida; intencion: Intencion; setIntencion: (i: Intencion) => void }) {
  if (!i) return null
  if (i.t === 'mover') {
    const v = vectorMovimiento(p, i.accion, i.ruta, null), nombre = { reposicionarse: 'Reposicionarse', correr: 'Correr', retroceder: 'Retroceder', cargar: 'Cargar' }[i.accion]!, pa = p.activa ? costeBasica(p, unidad(p, p.activa.unidad), i.accion) : 1
    const mover = () => { if (hacer({ t: 'mover', id: i.accion, nombre, pa, destino: i.ruta[i.ruta.length - 1], coste: v.coste, ruta: i.ruta })) setIntencion(null) }
    return (
      <div className="franja losa" role="status" data-guia="franja">
        <p>{i.ruta.length < 2 ? <><strong>{nombre}.</strong> La zona clara es lo que alcanza. Toca el destino; puedes marcar varios tramos.</> : <>{v.permiso?.ok ? `Recorre ${v.coste}" de ${v.max}"` : <strong className="alerta">{v.permiso?.motivo}</strong>}{v.motivos.length > 0 && <small> {v.motivos.join(', ')}</small>}</>}</p>
        <div className="fila envuelve">{i.ruta.length > 1 && <><Boton chico mudo tono="fuerte" data-guia="confirmar" onClick={mover}>{v.permiso?.ok ? 'Confirmar' : 'Moverlo igualmente'}</Boton><Boton chico icono="deshacer" onClick={() => setIntencion({ ...i, ruta: i.ruta.slice(0, -1) })}>Borrar tramo</Boton></>}<Boton chico onClick={() => setIntencion(null)}>Cancelar</Boton></div>
      </div>
    )
  }
  if (i.t === 'colocar') {
    const { ok: llega } = plantillaColocar(i.que.desde, i.que.max, i.punto, i.que.radio, i.que.nombre), q = i.que, pega = i.punto ? q.pega?.(i.punto) ?? null : null, ok = llega && !pega
    const poner = () => {
      if (!i.punto) return
      if (q.hace) { encadenar(q.hace(i.punto)); setIntencion(null); return }
      let bien = true
      q.antes?.forEach((s, n) => { bien = bien && !!hacer(s, { agrupar: n > 0, mudo: true }) })
      if (bien) { const g = { agrupar: !!q.antes?.length }; if (q.unidad) hacer({ t: 'colocar', unidad: q.unidad, pos: i.punto }, g); else if (q.terreno) hacer({ t: 'pieza', pieza: { id: `e${Date.now().toString(36)}`, tipo: q.tipo, ...i.punto, ...q.terreno, g: 90 } }, g); else hacer({ t: 'marcador', tipo: q.tipo, lado: q.lado, pos: i.punto, unico: q.unico }, g) }
      setIntencion(null)
    }
    return <div className="franja losa" role="status"><p><strong>{q.nombre}.</strong> {i.punto ? (ok ? 'Listo para colocar.' : <strong className="alerta">{pega ?? 'Está fuera de alcance'}.</strong>) : q.ayuda ?? 'Toca dónde colocarlo.'}</p><div className="fila envuelve">{i.punto && <Boton chico mudo tono="fuerte" onClick={poner}>{ok ? 'Colocar aquí' : 'Colocar igualmente'}</Boton>}<Boton chico onClick={() => setIntencion(null)}>Cancelar</Boton></div></div>
  }
  if (i.t === 'medir') return <div className="franja losa" role="status"><p>{i.pts.length === 2 ? <>Distancia: <strong className="cifra">{pulgadas(Math.round(distancia(i.pts[0], i.pts[1]) * 10) / 10)}</strong>, {costeRuta(i.pts)}" al redondear</> : i.pts.length ? 'Toca el segundo punto.' : 'Toca el primer punto.'}</p><Boton chico onClick={() => setIntencion(null)}>Cerrar</Boton></div>
  if (i.t === 'editar') {
    const sel = i.pieza ? p.terreno.find((z) => z.id === i.pieza) : null, propio = miLado()
    return (
      <div className="franja losa"><p>{sel ? clases[sel.tipo].nombre : 'Arrastra fichas, terreno y objetivos. Toca una pieza para girarla o quitarla.'}</p><div className="fila envuelve">
        {sel ? <><Boton chico icono="girar" onClick={() => hacer({ t: 'pieza', pieza: { ...sel, g: (sel.g + 15) % 360 } })}>Girar 15°</Boton><Boton chico icono="basura" onClick={() => { hacer({ t: 'quitarPieza', id: sel.id }); setIntencion({ t: 'editar', pieza: null }) }}>Quitar</Boton></>
          : Object.entries(clases).map(([t, c]) => <Boton key={t} chico icono="mas" onClick={() => hacer({ t: 'pieza', pieza: { id: `z${Date.now().toString(36)}`, tipo: t, x: 15, y: 11, an: t === 'plataforma' ? 4 : t === 'pilar' ? 1.6 : 3, al: t === 'plataforma' ? 4 : t === 'pilar' || t === 'contenedor' ? 1.6 : 0.6, g: 0 } })}>{c.nombre}</Boton>)}
        {!sel && p.marcadores.filter((m) => propio === null || m.lado === propio).map((m) => <Boton key={m.id} chico icono="basura" onClick={() => hacer({ t: 'quitarMarcador', id: m.id })}>Quitar {m.tipo}</Boton>)}
        <Boton chico tono="fuerte" onClick={() => setIntencion(null)}>Hecho</Boton></div></div>
    )
  }
  return null
}
