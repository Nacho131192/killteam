import { useEffect, useMemo, useRef, useState } from 'react'
import { catalogo, useEquipos } from '../estado/equipos'
import { calidadReal } from '../estado/ajustes'
import { ir } from '../estado/ruta'
import { alCambiarRetratos, tieneRetrato } from '../estado/retratos'
import { revisarSonidos, sonar } from '../audio/sonido'
import { leerParaComparar } from '../importador/navegador'
import { ASUNTOS, compararConPdf, revisarEquipo, type Asunto, type Gravedad, type Hallazgo } from '../motor/diagnostico'
import type { Equipo } from '../tipos'
import { Emblema, estiloTema } from '../ui/emblemas'
import { Escena } from '../ui/escena'
import { PruebaIA } from './PruebaIA'
import { Boton } from '../ui/piezas'

const NOMBRE: Record<Gravedad, [string, string]> = { grave: ['por corregir', 'por corregir'], aviso: ['aviso', 'avisos'], nota: ['detalle', 'detalles'] }
const ARTE = [...['estrategia', 'armeria', 'vox', 'archivo', 'ceniza'].map((x) => `lugar-${x}`), 'aro', 'hierro', 'lingote', 'marco', 'porton-izq', 'porton-der', 'vitela', ...['lodo', 'losa', 'placa'].flatMap((s) => [`suelo-${s}`, ...['t', 'n', 'o'].flatMap((k) => [`${k}-${s}`, `${k}-${s}-hd`])]), ...['sillar', 'chapa'].flatMap((s) => ['t', 'n', 'o'].map((k) => `${k}-${s}`))]
interface Prueba { nombre: string; ok: boolean; detalle: string }
/** Lo que la app necesita del navegador y del servidor. */
async function revisarRecursos(): Promise<Prueba[]> {
  const faltan = (await Promise.all(ARTE.map(async (n) => { try { const r = await fetch(`./arte/${n}.webp`, { method: 'HEAD' }); return r.ok && /image|octet/.test(r.headers.get('content-type') ?? 'image') ? null : n } catch { return n } }))).filter(Boolean), sonidos = await revisarSonidos()
  let guarda = false, base = false
  try { localStorage.setItem('hyc.prueba', '1'); localStorage.removeItem('hyc.prueba'); guarda = true } catch { /* sin permiso */ }
  try { base = await new Promise<boolean>((ok) => { const r = indexedDB.open('hyc-prueba'); r.onsuccess = () => { r.result.close(); indexedDB.deleteDatabase('hyc-prueba'); ok(true) }; r.onerror = () => ok(false) }) } catch { /* bloqueada */ }
  const nivel = calidadReal(), grafico = document.createElement('canvas').getContext('webgl2')
  grafico?.getExtension('WEBGL_lose_context')?.loseContext()
  return [
    { nombre: 'Texturas y arte', ok: !faltan.length, detalle: faltan.length ? `No responden: ${faltan.join(', ')}. Se ve el color liso.` : `${ARTE.length} imágenes en su sitio.` },
    { nombre: 'Efectos de sonido', ok: !sonidos.mal.length, detalle: sonidos.mal.length ? `Sin sonido: ${sonidos.mal.join(', ')}.` : `${sonidos.total} efectos con su receta o archivo.` },
    { nombre: 'Guardado de batallas', ok: guarda, detalle: guarda ? 'El navegador deja guardar.' : 'El navegador no deja guardar. Exporta tus batallas.' },
    { nombre: 'Equipos y retratos importados', ok: base, detalle: base ? 'La base de datos local responde.' : 'No se podrán conservar entre visitas.' },
    { nombre: 'Tablero 3D', ok: !!grafico, detalle: grafico ? `Disponible. Ahora se usa el modo ${{ ultra: 'Ultra', alta: 'Alto', media: 'Equilibrado', baja: 'Rendimiento', plano: 'Plano' }[nivel]}.` : 'Este dispositivo no lo admite: se usa la vista plana.' },
    { nombre: 'IA en segundo plano', ok: 'Worker' in window, detalle: 'Worker' in window ? 'Piensa en un hilo aparte.' : 'Piensa en el hilo principal: puede dar tirones.' },
  ]
}
const contar = (xs: Hallazgo[], g: Gravedad) => xs.filter((x) => x.gravedad === g).length
export function Diagnostico({ equipo }: { equipo?: string }) {
  const eqs = useEquipos(), [, repinta] = useState(0), [pruebas, setPruebas] = useState<Prueba[] | null>(null)
  useEffect(() => alCambiarRetratos(() => repinta((n) => n + 1)), [])
  useEffect(() => { let vivo = true; void revisarRecursos().then((x) => { if (vivo) setPruebas(x) }); return () => { vivo = false } }, [])
  const lista = [...eqs.values()].map((e) => ({ e, xs: revisarEquipo(e, (a) => tieneRetrato(e.id, a)) })).sort((a, b) => contar(b.xs, 'grave') - contar(a.xs, 'grave') || contar(b.xs, 'aviso') - contar(a.xs, 'aviso')), abierto = equipo && lista.find((x) => x.e.id === equipo)
  const graves = lista.reduce((s, x) => s + contar(x.xs, 'grave'), 0)
  if (abierto) return <DetalleRevision e={abierto.e} xs={abierto.xs} />
  return (
    <Escena arte="archivo" titulo="Revisión de datos" dato={`${graves ? `Hay ${graves} ${graves === 1 ? 'dato' : 'datos'} por corregir.` : 'No hay nada grave.'} Nada de lo que aparece aquí impide jugar: la app siempre tiene un plan de reserva.`} volver={{ a: 'equipos', texto: 'Equipos' }}>
      <section className="pila"><h2>Equipos</h2><ul className="lecturas">{lista.map(({ e, xs }) => <li key={e.id} style={estiloTema(e.familia)}><Emblema familia={e.familia} carga={e.emblema} tam={44} /><div className="crece"><strong>{e.nombre}</strong><p>{(['grave', 'aviso', 'nota'] as Gravedad[]).filter((g) => contar(xs, g)).map((g) => `${contar(xs, g)} ${NOMBRE[g][contar(xs, g) === 1 ? 0 : 1]}`).join(', ') || 'Todo en orden'}</p></div><Boton chico onClick={() => ir(`diagnostico/${e.id}`)}>Ver detalle</Boton></li>)}</ul>
        {eqs.size < catalogo.length && <p className="ayuda">Faltan por importar {catalogo.length - [...eqs.keys()].filter((id) => catalogo.some((c) => c.id === id)).length} de los {catalogo.length} equipos del catálogo. <a href="#/importar">Importar sus PDF</a></p>}</section>
      <section className="pila"><h2>La aplicación</h2>{pruebas ? <ul className="lecturas">{pruebas.map((x) => <li key={x.nombre} data-estado={x.ok ? 'ok' : 'mal'}><div className="crece"><strong>{x.nombre}</strong><p>{x.detalle}</p></div><span className="veredicto" data-ok={x.ok || undefined}>{x.ok ? 'Bien' : 'Con reservas'}</span></li>)}</ul> : <p className="nota" role="status">Comprobando archivos…</p>}</section>
      <PruebaIA />
    </Escena>
  )
}
function DetalleRevision({ e, xs }: { e: Equipo; xs: Hallazgo[] }) {
  const f = useRef<HTMLInputElement>(null), [pdf, setPdf] = useState<{ estado: 'leyendo' | 'hecho' | 'mal'; xs: Hallazgo[]; texto?: string } | null>(null)
  const grupos = useMemo(() => (Object.keys(ASUNTOS) as Asunto[]).map((a) => [a, xs.filter((x) => x.asunto === a)] as const).filter(([, v]) => v.length), [xs])
  const comparar = async (x?: File) => {
    if (!x) return
    setPdf({ estado: 'leyendo', xs: [] })
    try { const r = compararConPdf(e, await leerParaComparar(x)); setPdf({ estado: 'hecho', xs: r }); sonar(r.length ? 'pulsar' : 'guardar') } catch (z) { setPdf({ estado: 'mal', xs: [], texto: z instanceof Error ? z.message : 'No se ha podido leer.' }); sonar('error') }
  }
  const Lista = ({ v }: { v: Hallazgo[] }) => <ul className="hallazgos">{v.map((h, i) => <li key={i} data-gravedad={h.gravedad}><span className="veredicto">{{ grave: 'Por corregir', aviso: 'Aviso', nota: 'Detalle' }[h.gravedad]}</span><div><strong>{h.donde}</strong><p>{h.que}{h.entretanto && <span className="apagado"> {h.entretanto}</span>}</p></div></li>)}</ul>
  return (
    <Escena arte="archivo" estilo={estiloTema(e.familia)} titulo={<span className="titulo-equipo"><Emblema familia={e.familia} carga={e.emblema} tam={64} />{e.nombre}</span>} dato={xs.length ? 'Esto es lo que falta o no cuadra. Puedes jugar igualmente.' : 'Todas sus fichas, armas y ardides están completos.'} volver={{ a: 'diagnostico', texto: 'Todos los equipos' }} pie={<Boton onClick={() => ir(`equipos/${e.id}`)}>Abrir sus fichas</Boton>}>
      <section className="losa pila"><h2>Comparar con el PDF oficial</h2><p>Elige el PDF de {e.nombre} que tengas en tu dispositivo. Se lee aquí mismo y se compara cada cifra con la que usa la app.</p>
        <input ref={f} type="file" accept=".pdf,application/pdf" hidden onChange={(x) => { void comparar(x.target.files?.[0]); x.target.value = '' }} />
        <div className="fila envuelve"><Boton tono="fuerte" icono="importar" disabled={pdf?.estado === 'leyendo'} onClick={() => f.current?.click()}>{pdf?.estado === 'leyendo' ? 'Leyendo el PDF…' : 'Elegir PDF'}</Boton></div>
        {pdf?.estado === 'mal' && <p className="nota mal" role="alert">{pdf.texto}</p>}{pdf?.estado === 'hecho' && (pdf.xs.length ? <Lista v={pdf.xs} /> : <p className="nota bien" role="status">Coincide en todo: atributos, armas y reglas.</p>)}</section>
      {grupos.map(([a, v]) => <section key={a} className="pila"><h2>{ASUNTOS[a]}</h2>{a === 'retratos' ? <p>{v.length} de {e.agentes.length} agentes usan su busto dibujado: {v.map((h) => h.donde).join(', ')}. Para poner su retrato, <a href="#/importar">importa el PDF</a> o elige una foto tuya desde su ficha.</p> : <Lista v={v} />}</section>)}
    </Escena>
  )
}
