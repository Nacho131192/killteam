import { describe, expect, it } from 'vitest'
import { decidir, eligeContraataque, mejorMele } from '../src/ia/decidir'
import { NIVELES } from '../src/ia/niveles'
import { semillado } from '../src/motor/azar'
import * as M from '../src/motor/partida'
import { jugar, montar } from './simulador'

describe('IA contra IA', () => {
  it.each([1, 2, 3, 4, 5, 6])('veterano contra recluta, semilla %i: batalla legal hasta el final', (s) => {
    const r = jugar(s, s % 2 ? ['veterano', 'recluta'] : ['recluta', 'veterano'])
    expect(r.p.fase).toBe('fin')
    expect((r.cuenta.reposicionarse ?? 0) + (r.cuenta.correr ?? 0)).toBeGreaterThan(5)
    expect(r.cuenta.disparar ?? 0).toBeGreaterThan(2)
  })
})

describe('IA contra una persona', () => {
  it('al atacar cuerpo a cuerpo espera a que la persona elija su arma', () => {
    // El comando se sortea: se busca uno en el que alguien lleve dos armas de cuerpo a cuerpo.
    const dos = (p: M.Partida) => p.unidades.some((u) => u.lado === 0 && M.armasDe(p, u).filter((w) => w.tipo === 'cuerpo').length > 1), q = Array.from({ length: 40 }, (_, s) => montar(s + 1, ['veterano', 'veterano']).p).find(dos)!, p = structuredClone(q)
    p.ias = [null, 'veterano']; p.terreno = []; p.fase = 'tiroteo'; p.turno = 1
    p.unidades.forEach((u, i) => { u.pos = { x: u.lado ? 26 : 3, y: 1.5 + (i % 10) * 2 }; u.lista = true; u.orden = 'trabar' })
    const yo = p.unidades.find((u) => u.lado === 0 && M.armasDe(p, u).filter((w) => w.tipo === 'cuerpo').length > 1)!, ella = p.unidades.find((u) => u.lado === 1)!
    yo.pos = { x: 14, y: 11 }; ella.pos = { x: 15.6, y: 11 }
    const activa = { unidad: ella.id, pa: 1, hechas: ['combatir'], movido: 0, reaccion: false }, q2 = { ...p, activa } as M.Partida
    const a = M.nuevaLucha(q2, yo.id, { armas: [mejorMele(p, ella)!.id, mejorMele(p, yo)!.id], apoyo: [0, 0], quita: {}, manual: false }), r = { ...q2, asalto: a } as M.Partida
    expect(eligeContraataque(r, a)).toBe(true)
    expect(decidir(r, 1, 'veterano', null)).toBeNull()
    const listo = { ...r, asalto: { ...a, listos: [false, true] } } as M.Partida
    expect(decidir(listo, 1, 'veterano', null)!.sucesos[0].t).toBe('asalto')
  })
  it('la persona da paso a la defensa de la IA y nadie juega por el otro', () => {
    const { p } = montar(2, ['veterano', 'veterano']), q = { ...p, ias: [null, 'veterano'] } as M.Partida
    expect(decidir(q, 1, 'veterano', null)).toBeNull()
  })
})
describe('Leyenda', () => {
  it('no mira la táctica secreta del rival: con cualquiera decide lo mismo', () => {
    const { p: p0 } = montar(3, ['leyenda', 'leyenda'])
    let p: M.Partida = { ...p0, fase: 'tiroteo', punto: 2, turno: 0, iniciativa: 0, unidades: p0.unidades.map((u) => { const i = +u.id.split('-')[1]; return { ...u, pos: { x: u.lado ? 20 : 9, y: 2 + i * 1.9 }, orden: 'trabar' as const } }) }
    const n = { ...NIVELES.leyenda, casillas: 30, agentes: 3, futuro: { planes: 3, muestras: 1, activaciones: 2, tope: 60000, fe: 0.35 } }
    const con = (t: string) => { const bandos = [...p.bandos] as M.Partida['bandos']; bandos[1] = { ...bandos[1], tactica: t }; return decidir({ ...p, bandos }, 0, 'leyenda', null, semillado(9), n)?.sucesos }
    const a = con('cuna')
    expect(a?.length).toBeGreaterThan(0)
    for (const t of ['muralla', 'cabeza', 'ojos']) expect(con(t)).toEqual(a)
  })
})
