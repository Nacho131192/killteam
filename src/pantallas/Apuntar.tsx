import { useEffect, useMemo, useState } from 'react'
import { armasLucha, calcularLucha, conRegla, foco, loVe, mejorasDe, prepararDisparo, pronosticar, sirve, vetoArma, vetoBlanco, visionDe } from '../motor/asalto'
import { azarFijo, compararBlancos, semillaDe, TIRADAS } from '../motor/comparar'
import { propiasDe } from '../motor/glosario'
import { interpretarReglas } from '../motor/reglasArma'
import { agenteDe, armasDe, enemigosEncima, nuevaLucha, nuevoDisparo, otro, paCombate, paDisparo, peorImpactar, unidad, vivas, type Partida, type Unidad } from '../motor/partida'
import { mejorMele } from '../ia/decidir'
import { esDeIA } from '../ia/piloto'
import { encadenar, hacer } from '../estado/partida'
import { indukzion } from '../motor/resolver'
import { sonar } from '../audio/sonido'
import type { Intencion } from '../tablero/intencion'
import { Armas, Boton, Contador, Interruptor } from '../ui/piezas'
import { Cara } from './Cara'
import { Cobertura, Reparto, VidaPrevista } from './Prevision'

const EXTRAS = ['Certera 1', 'Equilibrada', 'Incesante', 'Implacable', 'Severa', 'Desgarradora', 'Castigadora', 'Letal 5+', 'Penetración 1', 'Críticos de penetración 1', 'Saturación', 'Aturdidora']
type Apunta = Extract<Intencion, { t: 'apuntar' }>
type Traba = Extract<Intencion, { t: 'trabar' }>
export const apuntarVacio = (arma: string | null): Apunta => ({ t: 'apuntar', arma, blanco: null, cond: { cubierto: false, ofuscado: false, mejorada: false, mod: 0, defensa: 0 }, activas: {}, extras: [], manual: false })
export const trabarVacio = (): Traba => ({ t: 'trabar', blanco: null, armas: [null, null], apoyo: [0, 0], quita: {}, manual: false })

