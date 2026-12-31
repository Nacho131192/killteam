import { useMemo, useState, type ReactNode } from 'react'
import misiones from '../data/misiones.json'
import { editarPerfil, useCuenta } from '../cuenta/cuenta'
import { hayServidor } from '../cuenta/servidor'
import { calidadReal, cambiarAjustes, useAjustes, type Calidad } from '../estado/ajustes'
import { catalogo } from '../estado/equipos'
import { borrarLista, useHistorial, visible } from '../estado/historial'
import { useCompacto } from '../estado/pantalla'
import { ir } from '../estado/ruta'
import { NIVELES, ORDEN_NIVELES } from '../ia/niveles'
import { hoja, porcentaje, type Ficha, type Hoja, type Tramo } from '../motor/historial'
import type { Nivel } from '../motor/partida'
import { sonar } from '../audio/sonido'
import { Escena, Lingote, NUBE, useEquipoVisto } from '../ui/escena'
import { Emblema, estiloTema } from '../ui/emblemas'
import { Boton, BotonSeguro, Interruptor } from '../ui/piezas'

type Pestana = 'resumen' | 'ejercitos' | 'historial' | 'listas' | 'preferencias'
const PESTANAS: [Pestana, string][] = [['resumen', 'Resumen'], ['ejercitos', 'Ejércitos'], ['historial', 'Historial'], ['listas', 'Listas'], ['preferencias', 'Preferencias']]
const SELLO = { victoria: 'Victoria', empate: 'Empate', derrota: 'Derrota' } as const, LETRA = { victoria: 'V', empate: 'E', derrota: 'D' } as const
const num = (n: number, d = 0) => n.toLocaleString('es', { maximumFractionDigits: d }), dia = (s: string) => new Date(s).toLocaleDateString('es', { day: 'numeric', month: 'short' }), veces = (n: number, uno: string, varios: string) => `${num(n)} ${n === 1 ? uno : varios}`

/** Reparto de victorias, empates y derrotas. El color nunca va solo: al lado están las cifras. */
export function Balanza({ t }: { t: Tramo }) {
  return <span className="balanza" role="img" aria-label={`${t.victorias} victorias, ${t.empates} empates y ${t.derrotas} derrotas`}>{(['victorias', 'empates', 'derrotas'] as const).map((k) => t[k] > 0 && <i key={k} data-r={k.slice(0, -1)} style={{ flexGrow: t[k] }} />)}</span>
}
const Dato = ({ n, de, children }: { n: ReactNode; de: string; children?: ReactNode }) => <div className="dato-perfil"><dt>{de}</dt><dd className="cifra">{n}</dd>{children && <small>{children}</small>}</div>

