import { useMemo, useState } from 'react'
import type { Arma, Efecto } from '../tipos'
import { hacer } from '../estado/partida'
import { sonar } from '../audio/sonido'
import { ajustarImpactar, contar, contarDefensa, d6, danosPorDado, guardarAtaque, repartirDefensa, reservaDefensa, resistir, tirar, tirarAtaque, type Dado as DadoT, type OpcionesDefensa } from '../motor/dados'
import { interpretarReglas, normal, type Reglas } from '../motor/reglasArma'
import { evaluarVision, separacion, type Vision } from '../motor/geometria'
import { agenteDe, armasDe, clases, disco, objetosDisponibles, otro, penaliza, tieneRegla, unidad, vivas, type Partida, type Unidad } from '../motor/partida'
import { Medallon } from '../ui/Retrato'
import { Armas, Boton, Contador, Dado, Dialogo, Interruptor } from '../ui/piezas'

export interface Mejora { id: string; nombre: string; efecto: Efecto }
/** Reúne ardides en juego, gambitos y equipo que pueden afectar a una tirada. */
export function mejorasDe(p: Partida, u: Unidad, en: Efecto['en']): Mejora[] {
  const b = p.bandos[u.lado], e = p.equipos[u.lado], ms: Mejora[] = []
  const meter = (id: string, nombre: string, ef?: Efecto) => { if (ef && ef.en === en) ms.push({ id, nombre, efecto: ef }) }
  e.gambitos?.opciones.forEach((g) => { if (b.gambitos.includes(g.id) || u.efectos.some((x) => x.id === `g-${g.id}`)) meter(g.id, g.nombre, g.efecto) })
  e.ardides.forEach((a) => { if (b.ardides.includes(a.id)) meter(a.id, a.nombre, a.efecto) })
  objetosDisponibles(e).forEach((o) => { if (b.equipo.includes(o.id)) meter(o.id, o.nombre, o.efecto) })
  agenteDe(p, u).habilidades.forEach((h) => meter(h.nombre, h.nombre, h.efecto))
  return ms
}
export const sirve = (m: Mejora, a: Arma) => (!m.efecto.tipo || m.efecto.tipo === a.tipo) && (!m.efecto.arma || new RegExp(m.efecto.arma, 'i').test(normal(a.nombre)) || new RegExp(m.efecto.arma, 'i').test(a.nombre))