/** Panel de tiro: el arma y el blanco se eligen con el tablero a la vista, que muestra alcance, líneas y plantilla. */
export function PanelApuntar({ p, i, setI, elegida, onElegir }: { p: Partida; i: Apunta; setI: (i: Intencion) => void; elegida: string | null; onElegir: (id: string | null) => void }) {
  const yo = unidad(p, p.activa!.unidad), armas = armasDe(p, yo).filter((w) => w.tipo === 'distancia'), arma = armas.find((w) => w.id === i.arma) ?? null, [porDano, setPorDano] = useState(false)
  // El induktor no apunta a nadie: deja un marcador y su efecto sale de él.
  const induktor = !!arma && conRegla(arma, 'indukzion'), centro = arma ? foco(p, yo, arma) : undefined, estalla = centro !== undefined
  const blancos = useMemo(() => { const xs = arma && !induktor && !estalla ? compararBlancos(p, yo, arma) : []; return porDano ? [...xs].sort((a, b) => Number(!!a.no) - Number(!!b.no) || b.baja - a.baja || b.medio - a.medio) : xs }, [p, i.arma, porDano]), posibles = blancos.filter((x) => !x.no), tope = Math.max(0, ...posibles.map((x) => x.medio))
  useEffect(() => { if (!i.arma) { const w = armas.find((x) => !vetoArma(p, yo, x)); if (w) setI({ ...i, arma: w.id }) } }, [])
  // Tocar una ficha rival en el tablero la convierte en blanco.
  useEffect(() => {
    if (!arma || !elegida || estalla) return
    const u = unidad(p, elegida)
    if (u.lado !== yo.lado && !u.caida && i.blanco !== elegida) setI({ ...i, blanco: elegida, ...prepararDisparo(p, yo, arma, u), manual: i.manual })
  }, [elegida, i.arma])
  const obj = i.blanco && !induktor && !estalla ? unidad(p, i.blanco) : null
  const asalto = arma && obj ? nuevoDisparo(p, arma.id, obj.id, i) : null
  const pron = useMemo(() => (asalto ? pronosticar(p, asalto, TIRADAS, azarFijo(semillaDe(obj!.id))) : null), [p, i.arma, i.blanco, JSON.stringify([i.cond, i.activas, i.extras])])
  const reglas = interpretarReglas(arma?.reglas ?? []), no = arma && obj ? vetoBlanco(p, yo, arma, obj) : null, v = obj && visionDe(p, yo, obj)
  const mias = arma ? mejorasDe(p, yo, 'disparar').filter((m) => sirve(m, arma)) : [], suyas = obj ? mejorasDe(p, obj, 'defender') : [], cond = (c: Partial<Apunta['cond']>) => setI({ ...i, cond: { ...i.cond, ...c } })
  const elegirArma = (id: string) => { const w = armas.find((x) => x.id === id)!; setI({ ...i, arma: id, ...(obj ? prepararDisparo(p, yo, w, obj) : {}) }) }
  const abrir = () => {
    if (!asalto || !hacer({ t: 'accion', id: 'disparar', nombre: `Disparar con ${arma!.nombre}`, pa: paDisparo(p, yo, arma!) }, { mudo: true })) return
    hacer({ t: 'usarArma', unidad: yo.id, arma: arma!.id }, { agrupar: true, mudo: true })
    hacer({ t: 'asaltar', asalto }, { agrupar: true, mudo: true })
    setI(null)
  }
  const activos = [...mias.filter((m) => i.activas[m.id]), ...suyas.filter((m) => i.activas[`d-${m.id}`])].length + i.extras.length
  return (
    <div className="pila apuntar" data-guia="apuntar">
      <div className="fila entre envuelve"><h2>Apunta con {yo.nombre}</h2><Boton chico onClick={() => setI(null)}>Cancelar</Boton></div>
      <div className="apuntar-rejilla">
        <div className="vitela"><Armas armas={armas} propias={propiasDe(p.equipos[yo.lado], agenteDe(p, yo))} elegida={i.arma ?? undefined} penaliza={peorImpactar(p, yo)} desactivada={(w) => vetoArma(p, yo, w)} onElegir={(w) => elegirArma(w.id)} /></div>
        {estalla ? <section className="losa pila"><h3>Estalla sin apuntar</h3><p>No elige blanco: el primero es siempre {centro?.id === yo.id ? 'quien la lleva' : centro?.nombre ?? 'su Espectrocráneo'}, sin cobertura, y desde ahí el Área alcanza a todos los que tenga cerca, también a los tuyos.</p>
          <Boton tono="fuerte" icono="disparar" disabled={!centro || !!vetoArma(p, yo, arma!)} onClick={() => { const w = arma!; if (!hacer({ t: 'accion', id: 'disparar', nombre: `Estallar ${w.nombre}`, pa: paDisparo(p, yo, w) }, { mudo: true })) return; hacer({ t: 'usarArma', unidad: yo.id, arma: w.id }, { agrupar: true, mudo: true }); hacer({ t: 'asaltar', asalto: nuevoDisparo(p, w.id, centro!.id, { ...prepararDisparo(p, yo, w, centro!), manual: i.manual }) }, { agrupar: true, mudo: true }); setI(null) }}>Hacerla estallar</Boton></section> : induktor ? <section className="losa pila"><h3>Marcador de Indukzión</h3><p>No apunta a nadie. Colócalo donde lo vea o sobre terreno Aventajado que vea: gana 1 punto, más 1 por éxito hasta 3 de más, y todos los que estén a esas pulgadas o menos sufren 1D3, también los tuyos.</p>
          <Boton tono="fuerte" icono="disparar" disabled={!!vetoArma(p, yo, arma!)} onClick={() => { const w = arma!, pa = paDisparo(p, yo, w); if (p.modo === 'mesa' || !yo.pos) { encadenar(indukzion(p, w, null, pa)); setI(null) } else setI({ t: 'colocar', punto: null, que: { nombre: 'Marcador de Indukzión', tipo: 'indukzion', lado: yo.lado, radio: 0.4, max: null, desde: null, ayuda: 'Toca un punto que vea el Kobeteador.', pega: (q) => (loVe(p, yo, q) ? null : 'No lo ve desde donde está'), hace: (q) => indukzion(p, w, q, pa) } }) }}>{p.modo === 'mesa' ? 'Tirar el induktor' : 'Elegir dónde colocarlo'}</Boton></section> : <div className="pila">
          {posibles.length > 1 && <div className="fila entre envuelve"><span className="apagado">{posibles.length} blancos posibles</span><div className="fila" role="radiogroup" aria-label="Ordenar blancos"><Boton chico role="radio" aria-checked={!porDano} onClick={() => setPorDano(false)}>Cercanos</Boton><Boton chico role="radio" aria-checked={porDano} onClick={() => setPorDano(true)}>Más daño</Boton></div></div>}
          <div className="blancos" role="listbox" aria-label="Blancos">{blancos.map((x) => { const { u, no: veto, v: w } = x; return (
            <button key={u.id} type="button" role="option" aria-selected={i.blanco === u.id} className="blanco" data-no={veto ? true : undefined} onClick={() => { sonar('seleccionar'); onElegir(u.id) }}>
              <Cara p={p} u={u} tam={46} /><span className="crece"><strong>{u.nombre}</strong>{veto ? <><small className="cifra">{u.heridas} heridas{w ? `, ${w.distancia.toFixed(1).replace('.', ',')}"` : ''}</small><small>{veto}</small></> : <><VidaPrevista p={p} u={u} medio={x.medio} /><small className="cifra">{u.heridas} heridas, salv. {agenteDe(p, u).salv}+{w ? `, ${w.distancia.toFixed(1).replace('.', ',')}"` : ''}</small><Cobertura c={x} /></>}</span>
              {!veto && <span className="previsto cifra"><b>{x.medio.toFixed(1).replace('.', ',')}</b><small>daño</small><b data-alto={x.baja >= 0.5 || undefined}>{Math.round(x.baja * 100)} %</b><small>baja</small>{posibles.length > 1 && x.medio === tope && tope > 0 && <em>Más daño</em>}</span>}
            </button>) })}</div>
        </div>}
      </div>
      {obj && arma && <>
        {no && <p className="nota mal">{no}. Según el tablero no es un blanco válido; la mesa decide.</p>}
        <div className="condiciones-rapidas fila envuelve">
          <Boton chico aria-pressed={i.cond.cubierto} title={v?.motivos.join('. ')} onClick={() => cond({ cubierto: !i.cond.cubierto, ofuscado: i.cond.cubierto ? i.cond.ofuscado : false })}>A cubierto</Boton>
          <Boton chico aria-pressed={i.cond.ofuscado} title={v?.motivos.join('. ')} onClick={() => cond({ ofuscado: !i.cond.ofuscado })}>Ofuscado</Boton>
          {i.cond.cubierto && <Boton chico aria-pressed={!!i.cond.mejorada} onClick={() => cond({ mejorada: i.cond.mejorada ? false : 'extra' })}>Cobertura mejorada</Boton>}
          {mias.map((m) => <Boton key={m.id} chico aria-pressed={!!i.activas[m.id]} title={[m.efecto.reglas?.join(', '), m.efecto.condicion].filter(Boolean).join('. ')} onClick={() => setI({ ...i, activas: { ...i.activas, [m.id]: !i.activas[m.id] } })}>{m.nombre}</Boton>)}
          {suyas.map((m) => <Boton key={m.id} chico aria-pressed={!!i.activas[`d-${m.id}`]} title={`Defensa del blanco. ${m.efecto.condicion ?? ''}`} onClick={() => setI({ ...i, activas: { ...i.activas, [`d-${m.id}`]: !i.activas[`d-${m.id}`] } })}>{m.nombre}</Boton>)}
        </div>
        {v && v.motivos.length > 0 && <p className="ayuda">{v.motivos.join('. ')}.</p>}
        {pron && <section className="losa prevision"><div><h3>Qué puede pasar</h3><p>{obj.nombre} tiene {obj.heridas} {obj.heridas === 1 ? 'herida' : 'heridas'}. Las barras rojas lo incapacitan.</p></div><Reparto reparto={pron.reparto} heridas={obj.heridas} /></section>}
        <details><summary>Más ajustes{activos ? ` (${activos} reglas activas)` : ''}</summary><div className="pila">
          <div className="fila entre"><span>Modificar Impactar</span><Contador etiqueta="Penalización a Impactar" valor={i.cond.mod} min={-2} max={2} onCambio={(x) => cond({ mod: x })} /></div>
          <div className="fila entre"><span>Dados de defensa de más o de menos</span><Contador etiqueta="Dados de defensa" valor={i.cond.defensa} min={-3} max={3} onCambio={(x) => cond({ defensa: x })} /></div>
          <div className="fila envuelve">{EXTRAS.map((r) => <Boton key={r} chico aria-pressed={i.extras.includes(r)} onClick={() => setI({ ...i, extras: i.extras.includes(r) ? i.extras.filter((x) => x !== r) : [...i.extras, r] })}>{r}</Boton>)}</div>
        </div></details>
        <div className="fila entre envuelve disparar-pie">
          <div className="pronostico" title="Simulación de 400 tiradas con las condiciones marcadas. Solo orienta."><span><small>Daño medio</small><strong className="cifra">{pron ? pron.medio.toFixed(1).replace('.', ',') : '0'}</strong></span><span><small>Lo incapacita</small><strong className="cifra">{pron ? Math.round(pron.baja * 100) : 0} %</strong></span></div>
          <Interruptor activo={i.manual} onCambio={(manual) => setI({ ...i, manual })}>Mis dados</Interruptor>
          <Boton mudo tono="fuerte" icono="disparar" data-guia="disparar" onClick={abrir}>Disparar a {obj.nombre}</Boton>
        </div>
      </>}
      {!obj && !induktor && !estalla && <p className="ayuda">{reglas.area ? `Área ${reglas.area}": alcanza a todos los que estén cerca del blanco, también a los tuyos.` : reglas.rafaga ? `Ráfaga ${reglas.rafaga}": tras el primer blanco puedes elegir otros cercanos.` : 'Elige un blanco en la lista o tócalo en el tablero.'}</p>}
    </div>
  )
}

