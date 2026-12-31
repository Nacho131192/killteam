import kasrkin from '../src/data/equipos/kasrkin.json'
import plaga from '../src/data/equipos/plague-marines.json'
import type { Equipo } from '../src/tipos'
import type * as M from '../src/motor/partida'
import { ligero, NIVELES } from '../src/ia/niveles'
import { invariantes, montarSimulacion, simular } from '../src/ia/simulador'

export const K = kasrkin as unknown as Equipo, P = plaga as unknown as Equipo
export const montar = (s: number, ias: [M.Nivel, M.Nivel], eq: [Equipo, Equipo] = [K, P]) => montarSimulacion(s, ias, eq)
export const jugar = (s: number, ias: [M.Nivel, M.Nivel], eq: [Equipo, Equipo] = [K, P]) => simular(s, ias, eq)
export { invariantes }
/** Leyenda se lo piensa. Para comprobar que nada se bloquea basta con que imagine poco. */
export const leyendaLigera = () => { NIVELES.leyenda = ligero('leyenda') }
