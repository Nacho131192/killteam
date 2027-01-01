import { useEffect, useMemo, useRef } from 'react'
import { compararPartidas } from '../motor/animaciones'
import type { Partida } from '../motor/partida'
import { alCambiarRetratos, urlRetrato } from '../estado/retratos'
import { miLado } from '../red/sesion'
import { ajustes, alCambiarAjustes } from '../estado/ajustes'
import { libreaDe, temaDe } from '../ui/emblemas'
import { Figura, LIENZO } from '../ui/Figura'
import { Busto } from '../ui/Retrato'
import { claveCara, Escena3D, type Oyentes } from './Escena3D'
import type { Camara } from './intencion'
import type { Nivel3D } from './perfiles'
import type { PropsVista } from './Tablero'

/** Retratos distintos que hay en juego: cada uno se convierte en la cara de su medallón. */
const carasDe = (p: Partida) => [...new Map(p.unidades.map((u) => { const e = p.equipos[u.lado], a = e.agentes.find((x) => x.id === u.agente)!, clave = claveCara(p, u); return [clave, { clave, e, a, familia: libreaDe(p.equipos, u.lado) }] })).values()]

export default function Tablero3D({ p, ps, mascara, elegida, arrastre, pieza, mira, nivel, adapta, oyentes, onCamara, enfoque }: PropsVista & { nivel: Nivel3D; adapta: boolean }) {
  const lienzo = useRef<HTMLCanvasElement>(null), rotulos = useRef<HTMLDivElement>(null), bustos = useRef<HTMLDivElement>(null), esc = useRef<Escena3D | null>(null), previa = useRef<Partida | null>(null), oy = useRef(oyentes)
  oy.current = oyentes
  const caras = useMemo(() => carasDe(p), [p.id, p.equipos, p.unidades.length])
  useEffect(() => {
    const puente: Oyentes = { onToque: (t) => oy.current.onToque(t), onCursor: (q, u) => oy.current.onCursor(q, u), agarrable: (t) => oy.current.agarrable(t), onArrastre: (a, q) => oy.current.onArrastre(a, q), onPerdido: () => oy.current.onPerdido?.(), onMenu: (u, x, y) => oy.current.onMenu(u, x, y) }
    const s = (esc.current = new Escena3D(lienzo.current!, rotulos.current!, puente, nivel, adapta, miLado() ?? 0, ajustes().visual))
    // Las capas visuales se conmutan en vivo, sin rehacer la escena ni perder la cámara.
    let visual = ajustes().visual
    const baja = alCambiarAjustes(() => { const v = ajustes().visual; if (v !== visual) { visual = v; s.capasVisuales(v) } })
    previa.current = null
    if (import.meta.env.DEV) (window as unknown as { escena3d: Escena3D }).escena3d = s
    onCamara({ acercar: (k) => s.acercar(k), vista: (v) => s.vista(v), desplazar: (x, z) => s.desplazar(x, z), enfocar: (id, cerca) => s.enfocar(id, cerca), enPantalla: (q) => s.enPantalla(q), puntoDeVista: (id, a) => s.puntoDeVista(id, a), marcar: (ms) => s.marcar(ms), mirarA: (id) => s.mirarA(id), girarVista: (x, y) => s.girarVista(x, y), optica: (k) => s.optica(k) } satisfies Camara)
    return () => { baja(); esc.current = null; onCamara(null); s.dispose() }
  }, [nivel])
  useEffect(() => {
    let vivo = true
    const cargar = () => caras.forEach(({ clave, e, a, familia }) => {
      const img = new Image(), propia = urlRetrato(e.id, a.id)
      const dibujo = (n: string) => { const svg = bustos.current?.querySelector(`[data-${n}="${CSS.escape(clave)}"]`); return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}` : '' }
      // Con foto propia, el standee la muestra a ella; si falta o no se puede leer, la figura ilustrada.
      const color = temaDe(familia).acento, figura = () => { const f = new Image(); f.onload = () => { if (vivo) esc.current?.ponerStandee(clave, f, false, color) }; f.src = dibujo('figura') }
      let foto = !!propia
      img.onload = () => { if (!vivo) return; esc.current?.ponerCara(clave, img); if (foto) esc.current?.ponerStandee(clave, img, true, color) }
      img.onerror = () => { if (foto) { foto = false; img.src = dibujo('cara'); figura() } }
      img.src = propia ?? dibujo('cara')
      if (!foto) figura()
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
    s.sincronizar(p, { elegida, arrastre, pieza, mira })
    if (xs.length && !arrastre) s.animar(xs)
  }, [p, elegida, arrastre, pieza, mira, nivel])
  useEffect(() => { esc.current?.proyectar(ps, mascara) }, [ps, mascara, nivel])
  useEffect(() => { if (enfoque) esc.current?.enfocar(enfoque) }, [enfoque])
  return (
    <div className="escena">
      <canvas ref={lienzo} aria-label="Tablero de 30 por 22 pulgadas en tres dimensiones" role="img" />
      <div ref={rotulos} className="rotulos" aria-hidden="true" />
      <div ref={bustos} className="oculto-visual" aria-hidden="true">{caras.map(({ clave, a, familia }) => <svg key={clave} data-cara={clave} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256"><Busto cabeza={a.cabeza} familia={familia} semilla={a.id.length} /></svg>)}
        {caras.map(({ clave, a, familia }) => <svg key={clave} data-figura={clave} xmlns="http://www.w3.org/2000/svg" viewBox={LIENZO.join(' ')} width="480" height="704"><Figura cabeza={a.cabeza} oficio={a.atributo} familia={familia} semilla={a.id.length} /></svg>)}</div>
    </div>
  )
}
