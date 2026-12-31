import { describe, expect, it } from 'vitest'
import integrados from '../src/estado/integrados'
import * as A from '../src/motor/asalto'
import * as M from '../src/motor/partida'
import { abrirLucha, cerrarLucha, indukzion, jugarLucha } from '../src/motor/resolver'
import { radioPeana } from '../src/motor/geometria'
import { K } from './simulador'

const E = (id: string) => integrados.find((e) => e.id === id)!
const bando = (e: typeof K, agentes?: { agente: string; opcion: string | null }[]) => ({ nombre: e.nombre, equipo: e, tactica: 'cuna', objetos: [], agentes: agentes ?? M.listaSugerida(e) })
const crear = (e: typeof K, agentes?: { agente: string; opcion: string | null }[]) => M.crearPartida({ nombre: 'x', modo: 'tablero', mapa: 'vacio', critica: 'faros', bandos: [bando(e, agentes), bando(K)] })
/** Tiroteo con cada agente donde se pida; el resto, lejos y separado. */
function mesa(p: M.Partida, sitios: Record<string, [number, number]>, activa: string, punto = 2) {
  const q = { ...p, punto, fase: 'tiroteo' as const, iniciativa: 0 as const, turno: 0 as const, unidades: p.unidades.map((u, i) => ({ ...u, lista: true, orden: 'trabar' as const, pos: sitios[u.id] ? { x: sitios[u.id][0], y: sitios[u.id][1] } : { x: u.lado ? 28 : 2, y: 1 + (i % 11) * 1.95 } })) }
  return M.aplicar(q, { t: 'activar', unidad: activa, orden: 'trabar' })
}
const id = (p: M.Partida, agente: string) => p.unidades.find((u) => u.lado === 0 && u.agente === agente)!.id
const aplicar = (p: M.Partida, xs: M.Suceso[]) => xs.reduce((q, s) => M.aplicar(q, s), p)
const serie = (...v: number[]) => { let i = 0; return () => (v[i++ % v.length] - 0.5) / 6 }