/** Repeticiones disponibles según las reglas del arma, más la de mando. */
export function useRepeticiones(dados: DadoT[], fijar: (d: DadoT[]) => void, o: { equilibradas: number; incesante: boolean; implacable: boolean; pm: number; onMando: () => void }) {
  const [sel, setSel] = useState<number[]>([]), [gastadas, setGastadas] = useState(0), [usada, setUsada] = useState(false)
  const repetir = (is: number[]) => { sonar('dados'); fijar(dados.map((d, i) => (is.includes(i) && d.valor !== null && !d.repetido ? { valor: d6(), repetido: true } : d))); setSel([]) }
  const ok = sel.length > 0 && sel.every((i) => dados[i] && dados[i].valor !== null && !dados[i].repetido)
  const iguales = ok && new Set(sel.map((i) => dados[i].valor)).size === 1
  return {
    sel, alternar: (i: number) => setSel((v) => (v.includes(i) ? v.filter((x) => x !== i) : [...v, i])), limpiar: () => { setSel([]); setGastadas(0); setUsada(false) },
    botones: (
      <div className="fila envuelve">
        {o.implacable && <Boton chico mudo icono="dados" disabled={!ok || usada} onClick={() => { repetir(sel); setUsada(true) }}>Implacable: repetir elegidos</Boton>}
        {o.incesante && !o.implacable && <Boton chico mudo icono="dados" disabled={!iguales || usada} onClick={() => { repetir(dados.flatMap((d, i) => (d.valor === dados[sel[0]].valor ? [i] : []))); setUsada(true) }}>Incesante: repetir ese resultado</Boton>}
        {o.equilibradas > gastadas && <Boton chico mudo icono="dados" disabled={!ok || sel.length !== 1} onClick={() => { repetir(sel); setGastadas(gastadas + 1) }}>Repetir un dado</Boton>}
        <Boton chico mudo icono="dados" disabled={!ok || sel.length !== 1 || o.pm < 1} onClick={() => { o.onMando(); repetir(sel) }}>Repetición de mando (1 PM)</Boton>
      </div>
    ),
  }
}
/** Dados con dos usos: tirar en pantalla o anotar los de la mesa tocándolos. */
export function Tirada({ titulo, dados, objetivo, critico, n, onTirar, manual, onDados, sel, onSel, etiqueta }: { titulo: string; dados: DadoT[] | null; objetivo: number; critico: number; n: number; onTirar: () => void; manual: boolean; onDados: (d: DadoT[]) => void; sel: number[]; onSel: (i: number) => void; etiqueta: string }) {
  return (
    <div className="tirada">
      <div className="fila entre envuelve"><h3>{titulo}</h3><span className="cifra apagado">{n} {n === 1 ? 'dado' : 'dados'}, éxito con {objetivo}+{critico < 6 ? `, crítico con ${critico}+` : ''}</span></div>
      {dados ? <div className="dados">{dados.map((d, i) => <Dado key={`${i}-${d.valor}-${d.repetido}`} dado={d} objetivo={objetivo} critico={critico} retraso={manual ? 0 : i * 60} elegido={sel.includes(i)} etiqueta={`${etiqueta} ${i + 1}`} onClick={d.valor === null ? undefined : () => { sonar('pulsar'); if (manual) onDados(dados.map((x, j) => (j === i ? { ...x, valor: ((x.valor ?? 0) % 6) + 1 } : x))); else onSel(i) }} />)}{!dados.length && <p className="apagado">Sin dados que tirar.</p>}</div>
        : <Boton mudo tono="fuerte" icono="dados" onClick={onTirar}>{manual ? 'Anotar mis dados' : `Tirar ${n} ${n === 1 ? 'dado' : 'dados'}`}</Boton>}
      {dados && manual && dados.length > 0 && <p className="ayuda">Toca cada dado hasta que muestre lo que ha salido en la mesa.</p>}
    </div>
  )
}
export const resistencia = (p: Partida, u: Unidad): 'tirar' | 'seguro' | null => (!tieneRegla(p, u.lado, /^asquerosamente resistente/) ? null : p.bandos[u.lado].ardides.includes('robustez-enfermiza') ? 'seguro' : 'tirar')
const reglasExtra = ['Certera 1', 'Equilibrada', 'Incesante', 'Implacable', 'Severa', 'Desgarradora', 'Castigadora', 'Letal 5+', 'Penetración 1', 'Críticos de penetración 1', 'Saturación', 'Aturdidora']

