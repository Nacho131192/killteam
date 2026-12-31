import { beforeAll, describe, expect, it } from 'vitest'
import { base } from './base'

let b: Awaited<ReturnType<typeof base>>, ana: string, blas: string
const batalla = (clave: string, x: Record<string, unknown> = {}) => ({ clave, nombre: 'Prueba', modo: 'tablero', contra: 'ia', nivel_ia: 'veterano', lado: 0, equipo: 'kasrkin', equipo_rival: 'plague-marines', critica: 'faros', mapa: 'nave', estado: 'terminada', resultado: 'victoria', turnos: 4, puntos: 12, puntos_rival: 7, objetivos: 5, bajas: 3, bajas_sufridas: 2, rev: 10, ...x })
const guardar = (uid: string | null, fila: Record<string, unknown>) => { const ks = Object.keys(fila); return b.como(uid, `insert into public.matches (${ks.join()}) values (${ks.map((_, i) => `$${i + 1}`).join()}) on conflict (user_id, clave) do update set ${ks.map((k) => `${k} = excluded.${k}`).join()} returning *`, Object.values(fila).map((v) => (v && typeof v === 'object' ? JSON.stringify(v) : v))) }
const totales = async (uid: string) => (await b.como<Record<string, never>>(uid, 'select * from public.player_stats'))[0]

