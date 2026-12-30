import { calcularLucha, resistenciaDe, type AsaltoLucha } from '../motor/asalto'
import { mejorasDe } from '../motor/asalto'
import { jugadasPosibles, resolverJugada, type Luchador } from '../motor/combate'
import { contar, d6, guardarAtaque, tirarAtaque, type Dado as DadoT } from '../motor/dados'
import { agenteDe, tieneRegla, unidad, type Partida } from '../motor/partida'
import { hacer } from '../estado/partida'
import { mando } from '../red/sesion'
import { sonar } from '../audio/sonido'
import { estiloTema } from '../ui/emblemas'
import { Boton, Dialogo } from '../ui/piezas'
import { Cara } from './Cara'
import { gastarMando, Repetir, Tirada, usarSeleccion } from './Disparo'

const g = { agrupar: true, mudo: true } as const
/** Combate cuerpo a cuerpo. Cada jugador decide sobre sus propios éxitos, también en una sala online. */
export function DialogoCombate({ p, a }: { p: Partida; a: AsaltoLucha }) {
  const par = [unidad(p, a.atacante), unidad(p, a.blanco)] as const, D = [calcularLucha(p, a, 0), calcularLucha(p, a, 1)] as const, S = [usarSeleccion(), usarSeleccion()], l = a.lucha
  const cambiar = (x: Partial<AsaltoLucha>) => hacer({ t: 'asalto', cambio: x }, g)
  const poner = <T,>(xs: [T, T], i: 0 | 1, v: T): [T, T] => (i ? [xs[0], v] : [v, xs[1]])
  const tirar = () => { sonar('combatir'); setTimeout(() => sonar('dados'), 240); const z = a.manual ? () => 0.4 : undefined; cambiar({ dados: [tirarAtaque(D[0].ataques, D[0].reglas, z), tirarAtaque(D[1].ataques, D[1].reglas, z)] }) }
  const exitos = (i: 0 | 1) => guardarAtaque(a.dados[i]!, D[i].impactar, D[i].reglas).exitos
  const resolver = () => {
    const uno = (i: 0 | 1): Luchador => ({ exitos: exitos(i), dano: D[i].dano, reglas: D[i].reglas, heridas: D[i].u.heridas, extraPrimero: i === 0 && D[0].on.some((m) => m.id === 'por-cadia') ? 1 : 0, aguante: mejorasDe(p, D[i].u, 'defender').reduce((s, m) => s + (m.efecto.condicion ? 0 : (m.efecto.aguante ?? 0)), 0) })
    const b: [Luchador, Luchador] = [uno(0), uno(1)], n = (x: Luchador) => x.exitos.criticos + x.exitos.normales
    cambiar({ lucha: { bandos: b, turno: n(b[0]) ? 0 : 1, acabada: n(b[0]) + n(b[1]) === 0 } })
  }
  const jugar = (j: ReturnType<typeof jugadasPosibles>[number]) => {
    const q = l!.turno, u = par[q], contra = par[1 - q], modo = resistenciaDe(p, contra)
    let nota = ''
    const s = resolverJugada(l!, j, (x) => { if (!modo || x < 3) return x; if (modo === 'seguro') return Math.max(2, x - 1); const t = d6(); nota = ` (resistencia: ${t})`; return t >= 4 ? x - 1 : x })
    const golpe = j.hace === 'golpear', texto = golpe ? `${u.nombre} golpea con un ${j.dado === 'critico' ? 'crítico' : 'normal'}: ${s.dano} de daño${nota}${s.choque ? '. Choque descarta un éxito' : ''}` : `${u.nombre} bloquea un ${j.contra === 'critico' ? 'crítico' : 'normal'}`
    sonar(golpe ? 'combatir' : 'orden')
    cambiar({ lucha: s.lucha, cronica: [...a.cronica, texto] })
    if (golpe && s.dano) {
      const cae = s.dano >= contra.heridas
      hacer({ t: 'dano', unidad: contra.id, dano: s.dano, fuente: D[q].w.nombre }, { agrupar: true })
      if (!cae && D[q].reglas.veneno && !contra.fichas.veneno && !tieneRegla(p, contra.lado, /^asquerosamente resistente/)) hacer({ t: 'ficha', unidad: contra.id, ficha: 'veneno', cambio: 1 }, g)
    }
  }
  const terminar = () => {
    for (const i of [0, 1] as const) if (D[i].reglas.aturdidora && exitos(i).criticos && !par[1 - i].caida) hacer({ t: 'efecto', unidad: par[1 - i].id, efecto: { id: 'aturdido', nombre: 'Aturdido: −1 LPA', lpa: -1, caduca: 'activacion' } }, g)
    hacer({ t: 'finAsalto' }, g)
  }
  const js = l ? jugadasPosibles(l) : [], turno = l && !l.acabada ? par[l.turno] : null
  return (
    <Dialogo titulo="Combate cuerpo a cuerpo" fijo onCerrar={() => {}} guia="combate">
      <div className="pila">
        <div className="duelo">{([0, 1] as const).map((i) => { const u = par[i], ag = agenteDe(p, u), b = l?.bandos[i], e = p.equipos[u.lado], mia = mando(u.lado); return (
          <section key={i} className="losa pila" style={estiloTema(e.familia)} data-turno={turno?.id === u.id || undefined}>
            <div className="fila"><Cara p={p} u={u} tam={70} sinOrden /><div><h3>{u.nombre}</h3><p className="cifra">{b?.heridas ?? u.heridas} de {ag.heridas} heridas</p><p className="apagado">{i ? 'Contraataca' : 'Ataca'} con {D[i].w.nombre.toLowerCase()}</p></div></div>
            {!l && <Tirada titulo={D[i].w.nombre} etiqueta={u.nombre} mia={mia} dados={a.dados[i]} objetivo={D[i].impactar} critico={D[i].reglas.letal ?? 6} n={D[i].ataques} manual={a.manual} onDados={(d: DadoT[]) => cambiar({ dados: poner(a.dados, i, d) })} sel={S[i].sel} onSel={S[i].alternar} />}
            {!l && a.dados[i] && !a.manual && mia && <Repetir dados={a.dados[i]!} sel={S[i].sel} rep={a.rep[i]} limpiar={S[i].limpiar} o={{ equilibradas: D[i].reglas.equilibrada ? 1 : 0, incesante: D[i].reglas.incesante, implacable: D[i].reglas.implacable }} pm={p.bandos[u.lado].pm} onMando={() => gastarMando(u.lado)} onDados={(d, r) => cambiar({ dados: poner(a.dados, i, d), rep: poner(a.rep, i, r) })} />}
            {b && <p className="exitos">Por resolver: <strong>{contar(b.exitos)}</strong><small>Daño {D[i].dano[0]}/{D[i].dano[1]}{D[i].w.reglas.length ? `. ${D[i].w.reglas.join(', ')}` : ''}</small></p>}
          </section>) })}</div>
        {!a.dados[0] && <Boton mudo tono="fuerte" icono="dados" disabled={!mando(par[0].lado)} onClick={tirar}>{mando(par[0].lado) ? 'Tirar los dados' : 'Tira tu rival'}</Boton>}
        {a.dados[0] && !l && <Boton tono="fuerte" disabled={!mando(par[0].lado)} onClick={resolver}>{mando(par[0].lado) ? 'Resolver los éxitos' : 'Tu rival cierra las repeticiones'}</Boton>}
        {l && turno && <div className="jugadas"><h3>{mando(turno.lado) ? `Decide ${p.bandos[turno.lado].nombre}` : `Espera a ${p.bandos[turno.lado].nombre}`}</h3><div className="fila envuelve">{js.map((j) => <Boton key={`${j.dado}${j.hace}${j.contra}`} mudo disabled={!mando(turno.lado)} tono={j.hace === 'golpear' ? 'peligro' : undefined} icono={j.hace === 'golpear' ? 'combatir' : 'escudo'} onClick={() => jugar(j)}>{j.hace === 'golpear' ? `Golpear con ${j.dado === 'critico' ? 'crítico' : 'normal'} (${l.bandos[l.turno].dano[j.dado === 'critico' ? 1 : 0]})` : `Bloquear ${j.contra === 'critico' ? 'crítico' : 'normal'} con ${j.dado === 'critico' ? 'crítico' : 'normal'}`}</Boton>)}</div></div>}
        {a.cronica.length > 0 && <ol className="cronica" aria-live="polite">{a.cronica.map((c, i) => <li key={i}>{c}</li>)}</ol>}
        {l?.acabada && <Boton tono="fuerte" disabled={!mando(par[0].lado)} onClick={terminar}>Terminar combate</Boton>}
      </div>
    </Dialogo>
  )
}