describe('atributos según el arma', () => {
  it('el Torogrete con pavés salva a 3+ y con escudo burdo, a 4+', () => {
    for (const [opcion, salv] of [['maza-paves', 3], ['guantelete-paves', 3], ['maza-escudo', 4], ['guantelete-escudo', 4]] as const) { const p = crear(E('ratlings'), [{ agente: 'torogrete', opcion }]); expect(M.agenteDe(p, p.unidades[0]).salv).toBe(salv) }
  })
  it('el Tirador con arcabuz lleva peana grande y los demás no', () => {
    for (const agente of ['tirador-explorador-skitarii', 'tirador-de-vanguardia-skitarii']) for (const [opcion, mm] of [['arcabuz', 50], ['rifle-voltaico', 25]] as const) { const p = crear(E('hunter-clade'), [{ agente, opcion }]); expect(M.disco({ ...p, unidades: p.unidades.map((u) => ({ ...u, pos: { x: 5, y: 5 } })) }, { ...p.unidades[0], pos: { x: 5, y: 5 } })!.r).toBeCloseTo(radioPeana(mm)) }
  })
})
describe('esperar fuera de la mesa', () => {
  it('Filosierpe esconde un tercio, redondeando al alza, tenga los agentes que tenga', () => {
    const e = E('wyrmblade'), n = (k: number) => [{ agente: 'lider-neofito', opcion: e.agentes.find((a) => a.id === 'lider-neofito')!.opciones?.[0]?.id ?? null }, ...Array.from({ length: k - 1 }, () => ({ agente: 'combatiente-neofito', opcion: null }))]
    for (const [k, tope] of [[12, 4], [13, 5], [14, 5]]) {
      let p = crear(e, n(k))
      for (const u of M.vivas(p, 0)) if (!M.rechazo(p, { t: 'reserva', unidad: u.id, si: true })) p = M.aplicar(p, { t: 'reserva', unidad: u.id, si: true })
      expect(M.vivas(p, 0).filter((u) => u.reserva)).toHaveLength(tope)
    }
  })
  it('el Espolón no entra en el punto 1; en el 2 sí, con 2 PA y 4" como mucho', () => {
    const e = E('murderwing'), base = crear(e, e.agentes.filter((a) => a.max > 0).slice(0, 6).some((a) => /^espolon/.test(a.id)) ? undefined : [{ agente: 'espolon-de-la-disformidad-del-ala-asesina', opcion: null }]), esp = id(base, 'espolon-de-la-disformidad-del-ala-asesina')
    const fuera = (punto: number) => { const p = mesa(base, {}, base.unidades.find((u) => u.lado === 0)!.id, punto); return M.aplicar({ ...p, activa: null, unidades: p.unidades.map((u) => (u.id === esp ? { ...u, pos: null, reserva: true } : u)) }, { t: 'activar', unidad: esp, orden: 'trabar' }) }
    const uno = fuera(1), colocar = { t: 'colocar', unidad: esp, pos: { x: 2, y: 11 } } as const
    expect(uno.activa?.unidad).toBe(esp)
    expect(M.rechazo(uno, colocar)).toMatch(/hasta el punto 2/)
    const usado = M.aplicar(uno, { t: 'terminarActivacion' }); expect(M.unidad(usado, esp)).toMatchObject({ lista: false, reserva: true })
    const dos = fuera(2); expect(M.rechazo(dos, colocar)).toBeNull()
    const q = M.aplicar(dos, colocar)
    expect(M.paDe(q, M.unidad(q, esp))).toBe(2); expect(M.alcanceMovimiento(q, 'reposicionarse')).toBe(4)
    const tres = { ...q, punto: 3 }; expect(M.paDe(tres, M.unidad(tres, esp))).toBe(M.agenteDe(tres, M.unidad(tres, esp)).lpa)
  })
})
describe('relevo del líder', () => {
  it('con Magus, Patriarca o Primus el Comandante deja de mandar, también si caen', () => {
    const e = E('brood-brothers'), com = { agente: 'comandante-hermano-de-progenie', opcion: 'bolter' }
    const solo = crear(e, [com]); expect(M.esLider(solo, solo.unidades[0])).toBe(true)
    for (const agente of ['magus', 'patriarca', 'primus']) {
      const p = crear(e, [com, { agente, opcion: null }]), caido = { ...p, unidades: p.unidades.map((u) => (u.agente === agente ? { ...u, caida: true } : u)) }
      for (const q of [p, caido]) expect(q.unidades.filter((u) => u.lado === 0 && M.esLider(q, u)).map((u) => u.agente)).toEqual([agente])
      expect(p.unidades.filter((u) => u.lado === 1 && M.esLider(p, u))).toHaveLength(1)
    }
  })
  it('el comando sigue necesitando al Comandante', () => { const e = E('brood-brothers'), xs = M.listaSugerida(e); expect(M.validarLista(e, xs, [])).toEqual([]); expect(M.validarLista(e, xs.filter((x) => !/^comandante/.test(x.agente)), []).join()).toMatch(/líder/) })
})
describe('Demoledorez', () => {
  const e = E('wrecka-krew')
  const pelea = (dado: 'critico' | 'normal') => {
    const b = crear(e), yo = id(b, 'tronchademoledor'), p = mesa(b, { [yo]: [15, 11], '1-0': [16.8, 11], '1-1': [18.2, 11], '1-2': [22, 11] }, yo)
    let a = M.nuevaLucha(p, '1-0', { armas: ['palokabum-detonar', A.armasLucha(p, M.unidad(p, '1-0'))[0].id], apoyo: [0, 0], quita: {}, manual: false })
    a = { ...a, dados: [[{ valor: dado === 'critico' ? 6 : 3, repetido: false }], [{ valor: 5, repetido: false }]] }
    const q0 = M.aplicar(p, { t: 'asaltar', asalto: a }), q = M.aplicar(q0, abrirLucha(q0, a))
    return { yo, q, a: q.asalto as A.AsaltoLucha }
  }
  it('Detonar reparte una tirada a cada uno de los cercanos y acaba el combate', () => {
    for (const [dado, serieD, dano] of [['normal', [1, 2, 3], [7, 8, 9]], ['critico', [1, 1, 2, 2, 3, 3], [8, 10, 12]]] as const) {
      const { yo, q, a } = pelea(dado), xs = jugarLucha(q, a, { dado, hace: 'golpear' }, serie(...serieD))
      const danos = xs.filter((x) => x.t === 'dano') as Extract<M.Suceso, { t: 'dano' }>[]
      expect(danos.map((d) => d.dano)).toEqual(dano)
      expect(danos[0].unidad).toBe('1-0'); expect(danos.map((d) => d.unidad).sort()).toEqual(['1-0', '1-1', yo].sort())
      const r = aplicar(q, xs); expect((r.asalto as A.AsaltoLucha).lucha!.acabada).toBe(true)
      const f = aplicar(r, cerrarLucha(r, r.asalto as A.AsaltoLucha))
      expect(f.asalto).toBeNull(); expect(M.unidad(f, yo).usos['palokabum-detonar']).toBe(1); expect(M.unidad(f, '1-2').heridas).toBe(M.unidad(q, '1-2').heridas)
      expect(A.armasLucha(f, M.unidad(f, yo)).some((w) => w.id === 'palokabum-detonar')).toBe(false)
    }
  })
  it('bloquear con ese perfil no detona', () => { const { q, a } = pelea('normal'); expect(jugarLucha(q, a, { dado: 'normal', hace: 'bloquear', contra: 'normal' }).some((x) => x.t === 'dano')).toBe(false) })
  it('el induktor deja un marcador que hiere, estorba y se apaga', () => {
    const lista = [{ agente: 'kobeteador-petatankez', opcion: 'induktor' }, { agente: 'tronchademoledor', opcion: null }], b = crear(e, lista), p = mesa(b, { '0-0': [10, 11], '0-1': [13, 11], '1-0': [15, 14.4], '1-1': [15, 19] }, '0-0')
    const w = M.armasDe(p, M.unidad(p, '0-0')).find((x) => x.id === 'kobete-induktor')!
    // Dos éxitos (5 y 6): 3 puntos. Alcanza a quien tenga el borde de la peana a 3" del marcador, amigos incluidos.
    const xs = indukzion(p, w, { x: 15, y: 11 }, 1, serie(5, 6, 1, 2, 3, 4, 2, 5)), q = aplicar(p, xs)
    expect(q.marcadores).toMatchObject([{ tipo: 'indukzion', puntos: 3 }])
    expect((xs.filter((x) => x.t === 'dano') as { unidad: string; dano: number }[]).map((d) => [d.unidad, d.dano])).toEqual([['0-1', 1], ['1-0', 3]])
    expect(q.activa).toMatchObject({ pa: 1, hechas: ['disparar'] }); expect(A.vetoArma(q, M.unidad(q, '0-0'), w)).toBe('Agotada')
    const uno = M.unidad(q, '1-0'), lejos = M.unidad(q, '1-1')
    expect(M.movDe(q, uno)).toBe(M.agenteDe(q, uno).mov - 2); expect(M.movDe(q, lejos)).toBe(M.agenteDe(q, lejos).mov); expect([M.peorImpactar(q, uno), M.peorImpactar(q, lejos)]).toEqual([1, 0])
    let r = q
    for (const queda of [2, 1, 0]) { r = M.aplicar({ ...r, activa: null, asalto: null, fase: 'iniciativa' }, { t: 'iniciativa', ganador: 0 }); expect(r.marcadores.map((m) => m.puntos)).toEqual(queda ? [queda] : []) }
    // Como mucho 4 puntos aunque acierte los seis dados.
    expect(aplicar(p, indukzion(p, w, { x: 25, y: 3 }, 1, serie(6))).marcadores[0].puntos).toBe(4)
  })
})
