import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cambiarAjustes, ajustes } from '../estado/ajustes'
import { equipos } from '../estado/equipos'
import { empezar, terminarInstruccion, usePartida } from '../estado/partida'
import { ir, useRuta } from '../estado/ruta'
import { crearPartida, type Partida } from '../motor/partida'
import { sonar } from '../audio/sonido'
import { Boton } from '../ui/piezas'

interface Paso { titulo: string; texto: string; ancla?: string; ruta?: string; /** El paso avanza solo cuando esto se cumple */ hecho?: (p: Partida | null) => boolean; haz?: string; antes?: () => void }

/** Escaramuza corta con los agentes ya colocados y un blanco a la vista. */
function instruccion() {
  const k = equipos().get('kasrkin')!, m = equipos().get('plague-marines')!
  const p = crearPartida({
    nombre: 'Batalla de instrucción', modo: 'tablero', mapa: 'nave', critica: 'faros', instruccion: true,
    bandos: [
      { nombre: 'Recluta', equipo: k, tactica: 'cuna', objetos: ['guardamanos'], agentes: ['sargento', 'tirador-rifle-de-plasma', 'medico-de-combate', 'soldado'].map((agente) => ({ agente, opcion: null })) },
      { nombre: 'Instructor', equipo: m, tactica: 'muralla', objetos: [], agentes: ['campeon', 'combatiente', 'luchador'].map((agente) => ({ agente, opcion: null })) },
    ],
  })
  const sitios: Record<string, [number, number]> = { '0-0': [9, 11.6], '0-1': [9.6, 13.4], '0-2': [6.5, 11], '0-3': [8, 9.6], '1-0': [17, 11.6], '1-1': [20.8, 9.5], '1-2': [22, 12.6] }
  p.unidades = p.unidades.map((u) => ({ ...u, pos: { x: sitios[u.id][0], y: sitios[u.id][1] }, orden: u.id === '1-0' ? 'trabar' : 'ocultar' }))
  p.fase = 'iniciativa'
  return p
}
const activa = (p: Partida | null) => p?.activa
const pasos: Paso[] = [
  { titulo: 'Bienvenido a la mesa de guerra', texto: 'En tres minutos sabrás llevar una batalla entera. Practicarás con una escaramuza de prueba que no toca tus partidas guardadas.', ruta: '' },
  { titulo: 'Aquí empieza todo', texto: 'Este botón abre los tres pasos para montar una batalla: un bando, el otro y el terreno.', ruta: '', ancla: 'crear' },
  { titulo: 'Elige equipo', texto: 'Escribe quién lo dirige y toca un emblema. Si te falta alguno, impórtalo desde su PDF.', ruta: 'crear', ancla: 'equipo' },
  { titulo: 'Arma el comando', texto: 'Ya hay uno sugerido. Puedes quitar, reclutar, poner nombres y cambiar armas. El recuadro avisa si algo no es legal.', ruta: 'crear', ancla: 'comando' },
  { titulo: 'El marcador', texto: 'Arriba tienes siempre la fase, el punto de inflexión, los puntos de victoria (PV) y los de mando (PM) de cada bando.', ruta: 'partida', ancla: 'marcador', antes: () => empezar(instruccion()) },
  { titulo: 'Tira la iniciativa', texto: 'Cada punto empieza así. Tira los dados y elige quién va primero. Para esta práctica, elige que empieces tú.', ruta: 'partida', ancla: 'muelle', haz: 'Tira y elige quién empieza', hecho: (p) => !!p && p.fase !== 'iniciativa' },
  { titulo: 'Gambitos y mando', texto: 'Aquí se gastan PM en ardides de estrategia. Prueba uno si quieres. Cuando los dos paséis seguidos, empieza el tiroteo.', ruta: 'partida', ancla: 'muelle', haz: 'Pasa con los dos bandos', hecho: (p) => !!p && !['iniciativa', 'gambitos'].includes(p.fase) },
  { titulo: 'Activa a un agente', texto: 'Toca un medallón listo y dale una orden. Trabarse permite disparar y cargar. Ocultarse protege, pero limita.', ruta: 'partida', ancla: 'muelle', haz: 'Elige un agente y pulsa Trabarse', hecho: (p) => !!activa(p) },
  { titulo: 'Gasta sus puntos de acción', texto: 'Cada rombo es 1 PA. Las acciones apagadas explican por qué no se pueden hacer. Prueba a Reposicionarte: toca el destino en el tablero y confirma. O dispara al rival.', ruta: 'partida', ancla: 'acciones', haz: 'Haz una acción', hecho: (p) => !!p && (!!p.activa?.hechas.length || p.registro.some((r) => r.tipo === 'accion')) },
  { titulo: 'Dados y daño', texto: 'Al disparar o combatir, la app calcula críticos, defensas y daño. También puedes tirar tus dados y anotarlos. Lo que la mesa contradiga, se corrige antes de aplicar.', ruta: 'partida', ancla: 'muelle' },
  { titulo: 'Heridas a mano', texto: 'El botón del ojo abre la ficha de cualquier agente: ahí puedes herir, curar, poner fichas y cambiar su orden o su retrato.', ruta: 'partida', ancla: 'plantel0' },
  { titulo: '¿Te has equivocado?', texto: 'Deshacer retrocede paso a paso, incluso un disparo entero. En el teclado, Ctrl+Z.', ruta: 'partida', ancla: 'deshacer' },
  { titulo: 'Cierra la activación', texto: 'Cuando acabes con un agente, pulsa Terminar y le toca al rival. Al agotarse todos, se puntúa y empieza el siguiente punto.', ruta: 'partida', ancla: 'muelle' },
  { titulo: 'Guarda y exporta', texto: 'La batalla se guarda sola. Desde este menú puedes archivar copias o exportarla para seguir en otro dispositivo.', ruta: 'partida', ancla: 'menu' },
  { titulo: 'Listo para la guerra', texto: 'Puedes repetir este tutorial cuando quieras desde la portada, los ajustes o el menú de la partida.', ruta: 'partida' },
]

