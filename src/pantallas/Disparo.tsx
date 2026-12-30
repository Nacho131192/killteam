import { useState } from 'react'
import { calcularDisparo, prepararDisparo, secundarios, sinRepetir, vetoBlanco, type AsaltoDisparo, type Repeticiones } from '../motor/asalto'
import { contar, d6, resistir, tirar, tirarAtaque, type Dado as DadoT } from '../motor/dados'
import { interpretarReglas } from '../motor/reglasArma'
import { agenteDe, disco, otro, tieneRegla, type Partida, type Unidad } from '../motor/partida'
import { separacion } from '../motor/geometria'
import { hacer } from '../estado/partida'
import { mando } from '../red/sesion'
import { sonar } from '../audio/sonido'
import type { Lado } from '../tipos'
import { Boton, Contador, Dado, Dialogo } from '../ui/piezas'
import { Cara } from './Cara'

/** Repeticiones que permite el arma, más la de mando. Todo queda anotado en el asalto. */
export function Repetir({ dados, sel, rep, o, onDados, pm, onMando, limpiar }: { dados: DadoT[]; sel: number[]; rep: Repeticiones; o: { equilibradas: number; incesante: boolean; implacable: boolean }; onDados: (d: DadoT[], r: Repeticiones) => void; pm: number; onMando: () => boolean; limpiar: () => void }) {
  const repetir = (is: number[], r: Repeticiones) => { sonar('dados'); onDados(dados.map((d, i) => (is.includes(i) && d.valor !== null && !d.repetido ? { valor: d6(), repetido: true } : d)), r); limpiar() }
  const ok = sel.length > 0 && sel.every((i) => dados[i] && dados[i].valor !== null && !dados[i].repetido), iguales = ok && new Set(sel.map((i) => dados[i].valor)).size === 1
  return (
    <div className="fila envuelve">
      {o.implacable && <Boton chico mudo icono="dados" disabled={!ok || rep.usada} onClick={() => repetir(sel, { ...rep, usada: true })}>Implacable: repetir elegidos</Boton>}
      {o.incesante && !o.implacable && <Boton chico mudo icono="dados" disabled={!iguales || rep.usada} onClick={() => repetir(dados.flatMap((d, i) => (d.valor === dados[sel[0]].valor ? [i] : [])), { ...rep, usada: true })}>Incesante: repetir ese resultado</Boton>}
      {o.equilibradas > rep.sueltas && <Boton chico mudo icono="dados" disabled={!ok || sel.length !== 1} onClick={() => repetir(sel, { ...rep, sueltas: rep.sueltas + 1 })}>Repetir un dado</Boton>}
      <Boton chico mudo icono="dados" disabled={!ok || sel.length !== 1 || pm < 1} onClick={() => { if (onMando()) repetir(sel, rep) }}>Repetición de mando (1 PM)</Boton>
    </div>
  )
}
export function Tirada({ titulo, dados, objetivo, critico, n, onTirar, manual, onDados, sel, onSel, etiqueta, mia }: { titulo: string; dados: DadoT[] | null; objetivo: number; critico: number; n: number; onTirar?: () => void; manual: boolean; onDados: (d: DadoT[]) => void; sel: number[]; onSel: (i: number) => void; etiqueta: string; mia: boolean }) {
  return (
    <div className="tirada">
      <div className="fila entre envuelve"><h3>{titulo}</h3><span className="cifra apagado">{n} {n === 1 ? 'dado' : 'dados'}, éxito con {objetivo}+{critico < 6 ? `, crítico con ${critico}+` : ''}</span></div>
      {dados ? <div className="dados">{dados.map((d, i) => <Dado key={`${i}-${d.valor}-${d.repetido}`} dado={d} objetivo={objetivo} critico={critico} retraso={manual ? 0 : i * 60} elegido={sel.includes(i)} etiqueta={`${etiqueta} ${i + 1}`} onClick={d.valor === null || !mia ? undefined : () => { sonar('pulsar'); if (manual) onDados(dados.map((x, j) => (j === i ? { ...x, valor: ((x.valor ?? 0) % 6) + 1 } : x))); else onSel(i) }} />)}{!dados.length && <p className="apagado">Sin dados que tirar.</p>}</div>
        : onTirar && <Boton mudo tono="fuerte" icono="dados" disabled={!mia} onClick={onTirar}>{!mia ? 'Tira tu rival' : manual ? 'Anotar mis dados' : `Tirar ${n} ${n === 1 ? 'dado' : 'dados'}`}</Boton>}
      {dados && manual && mia && dados.length > 0 && <p className="ayuda">Toca cada dado hasta que muestre lo que ha salido en la mesa.</p>}
    </div>
  )
}
export const usarSeleccion = () => { const [sel, setSel] = useState<number[]>([]); return { sel, alternar: (i: number) => setSel((v) => (v.includes(i) ? v.filter((x) => x !== i) : [...v, i])), limpiar: () => setSel([]) } }
export const gastarMando = (l: Lado) => !!hacer({ t: 'ardid', lado: l, id: 'repeticion', pm: 1 }, { agrupar: true })
const g = { agrupar: true, mudo: true } as const

