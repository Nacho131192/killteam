import { describe, expect, it } from 'vitest'
import { compararConPdf, revisarArma, revisarEquipo } from '../src/motor/diagnostico'
import { CLARO, despejar, type Primitiva } from '../src/motor/proyecciones'
import { estadisticas, resumenHTML, resumenTexto } from '../src/motor/resumen'
import * as M from '../src/motor/partida'
import type { Equipo } from '../src/tipos'
import { jugar, K, montar, P } from './simulador'

describe('verificador de datos', () => {
  it('los equipos integrados no tienen nada grave', () => { for (const e of [K, P]) expect(revisarEquipo(e).filter((x) => x.gravedad === 'grave')).toEqual([]) })
  it('detecta agentes sin retrato sin tratarlos como fallo', () => {
    const xs = revisarEquipo(K, (a) => a !== K.agentes[0].id).filter((x) => x.asunto === 'retratos')
    expect(xs).toHaveLength(1)
    expect(xs[0]).toMatchObject({ agente: K.agentes[0].id, gravedad: 'nota' })
  })
  it('detecta armas sin alcance ni plantilla válidos', () => {
    const w = { id: 'x', nombre: 'Rara', tipo: 'distancia' as const, ataques: 4, impactar: 3, dano: [3, 4] as [number, number], reglas: ['Área', 'Alcance x"', 'Zumbido extraño'] }
    const xs = revisarArma(w, 'Alguien')
    expect(xs.filter((x) => x.gravedad === 'grave')).toHaveLength(2)
    expect(xs.some((x) => x.que.includes('Zumbido extraño'))).toBe(true)
    expect(revisarArma({ ...w, ataques: 0, impactar: 9, dano: [NaN, 2], reglas: [] }, '')).toHaveLength(3)
  })
  it('detecta fichas incompletas y aguanta equipos muy rotos', () => {
    const e = structuredClone(K) as Equipo
    e.agentes[0].heridas = 0; e.agentes[1].armas = []; e.ardides = []; e.composicion.total = 0
    const graves = revisarEquipo(e).filter((x) => x.gravedad === 'grave').map((x) => x.que).join(' ')
    expect(graves).toContain('Heridas'); expect(graves).toContain('No tiene armas'); expect(graves).toContain('Hay 0')
    expect(compararConPdf(K, K)).toEqual([])
    expect(compararConPdf(K, P)).toHaveLength(1)
    const otro = structuredClone(K) as Equipo
    otro.agentes[0].mov += 1; otro.agentes[0].armas[0].ataques += 1
    expect(compararConPdf(K, otro).filter((x) => x.gravedad === 'grave')).toHaveLength(2)
  })
})
describe('objetivos a la vista', () => {
  it('ningún rótulo acaba encima de un objetivo ni de otro rótulo', () => {
    const os = [{ x: 15, y: 11 }, { x: 7, y: 5.5 }], ps: Primitiva[] = [{ t: 'texto', x: 15, y: 11, s: '5" de 6"', e: 'mov' }, { t: 'texto', x: 15.2, y: 11.1, s: 'Área 2"', e: 'area' }, { t: 'texto', x: 7, y: 5, s: '12', e: 'vida' }, { t: 'circulo', x: 15, y: 11, r: 2, e: 'area' }]
    const xs = despejar(ps, os)
    expect(xs).toHaveLength(4)
    for (const x of xs) if (x.t === 'texto') for (const o of os) expect(Math.abs(o.x - x.x) >= CLARO || Math.abs(o.y - x.y) >= CLARO).toBe(true)
  })
})
describe('resumen de la batalla', () => {
  const { p } = jugar(3, ['recluta', 'recluta'])
  it('cuenta bajas y puntos como el motor', () => {
    const e = estadisticas(p)
    for (const l of [0, 1] as const) expect(e[l].bajas).toBe(p.unidades.filter((u) => u.lado !== l && u.caida).length)
    expect(e[0].dano + e[1].dano).toBeGreaterThan(20)
    expect(e[0].pulgadas).toBeGreaterThan(10)
    const t = resumenTexto(p)
    expect(t).toContain(`total ${M.marcador(p, 0).total}`)
    expect(t).toContain('Punto de inflexión 4')
  })
  it('escapa los nombres que escribe la gente', () => {
    const q = structuredClone(p)
    q.bandos[0].nombre = '<img src=x onerror=alert(1)>'; q.nombre = '</title><script>1</script>'
    const h = resumenHTML(q, ['#fff', 'red;}</style><script>'])
    expect(h).not.toMatch(/<img|<script|<\/title><scr/)
    expect(h.match(/<\/style>/g)).toHaveLength(1)
  })
  it('no revela tácticas ni primarias a mitad de batalla', () => {
    const { p } = montar(1, ['recluta', 'recluta'])
    expect(resumenTexto(p)).toContain('Secreta hasta el final')
  })
})
