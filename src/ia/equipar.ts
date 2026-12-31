/** Coloca antes de la batalla el equipo que es terreno o marcador, como lo haría un jugador: cubriendo caminos y objetivos. */
import type { Lado } from '../tipos'
import { distancia, distanciaPieza, enDescenso, enTerritorio, type Pieza, type Punto } from '../motor/geometria'
import { clases, disco, objetosDisponibles, type Partida, type Suceso } from '../motor/partida'
import type { Ajuste } from './niveles'

const MEDIDAS: Record<string, [number, number]> = { alambre: [3, 0.5], barricada: [2.6, 0.6], 'barricada-pesada': [2.6, 0.8] }
/** Los sucesos de colocarlo todo, o null si no queda nada. */
export function equipar(p: Partida, yo: Lado, n: Ajuste, azar: () => number): Suceso[] | null {
  const b = p.bandos[yo], xs: Suceso[] = [], puestas: Punto[] = [], suyos = p.objetivos.filter((o) => (yo ? o.x >= 12 : o.x <= 18)), frente = (q: Punto) => (yo ? 30 - q.x : q.x)
  for (const o of objetosDisponibles(p.equipos[yo]).filter((k) => b.equipo.includes(k.id) && (k.marcador || k.terreno))) {
    const clave = `puesto:${o.id}`, faltan = (o.id === 'u-barricadas' ? 2 : 1) - (b.usosEquipo[clave] ?? 0), m = o.terreno ? MEDIDAS[o.terreno] : null, tipo = o.terreno ?? o.marcador!
    for (let k = 0; k < faltan; k++) {
      let mejor: { q: Punto; v: number } | null = null
      for (let i = 0; i < 14; i++) for (let j = 0; j < 20; j++) {
        const x = 1.6 + i, q = { x: yo ? 30 - x : x, y: 1.6 + j }, d = { ...q, r: m ? 1.35 : 0.6 }
        if (!enTerritorio(d, yo) || (tipo === 'barricada-pesada' && !enDescenso(d, yo, 7)) || p.terreno.some((z) => clases[z.tipo] && distanciaPieza(q, z) < 2 + (m ? 0.6 : 0.4)) || puestas.some((z) => distancia(z, q) < 3.4) || p.marcadores.some((z) => distancia(z, q) < 2.6) || p.objetivos.some((z) => distancia(z, q) < 2.2) || p.unidades.some((u) => { const e = u.pos && disco(p, u); return e && distancia(e, q) < e.r + d.r + 0.1 })) continue
        const meta = Math.min(...suyos.map((z) => distancia(z, q)), 9)
        // Barricadas junto a los objetivos propios; alambre y minas, por donde vendrá el rival; el resto, a mano y a salvo.
        const v = (tipo === 'alambre' || tipo === 'minas' ? 1.4 * frente(q) * 0.12 - meta * 0.35 : m ? -meta * 0.45 + Math.min(frente(q), 11) * 0.08 : -Math.abs(frente(q) - 5) * 0.3 - Math.abs(q.y - 11) * 0.05) + azar() * (0.3 + n.ruido * 3)
        if (!mejor || v > mejor.v) mejor = { q, v }
      }
      xs.push({ t: 'usarObjeto', lado: yo, objeto: clave })
      if (!mejor) continue
      puestas.push(mejor.q)
      xs.push(m ? { t: 'pieza', pieza: { id: `e${yo}${xs.length}${Math.floor(azar() * 1e6).toString(36)}`, tipo, x: mejor.q.x, y: mejor.q.y, an: m[0], al: m[1], g: 90 } as Pieza } : { t: 'marcador', tipo, lado: yo, pos: mejor.q, unico: true })
    }
  }
  return xs.length ? xs : null
}
