import { useEffect, useMemo, useRef } from 'react'
import { compararPartidas } from '../motor/animaciones'
import type { Partida } from '../motor/partida'
import { alCambiarRetratos, urlRetrato } from '../estado/retratos'
import { miLado } from '../red/sesion'
import { Busto } from '../ui/Retrato'
import { Escena3D, type Oyentes } from './Escena3D'
import type { Camara } from './intencion'
import type { PropsVista } from './Tablero'

/** Retratos distintos que hay en juego: cada uno se convierte en la cara de su medallón. */
const carasDe = (p: Partida) => [...new Map(p.unidades.map((u) => { const e = p.equipos[u.lado], a = e.agentes.find((x) => x.id === u.agente)!; return [`${e.id}/${a.id}`, { clave: `${e.id}/${a.id}`, e, a }] })).values()]

export default function Tablero3D({ p, ps, mascara, elegida, arrastre, pieza, nivel, adapta, oyentes, onCamara, enfoque }: PropsVista & { nivel: 'alta' | 'media' | 'baja'; adapta: boolean }) {
  const lienzo = useRef<HTMLCanvasElement>(null), rotulos = useRef<HTMLDivElement>(null), bustos = useRef<HTMLDivElement>(null), esc = useRef<Escena3D | null>(null), previa = useRef<Partida | null>(null), oy = useRef(oyentes)
  oy.current = oyentes
  const caras = useMemo(() => carasDe(p), [p.id, p.equipos, p.unidades.length])
  useEffect(() => {
    const puente: Oyentes = { onToque: (t) => oy.current.onToque(t), onCursor: (q, u) => oy.current.onCursor(q, u), agarrable: (t) => oy.current.agarrable(t), onArrastre: (a, q) => oy.current.onArrastre(a, q), onPerdido: () => oy.current.onPerdido?.() }
    const s = (esc.current = new Escena3D(lienzo.current!, rotulos.current!, puente, nivel, adapta, miLado() ?? 0))
    previa.current = null
    if (import.meta.env.DEV) (window as unknown as { escena3d: Escena3D }).escena3d = s
    onCamara({ acercar: (k) => s.acercar(k), vista: (v) => s.vista(v), desplazar: (x, z) => s.desplazar(x, z), enfocar: (id) => s.enfocar(id), enPantalla: (q) => s.enPantalla(q) } satisfies Camara)
    return () => { esc.current = null; onCamara(null); s.dispose() }
  }, [nivel])
  useEffect(() => {
    let vivo = true
    const cargar = () => caras.forEach(({ clave, e, a }) => {
      const img = new Image(), propia = urlRetrato(e.id, a.id)
      const svg = bustos.current?.querySelector(`[data-cara="${CSS.escape(clave)}"]`)
      const dibujo = () => (svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}` : '')
      img.onload = () => { if (vivo) esc.current?.ponerCara(clave, img) }
      img.onerror = () => { if (img.src !== dibujo() && dibujo()) img.src = dibujo() }
      img.src = propia ?? dibujo()
    })
    cargar()
    const fin = alCambiarRetratos(cargar)
    return () => { vivo = false; fin() }
  }, [caras, nivel])
  useEffect(() => {
    const s = esc.current
    if (!s) return
    const antes = previa.current
    previa.current = p
    const xs = antes && antes !== p ? compararPartidas(antes, p) : []
    s.sincronizar(p, { elegida, arrastre, pieza })
    if (xs.length && !arrastre) s.animar(xs)
  }, [p, elegida, arrastre, pieza, nivel])
  useEffect(() => { esc.current?.proyectar(ps, mascara) }, [ps, mascara, nivel])
  useEffect(() => { if (enfoque) esc.current?.enfocar(enfoque) }, [enfoque])
  return (
    <div className="escena">
      <canvas ref={lienzo} aria-label="Tablero de 30 por 22 pulgadas en tres dimensiones" role="img" />
      <div ref={rotulos} className="rotulos" aria-hidden="true" />
      <div ref={bustos} className="oculto-visual" aria-hidden="true">{caras.map(({ clave, e, a }) => <svg key={clave} data-cara={clave} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256"><Busto cabeza={a.cabeza} familia={e.familia} semilla={a.id.length} /></svg>)}</div>
    </div>
  )
}
