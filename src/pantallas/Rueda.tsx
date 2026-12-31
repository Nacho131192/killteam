import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { hacer } from '../estado/partida'
import { propiasDe } from '../motor/glosario'
import { activar, agenteDe, armasDe, basicas, costeBasica, enemigosEncima, lpaDe, movDe, paDe, penalizaImpactar, puede, unidad, type Partida, type Unidad } from '../motor/partida'
import { mando } from '../red/sesion'
import { sonar } from '../audio/sonido'
import type { Intencion } from '../tablero/intencion'
import { estiloTema } from '../ui/emblemas'
import { Icono, type NombreIcono } from '../ui/iconos'
import { Armas, Boton } from '../ui/piezas'
import { Atributos } from '../ui/Ficha'
import { apuntarVacio, trabarVacio } from './Apuntar'
import { Cara } from './Cara'
import { usarAccion } from './Muelle'
import { repartir } from './reparto'

interface Radio { id: string; nombre: string; icono: NombreIcono; nota?: string; no?: boolean; haz: () => void }
export interface Llamada { unidad: string; x: number; y: number }

/**
 * Rueda de mando: clic derecho, pulsación larga o la tecla Q sobre un agente. Junta lo que puede hacerse con él
 * ahora mismo y un vistazo a sus armas. Es un atajo: todo lo que ofrece está también en el panel de acciones.
 */
