import { describe, expect, it } from 'vitest'
import { aFilaBatalla, deFilaBatalla } from '../src/cuenta/filas'
import { fichar, hoja, porcentaje, type Ficha } from '../src/motor/historial'
import * as M from '../src/motor/partida'
import { jugar } from './simulador'

const fin = jugar(5, ['recluta', 'recluta']).p
const f = (i: number, x: Partial<Ficha>): Ficha => ({ ...fichar({ ...fin, id: `b${i}`, ias: [null, 'tactico'] }, null, null, `2026-01-${String(i + 10)}T10:00:00.000Z`), ...x })

describe('perfil', () => {
  it('una batalla terminada guarda su resumen y viaja a la nube sin perder nada', () => {
    const p = { ...fin, ias: [null, 'recluta'] as [M.Nivel | null, M.Nivel | null] }, x = fichar(p, null, 'ana'), r = x.resumen!, m = M.marcador(p, 0)
    expect(r.pv[0].reduce((a, b) => a + b, 0)).toBe(m.total)
    expect(x.puntos).toBe(m.total)
    expect(r.pie[0]).toBe(p.unidades.filter((u) => u.lado === 0 && !u.caida).length)
    expect(r.dano[0]).toBeGreaterThan(0)
    expect(JSON.stringify(r).length).toBeLessThan(3500)
    expect(deFilaBatalla(JSON.parse(JSON.stringify(aFilaBatalla(x, null))), 'ana').resumen).toEqual(r)
  })
  it('a medias, o sin nadie identificado, no hay resumen ni resultado', () => {
    expect(fichar({ ...fin, fase: 'tiroteo', ias: [null, 'recluta'] }, null, null).resumen).toBeUndefined()
    expect(fichar(fin, null, null).resultado).toBeNull()
  })
  it('la hoja separa equipos, niveles y personas, y cuenta rachas por fecha', () => {
    const v = { resultado: 'victoria' as const, puntos: 12, puntosRival: 5 }, d = { resultado: 'derrota' as const, puntos: 4, puntosRival: 9 }
    const h = hoja([f(4, { ...v, puntos: 20 }), f(1, v), f(2, { ...d, nivelIA: 'leyenda' }), f(3, { ...v, contra: 'online', nivelIA: null }), f(5, { ...v, equipo: 'otro' }), f(6, { ...d, borrada: 'x' }), f(7, { estado: 'en-curso', resultado: null })])
    expect(h.total).toMatchObject({ partidas: 5, victorias: 4, derrotas: 1, empates: 0 })
    expect(porcentaje(h.total)).toBe(80)
    expect([h.racha, h.mejorRacha]).toEqual([3, 3])
    expect(h.niveles.leyenda).toMatchObject({ partidas: 1, derrotas: 1 })
    expect(h.online.partidas).toBe(1)
    expect(h.facciones.map(([, t]) => t.partidas)).toEqual([4, 1])
    expect(h.mejorVictoria?.puntos).toBe(20)
    expect(h.forma.map((x) => x.clave)).toEqual(['b1', 'b2', 'b3', 'b4', 'b5'])
  })
  it('sin batallas no divide por cero', () => { const h = hoja([]); expect(porcentaje(h.total)).toBe(0); expect(h.mejorVictoria).toBeNull() })
})
