import { useState, type FormEvent } from 'react'
import { entrar, cambiarContrasena, recuperar, reenviar, registrar } from '../cuenta/acceso'
import { borrarDatos, desatascar, editarPerfil, olvidarRetorno, salir, sincronizar, traspasar, useCuenta } from '../cuenta/cuenta'
import { Fallo, hayServidor } from '../cuenta/servidor'
import { useHistorial, visible } from '../estado/historial'
import { catalogo } from '../estado/equipos'
import { ir } from '../estado/ruta'
import { totales, type Totales } from '../motor/historial'
import { NIVELES } from '../ia/niveles'
import { sonar } from '../audio/sonido'
import { Escena, NUBE, useEquipoVisto } from '../ui/escena'
import { Emblema, estiloTema } from '../ui/emblemas'
import { Boton, BotonSeguro } from '../ui/piezas'

export function TotalesJugador({ t }: { t: Totales }) {
  const ver = useEquipoVisto(), pct = t.partidas ? Math.round((t.victorias / t.partidas) * 100) : 0, orden = (m: Totales['facciones']) => Object.entries(m).sort((a, b) => b[1].partidas - a[1].partidas)
  const RIVAL: Record<string, string> = { persona: 'En la misma mesa', online: 'En línea', ...Object.fromEntries(Object.entries(NIVELES).map(([k, n]) => [k, `IA ${n.nombre}`])) }
  if (!t.partidas) return <p className="nota">Aún no hay batallas terminadas. Cuando acabes la primera, aquí verás victorias, objetivos, bajas y los equipos que más usas.</p>
  return (
    <div className="totales">
      <div className="totales-cabeza"><p><strong className="cifra">{t.victorias}</strong> {t.victorias === 1 ? 'victoria' : 'victorias'} en <strong className="cifra">{t.partidas}</strong> {t.partidas === 1 ? 'batalla' : 'batallas'}</p><span className="balanza" role="img" aria-label={`${t.victorias} victorias, ${t.empates} empates y ${t.derrotas} derrotas`}>{([['victoria', t.victorias], ['empate', t.empates], ['derrota', t.derrotas]] as const).map(([r, n]) => n > 0 && <i key={r} data-r={r} style={{ flexGrow: n }} />)}</span><small>{pct} % ganadas, {t.empates} {t.empates === 1 ? 'empate' : 'empates'}, {t.derrotas} {t.derrotas === 1 ? 'derrota' : 'derrotas'}</small></div>
      <dl className="totales-datos">{([['Puntos de inflexión', t.turnos], ['Puntos por objetivos', t.objetivos], ['Puntos de victoria', t.puntos], ['Bajas causadas', t.bajas], ['Bajas sufridas', t.bajasSufridas]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="cifra">{v}</dd></div>)}</dl>
      <div className="totales-listas"><section><h3>Equipos que has llevado</h3><ul>{orden(t.facciones).map(([id, x]) => { const e = ver(id); return <li key={id} style={estiloTema(e.familia)}><Emblema familia={e.familia} carga={e.emblema} tam={34} /><span className="crece">{e.nombre}</span><span className="cifra">{x.victorias} de {x.partidas}</span></li> })}</ul></section>
        <section><h3>Contra quién</h3><ul>{orden(t.rivales).map(([k, x]) => <li key={k}><span className="crece">{RIVAL[k] ?? k}</span><span className="cifra">{x.victorias} de {x.partidas}</span></li>)}</ul></section></div>
    </div>
  )
}
type Vista = 'entrar' | 'crear' | 'olvido'
function Puerta({ caducada, correoFijo }: { caducada: boolean; correoFijo: string }) {
  const [v, setV] = useState<Vista>('entrar'), [correo, setCorreo] = useState(correoFijo), [clave, setClave] = useState(''), [alias, setAlias] = useState(''), [ver, setVer] = useState(false), [ocupado, setOcupado] = useState(false), [error, setError] = useState<Fallo | null>(null), [hecho, setHecho] = useState<string | null>(null)
  const hacer = async (f: () => Promise<string | null>) => { setOcupado(true); setError(null); setHecho(null); try { setHecho(await f()); sonar('guardar') } catch (e) { setError(e instanceof Fallo ? e : new Fallo('red', 'Algo ha fallado. Inténtalo otra vez.')); sonar('error') } setOcupado(false) }
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (v === 'entrar') void hacer(async () => { await entrar(correo, clave); return null })
    else if (v === 'olvido') void hacer(async () => { await recuperar(correo); return 'Si ese correo tiene cuenta, en unos minutos recibirás un enlace. Ábrelo en este mismo navegador.' })
    else void hacer(async () => ((await registrar(correo, clave, alias)) ? null : `Te hemos enviado un enlace a ${correo.trim()}. Ábrelo para confirmar la cuenta y después entra con tu contraseña. Si el enlace te lleva a otra página, la cuenta queda confirmada igual.`))
  }
  const cambiar = (x: Vista) => { sonar('pulsar'); setV(x); setError(null); setHecho(null) }
  return (
    <section className="losa pila puerta-cuenta">
      {caducada && <p className="nota mal" role="status">La sesión ha caducado. Entra otra vez para seguir sincronizando; lo que has jugado mientras tanto está a salvo aquí. <button type="button" className="enlace" onClick={() => void salir()}>Cerrar sesión</button></p>}
      <div className="pestanas" role="tablist"><button type="button" role="tab" aria-selected={v !== 'crear'} onClick={() => cambiar('entrar')}>Entrar</button><button type="button" role="tab" aria-selected={v === 'crear'} onClick={() => cambiar('crear')}>Crear cuenta</button></div>
      <form className="pila" onSubmit={enviar}>
        {v === 'crear' && <label className="campo">Nombre de guerra<input value={alias} required minLength={2} maxLength={24} autoComplete="nickname" onChange={(e) => setAlias(e.target.value)} /></label>}
        <label className="campo">Correo<input type="email" value={correo} required autoComplete="email" inputMode="email" onChange={(e) => setCorreo(e.target.value)} /></label>
        {v !== 'olvido' && <label className="campo">Contraseña<span className="con-boton"><input type={ver ? 'text' : 'password'} value={clave} required minLength={v === 'crear' ? 8 : 1} autoComplete={v === 'crear' ? 'new-password' : 'current-password'} onChange={(e) => setClave(e.target.value)} /><Boton chico icono="ojo" aria-label={ver ? 'Ocultar contraseña' : 'Ver contraseña'} aria-pressed={ver} onClick={() => setVer(!ver)} /></span></label>}
        {v === 'crear' && <p className="ayuda">Al menos 8 caracteres. No uses la de otra página.</p>}
        {error && <p className="nota mal" role="alert">{error.message}</p>}{hecho && <p className="nota bien" role="status">{hecho}</p>}
        <div className="fila envuelve"><button type="submit" className="boton fuerte" disabled={ocupado}>{ocupado ? 'Un momento…' : v === 'entrar' ? 'Entrar' : v === 'crear' ? 'Crear cuenta' : 'Enviar enlace'}</button>
          {error?.codigo === 'email_not_confirmed' && <Boton disabled={ocupado} onClick={() => void hacer(async () => { await reenviar(correo); return 'Enlace enviado otra vez. Revisa también el correo no deseado.' })}>Reenviar el enlace</Boton>}
          {v === 'entrar' && <button type="button" className="enlace" onClick={() => cambiar('olvido')}>He olvidado la contraseña</button>}{v === 'olvido' && <button type="button" className="enlace" onClick={() => cambiar('entrar')}>Volver a entrar</button>}</div>
      </form>
    </section>
  )
}
function NuevaContrasena() {
  const [a, setA] = useState(''), [error, setError] = useState<string | null>(null), [ocupado, setOcupado] = useState(false)
  return <form className="losa pila puerta-cuenta" onSubmit={(e) => { e.preventDefault(); setOcupado(true); cambiarContrasena(a).then(() => { sonar('guardar'); olvidarRetorno() }, (x) => { setError((x as Error).message); setOcupado(false); sonar('error') }) }}><h2>Elige tu contraseña nueva</h2><label className="campo">Contraseña nueva<input type="password" value={a} required minLength={8} autoComplete="new-password" onChange={(e) => setA(e.target.value)} /></label>{error && <p className="nota mal" role="alert">{error}</p>}<button type="submit" className="boton fuerte" disabled={ocupado}>Guardar contraseña</button></form>
}
export function Cuenta() {
  const c = useCuenta(), h = useHistorial(), ver = useEquipoVisto(), [alias, setAlias] = useState<string | null>(null), [emblemas, setEmblemas] = useState(false), [aviso, setAviso] = useState<string | null>(null)
  const dentro = c.tipo === 'dentro', mias = h.fichas.filter((f) => !f.borrada && f.dueno === c.uid), sueltas = c.uid ? h.fichas.filter((f) => f.dueno === null && !f.borrada).length + h.listas.filter((l) => l.dueno === null && !l.borrada).length : 0
  const n = c.nube.totales, t = dentro && n && !c.nube.pendientes ? { ...n, bajasSufridas: n.bajas_sufridas } : totales(mias), e = ver(c.perfil?.emblema ?? 'kasrkin')
  const guardarAlias = () => { const x = (alias ?? '').trim(); if (x.length >= 2) editarPerfil({ alias: x.slice(0, 24) }); setAlias(null) }
  if (!hayServidor()) return <Escena arte="archivo" titulo="Cuenta" volver={{ a: '', texto: 'Portada' }}><p className="nota">Esta copia de la app no tiene servidor de cuentas. Tus batallas se guardan en este navegador.</p><TotalesJugador t={totales(mias)} /></Escena>
  return (
    <Escena arte="archivo" clase="cuenta" estilo={dentro ? estiloTema(e.familia) : undefined} titulo={dentro ? (c.perfil?.alias ?? 'Tu cuenta') : 'Tu cuenta'} dato={dentro ? c.correo : 'Guarda tus batallas, listas y ajustes, y retómalos en cualquier dispositivo. Sin cuenta puedes jugar igual.'} volver={dentro ? { a: 'perfil', texto: 'Perfil' } : { a: '', texto: 'Portada' }} pie={<Boton tono="fuerte" onClick={() => ir('perfil')}>Ver mi perfil</Boton>}>
      {c.retorno && c.retorno.tipo !== 'nueva-contrasena' && <p className={`nota ${c.retorno.tipo === 'aviso' ? '' : 'bien'}`} role="status">{c.retorno.mensaje}</p>}
      {dentro && c.retorno?.tipo === 'nueva-contrasena' && <NuevaContrasena />}
      {!dentro ? <div className="cuenta-fuera"><Puerta key={c.tipo} caducada={c.tipo === 'caducada'} correoFijo={c.correo} /><section className="losa pila"><h2>En este dispositivo</h2><TotalesJugador t={totales(h.fichas.filter((f) => visible(f, c.uid)))} /></section></div> : (
        <div className="cuenta-dentro">
          <section className="losa pila"><h2>Perfil</h2>
            <div className="fila"><button type="button" className="emblema-boton" aria-expanded={emblemas} aria-label="Cambiar emblema" onClick={() => { sonar('pulsar'); setEmblemas(!emblemas) }}><Emblema familia={e.familia} carga={e.emblema} tam={92} /></button>
              <div className="crece pila">{alias === null ? <><strong className="alias">{c.perfil?.alias ?? 'Cargando…'}</strong><Boton chico disabled={!c.perfil} onClick={() => setAlias(c.perfil?.alias ?? '')}>Cambiar nombre</Boton></> : <form className="fila envuelve" onSubmit={(x) => { x.preventDefault(); guardarAlias() }}><input className="entrada" aria-label="Nombre de guerra" value={alias} minLength={2} maxLength={24} required autoFocus onChange={(x) => setAlias(x.target.value)} /><button type="submit" className="boton fuerte chico">Guardar</button></form>}</div></div>
            {emblemas && <div className="emblemas" role="radiogroup" aria-label="Emblema">{catalogo.map((x) => <button key={x.id} type="button" role="radio" aria-checked={c.perfil?.emblema === x.id} aria-label={x.nombre} title={x.nombre} onClick={() => { sonar('seleccionar'); editarPerfil({ emblema: x.id }); setEmblemas(false) }}><Emblema familia={x.familia} carga={x.emblema} tam={44} /></button>)}</div>}
          </section>
          <section className="losa pila"><h2>Sincronización</h2>
            <p className="nube-estado" data-fase={c.nube.fase} role="status"><strong>{NUBE[c.nube.fase]}</strong><span>{c.nube.pendientes ? `${c.nube.pendientes} ${c.nube.pendientes === 1 ? 'cambio' : 'cambios'} por subir. No hace falta que esperes: se enviarán solos.` : c.nube.ultima ? `Última vez: ${new Date(c.nube.ultima).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })}.` : 'Preparando tu cuenta…'}</span></p>
            {c.nube.atascadas.length > 0 && <div className="nota mal"><p>{c.nube.atascadas.length === 1 ? 'Hay un dato que la nube no ha aceptado' : `Hay ${c.nube.atascadas.length} datos que la nube no ha aceptado`}: {c.nube.atascadas[0].mensaje} Sigue guardado aquí.</p><Boton chico onClick={() => void desatascar()}>Volver a intentarlo</Boton></div>}
            {sueltas > 0 && <div className="nota"><p>En este dispositivo hay {sueltas} {sueltas === 1 ? 'batalla o lista hecha' : 'batallas y listas hechas'} sin cuenta.</p><Boton chico tono="fuerte" onClick={() => { const k = traspasar(); setAviso(`${k} ${k === 1 ? 'elemento añadido' : 'elementos añadidos'} a tu cuenta.`); sonar('guardar') }}>Añadirlas a mi cuenta</Boton></div>}
            {aviso && <p className="nota bien" role="status">{aviso}</p>}
            <div className="fila envuelve"><Boton icono="girar" disabled={c.nube.fase === 'enviando'} onClick={() => void sincronizar()}>Sincronizar ahora</Boton></div>
            <p className="ayuda">Viajan tus batallas, listas, sonido y ajustes. Los gráficos se recuerdan aparte para móvil y ordenador. Los textos y retratos de tus PDF nunca salen de este dispositivo.</p>
          </section>
          <section className="losa pila ancho"><h2>Hoja de servicio</h2><TotalesJugador t={t} /></section>
          <section className="losa pila ancho"><h2>Sesión y datos</h2>{c.nube.pendientes > 0 && <p className="nota">Quedan {c.nube.pendientes} cambios por subir. Si sales ahora se conservan aquí y se enviarán la próxima vez que entres.</p>}
            <div className="fila envuelve"><Boton onClick={() => void salir()}>Cerrar sesión</Boton><BotonSeguro seguro={c.nube.pendientes ? 'Sí, aunque se pierda lo no subido' : 'Sí, quitarlo de aquí'} onConfirmar={() => void salir(true)}>Salir y limpiar este dispositivo</BotonSeguro><BotonSeguro icono="basura" seguro="Sí, borrarlo todo para siempre" onConfirmar={() => void borrarDatos().catch((x) => setAviso((x as Error).message))}>Borrar mis datos de la nube</BotonSeguro></div></section>
        </div>)}
    </Escena>
  )
}
