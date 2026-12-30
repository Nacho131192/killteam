import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
// @ts-ignore: herramienta en JavaScript
import { arrancar } from '../../herramientas/nube-simulada.mjs'
import { fichar, totales, type Ficha } from '../../src/motor/historial'
import * as M from '../../src/motor/partida'
import type { FilaPerfil, ListaLocal } from '../../src/cuenta/filas'
import type { Local, Sincronizador as TS } from '../../src/cuenta/sincronizador'
import { jugar, montar } from '../simulador'

/** Navegador mínimo para que el código de sesión real funcione en Node. */
class Cajon { m = new Map<string, string>(); getItem = (k: string) => this.m.get(k) ?? null; setItem = (k: string, v: string) => { this.m.set(k, String(v)) }; removeItem = (k: string) => { this.m.delete(k) } }
let srv: Awaited<ReturnType<typeof arrancar>>, acc: typeof import('../../src/cuenta/acceso'), nube: typeof import('../../src/cuenta/nube'), Sinc: typeof TS, correos: [string, string][] = []
beforeAll(async () => {
  srv = await arrancar({ avisar: (t: string, _: string, l: string) => correos.push([t, l]) })
  vi.stubEnv('VITE_SUPABASE_URL', srv.url); vi.stubEnv('VITE_SUPABASE_KEY', 'prueba')
  vi.stubGlobal('localStorage', new Cajon()); vi.stubGlobal('window', { addEventListener: () => {} }); vi.stubGlobal('location', { origin: 'http://localhost:1', pathname: '/killteam/', hash: '' }); vi.stubGlobal('history', { replaceState: (_: unknown, __: string, u: string) => { location.hash = u.slice(u.indexOf('#')) } }); vi.stubGlobal('matchMedia', () => ({ matches: false }))
  acc = await import('../../src/cuenta/acceso'); nube = await import('../../src/cuenta/nube'); Sinc = (await import('../../src/cuenta/sincronizador')).Sincronizador
})
afterAll(() => srv.cerrar())

/** Un dispositivo con su propio almacén. */
function dispositivo() {
  const d = { fichas: [] as Ficha[], listas: [] as ListaLocal[], copias: new Map<string, M.Partida>(), perfil: null as FilaPerfil | null, caja: new Map<string, string>() }
  const local: Local = { fichas: () => d.fichas, ponerFichas: (x) => { d.fichas = x }, listas: () => d.listas, ponerListas: (x) => { d.listas = x }, copia: (f) => d.copias.get(f.clave), perfil: () => d.perfil, ponerPerfil: (p) => { d.perfil = p }, leer: (k, x) => (d.caja.has(k) ? JSON.parse(d.caja.get(k)!) : x), guardar: (k, v) => { d.caja.set(k, JSON.stringify(v)); return true } }
  return { d, local }
}
const lista = (id: string, dueno: string): ListaLocal => ({ id, nombre: 'Asalto', equipo: 'kasrkin', agentes: [{ agente: 'sargento', opcion: null }], objetos: ['guardamanos'], dueno, borrada: null })
const terminada = (s: number) => ({ ...jugar(s, ['recluta', 'recluta']).p, ias: [null, 'recluta'] as [null, M.Nivel] })

