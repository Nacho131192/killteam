import type { ReactNode } from 'react'
import { cambiarAjustes, useAjustes } from '../estado/ajustes'
import { NIVELES } from '../ia/niveles'
import { ladoHumano, pausarIA, reiniciarIA, useIA } from '../ia/piloto'
import type { Motivo, PasoPlan } from '../ia/planes'
import { agenteDe, basicas, otro, unidad, type Partida } from '../motor/partida'
import { usable } from '../motor/usos'
import { estiloTema } from '../ui/emblemas'
import { Icono, type NombreIcono } from '../ui/iconos'
import { Boton, Interruptor } from '../ui/piezas'
import { Cara } from './Cara'

const SIGNO: Record<Motivo['tipo'], NombreIcono> = { atacar: 'disparar', cargar: 'combatir', objetivo: 'mision', mision: 'mision', avanzar: 'correr', cubrirse: 'escudo', apoyar: 'unica', aguantar: 'ocultar' }
function pasoEnPalabras(p: Partida, quien: string, x: PasoPlan) {
  const nombre = (id: string | null) => p.unidades.find((u) => u.id === id)?.nombre ?? 'su blanco'
  if (x.t === 'mover') return `${basicas.find((b) => b.id === x.accion)!.nombre}, ${x.coste}"`
  if (x.t === 'disparar') { const w = agenteDe(p, unidad(p, quien)).armas.find((y) => y.id === x.arma); return `Disparar a ${nombre(x.blanco)}${w ? ` con ${w.nombre.toLowerCase()}` : ''}` }
  return x.t === 'combatir' ? `Combatir contra ${nombre(x.blanco)}` : x.t === 'mision' ? 'Acción de misión' : x.t === 'estallar' ? 'Hacer estallar sus explosivos' : x.t === 'indukzion' ? 'Lanzar el induktor' : x.t === 'granada' ? (x.tipo === 'humo' ? 'Lanzar una granada de humo' : 'Lanzar una granada aturdidora') : `${usable(p, unidad(p, quien).lado, x.id, x.k)?.nombre ?? 'Usar una regla'}${x.elegido ? ` sobre ${nombre(x.elegido)}` : ''}`
}
/** Qué pretende la IA, con los pasos que le quedan y a qué ritmo juega. Nunca revela su operación secreta. */
export function PanelIA({ p, children }: { p: Partida; children?: ReactNode }) {
  const ia = useIA(), a = useAjustes(), yo = ladoHumano(p), l = yo === null ? (ia.lado ?? p.turno) : otro(yo), nivel = p.ias?.[l]
  if (!nivel) return null
  const activa = p.activa ? unidad(p, p.activa.unidad) : null, suya = activa?.lado === l || (!activa && p.turno === l && ['tiroteo', 'gambitos'].includes(p.fase)), quien = ia.plan ? p.unidades.find((u) => u.id === ia.plan!.unidad) : null
  const ajustar = (
    <details><summary>Ritmo de la IA y lecturas anteriores</summary><div className="pila">
      <div className="fila envuelve" role="radiogroup" aria-label="Ritmo de la IA">{([['pausada', 'Pausado'], ['normal', 'Normal'], ['rapida', 'Rápido']] as const).map(([id, t]) => <Boton key={id} chico role="radio" aria-checked={a.ritmoIA === id} onClick={() => cambiarAjustes({ ritmoIA: id })}>{t}</Boton>)}<Boton chico icono={ia.pausada ? 'siguiente' : undefined} aria-pressed={ia.pausada} onClick={() => pausarIA(!ia.pausada)}>{ia.pausada ? 'Reanudar la IA' : 'Pausar la IA'}</Boton></div>
      <Interruptor activo={a.intenciones} onCambio={(intenciones) => cambiarAjustes({ intenciones })} detalle="Apágalo para jugar a ciegas, como contra una persona">Ver las intenciones de la IA</Interruptor>
      {a.intenciones && ia.historial.length > 0 && <ol className="lecturas-ia">{ia.historial.slice(-8).reverse().map((h, i) => <li key={`${h.n}-${i}`}><span className="cifra">Punto {h.punto}</span> {h.texto}</li>)}</ol>}
    </div></details>
  )
  if (!suya) return ajustar
  return (
    <div className="pila" style={estiloTema(p.equipos[l].familia)} role="status">
      <div className="intencion fila envuelve" data-guia="intencion">
        {(activa ?? quien) && <Cara p={p} u={(activa ?? quien)!} tam={76} />}
        <div className="crece">{children ?? <h2>Turno de {p.bandos[l].nombre}</h2>}
          {ia.pausada ? <p className="alerta">La IA está en pausa.</p> : ia.error ? <p className="alerta">La IA ha tropezado con esta jugada. <Boton chico onClick={reiniciarIA}>Que lo piense otra vez</Boton></p>
            : !a.intenciones ? <p>{ia.pensando ? 'Está pensando su jugada…' : 'Está jugando.'}</p>
            : ia.motivo && !ia.pensando ? <p className="intencion-motivo"><Icono n={SIGNO[ia.motivo.tipo]} tam={24} /><strong>{ia.motivo.texto}</strong></p> : <p className="pensando">Estudia el tablero…</p>}</div>
        <span className="nivel cifra">{NIVELES[nivel].nombre}</span>
      </div>
      {a.intenciones && quien && !ia.pensando && ia.plan!.pasos.length > 0 && <ol className="pasos-ia">{ia.plan!.pasos.map((x, i) => <li key={i}>{pasoEnPalabras(p, quien.id, x)}</li>)}</ol>}
      {ajustar}
    </div>
  )
}
