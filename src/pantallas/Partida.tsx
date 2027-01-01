import { useEffect, useMemo, useRef, useState } from 'react'
import misiones from '../data/misiones.json'
import type { Lado } from '../tipos'
import { calidadReal, cambiarAjustes, useAjustes } from '../estado/ajustes'
import { abandonar, archivar, descargar, deshacer, hacer, puedeDeshacer, rehacer, terminarInstruccion, usePartida } from '../estado/partida'
import { ir } from '../estado/ruta'
import { NIVELES } from '../ia/niveles'
import { cerrarSala, mando, miLado, useSesion } from '../red/sesion'
import { sonar } from '../audio/sonido'
import { puedeMirar } from '../motor/mirada'
import { normal } from '../motor/reglasArma'
import { radioPeana } from '../motor/geometria'
import { activar, agenteDe, armasDe, contagiado, escaneado, gradoBajas, lesionado, listas, lpaDe, marcador, movDe, otro, peorImpactar, unidad, type Partida, type Unidad } from '../motor/partida'
import type { Camara, Intencion } from '../tablero/intencion'
import { AvisoTablero, Tablero } from '../tablero/Tablero'
import { Emblema, estiloTema } from '../ui/emblemas'
import { Ficha } from '../ui/Ficha'
import { Icono, type NombreIcono } from '../ui/iconos'
import { Boton, BotonSeguro, Contador, Dialogo, Interruptor } from '../ui/piezas'
import { Cara } from './Cara'
import { DialogoCombate } from './Combate'
import { ReglasEquipo } from './DetalleEquipo'
import { DialogoDisparo } from './Disparo'
import { Final } from './Final'
import { compacto, useCompacto } from '../estado/pantalla'
import { Muelle, usarAccion } from './Muelle'
import { Rueda, type Llamada } from './Rueda'
import { Visor } from './Visor'
import { AvisoTurno, Telon } from './Telon'
import { FichasPropias, OfertaPendiente } from './Usos'
import { Compendio } from './Reglas'
import { BotonesResumen } from './Resumen'
import { IntercambioPaquetes } from './Sala'

const FASES: Record<Partida['fase'], string> = { despliegue: 'Despliegue', iniciativa: 'Iniciativa', gambitos: 'Gambitos', tiroteo: 'Tiroteo', puntuacion: 'Puntuación', fin: 'Final' }
export const ATAJOS: [string, string][] = [['R', 'Reposicionarse'], ['C', 'Correr'], ['G', 'Cargar'], ['B', 'Retroceder'], ['D', 'Disparar'], ['F', 'Combatir'], ['T', 'Activar trabado'], ['O', 'Activar oculto'], ['E', 'Terminar activación'], ['Tab', 'Siguiente agente listo'], ['Intro', 'Confirmar'], ['Esc', 'Cancelar o soltar'], ['Q', 'Rueda de mando'], ['Clic derecho', 'Rueda sobre un agente'], ['Ctrl+Z', 'Deshacer'], ['Ctrl+Y', 'Rehacer'], ['M', 'Medir'], ['1 a 4', 'Capas del tablero'], ['+ y −', 'Acercar y alejar'], ['Flechas', 'Mover la cámara'], ['P', 'Ver desde los ojos del agente'], ['V', 'Vista desde arriba'], ['N', 'Vista inclinada'], ['L', 'Registro'], ['H', 'Esta ayuda']]
const TECLA: Record<string, string> = { r: 'reposicionarse', c: 'correr', g: 'cargar', b: 'retroceder', d: 'disparar', f: 'combatir' }