/** Diferencia de puntos de las últimas batallas: hacia arriba las ganadas, hacia abajo las perdidas. */
function Tendencia({ h }: { h: Hoja }) {
  const chica = useCompacto(), xs = h.forma.slice(chica ? -8 : -14), ver = useEquipoVisto(), [mira, setMira] = useState<number | null>(null), top = Math.max(4, ...xs.map((x) => Math.abs(x.dif))), W = chica ? 330 : 560, H = 190, medio = H / 2, paso = W / Math.max(xs.length, 6), ancho = Math.min(26, paso - 6), y = (d: number) => (d / top) * (medio - 22), m = mira === null ? null : xs[mira]
  if (xs.length < 2) return <p className="nota">Con un par de batallas más verás aquí cómo evolucionas.</p>
  return (
    <figure className="tendencia">
      <figcaption>Diferencia de puntos en tus últimas {xs.length} batallas</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Diferencias: ${xs.map((x) => (x.dif > 0 ? `+${x.dif}` : x.dif)).join(', ')}`} onPointerLeave={() => setMira(null)}>
        <line x1="0" x2={W} y1={medio} y2={medio} className="eje" />
        {xs.map((x, i) => { const cx = i * paso + paso / 2, a = Math.max(3, Math.abs(y(x.dif))), arriba = x.dif >= 0; return <g key={x.clave} onPointerEnter={() => setMira(i)} onClick={() => setMira(i)}>
          <rect x={i * paso} y="0" width={paso} height={H} fill="transparent" />
          <path data-r={x.resultado} data-mira={mira === i || undefined} d={arriba ? `M${cx - ancho / 2} ${medio - 1}v${-(a - 4)}q0-4 4-4h${ancho - 8}q4 0 4 4v${a - 4}z` : `M${cx - ancho / 2} ${medio + 1}v${a - 4}q0 4 4 4h${ancho - 8}q4 0 4-4v${-(a - 4)}z`} />
          <text x={cx} y={arriba ? medio - a - 7 : medio + a + 17} textAnchor="middle">{x.dif > 0 ? `+${x.dif}` : x.dif}</text></g> })}
      </svg>
      <p className="tendencia-pie" role="status">{m ? <><strong>{SELLO[m.resultado]}</strong> con {ver(m.equipo).nombre} contra {ver(m.rival).nombre}, {dia(m.fecha)}</> : 'Pasa por encima o toca una columna para ver qué batalla fue.'}</p>
    </figure>)
}
function Resumen({ h }: { h: Hoja }) {
  const t = h.total, ver = useEquipoVisto(), b = h.mejorVictoria, filas: [string, Tramo | undefined][] = [...ORDEN_NIVELES.map((k): [string, Tramo | undefined] => [`IA ${NIVELES[k].nombre}`, h.niveles[k]]), ['En línea', h.online.partidas ? h.online : undefined], ['Dos en la misma mesa', h.mesa.partidas ? h.mesa : undefined]]
  if (!t.partidas) return <section className="losa pila vacio-perfil"><h2>Tu leyenda está por escribir</h2><p>Cuando termines tu primera batalla verás aquí victorias, rachas, bajas, objetivos y qué comandos se te dan mejor.</p><div className="fila"><Lingote onClick={() => ir('jugar')}>Primera batalla</Lingote></div></section>
  return (
    <>
      <section className="losa pila"><div className="perfil-cabeza"><p className="heroe"><strong className="cifra">{porcentaje(t)} %</strong><span>de victorias en {veces(t.partidas, 'batalla', 'batallas')}</span></p>
        <div className="crece pila"><Balanza t={t} /><ul className="leyenda-balanza">{([['victoria', t.victorias, 'victoria', 'victorias'], ['empate', t.empates, 'empate', 'empates'], ['derrota', t.derrotas, 'derrota', 'derrotas']] as const).map(([k, n, a, z]) => <li key={k} data-r={k}><i aria-hidden="true" />{veces(n, a, z)}</li>)}</ul>
          <ol className="forma" aria-label="Últimos resultados, el más reciente al final">{h.forma.slice(-10).map((x) => <li key={x.clave} data-r={x.resultado} title={`${SELLO[x.resultado]}, ${dia(x.fecha)}`}><span aria-hidden="true">{LETRA[x.resultado]}</span><span className="oculto-visual">{SELLO[x.resultado]}</span></li>)}</ol></div></div></section>
      <dl className="datos-perfil">
        <Dato n={h.racha} de="Racha actual">{h.mejorRacha ? `La mejor, ${h.mejorRacha}` : 'Gana la próxima'}</Dato>
        <Dato n={num(t.bajas)} de="Bajas causadas">{num(t.bajas / t.partidas, 1)} por batalla</Dato>
        <Dato n={num(t.bajasSufridas)} de="Bajas sufridas">{num(t.bajasSufridas / t.partidas, 1)} por batalla</Dato>
        <Dato n={num(t.objetivos)} de="Puntos por objetivos">{num(t.objetivos / t.partidas, 1)} por batalla</Dato>
        <Dato n={num(t.puntos)} de="Puntos de victoria">{num(t.puntosRival)} de tus rivales</Dato>
        <Dato n={num(h.turnos)} de="Puntos de inflexión">{h.minutos ? `${num(h.minutos / 60, 1)} horas de mesa` : 'Jugados en total'}</Dato>
      </dl>
      <div className="perfil-dos">
        <section className="losa"><Tendencia h={h} /></section>
        <section className="losa pila"><h2>Contra quién</h2><table className="tabla-perfil"><thead><tr><th scope="col">Rival</th><th scope="col">Batallas</th><th scope="col">Ganadas</th></tr></thead><tbody>{filas.map(([n, x]) => <tr key={n} data-vacia={!x || undefined}><th scope="row">{n}</th><td className="cifra">{x?.partidas ?? 0}</td><td>{x ? <span className="con-barra"><span className="barra-pct"><i style={{ width: `${porcentaje(x)}%` }} /></span><span className="cifra">{porcentaje(x)} %</span></span> : <span className="apagado">Sin jugar</span>}</td></tr>)}</tbody></table></section>
      </div>
      {b && <section className="losa fila entre envuelve mejor-victoria"><div className="crece"><h2>Tu mayor victoria</h2><p>{ver(b.equipo).nombre} contra {ver(b.equipoRival).nombre}, el {new Date(b.terminada ?? b.iniciada).toLocaleDateString('es', { dateStyle: 'long' })}.</p></div><strong className="cifra marcador-grande">{b.puntos} a {b.puntosRival}</strong></section>}
    </>)
}
function Ejercitos({ h }: { h: Hoja }) {
  const ver = useEquipoVisto(), top = Math.max(1, ...h.facciones.map(([, t]) => t.partidas)), sin = catalogo.length - h.facciones.length
  if (!h.facciones.length) return <p className="nota">Todavía no has llevado ningún comando hasta el final de una batalla.</p>
  return (
    <section className="pila"><p className="ayuda">Has llevado {veces(h.facciones.length, 'equipo', 'equipos')} de {catalogo.length}. {sin > 0 && `Te quedan ${sin} por estrenar.`}</p>
      <ul className="ejercitos">{h.facciones.map(([id, t]) => { const e = ver(id); return <li key={id} className="losa" style={estiloTema(e.familia)}>
        <Emblema familia={e.familia} carga={e.emblema} tam={64} />
        <div className="crece pila"><div className="fila entre envuelve"><h3>{e.nombre}</h3><span className="cifra pct">{porcentaje(t)} %</span></div>
          <span className="uso-equipo" role="img" aria-label={`${t.partidas} batallas`}><i style={{ width: `${(t.partidas / top) * 100}%` }} /></span>
          <p className="cifra apagado">{veces(t.partidas, 'batalla', 'batallas')}: {t.victorias} V, {t.empates} E, {t.derrotas} D</p>
          <p className="ayuda">De media, {num(t.puntos / t.partidas, 1)} puntos, {num(t.bajas / t.partidas, 1)} bajas causadas y {num(t.bajasSufridas / t.partidas, 1)} sufridas.</p></div>
        <Boton chico onClick={() => ir(`crear/${id}`)}>Jugar</Boton></li> })}</ul></section>)
}
const contra = (f: Ficha) => (f.contra === 'ia' ? `IA ${f.nivelIA ? NIVELES[f.nivelIA].nombre : ''}` : f.contra === 'online' ? `${f.rival}, en línea` : `${f.rival}, en la misma mesa`)
/** Una batalla pasada, con su resumen al desplegarla. */
function Pasada({ f }: { f: Ficha }) {
  const ver = useEquipoVisto(), a = ver(f.equipo), b = ver(f.equipoRival), r = f.resumen, mision = misiones.criticas.find((m) => m.id === f.critica)?.nombre ?? f.critica, tactica = r && (misiones.tacticas.find((x) => x.id === r.tactica)?.nombre ?? r.tactica)
  return (
    <li><details className="pasada losa" data-r={f.resultado ?? 'en-curso'}><summary>
      <span className="batalla-sello">{f.estado === 'en-curso' ? 'A medias' : f.resultado ? SELLO[f.resultado] : 'Sin contar'}</span>
      <span className="pasada-caras"><Emblema familia={a.familia} carga={a.emblema} tam={40} /><strong className="cifra">{f.puntos} a {f.puntosRival}</strong><Emblema familia={b.familia} carga={b.emblema} tam={40} /></span>
      <span className="crece"><strong>{a.nombre} contra {b.nombre}</strong><small>{contra(f)}. {mision}. {new Date(f.iniciada).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })}</small></span></summary>
      <div className="pasada-dentro">
        {r ? <><table className="tabla-perfil"><thead><tr><th scope="col">Puntos</th><th scope="col">Tú</th><th scope="col">Rival</th></tr></thead><tbody>{['Crítica', 'Táctica', 'Bajas', 'Primaria'].map((n, i) => <tr key={n}><th scope="row">{n}{i === 1 && tactica && <small> ({tactica})</small>}</th><td className="cifra">{r.pv[0][i]}</td><td className="cifra">{r.pv[1][i]}</td></tr>)}<tr><th scope="row">Daño causado</th><td className="cifra">{r.dano[0]}</td><td className="cifra">{r.dano[1]}</td></tr><tr><th scope="row">Agentes en pie</th><td className="cifra">{r.pie[0]} de {r.de[0]}</td><td className="cifra">{r.pie[1]} de {r.de[1]}</td></tr></tbody></table>
          <p>{r.mejor ? <><strong>{r.mejor.nombre}</strong> fue tu mejor tirador, con {r.mejor.dano} de daño. </> : null}Tu comando hizo {veces(r.disparos, 'disparo', 'disparos')} y {veces(r.combates, 'combate', 'combates')}, y recorrió {num(r.pulgadas)}".{r.minutos ? ` Duró ${r.minutos} minutos.` : ''}</p></>
          : <p>{f.estado === 'en-curso' ? `Va por el punto ${f.turnos} de 4.` : `${veces(f.bajas, 'baja causada', 'bajas causadas')}, ${veces(f.bajasSufridas, 'sufrida', 'sufridas')} y ${veces(f.objetivos, 'punto', 'puntos')} por objetivos. Se jugó antes de que la app guardara el detalle.`}</p>}
        <Boton chico onClick={() => ir('batallas')}>Abrir, exportar o borrar en Batallas</Boton></div></details></li>)
}
function Historial({ fs }: { fs: Ficha[] }) {
  const ver = useEquipoVisto(), [modo, setModo] = useState(''), [res, setRes] = useState(''), [eq, setEq] = useState(''), [n, setN] = useState(15), equipos = [...new Set(fs.map((f) => f.equipo))]
  const xs = fs.filter((f) => (!modo || (modo.startsWith('ia-') ? f.nivelIA === (modo.slice(3) as Nivel) : f.contra === modo)) && (!res || (res === 'en-curso' ? f.estado === 'en-curso' : f.resultado === res)) && (!eq || f.equipo === eq)), pon = (f: (v: string) => void) => (e: React.ChangeEvent<HTMLSelectElement>) => { f(e.target.value); setN(15) }
  if (!fs.length) return <p className="nota">Todavía no hay batallas. La primera aparecerá aquí en cuanto acabe el despliegue.</p>
  return (
    <section className="pila"><div className="filtros-perfil">
      <label className="campo">Rival<select className="entrada" value={modo} onChange={pon(setModo)}><option value="">Todos</option>{ORDEN_NIVELES.map((k) => <option key={k} value={`ia-${k}`}>IA {NIVELES[k].nombre}</option>)}<option value="online">En línea</option><option value="persona">Misma mesa</option></select></label>
      <label className="campo">Resultado<select className="entrada" value={res} onChange={pon(setRes)}><option value="">Todos</option><option value="victoria">Victorias</option><option value="empate">Empates</option><option value="derrota">Derrotas</option><option value="en-curso">A medias</option></select></label>
      <label className="campo">Equipo<select className="entrada" value={eq} onChange={pon(setEq)}><option value="">Todos</option>{equipos.map((x) => <option key={x} value={x}>{ver(x).nombre}</option>)}</select></label></div>
      <p className="ayuda" role="status">{veces(xs.length, 'batalla', 'batallas')}</p>
      <ul className="pila">{xs.slice(0, n).map((f) => <Pasada key={f.clave} f={f} />)}</ul>
      {xs.length > n && <Boton onClick={() => setN(n + 30)}>Ver más ({xs.length - n})</Boton>}</section>)
}
function Listas({ uid }: { uid: string | null }) {
  const h = useHistorial(), ver = useEquipoVisto(), xs = h.listas.filter((l) => visible(l, uid))
  if (!xs.length) return <section className="losa pila"><p>Aún no has guardado ninguna lista. Al preparar un comando, pulsa «Guardar este comando como lista» y lo tendrás aquí.</p><div className="fila"><Boton tono="fuerte" onClick={() => ir('equipos')}>Ver equipos</Boton></div></section>
  return <ul className="ejercitos">{xs.map((l) => { const e = ver(l.equipo); return <li key={l.id} className="losa" style={estiloTema(e.familia)}><Emblema familia={e.familia} carga={e.emblema} tam={56} /><div className="crece pila"><h3>{l.nombre}</h3><p className="apagado">{e.nombre}. {veces(l.agentes.length, 'agente', 'agentes')} y {veces(l.objetos.length, 'objeto', 'objetos')} de equipo.{uid && l.dueno === null ? ' Solo en este dispositivo.' : ''}</p></div><span className="fila"><Boton chico tono="fuerte" onClick={() => ir(`crear/${l.equipo}`)}>Usar</Boton><BotonSeguro chico icono="basura" aria-label={`Borrar ${l.nombre}`} seguro="¿Borrar?" onConfirmar={() => borrarLista(l.id)}>{''}</BotonSeguro></span></li> })}</ul>
}
const GRAFICOS: [Calidad, string][] = [['auto', 'Automático'], ['ultra', 'Ultra AAA'], ['alta', 'Alto'], ['media', 'Equilibrado'], ['baja', 'Mesa'], ['plano', 'Plano']]
function Preferencias() {
  const a = useAjustes(), real = calidadReal(a.calidad)
  return (
    <div className="perfil-dos">
      <section className="losa pila"><h2>Gráficos</h2><div className="fila envuelve" role="radiogroup" aria-label="Calidad gráfica">{GRAFICOS.map(([id, t]) => <Boton key={id} chico role="radio" aria-checked={a.calidad === id} onClick={() => cambiarAjustes({ calidad: id })}>{t}</Boton>)}</div><p className="ayuda">Ahora se usa {GRAFICOS.find(([k]) => k === real)![1]}. Se recuerda aparte en el móvil y en el ordenador.</p>
        <Interruptor activo={a.visual.cine} onCambio={(v) => cambiarAjustes({ visual: { ...a.visual, cine: v } })} detalle="Se acerca a cada baja y vuelve sola">Cámara de cine</Interruptor>
        <Interruptor activo={a.dados === 'bandeja'} disabled={real === 'plano'} onCambio={(v) => cambiarAjustes({ dados: v ? 'bandeja' : 'rapidos' })} detalle="Un toque salta al resultado">Ver rodar los dados</Interruptor></section>
      <section className="losa pila"><h2>Partida</h2>
        <label className="campo">Rival de siempre<select className="entrada" value={a.nivelIA} onChange={(e) => cambiarAjustes({ nivelIA: e.target.value as Nivel })}>{ORDEN_NIVELES.map((k) => <option key={k} value={k}>{NIVELES[k].nombre}, {NIVELES[k].lema.toLowerCase()}</option>)}</select></label>
        <label className="campo">Ritmo de la IA<select className="entrada" value={a.ritmoIA} onChange={(e) => cambiarAjustes({ ritmoIA: e.target.value as typeof a.ritmoIA })}><option value="pausada">Pausado</option><option value="normal">Normal</option><option value="rapida">Rápido</option></select></label>
        <Interruptor activo={!a.silencio} onCambio={(v) => cambiarAjustes({ silencio: !v })}>Sonido</Interruptor>
        <Interruptor activo={a.distancia} onCambio={(v) => cambiarAjustes({ distancia: v })} detalle="Marcador, heridas y botones más grandes">Leer desde lejos</Interruptor></section>
    </div>)
}
/** Perfil del jugador: quién es, qué ha hecho y cómo le gusta jugar. Con o sin cuenta. */
export function Perfil({ vista }: { vista?: string }) {
  const c = useCuenta(), h = useHistorial(), ver = useEquipoVisto(), a = useAjustes(), fs = useMemo(() => h.fichas.filter((f) => visible(f, c.uid)).sort((x, y) => y.iniciada.localeCompare(x.iniciada)), [h.fichas, c.uid]), s = useMemo(() => hoja(fs), [fs])
  const dentro = c.tipo === 'dentro', favorito = s.facciones[0]?.[0], e = ver(dentro ? (c.perfil?.emblema ?? 'kasrkin') : (favorito ?? a.equipo ?? 'kasrkin')), v = PESTANAS.some(([k]) => k === vista) ? (vista as Pestana) : 'resumen', [emblemas, setEmblemas] = useState(false)
  return (
    <Escena arte="archivo" clase="perfil" estilo={estiloTema(e.familia)} titulo={<span className="titulo-equipo">{dentro ? <button type="button" className="emblema-boton" aria-expanded={emblemas} aria-label="Cambiar emblema" onClick={() => { sonar('pulsar'); setEmblemas(!emblemas) }}><Emblema familia={e.familia} carga={e.emblema} tam={84} /></button> : <Emblema familia={e.familia} carga={e.emblema} tam={84} />}{dentro ? (c.perfil?.alias ?? 'Tu perfil') : 'Tu perfil'}</span>}
      dato={s.total.partidas ? <>{favorito && <>Comandante de {ver(favorito).nombre}. </>}{veces(s.total.victorias, 'victoria', 'victorias')} en {veces(s.total.partidas, 'batalla', 'batallas')}.</> : 'Aquí se escribirá tu hoja de servicio.'} volver={{ a: '', texto: 'Portada' }} pie={<Lingote onClick={() => ir('jugar')}>Jugar</Lingote>}>
      {emblemas && <div className="losa emblemas" role="radiogroup" aria-label="Emblema">{catalogo.map((x) => <button key={x.id} type="button" role="radio" aria-checked={c.perfil?.emblema === x.id} aria-label={x.nombre} title={x.nombre} onClick={() => { sonar('seleccionar'); editarPerfil({ emblema: x.id }); setEmblemas(false) }}><Emblema familia={x.familia} carga={x.emblema} tam={44} /></button>)}</div>}
      {hayServidor() && <div className="losa fila entre envuelve estado-cuenta"><p className="crece" role="status">{dentro ? <><strong>{NUBE[c.nube.fase]}.</strong> {c.nube.pendientes ? `${veces(c.nube.pendientes, 'cambio', 'cambios')} por subir: se enviarán solos.` : 'Tus batallas y listas están a salvo en tu cuenta.'}</> : c.tipo === 'caducada' ? <><strong>La sesión ha caducado.</strong> Lo jugado sigue a salvo aquí y se subirá cuando vuelvas a entrar.</> : <><strong>Solo en este dispositivo.</strong> Con una cuenta no pierdes nada y lo tienes en todas partes.</>}</p><Boton chico tono={dentro ? undefined : 'fuerte'} onClick={() => ir('cuenta')}>{dentro ? 'Cuenta y sincronización' : 'Entrar o crear cuenta'}</Boton></div>}
      <div className="pestanas pestanas-perfil" role="tablist" aria-label="Secciones del perfil">{PESTANAS.map(([k, t]) => <button key={k} type="button" role="tab" id={`p-${k}`} aria-selected={v === k} aria-controls="perfil-panel" onClick={() => { sonar('pulsar'); ir(k === 'resumen' ? 'perfil' : `perfil/${k}`) }}>{t}</button>)}</div>
      <div id="perfil-panel" role="tabpanel" aria-labelledby={`p-${v}`} className="pila perfil-panel">{v === 'resumen' ? <Resumen h={s} /> : v === 'ejercitos' ? <Ejercitos h={s} /> : v === 'historial' ? <Historial fs={fs} /> : v === 'listas' ? <Listas uid={c.uid} /> : <Preferencias />}</div>
    </Escena>)
}
