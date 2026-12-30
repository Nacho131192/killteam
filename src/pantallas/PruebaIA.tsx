import { useEffect, useRef, useState } from 'react'
import { useEquipos } from '../estado/equipos'
import { NIVELES, ORDEN_NIVELES } from '../ia/niveles'
import type { Nivel } from '../motor/partida'
import { sonar } from '../audio/sonido'
import { Boton } from '../ui/piezas'
import { jugables } from './Solo'

type R = { ok: true; a: Nivel; b: Nivel; pv: [number, number]; pasos: number; peor: number; ms: number; equipos: string[] } | { ok: false; a: Nivel; b: Nivel; error: string; equipos: string[] }
const CRUCES = ORDEN_NIVELES.flatMap((a) => ORDEN_NIVELES.map((b) => [a, b] as [Nivel, Nivel]))
/** Simulación rápida: la IA juega sola todos los cruces de dificultad y se comprueba que cada batalla acaba bien. */
export function PruebaIA() {
  const eqs = useEquipos(), hilo = useRef<Worker | null>(null), [rs, setRs] = useState<R[]>([]), [corre, setCorre] = useState(false), [error, setError] = useState(false)
  useEffect(() => () => hilo.current?.terminate(), [])
  const parar = () => { hilo.current?.terminate(); hilo.current = null; setCorre(false) }
  const empezar = () => {
    parar(); setRs([]); setError(false); setCorre(true)
    try {
      const w = (hilo.current = new Worker(new URL('../ia/obreroPrueba.ts', import.meta.url), { type: 'module' })), base = Math.floor(Math.random() * 1e6)
      w.onmessage = (e: MessageEvent<R | { fin: true }>) => { if ('fin' in e.data) { parar(); sonar('guardar') } else { const r = e.data; setRs((v) => [...v, r]) } }
      w.onerror = () => { setError(true); parar() }
      w.postMessage({ batallas: CRUCES.map(([a, b], i) => [base + i, a, b]), equipos: jugables(eqs.values()) })
    } catch { setError(true); setCorre(false) }
  }
  const mal = rs.filter((r) => !r.ok), bien = rs.flatMap((r) => (r.ok ? [r] : []))
  return (
    <section className="losa pila"><h2>Batallas de prueba</h2><p>La IA juega sola {CRUCES.length} batallas completas, una por cada cruce de dificultades, y se vigila que ninguna se bloquee, dé vueltas o deje la mesa incoherente. Tarda alrededor de un minuto y puedes seguir usando la app.</p>
      <div className="fila envuelve"><Boton tono={corre ? undefined : 'fuerte'} onClick={corre ? parar : empezar}>{corre ? 'Parar' : rs.length ? 'Repetir' : 'Empezar'}</Boton>{(corre || rs.length > 0) && <progress max={CRUCES.length} value={rs.length} aria-label="Batallas jugadas" />}<span className="cifra" role="status">{rs.length ? `${rs.length} de ${CRUCES.length}` : ''}</span></div>
      {error && <p className="nota mal" role="alert">Este navegador no ha podido abrir el hilo de la prueba.</p>}
      {rs.length > 0 && <table className="tabla-ia"><thead><tr><th scope="col">Contra</th>{ORDEN_NIVELES.map((n) => <th key={n} scope="col">{NIVELES[n].nombre}</th>)}</tr></thead><tbody>{ORDEN_NIVELES.map((a) => <tr key={a}><th scope="row">{NIVELES[a].nombre}</th>{ORDEN_NIVELES.map((b) => { const r = rs.find((x) => x.a === a && x.b === b); return <td key={b} className="cifra" data-ok={r?.ok} title={r && !r.ok ? r.error : undefined}>{!r ? '' : r.ok ? `${r.pv[0]} a ${r.pv[1]}` : 'Fallo'}</td> })}</tr>)}</tbody></table>}
      {mal.map((r, i) => <p key={i} className="nota mal">{!r.ok && r.error}</p>)}
      {!corre && rs.length === CRUCES.length && <p className={`nota ${mal.length ? 'mal' : 'bien'}`} role="status">{mal.length ? `${mal.length} batallas han fallado.` : `Todas han terminado bien. ${Math.round(bien.reduce((s, r) => s + r.pasos, 0) / bien.length)} decisiones por batalla; la más lenta tardó ${Math.round(Math.max(...bien.map((r) => r.peor)))} ms.`}</p>}
    </section>
  )
}