export function Rueda({ p, en, intencion, setIntencion, onCerrar, onElegir, onFicha }: { p: Partida; en: Llamada; intencion: Intencion; setIntencion: (i: Intencion) => void; onCerrar: () => void; onElegir: (id: string) => void; onFicha: (id: string) => void }) {
  const u = p.unidades.find((x) => x.id === en.unidad), r = useRef<HTMLDivElement>(null), [ver, setVer] = useState(false)
  useEffect(() => {
    const t = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onCerrar() } }
    addEventListener('keydown', t, true)
    return () => removeEventListener('keydown', t, true)
  }, [])
  useLayoutEffect(() => { r.current?.querySelector<HTMLButtonElement>('.rueda-radio:not(:disabled)')?.focus({ preventScroll: true }) }, [])
  // Si la mesa cambia bajo la rueda (juega la IA o el rival), se cierra: sus opciones ya no valen.
  const rev = useRef(p.rev)
  useEffect(() => { if (p.rev !== rev.current) onCerrar() }, [p.rev])
  if (!u || u.caida) return null
  const activa = p.activa ? unidad(p, p.activa.unidad) : null, mia = mando(u.lado), xs = radios()
  function radios(): Radio[] {
    const y = u!, ficha: Radio = { id: 'ficha', nombre: 'Ficha', icono: 'ojo', haz: () => onFicha(y.id) }
    if (p.fase !== 'tiroteo' || p.asalto) return [ficha]
    if (activa?.id === y.id && mia) return [
      ...basicas.filter((b) => b.id !== 'guardia' || p.cerrado).map((b) => { const x = puede(p, b.id); return { id: b.id, nombre: b.nombre, icono: b.id as NombreIcono, no: !x.ok, nota: x.ok ? `${costeBasica(p, y, b.id)} PA` : x.motivo, haz: () => usarAccion(p, b.id, intencion, setIntencion) } }).filter((x) => !x.no),
      { id: 'terminar', nombre: 'Terminar', icono: 'check', haz: () => { setIntencion(null); if (hacer({ t: 'terminarActivacion' }, { mudo: true })) sonar('fase') } }, ficha]
    if (activa && mando(activa.lado) && y.lado !== activa.lado) {
      const tira = puede(p, 'disparar'), pega = puede(p, 'combatir'), encima = !!enemigosEncima(p, activa)?.some((e) => e.id === y.id)
      return [{ id: 'disparar', nombre: 'Apuntarle', icono: 'disparar', no: !tira.ok, nota: tira.motivo, haz: () => { setIntencion(apuntarVacio(null)); onElegir(y.id) } }, ...(encima ? [{ id: 'combatir', nombre: 'Combatir', icono: 'combatir' as const, no: !pega.ok, nota: pega.motivo, haz: () => { setIntencion(trabarVacio()); onElegir(y.id) } }] : []),
        ...(activa.pos && y.pos ? [{ id: 'medir', nombre: 'Medir', icono: 'regla' as const, haz: () => setIntencion({ t: 'medir', pts: [activa.pos!, y.pos!] }) }] : []), ficha]
    }
    if (!activa && mia && y.lista && y.lado === p.turno && y.pos) return [{ id: 'trabar', nombre: 'Trabarse', icono: 'trabar', haz: () => { onElegir(y.id); hacer(activar(p, y, 'trabar')) } }, { id: 'ocultar', nombre: 'Ocultarse', icono: 'ocultar', haz: () => { onElegir(y.id); hacer(activar(p, y, 'ocultar')) } }, ficha]
    return [ficha]
  }
  const estrecha = innerWidth < 640, sitios = repartir(xs.length), m = 168, h = Math.max(...sitios.map(([, v]) => Math.abs(v)), 60) + 34, entre = (v: number, r: number, total: number) => (r * 2 > total ? total / 2 : Math.max(r, Math.min(total - r, v))), x = entre(en.x, m + 4, innerWidth), y = entre(en.y, h + 6, innerHeight), a = agenteDe(p, u)
  return (
    <div ref={r} className="rueda-fondo" style={estiloTema(p.equipos[u.lado].familia)} onPointerDown={(e) => { if (e.target === e.currentTarget) onCerrar() }} onContextMenu={(e) => { e.preventDefault(); onCerrar() }}>
      <div className="rueda-mando" role="menu" aria-label={`Órdenes para ${u.nombre}`} style={{ left: x, top: y, width: m * 2, height: h * 2 }}>
        <span className="rueda-disco" aria-hidden="true" />
        <button type="button" className="rueda-centro" aria-expanded={ver} aria-label={`Ver armas de ${u.nombre}`} onClick={() => { sonar('pulsar'); setVer(!ver) }}><Cara p={p} u={u} tam={62} /><small className="cifra">{p.activa?.unidad === u.id ? `${Math.max(0, paDe(p, u) - p.activa.pa)} PA` : `${u.heridas}/${a.heridas}`}</small></button>
        {xs.map((o, i) => { const [dx, dy] = sitios[i]; return <button key={o.id} type="button" role="menuitem" className="rueda-radio" disabled={o.no} title={o.nota} style={{ left: m + dx, top: h + dy, animationDelay: `${i * 18}ms` }} onClick={() => { sonar('seleccionar'); onCerrar(); o.haz() }}><Icono n={o.icono} tam={24} /><span>{o.nombre}</span></button> })}
      </div>
      {ver && <Vistazo p={p} u={u} izquierda={x > innerWidth / 2} estrecha={estrecha} onCerrar={() => setVer(false)} onFicha={() => { onCerrar(); onFicha(u.id) }} />}
    </div>
  )
}
/** Lo que se consulta en mitad de un turno: atributos, estado y armas con sus reglas explicadas al tocarlas. */
function Vistazo({ p, u, izquierda, estrecha, onCerrar, onFicha }: { p: Partida; u: Unidad; izquierda: boolean; estrecha: boolean; onCerrar: () => void; onFicha: () => void }) {
  const a = agenteDe(p, u)
  return (
    <section className="vistazo vitela" data-lado={estrecha ? 'abajo' : izquierda ? 'izquierda' : 'derecha'} aria-label={`Vistazo a ${u.nombre}`}>
      <div className="fila entre"><h3>{u.nombre}</h3><Boton chico icono="cerrar" aria-label="Cerrar" onClick={onCerrar} /></div>
      <Atributos a={a} lpa={lpaDe(p, u)} mov={movDe(p, u)} heridas={`${u.heridas}/${a.heridas}`} />
      <Armas armas={armasDe(p, u)} propias={propiasDe(p.equipos[u.lado], a)} penaliza={penalizaImpactar(p, u)} />
      <Boton chico icono="ojo" onClick={onFicha}>Ficha completa</Boton>
    </section>
  )
}
