import { describe, expect, it } from 'vitest'
import kasrkin from '../src/data/equipos/kasrkin.json'
import plaga from '../src/data/equipos/plague-marines.json'
import type { Equipo } from '../src/tipos'
import * as M from '../src/motor/partida'
import { Sincronia, type Fase } from '../src/red/sincronia'
import { ErrorRed, type Transporte } from '../src/red/transporte'
import { aligerar, sinEquipos } from '../src/red/ligero'
import { desempaquetar, empaquetar } from '../src/red/paquete'

const K = kasrkin as unknown as Equipo, P = plaga as unknown as Equipo
const partida = () => { let p = M.crearPartida({ nombre: 'red', modo: 'mesa', mapa: 'nave', critica: 'faros', bandos: [{ nombre: 'A', equipo: K, agentes: M.listaSugerida(K), objetos: [], tactica: 'cuna' }, { nombre: 'B', equipo: P, agentes: M.listaSugerida(P), objetos: [], tactica: 'cuna' }] }); p = M.aplicar(p, { t: 'iniciativa', ganador: 0 }); p = M.aplicar(p, { t: 'pasar', lado: 0 }); return M.aplicar(p, { t: 'pasar', lado: 1 }) }
/** Servidor en memoria con la misma regla de versiones que la base de datos. */
function servidor(p: M.Partida) {
  const s = { version: 1, estado: JSON.stringify(sinEquipos(p)), caido: false }
  const red = <T,>(f: () => T) => new Promise<T>((ok, mal) => setTimeout(() => (s.caido ? mal(new ErrorRed('red', 'caído')) : ok(f())), 3))
  const t = { disponible: true, leer: (_c: string, _t: string, d: number) => red(() => ({ version: s.version, lado: 0 as const, estado: s.version > d ? JSON.parse(s.estado) : undefined })), guardar: (_c: string, _t: string, v: number, e: unknown) => red(() => { if (v !== s.version) return { ok: false, version: s.version, estado: JSON.parse(s.estado) }; s.version++; s.estado = JSON.stringify(e); return { ok: true, version: s.version } }) } as unknown as Transporte
  return { s, t }
}
function cliente(t: Transporte, p: M.Partida) {
  const c = { p, fase: 'al-dia' as Fase, s: null as unknown as Sincronia, hacer(x: M.Suceso) { if (!M.rechazo(c.p, x)) { c.p = M.aplicar(c.p, x); c.s.encolar(x) } } }
  c.s = new Sincronia(t, 'ABCDEF', 'x', 1, [K, P], { actual: () => c.p, recibir: (q) => { c.p = q }, fase: (f) => { c.fase = f }, error: () => {} })
  return c
}
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('partida online', () => {
  it('dos jugadores que escriben a la vez acaban con el mismo estado y sin perder jugadas', async () => {
    const p = partida(), { t } = servidor(p), a = cliente(t, p), b = cliente(t, p)
    a.hacer({ t: 'dano', unidad: '1-0', dano: 3, fuente: 'A' })
    b.hacer({ t: 'dano', unidad: '0-1', dano: 2, fuente: 'B' })
    b.hacer({ t: 'ficha', unidad: '0-2', ficha: 'veneno', cambio: 1 })
    await espera(260); await a.s.tirar(); await b.s.tirar(); await espera(20)
    for (const c of [a, b]) { expect(M.unidad(c.p, '1-0').heridas).toBe(12); expect(M.unidad(c.p, '0-1').heridas).toBe(6); expect(M.unidad(c.p, '0-2').fichas.veneno).toBe(1) }
    expect(a.s.version).toBe(b.s.version)
    a.s.parar(); b.s.parar()
  })
  it('descarta la jugada que deja de ser válida al llegar la del rival', async () => {
    const p = partida(), { t } = servidor(p), a = cliente(t, p), b = cliente(t, p)
    a.hacer({ t: 'activar', unidad: '0-0', orden: 'trabar' }); await a.s.empujar()
    b.hacer({ t: 'activar', unidad: '0-1', orden: 'trabar' }); await b.s.empujar()
    expect(b.p.activa?.unidad).toBe('0-0')
    expect(b.s.pendientes).toBe(0)
    a.s.parar(); b.s.parar()
  })
  it('aguanta un corte y envía lo pendiente al volver', async () => {
    const p = partida(), { s, t } = servidor(p), a = cliente(t, p)
    s.caido = true
    a.hacer({ t: 'dano', unidad: '1-0', dano: 4, fuente: 'A' }); await a.s.empujar()
    expect(a.fase).toBe('sin-conexion')
    s.caido = false
    await a.s.tirar()
    expect(JSON.parse(s.estado).unidades.find((u: M.Unidad) => u.id === '1-0').heridas).toBe(11)
    expect(a.fase).toBe('al-dia')
    a.s.parar()
  })
  it('deshacer mientras un envío viaja llega igual al servidor', async () => {
    const p = partida(), { s, t } = servidor(p), a = cliente(t, p)
    a.hacer({ t: 'dano', unidad: '1-0', dano: 4, fuente: 'A' })
    const envio = a.s.empujar()
    a.p = { ...p, rev: a.p.rev + 1 }; a.s.forzar()
    a.hacer({ t: 'ficha', unidad: '0-2', ficha: 'veneno', cambio: 1 })
    await envio; await espera(60)
    const q = JSON.parse(s.estado)
    expect(q.unidades.find((u: M.Unidad) => u.id === '1-0').heridas).toBe(15)
    expect(q.unidades.find((u: M.Unidad) => u.id === '0-2').fichas.veneno).toBe(1)
    expect(a.s.pendientes).toBe(0)
    a.s.parar()
  })
  it('lo que se juega mientras un envío falla no se pierde', async () => {
    const p = partida(), { s, t } = servidor(p), a = cliente(t, p)
    s.caido = true
    a.hacer({ t: 'dano', unidad: '1-0', dano: 1, fuente: 'A' }); const envio = a.s.empujar()
    a.hacer({ t: 'dano', unidad: '1-0', dano: 1, fuente: 'A' }); await envio
    expect(a.s.pendientes).toBe(2)
    s.caido = false; await a.s.tirar(); await espera(20)
    expect(JSON.parse(s.estado).unidades.find((u: M.Unidad) => u.id === '1-0').heridas).toBe(13)
    expect(a.fase).toBe('al-dia'); a.s.parar()
  })
  it('los textos de un equipo importado no viajan', () => {
    const e = aligerar({ ...K, origen: 'importado' })
    expect(e.ardides.every((x) => x.texto === '')).toBe(true)
    expect(e.agentes[0].armas).toEqual(K.agentes[0].armas)
    expect(aligerar(K)).toBe(K)
  })
})
describe('paquetes de turno', () => {
  it('ida y vuelta, con firma', async () => {
    const p = partida(), x = await empaquetar(p, 0, 'ceniza')
    expect(x.length).toBeLessThan(60000)
    const r = await desempaquetar(`  ${x}\n`, 'Ceniza')
    expect(r.partida.unidades).toEqual(p.unidades)
    expect(r.rev).toBe(p.rev)
    await expect(desempaquetar(x, 'otra')).rejects.toThrow(/firma/)
    await expect(desempaquetar(x.slice(0, -40), 'ceniza')).rejects.toThrow(/dañado|firma/)
    await expect(desempaquetar('hola')).rejects.toThrow(/no es un paquete/)
  })
})
