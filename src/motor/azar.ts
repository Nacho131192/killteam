import type { Pieza } from './geometria'
import type { Azar } from './dados'

/** Azar repetible: la misma semilla da siempre el mismo terreno. */
export const semillado = (s: number): Azar => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)

/** Campo de batalla nuevo cada vez, con simetría de giro para que sea justo para los dos bandos. */
export function terrenoAlAzar(azar: Azar): { suelo: string; terreno: Omit<Pieza, 'id'>[]; objetivos: number[][] } {
  const de = <T,>(xs: T[]) => xs[Math.floor(azar() * xs.length)], entre = (a: number, b: number) => a + azar() * (b - a), q = (n: number) => Math.round(n * 2) / 2
  const terreno: Omit<Pieza, 'id'>[] = [], objetivos = [[15, 11]]
  const lado = de([[7, 5.5], [8, 16], [6.5, 11], [15, 4], [9, 7]])
  objetivos.push(lado, [30 - lado[0], 22 - lado[1]])
  const radio = (z: { an: number; al: number }) => Math.hypot(z.an, z.al) / 2
  const cabe = (z: Omit<Pieza, 'id'>) => z.x - radio(z) > 3.6 && z.x + radio(z) < 26.4 && z.y - radio(z) > 0.6 && z.y + radio(z) < 21.4 && terreno.every((o) => Math.hypot(o.x - z.x, o.y - z.y) > radio(o) * 0.8 + radio(z) * 0.8 + 1.3) && objetivos.every(([x, y]) => Math.hypot(x - z.x, y - z.y) > radio(z) * 0.75 + 1.4) && Math.hypot(z.x - (30 - z.x), z.y - (22 - z.y)) > radio(z) * 1.7 + 1.2
  const medidas: Record<string, [number, number][]> = { muro: [[5, 0.6], [4, 0.6], [0.6, 5]], pilar: [[1.6, 1.6]], contenedor: [[3.2, 1.6], [1.6, 3.2]], plataforma: [[4, 4], [5, 3.4]], ruina: [[3, 0.6], [0.6, 3], [2.4, 0.6]] }
  const receta = de([['muro', 'muro', 'plataforma', 'contenedor', 'ruina', 'ruina', 'ruina'], ['plataforma', 'plataforma', 'pilar', 'pilar', 'ruina', 'ruina', 'contenedor'], ['muro', 'pilar', 'contenedor', 'contenedor', 'ruina', 'ruina', 'ruina', 'ruina'], ['muro', 'muro', 'muro', 'ruina', 'ruina', 'pilar', 'contenedor']])
  for (const tipo of receta) for (let i = 0; i < 60; i++) {
    const [an, al] = de(medidas[tipo]), z = { tipo, x: q(entre(4, 16)), y: q(entre(1.5, 20.5)), an, al, g: tipo === 'plataforma' ? 0 : de([0, 0, 0, 15, -20, 30, 45]) }
    if (cabe(z)) { terreno.push(z, { ...z, x: 30 - z.x, y: 22 - z.y }); break }
  }
  return { suelo: de(['losa', 'placa', 'lodo']), terreno, objetivos }
}
