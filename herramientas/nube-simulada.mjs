// Supabase de mentira para probar cuentas y sincronización sin crear usuarios reales: `npm run nube`.
// Usa un Postgres auténtico en memoria con las migraciones del repositorio, así que las reglas RLS son las de verdad.
// Imita lo justo de Auth y de la API REST. Al cerrarlo se pierde todo.
import { randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { PGlite } from '@electric-sql/pglite'

const raiz = new URL('../supabase/migraciones/', import.meta.url), id = (s) => `"${String(s).replace(/"/g, '""')}"`
export async function preparar(db = new PGlite()) {
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    -- Como en Supabase: por defecto lo nuevo de public queda abierto, así que cada migración tiene que cerrarlo.
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`)
  for (const f of ['001_salas.sql', '002_cuentas.sql', '003_leyenda_y_resumen.sql']) await db.exec(readFileSync(new URL(f, raiz), 'utf8'))
  return db
}
/** Ejecuta una consulta como ese usuario, o sin sesión, igual que PostgREST. */
export const comoUsuario = (db, uid, sql, args = []) => db.transaction(async (t) => {
  await t.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? ''])
  await t.exec(`set local role ${uid ? 'authenticated' : 'anon'}`)
  return (await t.query(sql, args)).rows
})

export async function arrancar({ puerto = 0, confirmar = false, dura = 3600, avisar = () => {} } = {}) {
  const db = await preparar(), usuarios = new Map(), accesos = new Map(), renuevan = new Map(), enlaces = new Map()
  /** Averías a propósito: { quedan, estado }. Estado 0 corta la conexión. */
  const averia = { quedan: 0, estado: 0 }
  const sesion = (u) => { const a = randomBytes(16).toString('hex'), r = randomBytes(12).toString('hex'); accesos.set(a, { uid: u.id, hasta: Date.now() + dura * 1000 }); renuevan.set(r, u.id); return { access_token: a, refresh_token: r, token_type: 'bearer', expires_in: dura, user: { id: u.id, email: u.email, identities: [{}] } } }
  const quien = (q) => { const a = accesos.get((q.headers.authorization ?? '').replace(/^Bearer /, '')); return a && a.hasta > Date.now() ? a.uid : null }
  const mal = (estado, error_code, msg = error_code) => ({ estado, json: { error_code, msg } })
  const enlace = (u, tipo, vuelta) => { const t = randomUUID(); enlaces.set(t, { u, tipo, vuelta }); const l = `http://localhost:${srv.address().port}/auth/v1/verify?token=${t}`; avisar(tipo, u.email, l); return l }
  const auth = async (ruta, q, c, metodo) => {
    if (ruta === 'signup') {
      if (!/^\S+@\S+\.\S+$/.test(c.email ?? '')) return mal(400, 'email_address_invalid')
      if ((c.password ?? '').length < 8) return mal(422, 'weak_password')
      if (usuarios.has(c.email)) return confirmar ? { estado: 200, json: { id: randomUUID(), email: c.email, identities: [] } } : mal(422, 'user_already_exists')
      const uid = (await db.query('insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', [c.email, JSON.stringify(c.data ?? {})])).rows[0].id, u = { id: uid, email: c.email, clave: c.password, listo: !confirmar }
      usuarios.set(c.email, u)
      if (!confirmar) return { estado: 200, json: sesion(u) }
      enlace(u, 'signup', q.get('redirect_to')); return { estado: 200, json: { id: uid, email: c.email, identities: [{}] } }
    }
    if (ruta === 'token') {
      if (q.get('grant_type') === 'password') { const u = usuarios.get(c.email); return !u || u.clave !== c.password ? mal(400, 'invalid_credentials') : !u.listo ? mal(400, 'email_not_confirmed') : { estado: 200, json: sesion(u) } }
      const uid = renuevan.get(c.refresh_token); if (!uid) return mal(400, 'refresh_token_not_found')
      renuevan.delete(c.refresh_token); return { estado: 200, json: sesion([...usuarios.values()].find((u) => u.id === uid)) }
    }
    if (ruta === 'verify') { const e = enlaces.get(q.get('token')); if (!e) return { estado: 303, lugar: '/#error=access_denied&error_code=otp_expired' }; enlaces.delete(q.get('token')); e.u.listo = true; const s = sesion(e.u); return { estado: 303, lugar: `${e.vuelta}#access_token=${s.access_token}&expires_in=${dura}&refresh_token=${s.refresh_token}&token_type=bearer&type=${e.tipo}` } }
    if (ruta === 'recover' || ruta === 'resend') { const u = usuarios.get(c.email); if (u) enlace(u, ruta === 'recover' ? 'recovery' : 'signup', q.get('redirect_to')); return { estado: 200, json: {} } }
    const uid = quien(this_), u = [...usuarios.values()].find((x) => x.id === uid)
    if (!u) return mal(403, 'bad_jwt')
    if (ruta === 'logout') { accesos.clear(); for (const [r, x] of renuevan) if (x === uid) renuevan.delete(r); return { estado: 204 } }
    if (ruta === 'user') { if (metodo === 'PUT') { if (c.password.length < 8) return mal(422, 'weak_password'); u.clave = c.password } return { estado: 200, json: { id: u.id, email: u.email } } }
    return mal(404, 'not_found')
  }
  let this_ = null
  const campos = (s) => (s && s !== '*' ? s.split(',').map((x) => { const [a, b] = x.includes(':') ? x.split(':') : [null, x], [col, k] = b.split('->'); return `${id(col)}${k ? `->'${k.replace(/'/g, '')}'` : ''}${a ? ` as ${id(a)}` : ''}` }).join() : '*')
  const donde = (q, args) => { const w = []; for (const [k, v] of q) { if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue; const m = v.match(/^(eq|gte|gt|is)\.(.*)$/s); if (!m) throw new Error(`filtro ${v}`); if (m[1] === 'is') w.push(`${id(k)} is null`); else { args.push(m[2]); w.push(`${id(k)} ${{ eq: '=', gte: '>=', gt: '>' }[m[1]]} $${args.length}`) } } return w.length ? ` where ${w.join(' and ')}` : '' }
  const sql = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v)
  const rest = async (ruta, q, c, metodo, uid) => {
    if (ruta.startsWith('rpc/')) { const ks = Object.keys(c ?? {}), f = ruta.slice(4), r = await comoUsuario(db, uid, `select public.${id(f)}(${ks.map((k, i) => `${id(k)} => $${i + 1}`).join()}) as r`, ks.map((k) => sql(c[k]))); return { estado: 200, json: r[0]?.r || null } }
    const args = [], t = `public.${id(ruta)}`
    if (metodo === 'GET') { const w = donde(q, args), o = q.get('order')?.split('.'); return { estado: 200, json: await comoUsuario(db, uid, `select ${campos(q.get('select'))} from ${t}${w}${o ? ` order by ${id(o[0])} ${o[1] === 'desc' ? 'desc' : 'asc'}` : ''} limit ${Number(q.get('limit') ?? 1000)} offset ${Number(q.get('offset') ?? 0)}`, args) } }
    const ks = Object.keys(c)
    if (metodo === 'POST') { const oc = q.get('on_conflict'); return { estado: 201, json: await comoUsuario(db, uid, `insert into ${t} (${ks.map(id)}) values (${ks.map((_, i) => `$${i + 1}`)})${oc ? ` on conflict (${oc.split(',').map(id)}) do update set ${ks.map((k) => `${id(k)} = excluded.${id(k)}`)}` : ''} returning ${campos(q.get('select'))}`, ks.map((k) => sql(c[k]))) } }
    if (metodo === 'PATCH') { ks.forEach((k) => args.push(sql(c[k]))); return { estado: 200, json: await comoUsuario(db, uid, `update ${t} set ${ks.map((k, i) => `${id(k)} = $${i + 1}`)}${donde(q, args)} returning *`, args) } }
    return mal(405, 'metodo')
  }
  const srv = createServer(async (pet, res) => {
    const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*, authorization, apikey, content-type, prefer', 'Access-Control-Allow-Methods': '*, PATCH, PUT, DELETE' }
    if (pet.method === 'OPTIONS') { res.writeHead(204, cors).end(); return }
    const u = new URL(pet.url, 'http://x'), trozos = []
    for await (const x of pet) trozos.push(x)
    if (u.pathname === '/_averia') { Object.assign(averia, JSON.parse(Buffer.concat(trozos).toString() || '{}')); res.writeHead(200, cors).end('{}'); return }
    if (averia.quedan > 0) { averia.quedan--; if (!averia.estado) { pet.socket.destroy(); return } res.writeHead(averia.estado, cors).end('{}'); return }
    let r
    try {
      const c = trozos.length ? JSON.parse(Buffer.concat(trozos).toString()) : null
      this_ = pet
      if (u.pathname.startsWith('/auth/v1/')) r = await auth(u.pathname.slice(9), u.searchParams, c ?? {}, pet.method)
      else if (u.pathname.startsWith('/rest/v1/')) {
        const conTestigo = !!pet.headers.authorization, uid = quien(pet)
        r = conTestigo && !uid ? { estado: 401, json: { code: 'PGRST303', message: 'JWT expired' } } : await rest(u.pathname.slice(9), u.searchParams, c, pet.method, uid)
      } else r = mal(404, 'not_found')
    } catch (e) { r = { estado: e.code === '42501' ? 403 : 400, json: { code: e.code, message: e.message } } }
    res.writeHead(r.estado, { ...cors, 'Content-Type': 'application/json', ...(r.lugar ? { Location: r.lugar } : {}) }).end(r.json === undefined ? undefined : JSON.stringify(r.json))
  })
  // Sin caducidad: si la prueba bloquea el hilo más de 5 s, Node cerraría conexiones que el cliente aún da por vivas.
  srv.keepAliveTimeout = 0
  await new Promise((ok) => srv.listen(puerto, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${srv.address().port}`, db, averia, accesos, cerrar: async () => { srv.closeAllConnections(); await new Promise((ok) => srv.close(ok)); await db.close() } }
}
if (process.argv[1]?.replace(/\\/g, '/').endsWith('herramientas/nube-simulada.mjs')) {
  const s = await arrancar({ puerto: 5190, confirmar: process.argv.includes('--confirmar'), avisar: (tipo, a, l) => console.log(`Correo de ${tipo} para ${a}: ${l}`) })
  console.log(`Nube simulada en ${s.url}. Arranca la app con: npm run dev:nube`)
}
