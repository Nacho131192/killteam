/** Efectos únicos de algunos equipos que no caben en los pasos comunes. Cada uno lo nombra la ficha que lo usa. */
import type { Paso } from '../tipos'
import { armasLucha, vetoBlanco } from './asalto'
import { d3, d6, type Azar } from './dados'
import { cuantas, type Eleccion, type Usable } from './usos'
import { distancia, distanciaPieza, enTablero, separacion, type Punto } from './geometria'
import { agenteDe, armasDe, clases, disco, lpaDe, otro, unidad, vivas, type Partida, type Suceso, type Unidad } from './partida'

/** Sitio libre a 3" o menos de un marcador, fuera de zonas de control enemigas. */
function hueco(p: Partida, u: Unidad, m: Punto): Punto | null {
  const r = agenteDe(p, u).peana / 50.8
  for (let k = 0; k <= 5; k++) for (let i = 0; i < (k ? 12 : 1); i++) { const q = { x: m.x + Math.cos((i / 12) * 6.283) * k * 0.6, y: m.y + Math.sin((i / 12) * 6.283) * k * 0.6, r }; if (enTablero(q) && p.unidades.every((o) => { const d = o.caida || o.id === u.id ? null : disco(p, o); return !d || (distancia(q, d) >= r + d.r && (o.lado === u.lado || separacion(q, d) > 1)) }) && !p.terreno.some((z) => clases[z.tipo]?.tapa && distanciaPieza(q, z) < r)) return { x: q.x, y: q.y } }
  return null
}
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
    case 'marca-junto': { const o = h.a === 'yo' ? q.u : q.contra; if (o?.pos && h.marca) xs.push({ t: 'marcador', tipo: h.marca.tipo, lado: x.lado, pos: o.pos, ...(h.marca.cuantos ? { cuantos: h.marca.cuantos } : { unico: true }), hasta: h.marca.dura ?? 'punto', por: q.u?.id }); return si() }
    case 'aclara': if (p.asalto?.tipo === 'disparo') xs.push({ t: 'asalto', cambio: { cond: { ...p.asalto.cond, ofuscado: false }, ...(p.asalto.primario ? { primario: { ...p.asalto.primario, ofuscado: false } } : {}) } }); return si()
    // Fuera de turno, un éxito propio bloquea al mejor que pueda del rival.
    case 'esgrima': {
      const a = p.asalto
      if (a?.tipo !== 'lucha' || !a.lucha || !q.u) return si()
      const l = structuredClone(a.lucha), i = q.u.id === a.atacante ? 0 : 1, yo = l.bandos[i], el = l.bandos[1 - i]
      if (el.exitos.criticos && yo.exitos.criticos) { yo.exitos.criticos--; el.exitos.criticos-- } else if (el.exitos.normales && yo.exitos.normales && !el.reglas.brutal) { yo.exitos.normales--; el.exitos.normales-- } else if (el.exitos.normales && yo.exitos.criticos) { yo.exitos.criticos--; el.exitos.normales-- } else return si(false)
      const n = (b: typeof yo) => b.exitos.criticos + b.exitos.normales
      if (n(yo) + n(el) === 0) l.acabada = true
      else if (!n(l.bandos[l.turno])) l.turno = (1 - l.turno) as 0 | 1
      xs.push({ t: 'asalto', cambio: { lucha: l, cronica: [...a.cronica, `${q.u.nombre} se adelanta para bloquear un éxito`] } })
      return si()
    }
    // Daño por oleadas: sigue mientras el dado supere la LPA, hasta 8.
    case 'masacre': { if (!q.contra && !q.elegido) return si(); const o = q.contra && q.contra.lado !== x.lado ? q.contra : unidad(p, q.elegido!), cerca = !!q.u?.pos && !!o.pos && Math.hypot(q.u.pos.x - o.pos.x, q.u.pos.y - o.pos.y) <= 7.2, n = cerca ? 4 : 2; let s = n, t = d6(azar); while (t > lpaDe(p, o) && s < 8 && s < o.heridas) { s += n; t = d6(azar) } nota(`${s} de daño en total`); xs.push({ t: 'dano', unidad: o.id, dano: Math.min(8, s), fuente: x.nombre.toLowerCase() }); return si() }
    // Cada pareja de dados iguales hace 1D3.
    case 'espejo': { if (!q.elegido) return si(); const mios = Array.from({ length: 5 }, () => d6(azar)), suyos = Array.from({ length: 5 }, () => d6(azar)); let n = 0; for (const v of mios) { const k = suyos.indexOf(v); if (k >= 0) { suyos.splice(k, 1); n++ } } const s = Math.min(8, Array.from({ length: n }, () => d3(azar)).reduce((a, b) => a + b, 0)); nota(`${n} parejas, ${s} de daño`); if (s) xs.push({ t: 'dano', unidad: q.elegido, dano: s, fuente: x.nombre.toLowerCase() }); return si() }
    // Tantas veces como objetivos disputen los suyos cerca.
    case 'nodo-pm': { const t = d3(azar), n = p.objetivos.filter((o) => vivas(p, x.lado).some((u) => u.pos && q.u?.pos && Math.hypot(u.pos.x - q.u.pos.x, u.pos.y - q.u.pos.y) <= 7 && Math.hypot(u.pos.x - o.x, u.pos.y - o.y) <= 2.4)).length; nota(`sale ${t} con ${n} objetivos`); if (t <= n) pm(); return si() }
    // Un dado contra las heridas que le quedan a cada uno: sufre la diferencia.
    case 'acumula': { const c = q.sitio; if (c) for (const o of p.unidades) if (!o.caida && o.pos && Math.hypot(o.pos.x - c.x, o.pos.y - c.y) <= 2.6) { const s = d6(azar) + d6(azar), n = s - o.heridas; nota(`${o.nombre}: ${s}`); if (n > 0) xs.push({ t: 'dano', unidad: o.id, dano: n, fuente: x.nombre.toLowerCase() }) } return si() }
    // Quien cae deja un marcador por el que puede volver.
    case 'cadaver': if (q.u?.pos) xs.push({ t: 'marcador', tipo: 'reanimacion', lado: x.lado, pos: q.u.pos, hasta: 'partida', por: q.u.id }); return si()
    case 'reanima': {
      const ms = p.marcadores.filter((m) => m.tipo === 'reanimacion' && m.lado === x.lado && m.por && (!x.accion || (q.u?.pos && distancia(q.u.pos, m) <= 6.6)))
      for (const m of ms) {
        const o = unidad(p, m.por!), t = d6(azar), pos = t >= 3 ? hueco(p, o, m) : null
        nota(`${o.nombre}: sale ${t}${pos ? ', vuelve a levantarse' : ''}`)
        if (pos) { xs.push({ t: 'quitarMarcador', id: m.id }, { t: 'colocar', unidad: o.id, pos }, { t: 'curar', unidad: o.id, heridas: 1, fuente: x.nombre.toLowerCase() }); break }
        if (x.accion) break
      }
      return si()
    }
    // Cada objetivo solo se mancilla una vez.
    case 'mancilla': { const o = p.objetivos.find((k) => q.u?.pos && distancia(q.u.pos, k) <= 2.6 && !p.bandos[x.lado].usosEquipo[`cupo:manc-${k.id}`]); if (o) { xs.push({ t: 'cupo', lado: x.lado, objeto: `manc-${o.id}`, n: 1 }); pm() } return si() }
    case 'putrida': { const a = d6(azar), b = d6(azar); if (q.elegido) xs.push({ t: 'curar', unidad: q.elegido, heridas: a + b === 7 ? 7 : Math.max(a, b), fuente: `vitalidad pútrida, ${a} y ${b}` }); return si() }
    case 'mayal': { const c = q.u && disco(p, q.u); for (const o of p.unidades) { const d = o.caida || o.id === q.u?.id ? null : disco(p, o); if (!c || !d || separacion(c, d) > 2) continue; const t = d3(azar); xs.push({ t: 'dano', unidad: o.id, dano: t + 2, fuente: 'mayal giratorio' }); if (t === 3 && o.lado !== x.lado && !o.fichas.veneno && o.heridas > t + 2) xs.push({ t: 'ficha', unidad: o.id, ficha: 'veneno', cambio: 1 }) } return si() }
    case 'salv': { const t = d6(azar), o = q.contra; if (o && t < agenteDe(p, o).salv) xs.push({ t: 'dano', unidad: o.id, dano: t, fuente: x.nombre.toLowerCase() }); return si() }
    case 'sinaptico': { const t = d6(azar); nota(`sale ${t}`); if (t >= p.punto * 2) pm(); else if (t < p.punto && q.u) xs.push({ t: 'dano', unidad: q.u.id, dano: t, fuente: 'enlace sináptico' }); return si() }
    case 'golpe-dorado': return si()
    case 'encarece': return si()
  }
  return si()
}
