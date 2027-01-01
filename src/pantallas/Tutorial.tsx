import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cambiarAjustes, ajustes } from '../estado/ajustes'
import { equipos } from '../estado/equipos'
import { empezar, terminarInstruccion, usePartida } from '../estado/partida'
import { compacto } from '../estado/pantalla'
import { ir, useRuta } from '../estado/ruta'
import { crearPartida, type Partida } from '../motor/partida'
import { sonar } from '../audio/sonido'
import { Boton } from '../ui/piezas'

interface Paso { titulo: string; texto: string; ancla?: string; ruta?: string; /** El paso avanza solo cuando esto se cumple */ hecho?: (p: Partida | null) => boolean; haz?: string; antes?: () => void }

/** Escaramuza corta con los agentes ya colocados y un blanco a la vista. */
function instruccion(): Partida {
  const k = equipos().get('kasrkin')!, m = equipos().get('plague-marines')!
  const p = crearPartida({
    nombre: 'Batalla de instrucción', modo: 'tablero', mapa: 'nave', critica: 'faros', instruccion: true, ias: [null, 'recluta'],
    bandos: [
      { nombre: 'Aprendiz', equipo: k, tactica: 'cuna', objetos: ['guardamanos'], agentes: ['sargento', 'tirador-rifle-de-plasma', 'tirador-lanzagranadas', 'soldado'].map((agente) => ({ agente, opcion: null })) },
      { nombre: 'Instructor', equipo: m, tactica: 'muralla', objetos: [], agentes: ['campeon', 'combatiente', 'luchador'].map((agente) => ({ agente, opcion: null })) },
    ],
  })
  const sitios: Record<string, [number, number]> = { '0-0': [9, 11.6], '0-1': [9.6, 13.4], '0-2': [6.5, 11], '0-3': [8, 9.6], '1-0': [17, 11.6], '1-1': [20.8, 9.5], '1-2': [22, 12.6] }
  p.unidades = p.unidades.map((u) => ({ ...u, pos: { x: sitios[u.id][0], y: sitios[u.id][1] }, orden: u.id === '1-0' ? 'trabar' : 'ocultar' }))
  p.fase = 'iniciativa'
  return p
}
const paso = (p: Partida | null, ...tipos: string[]) => !!p && p.registro.some((r) => tipos.includes(r.tipo))
const pasos: Paso[] = [
  { titulo: 'Bienvenido a la mesa de guerra', texto: 'En cinco minutos sabrás llevar una batalla entera. Practicarás contra una IA sencilla, en una escaramuza de prueba que no toca tus partidas guardadas.', ruta: '' },
  { titulo: 'Aquí empieza todo', texto: 'Este botón abre el portón y te lleva a elegir modo. Si dejaste una batalla a medias, aquí mismo podrás continuarla.', ruta: '', ancla: 'crear' },
  { titulo: 'Un jugador', texto: 'Tres puertas: contra la IA, dos en esta mesa o dos en línea. En solitario eliges dificultad y equipo, y el terreno, el rival y la misión pueden salir al azar.', ruta: 'jugar', ancla: 'solo' },
  { titulo: 'Cinco niveles de rival', texto: 'Recluta va de frente. Veterano se cubre y pelea los objetivos. Táctico concentra el fuego y controla los tiempos. Élite no falla un cálculo. Leyenda es el máximo desafío: juega cada plan en su cabeza, con tus respuestas, antes de mover, y por eso se lo piensa un poco más. Ninguno hace trampas: mismas reglas, mismos dados y sin ver tu operación secreta.', ruta: 'solo', ancla: 'niveles' },
  { titulo: 'Elige equipo y arma el comando', texto: 'Escribe quién lo dirige y toca un emblema. Más abajo puedes reclutar, renombrar y cambiar armas; el recuadro avisa si algo no es legal.', ruta: 'crear', ancla: 'equipo' },
  { titulo: 'Listas rápidas', texto: 'Tres repartos listos para jugar: equilibrado, línea de fuego y asalto. Si montas uno a tu gusto, guárdalo con nombre y lo tendrás aquí la próxima vez.', ruta: 'crear', ancla: 'listas' },
  { titulo: 'El marcador', texto: 'Arriba tienes siempre la fase, el punto de inflexión, los puntos de victoria (PV) y los de mando (PM) de cada bando.', ruta: 'partida', ancla: 'marcador', antes: () => empezar(instruccion()) },
  { titulo: 'El campo de batalla', texto: 'Arrastra para desplazarte. Con ratón, la rueda acerca y el botón derecho gira; en pantalla táctil, pellizca para acercar y gira con dos dedos. Los círculos claros son la zona de control de cada agente: 1" alrededor.', ruta: 'partida', ancla: 'tablero' },
  { titulo: 'Tus agentes, en pie', texto: 'Cada agente tiene su propia miniatura: el arma, el casco y lo que lleva a la espalda dicen su oficio de un vistazo. El anillo verde de la base son sus heridas, y la pieza de delante, su orden: punta naranja si está trabado, escudo azul si está oculto. Quien ya ha actuado se apaga. Si miras desde arriba, la figura deja paso al medallón con su retrato.', ruta: 'partida', ancla: 'tablero' },
  { titulo: 'Tira la iniciativa', texto: 'Cada punto empieza así. Tira los dados y elige quién va primero. Si ganas la tirada, elige empezar tú. Si la gana el Instructor, te cederá la salida.', ruta: 'partida', ancla: 'muelle', haz: 'Tira los dados y decide si te toca', hecho: (p) => !!p && p.fase !== 'iniciativa' },
  { titulo: 'Gambitos y mando', texto: 'Aquí se gastan PM en ardides de estrategia. Prueba uno si quieres. Cuando los dos bandos paséis seguidos, empieza el tiroteo.', ruta: 'partida', ancla: 'muelle', haz: 'Pasa tu turno; la IA hará el suyo', hecho: (p) => !!p && !['iniciativa', 'gambitos'].includes(p.fase) },
  { titulo: 'Activa a un agente', texto: 'Cuando sea tu turno, toca un medallón listo y dale una orden. Trabarse permite disparar y cargar; ocultarse protege, pero limita. La pieza de su peana lo recuerda: punta naranja o escudo azul.', ruta: 'partida', ancla: 'muelle', haz: 'Elige a un agente y pulsa Trabarse', hecho: (p) => !!p?.activa || paso(p, 'accion') },
  { titulo: 'El vector de movimiento', texto: 'Pulsa Reposicionarse. La mancha verde es hasta dónde llega según su Movimiento, sus heridas y el terreno. Toca el destino: la flecha muestra las pulgadas y se pone roja si algo lo impide. Después, confirma.', ruta: 'partida', ancla: 'acciones', haz: 'Mueve a tu agente', hecho: (p) => !!p?.rastro },
  { titulo: 'Apunta antes de disparar', texto: 'Pulsa Disparar y elige arma. Cada blanco posible lleva en el tablero su probabilidad de caer. En la lista ves su cobertura, el daño medio y cuánta vida le quedaría, y puedes ordenarla por daño. Al elegir uno, «Qué puede pasar» muestra el reparto de resultados antes de gastar la acción.', ruta: 'partida', ancla: 'muelle', haz: 'Dispara a un enemigo, o termina y prueba con otro agente', hecho: (p) => p?.asalto?.tipo === 'disparo' || paso(p, 'dados') },
  { titulo: 'Mira por sus ojos', texto: 'Elige a un agente y pulsa «Ver por sus ojos», o la tecla P. La cámara baja a su altura y cada enemigo lleva una marca: limpio, parcial, a cubierto, visible pero vedado por una regla, o sin línea de visión. Es lo mismo que usa el motor al disparar. Arrastra para mirar alrededor, pellizca o usa la rueda para la óptica, y vuelve con el botón o con Esc. No gasta nada.', ruta: 'partida', ancla: 'tablero' },
  { titulo: 'Dados y daño', texto: 'Los dados ruedan en la bandeja y se ordenan: críticos, normales y fallos. Un toque salta al resultado, y en los ajustes puedes activar la tirada rápida. El valor se decide al lanzar: verlos rodar no lo cambia. Toca un dado para repetirlo si una regla lo permite. Cuando te disparen a ti, tú tiras la defensa. Al apuntar puedes elegir usar tus dados físicos y anotarlos.', ruta: 'partida' },
  { titulo: 'La rueda de mando', texto: 'Mantén el dedo sobre un agente, o haz clic derecho, o pulsa Q: verás lo que puede hacer ahora mismo. Toca su retrato, en el centro, para echar un vistazo a sus armas. Sobre un rival, sirve para apuntarle o medir la distancia. Todo sigue estando también en el panel.', ruta: 'partida', ancla: 'tablero' },
  { titulo: 'Reglas a un toque', texto: 'Las reglas de cada arma son botones: toca «Letal 5+» o «Penetración 1» y se explican ahí mismo, también las que son propias de un solo agente.', ruta: 'partida', ancla: 'muelle' },
  { titulo: 'Lee las intenciones de la IA', texto: 'Pulsa Terminar y le tocará al Instructor. Si te quedan acciones por gastar, el botón te lo dirá y pedirá un segundo toque. El panel dirá qué pretende y con qué pasos, y en el tablero el vector violeta marcará su ruta, a quién apunta y el objetivo que busca. Si te ataca, tú tiras tu defensa. Puedes cambiar su ritmo, pausarla u ocultar sus planes para jugar a ciegas.', ruta: 'partida', ancla: 'muelle', haz: 'Termina tu activación y observa a la IA', hecho: (p) => !!p && p.registro.some((r) => r.tipo === 'activar' && r.lado === 1) },
  { titulo: 'Capas y cámara', texto: 'Desde aquí enciendes o apagas las zonas de control, la amenaza de carga, el campo de tiro y el último movimiento. También puedes ver el tablero desde arriba o girarlo. Los objetivos quedan siempre a la vista: ninguna zona los tapa.', ruta: 'partida', ancla: 'capas' },
  { titulo: 'Heridas a mano', texto: 'El ojo abre la ficha de cualquier agente: ahí puedes herir, curar, poner fichas y cambiar su orden o su retrato. Si subes una foto, saldrá en su medallón. Para verla también en pie, apaga «Miniaturas esculpidas» en los ajustes: con fondo liso o transparente se recorta por la silueta; si no, se monta en un arco.', ruta: 'partida', ancla: 'plantel0' },
  { titulo: '¿Te has equivocado?', texto: 'Deshacer retrocede paso a paso, incluso un disparo entero, y contra la IA vuelve a tu última decisión. Rehacer lo recupera. En línea, los dados que ya habéis visto los dos no se repiten. Con teclado, Ctrl+Z y Ctrl+Y; pulsa H para ver todos los atajos.', ruta: 'partida', ancla: 'deshacer' },
  { titulo: 'Guarda y comparte', texto: 'La batalla se guarda sola, incluso a mitad de un ataque. En este menú puedes archivarla, exportarla o llevarte el resumen con el registro, como página, como texto o copiado.', ruta: 'partida', ancla: 'menu' },
  { titulo: 'Jugad cada uno en su pantalla', texto: 'Abre una sala, pasa el código de seis letras a tu rival y cada uno manejará solo a su bando. Si se corta la conexión, vuelves a la sala al recargar. Sin servidor, podéis enviaros paquetes de turno por chat.', ruta: 'sala', ancla: 'unirse' },
  { titulo: 'Tu cuenta', texto: 'Con una cuenta, tus batallas, listas y ajustes te siguen a cualquier dispositivo. Si te quedas sin conexión, todo se guarda aquí y se envía solo al volver. Sin cuenta puedes jugar igual.', ruta: 'cuenta', ancla: 'cuenta' },
  { titulo: 'Historial y revancha', texto: 'Cada batalla queda apuntada con su resultado, objetivos y bajas, y puedes continuar las que dejaste a medias. Al terminar, «Revancha» repite el duelo con los mismos comandos.', ruta: 'batallas' },
  { titulo: 'Tu perfil', texto: 'Victorias, rachas, bajas y objetivos, con cada equipo y contra cada rival. En Historial puedes desplegar una batalla para ver de dónde salió cada punto y quién hizo más daño. Tus listas y preferencias también están aquí.', ruta: 'perfil' },
  { titulo: 'Datos en orden', texto: 'Esta revisión avisa de agentes sin retrato, armas sin alcance o plantilla y campos incompletos. También compara cada cifra con el PDF oficial que tengas. Nada de eso impide jugar.', ruta: 'diagnostico' },
  { titulo: 'Gráficos a tu medida', texto: 'En los ajustes hay cinco niveles: Ultra AAA, Alto, Equilibrado, Mesa y Plano. En automático se elige uno seguro para tu dispositivo. Además puedes apagar por separado las miniaturas, los recortes con retrato, la atmósfera, el revelado de cámara y la cámara de cine, que se acerca a cada baja. Encuadre de acción sigue además cada disparo y cada combate.', ruta: '' },
  { titulo: 'En móvil y tableta', texto: 'El tablero queda siempre a la vista. Las acciones van en un cajón que se pliega solo cuando toca señalar un punto, y las pestañas llevan a cada comando y al registro. Con el móvil en horizontal, las acciones pasan a un lado. «Leer desde lejos» agranda cifras y botones.', ruta: '' },
  { titulo: 'Listo para la guerra', texto: 'Puedes repetir este tutorial cuando quieras desde la portada, los ajustes o el menú de la partida.', ruta: '' },
]

