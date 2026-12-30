import { useState } from 'react'
import { hacer } from '../estado/partida'
import { sonar } from '../audio/sonido'
import { ajustarImpactar, contar, d6, guardarAtaque, tirarAtaque, type Dado as DadoT } from '../motor/dados'
import { interpretarReglas } from '../motor/reglasArma'
import { jugadasPosibles, resolverJugada, type Lucha, type Luchador } from '../motor/combate'
import { separacion } from '../motor/geometria'
import { agenteDe, armasDe, disco, enemigosEncima, otro, penaliza, tieneRegla, unidad, vivas, type Partida, type Unidad } from '../motor/partida'
import type { Lado } from '../tipos'
import { estiloTema } from '../ui/emblemas'
import { Medallon } from '../ui/Retrato'
import { Armas, Boton, Contador, Dialogo, Interruptor } from '../ui/piezas'
import { mejorasDe, resistencia, sirve, Tirada, useRepeticiones } from './Disparo'

export function Combate({ p, onCerrar, sugerido }: { p: Partida; onCerrar: () => void; sugerido: string | null }) {
  const [activa] = useState(() => p.activa!), yo = unidad(p, activa.unidad), mesa = p.modo === 'mesa', rivales = mesa ? vivas(p, otro(yo.lado)) : (enemigosEncima(p, yo) ?? [])
  const [blanco, setBlanco] = useState<string | null>(() => (rivales.length === 1 ? rivales[0].id : rivales.find((r) => r.id === sugerido)?.id ?? null))
  const [armas, setArmas] = useState<[string | null, string | null]>([null, null]), [apoyo, setApoyo] = useState<[number, number]>([0, 0]), [manual, setManual] = useState(false)
  const [quita, setQuita] = useState<Record<string, boolean>>({}), [dados, setDados] = useState<[DadoT[] | null, DadoT[] | null]>([null, null])
  const [lucha, setLucha] = useState<Lucha | null>(null), [cronica, setCronica] = useState<string[]>([]), [empezado, setEmpezado] = useState(false)
  const el = blanco ? unidad(p, blanco) : null, par = [yo, el] as const
  const lista = (i: 0 | 1) => (par[i] ? armasDe(p, par[i]!).filter((w) => w.tipo === 'cuerpo') : [])
  const arma = (i: 0 | 1) => { const xs = lista(i); return xs.find((w) => w.id === armas[i]) ?? (xs.length === 1 ? xs[0] : undefined) }
  /** Amigos con ese enemigo encima y sin ningún otro. */
  const apoyos = (de: Unidad, contra: Unidad) => (mesa ? 0 : vivas(p, de.lado).filter((u) => u.id !== de.id && separacion(disco(p, u)!, disco(p, contra)!) <= 1 && (enemigosEncima(p, u)?.length ?? 0) === 1).length)
  const datos = (i: 0 | 1) => {
    const u = par[i]!, w = arma(i)!, todas = mejorasDe(p, u, 'combatir').filter((m) => sirve(m, w))
    // Lentos y mortíferos también vale en combate, y siempre al contraatacar.
    if (p.bandos[u.lado].ardides.includes('lentos-y-mortiferos')) todas.push({ id: 'lentos', nombre: 'Lentos y mortíferos', efecto: { en: 'combatir', reglas: ['Incesante'], condicion: i ? 'Siempre al contraatacar' : 'No se ha movido más de 3"' } })
    const on = todas.filter((m) => !(quita[`${i}-${m.id}`] ?? (m.id === 'lentos' && i === 0 && activa.movido > 3)))
    const reglas = interpretarReglas([...w.reglas, ...on.flatMap((m) => m.efecto.reglas ?? [])]), tox = reglas.toxica && !!par[1 - i]?.fichas.veneno ? 1 : 0
    const ataques = Math.max(w.ataques, Math.min(4, w.ataques + on.reduce((s, m) => s + (m.efecto.ataques ?? 0), 0)))
    return { u, w, reglas, ataques, todas, on, dano: [w.dano[0] + tox, w.dano[1] + tox] as [number, number], impactar: ajustarImpactar(w.impactar, (penaliza(p, u) ? 1 : 0) - apoyo[i] - apoyos(u, par[1 - i]!)) }
  }
  const listo = !!el && !!arma(0) && !!arma(1), D = listo ? ([datos(0), datos(1)] as const) : null
  const fijar = (i: 0 | 1) => (d: DadoT[]) => setDados((v) => (i ? [v[0], d] : [d, v[1]]))
  const opc = (i: 0 | 1) => ({ equilibradas: D?.[i].reglas.equilibrada ? 1 : 0, incesante: !!D?.[i].reglas.incesante, implacable: !!D?.[i].reglas.implacable, pm: p.bandos[par[i]?.lado ?? 0].pm, onMando: () => hacer({ t: 'ardid', lado: par[i]!.lado, id: 'repeticion', pm: 1 }, { agrupar: true }) })
  const r0 = useRepeticiones(dados[0] ?? [], fijar(0), opc(0)), r1 = useRepeticiones(dados[1] ?? [], fijar(1), opc(1)), rs = [r0, r1]
  const tirarTodo = () => {
    if (!D) return
    if (!empezado) { hacer({ t: 'accion', id: 'combatir', nombre: `Combatir contra ${el!.nombre}`, pa: 1 }, { mudo: true }); setEmpezado(true) }
    sonar('combatir'); setTimeout(() => sonar('dados'), 260)
    const z = manual ? () => 0.4 : undefined
    setDados([tirarAtaque(D[0].ataques, D[0].reglas, z), tirarAtaque(D[1].ataques, D[1].reglas, z)])
  }
  const comenzar = () => {
    const l = (i: 0 | 1): Luchador => ({ exitos: guardarAtaque(dados[i]!, D![i].impactar, D![i].reglas).exitos, dano: D![i].dano, reglas: D![i].reglas, heridas: D![i].u.heridas, extraPrimero: i === 0 && D![0].on.some((m) => m.id === 'por-cadia') ? 1 : 0, aguante: mejorasDe(p, D![i].u, 'defender').reduce((s, m) => s + (m.efecto.condicion ? 0 : (m.efecto.aguante ?? 0)), 0) })
    const b: [Luchador, Luchador] = [l(0), l(1)], n = (x: Luchador) => x.exitos.criticos + x.exitos.normales
    setLucha({ bandos: b, turno: n(b[0]) ? 0 : 1, acabada: n(b[0]) + n(b[1]) === 0 })
  }
  const jugar = (j: ReturnType<typeof jugadasPosibles>[number]) => {
    const quien = lucha!.turno, u = par[quien]!, contra = par[1 - quien]!, modo = resistencia(p, contra)
    let nota = ''
    const s = resolverJugada(lucha!, j, (x) => { if (!modo || x < 3) return x; if (modo === 'seguro') return Math.max(2, x - 1); const t = d6(); nota = ` (resistencia: ${t})`; return t >= 4 ? x - 1 : x })
    if (j.hace === 'golpear') {
      sonar('combatir')
      setCronica([...cronica, `${u.nombre} golpea con un ${j.dado === 'critico' ? 'crítico' : 'normal'}: ${s.dano} de daño${nota}${s.choque ? '. Choque descarta un éxito' : ''}`])
      if (s.dano) hacer({ t: 'dano', unidad: contra.id, dano: s.dano, fuente: D![quien].w.nombre }, { agrupar: true })
      if (s.dano && D![quien].reglas.veneno && !contra.fichas.veneno && !tieneRegla(p, contra.lado, /^asquerosamente resistente/)) hacer({ t: 'ficha', unidad: contra.id, ficha: 'veneno', cambio: 1 }, { agrupar: true, mudo: true })
    } else { sonar('orden'); setCronica([...cronica, `${u.nombre} bloquea un ${j.contra === 'critico' ? 'crítico' : 'normal'}`]) }
    setLucha(s.lucha)
  }
  const aturdir = () => { if (lucha && dados[0] && dados[1]) for (const i of [0, 1] as const) if (D![i].reglas.aturdidora && guardarAtaque(dados[i]!, D![i].impactar, D![i].reglas).exitos.criticos && !par[1 - i]!.caida) hacer({ t: 'efecto', unidad: par[1 - i]!.id, efecto: { id: 'aturdido', nombre: 'Aturdido: −1 LPA', lpa: -1, caduca: 'activacion' } }, { agrupar: true, mudo: true }) }
  const js = lucha ? jugadasPosibles(lucha) : []
  return (
    <Dialogo titulo="Combate cuerpo a cuerpo" onCerrar={() => { if (!empezado) onCerrar(); else if (lucha?.acabada) { aturdir(); onCerrar() } }} guia="combate">
      <div className="pila">
        {!empezado && (rivales.length ? rivales.length > 1 && <div className="blancos">{rivales.map((u) => { const g = agenteDe(p, u); return <button key={u.id} type="button" className="blanco" aria-pressed={blanco === u.id} onClick={() => { sonar('seleccionar'); setBlanco(u.id) }}><Medallon equipo={p.equipos[u.lado].id} agente={g.id} familia={p.equipos[u.lado].familia} cabeza={g.cabeza} semilla={+u.id.split('-')[1]} tam={54} /><span><strong>{u.nombre}</strong><small className="cifra">{u.heridas} heridas</small></span></button> })}</div> : <p className="nota mal">No tiene ningún enemigo a 1" o menos.</p>)}
        {el && <div className="duelo">{([0, 1] as const).map((i) => { const u = par[i]!, g = agenteDe(p, u), l = lucha?.bandos[i], e = p.equipos[u.lado]; return (
          <section key={i} className="losa pila" style={estiloTema(e.familia)} data-turno={(lucha && !lucha.acabada && lucha.turno === i) || undefined}>
            <div className="fila"><Medallon equipo={e.id} agente={g.id} familia={e.familia} cabeza={g.cabeza} semilla={+u.id.split('-')[1]} caida={l ? l.heridas <= 0 : u.caida} tam={72} /><div><h3>{u.nombre}</h3><p className="cifra">{l?.heridas ?? u.heridas} de {g.heridas} heridas</p><p className="apagado">{i ? 'Contraataca' : 'Ataca'}</p></div></div>
            {!empezado && <><div className="vitela"><Armas armas={lista(i)} elegida={arma(i)?.id} penaliza={penaliza(p, u)} onElegir={(w) => setArmas(i ? [armas[0], w.id] : [w.id, armas[1]])} /></div>
              {mesa && <div className="fila entre"><span>Amigos en apoyo</span><Contador etiqueta={`Apoyos de ${u.nombre}`} valor={apoyo[i]} max={4} onCambio={(x) => setApoyo(i ? [apoyo[0], x] : [x, apoyo[1]])} /></div>}
              {!mesa && apoyos(u, par[1 - i]!) > 0 && <p className="ayuda">Apoyo: impacta {apoyos(u, par[1 - i]!)} mejor.</p>}
              {D?.[i].todas.map((m) => <Interruptor key={m.id} activo={D[i].on.includes(m)} onCambio={(x) => setQuita({ ...quita, [`${i}-${m.id}`]: !x })} detalle={[m.efecto.reglas?.join(', '), m.efecto.condicion].filter(Boolean).join('. ')}>{m.nombre}</Interruptor>)}</>}
            {empezado && !lucha && D && <><Tirada titulo={D[i].w.nombre} etiqueta={u.nombre} dados={dados[i]} objetivo={D[i].impactar} critico={D[i].reglas.letal ?? 6} n={D[i].ataques} manual={manual} onTirar={() => {}} onDados={fijar(i)} sel={rs[i].sel} onSel={rs[i].alternar} />{!manual && rs[i].botones}</>}
            {l && D && <p className="exitos">Por resolver: <strong>{contar(l.exitos)}</strong><small>Daño {D[i].dano[0]}/{D[i].dano[1]}{D[i].w.reglas.length ? `. ${D[i].w.reglas.join(', ')}` : ''}</small></p>}
          </section>) })}</div>}
        {!empezado && <div className="fila entre envuelve"><Interruptor activo={manual} onCambio={setManual}>Tiramos nuestros propios dados</Interruptor><Boton mudo tono="fuerte" icono="combatir" disabled={!listo} onClick={tirarTodo}>{!el ? 'Elige un enemigo' : !arma(0) ? 'Elige tu arma' : !arma(1) ? 'Elige el arma del rival' : 'Tirar los dados'}</Boton></div>}
        {empezado && !lucha && dados[0] && <Boton tono="fuerte" onClick={comenzar}>Resolver los éxitos</Boton>}
        {lucha && !lucha.acabada && <div className="jugadas"><h3>Decide {p.bandos[par[lucha.turno]!.lado as Lado].nombre}</h3><div className="fila envuelve">{js.map((j) => <Boton key={`${j.dado}${j.hace}${j.contra}`} mudo tono={j.hace === 'golpear' ? 'peligro' : undefined} icono={j.hace === 'golpear' ? 'combatir' : 'escudo'} onClick={() => jugar(j)}>{j.hace === 'golpear' ? `Golpear con ${j.dado === 'critico' ? 'crítico' : 'normal'} (${lucha.bandos[lucha.turno].dano[j.dado === 'critico' ? 1 : 0]})` : `Bloquear ${j.contra === 'critico' ? 'crítico' : 'normal'} con ${j.dado === 'critico' ? 'crítico' : 'normal'}`}</Boton>)}
          {!js.length && <Boton onClick={() => setLucha({ ...lucha, turno: (1 - lucha.turno) as 0 | 1 })}>Sin jugada posible: pasar</Boton>}</div></div>}
        {cronica.length > 0 && <ol className="cronica" aria-live="polite">{cronica.map((c, i) => <li key={i}>{c}</li>)}</ol>}
        {lucha?.acabada && <Boton tono="fuerte" onClick={() => { aturdir(); onCerrar() }}>Terminar combate</Boton>}
      </div>
    </Dialogo>
  )
}
