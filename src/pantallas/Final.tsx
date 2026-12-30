import misiones from '../data/misiones.json'
import { useCuenta } from '../cuenta/cuenta'
import { archivadas, archivar, descargar, empezar, terminarInstruccion } from '../estado/partida'
import { ir } from '../estado/ruta'
import { NIVELES } from '../ia/niveles'
import { ladoPropio } from '../motor/historial'
import { agenteDe, crearPartida, marcador, otro, type Operacion, type Partida } from '../motor/partida'
import { revancha } from '../motor/preajustes'
import { estadisticas } from '../motor/resumen'
import { miLado, useSesion } from '../red/sesion'
import type { Lado } from '../tipos'
import { sonar } from '../audio/sonido'
import { Emblema, estiloTema } from '../ui/emblemas'
import { Escena, Lingote, NUBE } from '../ui/escena'
import { Boton } from '../ui/piezas'
import { BotonesResumen } from './Resumen'
import { Cara } from './Cara'

const OPERACION: Record<Operacion, string> = { critica: 'crítica', tactica: 'táctica', bajas: 'bajas' }
/** Fin de la batalla: primero el veredicto, luego los puntos y después qué hizo cada agente. */
export function Final({ p, onMesa }: { p: Partida; onMesa: () => void }) {
  const c = useCuenta(), s = useSesion(), online = s.tipo === 'jugando' || s.tipo === 'paquetes' ? miLado() : null, yo = p.instruccion ? 0 : ladoPropio(p, online), m = [marcador(p, 0), marcador(p, 1)] as const, e = estadisticas(p), g = m[0].total === m[1].total ? null : m[0].total > m[1].total ? 0 : 1
  const uno = yo !== null && (p.ias || online !== null), titulo = g === null ? 'Empate' : uno ? (g === yo ? 'Victoria' : 'Derrota') : `Vence ${p.bandos[g].nombre}`, primero: Lado = yo ?? 0, orden = [primero, otro(primero)] as const
  const frase = g === null ? 'La ceniza no elige bando.' : !uno ? 'La ceniza ya tiene dueño.' : g === yo ? 'El campo es tuyo.' : 'Hoy el campo es suyo. Mañana, otra vez.', critica = misiones.criticas.find((x) => x.id === p.critica)?.nombre, guardada = archivadas().some((a) => a.id === p.id)
  const otraVez = () => { const a = revancha(p); empezar(crearPartida(a)); sonar('crear') }
  const salir = (r: string) => { if (p.instruccion) terminarInstruccion(); ir(r) }
  return (
    <Escena arte="ceniza" clase="final" titulo={titulo} dato={`${frase} ${critica}${p.ias ? `, contra ${NIVELES[p.ias.find(Boolean)!].nombre}` : ''}.`} volver={{ al: onMesa, texto: 'Ver la mesa' }}
      pie={<>{!p.instruccion && <Boton onClick={() => salir('jugar')}>Otra batalla</Boton>}{p.instruccion ? <Lingote onClick={() => salir('')}>Terminar</Lingote> : online === null && <Lingote onClick={otraVez}>Revancha</Lingote>}</>}>
      <section className="veredicto-final" aria-label="Marcador final">{orden.map((l, i) => (
        <div key={l} data-gana={g === l || undefined} data-lado={i} style={estiloTema(p.equipos[l].familia)}><Emblema familia={p.equipos[l].familia} carga={p.equipos[l].emblema} tam={92} /><div><strong>{p.bandos[l].nombre}</strong><small>{p.equipos[l].nombre}</small></div><output className="cifra" aria-label={`${m[l].total} puntos de victoria`}>{m[l].total}</output></div>))}</section>
      <div className="final-rejilla">
        <section className="vitela pila"><h2>Puntos</h2><table><thead><tr><th scope="col">Operación</th>{orden.map((l) => <th key={l} scope="col">{p.bandos[l].nombre}</th>)}</tr></thead><tbody>{([['critica', 'Crítica'], ['tactica', 'Táctica'], ['bajas', 'Bajas'], ['primaria', 'Primaria']] as const).map(([k, t]) => <tr key={k}><th scope="row">{t}</th>{orden.map((l) => <td key={l} className="cifra">{m[l][k]}{k === 'primaria' && p.bandos[l].primaria && <small> ({OPERACION[p.bandos[l].primaria!]})</small>}</td>)}</tr>)}
          {([['Daño causado', 'dano'], ['Bajas causadas', 'bajas'], ['Disparos', 'disparos'], ['Combates', 'combates'], ['Pulgadas recorridas', 'pulgadas'], ['PM gastados', 'pmGastados']] as const).map(([t, k]) => <tr key={k} data-dato><th scope="row">{t}</th>{orden.map((l) => <td key={l} className="cifra">{e[l][k]}</td>)}</tr>)}</tbody></table></section>
        {orden.map((l) => <section key={l} className="losa pila" style={estiloTema(p.equipos[l].familia)}><h2>{p.bandos[l].nombre}</h2><ul className="hoja-bajas">{p.unidades.filter((u) => u.lado === l).sort((a, b) => (e[l].autores[b.nombre] ?? 0) - (e[l].autores[a.nombre] ?? 0)).map((u) => <li key={u.id} data-caida={u.caida || undefined}><Cara p={p} u={u} tam={44} sinOrden /><span className="crece"><strong>{u.nombre}</strong><small>{u.caida ? 'Incapacitado' : `${u.heridas} de ${agenteDe(p, u).heridas} heridas`}</small></span><span className="cifra" title="Daño causado">{e[l].autores[u.nombre] ?? 0}</span></li>)}</ul><p className="ayuda">A la derecha, el daño a distancia de cada agente.</p></section>)}
      </div>
      {!p.instruccion && <section className="losa fila entre envuelve"><div className="crece"><h3>Crónica de la batalla</h3><p className="apagado">{c.tipo === 'dentro' ? `En tu historial. Nube: ${NUBE[c.nube.fase].toLowerCase()}.` : 'Apuntada en el historial de este dispositivo. Con una cuenta la tendrás en todos.'}</p></div><BotonesResumen p={p} /><span className="fila envuelve"><Boton chico icono="guardar" mudo disabled={guardada} onClick={() => archivar(p)}>{guardada ? 'Archivada' : 'Archivar'}</Boton><Boton chico icono="exportar" onClick={() => descargar(p.nombre, p)}>Exportar</Boton></span></section>}
    </Escena>
  )
}
