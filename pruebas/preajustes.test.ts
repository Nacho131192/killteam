import { describe, expect, it } from 'vitest'
import * as M from '../src/motor/partida'
import { preajustes, revancha } from '../src/motor/preajustes'
import { semillado } from '../src/motor/azar'
import { jugar, K, P } from './simulador'

describe('listas rápidas', () => {
  it.each([K, P])('$nombre: las tres son legales y distintas entre sí', (e) => {
    const xs = preajustes(e)
    expect(xs.map((x) => x.id)).toEqual(['equilibrado', 'fuego', 'asalto'])
    for (const x of xs) { expect(M.validarLista(e, x.agentes, x.objetos), x.nombre).toEqual([]); expect(x.objetos.length).toBeLessThanOrEqual(M.maximoObjetos) }
    if (e.agentes.length > e.composicion.total) expect(new Set(xs.map((x) => JSON.stringify([x.agentes, x.objetos]))).size).toBe(3)
  })
  it('un equipo casi vacío no rompe nada', () => { expect(preajustes({ ...K, agentes: [K.agentes[0]], equipo: [], ardides: [] })).toHaveLength(3) })
})
describe('revancha', () => {
  it('repite comandos, misión y dificultad en una batalla nueva', () => {
    const { p } = jugar(5, ['recluta', 'veterano']), fin = { ...p, ias: [null, 'veterano'] as [null, M.Nivel] }, q = M.crearPartida(revancha(fin, semillado(1)))
    expect(q.id).not.toBe(p.id)
    expect(q).toMatchObject({ fase: 'despliegue', punto: 1, critica: p.critica, ias: [null, 'veterano'], schemaVersion: p.schemaVersion })
    expect(q.unidades.map((u) => [u.lado, u.agente, u.opcion, u.nombre])).toEqual(p.unidades.map((u) => [u.lado, u.agente, u.opcion, u.nombre]))
    expect(q.unidades.every((u) => !u.caida && u.heridas === M.agenteDe(q, u).heridas)).toBe(true)
    expect(q.bandos.map((b) => b.equipo)).toEqual(p.bandos.map((b) => b.equipo))
  })
})
