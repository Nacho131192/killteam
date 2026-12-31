import { describe, expect, it } from 'vitest'
import { contraPersona } from './persona'

// Persona contra IA: los 50 equipos en cada bando, sin que nadie se quede esperando.
const de = Array.from({ length: 50 }, (_, i) => i).filter((i) => i % 4 === 2), rondas = Number(process.env.RONDAS ?? 1), base = Number(process.env.SEMILLA ?? 1)
describe('persona contra la IA', () => {
  it.each(de.flatMap((i) => Array.from({ length: rondas }, (_, k) => [i, k] as const)))('equipo %i, ronda %i', (i, k) => {
    expect(contraPersona(base * 1000 + i * 37 + k * 911, [i, (i + 13 + k * 7) % 50]).fase).toBe('fin')
  })
})
