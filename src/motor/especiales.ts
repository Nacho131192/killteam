/** Efectos únicos de algunos equipos que no caben en los pasos comunes. Cada uno lo nombra la ficha que lo usa. */
import type { Paso } from '../tipos'
import { armasLucha, vetoBlanco } from './asalto'
import { d3, d6, type Azar } from './dados'
import { cuantas, type Eleccion, type Usable } from './usos'
import { armasDe, lpaDe, otro, unidad, vivas, type Partida, type Suceso } from './partida'

/** `sigue` dice si se hacen los pasos que vengan detrás. */
export function especial(p: Partida, x: Usable, h: Paso, q: Eleccion, azar?: Azar): { sucesos: Suceso[]; sigue: boolean } {
  const xs: Suceso[] = [], nota = (texto: string) => xs.push({ t: 'nota', lado: x.lado, tipo: 'dados', texto: `${x.nombre}: ${texto}` }), si = (sigue = true) => ({ sucesos: xs, sigue }), pm = (lado = x.lado, cambio = 1) => xs.push({ t: 'pm', lado, cambio, motivo: x.nombre })
  switch (h.especial) {
    case 'tarot': { const ds = [d6(azar), d6(azar), d6(azar)], ok = new Set(ds).size < 3; nota(`${ds.join(', ')}${ok ? ', hay repetidos' : ''}`); return si(ok) }
    case 'textos': { const ds = [d6(azar), d6(azar), d6(azar)], s = ds.reduce((a, b) => a + b, 0); nota(`${ds.join(', ')} suman ${s}`); return si(!!q.u && s < q.u.heridas) }
    case 'robados': { const t = d3(azar); nota(`sale ${t}`); if (t === 1) pm(x.lado, -1); else if (t === 2) pm(); else pm(otro(x.lado), -1); return si() }
    case 'tercera': if (cuantas(p, x.lado, `uso:${x.id}`) === 2) pm(); else nota('una baja más en la cuenta'); return si()
    case 'festin': if (q.u && q.contra) xs.push({ t: 'curar', unidad: q.u.id, heridas: Math.max(1, q.golpe ?? 1) * Math.max(1, lpaDe(p, q.contra)), fuente: x.nombre.toLowerCase() }); return si()
    case 'excava': if (q.u) xs.push({ t: 'reserva', unidad: q.u.id, si: true }); return si()
    // Sin otro blanco posible, el disparo se pierde.
    case 'anula-disparo': { const a = p.asalto; if (a?.tipo === 'disparo' && a.blanco) { const yo = unidad(p, a.atacante), w = armasDe(p, yo).find((o) => o.id === a.arma); xs.push({ t: 'ciega', unidad: a.blanco, otro: !!w && vivas(p, otro(yo.lado)).some((o) => o.id !== a.blanco && !vetoBlanco(p, yo, w, o)) }) } return si() }
    case 'a-tiros': { const a = p.asalto; if (a?.tipo === 'lucha' && q.u) { const u = q.u, con: Partida = { ...p, asalto: { ...a, usos: [...(a.usos ?? []), `${u.id}|${x.id}`] } }, w = armasLucha(con, u).filter((o) => o.id.endsWith('@cuerpo')).sort((m, n) => n.ataques * (7 - n.impactar) * (n.dano[0] + n.dano[1]) - m.ataques * (7 - m.impactar) * (m.dano[0] + m.dano[1]))[0]; if (w) xs.push({ t: 'asalto', cambio: { armas: [a.armas[0], w.id] } }) } return si() }
    case 'destino': { const ds = [d6(azar), d6(azar)]; nota(`reservas ${ds.join(' y ')}`); xs.push({ t: 'destino', lado: x.lado, dados: ds }); return si() }
    case 'gasta-destino': {
      const a = p.asalto, r = [...(p.bandos[x.lado].destino ?? [])].sort((m, n) => m - n)
      if (!a || !r.length) return si()
      // En lo propio se mete el mejor dado en el peor hueco; en lo del rival, al revés.
      const mio = unidad(p, a.atacante).lado === x.lado, i = a.tipo === 'lucha' ? (mio ? 0 : 1) : 0, ds = a.tipo === 'disparo' ? a.ataque : a.dados[i]
      if (!ds) return si()
      const propio = mio || a.tipo === 'lucha', usa = propio ? r[r.length - 1] : r[0], vs = ds.map((d, k) => ({ v: d.valor ?? (propio ? 9 : 0), k })).sort((m, n) => (propio ? m.v - n.v : n.v - m.v))[0], nuevos = ds.map((d, k) => (k === vs.k ? { ...d, valor: usa, repetido: true } : d))
      xs.push(a.tipo === 'disparo' ? { t: 'asalto', cambio: { ataque: nuevos } } : { t: 'asalto', cambio: { dados: i ? [a.dados[0], nuevos] : [nuevos, a.dados[1]] } })
      const quedan = r.filter((_, k) => k !== (propio ? r.length - 1 : 0))
      nota(`cambia un ${vs.v === 9 || vs.v === 0 ? 'dado' : vs.v} por un ${usa}`)
      xs.push({ t: 'destino', lado: x.lado, dados: r.length === 2 && r[0] + r[1] < 9 ? [] : quedan })
      return si()
    }
    case 'marca-junto': { const o = h.a === 'yo' ? q.u : q.contra; if (o?.pos && h.marca) xs.push({ t: 'marcador', tipo: h.marca.tipo, lado: x.lado, pos: o.pos, unico: true, hasta: h.marca.dura ?? 'punto' }); return si() }
    case 'aclara': if (p.asalto?.tipo === 'disparo') xs.push({ t: 'asalto', cambio: { cond: { ...p.asalto.cond, ofuscado: false }, ...(p.asalto.primario ? { primario: { ...p.asalto.primario, ofuscado: false } } : {}) } }); return si()
    case 'encarece': return si()
  }
  return si()
}