export function useTutorial() {
  const [n, setN] = useState<number | null>(() => (!ajustes().tutorialVisto && location.hash.replace(/^#\/?/, '') === '' ? 0 : null))
  const abrir = useCallback(() => setN(0), [])
  return { n, setN, abrir }
}
export function Tutorial({ n, setN }: { n: number | null; setN: (n: number | null) => void }) {
  const { partida } = usePartida(), ruta = useRuta(), [caja, setCaja] = useState<DOMRect | null>(null), r = useRef<HTMLDivElement>(null)
  const paso = n === null ? null : pasos[n], cumplido = !!paso?.hecho?.(partida)
  useEffect(() => {
    if (n === null || !paso) return
    paso.antes?.()
    if (paso.ruta !== undefined && ruta.split('/')[0] !== paso.ruta) ir(paso.ruta)
    // Solo al cambiar de paso: después la persona puede moverse libremente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])
  useLayoutEffect(() => {
    if (!paso?.ancla) { setCaja(null); return }
    let id = 0, veces = 0
    const medir = () => {
      const el = document.querySelector(`[data-guia="${paso.ancla}"]`)
      if (el) { if (veces++ === 0) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const b = el.getBoundingClientRect(); setCaja((v) => (v && Math.abs(v.top - b.top) + Math.abs(v.left - b.left) + Math.abs(v.width - b.width) + Math.abs(v.height - b.height) < 1 ? v : b)) } else setCaja(null)
      id = window.setTimeout(medir, 220)
    }
    medir()
    return () => clearTimeout(id)
  }, [paso])
  useEffect(() => { if (cumplido) sonar('victoria') }, [cumplido])
  if (n === null || !paso) return null
  const cerrar = () => { cambiarAjustes({ tutorialVisto: true }); setN(null); if (partida?.instruccion) { ir(''); setTimeout(terminarInstruccion, 50) } }
  const ultimo = n === pasos.length - 1
  // La tarjeta se coloca donde no tape lo que señala.
  const alto = innerHeight, abajo = caja ? caja.top + caja.height / 2 < alto / 2 : true, ancho = Math.min(430, innerWidth - 24)
  const est: React.CSSProperties = { width: ancho }
  // En los pasos prácticos la mesa tiene que quedar libre: la tarjeta va a la esquina.
  if (paso.hecho && innerWidth >= 1000) { est.left = 14; est.bottom = 14; est.width = 300 }
  else if (!caja) { est.left = '50%'; est.top = '50%'; est.transform = 'translate(-50%, -50%)' }
  else {
    est.left = Math.max(12, Math.min(innerWidth - ancho - 12, caja.left + caja.width / 2 - ancho / 2))
    if (abajo) est.top = Math.min(alto - 250, caja.bottom + 16); else est.bottom = Math.min(alto - 250, alto - caja.top + 16)
  }
  return (
    <div className="tutorial" data-libre={paso.hecho ? true : undefined}>
      {caja ? <div className="foco" style={{ left: caja.left - 8, top: caja.top - 8, width: caja.width + 16, height: caja.height + 16 }} /> : <div className="foco-total" />}
      <div ref={r} className="vitela guia" role="dialog" aria-label={paso.titulo} style={est}>
        <h2>{paso.titulo}</h2><p>{paso.texto}</p>
        {paso.haz && <p className={`nota ${cumplido ? 'bien' : ''}`}>{cumplido ? 'Hecho. Sigue cuando quieras.' : paso.haz}</p>}
        <div className="fila entre envuelve"><span className="cifra">{n + 1} de {pasos.length}</span><span className="fila envuelve">{!ultimo && <Boton chico onClick={cerrar}>Salir</Boton>}{n > 0 && <Boton chico icono="atras" aria-label="Paso anterior" onClick={() => setN(n - 1)} />}<Boton chico tono="fuerte" onClick={() => (ultimo ? cerrar() : setN(n + 1))}>{ultimo ? 'Terminar' : n === 0 ? 'Empezar' : paso.hecho && !cumplido ? 'Saltar paso' : 'Siguiente'}</Boton></span></div>
      </div>
    </div>
  )
}
