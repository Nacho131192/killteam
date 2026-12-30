import { useEffect, useState } from 'react'
import misiones from '../data/misiones.json'
import { empezar, partidaActual, recibir } from '../estado/partida'
import { equipos, useEquipos } from '../estado/equipos'
import { ir } from '../estado/ruta'
import { cerrarSala, jugarPorPaquetes, miLado, mirarSala, reconectar, salaPendiente, transporte, unirse, useSesion, type Oferta } from '../red/sesion'
import { desempaquetar, empaquetar } from '../red/paquete'
import { hidratar } from '../red/ligero'
import { sonar } from '../audio/sonido'
import { otro, validarLista, type Partida } from '../motor/partida'
import type { Equipo } from '../tipos'
import { Emblema, estiloTema } from '../ui/emblemas'
import { Escena, Lingote } from '../ui/escena'
import { useCuenta } from '../cuenta/cuenta'
import { Boton, BotonSeguro } from '../ui/piezas'
import { borradorDe, PasoBando, type Borrador } from './Crear'

const copiar = async (t: string) => { try { await navigator.clipboard.writeText(t); sonar('guardar'); return true } catch { sonar('error'); return false } }
const enlaceSala = (c: string) => `${location.origin}${location.pathname}#/sala/${c}`

/** Entrada al modo de dos jugadores: abrir sala, unirse con un código o jugar por paquetes. */
export function Sala({ codigo }: { codigo?: string }) {
  const s = useSesion(), [c, setC] = useState(codigo ?? ''), [oferta, setOferta] = useState<Oferta | null>(null), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false)
  const buscar = async (x: string) => { setOcupado(true); setError(null); try { setOferta(await mirarSala(x.trim().toUpperCase())); setC(x.trim().toUpperCase()); sonar('orden') } catch (e) { setError((e as Error).message); sonar('error') } setOcupado(false) }
  useEffect(() => { if (codigo && s.tipo === 'nada') void buscar(codigo) }, [codigo])
  useEffect(() => { if (s.tipo === 'jugando') ir('partida') }, [s.tipo])
  if (s.tipo === 'esperando') return <Espera codigo={s.codigo} error={s.error} linea={s.linea} mio={s.mio} />
  if (oferta) return <Unirse codigo={c} oferta={oferta} onVolver={() => { setOferta(null); ir('sala') }} />
  return (
    <Escena arte="vox" clase="sala" titulo="Dos en línea" dato="Cada uno en su dispositivo. Los turnos, dados, heridas y movimientos aparecen en las dos pantallas al momento." volver={{ a: 'jugar', texto: 'Modos' }}>
      {salaPendiente() && <div className="losa fila entre envuelve"><p>Este dispositivo sigue en la sala <strong className="cifra">{salaPendiente()!.codigo}</strong>.</p><span className="fila envuelve"><Boton tono="fuerte" onClick={() => void reconectar(true).then((si) => { if (si) ir('partida') })}>Volver a la sala</Boton><BotonSeguro seguro="Sí, cerrarla" onConfirmar={() => void cerrarSala()}>Cerrarla</BotonSeguro></span></div>}
      <div className="modos">
        <section className="losa pila" data-guia="unirse"><h2>Unirme a una sala</h2>
          <form className="pila" onSubmit={(e) => { e.preventDefault(); void buscar(c) }}><label className="campo">Código de seis letras<input className="codigo" value={c} maxLength={6} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABC234" onChange={(e) => setC(e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, ''))} /></label>
            {error && <p className="nota mal" role="alert">{error}</p>}
            <button type="submit" className="boton fuerte" disabled={c.length !== 6 || ocupado || !transporte.disponible}>{ocupado ? 'Buscando…' : 'Buscar sala'}</button></form></section>
        <section className="losa pila"><h2>Abrir una sala</h2><p>Montas tu comando y el terreno, y la app te da un código para tu rival. Él elige su propio comando al entrar.</p><Boton tono="fuerte" icono="enlace" disabled={!transporte.disponible} onClick={() => ir('crear/online')}>Preparar mi bando</Boton></section>
        <section className="losa pila"><h2>Por paquetes, sin servidor</h2><p>Jugáis por turnos enviando un texto por cualquier chat. Cada paquete va firmado y numerado, así que se nota si alguien lo altera o si llega uno viejo.</p><EntradaPaquete /></section>
      </div>
      <p className="ayuda">El modo online confía en los dos jugadores: los dados se tiran en cada dispositivo y ambos veis cada resultado en el registro. Las salas se borran a los 14 días sin uso.</p>
    </Escena>
  )
}
/** Los dos asientos de la sala: se ve de un vistazo quién está y qué falta. */
function Asientos({ yo, rival, estado }: { yo: { nombre: string; equipo: Equipo | null; listo: string }; rival: { nombre: string; equipo: Equipo | null; listo: string } | null; estado: string }) {
  const Uno = ({ x, vacio }: { x: typeof rival; vacio?: boolean }) => <div className="asiento" data-vacio={vacio || undefined} style={estiloTema(x?.equipo?.familia ?? 'forja')}><Emblema familia={x?.equipo?.familia ?? 'forja'} carga={x?.equipo?.emblema ?? 'ojo'} tam={84} /><strong>{x?.nombre ?? 'Asiento libre'}</strong><small>{x?.listo ?? estado}</small></div>
  return <div className="asientos"><Uno x={yo} /><span className="contra" aria-hidden="true">contra</span><Uno x={rival} vacio={!rival} /></div>
}
function Espera({ codigo, error, linea, mio }: { codigo: string; error: string | null; linea: boolean; mio?: { nombre: string; equipo: Equipo } }) {
  const [hecho, setHecho] = useState(''), alias = useCuenta().perfil?.alias
  return (
    <Escena arte="vox" clase="sala" titulo="Sala abierta" dato="Pasa el código a tu rival. La batalla empezará en cuanto elija su comando." volver={{ a: 'jugar', texto: 'Dejarla abierta' }} pie={<BotonSeguro seguro="Sí, cerrar la sala" onConfirmar={() => { void cerrarSala(); ir('sala') }}>Cerrar la sala</BotonSeguro>}>
      <section className="losa sala-codigo"><output className="codigo-grande cifra" aria-label={`Código ${codigo.split('').join(' ')}`}>{codigo}</output>
        <div className="fila envuelve"><Boton tono="fuerte" onClick={async () => setHecho((await copiar(codigo)) ? 'Código copiado' : 'No se ha podido copiar')}>Copiar código</Boton><Boton icono="enlace" onClick={async () => setHecho((await copiar(enlaceSala(codigo))) ? 'Enlace copiado' : 'No se ha podido copiar')}>Copiar enlace</Boton>{'share' in navigator && <Boton icono="exportar" onClick={() => void navigator.share({ title: 'Hierro y Ceniza', text: `Únete a mi batalla con el código ${codigo}`, url: enlaceSala(codigo) }).catch(() => {})}>Compartir</Boton>}</div>
        <p role="status" className="apagado">{hecho || error || (linea ? 'Canal abierto: te avisará en cuanto entre alguien.' : 'Conectando con la sala…')}</p></section>
      <Asientos yo={{ nombre: mio?.nombre ?? alias ?? 'Tú', equipo: mio?.equipo ?? null, listo: mio ? `Listo con ${mio.equipo.nombre}` : 'Listo' }} rival={null} estado={error ? 'Sin conexión' : linea ? 'Esperando a tu rival…' : 'Conectando…'} />
    </Escena>
  )
}
function Unirse({ codigo, oferta: o, onVolver }: { codigo: string; oferta: Oferta; onVolver: () => void }) {
  const eqs = useEquipos(), alias = useCuenta().perfil?.alias, [b, setB] = useState<Borrador>(() => { const ids = [...eqs.keys()]; return borradorDe(eqs.get(ids.find((x) => x !== o.bando.equipo.id) ?? ids[0])!, alias ?? 'Jugador 2') }), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false)
  const e = eqs.get(b.equipo)!, fallos = validarLista(e, b.agentes, b.objetos), mapa = misiones.mapas.find((m) => m.id === o.campo.mapa), critica = misiones.criticas.find((m) => m.id === o.campo.critica)
  const entrar = async () => { setOcupado(true); setError(null); try { await unirse(codigo, o, { ...b, nombre: b.nombre.trim() || 'Jugador 2', equipo: e }); sonar('crear'); ir('partida') } catch (x) { setError((x as Error).message); setOcupado(false); sonar('error') } }
  return (
    <Escena arte="vox" clase="crear sala" titulo={<>Sala <span className="cifra">{codigo}</span></>} dato={`${mapa?.nombre}. ${critica?.nombre}: ${critica?.texto}`} volver={{ al: onVolver, texto: 'Otra sala' }} pie={<Lingote disabled={ocupado || fallos.length > 0} onClick={() => void entrar()}>{ocupado ? 'Entrando…' : 'Entrar en batalla'}</Lingote>}>
      <Asientos yo={{ nombre: b.nombre || 'Tú', equipo: e, listo: fallos.length ? 'Montando su comando' : 'Listo para entrar' }} rival={{ nombre: o.bando.nombre, equipo: o.bando.equipo, listo: 'Esperándote' }} estado="" />
      <PasoBando b={b} fallos={fallos} onCambio={(c) => setB({ ...b, ...c })} nuevo={(id) => borradorDe(eqs.get(id)!, b.nombre)} />
      {error && <p className="nota mal" role="alert">{error}</p>}
    </Escena>
  )
}
function EntradaPaquete() {
  const [t, setT] = useState(''), [w, setW] = useState(''), [error, setError] = useState<string | null>(null)
  const abrir = async () => {
    try {
      const r = await desempaquetar(t, w), eqs = r.partida.equipos.map((e) => hidratar(e, equipos())) as [Equipo, Equipo], actual = partidaActual()
      if (actual?.id === r.partida.id && actual.rev > r.rev) throw new Error('Ese paquete es anterior a lo que ya tienes. Pide el último a tu rival.')
      empezar({ ...r.partida, equipos: eqs }); jugarPorPaquetes(otro(r.de)); sonar('crear'); ir('partida')
    } catch (e) { setError((e as Error).message); sonar('error') }
  }
  return <details><summary>He recibido un paquete</summary><div className="pila"><textarea className="entrada" rows={4} aria-label="Paquete recibido" placeholder="Pega aquí el texto que empieza por HYC" value={t} onChange={(e) => setT(e.target.value)} /><label className="campo">Palabra acordada<input value={w} placeholder="Opcional" onChange={(e) => setW(e.target.value)} /></label>{error && <p className="nota mal" role="alert">{error}</p>}<Boton tono="fuerte" disabled={!t.trim()} onClick={() => void abrir()}>Abrir la batalla</Boton></div></details>
}
/** Dentro de la batalla: preparar mi paquete y recibir la respuesta. */
export function IntercambioPaquetes({ p, onHecho }: { p: Partida; onHecho: () => void }) {
  const [w, setW] = useState(''), [mio, setMio] = useState(''), [suyo, setSuyo] = useState(''), [aviso, setAviso] = useState<{ mal: boolean; t: string } | null>(null)
  const preparar = async () => { const x = await empaquetar(p, miLado() ?? 0, w); setMio(x); setAviso((await copiar(x)) ? { mal: false, t: 'Paquete copiado. Pégalo en el chat con tu rival.' } : { mal: false, t: 'Copia el texto de abajo y envíaselo.' }) }
  const recibido = async () => {
    try {
      const r = await desempaquetar(suyo, w)
      if (r.partida.id !== p.id) throw new Error('Ese paquete es de otra batalla. Ábrelo desde Partida para dos.')
      if (r.rev <= p.rev) throw new Error('Ese paquete es anterior a lo que ya tienes en pantalla.')
      recibir({ ...r.partida, equipos: p.equipos }); onHecho()
    } catch (e) { setAviso({ mal: true, t: (e as Error).message }); sonar('error') }
  }
  return (
    <div className="pila"><label className="campo">Palabra acordada<input value={w} placeholder="Opcional, igual para los dos" onChange={(e) => setW(e.target.value)} /></label>
      {miLado() === null && <p className="nota">Al preparar un paquete, este dispositivo pasará a manejar solo a {p.bandos[0].nombre}.</p>}
      <section className="losa pila"><h3>Enviar mi turno</h3><Boton tono="fuerte" icono="exportar" onClick={() => { if (miLado() === null) jugarPorPaquetes(0); void preparar() }}>Preparar y copiar</Boton>{mio && <textarea className="entrada" rows={3} readOnly aria-label="Mi paquete" value={mio} onFocus={(e) => e.target.select()} />}</section>
      <section className="losa pila"><h3>Recibir el suyo</h3><textarea className="entrada" rows={3} aria-label="Paquete del rival" placeholder="Pega aquí su paquete" value={suyo} onChange={(e) => setSuyo(e.target.value)} /><Boton disabled={!suyo.trim()} onClick={() => void recibido()}>Aplicar</Boton></section>
      {aviso && <p className={`nota ${aviso.mal ? 'mal' : 'bien'}`} role="status">{aviso.t}</p>}</div>
  )
}
