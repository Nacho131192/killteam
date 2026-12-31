import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { compararPartidas, type Animacion } from '../motor/animaciones'
import { ALTO, ANCHO, radioPeana, type Pieza, type Punto } from '../motor/geometria'
import { agenteDe, clases, controlDe, type Partida, type Unidad } from '../motor/partida'
import type { Estilo, Mascara, Primitiva } from '../motor/proyecciones'
import { temaDe } from '../ui/emblemas'
import { ContenidoRetrato } from '../ui/Retrato'
import type { PropsVista } from './Tablero'

const COLOR: Record<string, [string, string]> = { muro: ['#6f6a62', '#2b2825'], pilar: ['#7d7468', '#2f2b26'], contenedor: ['#74503a', '#2d1c12'], plataforma: ['#5c6167', '#25282b'], ruina: ['#8a8171', '#3a352d'], barricada: ['#7c7a52', '#34331f'], 'barricada-pesada': ['#5b5f49', '#23251a'], alambre: ['#8d8d8d', '#444'] }
const TINTA: Record<Estilo, string> = { mov: '#a9e87a', movmal: '#ff6a4c', alcance: '#8fc7ea', tiro: '#ffc06a', bloqueo: '#a7adb3', area: '#ff7a3d', rafaga: '#ffa63d', llama: '#ff7a1f', control: '#f4e3b4', amenaza: '#ff5a5a', apoyo: '#8fd0ff', rastro: '#d8c690', regla: '#9fe0ff', granada: '#d6e6ee', ia: '#d9a2ff', vida: '#ffffff' }
export const PiezaTerreno = memo(function PiezaTerreno({ z, activa }: { z: Pieza; activa?: boolean }) {
  const [a, b] = COLOR[z.tipo] ?? COLOR.muro, c = clases[z.tipo], ho = z.an >= z.al, l = Math.max(z.an, z.al)
  return (
    <g transform={`translate(${z.x} ${z.y}) rotate(${z.g})`} data-pieza={z.id}>
      <title>{c?.nombre}</title>
      <rect x={-z.an / 2 + 0.14} y={-z.al / 2 + 0.2} width={z.an} height={z.al} fill="#000" opacity=".55" />
      <rect x={-z.an / 2} y={-z.al / 2} width={z.an} height={z.al} fill={z.tipo === 'alambre' ? 'none' : a} stroke={activa ? '#ffd98a' : b} strokeWidth={activa ? 0.14 : 0.1} strokeDasharray={z.tipo === 'alambre' ? '.3 .2' : undefined} />
      {z.tipo === 'plataforma' && <><rect x={-z.an / 2 + 0.22} y={-z.al / 2 + 0.22} width={z.an - 0.44} height={z.al - 0.44} fill="#3d4146" stroke="#8d949b" strokeWidth=".05" /><path d={Array.from({ length: Math.floor((z.an - 0.5) / 0.4) }, (_, i) => `M${-z.an / 2 + 0.45 + i * 0.4} ${-z.al / 2 + 0.3}V${z.al / 2 - 0.3}`).join('')} stroke="#23262a" strokeWidth=".07" /></>}
      {z.tipo === 'contenedor' && <path d={Array.from({ length: Math.floor(l / 0.4) }, (_, i) => (ho ? `M${-z.an / 2 + 0.25 + i * 0.4} ${-z.al / 2 + 0.12}V${z.al / 2 - 0.12}` : `M${-z.an / 2 + 0.12} ${-z.al / 2 + 0.25 + i * 0.4}H${z.an / 2 - 0.12}`)).join('')} stroke="#4a2f1f" strokeWidth=".1" />}
      {(z.tipo === 'muro' || z.tipo === 'pilar') && <rect x={-z.an / 2 + 0.12} y={-z.al / 2 + 0.12} width={Math.max(0.1, z.an - 0.24)} height={Math.max(0.1, z.al - 0.24)} fill="#48443e" stroke="#a39b8c" strokeWidth=".04" />}
      {z.tipo === 'ruina' && <path d={ho ? `M${-z.an / 2 + 0.15} 0H${z.an / 2 - 0.15}` : `M0 ${-z.al / 2 + 0.15}V${z.al / 2 - 0.15}`} stroke="#524b3f" strokeWidth=".14" strokeDasharray=".5 .12" />}
    </g>
  )
})
export function MiniMapa({ mapa }: { mapa: { suelo: string; terreno: Omit<Pieza, 'id'>[]; objetivos: number[][] } }) {
  return <svg viewBox="0 0 30 22" className="minimapa" aria-hidden="true"><image href={`./arte/suelo-${mapa.suelo}.webp`} width="30" height="22" preserveAspectRatio="none" /><path d="M3 0V22M27 0V22" stroke="#e9d9ae" strokeWidth=".1" strokeDasharray=".4 .3" opacity=".7" />{mapa.terreno.map((z, i) => <PiezaTerreno key={i} z={{ ...z, id: '' }} />)}{mapa.objetivos.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r=".79" fill="#d9ab4a" stroke="#1b1106" strokeWidth=".15" />)}</svg>
}
/** La zona alcanzable se pinta como imagen suavizada: miles de casillas en un solo elemento. */
function CapaMascara({ m }: { m: Mascara }) {
  const url = useMemo(() => {
    const c = document.createElement('canvas'), x = c.getContext('2d')!, h = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), a = h(TINTA[m.e]), b = h(TINTA[m.e2 ?? m.e])
    c.width = m.n; c.height = m.m
    const d = x.createImageData(m.n, m.m)
    m.datos.forEach((v, i) => { const k = v === 2 ? b : a; d.data.set([k[0], k[1], k[2], v === 2 ? 125 : v ? 62 : 0], i * 4) })
    x.putImageData(d, 0, 0)
    return c.toDataURL()
  }, [m])
  return <image href={url} x={-m.celda / 2} y={-m.celda / 2} width={m.n * m.celda} height={m.m * m.celda} preserveAspectRatio="none" pointerEvents="none" />
}
const Capas = memo(function Capas({ ps, vert }: { ps: Primitiva[]; vert: boolean }) {
  return <g pointerEvents="none">{ps.map((x, i) => {
    const c = TINTA[x.e]
    if (x.t === 'circulo') return <circle key={i} cx={x.x} cy={x.y} r={x.r} fill={x.relleno ? c : 'none'} fillOpacity={x.e === 'control' ? 0.07 : 0.24} stroke={c} strokeOpacity={x.e === 'control' ? 0.45 : 0.95} strokeWidth={x.e === 'control' ? 0.04 : 0.09} strokeDasharray={x.trazos ? '.4 .28' : undefined} />
    if (x.t === 'linea') return <g key={i}><path d={`M${x.pts.map((q) => `${q.x} ${q.y}`).join('L')}`} fill="none" stroke={c} strokeWidth={(x.ancho ?? 0.09) * 1.4} strokeDasharray={x.trazos ? '.35 .27' : x.fluye ? '.9 .3' : undefined} className={x.fluye ? 'fluye' : undefined} />{x.flecha && x.pts.length > 1 && (() => { const f = x.pts[x.pts.length - 1], a = x.pts[x.pts.length - 2]; return <path d="M0 0-.62-.3-.62.3Z" fill={c} transform={`translate(${f.x} ${f.y}) rotate(${(Math.atan2(f.y - a.y, f.x - a.x) * 180) / Math.PI})`} /> })()}</g>
    if (x.t === 'franja') { const d = Math.hypot(x.a.x - x.de.x, x.a.y - x.de.y) || 1, nx = -(x.a.y - x.de.y) / d, ny = (x.a.x - x.de.x) / d; return <path key={i} d={`M${x.de.x + nx * 0.16} ${x.de.y + ny * 0.16}L${x.a.x + nx * x.an} ${x.a.y + ny * x.an}L${x.a.x - nx * x.an} ${x.a.y - ny * x.an}L${x.de.x - nx * 0.16} ${x.de.y - ny * 0.16}Z`} fill={c} opacity=".34" /> }
    if (x.t === 'cruz') return <path key={i} d="M-.24-.24.24.24M.24-.24-.24.24" stroke={c} strokeWidth=".12" transform={`translate(${x.x} ${x.y})`} />
    return <g key={i} transform={`translate(${x.x} ${x.y}) ${vert ? 'rotate(-90)' : ''}`}><text textAnchor="middle" fontSize={x.e === 'vida' ? '1.15' : '.78'} fontWeight="700" className="cifra" fill="#fff" stroke="#000" strokeWidth=".2" paintOrder="stroke">{x.s}</text></g>
  })}</g>
})
const Peana = memo(function Peana({ p, u, pos, elegida, vert, libre, onTecla }: { p: Partida; u: Unidad; pos: Punto; elegida: boolean; vert: boolean; libre: boolean; onTecla: (id: string) => void }) {
  const a = agenteDe(p, u), e = p.equipos[u.lado], r = radioPeana(a.peana), t = temaDe(e.familia), es = p.activa?.unidad === u.id
  return (
    <g data-unidad={u.id} className="peana" data-usada={(p.fase === 'tiroteo' && !u.lista && !es) || undefined} data-arrastra={libre || undefined} style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }} role="button" tabIndex={0} aria-label={`${u.nombre}, ${u.heridas} heridas, ${u.orden === 'trabar' ? 'trabado' : 'oculto'}${u.lista ? '' : ', usado'}`} onKeyDown={(k) => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); onTecla(u.id) } }}>
      <g transform={vert ? 'rotate(-90)' : undefined}><g className="peana-cuerpo">
        <circle r={Math.max(r + 0.12, 0.95)} fill="transparent" />
        {(es || elegida) && <circle r={r + 0.26} fill="none" stroke={es ? '#fff0c4' : t.vivo} strokeWidth=".12" strokeDasharray={es ? undefined : '.3 .18'} className={es ? 'pulso' : undefined} />}
        <circle cx=".07" cy=".12" r={r} fill="#000" opacity=".6" /><circle r={r} fill={t.acento} stroke="#0b0a09" strokeWidth=".07" />
        <svg x={-r * 0.84} y={-r * 0.84} width={r * 1.68} height={r * 1.68} viewBox="0 0 100 100"><clipPath id={`c${u.id}`}><circle cx="50" cy="50" r="50" /></clipPath><g clipPath={`url(#c${u.id})`} opacity={p.fase !== 'tiroteo' || u.lista || es ? 1 : 0.45}><ContenidoRetrato equipo={e.id} agente={a.id} familia={e.familia} cabeza={a.cabeza} semilla={+u.id.split('-')[1]} /></g></svg>
        <path d={`M${-r} ${r * 0.98}h${r * 2}`} stroke="#0b0a09" strokeWidth=".24" /><path d={`M${-r + 0.04} ${r * 0.98}h${(r * 2 - 0.08) * (u.heridas / a.heridas)}`} stroke={u.heridas < a.heridas / 2 ? '#e8604a' : '#9ccc72'} strokeWidth=".15" />
        <rect x={-r - 0.05} y={-r - 0.05} width=".36" height=".36" transform={`rotate(45 ${-r + 0.13} ${-r + 0.13})`} fill={u.orden === 'trabar' ? '#ef8433' : '#5f6d79'} stroke="#0b0a09" strokeWidth=".06" />
        {Object.keys(u.fichas).length > 0 && <circle cx={r * 0.8} cy={-r * 0.8} r=".2" fill="#a9c94f" stroke="#0b0a09" strokeWidth=".06" />}
      </g></g>
    </g>
  )
}, (a, b) => a.p === b.p && a.pos === b.pos && a.elegida === b.elegida && a.vert === b.vert && a.libre === b.libre)

