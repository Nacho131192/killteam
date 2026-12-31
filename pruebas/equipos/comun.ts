import { describe, expect, it } from 'vitest'
import catalogo from '../../src/data/catalogo.json'
import todos from '../../src/estado/integrados'
import { comandoIA } from '../../src/ia/decidir'
import { ORDEN_NIVELES } from '../../src/ia/niveles'
import { semillado } from '../../src/motor/azar'
import { revisarEquipo } from '../../src/motor/diagnostico'
import * as M from '../../src/motor/partida'
import { preajustes } from '../../src/motor/preajustes'
import type { Equipo } from '../../src/tipos'
import { jugar, leyendaLigera } from '../simulador'

leyendaLigera()

export const equipos = [...todos].sort((a, b) => a.id.localeCompare(b.id))
const legal = (e: Equipo, l: { agentes: M.SeleccionAgente[]; objetos: string[] }) => M.validarLista(e, l.agentes, l.objetos)

/** Cada equipo del catálogo está completo, forma comandos legales y la IA lo lleva hasta el final, en los dos bandos. */
export function porEquipo(n: number, de: number) {
  const mios = equipos.filter((_, i) => i % de === n), rondas = Number(process.env.RONDAS ?? 1), base = Number(process.env.SEMILLA ?? 1)
  describe(`equipos ${n + 1} de ${de}`, () => {
    if (!n) it('están todos los del catálogo', () => expect(equipos.map((e) => e.id)).toEqual(catalogo.equipos.map((e) => e.id).sort()))
    it.each(mios.map((e) => [e.nombre, e] as const))('%s: ficha y comandos', (_, e) => {
      expect(e.origen).toBe('integrado')
      expect(revisarEquipo(e).filter((x) => x.gravedad === 'grave')).toEqual([])
      expect(e.ardides.filter((a) => a.fase === 'estrategia').length).toBeGreaterThanOrEqual(4)
      expect(e.ardides.filter((a) => a.fase === 'tiroteo').length).toBeGreaterThanOrEqual(4)
      expect(legal(e, { agentes: M.listaSugerida(e), objetos: [] })).toEqual([])
      for (const x of preajustes(e)) expect(legal(e, x)).toEqual([])
      for (let s = 0; s < 20; s++) expect(legal(e, comandoIA(e, ORDEN_NIVELES[s % ORDEN_NIVELES.length], semillado(s * 53 + 7)))).toEqual([])
    })
    it.each(mios.flatMap((e) => Array.from({ length: rondas }, (_, r) => [e.nombre, r, e] as const)))('%s: batallas completas, ronda %i', (_, r, e) => {
      const i = equipos.indexOf(e), s = base + i * 97 + r * 4001, rival = equipos[(i + 7 + r * 11) % equipos.length], niveles = [ORDEN_NIVELES[(i + r) % ORDEN_NIVELES.length], ORDEN_NIVELES[(i + r + 2) % ORDEN_NIVELES.length]] as [M.Nivel, M.Nivel]
      const b = r % 2 ? jugar(s, niveles, [rival, e]) : jugar(s, niveles, [e, rival])
      expect(b.p.fase).toBe('fin')
      const l = M.leerPartida(JSON.parse(JSON.stringify(b.p)))
      expect(l.ok && M.marcador(l.valor, 0)).toEqual(M.marcador(b.p, 0))
    })
  })
}