describe('acceso', () => {
  it('registra, entra, renueva el testigo caducado y sale', async () => {
    expect(await acc.registrar(' Ana@Prueba.test ', 'ceniza-1234', 'Ana')).toBe(true)
    const c = acc.credencial()!
    expect(c.correo).toBe('ana@prueba.test')
    // El servidor ha olvidado el testigo: la petición se repite sola con uno nuevo.
    srv.accesos.clear()
    expect((await nube.nubeSupabase.asegurar()).perfil.alias).toBe('Ana')
    expect(acc.credencial()!.acceso).not.toBe(c.acceso)
    // Si también falla la renovación, la sesión se cierra pero se recuerda de quién era.
    localStorage.setItem('hyc.sesion', JSON.stringify({ ...acc.credencial()!, renueva: 'usado', caduca: 0 }))
    await expect(nube.nubeSupabase.asegurar()).rejects.toMatchObject({ clase: 'sesion' })
    expect([acc.credencial(), acc.caducada()?.correo]).toEqual([null, 'ana@prueba.test'])
    await acc.entrar('ana@prueba.test', 'ceniza-1234')
    expect(acc.caducada()).toBeNull()
    await acc.salir()
    expect(acc.credencial()).toBeNull()
    await expect(nube.nubeSupabase.asegurar()).rejects.toMatchObject({ clase: 'sesion' })
  })
  it('explica los errores en claro', async () => {
    await expect(acc.entrar('ana@prueba.test', 'mala')).rejects.toMatchObject({ clase: 'aviso', message: 'El correo o la contraseña no coinciden.' })
    await expect(acc.registrar('ana@prueba.test', 'ceniza-1234', 'Otra')).rejects.toMatchObject({ codigo: 'user_already_exists' })
    srv.averia.quedan = 1; srv.averia.estado = 0
    await expect(acc.entrar('ana@prueba.test', 'ceniza-1234')).rejects.toMatchObject({ clase: 'red' })
  })
  it('el enlace del correo solo vale en el navegador que lo pidió', async () => {
    const abrir = async () => { const r = await fetch(correos.at(-1)![1], { redirect: 'manual' }); location.hash = r.headers.get('location')!.replace(/^[^#]*/, '') }
    await acc.recuperar('ana@prueba.test'); await abrir()
    expect(await acc.recogerRetorno()).toMatchObject({ tipo: 'nueva-contrasena' })
    expect(location.hash).toBe('#/cuenta')
    await acc.cambiarContrasena('hierro-9876'); await acc.salir(); await acc.entrar('ana@prueba.test', 'hierro-9876'); await acc.salir()
    await acc.recuperar('ana@prueba.test'); await abrir(); localStorage.removeItem('hyc.peticion')
    expect(await acc.recogerRetorno()).toMatchObject({ tipo: 'aviso' })
    expect(acc.credencial()).toBeNull()
  })
})
describe('sincronización entre dispositivos', () => {
  let uid = ''
  const crear = (l: Local) => new Sinc(uid, nube.nubeSupabase, l, () => {}, () => 1e9)
  beforeAll(async () => { await acc.registrar('sinc@prueba.test', 'ceniza-1234', 'Blas'); uid = acc.credencial()!.uid })
  const A = dispositivo(), B = dispositivo()
  let sa: TS, sb: TS, p: M.Partida
  it('lo jugado en uno aparece en el otro, con los mismos totales que calcula el servidor', async () => {
    p = terminada(3)
    A.d.fichas = [fichar(p, null, uid), fichar({ ...terminada(4), id: 'partida-dos' }, null, uid)]; A.d.listas = [lista(crypto.randomUUID(), uid)]
    sa = crear(A.local); sa.apuntar(`b:${p.id}`, false); sa.apuntar('b:partida-dos', false); sa.apuntar(`l:${A.d.listas[0].id}`, false)
    await sa.sincronizar()
    expect(sa.estado).toMatchObject({ fase: 'al-dia', pendientes: 0, atascadas: [] })
    sb = crear(B.local); await sb.sincronizar()
    expect(B.d.perfil?.alias).toBe('Blas'); expect(B.d.fichas).toHaveLength(2); expect(B.d.listas[0]).toMatchObject({ nombre: 'Asalto', objetos: ['guardamanos'] })
    const t = totales(B.d.fichas), n = sb.estado.totales!
    expect(n).toMatchObject({ partidas: t.partidas, victorias: t.victorias, derrotas: t.derrotas, empates: t.empates, turnos: t.turnos, objetivos: t.objetivos, puntos: t.puntos, bajas: t.bajas, bajas_sufridas: t.bajasSufridas, facciones: t.facciones, rivales: t.rivales })
  })
  it('sin conexión se acumula, sobrevive a una recarga y se envía una sola vez', async () => {
    srv.averia.quedan = 1; srv.averia.estado = 0
    A.d.fichas.push(fichar({ ...terminada(5), id: 'partida-tres' }, null, uid))
    sa.apuntar('b:partida-tres', false); sa.apuntar('b:partida-tres', false)
    await sa.sincronizar()
    expect(sa.estado).toMatchObject({ fase: 'sin-conexion', pendientes: 1 })
    sa.parar()
    sa = crear(A.local)
    expect(sa.estado.pendientes).toBe(1)
    await sa.sincronizar()
    expect(sa.estado).toMatchObject({ fase: 'al-dia', pendientes: 0 }); expect(sa.estado.totales!.partidas).toBe(3)
  })
  it('una partida en curso se retoma en otro dispositivo y el atrasado no la pisa', async () => {
    const q = { ...montar(1, ['recluta', 'recluta']).p, ias: [null, 'recluta'] as [null, M.Nivel], fase: 'tiroteo' as const, rev: 30 }
    A.d.fichas.push(fichar(q, null, uid)); A.d.copias.set(q.id, q); sa.apuntar(`b:${q.id}`, false); await sa.sincronizar()
    await sb.sincronizar()
    const f = B.d.fichas.find((x) => x.clave === q.id)!
    expect(f).toMatchObject({ estado: 'en-curso', guardada: true, rev: 30 })
    const l = M.leerPartida(await sb.traer(q.id))
    expect(l.ok && l.valor.unidades.length).toBe(q.unidades.length)
    // B avanza y sube; A, atrasado, intenta subir su copia vieja y recibe la buena.
    B.d.fichas = B.d.fichas.map((x) => (x.clave === q.id ? { ...x, rev: 55 } : x)); B.d.copias.set(q.id, { ...q, rev: 55 }); sb.apuntar(`b:${q.id}`, false); await sb.sincronizar()
    A.d.fichas = A.d.fichas.map((x) => (x.clave === q.id ? { ...x, rev: 31 } : x)); sa.apuntar(`b:${q.id}`, false); await sa.sincronizar()
    expect(A.d.fichas.find((x) => x.clave === q.id)!.rev).toBe(55)
    expect((await sa.traer(q.id) as M.Partida).rev).toBe(55)
  })
  it('borrar en uno borra en el otro', async () => {
    B.d.fichas = B.d.fichas.map((x) => (x.clave === 'partida-dos' ? { ...x, borrada: new Date().toISOString() } : x)); B.d.listas = B.d.listas.map((x) => ({ ...x, borrada: new Date().toISOString() }))
    sb.apuntar('b:partida-dos', false); sb.apuntar(`l:${B.d.listas[0].id}`, false); await sb.sincronizar(); await sa.sincronizar()
    expect([B.d.fichas, A.d.fichas].map((xs) => xs.some((x) => x.clave === 'partida-dos'))).toEqual([false, false])
    expect([A.d.listas.length, B.d.listas.length]).toEqual([0, 0])
    expect(sa.estado.totales!.partidas).toBe(2)
  })
  it('un dato que el servidor rechaza no atasca a los demás', async () => {
    A.d.fichas.push({ ...fichar(terminada(6), null, uid), clave: 'mala', puntos: 500 }, { ...fichar(terminada(6), null, uid), clave: 'buena' })
    sa.apuntar('b:mala', false); sa.apuntar('b:buena', false); await sa.sincronizar()
    expect(sa.estado).toMatchObject({ fase: 'al-dia', pendientes: 0 }); expect(sa.estado.atascadas.map((x) => x.clave)).toEqual(['b:mala'])
    expect(sa.estado.totales!.partidas).toBe(3)
  })
  it('las batallas de otra cuenta del mismo dispositivo ni se suben ni se mezclan', async () => {
    A.d.fichas.push({ ...fichar(terminada(7), null, 'otra-persona'), clave: 'ajena' }); sa.apuntar('b:ajena', false); await sa.sincronizar(); await sb.sincronizar()
    expect(B.d.fichas.some((x) => x.clave === 'ajena')).toBe(false); expect(A.d.fichas.some((x) => x.clave === 'ajena')).toBe(true)
  })
  it('con la sesión caducada avisa y conserva lo pendiente', async () => {
    const c = acc.credencial(); await acc.salir(); sa.apuntar('p', false); await sa.sincronizar()
    expect(sa.estado).toMatchObject({ fase: 'caducada', pendientes: 1 }); expect(c).not.toBeNull()
  })
})
