import { useEffect, useMemo, useRef, useState } from 'react'
import { hacer } from '../estado/partida'
import { sonar } from '../audio/sonido'
import { ALTO, ANCHO, costeRuta, distancia, enDescenso, enTablero, evaluarVision, radioPeana, type Pieza, type Punto } from '../motor/geometria'
import { agenteDe, alcanceMovimiento, basicas, clases, controlDe, disco, unidad, validarDestino, type Partida, type Unidad } from '../motor/partida'
import { temaDe } from '../ui/emblemas'
import { ContenidoRetrato } from '../ui/Retrato'
import { Boton } from '../ui/piezas'

const COLOR: Record<string, [string, string]> = { muro: ['#6f6a62', '#2b2825'], pilar: ['#7d7468', '#2f2b26'], contenedor: ['#74503a', '#2d1c12'], plataforma: ['#5c6167', '#25282b'], ruina: ['#8a8171', '#3a352d'], barricada: ['#7c7a52', '#34331f'], 'barricada-pesada': ['#5b5f49', '#23251a'], alambre: ['#8d8d8d', '#444'] }
function PiezaTerreno({ z, activa, onClick }: { z: Pieza; activa?: boolean; onClick?: (e: React.PointerEvent) => void }) {
  const [a, b] = COLOR[z.tipo] ?? COLOR.muro, c = clases[z.tipo]
  return (
    <g transform={`translate(${z.x} ${z.y}) rotate(${z.g})`} onPointerDown={onClick} style={onClick ? { cursor: 'grab' } : undefined}>
      <title>{c?.nombre}</title>
      <rect x={-z.an / 2 + 0.14} y={-z.al / 2 + 0.2} width={z.an} height={z.al} fill="#000" opacity=".55" />
      <rect x={-z.an / 2} y={-z.al / 2} width={z.an} height={z.al} fill={z.tipo === 'alambre' ? 'none' : a} stroke={activa ? '#ffd98a' : b} strokeWidth={activa ? 0.14 : 0.1} strokeDasharray={z.tipo === 'alambre' ? '.3 .2' : undefined} />
      {z.tipo === 'plataforma' && <><rect x={-z.an / 2 + 0.22} y={-z.al / 2 + 0.22} width={z.an - 0.44} height={z.al - 0.44} fill="#3d4146" stroke="#8d949b" strokeWidth=".05" /><path d={Array.from({ length: Math.floor((z.an - 0.5) / 0.4) }, (_, i) => `M${-z.an / 2 + 0.45 + i * 0.4} ${-z.al / 2 + 0.3}V${z.al / 2 - 0.3}`).join('')} stroke="#23262a" strokeWidth=".07" /></>}
      {z.tipo === 'contenedor' && <path d={z.an > z.al ? Array.from({ length: Math.floor(z.an / 0.4) }, (_, i) => `M${-z.an / 2 + 0.25 + i * 0.4} ${-z.al / 2 + 0.12}V${z.al / 2 - 0.12}`).join('') : Array.from({ length: Math.floor(z.al / 0.4) }, (_, i) => `M${-z.an / 2 + 0.12} ${-z.al / 2 + 0.25 + i * 0.4}H${z.an / 2 - 0.12}`).join('')} stroke="#4a2f1f" strokeWidth=".1" />}
      {(z.tipo === 'muro' || z.tipo === 'pilar') && <rect x={-z.an / 2 + 0.12} y={-z.al / 2 + 0.12} width={Math.max(0.1, z.an - 0.24)} height={Math.max(0.1, z.al - 0.24)} fill="#48443e" stroke="#a39b8c" strokeWidth=".04" />}
      {z.tipo === 'ruina' && <path d={`M${-z.an / 2 + 0.15} 0H${z.an / 2 - 0.15}`} stroke="#524b3f" strokeWidth=".14" strokeDasharray=".5 .12" transform={z.al > z.an ? `rotate(90) scale(${z.al / z.an} 1)` : undefined} />}
    </g>
  )
}
export function MiniMapa({ mapa }: { mapa: { suelo: string; terreno: Omit<Pieza, 'id'>[]; objetivos: number[][] } }) {
  return <svg viewBox="0 0 30 22" className="minimapa" aria-hidden="true"><image href={`./arte/suelo-${mapa.suelo}.webp`} width="30" height="22" preserveAspectRatio="none" /><path d="M3 0V22M27 0V22" stroke="#e9d9ae" strokeWidth=".1" strokeDasharray=".4 .3" opacity=".7" />{mapa.terreno.map((z, i) => <PiezaTerreno key={i} z={{ ...z, id: '' }} />)}{mapa.objetivos.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r=".79" fill="#d9ab4a" stroke="#1b1106" strokeWidth=".15" />)}</svg>
}