export function Disparo({ p, onCerrar, sugerido }: { p: Partida; onCerrar: () => void; sugerido: string | null }) {
  const [a] = useState(() => p.activa!), yo = unidad(p, a.unidad), ag = agenteDe(p, yo), mesa = p.modo === 'mesa'
  const [armaId, setArmaId] = useState<string | null>(null), [blanco, setBlanco] = useState<string | null>(null)
  const [paso, setPaso] = useState<'preparar' | 'tirar' | 'cadena'>('preparar'), [manual, setManual] = useState(false)
  const [v, setV] = useState({ cubierto: false, ofuscado: false, mejorada: false as false | 'extra' | 'critica', mod: 0, defensa: 0 })
  const [activas, setActivas] = useState<Record<string, boolean>>({}), [extras, setExtras] = useState<string[]>([])
  const [ataque, setAtaque] = useState<DadoT[] | null>(null), [defensa, setDefensa] = useState<DadoT[] | null>(null)
  const [hechos, setHechos] = useState<string[]>([]), [primario, setPrimario] = useState<{ id: string; cubierto: boolean; ofuscado: boolean } | null>(null)
  const [resuelto, setResuelto] = useState<ReturnType<typeof resistir> | null>(null), [ajuste, setAjuste] = useState(0), [calor, setCalor] = useState<string | null>(null)

  const armas = armasDe(p, yo).filter((w) => w.tipo === 'distancia'), arma = armas.find((w) => w.id === armaId) ?? null
  const vetada = (w: Arma) => {
    const r = interpretarReglas(w.reglas)
    if (yo.orden === 'ocultar' && !r.silenciosa) return 'Oculto: solo armas Silenciosas'
    if (r.limitada && (yo.usos[w.id] ?? 0) >= r.limitada) return 'Agotada'
    if (r.pesada && a.hechas.some((h) => ['reposicionarse', 'correr', 'retroceder', 'cargar'].includes(h) && normal(h) !== r.pesada)) return 'Pesada: ya se ha movido'
    return null
  }
  const dYo = disco(p, yo), rival = otro(yo.lado)
  const vision = (u: Unidad): Vision | null => { const d = disco(p, u); return mesa || !d || !dYo ? null : evaluarVision(dYo, d, p.terreno, clases, p.marcadores.filter((m) => m.tipo === 'humo')) }
  const base = useMemo(() => interpretarReglas(arma?.reglas ?? []), [arma])
  const validez = (u: Unidad): string | null => {
    const x = vision(u)
    if (!x) return null
    if (base.alcance && x.distancia > base.alcance) return `Fuera de alcance (${x.distancia.toFixed(1)}")`
    if (!x.visible) return 'No se le ve'
    if (u.orden === 'ocultar' && x.cubierto && !(base.buscadora === 'todo') && !x.altura) return 'Oculto y a cubierto'
    if (vivas(p, yo.lado).some((m) => m.id !== yo.id && separacion(disco(p, m)!, disco(p, u)!) <= 1)) return 'Tiene encima a un amigo tuyo'
    return null
  }
  const obj = blanco ? unidad(p, blanco) : null, agObj = obj && agenteDe(p, obj), vis = obj && vision(obj)
  const elegir = (id: string, deCadena = false) => {
    const u = unidad(p, id), x = vision(u), area = deCadena && base.area && primario
    setBlanco(id)
    setV({ cubierto: area ? primario!.cubierto : (x?.cubierto ?? false), ofuscado: area ? primario!.ofuscado : !!x?.ofuscado && !x.cubierto, mejorada: x?.altura && u.orden === 'ocultar' && x.cubierto ? 'extra' : false, mod: v.mod, defensa: 0 })
    setExtras(x?.altura && u.orden === 'trabar' ? ['Certera 1'] : [])
    // Las condiciones medibles se activan solas; el resto queda a tu criterio.
    const on: Record<string, boolean> = {}
    if (arma) for (const m of mejoras.filter((q) => sirve(q, arma))) {
      const c = normal(m.efecto.condicion ?? ''), dist = x?.distancia
      on[m.id] = !c || (dist !== undefined && ((/a 3" o menos/.test(c) && dist <= 3) || (/mas de 6"/.test(c) && dist > 6))) || (/movido mas de 3/.test(c) && a.movido <= 3 && !mesa) || (/sin cobertura/.test(c) && !!x && !x.cubierto)
    }
    const guardia = mejorasDe(p, u, 'defender')
    for (const m of guardia) on[`d-${m.id}`] = !m.efecto.condicion || (/a cubierto/.test(normal(m.efecto.condicion)) && !!x?.cubierto)
    setActivas(on); setAtaque(null); setDefensa(null); setResuelto(null); setAjuste(0); rep.limpiar(); repD.limpiar()
  }
  const mejoras = mejorasDe(p, yo, 'disparar'), mias = arma ? mejoras.filter((m) => sirve(m, arma)) : []
  const suyas = obj ? mejorasDe(p, obj, 'defender') : [], vigentes = suyas.filter((m) => activas[`d-${m.id}`])
  const reglas: Reglas = interpretarReglas([...(arma?.reglas ?? []), ...mias.filter((m) => activas[m.id]).flatMap((m) => m.efecto.reglas ?? []), ...extras])
  const granadero = arma && /^granada (de plaga|perforante)/.test(normal(arma.nombre)) && ag.habilidades.some((h) => /^granadero/.test(normal(h.nombre)))
  const envenenado = !!obj?.fichas.veneno, toxica = envenenado && (reglas.toxica || (!!granadero && /plaga/.test(normal(arma!.nombre))))
  const impactar = arma ? ajustarImpactar(arma.impactar, (penaliza(p, yo) ? 1 : 0) + v.mod - (granadero ? 1 : 0)) : 4
  const dano: [number, number] = arma ? [arma.dano[0] + (toxica ? 1 : 0), arma.dano[1] + (toxica ? 1 : 0)] : [0, 0]
  const rep = useRepeticiones(ataque ?? [], setAtaque, { equilibradas: reglas.equilibrada ? 1 : 0, incesante: reglas.incesante, implacable: reglas.implacable, pm: p.bandos[yo.lado].pm, onMando: () => hacer({ t: 'ardid', lado: yo.lado, id: 'repeticion', pm: 1 }, { agrupar: true }) })
  const repDef = vigentes.reduce((s, m) => s + (m.efecto.repetirDefensa ?? 0), 0)
  const repD = useRepeticiones(defensa ?? [], setDefensa, { equilibradas: repDef, incesante: false, implacable: false, pm: p.bandos[rival].pm, onMando: () => hacer({ t: 'ardid', lado: rival, id: 'repeticion', pm: 1 }, { agrupar: true }) })

  const guardado = ataque && guardarAtaque(ataque, impactar, reglas, v.ofuscado)
  const critDef = agObj?.habilidades.some((h) => /^fortaleza repugnante/.test(normal(h.nombre))) ? 5 : 6
  const camuflaje = !!agObj?.habilidades.some((h) => /^capa de camuflaje/.test(normal(h.nombre)))
  const od: OpcionesDefensa = { salvacion: agObj?.salv ?? 4, critico: critDef, cobertura: v.cubierto, mejorada: v.mejorada || (camuflaje && v.cubierto ? ('extra' as const) : false) }
  const reserva = guardado && reservaDefensa(camuflaje ? { ...reglas, saturacion: false } : reglas, guardado.exitos, od, 3 + v.defensa)
  const nDef = reserva ? Math.max(0, reserva.total - reserva.guardados) : 0
  const exDef = defensa && reserva ? contarDefensa(defensa, od, reserva) : null
  const reparto = guardado && exDef ? repartirDefensa(guardado.exitos, exDef, dano) : null
  const modo = obj ? resistencia(p, obj) : null, aguante = vigentes.reduce((s, m) => s + (m.efecto.aguante ?? 0), 0)
  const devasta = guardado && reglas.devastadora ? guardado.exitos.criticos * reglas.devastadora : 0
  const porDado = reparto ? (() => { const xs = danosPorDado(reparto, dano); if (aguante) { const i = xs.findIndex((n, k) => k >= reparto.criticos && n >= 3); if (i >= 0) xs[i] -= aguante } return xs })() : []
  const bruto = porDado.reduce((s, x) => s + x, 0), neto = resuelto ? resuelto.total : bruto, total = Math.max(0, neto + devasta + ajuste)

  const empezar = () => {
    if (!hechos.length) { hacer({ t: 'accion', id: 'disparar', nombre: `Disparar con ${arma!.nombre}`, pa: 1 }, { mudo: true }); hacer({ t: 'usarArma', unidad: yo.id, arma: arma!.id }, { agrupar: true, mudo: true }) }
    setPrimario((x) => x ?? { id: obj!.id, cubierto: v.cubierto, ofuscado: v.ofuscado })
    sonar('disparar')
    setPaso('tirar')
  }
  const tirarAt = () => { sonar('dados'); setAtaque(manual ? tirarAtaque(arma!.ataques, reglas, () => 0.4) : tirarAtaque(arma!.ataques, reglas)) }
  const tirarDef = () => { sonar('dados'); setDefensa(manual ? tirar(nDef, () => 0.4) : tirar(nDef)) }
  const resistirYa = () => { sonar('dados'); setResuelto(resistir(porDado, modo ?? 'tirar')) }
  const aplicarTodo = () => {
    const g = { agrupar: true } as const, txt = `${yo.nombre} dispara a ${obj!.nombre} con ${arma!.nombre}: ${contar(guardado!.exitos)}. Defensa: ${contar(exDef!)}`
    hacer({ t: 'nota', texto: txt, lado: yo.lado, tipo: 'dados' }, { ...g, mudo: true })
    if (total) hacer({ t: 'dano', unidad: obj!.id, dano: total, fuente: arma!.nombre }, g)
    if (guardado!.exitos.criticos && reglas.aturdidora) hacer({ t: 'efecto', unidad: obj!.id, efecto: { id: 'aturdido', nombre: 'Aturdido: −1 LPA', lpa: -1, caduca: 'activacion' } }, { ...g, mudo: true })
    if (reglas.veneno && total && !envenenado && !tieneRegla(p, obj!.lado, /^asquerosamente resistente/)) hacer({ t: 'ficha', unidad: obj!.id, ficha: 'veneno', cambio: 1 }, { ...g, mudo: true })
    if (reglas.devastadoraRadio && devasta && !mesa) for (const u of p.unidades) if (!u.caida && u.id !== obj!.id && separacion(disco(p, u)!, disco(p, obj!)!) <= reglas.devastadoraRadio) hacer({ t: 'dano', unidad: u.id, dano: devasta, fuente: 'Devastadora' }, g)
    setHechos([...hechos, obj!.id])
    setBlanco(null); setAtaque(null); setDefensa(null)
    if (base.area || base.rafaga) setPaso('cadena')
    else acabar()
  }
  /** Sobrecalentamiento se tira una sola vez, al terminar la acción. */
  const acabar = () => {
    if (!reglas.sobrecalentamiento || calor) { onCerrar(); return }
    const t = d6()
    sonar('dados')
    if (t < impactar) { hacer({ t: 'dano', unidad: yo.id, dano: t * 2, fuente: 'sobrecalentamiento' }, { agrupar: true }); setCalor(`Sobrecalentamiento: ha salido ${t}. ${yo.nombre} sufre ${t * 2} de daño.`) } else setCalor(`Sobrecalentamiento: ha salido ${t}. El arma aguanta.`)
    setPaso('cadena')
  }
  const primPos = primario && disco(p, unidad(p, primario.id))
  const secundarios = (base.area ? p.unidades : p.unidades.filter((u) => u.lado === rival)).filter((u) => !u.caida && u.id !== yo.id && !hechos.includes(u.id) && (mesa || (primPos && separacion(primPos, disco(p, u)!) <= (base.area ?? base.rafaga ?? 0) && (base.area ? true : !validez(u)))))
  const Blanco = ({ u, cadena }: { u: Unidad; cadena?: boolean }) => { const no = cadena && base.area ? null : validez(u), x = vision(u), g = agenteDe(p, u); return (
    <button type="button" className="blanco" aria-pressed={blanco === u.id} data-no={no ? true : undefined} onClick={() => { sonar('seleccionar'); elegir(u.id, cadena); if (cadena) setPaso('preparar') }}>
      <Medallon equipo={p.equipos[u.lado].id} agente={g.id} familia={p.equipos[u.lado].familia} cabeza={g.cabeza} semilla={+u.id.split('-')[1]} orden={u.orden} tam={54} />
      <span><strong>{u.nombre}</strong><small className="cifra">{u.heridas} heridas, salv. {g.salv}+{x ? `, a ${x.distancia.toFixed(1)}"` : ''}</small><small>{no ?? ([x?.cubierto && 'a cubierto', x?.ofuscado && !x.cubierto && 'ofuscado', u.orden === 'ocultar' && 'oculto'].filter(Boolean).join(', ') || (mesa ? '' : 'A tiro limpio'))}</small></span>
    </button>) }

  return (
    <Dialogo titulo={`Dispara ${yo.nombre}`} onCerrar={() => (paso === 'preparar' && !hechos.length ? onCerrar() : paso === 'cadena' ? acabar() : undefined)} guia="disparo">
      {paso === 'preparar' && (
        <div className="pila">
          {!hechos.length && <div className="vitela"><Armas armas={armas} elegida={armaId ?? undefined} penaliza={penaliza(p, yo)} desactivada={vetada} onElegir={(w) => { setArmaId(w.id); setBlanco(null) }} /></div>}
          {arma && !hechos.length && <><h3>Blanco</h3><div className="blancos">{vivas(p, rival).sort((x, y) => Number(!!validez(x)) - Number(!!validez(y)) || Number(y.id === sugerido) - Number(x.id === sugerido)).map((u) => <Blanco key={u.id} u={u} />)}</div></>}
          {obj && arma && (
            <div className="condiciones">
              <section className="losa pila"><h3>Situación</h3>
                {validez(obj) && !hechos.length && <p className="nota mal">{validez(obj)}. Según el plano no es un blanco válido; en la mesa decidís vosotros.</p>}
                {vis?.motivos.map((m) => <p key={m} className="ayuda">{m}</p>)}
                <Interruptor activo={v.cubierto} onCambio={(x) => setV({ ...v, cubierto: x, ofuscado: x ? false : v.ofuscado })} detalle={reglas.saturacion && !camuflaje ? 'Saturación anula la salvación por cobertura' : 'Guarda una defensa sin tirar'}>A cubierto</Interruptor>
                <Interruptor activo={v.ofuscado} onCambio={(x) => setV({ ...v, ofuscado: x })} detalle="Pierdes un éxito y tus críticos cuentan como normales">Ofuscado</Interruptor>
                {v.cubierto && <Interruptor activo={!!v.mejorada} onCambio={(x) => setV({ ...v, mejorada: x ? 'extra' : false })} detalle="Una salvación por cobertura más">Cobertura mejorada</Interruptor>}
                <div className="fila entre"><span>Impactar: {impactar}+</span><Contador etiqueta="Penalización a Impactar" valor={v.mod} min={-2} max={2} onCambio={(x) => setV({ ...v, mod: x })} /></div>
                <div className="fila entre"><span>Dados de defensa extra</span><Contador etiqueta="Dados de defensa extra" valor={v.defensa} min={-3} max={3} onCambio={(x) => setV({ ...v, defensa: x })} /></div>
              </section>
              <section className="losa pila"><h3>Reglas en juego</h3>
                {!mias.length && !suyas.length && <p className="ayuda">Ningún ardid, gambito u objeto afecta a esta tirada.</p>}
                {mias.map((m) => <Interruptor key={m.id} activo={!!activas[m.id]} onCambio={(x) => setActivas({ ...activas, [m.id]: x })} detalle={[m.efecto.reglas?.join(', '), m.efecto.condicion].filter(Boolean).join('. ')}>{m.nombre}</Interruptor>)}
                {suyas.map((m) => <Interruptor key={`d-${m.id}`} activo={!!activas[`d-${m.id}`]} onCambio={(x) => setActivas({ ...activas, [`d-${m.id}`]: x })} detalle={`Defensa. ${m.efecto.condicion ?? 'Siempre activa'}`}>{m.nombre}</Interruptor>)}
                <details><summary>Añadir otra regla de arma</summary><div className="fila envuelve">{reglasExtra.map((r) => <Boton key={r} chico aria-pressed={extras.includes(r)} onClick={() => setExtras(extras.includes(r) ? extras.filter((x) => x !== r) : [...extras, r])}>{r}</Boton>)}</div></details>
              </section>
            </div>
          )}
          <div className="fila entre envuelve"><Interruptor activo={manual} onCambio={setManual}>Tiro mis propios dados</Interruptor><Boton mudo tono="fuerte" icono="disparar" disabled={!obj || !arma} onClick={empezar}>{!arma ? 'Elige un arma' : !obj ? 'Elige un blanco' : `Disparar a ${obj.nombre}`}</Boton></div>
        </div>
      )}
      {paso === 'tirar' && obj && arma && (
        <div className="pila">
          <p className="resumen-tiro"><strong>{arma.nombre}</strong> contra <strong>{obj.nombre}</strong>. Daño {dano[0]}/{dano[1]}{reglas.otras.length || arma.reglas.length ? `. ${arma.reglas.join(', ')}` : ''}</p>
          <Tirada titulo="Ataque" etiqueta="Ataque" dados={ataque} objetivo={impactar} critico={reglas.letal ?? 6} n={arma.ataques} manual={manual} onTirar={tirarAt} onDados={setAtaque} sel={rep.sel} onSel={(i) => !defensa && rep.alternar(i)} />
          {ataque && !defensa && !manual && <><p className="ayuda">Toca los dados que quieras repetir.</p>{rep.botones}</>}
          {guardado && <p className="exitos">Guardas <strong>{contar(guardado.exitos)}</strong>.{guardado.notas.map((n) => <small key={n}>{n}</small>)}</p>}
          {ataque && reserva && <>
            <Tirada titulo="Defensa" etiqueta="Defensa" dados={defensa} objetivo={od.salvacion} critico={critDef} n={nDef} manual={manual} onTirar={tirarDef} onDados={setDefensa} sel={repD.sel} onSel={(i) => !resuelto && repD.alternar(i)} />
            {(reserva.guardados > 0 || reserva.perfora > 0) && <p className="ayuda">{[reserva.guardados > 0 && `${reserva.guardados} por cobertura sin tirar`, reserva.perfora > 0 && `${reserva.perfora} menos por penetración`].filter(Boolean).join('; ')}.</p>}
            {defensa && !manual && !resuelto && nDef > 0 && repD.botones}
          </>}
          {reparto && exDef && (
            <div className="vitela desenlace" aria-live="polite">
              <h3>{total ? `${total} de daño` : 'Aguanta el disparo'}</h3>
              <p>Ataque: {contar(guardado!.exitos)}. Defensa: {contar(exDef)}. Sin bloquear: {contar(reparto)}{devasta ? `, más ${devasta} por Devastadora` : ''}.</p>
              {modo && bruto > 0 && (resuelto ? <p>Resistencia: {resuelto.tiradas.map((t) => (t === null ? 'sin tirada' : t)).join(', ')}. Entran {resuelto.total} de {bruto}.</p> : <Boton chico mudo icono="dados" onClick={resistirYa}>{modo === 'seguro' ? 'Aplicar Robustez enfermiza' : 'Tirar resistencia'}</Boton>)}
              <div className="fila entre envuelve"><span>Corregir el daño</span><Contador etiqueta="Corrección de daño" valor={ajuste} min={-20} max={20} onCambio={setAjuste} /></div>
              <Boton mudo tono={total ? 'peligro' : 'fuerte'} disabled={!!modo && bruto >= 3 && !resuelto && porDado.some((x) => x >= 3)} onClick={aplicarTodo}>{total ? `Aplicar ${total} a ${obj.nombre}` : 'Continuar'}</Boton>
            </div>
          )}
        </div>
      )}
      {paso === 'cadena' && (
        <div className="pila">
          {calor ? <p className="nota mal">{calor}</p> : secundarios.length ? <><p>{base.area ? `Área ${base.area}": hay que atacar a todos los agentes alcanzados, amigos incluidos.` : `Ráfaga ${base.rafaga}": elige a cuántos blancos más quieres atacar.`}</p><div className="blancos">{secundarios.map((u) => <Blanco key={u.id} u={u} cadena />)}</div></> : <p>No quedan más blancos alcanzados.</p>}
          <Boton tono="fuerte" onClick={calor ? onCerrar : acabar}>{calor ? 'Cerrar' : 'Terminar disparo'}</Boton>
        </div>
      )}
    </Dialogo>
  )
}
