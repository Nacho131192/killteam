import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { leer, type Dado as DadoT, type Resultado } from '../motor/dados'
import { calidadReal, useAjustes } from '../estado/ajustes'
import { empiezaTirada } from '../estado/tirada'
import { sonar } from '../audio/sonido'
import type { Bandeja3D as TB, DadoVisto, Sitio } from './dados3d'
import { temaDe } from './emblemas'
import { Icono } from './iconos'
import { Dado } from './piezas'

const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** ¿Se ven los dados rodar? En tirada rápida, con movimiento reducido o en vista plana se muestran al momento. */
export const useDados3D = () => { const a = useAjustes(); return a.dados === 'bandeja' && !quieto() && calidadReal(a.calidad) !== 'plano' }
let modulo: typeof import('./dados3d') | null = null
const traer = async () => (modulo ??= await import('./dados3d'))

/** Tinte de los dados de un bando: cuerpo oscuro y puntos claros, para que se lean con cualquier color. */
const tinteDe = (familia: string) => { const t = temaDe(familia); return { cuerpo: t.fondo, punto: '#fff4d8', canto: t.acento } }

/** Recuento con palabra, cifra e icono: no depende del color. */
export function Recuento({ dados, objetivo, critico }: { dados: DadoT[]; objetivo: number; critico: number }) {
  const n = { critico: 0, normal: 0, fallo: 0 }
  for (const d of dados) n[leer(d, objetivo, critico)]++
  const x = (k: Resultado, uno: string, varios: string, i: 'mision' | 'check' | 'cerrar') => <span data-r={k} data-cero={!n[k] || undefined}><Icono n={i} tam={18} /><b className="cifra">{n[k]}</b> {n[k] === 1 ? uno : varios}</span>
  return <p className="recuento">{x('critico', 'crítico', 'críticos', 'mision')}{x('normal', 'normal', 'normales', 'check')}{x('fallo', 'fallo', 'fallos', 'cerrar')}</p>
}

/**
 * Los dados de una tirada. En la bandeja ruedan con física y luego se ordenan; encima de cada uno hay un botón
 * de verdad, así que se eligen igual con dedo, ratón, teclado o lector de pantalla.
 */
export function Bandeja({ dados, objetivo, critico = 6, familias, sel = [], onDado, etiquetas, animar, ordena = true, resultados, onQuieta }: { /** Cuando no se miden contra un objetivo, como en la iniciativa */ resultados?: Resultado[]; dados: DadoT[]; objetivo: number; critico?: number; /** Una por dado, o una para todos */ familias: string[]; sel?: number[]; onDado?: (i: number) => void; etiquetas: string[]; /** Acaban de tirarse: si no, aparecen ya colocados */ animar: boolean; ordena?: boolean; onQuieta?: (si: boolean) => void }) {
  const en3d = useDados3D(), [listo, setListo] = useState(!!modulo), [falla, setFalla] = useState(false), usa = en3d && !falla && dados.length > 0
  const caja = useRef<HTMLDivElement>(null), lienzo = useRef<HTMLCanvasElement>(null), b = useRef<TB | null>(null), fin = useRef<(() => void) | null>(null), aviso = useRef(onQuieta), primera = useRef(true)
  const [parada, setParada] = useState(!animar), [sitios, setSitios] = useState<Sitio[]>([])
  aviso.current = onQuieta
  useEffect(() => { if (usa && !listo) { const f = empiezaTirada(); void traer().then((m) => { if (m.bandejaDisponible()) setListo(true); else setFalla(true) }, () => setFalla(true)).finally(f); return f } }, [usa, listo])
  useEffect(() => { if (!usa) { setParada(true); aviso.current?.(true) } }, [usa])
  const ver = (d: DadoT, i: number) => resultados?.[i] ?? leer(d, objetivo, critico)
  const vistos: DadoVisto[] = dados.map((dado, i) => ({ dado, r: ver(dado, i), tinte: tinteDe(familias[i] ?? familias[0]) }))
  // La bandeja nace con el componente y se va con él; lo que cambia después son sus dados.
  useLayoutEffect(() => {
    if (!usa || !listo) return
    const x = (b.current = new modulo!.Bandeja3D(lienzo.current!, {
      quieta: (si) => { if (si) { fin.current?.(); fin.current = null; setSitios(x.sitios()) } else fin.current ??= empiezaTirada(); setParada(si); aviso.current?.(si) },
      golpe: (f) => sonar('dado', f), revela: (r) => { if (r === 'critico') sonar('critico'); else if (r === 'normal') sonar('exito') },
    }, ordena))
    const mide = () => { const w = caja.current?.clientWidth; if (w) { x.medir(w, dados.length); if (!x.rodando) setSitios(x.sitios()) } }
    mide()
    const ro = new ResizeObserver(mide)
    ro.observe(caja.current!)
    return () => { ro.disconnect(); x.dispose(); b.current = null; fin.current?.(); fin.current = null }
  }, [usa, listo, dados.length])
  const firma = JSON.stringify(dados) + objetivo + critico
  useLayoutEffect(() => { if (!b.current) return; b.current.poner(vistos, primera.current ? animar : true); primera.current = false }, [firma, usa, listo])
  useEffect(() => { b.current?.elegir(sel) }, [sel.join(), listo])
  if (!usa) return <div className="dados">{dados.map((d, i) => <Dado key={`${i}-${d.valor}-${d.repetido}`} dado={d} objetivo={objetivo} critico={critico} retraso={animar ? i * 45 : 0} elegido={sel.includes(i)} etiqueta={etiquetas[i] ?? etiquetas[0]} onClick={onDado && d.valor !== null ? () => onDado(i) : undefined} />)}</div>
  return (
    <div ref={caja} className="bandeja" data-rueda={!parada || undefined} onPointerDown={() => { if (!parada) b.current?.saltar() }}>
      <canvas ref={lienzo} aria-hidden="true" />
      {!parada && <button type="button" className="bandeja-salta" onClick={() => b.current?.saltar()}>Toca para ver el resultado</button>}
      {parada && sitios.length === dados.length && dados.map((d, i) => { const r = ver(d, i), s = sitios[i]; return (
        <button key={i} type="button" className="bandeja-dado" data-r={r} data-repetido={d.repetido || undefined} aria-pressed={sel.includes(i)} disabled={!onDado || d.valor === null} style={{ left: s.x, top: s.y, width: s.lado, height: s.lado }}
          aria-label={`${etiquetas[i] ?? `${etiquetas[0]} ${i + 1}`}: ${d.valor === null ? 'guardado sin tirar' : `${d.valor}${resultados ? '' : `, ${r === 'critico' ? 'crítico' : r}`}`}${d.repetido ? ', repetido' : ''}`} onClick={() => onDado?.(i)}>{r === 'fallo' && !resultados && <Icono n="cerrar" tam={20} />}</button>) })}
    </div>
  )
}