export function PantallaPartida({ p, onAjustes, onTutorial }: { p: Partida; onAjustes: () => void; onTutorial: () => void }) {
  const historia = usePartida(), s = useSesion(), a = useAjustes(), calidad = calidadReal(a.calidad)
  const [elegida, setElegida] = useState<string | null>(null), [intencion, setIntencion] = useState<Intencion>(null), [pest, setPest] = useState<'mesa' | '0' | '1' | 'registro'>('mesa')
  const [ficha, setFicha] = useState<string | null>(null), [abierto, setAbierto] = useState<null | 'menu' | 'reglas' | 'equipo0' | 'equipo1' | 'atajos' | 'paquetes'>(null), [capasAbiertas, setCapasAbiertas] = useState(false), [registro, setRegistro] = useState(false), [plegados, setPlegados] = useState([false, false])
  const [rueda, setRueda] = useState<Llamada | null>(null)
  // Sin agente bajo el puntero, la rueda es la del que está activo.
  const llamar = (id: string | null, x: number, y: number) => { const u = id ?? p.activa?.unidad; if (!u || intencion?.t === 'editar' || p.fase === 'fin') return; sonar('pulsar'); setRueda({ unidad: u, x, y }) }
  const camara = useRef<Camara | null>(null), [cam3, setCam3] = useState<Camara | null>(null), sel = elegida ? p.unidades.find((u) => u.id === elegida) ?? null : null
  // Cualquier cambio de turno, de fase o de agente deja sin sentido lo que se estaba preparando.
  useEffect(() => { setIntencion((i) => (i?.t === 'medir' || i?.t === 'editar' ? i : null)) }, [p.activa?.unidad, p.fase, p.turno, !!p.asalto, p.id])
  // En pantallas compactas las acciones van en un cajón: se pliega solo cuando toca señalar en el tablero.
  const estrecha = useCompacto(), [cajon, setCajon] = useState(true), senala = !!intencion && ['mover', 'colocar', 'medir', 'editar'].includes(intencion.t)
  useEffect(() => { if (senala) setPest('mesa'); setCajon(!senala) }, [senala])
  useEffect(() => { setCajon(true) }, [p.fase, p.activa?.unidad])
  // Al mover en una pantalla pequeña, la cámara se acerca al agente para que el dedo acierte, y luego vuelve.
  const mueve = intencion?.t === 'mover', cerca = useRef(false)
  useEffect(() => {
    if (!estrecha) return
    if (mueve && p.activa) { const id = p.activa.unidad, t = setTimeout(() => { cerca.current = true; camara.current?.enfocar(id, 27) }, 120); return () => clearTimeout(t) }
    if (cerca.current) { cerca.current = false; const t = setTimeout(() => camara.current?.vista('inclinada'), 900); return () => clearTimeout(t) }
  }, [mueve, estrecha])
  // Punto de vista: se mira desde quien está elegido o activo. Al volver, la selección queda como estaba.
  const [pov, setPov] = useState<string | null>(null), antesPov = useRef<string | null>(null)
  const ojos = [sel, p.activa ? unidad(p, p.activa.unidad) : null].find((u) => puedeMirar(p, u)) ?? null, hayPov = calidad !== 'plano' && !!cam3?.puntoDeVista
  const entrar = () => { if (!ojos || !hayPov || intencion?.t === 'editar') return; antesPov.current = elegida; if (intencion && !['apuntar', 'trabar'].includes(intencion.t)) setIntencion(null); sonar('seleccionar'); setPest('mesa'); setRueda(null); setCajon(false); setPov(ojos.id) }
  const salirPov = () => { setPov(null); setCajon(true); if (intencion?.t !== 'apuntar') setElegida(antesPov.current) }
  useEffect(() => { if (!pov) return; const u = p.unidades.find((x) => x.id === pov); if (!puedeMirar(p, u) || p.fase === 'fin' || (intencion && !['apuntar', 'trabar'].includes(intencion.t))) setPov(null) }, [p, pov, intencion?.t])
  useEffect(() => { setPov(null) }, [p.id, calidad])
  const elegir = (id: string | null) => { const u = id && pov ? unidad(p, id) : null; if (u && u.lado === unidad(p, pov!).lado && puedeMirar(p, u)) setPov(u.id); setElegida(id) }
  const enfoque = a.seguir && p.activa ? p.activa.unidad : null
  const capasRef = useRef(a.capas)
  capasRef.current = a.capas
  const est = useRef({ p, elegida, intencion, abierto, ficha, llamar, pov, entrar, salirPov })
  est.current = { p, elegida, intencion, abierto, ficha, llamar, pov, entrar, salirPov }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const { p, elegida, intencion: i } = est.current, k = e.key, m = k.toLowerCase(), t = e.target as HTMLElement
      if (document.querySelector('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
      if ((e.ctrlKey || e.metaKey) && (m === 'z' || m === 'y')) { e.preventDefault(); setIntencion(null); if (m === 'y' || e.shiftKey) rehacer(); else deshacer(); return }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const u = elegida ? p.unidades.find((x) => x.id === elegida) : null, cam = camara.current
      if (m === 'p') { if (est.current.pov) est.current.salirPov(); else est.current.entrar(); return }
      if (est.current.pov) {
        // Dentro del visor, las teclas mueven la mirada; las de acción siguen valiendo.
        if (k === 'Escape') { est.current.salirPov(); return }
        if (k.startsWith('Arrow')) { e.preventDefault(); cam?.girarVista?.(k === 'ArrowLeft' ? 60 : k === 'ArrowRight' ? -60 : 0, k === 'ArrowUp' ? 36 : k === 'ArrowDown' ? -36 : 0); return }
        if (k === 'Tab' && (t === document.body || t.closest('.tablero-zona'))) { e.preventDefault(); dispatchEvent(new CustomEvent('visor-pasar', { detail: e.shiftKey ? -1 : 1 })); return }
        if (k === '+' || k === '=' || k === '-') { cam?.optica?.(k === '-' ? 0.8 : 1.25); return }
        if (m === 'v' || m === 'n') { est.current.salirPov(); return }
      }
      if (k === 'Escape') { if (i) setIntencion(null); else setElegida(null) }
      else if (k === 'Enter' && t.tagName !== 'BUTTON' && !t.closest('[data-unidad]')) document.querySelector<HTMLButtonElement>('.franja .fuerte, .muelle .disparar-pie .fuerte')?.click()
      else if (k === 'Tab' && p.fase === 'tiroteo' && !p.activa && !e.shiftKey && (t === document.body || t.closest('.tablero-zona'))) { const xs = listas(p, p.turno); if (xs.length) { e.preventDefault(); sonar('seleccionar'); setElegida(xs[(xs.findIndex((x) => x.id === elegida) + 1) % xs.length].id) } }
      else if (m === 'q' && !document.querySelector('.rueda-fondo')) { const x = u ?? (p.activa ? unidad(p, p.activa.unidad) : null), v = x?.pos && cam?.enPantalla(x.pos); if (x && v) est.current.llamar(x.id, v.x, v.y) }
      else if (TECLA[m]) usarAccion(p, TECLA[m], i, setIntencion)
      else if ((m === 't' || m === 'o') && u?.lista && !p.activa && p.fase === 'tiroteo') hacer(activar(p, u, m === 't' ? 'trabar' : 'ocultar'))
      else if (m === 'e' && p.activa && mando(unidad(p, p.activa.unidad).lado)) { setIntencion(null); hacer({ t: 'terminarActivacion' }) }
      else if (m === 'm' && p.modo === 'tablero') setIntencion(i?.t === 'medir' ? null : { t: 'medir', pts: [] })
      else if ('1234'.includes(m) && m) { const c = (['control', 'amenaza', 'alcance', 'rastro'] as const)[+m - 1]; cambiarAjustes({ capas: { ...capasRef.current, [c]: !capasRef.current[c] } }) }
      else if (k === '+' || k === '=') cam?.acercar(1.25)
      else if (k === '-') cam?.acercar(0.8)
      else if (k.startsWith('Arrow') && (t === document.body || t.closest('.tablero-zona'))) { e.preventDefault(); cam?.desplazar(k === 'ArrowLeft' ? -2 : k === 'ArrowRight' ? 2 : 0, k === 'ArrowUp' ? -2 : k === 'ArrowDown' ? 2 : 0) }
      else if (m === 'v') cam?.vista('cenital')
      else if (m === 'n') cam?.vista('inclinada')
      else if (m === 'l') setRegistro((x) => !x)
      else if (m === 'h') setAbierto('atajos')
    }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [])
  const [enMesa, setEnMesa] = useState(false)
  useEffect(() => { if (p.fase !== 'fin') setEnMesa(false) }, [p.fase, p.id])
  if (p.fase === 'fin' && !enMesa) return <Final p={p} onMesa={() => setEnMesa(true)} />
  const salir = () => { if (p.instruccion) terminarInstruccion(); ir('') }
  const alternar = (t: 'medir' | 'editar') => { setPest('mesa'); setIntencion(intencion?.t === t ? null : t === 'medir' ? { t, pts: [] } : { t, pieza: null }) }
  return (
    <main className="mesa" data-pest={pest} data-modo={p.modo} data-distancia={a.distancia || undefined} data-plegado0={plegados[0] || undefined} data-plegado1={plegados[1] || undefined}>
      <header className="marcador" data-guia="marcador">
        {([0, 1] as Lado[]).map((l) => { const b = p.bandos[l], m = marcador(p, l), e = p.equipos[l]; return (
          <div key={l} className="lado" data-lado={l} data-turno={(['gambitos', 'tiroteo'].includes(p.fase) && p.turno === l) || undefined} style={estiloTema(e.familia)}>
            <Emblema familia={e.familia} carga={e.emblema} tam={44} />
            <div className="lado-nombre"><strong>{b.nombre}</strong><small>{miLado() === l ? 'Tú' : miLado() !== null ? (s.tipo === 'jugando' ? (s.rival ? 'Conectado' : 'Sin señal') : p.ias?.[l] ? NIVELES[p.ias[l]!].lema : 'Rival') : p.iniciativa === l ? 'Tiene la iniciativa' : e.nombre}</small></div>
            <dl><div key={`v${m.total}`} className="late"><dt><abbr title="Puntos de victoria">PV</abbr></dt><dd className="cifra">{m.total}</dd></div><div key={`m${b.pm}`} className="late"><dt><abbr title="Puntos de mando">PM</abbr></dt><dd className="cifra">{b.pm}</dd></div></dl>
          </div>) })}
        <div className="centro"><h1 key={p.fase} className="late">{FASES[p.fase]}</h1><ol aria-label={`Punto de inflexión ${p.punto} de 4`}>{[1, 2, 3, 4].map((n) => <li key={n} data-pasado={n < p.punto || p.fase === 'fin' || undefined} data-actual={(n === p.punto && p.fase !== 'fin') || undefined} />)}</ol><small>Punto {p.punto} de 4</small></div>
      </header>
      <div className="util fila">
        <Boton chico icono="deshacer" data-guia="deshacer" disabled={!puedeDeshacer(historia)} onClick={() => { setIntencion(null); deshacer() }} mudo aria-label="Deshacer" title="Deshacer (Ctrl+Z)" />
        <Boton chico icono="rehacer" disabled={!historia.futuro.length} onClick={() => { setIntencion(null); rehacer() }} mudo aria-label="Rehacer" title="Rehacer (Ctrl+Y)" />
        {p.modo === 'tablero' && <>
          <Boton chico icono="regla" aria-pressed={intencion?.t === 'medir'} aria-label="Medir distancias" title="Medir (M)" onClick={() => alternar('medir')} />
          <Boton chico icono="ajustar" aria-pressed={intencion?.t === 'editar'} aria-label="Editar tablero" title="Editar tablero" onClick={() => alternar('editar')} />
          <Boton chico icono="capas" data-guia="capas" aria-expanded={capasAbiertas} aria-pressed={capasAbiertas} aria-label="Capas y cámara" title="Capas y cámara" onClick={() => setCapasAbiertas(!capasAbiertas)} />
        </>}
        <Boton chico icono="libro" aria-label="Consultar reglas" title="Consultar reglas" onClick={() => setAbierto('reglas')} />
        <Boton chico icono="registro" className="solo-ancho" aria-pressed={registro} aria-label="Registro" title="Registro (L)" onClick={() => setRegistro(!registro)} />
        <Boton chico icono="teclado" className="solo-ancho" aria-label="Atajos de teclado" title="Atajos (H)" onClick={() => setAbierto('atajos')} />
        <Boton chico icono="volumen" aria-label="Sonido y ajustes" title="Sonido y ajustes" onClick={onAjustes} />
        <Boton chico icono="menu" data-guia="menu" aria-label="Menú de la partida" title="Menú de la partida" onClick={() => setAbierto('menu')} />
        {s.tipo === 'jugando' && <span className="senal" data-fase={s.fase} role="status" title={`Sala ${s.codigo}`}>{s.fase === 'al-dia' ? `Sala ${s.codigo}` : s.fase === 'enviando' ? 'Enviando…' : s.fase === 'sin-conexion' ? 'Sin conexión, reintentando' : 'Sala cerrada'}</span>}
        {s.tipo === 'paquetes' && <Boton chico tono="fuerte" icono="exportar" onClick={() => setAbierto('paquetes')}>Pasar el turno</Boton>}
        {capasAbiertas && p.modo === 'tablero' && <div className="panel-capas losa" role="group" aria-label="Capas y cámara">
          {([['control', 'Zonas de control', '1" alrededor de cada agente'], ['amenaza', 'Amenaza de carga', 'Hasta dónde puede llegar cargando'], ['alcance', 'Campo de tiro', 'Lo que ve el arma al apuntar'], ['rastro', 'Último movimiento', 'Vector desde su origen']] as const).map(([k, t, d]) => <Interruptor key={k} activo={a.capas[k]} onCambio={(v) => cambiarAjustes({ capas: { ...a.capas, [k]: v } })} detalle={d}>{t}</Interruptor>)}
          <Interruptor activo={a.seguir} onCambio={(seguir) => cambiarAjustes({ seguir })} detalle="Centra la vista en quien se activa">Seguir la acción</Interruptor>
          <div className="fila envuelve"><Boton chico onClick={() => camara.current?.vista('inclinada')}>Inclinada</Boton><Boton chico onClick={() => camara.current?.vista('cenital')}>Desde arriba</Boton><Boton chico icono="girar" onClick={() => camara.current?.vista('girar')}>Girar</Boton></div>
        </div>}
      </div>
      {([0, 1] as Lado[]).map((l) => <Plantel key={l} p={p} l={l} plegado={plegados[l]} onPlegar={() => setPlegados((v) => v.map((x, i) => (i === l ? !x : x)))} elegida={elegida} onElegir={(id) => { elegir(id); if (compacto()) setPest('mesa') }} onFicha={setFicha} onEquipo={() => setAbierto(l ? 'equipo1' : 'equipo0')} />)}
      <div className="centro-mesa">
        {p.modo === 'tablero' ? <div className="tablero-zona" data-guia="tablero" data-pov={pov ? true : undefined} data-franja={senala || undefined}><Tablero p={p} elegida={elegida} onElegir={elegir} intencion={intencion} setIntencion={setIntencion} capas={a.capas} calidad={calidad} enfoque={enfoque} onMenu={llamar} onCamara={(c) => { camara.current = c; setCam3(c); if (import.meta.env.DEV) (window as unknown as { camara: Camara | null }).camara = c }} />
          <div className="tablero-zoom"><Boton chico icono="mas" aria-label="Acercar" onClick={() => camara.current?.acercar(1.35)} /><Boton chico icono="menos" aria-label="Alejar" onClick={() => camara.current?.acercar(0.74)} /><Boton chico icono="mapa" aria-label="Ver todo el tablero" onClick={() => camara.current?.vista('inclinada')} /></div>
          {hayPov && !pov && ojos && intencion?.t !== 'editar' && p.fase !== 'fin' && <Boton mudo icono="pov" className="boton-pov" data-guia="pov" title={`Ver lo que ve ${ojos.nombre} (P)`} onClick={entrar}>Ver por sus ojos</Boton>}
          {pov && hayPov && p.unidades.some((u) => u.id === pov) && <Visor p={p} quien={pov} arma={intencion?.t === 'apuntar' ? intencion.arma : null} elegido={intencion?.t === 'apuntar' ? intencion.blanco : elegida} camara={cam3} onSalir={salirPov} />}
          <Telon p={p} />
          <AvisoTablero p={p} intencion={intencion} setIntencion={setIntencion} /></div> : <Fisica p={p} />}
      </div>
      <section className="muelle" aria-label="Acciones" data-guia="muelle" data-plegado={(estrecha && !cajon) || undefined}>
        {estrecha && p.modo === 'tablero' && <button type="button" className="tirador" aria-expanded={cajon} onClick={() => { sonar('pulsar'); setCajon(!cajon) }}><i aria-hidden="true" /><span>{cajon ? 'Plegar acciones' : 'Ver acciones'}</span></button>}
        <div className="muelle-cuerpo">{p.fase === 'fin' ? <div className="fila entre envuelve"><h2>Así quedó el campo</h2><Boton tono="fuerte" onClick={() => setEnMesa(false)}>Volver al resultado</Boton></div> : <Muelle p={p} sel={sel} elegida={elegida} intencion={intencion} setIntencion={setIntencion} onFicha={setFicha} onElegir={elegir} />}</div></section>
      <Registro p={p} abierto={registro} /><AvisoTurno p={p} />
      <nav className="pestanas-mesa" aria-label="Vistas">{([['mesa', 'Mesa', 'mapa'], ['0', p.bandos[0].nombre, 'escudo'], ['1', p.bandos[1].nombre, 'escudo'], ['registro', 'Registro', 'registro']] as [typeof pest, string, NombreIcono][]).map(([id, t, i]) => <button key={id} type="button" aria-current={pest === id || undefined} onClick={() => { sonar('pulsar'); setPest(id) }}><Icono n={i} tam={20} /><span>{t}</span></button>)}</nav>
      {!!p.ofertas?.length && intencion?.t !== 'colocar' && <OfertaPendiente p={p} setIntencion={setIntencion} />}
      {rueda && !p.asalto && <Rueda key={`${rueda.unidad}${rueda.x}`} p={p} en={rueda} intencion={intencion} setIntencion={setIntencion} onCerrar={() => setRueda(null)} onElegir={elegir} onFicha={setFicha} />}
      {p.asalto?.tipo === 'disparo' && <DialogoDisparo p={p} a={p.asalto} />}
      {p.asalto?.tipo === 'lucha' && <DialogoCombate p={p} a={p.asalto} />}
      {ficha && !p.asalto && <FichaViva p={p} u={unidad(p, ficha)} onCerrar={() => setFicha(null)} onColocar={(u) => { setFicha(null); setPest('mesa'); setIntencion({ t: 'colocar', punto: null, que: { nombre: u.nombre, tipo: 'agente', lado: u.lado, radio: radioPeana(agenteDe(p, u).peana), max: null, desde: null, unidad: u.id, ayuda: 'Toca dónde vuelve a la mesa.' } }) }} />}
      {abierto === 'reglas' && <Dialogo titulo="Reglas en la mesa" onCerrar={() => setAbierto(null)}><Compendio /></Dialogo>}
      {(abierto === 'equipo0' || abierto === 'equipo1') && (() => { const l = abierto === 'equipo0' ? 0 : 1; return <Dialogo titulo={p.equipos[l].nombre} onCerrar={() => setAbierto(null)}><ReglasEquipo e={p.equipos[l]} /></Dialogo> })()}
      {abierto === 'atajos' && <Dialogo titulo="Atajos de teclado" estrecho onCerrar={() => setAbierto(null)}><dl className="atajos">{ATAJOS.map(([k, t]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{t}</dd></div>)}</dl></Dialogo>}
      {abierto === 'paquetes' && <Dialogo titulo="Pasar el turno" estrecho onCerrar={() => setAbierto(null)}><IntercambioPaquetes p={p} onHecho={() => setAbierto(null)} /></Dialogo>}
      {abierto === 'menu' && <Dialogo titulo={p.nombre} estrecho onCerrar={() => setAbierto(null)} guia="menu-abierto"><div className="pila">
        <p className="apagado">{p.instruccion ? 'Es una batalla de instrucción: no se guarda.' : s.tipo === 'jugando' ? `Partida online en la sala ${s.codigo}. Si cierras la página, al volver te reconectas solo.` : 'Se guarda sola en este navegador después de cada paso.'}</p>
        {!p.instruccion && <Boton icono="guardar" mudo onClick={() => { if (archivar(p)) setAbierto(null) }}>Archivar una copia</Boton>}
        <Boton icono="exportar" onClick={() => { descargar(p.nombre, p); sonar('guardar') }}>Exportar la batalla para seguirla en otro sitio</Boton>
        <div className="losa pila"><h3>Resumen y registro</h3><BotonesResumen p={p} /></div>
        <Boton icono="lupa" onClick={() => ir('diagnostico')}>Revisar los datos de los equipos</Boton>
        <Boton icono="ayuda" onClick={() => { setAbierto(null); onTutorial() }}>Tutorial</Boton>
        <Boton icono="atras" onClick={salir}>{p.instruccion ? 'Terminar la instrucción' : 'Salir a la portada'}</Boton>
        {s.tipo === 'jugando' && <BotonSeguro icono="cerrar" seguro="Sí, cerrar para los dos" onConfirmar={() => { void cerrarSala(); setAbierto(null) }}>Cerrar la sala y seguir en local</BotonSeguro>}
        {!p.instruccion && s.tipo !== 'jugando' && <BotonSeguro icono="basura" seguro="Sí, abandonar y borrar" onConfirmar={() => { abandonar(); ir('') }}>Abandonar la batalla</BotonSeguro>}
      </div></Dialogo>}
    </main>
  )
}

const GRUPOS: [string, string, string[]][] = [['todo', 'Todo', []], ['acciones', 'Acciones', ['activar', 'accion']], ['dados', 'Dados', ['dados']], ['dano', 'Daño', ['dano', 'baja', 'curar', 'ficha']], ['mando', 'Mando', ['mando']], ['puntos', 'Puntos', ['puntos', 'objetivo', 'fase']]]
function Registro({ p, abierto }: { p: Partida; abierto: boolean }) {
  const [g, setG] = useState('todo'), [lado, setLado] = useState<Lado | null>(null), [q, setQ] = useState('')
  const filas = useMemo(() => { const tipos = GRUPOS.find((x) => x[0] === g)![2], f = normal(q); return p.registro.filter((r) => (!tipos.length || tipos.includes(r.tipo)) && (lado === null || r.lado === lado) && (!f || normal(r.texto).includes(f))).reverse() }, [p.registro, g, lado, q])
  const puntos = [...new Set(filas.map((r) => r.punto))]
  return (
    <aside className="registro" data-abierto={abierto || undefined} aria-label="Registro de la batalla"><h2>Registro</h2>
      <div className="filtros-registro"><input className="entrada" type="search" aria-label="Buscar en el registro" placeholder="Buscar agente o suceso" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="fila envuelve">{GRUPOS.map(([id, t]) => <button key={id} type="button" className="ficha-filtro" aria-pressed={g === id} onClick={() => { sonar('pulsar'); setG(id) }}>{t}</button>)}</div>
        <div className="fila envuelve">{([0, 1] as Lado[]).map((l) => <button key={l} type="button" className="ficha-filtro" style={estiloTema(p.equipos[l].familia)} aria-pressed={lado === l} onClick={() => { sonar('pulsar'); setLado(lado === l ? null : l) }}>{p.bandos[l].nombre}</button>)}<span className="cifra apagado">{filas.length} de {p.registro.length}</span></div></div>
      {!filas.length && <p className="nota">Nada coincide con ese filtro.</p>}
      {puntos.map((n) => <section key={n}><h3>Punto {n}</h3><ol reversed>{filas.filter((r) => r.punto === n).map((r) => <li key={r.n} data-tipo={r.tipo} style={r.lado === null ? undefined : estiloTema(p.equipos[r.lado].familia)} data-lado={r.lado ?? undefined}>{r.texto}</li>)}</ol></section>)}
    </aside>
  )
}

function Plantel({ p, l, elegida, onElegir, onFicha, onEquipo, plegado, onPlegar }: { plegado: boolean; onPlegar: () => void; p: Partida; l: Lado; elegida: string | null; onElegir: (id: string) => void; onFicha: (id: string) => void; onEquipo: () => void }) {
  const us = p.unidades.filter((u) => u.lado === l), e = p.equipos[l], bajas = us.filter((u) => u.caida).length
  return (
    <aside className="plantel" data-lado={l} data-plegado={plegado || undefined} data-guia={`plantel${l}`} style={estiloTema(e.familia)} aria-label={`Comando de ${p.bandos[l].nombre}`}>
      <div className="fila entre plantel-cab"><h2>{e.nombre}</h2><span className="fila"><Boton chico icono="libro" aria-label={`Reglas de ${e.nombre}`} onClick={onEquipo} /><Boton chico icono={(l === 0) === plegado ? 'siguiente' : 'atras'} className="solo-ancho" aria-expanded={!plegado} aria-label={plegado ? `Desplegar ${e.nombre}` : `Plegar ${e.nombre}`} onClick={onPlegar} /></span></div>
      <ul>{us.map((u) => { const a = agenteDe(p, u); return (
        <li key={u.id} data-elegida={elegida === u.id || undefined} data-activa={p.activa?.unidad === u.id || undefined} data-caida={u.caida || undefined}>
          <button type="button" className="unidad" aria-pressed={elegida === u.id} onClick={() => { sonar('seleccionar'); onElegir(u.id) }}>
            <Cara p={p} u={u} tam={50} />
            <span className="unidad-datos"><strong>{u.nombre}</strong><span className="vida" role="img" aria-label={`${u.heridas} de ${a.heridas} heridas`} data-mal={lesionado(p, u) || undefined}><i style={{ width: `${(u.heridas / a.heridas) * 100}%` }} /></span><small className="cifra">{u.caida ? 'Incapacitado' : `${u.heridas}/${a.heridas}${u.reserva ? ', fuera de la mesa' : ''}`}{!u.caida && Object.entries(u.fichas).map(([k, n]) => <em key={k}>{k}{n > 1 ? ` ${n}` : ''}</em>)}{!u.caida && u.efectos.map((x) => <em key={x.id}>{x.lpa ? `${x.lpa > 0 ? '+' : '−'}1 LPA` : x.nombre}</em>)}</small></span>
          </button>
          <Boton chico icono="ojo" aria-label={`Ver ficha de ${u.nombre}`} onClick={() => onFicha(u.id)} />
        </li>) })}</ul>
      <p className="cifra apagado">{bajas} de {us.length} bajas. Grado {gradoBajas(p, otro(l))} para {p.bandos[otro(l)].nombre}</p>
    </aside>
  )
}
/** En mesa física no hay plano: solo se anota quién controla cada objetivo. */
function Fisica({ p }: { p: Partida }) {
  const mision = misiones.criticas.find((c) => c.id === p.critica)!
  return (
    <div className="fisica losa"><h2>{mision.nombre}</h2><p>{mision.texto}</p><p className="ayuda">Toca cada objetivo para apuntar quién lo controla.</p>
      <div className="fila envuelve">{p.objetivos.map((o, i) => <button key={o.id} type="button" className="objetivo-fisico" style={o.control === null ? undefined : estiloTema(p.equipos[o.control].familia)} data-control={o.control ?? undefined} onClick={() => { const c = o.control === null ? 0 : o.control === 0 ? 1 : null; hacer({ t: 'objetivo', id: o.id, cambio: { control: c } }) }}><span className="cifra">{i + 1}</span><small>{o.control === null ? 'Sin dueño' : p.bandos[o.control].nombre}</small></button>)}</div>
    </div>
  )
}
/** Ficha dentro de la partida, con sus heridas, fichas y efectos. */
function FichaViva({ p, u, onCerrar, onColocar }: { p: Partida; u: Unidad; onCerrar: () => void; onColocar: (u: Unidad) => void }) {
  const a = agenteDe(p, u), e = p.equipos[u.lado], [n, setN] = useState(1), armas = useMemo(() => armasDe(p, u), [p, u]), lpaMod = u.efectos.some((x) => x.id === 'lpa+') ? 1 : 0
  // Solo los equipos que cambian de forma en plena batalla tienen fichas que no se reclutan.
  const muta = e.agentes.some((x) => x.max === 0), otras = muta && (a.max === 0 || a.transforma) ? e.agentes.filter((x) => x.id !== a.id && (x.max === 0 || x.transforma)) : []
  const herir = (x: number) => hacer({ t: 'dano', unidad: u.id, dano: x, fuente: 'a mano' }), curar = (x: number, f = 'a mano') => hacer({ t: 'curar', unidad: u.id, heridas: x, fuente: f })
  return (
    <Dialogo titulo={u.nombre} onCerrar={onCerrar} guia="ficha">
      <div className="pila" style={estiloTema(e.familia)}>
        <div className="losa controles">
          <div className="fila envuelve" data-guia="heridas"><strong className="cifra vidas">{u.heridas}/{a.heridas}</strong><Contador etiqueta="Cantidad" valor={n} min={1} max={30} onCambio={setN} /><Boton mudo tono="peligro" icono="gota" disabled={u.caida} onClick={() => herir(n)}>Herir {n}</Boton><Boton mudo icono="corazon" disabled={u.heridas >= a.heridas} onClick={() => curar(n)}>Curar {n}</Boton></div>
          <div className="fila envuelve">
            {contagiado(p, u) && <p className="nota mal">Contagio: −2" de Movimiento e impacta 1 peor.</p>}{escaneado(p, u) && !u.fichas.escaneado && <p className="nota">Escaneado por un auspex rival: no puede estar ofuscado.</p>}
            <Boton chico mudo aria-pressed={u.orden === 'trabar'} onClick={() => hacer({ t: 'orden', unidad: u.id, orden: 'trabar' })}>Trabarse</Boton><Boton chico mudo aria-pressed={u.orden === 'ocultar'} onClick={() => hacer({ t: 'orden', unidad: u.id, orden: 'ocultar' })}>Ocultarse</Boton>
            <Boton chico mudo aria-pressed={!!u.fichas.veneno} onClick={() => hacer({ t: 'ficha', unidad: u.id, ficha: 'veneno', cambio: u.fichas.veneno ? -1 : 1 })}>Veneno</Boton>
            <Boton chico mudo aria-pressed={!!u.fichas.escaneado} onClick={() => hacer({ t: 'ficha', unidad: u.id, ficha: 'escaneado', cambio: u.fichas.escaneado ? -1 : 1 })}>Escaneado</Boton>
            <FichasPropias p={p} u={u} />
            <Boton chico mudo aria-pressed={!!lpaMod} onClick={() => hacer(lpaMod ? { t: 'quitarEfecto', unidad: u.id, id: 'lpa+' } : { t: 'efecto', unidad: u.id, efecto: { id: 'lpa+', nombre: '+1 LPA', lpa: 1, caduca: 'activacion' } })}>+1 LPA</Boton>
            <Boton chico mudo aria-pressed={u.efectos.some((x) => x.id === 'aturdido')} onClick={() => hacer(u.efectos.some((x) => x.id === 'aturdido') ? { t: 'quitarEfecto', unidad: u.id, id: 'aturdido' } : { t: 'efecto', unidad: u.id, efecto: { id: 'aturdido', nombre: '−1 LPA', lpa: -1, caduca: 'activacion' } })}>−1 LPA</Boton>
            {e.gambitos?.opciones.map((g) => { const id = `g-${g.id}`, si = u.efectos.some((x) => x.id === id); return <Boton key={id} chico mudo aria-pressed={si} title="Orden táctica: solo para este agente" onClick={() => hacer(si ? { t: 'quitarEfecto', unidad: u.id, id } : { t: 'efecto', unidad: u.id, efecto: { id, nombre: g.nombre, caduca: 'punto' } })}>{g.nombre}</Boton> })}
          </div>
        </div>
        {(otras.length > 0 || (p.modo === 'tablero' && p.fase !== 'despliegue' && !u.caida)) && <div className="losa pila">
          {otras.length > 0 && !u.caida && <div className="fila envuelve"><strong>Convertir en</strong>{otras.map((x) => <Boton key={x.id} chico onClick={() => hacer({ t: 'transformar', unidad: u.id, agente: x.id })}>{x.nombre}</Boton>)}</div>}
          {p.modo === 'tablero' && p.fase !== 'despliegue' && !u.caida && <div className="fila envuelve">{u.pos ? <Boton chico onClick={() => hacer({ t: 'reserva', unidad: u.id, si: true })}>Retirar de la mesa</Boton> : <Boton chico tono="fuerte" onClick={() => onColocar(u)}>Devolver a la mesa</Boton>}<span className="ayuda">Para reservas, túneles y saltos entre sombras.</span></div>}
        </div>}
        <Ficha equipo={e} agente={a} armas={armas} titulo={u.nombre === a.nombre ? undefined : `${u.nombre}, ${a.nombre.toLowerCase()}`} lpa={lpaDe(p, u)} mov={movDe(p, u)} heridas={`${u.heridas}/${a.heridas}`} penaliza={peorImpactar(p, u)} editable />
      </div>
    </Dialogo>
  )
}
