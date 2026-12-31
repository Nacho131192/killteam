import { useEffect, useRef, useState } from 'react'
import { calcularDisparo, prepararDisparo, secundarios, vetoBlanco, type AsaltoDisparo, type Repeticiones } from '../motor/asalto'
import { contar, d6, resistir, tirar, tirarAtaque, type Dado as DadoT } from '../motor/dados'
import { agenteDe, otro, type Partida, type Unidad } from '../motor/partida'
import { aplicarDisparo, terminarDisparo } from '../motor/resolver'
import { encadenar, hacer } from '../estado/partida'
import { esDeIA } from '../ia/piloto'
import { mando } from '../red/sesion'
import { sonar, sonarTirada } from '../audio/sonido'
import type { Lado } from '../tipos'
import { Bandeja, Recuento } from '../ui/Bandeja'
import { Boton, Contador, Dialogo } from '../ui/piezas'
import { Cara } from './Cara'
import { BotonesAsalto, debeAvisar, esperaA } from './Usos'

/** Repeticiones que permite el arma, más la de mando. Todo queda anotado en el asalto. */
export function Repetir({ dados, sel, rep, o, onDados, pm, onMando, limpiar }: { dados: DadoT[]; sel: number[]; rep: Repeticiones; o: { equilibradas: number; incesante: boolean; implacable: boolean; /** Puede repetirlo todo, pero entero */ entera?: boolean; /** Lo que le impide el rival */ no?: 'todo' | 'unos' | null }; onDados: (d: DadoT[], r: Repeticiones) => void; pm: number; onMando: () => boolean; limpiar: () => void }) {
  const repetir = (is: number[], r: Repeticiones) => { sonarTirada(); onDados(dados.map((d, i) => (is.includes(i) && d.valor !== null && !d.repetido ? { valor: d6(), repetido: true } : d)), r); limpiar() }
  const ok = sel.length > 0 && sel.every((i) => dados[i] && dados[i].valor !== null && !dados[i].repetido && !(o.no === 'unos' && dados[i].valor === 1)), iguales = ok && new Set(sel.map((i) => dados[i].valor)).size === 1
  if (o.no === 'todo') return <p className="nota">Una regla rival impide repetir dados en esta secuencia.</p>
  return (
    <div className="fila envuelve">
      {o.no === 'unos' && <p className="ayuda">Una regla rival impide repetir los dados que hayan sacado un 1.</p>}
      {o.entera && <Boton chico mudo icono="dados" disabled={rep.usada || dados.some((d) => d.repetido)} onClick={() => repetir(dados.map((_, i) => i), { ...rep, usada: true })}>Repetir la tirada entera</Boton>}
      {o.implacable && <Boton chico mudo icono="dados" disabled={!ok || rep.usada} onClick={() => repetir(sel, { ...rep, usada: true })}>Implacable: repetir elegidos</Boton>}
      {o.incesante && !o.implacable && <Boton chico mudo icono="dados" disabled={!iguales || rep.usada} onClick={() => repetir(dados.flatMap((d, i) => (d.valor === dados[sel[0]].valor ? [i] : [])), { ...rep, usada: true })}>Incesante: repetir ese resultado</Boton>}
      {o.equilibradas > rep.sueltas && <Boton chico mudo icono="dados" disabled={!ok || sel.length !== 1} onClick={() => repetir(sel, { ...rep, sueltas: rep.sueltas + 1 })}>Repetir un dado</Boton>}
      <Boton chico mudo icono="dados" disabled={!ok || sel.length !== 1 || pm < 1} onClick={() => { if (onMando()) repetir(sel, rep) }}>Repetición de mando (1 PM)</Boton>
    </div>
  )
}
export function Tirada({ titulo, dados, objetivo, critico, n, onTirar, manual, onDados, sel, onSel, etiqueta, mia, familia, onQuieta, puede = mia, espera = 'Tira tu rival', boton }: { /** Color de los dados */ familia: string; /** Avisa cuando los dados echan a rodar y cuando se paran */ onQuieta?: (si: boolean) => void; /** Quién puede lanzar estos dados, si no es su dueño */ puede?: boolean; espera?: string; boton?: string; titulo: string; dados: DadoT[] | null; objetivo: number; critico: number; n: number; onTirar?: () => void; manual: boolean; onDados: (d: DadoT[]) => void; sel: number[]; onSel: (i: number) => void; etiqueta: string; mia: boolean }) {
  // Solo ruedan los dados que se tiran a la vista; al recargar o entrar tarde aparecen ya colocados.
  const vacia = useRef(!dados)
  if (!dados) vacia.current = true
  const [quieta, setQuieta] = useState(!!dados)
  useEffect(() => { if (!dados) setQuieta(false) }, [!dados])
  return (
    <div className="tirada">
      <div className="fila entre envuelve"><h3>{titulo}</h3><span className="cifra apagado">{n} {n === 1 ? 'dado' : 'dados'}, éxito con {objetivo}+{critico < 6 ? `, crítico con ${critico}+` : ''}</span></div>
      {dados ? <>{dados.length ? <Bandeja dados={dados} objetivo={objetivo} critico={critico} familias={[familia]} sel={sel} etiquetas={dados.map((_, i) => `${etiqueta} ${i + 1}`)} animar={vacia.current && !manual} ordena={!manual} onQuieta={(si) => { setQuieta(si); onQuieta?.(si) }} onDado={!mia ? undefined : (i) => { sonar('pulsar'); if (manual) onDados(dados.map((x, j) => (j === i ? { ...x, valor: ((x.valor ?? 0) % 6) + 1 } : x))); else onSel(i) }} /> : <SinDados onQuieta={onQuieta} />}
        {quieta && dados.length > 0 && <Recuento dados={dados} objetivo={objetivo} critico={critico} />}</>
        : onTirar && <Boton mudo tono="fuerte" icono="dados" disabled={!puede} onClick={onTirar}>{!puede ? espera : boton ? boton : manual ? 'Anotar mis dados' : `Tirar ${n} ${n === 1 ? 'dado' : 'dados'}`}</Boton>}
      {dados && manual && mia && dados.length > 0 && <p className="ayuda">Toca cada dado hasta que muestre lo que ha salido en la mesa.</p>}
    </div>
  )
}
const SinDados = ({ onQuieta }: { onQuieta?: (si: boolean) => void }) => { useEffect(() => { onQuieta?.(true) }, []); return <p className="apagado">Sin dados que tirar.</p> }
/** Si ya se puede leer una tirada: falso mientras no hay dados o siguen rodando. */
export function usarCalma(hay: boolean) { const [q, setQ] = useState(hay); useEffect(() => { if (!hay) setQ(false) }, [hay]); return [hay && q, setQ] as const }
export const usarSeleccion = () => { const [sel, setSel] = useState<number[]>([]); return { sel, alternar: (i: number) => setSel((v) => (v.includes(i) ? v.filter((x) => x !== i) : [...v, i])), limpiar: () => setSel([]) } }
export const gastarMando = (l: Lado) => !!hacer({ t: 'ardid', lado: l, id: 'repeticion', pm: 1 }, { agrupar: true })
const g = { agrupar: true, mudo: true } as const

