/** Los clips de Blender valen para cualquier figura de su familia y la mano no se despega del arma. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { describe, expect, it } from 'vitest'
import { Animador, type Gesto } from '../src/tablero/animador3d'
import type { Molde } from '../src/tablero/miniaturas'

const RUTA = 'public/miniaturas/', GESTOS: Gesto[] = ['reposo', 'apuntar', 'disparo', 'golpe', 'impacto', 'caer', 'celebrar', 'mover']
const leer = async (f: string) => { const b = readFileSync(f); return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '')).animations }
const indice = JSON.parse(readFileSync(`${RUTA}indice.json`, 'utf8')) as { equipos: Record<string, { agentes: Record<string, { familia?: string }> }> }

describe('clips', () => {
  for (const f of readdirSync(`${RUTA}clips`)) it(`${f} trae todos los gestos y los bucles cierran`, async () => {
    const cs = await leer(`${RUTA}clips/${f}`)
    for (const g of GESTOS) expect(cs.map((c) => c.name)).toContain(g)
    for (const c of cs) for (const t of c.tracks) {
      const n = t.getValueSize(), v = t.values, ini = [...v.slice(0, n)], fin = [...v.slice(-n)]
      if (n === 4) for (let i = 0; i < v.length; i += 4) expect(Math.hypot(v[i], v[i + 1], v[i + 2], v[i + 3])).toBeCloseTo(1, 3)
      // Un bucle que no cierra da un tirón en cada vuelta; un gesto que no acaba en reposo, al terminar.
      if (c.name === 'reposo' || c.name === 'mover') fin.forEach((x, i) => expect(Math.abs(x - ini[i])).toBeLessThan(0.02))
      if (['disparo', 'recarga', 'golpe', 'impacto', 'celebrar'].includes(c.name)) (n === 4 ? [fin[0], fin[1], fin[2]] : fin).forEach((x) => expect(Math.abs(x), `${c.name} ${t.name}`).toBeLessThan(0.03))
    }
  })
  it('cada figura publicada tiene los clips de su familia', () => { for (const e of Object.values(indice.equipos)) for (const a of Object.values(e.agentes)) if (a.familia) expect(existsSync(`${RUTA}clips/${a.familia}.glb`), a.familia).toBe(true) })
})

describe('animador', () => {
  const H: [string, number, number, number, number][] = [['raiz', -1, 0, 0, 0], ['pelvis', 0, 0, 0.9, 0], ['pecho', 1, 0, 0.15, 0], ['cabeza', 2, 0, 0.4, 0], ['hombro_d', 2, -0.1, 0.3, 0], ['brazo_d', 4, -0.1, 0, 0], ['ante_d', 5, -0.08, -0.22, -0.05], ['mano_d', 6, 0.1, 0.02, 0.24], ['arma_d', 7, 0, 0, 0], ['hombro_i', 2, 0.1, 0.3, 0], ['brazo_i', 9, 0.1, 0, 0], ['ante_i', 10, 0.05, -0.2, 0.1], ['mano_i', 11, -0.12, 0.04, 0.22]]
  const molde = (clips: T.AnimationClip[]): Molde => {
    const g = new T.BoxGeometry(0.4, 1.7, 0.3).translate(0, 0.85, 0), n = g.attributes.position.count
    g.setAttribute('skinIndex', new T.BufferAttribute(new Uint8Array(n * 4).fill(0), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(new Float32Array(n * 4).map((_, i) => (i % 4 ? 0 : 1)), 4))
    return { niveles: [g], clips, huesos: H.map(([nombre, padre, x, y, z]) => ({ nombre, padre, pos: new T.Vector3(x, y, z) })), normal: null, orm: null, color: null, pintura: {} as never, ficha: { ojo: 1.6, alto: 1.7, clase: 'tropa', cabeza: '', oficio: '', peana: 28, tris: [], dos: 1 } }
  }
  it('la mano izquierda sigue en el arma y todos los gestos vuelven al reposo', async () => {
    const a = new Animador(molde(await leer(`${RUTA}clips/humano.glb`)), new T.MeshBasicMaterial(), 1), caja = new T.Group(), h = (n: string) => a.malla.skeleton.bones.find((b) => b.name === n)!.getWorldPosition(new T.Vector3())
    // Girada y a otra escala, como en la mesa.
    caja.rotation.y = 1.1; caja.scale.setScalar(1.12); caja.add(a.malla); caja.updateMatrixWorld(true); a.avanzar(0)
    const lejos = () => { caja.updateMatrixWorld(true); return h('mano_i').distanceTo(h('arma_d')) }, base = lejos()
    for (const g of ['apuntar', 'disparo', 'impacto', 'golpe'] as const) { a.gesto(g); for (let i = 0; i < 20; i++) { a.avanzar(0.05); expect(Math.abs(lejos() - base), g).toBeLessThan(0.03) } for (let i = 0; i < 60; i++) a.avanzar(0.05); expect(a.activo, g).toBe(false) }
    a.gesto('recarga'); let suelta = 0; for (let i = 0; i < 30; i++) { a.avanzar(0.05); suelta = Math.max(suelta, Math.abs(lejos() - base)) } expect(suelta).toBeGreaterThan(0.03)
    for (const b of a.malla.skeleton.bones) expect(b.quaternion.toArray().every(Number.isFinite)).toBe(true)
  })
  it('quien cae no se levanta con otro gesto, y deshacer sí lo levanta', async () => {
    const a = new Animador(molde(await leer(`${RUTA}clips/humano.glb`)), new T.MeshBasicMaterial(), 0), raiz = a.malla.skeleton.bones[0]
    a.gesto('caer'); for (let i = 0; i < 40; i++) a.avanzar(0.05); const tumbado = Math.abs(raiz.quaternion.x); expect(tumbado).toBeGreaterThan(0.5)
    a.gesto('impacto'); a.avanzar(0.1); expect(Math.abs(raiz.quaternion.x)).toBeCloseTo(tumbado, 2)
    a.levantar(); expect(Math.abs(raiz.quaternion.x)).toBeLessThan(0.05)
  })
})

describe('cascos', () => {
  it('en los dos comandos de la caja todos llevan un yelmo cerrado, y ninguno repite', () => {
    const e = (JSON.parse(readFileSync(`${RUTA}indice.json`, 'utf8')) as { equipos: Record<string, { agentes: Record<string, { firma: string }> }> }).equipos
    for (const id of ['angels-of-death', 'plague-marines']) {
      const cs = Object.values(e[id].agentes).map((a) => a.firma.split('|')[8])
      for (const c of cs) expect(c).toMatch(/^(servo|yelmo|plaga)/)
      expect(new Set(cs).size).toBe(cs.length)
    }
  })
})
