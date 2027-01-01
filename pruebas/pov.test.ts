/** La cámara de punto de vista y la escenografía dicen lo mismo que el motor de reglas. */
import * as T from 'three'
import { describe, expect, it } from 'vitest'
import misiones from '../src/data/misiones.json'
import { mirar, puedeMirar } from '../src/motor/mirada'
import { dentro, primerCorte, type Pieza } from '../src/motor/geometria'
import * as M from '../src/motor/partida'
import { clases, otro, vivas } from '../src/motor/partida'
import { vetoBlanco, visionDe } from '../src/motor/asalto'
import { ALTO_REAL } from '../src/tablero/pov3d'
import { ALTURA, construirPieza } from '../src/tablero/terreno3d'
import type { Materiales } from '../src/tablero/materiales3d'
import { azarDe } from '../src/tablero/taller3d'
import { K, P } from './simulador'

const mats = new Proxy({} as Record<string, T.Material>, { get: (o, k: string) => (o[k] ??= new T.MeshBasicMaterial({ side: T.DoubleSide })), ownKeys: (o) => Reflect.ownKeys(o) }) as unknown as Materiales
const levantar = (ps: Pieza[]) => { const g = new T.Group(); for (const z of ps) { const k = construirPieza(z, mats, 1); k.position.set(z.x - 15, 0, z.y - 11); k.rotation.y = (-z.g * Math.PI) / 180; const a = ALTO_REAL[z.tipo]; if (a) k.scale.y = a / ALTURA[z.tipo]; k.userData.pieza = z.id; g.add(k) } g.updateMatrixWorld(true); return g }

describe('lo que se ve coincide con la regla', () => {
  for (const mapa of misiones.mapas.filter((m) => m.id !== 'vacio')) it(`muros y pilares de ${mapa.id} tapan exactamente su huella`, () => {
    const ps = (mapa as unknown as { terreno: Pieza[] }).terreno.map((z, i) => ({ ...z, id: z.id ?? `z${i}` })), tapan = ps.filter((z) => clases[z.tipo].tapa)
    const g = levantar(tapan), r = azarDe(mapa.id), rayo = new T.Raycaster()
    const mal: string[] = []
    let tapados = 0, libres = 0
    for (let i = 0; i < 420; i++) {
      // Mitad de los tiros, al azar por la mesa; la otra mitad, rozando un muro, que es donde se equivocaría.
      const z = tapan[Math.floor(r() * tapan.length)], cerca = i % 2 === 0
      const a = { x: cerca ? z.x + (r() - 0.5) * 12 : 1 + r() * 28, y: cerca ? z.y + (r() - 0.5) * 12 : 1 + r() * 20 }, b = { x: cerca ? z.x + (r() - 0.5) * 9 : 1 + r() * 28, y: cerca ? z.y + (r() - 0.5) * 9 : 1 + r() * 20 }
      // Nadie está dentro de un muro.
      if (tapan.some((q) => dentro(a, q) || dentro(b, q))) continue
      const regla = tapan.some((q) => primerCorte(a, b, q) !== null)
      // Roce de canto: a menos de 5 centésimas de pulgada no hay respuesta que dar por buena a simple vista.
      const roce = (d: number) => tapan.some((q) => primerCorte(a, b, { ...q, an: q.an + d, al: q.al + d }) !== null)
      if (roce(0.1) !== roce(-0.1)) continue
      // Peor caso: de pie sobre una plataforma y mirando a una cabeza a la misma altura.
      const alto = i % 3 ? 1.5 : 3.4, de = new T.Vector3(a.x - 15, alto, a.y - 11), fin = new T.Vector3(b.x - 15, alto, b.y - 11), l = de.distanceTo(fin)
      rayo.set(de, fin.clone().sub(de).normalize()); rayo.far = l
      const choca = rayo.intersectObject(g, true).length > 0
      if (regla) tapados++; else libres++
      if (choca !== regla) mal.push(`${regla ? 'la regla tapa y se ve' : 'la regla deja ver y se tapa'}: ${JSON.stringify({ a, b, alto })} ${rayo.intersectObject(g, true)[0]?.point.toArray().map((v) => v.toFixed(2)) ?? ''}`)
    }
    expect(tapados).toBeGreaterThan(40); expect(libres).toBeGreaterThan(40)
    expect(mal).toEqual([])
  })
  it('nada de lo que no tapa sube por encima de los ojos de quien está en el suelo', () => {
    for (const [t, c] of Object.entries(clases)) if (!c.tapa) expect(ALTURA[t], t).toBeLessThanOrEqual(1.3)
  })
})

describe('mirada', () => {
  let p = M.crearPartida({ nombre: 'Mirada', modo: 'tablero', mapa: 'nave', critica: 'faros', bandos: [K, P].map((e) => ({ nombre: e.nombre, equipo: e, agentes: M.listaSugerida(e), objetos: [], tactica: 'cuna' })) as unknown as [M.AltaBando, M.AltaBando] })
  // Repartidos por toda la mesa, con órdenes distintas, para que salgan todos los casos.
  const r = azarDe('mirada'); p = { ...p, fase: 'tiroteo', unidades: p.unidades.map((u, i) => ({ ...u, pos: { x: 2 + r() * 26, y: 2 + r() * 18 }, orden: i % 2 ? 'ocultar' : 'trabar' })) }
  it('repite lo que dicen visionDe y vetoBlanco, sin cálculos propios', () => {
    let n = 0
    for (const yo of p.unidades) {
      if (!puedeMirar(p, yo)) continue
      const m = mirar(p, yo)
      expect(m.vistos).toHaveLength(vivas(p, otro(yo.lado)).filter((u) => u.pos).length)
      for (const x of m.vistos) {
        const v = visionDe(p, yo, x.u)!, veto = m.arma ? vetoBlanco(p, yo, m.arma, x.u) : null
        expect(x.v).toEqual(v)
        expect(x.estado === 'tapado').toBe(!v.visible)
        expect(x.valido).toBe(!!m.arma && v.visible && !veto)
        if (x.estado === 'cubierto') expect(v.cubierto).toBe(true)
        if (x.estado === 'libre') expect(v.cubierto || v.ofuscado || !!veto).toBe(false)
        n++
      }
    }
    expect(n).toBeGreaterThan(8)
  })
  it('mirar no cambia la partida', () => { const antes = JSON.stringify(p); for (const u of p.unidades) if (puedeMirar(p, u)) mirar(p, u); expect(JSON.stringify(p)).toBe(antes) })
})