export function PanelTrabar({ p, i, setI, elegida, onElegir }: { p: Partida; i: Traba; setI: (i: Intencion) => void; elegida: string | null; onElegir: (id: string | null) => void }) {
  const yo = unidad(p, p.activa!.unidad), mesa = p.modo === 'mesa', rivales = mesa ? vivas(p, otro(yo.lado)) : (enemigosEncima(p, yo) ?? [])
  useEffect(() => { const id = rivales.find((u) => u.id === elegida)?.id ?? (rivales.length === 1 ? rivales[0].id : null); if (id && id !== i.blanco) setI({ ...i, blanco: id, armas: [i.armas[0], null] }) }, [elegida])
  const el = i.blanco ? unidad(p, i.blanco) : null, par: [Unidad, Unidad | null] = [yo, el], rivalIA = !!el && esDeIA(p, el.lado), lista = (n: 0 | 1) => (par[n] ? armasLucha(p, par[n]!) : [])
  const armas = [0, 1].map((n) => { const xs = lista(n as 0 | 1); return n && rivalIA ? mejorMele(p, el!)?.id ?? null : i.armas[n] ?? (xs.length === 1 ? xs[0].id : null) }) as [string | null, string | null], listo = el && armas[0] && armas[1]
  const asalto = listo ? nuevaLucha(p, el.id, { ...i, armas: armas as [string, string] }) : null
  const abrir = () => { if (!asalto || !hacer({ t: 'accion', id: 'combatir', nombre: `Combatir contra ${el!.nombre}`, pa: paCombate(p, yo) }, { mudo: true })) return; hacer({ t: 'asaltar', asalto }, { agrupar: true, mudo: true }); setI(null) }
  return (
    <div className="pila apuntar">
      <div className="fila entre envuelve"><h2>Combate de {yo.nombre}</h2><Boton chico onClick={() => setI(null)}>Cancelar</Boton></div>
      {!rivales.length && <p className="nota mal">No tiene ningún enemigo a 1" o menos.</p>}
      {rivales.length > 1 && <div className="blancos">{rivales.map((u) => <button key={u.id} type="button" className="blanco" aria-pressed={i.blanco === u.id} onClick={() => { sonar('seleccionar'); onElegir(u.id); setI({ ...i, blanco: u.id, armas: [i.armas[0], null] }) }}><Cara p={p} u={u} tam={46} /><span><strong>{u.nombre}</strong><small className="cifra">{u.heridas} heridas</small></span></button>)}</div>}
      {el && <div className="condiciones">{([0, 1] as const).map((n) => { const u = par[n]!, c = asalto && calcularLucha(p, asalto, n); return (
        <section key={n} className="losa pila"><div className="fila"><Cara p={p} u={u} tam={54} /><div><h3>{u.nombre}</h3><p className="apagado">{n ? (rivalIA ? 'La IA ha elegido su arma' : 'Contraataca') : 'Ataca'}{c ? `, impacta a ${c.impactar}+${c.ayuda ? ` con ${c.ayuda} de apoyo` : ''}` : ''}</p></div></div>
          <div className="vitela"><Armas armas={lista(n)} propias={propiasDe(p.equipos[u.lado], agenteDe(p, u))} elegida={armas[n] ?? undefined} penaliza={peorImpactar(p, u)} onElegir={n && rivalIA ? undefined : (w) => setI({ ...i, armas: n ? [armas[0], w.id] : [w.id, armas[1]] })} /></div>
          {mesa && <div className="fila entre"><span>Amigos en apoyo</span><Contador etiqueta={`Apoyos de ${u.nombre}`} valor={i.apoyo[n]} max={4} onCambio={(x) => setI({ ...i, apoyo: n ? [i.apoyo[0], x] : [x, i.apoyo[1]] })} /></div>}
          {c?.todas.map((m) => <Interruptor key={m.id} activo={c.on.includes(m)} onCambio={(x) => setI({ ...i, quita: { ...i.quita, [`${n}-${m.id}`]: !x } })} detalle={[m.efecto.reglas?.join(', '), m.efecto.condicion].filter(Boolean).join('. ')}>{m.nombre}</Interruptor>)}
        </section>) })}</div>}
      <div className="fila entre envuelve"><Interruptor activo={i.manual} onCambio={(manual) => setI({ ...i, manual })}>{p.ias ? 'Mis dados' : 'Tiramos nuestros propios dados'}</Interruptor><Boton mudo tono="fuerte" icono="combatir" disabled={!listo} onClick={abrir}>{!el ? 'Elige un enemigo' : !armas[0] ? 'Elige tu arma' : !armas[1] ? 'Elige el arma del rival' : 'Trabar combate'}</Boton></div>
    </div>
  )
}
