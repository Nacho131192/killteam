import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import catalogo from '../src/data/catalogo.json'
import misiones from '../src/data/misiones.json'
import * as M from '../src/motor/partida'
import { fichar, totales } from '../src/motor/historial'
import { migrarEquipo, VERSION_DATOS, VERSION_EQUIPO, VERSION_PARTIDA } from '../src/motor/versiones'
import { invariantes, jugar, K, montar } from './simulador'

const v2 = () => JSON.parse(readFileSync('pruebas/muestras/partida-v2.json', 'utf8'))
describe('versiones', () => {
  it('todos los datos declaran su schemaVersion', () => {
    for (const f of readdirSync('src/data/equipos')) expect(JSON.parse(readFileSync(`src/data/equipos/${f}`, 'utf8')).schemaVersion, f).toBe(VERSION_EQUIPO)
    expect([catalogo.schemaVersion, misiones.schemaVersion]).toEqual([VERSION_DATOS, VERSION_DATOS])
    expect(montar(1, ['recluta', 'recluta']).p.schemaVersion).toBe(VERSION_PARTIDA)
  })
  it('una partida real de la versión 2, con un ataque a medias, se abre y se puede seguir', () => {
    const l = M.leerPartida(v2())
    if (!l.ok) throw new Error(l.motivo)
    const p = l.valor
    expect(l.migrado).toBe(true)
    expect(p).toMatchObject({ schemaVersion: VERSION_PARTIDA, punto: 2, nombre: 'Muestra v2' })
    expect('version' in p).toBe(false)
    expect(p.asalto?.tipo).toBe('disparo')
    expect(invariantes(p)).toEqual([])
    expect(p.equipos.flatMap((e) => e.reglas).filter((r) => r.doble).map((r) => r.nombre).sort()).toEqual(['Astartes', 'Fuego rápido'])
    const q = M.aplicar(M.aplicar(p, { t: 'finAsalto' }), { t: 'terminarActivacion' })
    expect(q.rev).toBe(p.rev + 2)
  })
  it('una versión futura no se toca y se distingue de un archivo roto', () => {
    expect(M.leerPartida({ ...v2(), schemaVersion: 99 })).toEqual({ ok: false, motivo: 'nueva', version: 99 })
    for (const x of [null, 7, 'hola', [], {}, { version: 2 }, { schemaVersion: 4, unidades: [], bandos: [] }, { ...v2(), equipos: [null, null] }, { ...v2(), version: 'dos' }]) expect(M.leerPartida(x)).toMatchObject({ ok: false, motivo: 'rota' })
    expect(migrarEquipo({ ...K, schemaVersion: 9 })).toMatchObject({ ok: false, motivo: 'nueva' })
    expect(migrarEquipo({ ...K, schemaVersion: undefined })).toMatchObject({ ok: true, migrado: true })
  })
  it('una misión desconocida pasa a puntuarse a mano en vez de romper la mesa', () => { expect(M.sanear({ ...v2(), critica: 'retirada' })!.critica).toBe('mazo') })
})
describe('historial', () => {
  const { p } = jugar(3, ['recluta', 'veterano']), sola = { ...p, ias: [null, 'veterano'] as [null, M.Nivel] }
  it('la ficha cuenta lo mismo que el motor', () => {
    const f = fichar(sola, null, 'yo'), m = [M.marcador(p, 0), M.marcador(p, 1)]
    expect(f).toMatchObject({ contra: 'ia', nivelIA: 'veterano', lado: 0, estado: 'terminada', turnos: 4, puntos: m[0].total, puntosRival: m[1].total, objetivos: m[0].critica })
    expect(f.resultado).toBe(m[0].total > m[1].total ? 'victoria' : m[0].total < m[1].total ? 'derrota' : 'empate')
    const g = fichar(sola, 1, 'yo')
    expect([g.contra, g.puntos, g.bajas]).toEqual(['online', m[1].total, f.bajasSufridas])
  })
  it('no suman las que siguen en curso, las borradas ni las que no son de nadie', () => {
    const f = fichar(sola, null, null)
    expect(totales([f, { ...f, clave: 'b', borrada: 'x' }, { ...f, clave: 'c', lado: null }, { ...f, clave: 'd', estado: 'en-curso' }]).partidas).toBe(1)
    expect(fichar({ ...p, ias: ['elite', 'elite'] }, null, null).lado).toBeNull()
    expect(fichar({ ...p, ias: undefined, cuenta: null }, null, null).resultado).toBeNull()
  })
})