export function useTutorial() {
  const [n, setN] = useState<number | null>(() => (!ajustes().tutorialVisto && location.hash.replace(/^#\/?/, '') === '' ? 0 : null))
  const abrir = useCallback(() => setN(0), [])
  return { n, setN, abrir }
}
export function Tutorial({ n, setN }: { n: number | null; setN: (n: number | null) => void }) {
  const { partida } = usePartida(), ruta = useRuta(), [caja, setCaja] = useState<DOMRect | null>(null), r = useRef<HTMLDivElement>(null)
  const pasoActual = n === null ? null : pasos[n], cumplido = !!pasoActual?.hecho?.(partida)
  useEffect(() => {
    if (n === null || !pasoActual) return
    pasoActual.antes?.()
    if (pasoActual.ruta !== undefined && ruta.split('/')[0] !== pasoActual.ruta) ir(pasoActual.ruta)
    // Solo al cambiar de paso: después la persona puede moverse libremente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n])
  useLayoutEffect(() => {
    if (!pasoActual?.ancla) { setCaja(null); return }
    let id = 0, veces = 0
    const medir = () => {
      const el = document.querySelector(`[data-guia="${pasoActual.ancla}"]`)
      // Un ancla escondida en otra vista no tiene tamaño: la tarjeta se centra.
      if (el && el.getBoundingClientRect().width) { if (veces++ === 0) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const b = el.getBoundingClientRect(); setCaja((v) => (v && Math.abs(v.top - b.top) + Math.abs(v.left - b.left) + Math.abs(v.width - b.width) + Math.abs(v.height - b.height) < 1 ? v : b)) } else setCaja(null)
      id = window.setTimeout(medir, 220)
    }
    medir()
    return () => clearTimeout(id)
  }, [pasoActual])
  const [mide, setMide] = useState(250)
  useLayoutEffect(() => { const h = r.current?.offsetHeight; if (h && h !== mide) setMide(h) })
  useEffect(() => { if (cumplido) sonar('victoria') }, [cumplido])
  if (n === null || !pasoActual) return null
  const cerrar = () => { cambiarAjustes({ tutorialVisto: true }); setN(null); if (partida?.instruccion) { ir(''); setTimeout(terminarInstruccion, 50) } }
  const ultimo = n === pasos.length - 1
  // La tarjeta se coloca donde no tape lo que señala.
  const alto = innerHeight, abajo = caja ? caja.top + caja.height / 2 < alto / 2 : true, ancho = Math.min(430, innerWidth - 24)
  const est: React.CSSProperties = { width: ancho }
  // En los pasos prácticos la mesa tiene que quedar libre: la tarjeta va a la esquina.
  if (pasoActual.hecho && !compacto()) { est.left = 14; est.bottom = 14; est.width = 300 }
  else if (!caja) { est.left = '50%'; est.top = '50%'; est.transform = 'translate(-50%, -50%)' }
  else {
    est.left = Math.max(12, Math.min(innerWidth - ancho - 12, caja.left + caja.width / 2 - ancho / 2))
    const tope = Math.max(8, alto - mide - 8)
    if (abajo) est.top = Math.max(8, Math.min(tope, caja.bottom + 16)); else est.bottom = Math.max(8, Math.min(tope, alto - caja.top + 16))
  }
  return (
    <div className="tutorial" data-libre={pasoActual.hecho ? true : undefined}>
      {caja ? <div className="foco" style={{ left: caja.left - 8, top: caja.top - 8, width: caja.width + 16, height: caja.height + 16 }} /> : <div className="foco-total" />}
      <div ref={r} className="vitela guia" role="dialog" aria-label={pasoActual.titulo} style={est}>
        <h2>{pasoActual.titulo}</h2><p>{pasoActual.texto}</p>
        {pasoActual.haz && <p className={`nota ${cumplido ? 'bien' : ''}`}>{cumplido ? 'Hecho. Sigue cuando quieras.' : pasoActual.haz}</p>}
        <div className="fila entre envuelve"><span className="cifra">{n + 1} de {pasos.length}</span><span className="fila envuelve">{!ultimo && <Boton chico onClick={cerrar}>Salir</Boton>}{n > 0 && <Boton chico icono="atras" aria-label="Paso anterior" onClick={() => setN(n - 1)} />}<Boton chico tono="fuerte" onClick={() => (ultimo ? cerrar() : setN(n + 1))}>{ultimo ? 'Terminar' : n === 0 ? 'Empezar' : pasoActual.hecho && !cumplido ? 'Saltar paso' : 'Siguiente'}</Boton></span></div>
      </div>
    </div>
  )
}