/** Resolución de un disparo. El estado vive en la partida: aquí solo se muestra y se proponen cambios. */
export function DialogoDisparo({ p, a }: { p: Partida; a: AsaltoDisparo }) {
  const c = calcularDisparo(p, a), { yo, arma, obj } = c, rival = otro(yo.lado), sA = usarSeleccion(), sD = usarSeleccion(), mia = mando(yo.lado), suya = obj ? mando(obj.lado) : true
  const cambiar = (x: Partial<AsaltoDisparo>) => hacer({ t: 'asalto', cambio: x }, g)
  const manual = () => 0.4, fam = (u: Unidad) => p.equipos[u.lado].familia, [vistoA, setVistoA] = usarCalma(!!a.ataque), [vistoD, setVistoD] = usarCalma(!!a.defensa)
  // Contra la IA, ella avisa cuando ha terminado de repetir sus dados; la persona marca el ritmo del resto.
  const iaAtaca = esDeIA(p, yo.lado), iaDefiende = !!obj && esDeIA(p, obj.lado), piensaA = iaAtaca && !a.listoA, piensaD = iaDefiende && !a.listoD
  const aplicar = () => encadenar(aplicarDisparo(p, a), { agrupar: true })
  const acabar = () => { if (!a.calor && c.reglas.sobrecalentamiento) sonar('dados'); encadenar(terminarDisparo(p, a), { agrupar: true }) }
  const seguir = (u: Unidad) => { sonar('seleccionar'); cambiar({ blanco: u.id, ...prepararDisparo(p, yo, arma, u, a) }) }
  const r = c.reglas, esperaDef = !!obj && esperaA(p, a, obj.lado, a.visto), avisa = !!obj && !a.ataque && debeAvisar(p, a, obj.lado, a.visto), esperaFin = !!obj && !!a.defensa && !iaDefiende && esperaA(p, a, obj.lado, a.listoD)
  return (
    <Dialogo titulo={`Dispara ${yo.nombre}`} fijo sigue={`${a.blanco}${!!a.ataque}${vistoA}${!!a.defensa}${vistoD}${!!a.resistencia}`} onCerrar={() => {}} guia="disparo">
      {obj ? (
        <div className="pila">
          <div className="enfrentados"><span className="fila"><Cara p={p} u={yo} tam={58} /><strong>{yo.nombre}</strong></span><span className="enfrentados-arma"><strong>{arma.nombre}</strong><small className="cifra">Daño {c.dano[0]}/{c.dano[1]}{arma.reglas.length ? `. ${arma.reglas.join(', ')}` : ''}</small></span><span className="fila"><strong>{obj.nombre}</strong><Cara p={p} u={obj} tam={58} /></span></div>
          <div className="cara-a-cara"><div className="pila">
          <Tirada titulo="Ataque" etiqueta="Ataque" mia={mia} familia={fam(yo)} onQuieta={setVistoA} puede={mia && !esperaDef} espera={iaAtaca ? 'La IA prepara el ataque…' : esperaDef ? 'Tu rival puede usar algo antes…' : undefined} dados={a.ataque} objetivo={c.impactar} critico={c.reglas.letal ?? 6} n={c.ataques} manual={a.manual} onTirar={() => { sonar('disparar'); setTimeout(sonarTirada, 200); cambiar({ ataque: a.manual ? tirarAtaque(c.ataques, c.reglas, manual) : tirarAtaque(c.ataques, c.reglas) }) }} onDados={(ataque) => cambiar({ ataque })} sel={sA.sel} onSel={(i) => !a.defensa && sA.alternar(i)} />
          {a.ataque && vistoA && !a.defensa && !a.manual && mia && <><p className="ayuda">Toca los dados que quieras repetir.</p><Repetir dados={a.ataque} sel={sA.sel} rep={a.repA} limpiar={sA.limpiar} o={{ equilibradas: (c.reglas.equilibrada ? 1 : 0) + c.repAta, incesante: c.reglas.incesante, implacable: c.reglas.implacable, entera: c.repTodo, no: c.sinRepetir }} pm={p.bandos[yo.lado].pm} onMando={() => gastarMando(yo.lado)} onDados={(ataque, repA) => cambiar({ ataque, repA })} /></>}
          {c.guardado && vistoA && <p className="exitos">Guardas <strong>{contar(c.guardado.exitos)}</strong>.{c.guardado.notas.map((n) => <small key={n}>{n}</small>)}</p>}
          </div><div className="pila">
          {a.ataque && vistoA && c.reserva && <>
            <Tirada titulo={`Defensa de ${obj.nombre}`} etiqueta="Defensa" familia={fam(obj)} onQuieta={setVistoD} mia={suya} puede={!piensaA && (suya || (iaDefiende && mia))} espera={iaAtaca ? 'La IA repasa sus dados…' : undefined} boton={iaDefiende ? `Tirar por la IA (${c.nDef})` : undefined} dados={a.defensa} objetivo={c.od.salvacion} critico={c.od.critico ?? 6} n={c.nDef} manual={a.manual && !iaDefiende} onTirar={() => { sonarTirada(); cambiar({ listoA: true, defensa: a.manual && !iaDefiende ? tirar(c.nDef, manual) : tirar(c.nDef) }) }} onDados={(defensa) => cambiar({ defensa })} sel={sD.sel} onSel={(i) => !a.resistencia && sD.alternar(i)} />
            {(c.reserva.guardados > 0 || c.reserva.perfora > 0) && <p className="ayuda">{[c.reserva.guardados > 0 && `${c.reserva.guardados} por cobertura sin tirar`, c.reserva.perfora > 0 && `${c.reserva.perfora} menos por penetración`].filter(Boolean).join('; ')}.</p>}
            {a.defensa && vistoD && !a.manual && !a.resistencia && c.nDef > 0 && suya && <Repetir dados={a.defensa} sel={sD.sel} rep={a.repD} limpiar={sD.limpiar} o={{ equilibradas: c.repDef, incesante: c.repIguales, implacable: false }} pm={p.bandos[rival].pm} onMando={() => gastarMando(rival)} onDados={(defensa, repD) => cambiar({ defensa, repD })} />}
          </>}
          </div></div>
          {(!a.ataque || vistoA) && (!a.defensa || vistoD) && <BotonesAsalto p={p} a={a} />}
          {avisa && <Boton mudo tono="fuerte" onClick={() => cambiar({ visto: true })}>Seguir sin usar nada más</Boton>}
          {!!a.defensa && vistoD && debeAvisar(p, a, obj.lado, a.listoD) && !iaAtaca && <Boton mudo tono="fuerte" onClick={() => cambiar({ listoD: true })}>No uso nada más</Boton>}
          {c.reparto && c.exDef && vistoA && vistoD && (
            <div className="vitela desenlace" aria-live="polite">
              <h3>{c.total ? `${c.total} de daño` : 'Aguanta el disparo'}</h3>
              <p>Ataque: {contar(c.guardado!.exitos)}. Defensa: {contar(c.exDef)}. Sin bloquear: {contar(c.reparto)}{c.devasta ? `, más ${c.devasta} por Devastadora` : ''}.</p>
              {c.modo && c.bruto > 0 && (a.resistencia ? <p>Resistencia: {a.resistencia.tiradas.map((t) => (t === null ? 'sin tirada' : t)).join(', ')}. Entran {a.resistencia.total} de {c.bruto}.</p> : c.faltaResistir && <Boton mudo tono="fuerte" icono="dados" disabled={!suya} onClick={() => { sonar('dados'); cambiar({ resistencia: resistir(c.porDado, c.modo ?? 'tirar') }) }}>{c.modo === 'seguro' ? 'Aplicar Robustez enfermiza' : suya ? 'Tirar resistencia' : iaDefiende ? 'La IA tira resistencia…' : 'Resiste tu rival'}</Boton>)}
              <div className="fila entre envuelve"><span>Corregir el daño</span><Contador etiqueta="Corrección de daño" valor={a.ajuste} min={-20} max={20} onCambio={(ajuste) => cambiar({ ajuste })} /></div>
              <Boton mudo tono={c.total ? 'peligro' : 'fuerte'} disabled={c.faltaResistir || piensaD || esperaFin || !(mia || (iaAtaca && suya))} onClick={aplicar}>{piensaD ? 'La IA repasa su defensa…' : esperaFin ? 'Tu rival puede usar algo…' : !(mia || (iaAtaca && suya)) ? 'Espera a tu rival' : iaAtaca && c.total ? `Encajar ${c.total} en ${obj.nombre}` : c.total ? `Aplicar ${c.total} a ${obj.nombre}` : 'Continuar'}</Boton>
            </div>
          )}
        </div>
      ) : (
        <div className="pila">
          {a.calor ? <p className="nota mal">Sobrecalentamiento: ha salido {a.calor.valor}. {a.calor.dano ? `${yo.nombre} sufre ${a.calor.dano} de daño.` : 'El arma aguanta.'}</p>
            : <><p>{r.area ? `Área ${r.area}": hay que atacar a todos los agentes alcanzados, amigos incluidos.` : `Ráfaga ${r.rafaga}": elige a cuántos blancos más quieres atacar.`}</p><div className="blancos">{secundarios(p, a).map((u) => <button key={u.id} type="button" className="blanco" disabled={!mia} onClick={() => seguir(u)}><Cara p={p} u={u} tam={46} /><span><strong>{u.nombre}</strong><small className="cifra">{u.heridas} heridas, salv. {agenteDe(p, u).salv}+</small><small>{u.lado === yo.lado ? 'Es de los tuyos' : (!r.area && vetoBlanco(p, yo, arma, u)) || ''}</small></span></button>)}</div></>}
          <Boton tono="fuerte" disabled={!mia || (!!r.area && !a.calor && secundarios(p, a).length > 0 && p.modo === 'tablero')} onClick={acabar}>{iaAtaca ? 'La IA termina el disparo…' : a.calor ? 'Cerrar' : r.area && secundarios(p, a).length > 0 && p.modo === 'tablero' ? 'Quedan agentes en el área' : 'Terminar disparo'}</Boton>
        </div>
      )}
    </Dialogo>
  )
}
