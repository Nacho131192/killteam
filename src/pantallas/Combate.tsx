import { armasLucha, calcularLucha, conRegla, type AsaltoLucha } from '../motor/asalto'
import { jugadasPosibles, type Jugada } from '../motor/combate'
import { contar, tirarAtaque, type Dado as DadoT } from '../motor/dados'
import { agenteDe, unidad, type Partida } from '../motor/partida'
import { abrirLucha, cerrarLucha, jugarLucha } from '../motor/resolver'
import { encadenar, hacer } from '../estado/partida'
import { eligeContraataque } from '../ia/decidir'
import { esDeIA } from '../ia/piloto'
import { mando } from '../red/sesion'
import { sonar, sonarTirada } from '../audio/sonido'
import { estiloTema } from '../ui/emblemas'
import { Boton, Dialogo } from '../ui/piezas'
import { Cara } from './Cara'
import { BotonesAsalto, debeAvisar, esperaA } from './Usos'
import { gastarMando, Repetir, Tirada, usarCalma, usarSeleccion } from './Disparo'

const g = { agrupar: true, mudo: true } as const
/** Combate cuerpo a cuerpo. Cada jugador decide sobre sus propios éxitos, también en una sala online. */
export function DialogoCombate({ p, a }: { p: Partida; a: AsaltoLucha }) {
  const par = [unidad(p, a.atacante), unidad(p, a.blanco)] as const, D = [calcularLucha(p, a, 0), calcularLucha(p, a, 1)] as const, S = [usarSeleccion(), usarSeleccion()], Q = [usarCalma(!!a.dados[0]), usarCalma(!!a.dados[1])] as const, calma = Q[0][0] && Q[1][0], l = a.lucha
  const cambiar = (x: Partial<AsaltoLucha>) => hacer({ t: 'asalto', cambio: x }, g)
  const poner = <T,>(xs: [T, T], i: 0 | 1, v: T): [T, T] => (i ? [xs[0], v] : [v, xs[1]])
  const tirar = () => { sonar('combatir'); setTimeout(sonarTirada, 240); const z = (i: 0 | 1) => (a.manual && !iaDe(i) ? () => 0.4 : undefined); cambiar({ dados: [tirarAtaque(D[0].ataques, D[0].reglas, z(0)), tirarAtaque(D[1].ataques, D[1].reglas, z(1))] }) }
  const iaDe = (i: 0 | 1) => esDeIA(p, par[i].lado), lista = ([0, 1] as const).every((i) => !iaDe(i) || a.listos?.[i]), dirijo = mando(par[0].lado) || (iaDe(0) && mando(par[1].lado))
  const elige = eligeContraataque(p, a) && mando(par[1].lado)
  const resolver = () => hacer(abrirLucha(p, a), g)
  const jugar = (j: Jugada) => { sonar(j.hace === 'golpear' ? 'combatir' : 'orden'); encadenar(jugarLucha(p, a, j), { agrupar: true }) }
  const terminar = () => encadenar(cerrarLucha(p, a), { agrupar: true })
  const js = l ? jugadasPosibles(l) : [], turno = l && !l.acabada ? par[l.turno] : null
  // Lo que tiene que decir cada uno antes de que siga el otro.
  const esperaDef = !a.dados[0] && esperaA(p, a, par[1].lado, a.visto), avisaDef = !a.dados[0] && debeAvisar(p, a, par[1].lado, a.visto), poneArmado = (i: 0 | 1) => cambiar({ armado: poner(a.armado ?? [false, false], i, true) })
  const criticoDe = l && a.golpe?.critico && !a.golpe.visto ? par.find((u) => u.id === a.golpe!.de)! : null, frena = !!l && !l.acabada && !!turno && (esperaA(p, a, par[1 - l.turno].lado, a.armado?.[1 - l.turno]) || (!!criticoDe && criticoDe.id !== turno.id && esperaA(p, a, criticoDe.lado, false)))
  return (
    <Dialogo titulo="Combate cuerpo a cuerpo" fijo sigue={`${!!a.dados[0]}${calma}${!!l}${a.cronica.length}`} onCerrar={() => {}} guia="combate">
      <div className="pila">
        <div className="duelo">{([0, 1] as const).map((i) => { const u = par[i], ag = agenteDe(p, u), b = l?.bandos[i], e = p.equipos[u.lado], mia = mando(u.lado); return (
          <section key={i} className="losa pila" style={estiloTema(e.familia)} data-turno={turno?.id === u.id || undefined}>
            <div className="fila"><Cara p={p} u={u} tam={70} sinOrden /><div><h3>{u.nombre}</h3><p className="cifra">{b?.heridas ?? u.heridas} de {ag.heridas} heridas</p><p className="apagado">{i ? 'Contraataca' : 'Ataca'} con {D[i].w.nombre.toLowerCase()}</p></div></div>
            {!l && <Tirada titulo={D[i].w.nombre} etiqueta={u.nombre} familia={e.familia} onQuieta={Q[i][1]} mia={mia} dados={a.dados[i]} objetivo={D[i].impactar} critico={D[i].reglas.letal ?? 6} n={D[i].ataques} manual={a.manual} onDados={(d: DadoT[]) => cambiar({ dados: poner(a.dados, i, d) })} sel={S[i].sel} onSel={S[i].alternar} />}
            {!l && a.dados[i] && calma && !a.manual && mia && <Repetir dados={a.dados[i]!} sel={S[i].sel} rep={a.rep[i]} limpiar={S[i].limpiar} o={{ equilibradas: (D[i].reglas.equilibrada ? 1 : 0) + D[i].repAta, incesante: D[i].reglas.incesante, implacable: D[i].reglas.implacable, entera: D[i].repTodo, no: D[i].sinRepetir }} pm={p.bandos[u.lado].pm} onMando={() => gastarMando(u.lado)} onDados={(d, r) => cambiar({ dados: poner(a.dados, i, d), rep: poner(a.rep, i, r) })} />}
            {b && <p className="exitos">Por resolver: <strong>{contar(b.exitos)}</strong><small>Daño {D[i].dano[0]}/{D[i].dano[1]}{D[i].w.reglas.length ? `. ${D[i].w.reglas.join(', ')}` : ''}</small></p>}
          </section>) })}</div>
        {(!a.dados[0] || calma) && !elige && <BotonesAsalto p={p} a={a} />}
        {avisaDef && <Boton mudo tono="fuerte" onClick={() => cambiar({ visto: true })}>Seguir sin usar nada más</Boton>}
        {l && !l.acabada && ([0, 1] as const).filter((i) => debeAvisar(p, a, par[i].lado, a.armado?.[i] && !(criticoDe?.id === par[i].id))).map((i) => <Boton key={`x${i}`} mudo onClick={() => { if (criticoDe?.id === par[i].id) cambiar({ golpe: { ...a.golpe!, visto: true }, armado: poner(a.armado ?? [false, false], i, true) }); else poneArmado(i) }}>No uso nada ahora</Boton>)}
        {elige ? <div className="jugadas"><h3>Elige con qué contraatacas</h3><div className="fila envuelve">{armasLucha(p, par[1]).map((w) => <Boton key={w.id} tono={w.id === a.armas[1] ? 'fuerte' : undefined} icono="combatir" onClick={() => cambiar({ armas: [a.armas[0], w.id], listos: [false, true] })}>{w.nombre}: {w.ataques} dados, {w.impactar}+, daño {w.dano.join('/')}</Boton>)}</div></div> : !a.dados[0] && <Boton mudo tono="fuerte" icono="dados" disabled={!mando(par[0].lado) || esperaDef} onClick={tirar}>{esperaDef ? 'Tu rival puede usar algo antes…' : mando(par[0].lado) ? 'Tirar los dados' : iaDe(0) ? 'La IA lanza los dados…' : 'Tira tu rival'}</Boton>}
        {a.dados[0] && calma && !l && <Boton tono="fuerte" disabled={!dirijo || !lista} onClick={resolver}>{!dirijo ? 'Tu rival cierra las repeticiones' : !lista ? 'La IA repasa sus dados…' : 'Resolver los éxitos'}</Boton>}
        {l && turno && <div className="jugadas"><h3>{mando(turno.lado) ? `Decide ${p.bandos[turno.lado].nombre}` : esDeIA(p, turno.lado) ? 'La IA elige su golpe…' : `Espera a ${p.bandos[turno.lado].nombre}`}</h3><div className="fila envuelve">{js.map((j) => <Boton key={`${j.dado}${j.hace}${j.contra}${j.y}`} mudo disabled={!mando(turno.lado) || frena} tono={j.hace === 'golpear' ? 'peligro' : undefined} icono={j.hace === 'golpear' ? 'combatir' : 'escudo'} onClick={() => jugar(j)}>{j.hace === 'golpear' ? `Golpear con ${j.dado === 'critico' ? 'crítico' : 'normal'} (${conRegla(D[l.turno].w, 'detonar') && !turno.usos[D[l.turno].w.id] ? (j.dado === 'critico' ? '2D6+6 a todos los cercanos' : '1D6+6 a todos los cercanos') : l.bandos[l.turno].dano[j.dado === 'critico' ? 1 : 0]})` : `Bloquear ${j.contra === 'critico' ? 'crítico' : 'normal'}${j.y ? ` y ${j.y === 'critico' ? 'crítico' : 'normal'}` : ''} con ${j.dado === 'critico' ? 'crítico' : 'normal'}`}</Boton>)}</div></div>}
        {a.cronica.length > 0 && <ol className="cronica" aria-live="polite">{a.cronica.map((c, i) => <li key={i}>{c}</li>)}</ol>}
        {l?.acabada && <Boton tono="fuerte" disabled={!dirijo} onClick={terminar}>Terminar combate</Boton>}
      </div>
    </Dialogo>
  )
}