/** Resolución de un disparo. El estado vive en la partida: aquí solo se muestra y se proponen cambios. */
export function DialogoDisparo({ p, a }: { p: Partida; a: AsaltoDisparo }) {
  const c = calcularDisparo(p, a), { yo, arma, obj } = c, rival = otro(yo.lado), sA = usarSeleccion(), sD = usarSeleccion(), mia = mando(yo.lado), suya = obj ? mando(obj.lado) : true
  const cambiar = (x: Partial<AsaltoDisparo>) => hacer({ t: 'asalto', cambio: x }, g)
  const manual = () => 0.4
  const aplicar = () => {
    hacer({ t: 'nota', texto: `${yo.nombre} dispara a ${obj!.nombre} con ${arma.nombre}: ${contar(c.guardado!.exitos)}. Defensa: ${contar(c.exDef!)}`, lado: yo.lado, tipo: 'dados' }, g)
    const antes = !!obj!.fichas.veneno
    if (c.total) hacer({ t: 'dano', unidad: obj!.id, dano: c.total, fuente: arma.nombre }, { agrupar: true })
    if (c.guardado!.exitos.criticos && c.reglas.aturdidora && c.total < obj!.heridas) hacer({ t: 'efecto', unidad: obj!.id, efecto: { id: 'aturdido', nombre: 'Aturdido: −1 LPA', lpa: -1, caduca: 'activacion' } }, g)
    if (c.reglas.veneno && c.total && !antes && c.total < obj!.heridas && !tieneRegla(p, obj!.lado, /^asquerosamente resistente/)) hacer({ t: 'ficha', unidad: obj!.id, ficha: 'veneno', cambio: 1 }, g)
    if (c.reglas.devastadoraRadio && c.devasta && p.modo === 'tablero') for (const u of p.unidades) { const d = !u.caida && u.id !== obj!.id && disco(p, u); if (d && separacion(d, disco(p, obj!)!) <= c.reglas.devastadoraRadio) hacer({ t: 'dano', unidad: u.id, dano: c.devasta, fuente: 'Devastadora' }, { agrupar: true }) }
    const hechos = [...a.hechos, obj!.id], r = interpretarReglas(arma.reglas)
    if ((r.area || r.rafaga) && secundarios(p, { ...a, hechos }).length) cambiar({ hechos, blanco: null, ataque: null, defensa: null, resistencia: null, ajuste: 0, repA: sinRepetir(), repD: sinRepetir() })
    else acabar(hechos)
  }
  /** Sobrecalentamiento se tira una sola vez, al terminar la acción. */
  const acabar = (hechos = a.hechos) => {
    if (!c.reglas.sobrecalentamiento || a.calor) { hacer({ t: 'finAsalto' }, g); return }
    const valor = d6(), dano = valor < c.impactar ? valor * 2 : 0
    sonar('dados')
    cambiar({ hechos, blanco: null, ataque: null, defensa: null, calor: { valor, dano } })
    if (dano) hacer({ t: 'dano', unidad: yo.id, dano, fuente: 'sobrecalentamiento' }, { agrupar: true })
  }
  const seguir = (u: Unidad) => { sonar('seleccionar'); cambiar({ blanco: u.id, ...prepararDisparo(p, yo, arma, u, a) }) }
  const r = interpretarReglas(arma.reglas)
  return (
    <Dialogo titulo={`Dispara ${yo.nombre}`} fijo onCerrar={() => {}} guia="disparo">
      {obj ? (
        <div className="pila">
          <div className="enfrentados"><span className="fila"><Cara p={p} u={yo} tam={58} /><strong>{yo.nombre}</strong></span><span className="enfrentados-arma"><strong>{arma.nombre}</strong><small className="cifra">Daño {c.dano[0]}/{c.dano[1]}{arma.reglas.length ? `. ${arma.reglas.join(', ')}` : ''}</small></span><span className="fila"><strong>{obj.nombre}</strong><Cara p={p} u={obj} tam={58} /></span></div>
          <div className="cara-a-cara"><div className="pila">
          <Tirada titulo="Ataque" etiqueta="Ataque" mia={mia} dados={a.ataque} objetivo={c.impactar} critico={c.reglas.letal ?? 6} n={arma.ataques} manual={a.manual} onTirar={() => { sonar('disparar'); setTimeout(() => sonar('dados'), 200); cambiar({ ataque: a.manual ? tirarAtaque(arma.ataques, c.reglas, manual) : tirarAtaque(arma.ataques, c.reglas) }) }} onDados={(ataque) => cambiar({ ataque })} sel={sA.sel} onSel={(i) => !a.defensa && sA.alternar(i)} />
          {a.ataque && !a.defensa && !a.manual && mia && <><p className="ayuda">Toca los dados que quieras repetir.</p><Repetir dados={a.ataque} sel={sA.sel} rep={a.repA} limpiar={sA.limpiar} o={{ equilibradas: c.reglas.equilibrada ? 1 : 0, incesante: c.reglas.incesante, implacable: c.reglas.implacable }} pm={p.bandos[yo.lado].pm} onMando={() => gastarMando(yo.lado)} onDados={(ataque, repA) => cambiar({ ataque, repA })} /></>}
          {c.guardado && <p className="exitos">Guardas <strong>{contar(c.guardado.exitos)}</strong>.{c.guardado.notas.map((n) => <small key={n}>{n}</small>)}</p>}
          </div><div className="pila">
          {a.ataque && c.reserva && <>
            <Tirada titulo={`Defensa de ${obj.nombre}`} etiqueta="Defensa" mia={suya} dados={a.defensa} objetivo={c.od.salvacion} critico={c.od.critico ?? 6} n={c.nDef} manual={a.manual} onTirar={() => { sonar('dados'); cambiar({ defensa: a.manual ? tirar(c.nDef, manual) : tirar(c.nDef) }) }} onDados={(defensa) => cambiar({ defensa })} sel={sD.sel} onSel={(i) => !a.resistencia && sD.alternar(i)} />
            {(c.reserva.guardados > 0 || c.reserva.perfora > 0) && <p className="ayuda">{[c.reserva.guardados > 0 && `${c.reserva.guardados} por cobertura sin tirar`, c.reserva.perfora > 0 && `${c.reserva.perfora} menos por penetración`].filter(Boolean).join('; ')}.</p>}
            {a.defensa && !a.manual && !a.resistencia && c.nDef > 0 && suya && <Repetir dados={a.defensa} sel={sD.sel} rep={a.repD} limpiar={sD.limpiar} o={{ equilibradas: c.repDef, incesante: false, implacable: false }} pm={p.bandos[rival].pm} onMando={() => gastarMando(rival)} onDados={(defensa, repD) => cambiar({ defensa, repD })} />}
          </>}
          </div></div>
          {c.reparto && c.exDef && (
            <div className="vitela desenlace" aria-live="polite">
              <h3>{c.total ? `${c.total} de daño` : 'Aguanta el disparo'}</h3>
              <p>Ataque: {contar(c.guardado!.exitos)}. Defensa: {contar(c.exDef)}. Sin bloquear: {contar(c.reparto)}{c.devasta ? `, más ${c.devasta} por Devastadora` : ''}.</p>
              {c.modo && c.bruto > 0 && (a.resistencia ? <p>Resistencia: {a.resistencia.tiradas.map((t) => (t === null ? 'sin tirada' : t)).join(', ')}. Entran {a.resistencia.total} de {c.bruto}.</p> : c.faltaResistir && <Boton chico mudo icono="dados" disabled={!suya} onClick={() => { sonar('dados'); cambiar({ resistencia: resistir(c.porDado, c.modo ?? 'tirar') }) }}>{c.modo === 'seguro' ? 'Aplicar Robustez enfermiza' : suya ? 'Tirar resistencia' : 'Resiste tu rival'}</Boton>)}
              <div className="fila entre envuelve"><span>Corregir el daño</span><Contador etiqueta="Corrección de daño" valor={a.ajuste} min={-20} max={20} onCambio={(ajuste) => cambiar({ ajuste })} /></div>
              <Boton mudo tono={c.total ? 'peligro' : 'fuerte'} disabled={c.faltaResistir || !mia} onClick={aplicar}>{!mia ? 'Espera a tu rival' : c.total ? `Aplicar ${c.total} a ${obj.nombre}` : 'Continuar'}</Boton>
            </div>
          )}
        </div>
      ) : (
        <div className="pila">
          {a.calor ? <p className="nota mal">Sobrecalentamiento: ha salido {a.calor.valor}. {a.calor.dano ? `${yo.nombre} sufre ${a.calor.dano} de daño.` : 'El arma aguanta.'}</p>
            : <><p>{r.area ? `Área ${r.area}": hay que atacar a todos los agentes alcanzados, amigos incluidos.` : `Ráfaga ${r.rafaga}": elige a cuántos blancos más quieres atacar.`}</p><div className="blancos">{secundarios(p, a).map((u) => <button key={u.id} type="button" className="blanco" disabled={!mia} onClick={() => seguir(u)}><Cara p={p} u={u} tam={46} /><span><strong>{u.nombre}</strong><small className="cifra">{u.heridas} heridas, salv. {agenteDe(p, u).salv}+</small><small>{u.lado === yo.lado ? 'Es de los tuyos' : (!r.area && vetoBlanco(p, yo, arma, u)) || ''}</small></span></button>)}</div></>}
          <Boton tono="fuerte" disabled={!mia || (!!r.area && !a.calor && secundarios(p, a).length > 0 && p.modo === 'tablero')} onClick={() => acabar()}>{a.calor ? 'Cerrar' : r.area && secundarios(p, a).length > 0 && p.modo === 'tablero' ? 'Quedan agentes en el área' : 'Terminar disparo'}</Boton>
        </div>
      )}
    </Dialogo>
  )
}