beforeAll(async () => { b = await base(); ana = await b.alta('ana@prueba.test'); blas = await b.alta('blas@prueba.test') })
describe('alta de cuentas', () => {
  it('crea perfil y totales al registrarse desde la app', async () => {
    expect(await b.como(ana, 'select alias from public.profiles')).toEqual([{ alias: 'ana' }])
    expect((await totales(ana)).partidas).toBe(0)
  })
  it('no toca los registros de otras apps del mismo proyecto, y los crea si entran aquí', async () => {
    const otro = await b.alta('erebo@prueba.test', { personaje: 'x' })
    expect(await b.como(otro, 'select * from public.profiles')).toEqual([])
    const [r] = await b.como<{ r: { perfil: { alias: string } } }>(otro, `select public.hyc_asegurar_cuenta('  Lucía  ') as r`)
    expect(r.r.perfil.alias).toBe('Lucía')
    await b.como(otro, `select public.hyc_asegurar_cuenta('Otra')`)
    expect(await b.como(otro, 'select alias from public.profiles')).toEqual([{ alias: 'Lucía' }])
  })
  it('un alias imposible no impide crear la cuenta', async () => { const id = await b.alta('raro@prueba.test', { app: 'hierro-y-ceniza', alias: ' ' }); expect(await b.como(id, 'select alias from public.profiles')).toEqual([{ alias: 'Comandante' }]) })
})
describe('aislamiento', () => {
  it('sin sesión no se llega a nada', async () => {
    for (const t of ['profiles', 'player_stats', 'roster_presets', 'matches']) await expect(b.como(null, `select * from public.${t}`)).rejects.toThrow(/permission denied/)
    await expect(b.como(null, `select public.hyc_asegurar_cuenta()`)).rejects.toThrow(/permission denied/)
    await expect(guardar(null, batalla('sin-sesion'))).rejects.toThrow(/permission denied/)
  })
  it('nadie ve, edita ni suplanta lo de otra persona', async () => {
    await guardar(ana, batalla('privada'))
    await b.como(ana, `insert into public.roster_presets (nombre, equipo, agentes) values ('Mía', 'kasrkin', '[]')`)
    for (const t of ['matches', 'roster_presets']) expect(await b.como(blas, `select * from public.${t}`)).toEqual([])
    expect(await b.como(blas, `update public.matches set puntos = 99 returning id`)).toEqual([])
    expect(await b.como(blas, `delete from public.roster_presets returning id`)).toEqual([])
    expect(await b.como(blas, `update public.profiles set alias = 'Pirata' where id = '${ana}' returning id`)).toEqual([])
    await expect(guardar(blas, { ...batalla('ajena'), user_id: ana })).rejects.toThrow(/row-level security/)
    await expect(b.como(ana, `update public.matches set user_id = '${blas}'`)).rejects.toThrow(/row-level security/)
  })
  it('los totales y las funciones internas no se pueden escribir ni llamar', async () => {
    await expect(b.como(ana, 'update public.player_stats set victorias = 999')).rejects.toThrow(/permission denied/)
    await expect(b.como(ana, `select public.hyc_recalcular('${blas}')`)).rejects.toThrow(/permission denied/)
    await expect(b.como(ana, `update public.profiles set created_at = now()`)).rejects.toThrow(/permission denied/)
  })
})
describe('batallas y totales', () => {
  it('guardar dos veces la misma batalla no suma doble', async () => {
    await guardar(blas, batalla('una')); await guardar(blas, batalla('una')); await guardar(blas, batalla('dos', { resultado: 'derrota', equipo: 'plague-marines', nivel_ia: null, contra: 'online', puntos: 3 }))
    expect(await totales(blas)).toMatchObject({ partidas: 2, victorias: 1, derrotas: 1, turnos: 8, objetivos: 10, puntos: 15, bajas: 6, bajas_sufridas: 4, facciones: { kasrkin: { partidas: 1, victorias: 1 }, 'plague-marines': { partidas: 1, victorias: 0 } }, rivales: { veterano: { partidas: 1, victorias: 1 }, online: { partidas: 1, victorias: 0 } } })
  })
  it('las que siguen en curso o sin bando propio no cuentan, y las borradas dejan de contar', async () => {
    await guardar(blas, batalla('curso', { estado: 'en-curso', resultado: null, partida: { a: 1 } })); await guardar(blas, batalla('mirando', { lado: null }))
    expect((await totales(blas)).partidas).toBe(2)
    const [f] = await guardar(blas, batalla('dos', { borrado_en: new Date().toISOString(), rev: 11 }))
    expect(f.partida).toBeNull()
    expect((await totales(blas)).partidas).toBe(1)
  })
  it('acepta el nivel Leyenda y el resumen de la batalla, con límites', async () => {
    const caro = await b.alta('caro@prueba.test'), [f] = await guardar(caro, batalla('leyenda', { nivel_ia: 'leyenda', resumen: { dano: [30, 12] } }))
    expect(f.resumen).toEqual({ dano: [30, 12] })
    expect((await totales(caro)).partidas).toBe(1)
    await expect(guardar(caro, batalla('mal', { nivel_ia: 'dios' }))).rejects.toThrow(/nivel_ia/)
    await expect(guardar(caro, batalla('largo', { resumen: { x: 'a'.repeat(5000) } }))).rejects.toThrow(/resumen/)
  })
  it('un dispositivo atrasado no pisa una batalla más avanzada', async () => {
    await guardar(blas, batalla('viva', { estado: 'en-curso', resultado: null, rev: 40, partida: { rev: 40 } }))
    const [f] = await guardar(blas, batalla('viva', { estado: 'en-curso', resultado: null, rev: 12, partida: { rev: 12 } }))
    expect(f).toMatchObject({ rev: 40, partida: { rev: 40 } })
  })
  it('updated_at avanza solo y created_at no cambia', async () => {
    const [a] = await guardar(blas, batalla('tiempo')); await new Promise((r) => setTimeout(r, 15))
    const [c] = await guardar(blas, batalla('tiempo', { rev: 11, created_at: '2001-01-01', updated_at: '2001-01-01' }))
    expect(c.created_at).toEqual(a.created_at)
    expect(+new Date(c.updated_at as string)).toBeGreaterThan(+new Date(a.updated_at as string))
  })
  it('rechaza datos imposibles', async () => {
    await expect(guardar(blas, batalla('mal', { resultado: 'trampa' }))).rejects.toThrow(/check/)
    await expect(guardar(blas, batalla('mal', { estado: 'en-curso' }))).rejects.toThrow(/matches_resultado_al_terminar/)
    await expect(b.como(blas, `update public.profiles set preferencias = to_jsonb(repeat('x', 9000))`)).rejects.toThrow(/check/)
  })
  it('hay un tope de batallas, pero las que ya existen se siguen guardando', async () => {
    const c = await b.alta('tope@prueba.test')
    await b.como(c, `insert into public.matches (clave, nombre, modo, contra, equipo, equipo_rival, critica, mapa, estado) select 'c-' || i, 'n', 'mesa', 'persona', 'a', 'b', 'x', 'y', 'en-curso' from generate_series(1, 500) i`)
    await expect(guardar(c, batalla('una-mas'))).rejects.toThrow(/limite_batallas/)
    expect(await guardar(c, batalla('c-1', { rev: 1 }))).toHaveLength(1)
  })
})
describe('borrado', () => {
  it('cada persona puede borrar sus datos sin perder el usuario, y volver a empezar', async () => {
    await b.como(ana, 'select public.hyc_borrar_datos()')
    expect(await b.como(ana, 'select * from public.matches')).toEqual([])
    expect((await b.db.query('select 1 from auth.users where id = $1', [ana])).rows).toHaveLength(1)
    await b.como(ana, 'select public.hyc_asegurar_cuenta()')
    expect((await totales(ana)).partidas).toBe(0)
  })
  it('al eliminar el usuario desaparece todo lo suyo', async () => {
    await b.db.query('delete from auth.users where id = $1', [blas])
    expect((await b.db.query('select 1 from public.matches where user_id = $1', [blas])).rows).toHaveLength(0)
  })
})