/** Vista plana en SVG: para equipos modestos y para quien la prefiera. Comparte reglas y capas con la 3D. */
export default function Plano({ p, ps, mascara, elegida, arrastre, pieza, oyentes, onCamara, enfoque }: PropsVista) {
  const caja = useRef<HTMLDivElement>(null), g = useRef<SVGGElement>(null), previa = useRef(p), inicio = useRef<{ x: number; y: number; movido: boolean; agarra: { tipo: 'u' | 'z' | 'o'; id: string } | null; t: Parameters<typeof oyentes.onToque>[0] } | null>(null)
  const [vert, setVert] = useState(() => innerWidth < 640), [zoom, setZoom] = useState(1), [flotan, setFlotan] = useState<{ k: number; x: number; y: number; s: string; c: string }[]>([])
  const oy = useRef(oyentes)
  oy.current = oyentes
  useEffect(() => { const f = () => setVert(innerWidth < 640); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  const mover = (x: number, y: number) => caja.current?.scrollBy({ left: x * 18, top: y * 18, behavior: 'smooth' })
  const pantalla = (q: Punto) => { const v = new DOMPoint(q.x, q.y).matrixTransform(g.current!.getScreenCTM()!); return { x: v.x, y: v.y } }
  const enfocar = (id: string) => { const u = p.unidades.find((x) => x.id === id), c = caja.current; if (!u?.pos || !c || zoom === 1) return; const v = pantalla(u.pos), b = c.getBoundingClientRect(); c.scrollBy({ left: v.x - b.left - b.width / 2, top: v.y - b.top - b.height / 2, behavior: 'smooth' }) }
  useEffect(() => { onCamara({ acercar: (k) => setZoom((z) => Math.max(1, Math.min(3.5, z * k))), vista: (v) => (v === 'girar' ? setVert((x) => !x) : setZoom(1)), desplazar: mover, enfocar, enPantalla: pantalla }); return () => onCamara(null) })
  useEffect(() => { if (enfoque) enfocar(enfoque) }, [enfoque])
  // Animaciones con la API del navegador: mismas comparaciones que en 3D.
  useLayoutEffect(() => {
    const antes = previa.current
    previa.current = p
    if (antes === p || arrastre || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const xs = compararPartidas(antes, p), nodo = (id: string) => g.current?.querySelector<SVGGElement>(`[data-unidad="${id}"]`)
    let espera = 0
    const uno = (x: Animacion) => {
      if (x.t === 'disparo') { espera = 260; return }
      if (x.t === 'golpe') return
      const n = nodo(x.id), c = n?.querySelector('.peana-cuerpo')
      if (x.t === 'mover' && n) { const l = x.ruta.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - x.ruta[i].x, q.y - x.ruta[i].y), 0); n.animate(x.ruta.map((q) => ({ transform: `translate(${q.x}px, ${q.y}px)` })), { duration: Math.min(1400, 280 + l * 100), easing: 'cubic-bezier(.5, 0, .2, 1)' }) }
      if (x.t === 'dano') { c?.animate([{ transform: 'translate(0, 0)', filter: 'brightness(3)' }, { transform: 'translate(.2px, 0)' }, { transform: 'translate(-.16px, 0)' }, { transform: 'translate(.08px, 0)' }, { transform: 'none', filter: 'none' }], { duration: 380, delay: espera }) }
      if (x.t === 'activar') c?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.16, 1, .3, 1)' })
      if (x.t === 'orden') c?.animate([{ transform: 'rotateY(0)' }, { transform: 'scaleX(.1)' }, { transform: 'scaleX(1)' }], { duration: 320 })
      const u = p.unidades.find((y) => y.id === x.id)
      if ((x.t === 'dano' || x.t === 'curar') && u?.pos) { const k = Date.now() + Math.random(); setFlotan((v) => [...v, { k, ...u.pos!, s: `${x.t === 'dano' ? '−' : '+'}${x.n}`, c: x.t === 'dano' ? '#ff9a7e' : '#b9f090' }]); setTimeout(() => setFlotan((v) => v.filter((f) => f.k !== k)), 1400) }
    }
    xs.forEach(uno)
  }, [p, arrastre])
  const toque = (e: React.PointerEvent) => {
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(g.current!.getScreenCTM()!.inverse()), el = e.target as Element, de = (k: string) => el.closest?.(`[data-${k}]`)?.getAttribute(`data-${k}`) || null
    return { punto: { x: Math.round(q.x * 20) / 20, y: Math.round(q.y * 20) / 20 }, unidad: de('unidad'), pieza: de('pieza'), objetivo: de('objetivo') }
  }
  const baja = (e: React.PointerEvent) => { if (e.button) return; const t = toque(e), agarra = oy.current.agarrable(t); inicio.current = { x: e.clientX, y: e.clientY, movido: false, agarra, t }; if (agarra) e.currentTarget.setPointerCapture(e.pointerId) }
  const mueve = (e: React.PointerEvent) => { const i = inicio.current; if (i && Math.hypot(e.clientX - i.x, e.clientY - i.y) > 6) i.movido = true; if (i?.agarra) { if (i.movido) oy.current.onArrastre(i.agarra, toque(e).punto) } else if (e.pointerType === 'mouse' && !e.buttons) { const t = toque(e); oy.current.onCursor(t.punto, t.unidad) } }
  const sube = () => { const i = inicio.current; inicio.current = null; if (!i) return; if (i.agarra && i.movido) oy.current.onArrastre(i.agarra, { x: NaN, y: NaN }); else if (!i.movido) oy.current.onToque(i.t) }
  const lineas = useMemo(() => ps.filter((x) => x.t !== 'texto'), [ps]), textos = useMemo(() => ps.filter((x) => x.t === 'texto'), [ps])
  const [w, h] = vert ? [ALTO, ANCHO] : [ANCHO, ALTO], lado = (l: 0 | 1) => temaDe(p.equipos[l].familia).acento, puesto = (tipo: string, id: string, q: Punto) => (arrastre?.tipo === tipo && arrastre.id === id ? arrastre.pos : q)
  return (
    <div className="plano" ref={caja} style={{ ['--prop' as string]: `${w} / ${h}` }}>
      <svg viewBox={`0 0 ${w} ${h}`} style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%`, touchAction: arrastre || inicio.current?.agarra ? 'none' : 'pan-x pan-y' }} role="group" aria-label="Tablero de 30 por 22 pulgadas" onPointerDown={baja} onPointerMove={mueve} onPointerUp={sube} onPointerCancel={() => { inicio.current = null }} onPointerLeave={() => oy.current.onCursor(null, null)} onContextMenu={(e) => { e.preventDefault(); inicio.current = null; oy.current.onMenu((e.target as Element).closest?.('[data-unidad]')?.getAttribute('data-unidad') ?? null, e.clientX, e.clientY) }}>
        <g ref={g} transform={vert ? `translate(${ALTO} 0) rotate(90)` : undefined}>
          <image href={`./arte/suelo-${p.suelo}.webp`} width="30" height="22" preserveAspectRatio="none" />
          {[0, 1].map((l) => <rect key={l} x={l ? 27 : 0} width="3" height="22" fill={lado(l as 0 | 1)} opacity={p.fase === 'despliegue' ? 0.3 : 0.13} />)}
          <path d="M15 0V22" stroke="#f0e3c0" strokeWidth=".05" strokeDasharray=".5 .4" opacity=".55" /><path d="M3 0V22M27 0V22" stroke="#f0e3c0" strokeWidth=".06" strokeDasharray=".3 .25" opacity=".6" />
          {mascara && <CapaMascara m={mascara} />}
          {p.terreno.map((z) => <PiezaTerreno key={z.id} z={puesto('z', z.id, z) === z ? z : { ...z, ...arrastre!.pos }} activa={pieza === z.id} />)}
          {/* Las áreas y los vectores van por debajo de los objetivos: nunca los tapan. */}
          <Capas ps={lineas} vert={vert} />
          {p.objetivos.map((o, i) => { const c = controlDe(p, o), q = puesto('o', o.id, o); return (
            <g key={o.id} data-objetivo={o.id} transform={`translate(${q.x} ${q.y}) ${vert ? 'rotate(-90)' : ''}`} opacity={o.portador ? 0.55 : 1}><title>{`Objetivo ${i + 1}: ${c === null ? 'sin dueño' : p.bandos[c].nombre}`}</title><circle r=".79" fill="#15110c" stroke={c === null ? '#efe3c4' : lado(c)} strokeWidth=".17" /><path d="M0-.52.42.3H-.42Z" fill={o.marca === null ? '#efe3c4' : lado(o.marca)} /><text y=".22" textAnchor="middle" fontSize=".52" fontWeight="700" fill="#15110c" className="cifra">{i + 1}</text></g>) })}
          {p.marcadores.map((m) => <g key={m.id} transform={`translate(${m.x} ${m.y})`} pointerEvents="none"><title>{m.tipo}</title>{m.tipo === 'humo' && <circle r="1" fill="#c9cdd0" opacity=".5" />}{m.tipo === 'barrer' && <circle r="5" fill="none" stroke={lado(m.lado)} strokeWidth=".07" strokeDasharray=".4 .3" />}{m.tipo === 'moscas' && <circle r="1" fill="#6b7a2c" opacity=".5" />}<rect x="-.35" y="-.35" width=".7" height=".7" transform="rotate(45)" fill={lado(m.lado)} stroke="#0b0a09" strokeWidth=".08" /></g>)}
          {p.unidades.map((u) => !u.caida && u.pos && <Peana key={u.id} p={p} u={u} pos={puesto('u', u.id, u.pos)} elegida={elegida === u.id} vert={vert} libre={arrastre?.id === u.id} onTecla={(id) => oy.current.onToque({ punto: u.pos!, unidad: id, pieza: null, objetivo: null })} />)}
          <Capas ps={textos} vert={vert} />
          {flotan.map((f) => <g key={f.k} transform={`translate(${f.x} ${f.y}) ${vert ? 'rotate(-90)' : ''}`} pointerEvents="none"><text className="flota-svg cifra" textAnchor="middle" fontSize="1.3" fontWeight="700" fill={f.c} stroke="#000" strokeWidth=".24" paintOrder="stroke">{f.s}</text></g>)}
        </g>
      </svg>
    </div>
  )
}
