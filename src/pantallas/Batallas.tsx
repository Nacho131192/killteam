import { useMemo, useRef, useState } from 'react'
import misiones from '../data/misiones.json'
import { traerPartida, useCuenta } from '../cuenta/cuenta'
import { archivadas, avisar, borrarArchivada, copiasIlegibles, descargar, empezar, guardarArchivo, olvidarRescate, rescatada, usePartida } from '../estado/partida'
import { borrarFicha, useHistorial, visible } from '../estado/historial'
import { ir } from '../estado/ruta'
import { NIVELES } from '../ia/niveles'
import { totales, type Ficha } from '../motor/historial'
import { leerPartida, type Partida } from '../motor/partida'
import { explicar } from '../motor/versiones'
import { sonar } from '../audio/sonido'
import { Escena, Lingote, useEquipoVisto } from '../ui/escena'
import { Emblema } from '../ui/emblemas'
import { Boton, BotonSeguro } from '../ui/piezas'
import { TotalesJugador } from './Cuenta'

type Filtro = 'todas' | 'en-curso' | 'victoria' | 'derrota' | 'empate'
const FILTROS: [Filtro, string][] = [['todas', 'Todas'], ['en-curso', 'A medias'], ['victoria', 'Victorias'], ['derrota', 'Derrotas'], ['empate', 'Empates']]
const contra = (f: Ficha) => (f.contra === 'ia' ? `IA ${f.nivelIA ? NIVELES[f.nivelIA].nombre : ''}` : f.contra === 'online' ? `${f.rival}, en línea` : f.rival)
/** Historial del jugador: lo de este dispositivo y, con cuenta, lo de todos los demás. */
export function Batallas() {
  const { partida } = usePartida(), h = useHistorial(), c = useCuenta(), ver = useEquipoVisto(), f = useRef<HTMLInputElement>(null), [filtro, setFiltro] = useState<Filtro>('todas'), [equipo, setEquipo] = useState(''), [cuantas, setCuantas] = useState(20), [trae, setTrae] = useState<string | null>(null), [raro, setRaro] = useState(() => !!rescatada())
  const actual = partida && !partida.instruccion ? partida : null, mias = useMemo(() => h.fichas.filter((x) => visible(x, c.uid)).sort((a, b) => b.iniciada.localeCompare(a.iniciada)), [h.fichas, c.uid]), copias = new Map(archivadas().map((a) => [a.id, a.partida]))
  const lista = mias.filter((x) => (filtro === 'todas' || (filtro === 'en-curso' ? x.estado === 'en-curso' : x.resultado === filtro)) && (!equipo || x.equipo === equipo)), equipos = [...new Set(mias.map((x) => x.equipo))], sinFicha = archivadas().filter((a) => !h.fichas.some((x) => x.clave === a.id))
  const abrir = (p: Partida) => { if (actual?.id !== p.id) empezar(p); sonar('crear'); ir('partida') }
  const importar = async (x?: File) => {
    if (!x) return
    let j: unknown = null
    try { j = JSON.parse(await x.text()) } catch { /* se explica abajo */ }
    const l = leerPartida(j)
    if (l.ok) abrir({ ...l.valor, instruccion: undefined }); else { sonar('error'); avisar(explicar(l, 'Ese archivo')) }
  }
  const deLaNube = async (x: Ficha) => { setTrae(x.clave); try { abrir(await traerPartida(x.clave)) } catch (e) { sonar('error'); avisar((e as Error).message) } setTrae(null) }
  const Fila = ({ x }: { x: Ficha }) => {
    const a = ver(x.equipo), b = ver(x.equipoRival), aqui = actual?.id === x.clave ? actual : copias.get(x.clave), enNube = x.dueno !== null && x.guardada && c.tipo === 'dentro', mision = misiones.criticas.find((m) => m.id === x.critica)?.nombre ?? x.critica
    return (
      <li className="batalla" data-r={x.estado === 'en-curso' ? 'en-curso' : (x.resultado ?? 'sin')}>
        <span className="batalla-sello">{x.estado === 'en-curso' ? 'A medias' : x.resultado === 'victoria' ? 'Victoria' : x.resultado === 'derrota' ? 'Derrota' : x.resultado === 'empate' ? 'Empate' : 'Sin contar'}</span>
        <span className="batalla-cara"><Emblema familia={a.familia} carga={a.emblema} tam={44} /><strong className="cifra">{x.puntos} a {x.puntosRival}</strong><Emblema familia={b.familia} carga={b.emblema} tam={44} /></span>
        <span className="crece"><strong>{a.nombre} contra {b.nombre}</strong><small>{contra(x)}. {mision}, {x.estado === 'en-curso' ? `punto ${x.turnos} de 4` : `${x.bajas} ${x.bajas === 1 ? 'baja' : 'bajas'}`}. {new Date(x.iniciada).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })}{c.uid && x.dueno === null ? '. Solo en este dispositivo' : ''}</small></span>
        <span className="fila">{aqui ? <Boton chico tono={x.estado === 'en-curso' ? 'fuerte' : undefined} onClick={() => abrir(aqui)}>{x.estado === 'en-curso' ? 'Continuar' : 'Abrir'}</Boton> : enNube && <Boton chico tono={x.estado === 'en-curso' ? 'fuerte' : undefined} disabled={trae !== null} onClick={() => void deLaNube(x)}>{trae === x.clave ? 'Trayendo…' : x.estado === 'en-curso' ? 'Continuar aquí' : 'Abrir'}</Boton>}{aqui && <Boton chico icono="exportar" aria-label={`Exportar ${x.nombre}`} onClick={() => descargar(x.nombre, aqui)} />}<BotonSeguro chico icono="basura" aria-label={`Borrar ${x.nombre}`} seguro="¿Borrar?" onConfirmar={() => { borrarArchivada(x.clave); borrarFicha(x.clave) }}>{''}</BotonSeguro></span>
      </li>)
  }
  return (
    <Escena arte="archivo" clase="batallas" titulo="Batallas" dato={c.tipo === 'dentro' ? 'Todo lo que has jugado con tu cuenta, en cualquier dispositivo.' : 'Se guardan en este navegador. Con una cuenta las tendrás en todos tus dispositivos.'} volver={{ a: '', texto: 'Portada' }} pie={<Lingote onClick={() => ir(actual && actual.fase !== 'fin' ? 'partida' : 'jugar')}>{actual && actual.fase !== 'fin' ? 'Seguir la batalla' : 'Nueva batalla'}</Lingote>}>
      {raro && <div className="nota mal fila entre envuelve"><p>Se ha apartado una batalla que esta versión no sabe abrir. No se ha perdido.</p><span className="fila"><Boton chico icono="exportar" onClick={() => guardarArchivo('batalla-apartada', 'json', 'application/json', JSON.stringify(rescatada()))}>Exportarla</Boton><BotonSeguro chico seguro="Sí, descartarla" onConfirmar={() => { olvidarRescate(); setRaro(false) }}>Descartarla</BotonSeguro></span></div>}
      {copiasIlegibles() > 0 && <p className="nota">Hay {copiasIlegibles()} copias archivadas con otra versión de la app. Se conservan y volverán a aparecer cuando se puedan leer.</p>}
      <section className="losa"><TotalesJugador t={totales(mias)} /></section>
      <section className="pila"><div className="fila entre envuelve"><h2>Historial</h2><span className="fila envuelve"><input ref={f} type="file" accept=".json,application/json" hidden onChange={(e) => { void importar(e.target.files?.[0]); e.target.value = '' }} /><Boton chico icono="importar" onClick={() => f.current?.click()}>Abrir archivo de batalla</Boton></span></div>
        {mias.length > 0 && <div className="fila envuelve filtros-historial">{FILTROS.map(([id, t]) => <button key={id} type="button" className="ficha-filtro" aria-pressed={filtro === id} onClick={() => { sonar('pulsar'); setFiltro(id); setCuantas(20) }}>{t}</button>)}{equipos.length > 1 && <label className="campo-linea"><span className="oculto-visual">Equipo</span><select className="entrada" value={equipo} onChange={(e) => setEquipo(e.target.value)}><option value="">Todos los equipos</option>{equipos.map((x) => <option key={x} value={x}>{ver(x).nombre}</option>)}</select></label>}</div>}
        {lista.length ? <ul className="historial">{lista.slice(0, cuantas).map((x) => <Fila key={x.clave} x={x} />)}</ul> : <p className="nota">{mias.length ? 'Ninguna batalla coincide con ese filtro.' : 'Todavía no hay batallas. La primera aparecerá aquí en cuanto acabe el despliegue.'}</p>}
        {lista.length > cuantas && <Boton onClick={() => setCuantas(cuantas + 40)}>Ver más ({lista.length - cuantas})</Boton>}
      </section>
      {sinFicha.length > 0 && <section className="pila"><h2>Copias de antes del historial</h2><ul className="lecturas">{sinFicha.map((a) => <li key={a.id}><div className="crece"><strong>{a.nombre}</strong><p>Punto {a.punto} de 4. {new Date(a.fecha).toLocaleDateString('es', { dateStyle: 'medium' })}</p></div><Boton chico onClick={() => abrir(a.partida)}>Abrir</Boton><BotonSeguro chico icono="basura" aria-label={`Borrar ${a.nombre}`} seguro="¿Borrar?" onConfirmar={() => { borrarArchivada(a.id); setFiltro((v) => v) }}>{''}</BotonSeguro></li>)}</ul></section>}
    </Escena>
  )
}