export interface PropsTablero { p: Partida; elegida: string | null; onElegir: (id: string | null) => void; accion: string | null; onAccion: (a: string | null) => void; editar: boolean; medir: boolean }
/** Tablero interactivo en pulgadas. En pantallas estrechas se gira para aprovechar el alto. */
export function Tablero({ p, elegida, onElegir, accion, onAccion, editar, medir }: PropsTablero) {
  const r = useRef<SVGSVGElement>(null), g = useRef<SVGGElement>(null)
  const [vert, setVert] = useState(() => innerWidth < 640), [zoom, setZoom] = useState(1)
  const [ruta, setRuta] = useState<Punto[]>([]), [cursor, setCursor] = useState<Punto | null>(null), [arrastra, setArrastra] = useState<{ tipo: 'u' | 'z' | 'o'; id: string; pos: Punto; dx: number; dy: number } | null>(null)
  const [piezaSel, setPiezaSel] = useState<string | null>(null), [regla, setRegla] = useState<Punto[]>([])
  useEffect(() => { const f = () => setVert(innerWidth < 640); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  const activa = p.activa ? unidad(p, p.activa.unidad) : null, mueve = accion && activa?.pos ? basicas.find((b) => b.id === accion && b.mueve) : null
  useEffect(() => { setRuta(mueve && activa?.pos ? [activa.pos] : []); setCursor(null) }, [accion, p.activa?.unidad, p.activa?.pa])
  useEffect(() => { if (!editar) setPiezaSel(null) }, [editar])
  useEffect(() => { if (!medir) setRegla([]) }, [medir])

  const punto = (e: { clientX: number; clientY: number }): Punto => {
    const m = g.current!.getScreenCTM()!.inverse(), q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m)
    return { x: q.x, y: q.y }
  }
  const redondea = (q: Punto) => ({ x: Math.round(q.x * 20) / 20, y: Math.round(q.y * 20) / 20 })
  const agarra = (e: React.PointerEvent, tipo: 'u' | 'z' | 'o', id: string, pos: Punto) => {
    e.stopPropagation()
    const q = punto(e)
    r.current!.setPointerCapture(e.pointerId)
    setArrastra({ tipo, id, pos, dx: pos.x - q.x, dy: pos.y - q.y })
  }
  const final = cursor && ruta.length ? [...ruta, cursor] : ruta
  const coste = final.length > 1 ? costeRuta(final) : 0
  const permiso = mueve && activa && final.length > 1 ? validarDestino(p, mueve.id, activa, final[final.length - 1], coste) : null
  const mover = () => {
    if (!mueve || !activa || ruta.length < 2) return
    hacer({ t: 'mover', id: mueve.id, nombre: mueve.nombre, pa: mueve.pa, destino: ruta[ruta.length - 1], coste: costeRuta(ruta) })
    onAccion(null)
  }
  const pulsaFondo = (e: React.PointerEvent) => {
    if (e.button) return
    const q = redondea(punto(e))
    if (medir) { setRegla((v) => (v.length === 1 ? [v[0], q] : [q])); sonar('pulsar'); return }
    if (editar) { setPiezaSel(null); return }
    if (mueve) { setRuta((v) => [...v, q]); setCursor(null); sonar('pulsar'); return }
    onElegir(null)
  }
  const mueveCursor = (e: React.PointerEvent) => {
    const q = punto(e)
    if (arrastra) setArrastra({ ...arrastra, pos: redondea({ x: q.x + arrastra.dx, y: q.y + arrastra.dy }) })
    else if (mueve && e.pointerType === 'mouse') setCursor(redondea(q))
    else if (medir && regla.length === 1 && e.pointerType === 'mouse') setCursor(redondea(q))
  }
  const suelta = () => {
    if (!arrastra) return
    const { tipo, id, pos } = arrastra
    if (tipo === 'u') { const u = unidad(p, id), d = { ...pos, r: radioPeana(agenteDe(p, u).peana) }; if (!u.pos || distancia(pos, u.pos) > 0.08) { if (enTablero(d)) hacer({ t: 'colocar', unidad: id, pos }); else sonar('error') } }
    if (tipo === 'z') { const z = p.terreno.find((x) => x.id === id)!; if (distancia(pos, z) > 0.05) hacer({ t: 'pieza', pieza: { ...z, ...pos } }) }
    if (tipo === 'o') { const o = p.objetivos.find((x) => x.id === id)!; if (distancia(pos, o) > 0.05) hacer({ t: 'objetivo', id, cambio: pos }) }
    setArrastra(null)
  }
  const mira = accion === 'disparar' && activa ? activa : null, dMira = mira && disco(p, mira)
  const visiones = useMemo(() => new Map(dMira ? p.unidades.filter((u) => u.lado !== mira!.lado && !u.caida && u.pos).map((u) => [u.id, evaluarVision(dMira, disco(p, u)!, p.terreno, clases, p.marcadores.filter((m) => m.tipo === 'humo'))]) : []), [p, mira?.id])
  const sel = piezaSel ? p.terreno.find((z) => z.id === piezaSel) : null
  const lado = (l: 0 | 1) => temaDe(p.equipos[l].familia).acento
  const tamano = vert ? [ALTO, ANCHO] : [ANCHO, ALTO], reglaFin = regla.length === 1 && cursor ? [regla[0], cursor] : regla
  const puntoRuta = final[final.length - 1]

  const Ficha = ({ u }: { u: Unidad }) => {
    const a = agenteDe(p, u), pos = arrastra?.tipo === 'u' && arrastra.id === u.id ? arrastra.pos : u.pos
    if (!pos || (u.caida)) return null
    const rad = radioPeana(a.peana), t = temaDe(p.equipos[u.lado].familia), v = visiones.get(u.id), es = p.activa?.unidad === u.id
    const libre = p.fase === 'despliegue' || editar, valido = v && v.visible && (u.orden === 'trabar' || !v.cubierto)
    return (
      <g transform={`translate(${pos.x} ${pos.y}) ${vert ? 'rotate(-90)' : ''}`} className="peana" data-usada={!u.lista || undefined} role="button" tabIndex={0} aria-label={`${u.nombre}, ${u.heridas} heridas, ${u.orden === 'trabar' ? 'trabado' : 'oculto'}${u.lista ? '' : ', usado'}`}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onElegir(u.id) } }}
        onPointerDown={(e) => { if (mueve || medir) return; e.stopPropagation(); sonar('seleccionar'); onElegir(u.id); if (libre) agarra(e, 'u', u.id, u.pos!) }}>
        <circle r={Math.max(rad + 0.12, 0.95)} fill="transparent" />
        {(es || elegida === u.id) && <circle r={rad + 0.24} fill="none" stroke={es ? '#fff0c4' : t.vivo} strokeWidth=".11" strokeDasharray={es ? undefined : '.3 .18'} className={es ? 'pulso' : undefined} />}
        {v && <circle r={rad + 0.24} fill="none" stroke={valido ? '#ff8a5c' : '#5f676d'} strokeWidth=".14" />}
        <circle cx=".07" cy=".12" r={rad} fill="#000" opacity=".6" />
        <circle r={rad} fill={t.acento} stroke="#0b0a09" strokeWidth=".07" />
        <svg x={-rad * 0.84} y={-rad * 0.84} width={rad * 1.68} height={rad * 1.68} viewBox="0 0 100 100"><clipPath id={`c${u.id}`}><circle cx="50" cy="50" r="50" /></clipPath><g clipPath={`url(#c${u.id})`} opacity={u.lista || es ? 1 : 0.45}><ContenidoRetrato equipo={p.equipos[u.lado].id} agente={a.id} familia={p.equipos[u.lado].familia} cabeza={a.cabeza} semilla={+u.id.split('-')[1]} /></g></svg>
        <path d={`M${-rad} ${rad * 0.98}h${rad * 2}`} stroke="#0b0a09" strokeWidth=".24" /><path d={`M${-rad + 0.04} ${rad * 0.98}h${(rad * 2 - 0.08) * (u.heridas / a.heridas)}`} stroke={u.heridas < a.heridas / 2 ? '#e8604a' : '#9ccc72'} strokeWidth=".15" />
        <rect x={-rad - 0.05} y={-rad - 0.05} width=".36" height=".36" transform={`rotate(45 ${-rad + 0.13} ${-rad + 0.13})`} fill={u.orden === 'trabar' ? '#ef8433' : '#5f6d79'} stroke="#0b0a09" strokeWidth=".06" />
        {Object.keys(u.fichas).length > 0 && <circle cx={rad * 0.8} cy={-rad * 0.8} r=".2" fill="#a9c94f" stroke="#0b0a09" strokeWidth=".06" />}
      </g>
    )
  }
  return (
    <div className="tablero" data-guia="tablero">
      <div className="tablero-vista" style={{ aspectRatio: `${tamano[0]} / ${tamano[1]}` }} data-zoom={zoom > 1 || undefined}>
        <svg ref={r} viewBox={`0 0 ${tamano[0]} ${tamano[1]}`} style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%`, touchAction: arrastra || mueve ? 'none' : 'pan-x pan-y' }} role="group" aria-label="Tablero de 30 por 22 pulgadas" onPointerDown={pulsaFondo} onPointerMove={mueveCursor} onPointerUp={suelta} onPointerCancel={() => setArrastra(null)}>
          <g ref={g} transform={vert ? `translate(${ALTO} 0) rotate(90)` : undefined}>
            <image href={`./arte/suelo-${p.suelo}.webp`} width="30" height="22" preserveAspectRatio="none" />
            {[0, 1].map((l) => <rect key={l} x={l ? 27 : 0} width="3" height="22" fill={lado(l as 0 | 1)} opacity={p.fase === 'despliegue' ? 0.3 : 0.13} />)}
            <path d="M15 0V22" stroke="#f0e3c0" strokeWidth=".05" strokeDasharray=".5 .4" opacity=".55" />
            <path d="M3 0V22M27 0V22" stroke="#f0e3c0" strokeWidth=".06" strokeDasharray=".3 .25" opacity=".6" />
            {p.terreno.map((z) => { const q = arrastra?.tipo === 'z' && arrastra.id === z.id ? { ...z, ...arrastra.pos } : z; return <PiezaTerreno key={z.id} z={q} activa={piezaSel === z.id} onClick={editar ? (e) => { setPiezaSel(z.id); agarra(e, 'z', z.id, z) } : undefined} /> })}
            {p.objetivos.map((o, i) => { const c = controlDe(p, o), q = arrastra?.tipo === 'o' && arrastra.id === o.id ? arrastra.pos : o; return (
              <g key={o.id} transform={`translate(${q.x} ${q.y}) ${vert ? 'rotate(-90)' : ''}`} onPointerDown={editar ? (e) => agarra(e, 'o', o.id, o) : undefined} opacity={o.portador ? 0.55 : 1}>
                <title>{`Objetivo ${i + 1}: ${c === null ? 'sin dueño' : p.bandos[c].nombre}`}</title>
                <circle r="1.79" fill="none" stroke={c === null ? '#efe3c4' : lado(c)} strokeWidth=".05" strokeDasharray=".2 .2" opacity=".6" />
                <circle r=".79" fill="#15110c" stroke={c === null ? '#efe3c4' : lado(c)} strokeWidth=".17" /><path d="M0-.52.42.3H-.42Z" fill={o.marca === null ? '#efe3c4' : lado(o.marca)} /><text y=".22" textAnchor="middle" fontSize=".52" fontWeight="700" fill="#15110c" className="cifra">{i + 1}</text>
              </g>) })}
            {p.marcadores.map((m) => <g key={m.id} transform={`translate(${m.x} ${m.y})`} onPointerDown={editar ? (e) => { e.stopPropagation(); hacer({ t: 'quitarMarcador', id: m.id }) } : undefined}><title>{m.tipo}</title>{m.tipo === 'humo' && <circle r="1" fill="#c9cdd0" opacity=".45" />}{m.tipo === 'barrer' && <circle r="5" fill="none" stroke={lado(m.lado)} strokeWidth=".07" strokeDasharray=".4 .3" />}{m.tipo === 'moscas' && <circle r="1" fill="#6b7a2c" opacity=".45" />}<rect x="-.35" y="-.35" width=".7" height=".7" transform="rotate(45)" fill={lado(m.lado)} stroke="#0b0a09" strokeWidth=".08" /></g>)}
            {dMira && [...visiones].map(([id, v]) => { const t = unidad(p, id), ok = v.visible && (t.orden === 'trabar' || !v.cubierto); return <g key={id} pointerEvents="none"><path d={`M${dMira.x} ${dMira.y}L${t.pos!.x} ${t.pos!.y}`} stroke={ok ? '#ffb27a' : '#7b8389'} strokeWidth={elegida === id ? 0.13 : 0.06} strokeDasharray={ok ? undefined : '.25 .25'} opacity={elegida === id || ok ? 0.8 : 0.35} /></g> })}
            {mueve && activa?.pos && <g pointerEvents="none"><circle cx={activa.pos.x} cy={activa.pos.y} r={alcanceMovimiento(p, mueve.id)} fill="#fff0c4" opacity=".1" /><circle cx={activa.pos.x} cy={activa.pos.y} r={alcanceMovimiento(p, mueve.id)} fill="none" stroke="#fff0c4" strokeWidth=".07" strokeDasharray=".35 .25" />
              {puntoRuta && final.length > 1 && <><path d={`M${final.map((q) => `${q.x} ${q.y}`).join('L')}`} fill="none" stroke={permiso?.ok ? '#a8e07c' : '#ff8a6e'} strokeWidth=".12" /><circle cx={puntoRuta.x} cy={puntoRuta.y} r={radioPeana(agenteDe(p, activa).peana)} fill={permiso?.ok ? '#a8e07c' : '#ff8a6e'} opacity=".5" /><g transform={`translate(${puntoRuta.x} ${puntoRuta.y}) ${vert ? 'rotate(-90)' : ''}`}><text y="-.95" textAnchor="middle" fontSize=".9" fontWeight="700" className="cifra" fill="#fff" stroke="#000" strokeWidth=".18" paintOrder="stroke">{coste}"</text></g></>}</g>}
            {p.unidades.map((u) => <Ficha key={u.id} u={u} />)}
            {reglaFin.length === 2 && <g pointerEvents="none"><path d={`M${reglaFin[0].x} ${reglaFin[0].y}L${reglaFin[1].x} ${reglaFin[1].y}`} stroke="#9fe0ff" strokeWidth=".1" /><g transform={`translate(${(reglaFin[0].x + reglaFin[1].x) / 2} ${(reglaFin[0].y + reglaFin[1].y) / 2}) ${vert ? 'rotate(-90)' : ''}`}><text y="-.3" textAnchor="middle" fontSize="1" fontWeight="700" className="cifra" fill="#fff" stroke="#000" strokeWidth=".2" paintOrder="stroke">{distancia(reglaFin[0], reglaFin[1]).toFixed(1)}"</text></g></g>}
          </g>
        </svg>
      </div>
      <div className="tablero-zoom"><Boton chico icono="menos" aria-label="Alejar" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))} /><Boton chico icono="mas" aria-label="Acercar" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.5))} /></div>
      {mueve && <div className="tablero-aviso losa" role="status"><p>{ruta.length < 2 ? <>{mueve.nombre}: toca el destino, hasta {alcanceMovimiento(p, mueve.id)}". Puedes marcar varios tramos.</> : (() => { const v = validarDestino(p, mueve.id, activa!, ruta[ruta.length - 1], costeRuta(ruta)); return v.ok ? <>Recorre {costeRuta(ruta)}" de {alcanceMovimiento(p, mueve.id)}".</> : <strong>{v.motivo}.</strong> })()}</p><div className="fila envuelve">
        {ruta.length > 1 && (() => { const v = validarDestino(p, mueve.id, activa!, ruta[ruta.length - 1], costeRuta(ruta)); return <Boton chico mudo tono="fuerte" onClick={mover}>{v.ok ? 'Confirmar movimiento' : 'Moverlo igualmente'}</Boton> })()}
        {ruta.length > 1 && <Boton chico icono="deshacer" onClick={() => setRuta((v) => v.slice(0, -1))}>Borrar tramo</Boton>}<Boton chico onClick={() => onAccion(null)}>Cancelar</Boton></div></div>}
      {editar && <div className="tablero-aviso losa"><p>{sel ? clases[sel.tipo].nombre : 'Arrastra agentes, terreno y objetivos. Toca una pieza para girarla o quitarla.'}</p><div className="fila envuelve">
        {sel ? <><Boton chico icono="girar" onClick={() => hacer({ t: 'pieza', pieza: { ...sel, g: (sel.g + 15) % 360 } })}>Girar 15°</Boton><Boton chico icono="basura" onClick={() => { hacer({ t: 'quitarPieza', id: sel.id }); setPiezaSel(null) }}>Quitar</Boton></>
          : Object.entries(clases).map(([t, c]) => <Boton key={t} chico icono="mas" onClick={() => hacer({ t: 'pieza', pieza: { id: `z${Date.now().toString(36)}`, tipo: t, x: 15, y: 11, an: t === 'plataforma' ? 4 : t === 'pilar' ? 1.6 : t === 'contenedor' ? 3 : 3, al: t === 'plataforma' ? 4 : t === 'pilar' ? 1.6 : t === 'contenedor' ? 1.6 : 0.6, g: 0 } })}>{c.nombre}</Boton>)}</div></div>}
      {p.fase === 'despliegue' && !editar && p.unidades.some((u) => u.pos && !enDescenso(disco(p, u)!, u.lado)) && <p className="nota mal">Hay agentes fuera de su zona de descenso.</p>}
    </div>
  )
}
