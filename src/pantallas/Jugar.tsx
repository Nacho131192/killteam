import { NIVELES, ORDEN_NIVELES } from '../ia/niveles'
import { usePartida } from '../estado/partida'
import { ir } from '../estado/ruta'
import { salaPendiente, useSesion } from '../red/sesion'
import { sonar } from '../audio/sonido'
import { Escena, Lingote, type Lugar } from '../ui/escena'
import { Boton } from '../ui/piezas'

const MODOS: { a: string; arte: Lugar; nombre: string; texto: string; datos: string[]; guia: string }[] = [
  { a: 'solo', arte: 'armeria', nombre: 'Un jugador', texto: 'Contra la IA: un comando rival que mide coberturas y pelea los objetivos con tus mismas reglas.', datos: ORDEN_NIVELES.map((n) => NIVELES[n].nombre), guia: 'solo' },
  { a: 'crear', arte: 'estrategia', nombre: 'Dos en esta mesa', texto: 'Los dos jugáis en este dispositivo, con el tablero digital o llevando la cuenta de una mesa física.', datos: ['Tablero digital', 'Mesa física'], guia: 'local' },
  { a: 'sala', arte: 'vox', nombre: 'Dos en línea', texto: 'Cada uno en su pantalla. Abres una sala, pasas un código de seis letras y a jugar.', datos: ['Sala con código', 'Por mensajes'], guia: 'dos' },
]
/** Elección de modo: tres puertas, y a un lado lo que quedó a medias. */
export function Jugar({ onTutorial }: { onTutorial: () => void }) {
  const { partida } = usePartida(), s = useSesion(), viva = partida && !partida.instruccion && partida.fase !== 'fin' ? partida : null, sala = s.tipo === 'nada' ? salaPendiente() : null
  return (
    <Escena arte="estrategia" clase="jugar" titulo="¿Cómo jugamos?" dato="Elige el modo. Después montarás tu comando y el campo de batalla." volver={{ a: '', texto: 'Portada' }} pie={viva && <Lingote onClick={() => ir('partida')}>Seguir la batalla</Lingote>}>
      <div className="puertas">{MODOS.map((m) => (
        <button key={m.a} type="button" data-guia={m.guia} onClick={() => { sonar('fase'); ir(m.a) }}>
          <span className="puerta-vista" data-arte={m.arte} aria-hidden="true" style={{ backgroundImage: `url(./arte/lugar-${m.arte}.webp)` }} />
          <span className="puerta-texto"><strong>{m.nombre}</strong><span>{m.texto}</span><small>{m.datos.join(', ')}</small></span>
        </button>))}</div>
      <div className="losa fila entre envuelve"><p>{viva ? <>«{viva.nombre}» está a medias, en el punto {viva.punto}. Si empiezas otra, se archivará para que puedas retomarla.</> : sala ? <>Este dispositivo sigue en la sala <strong className="cifra">{sala.codigo}</strong>.</> : 'Si es tu primera vez, la batalla de instrucción te enseña todo en cinco minutos.'}</p>{sala && !viva ? <Boton onClick={() => ir('sala')}>Volver a la sala</Boton> : <Boton icono="ayuda" onClick={onTutorial}>Batalla de instrucción</Boton>}</div>
    </Escena>
  )
}
