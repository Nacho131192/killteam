import { guardarLocal, leerLocal } from '../estado/ajustes'
import { Fallo, pedir } from './servidor'

/** Sesión guardada en este navegador. El testigo de acceso dura poco y se renueva solo. */
export interface Credencial { uid: string; correo: string; acceso: string; renueva: string; caduca: number }
interface Respuesta { access_token?: string; refresh_token?: string; expires_in?: number; user?: { id: string; email?: string; identities?: unknown[] }; id?: string; identities?: unknown[] }
const CLAVE = 'hyc.sesion', PETICION = 'hyc.peticion', CADUCADA = 'hyc.caducada'
export const credencial = () => leerLocal<Credencial | null>(CLAVE, null)
const olvidar = () => { try { localStorage.removeItem(CLAVE); localStorage.removeItem(CADUCADA) } catch { /* sin permiso */ } }
/** Quién tenía la sesión que ha caducado: sus datos siguen a la vista hasta que entre otra vez o cierre. */
export const caducada = () => leerLocal<{ uid: string; correo: string } | null>(CADUCADA, null)
const oyentes = new Set<(motivo: 'entra' | 'sale' | 'caduca') => void>()
export const alCambiarAcceso = (f: (motivo: 'entra' | 'sale' | 'caduca') => void) => { oyentes.add(f); return () => { oyentes.delete(f) } }
const avisar = (m: 'entra' | 'sale' | 'caduca') => oyentes.forEach((f) => f(m))
// Otra pestaña ha entrado o salido: esta la sigue.
window.addEventListener('storage', (e) => { if (e.key === CLAVE) { const antes = e.oldValue ? (JSON.parse(e.oldValue) as Credencial).uid : null, c = credencial(); if ((c?.uid ?? null) !== antes) avisar(c ? 'entra' : 'sale') } })

function guardar(r: Respuesta, correo = ''): Credencial {
  const u = r.user
  if (!r.access_token || !r.refresh_token || !u) throw new Fallo('red', 'El servidor ha respondido algo inesperado.')
  const c: Credencial = { uid: u.id, correo: u.email ?? correo, acceso: r.access_token, renueva: r.refresh_token, caduca: Date.now() + (r.expires_in ?? 3600) * 1000 }
  if (!guardarLocal(CLAVE, c)) throw new Fallo('aviso', 'El navegador no deja guardar la sesión. Sal del modo privado o libera espacio.')
  try { localStorage.removeItem(CADUCADA) } catch { /* sin permiso */ }
  return c
}
/** Página a la que vuelve el enlace del correo. */
const vuelta = () => encodeURIComponent(location.origin + location.pathname)
const limpio = (correo: string) => correo.trim().toLowerCase()

export async function entrar(correo: string, contrasena: string) { const c = guardar(await pedir<Respuesta>('/auth/v1/token?grant_type=password', { cuerpo: { email: limpio(correo), password: contrasena } }), limpio(correo)); avisar('entra'); return c }
/** Devuelve true si ya se puede jugar con la cuenta, o false si antes hay que confirmar el correo. */
export async function registrar(correo: string, contrasena: string, alias: string): Promise<boolean> {
  const r = await pedir<Respuesta>(`/auth/v1/signup?redirect_to=${vuelta()}`, { cuerpo: { email: limpio(correo), password: contrasena, data: { app: 'hierro-y-ceniza', alias: alias.trim() } } })
  if (r.access_token) { guardar(r, limpio(correo)); avisar('entra'); return true }
  // Sin identidades, el correo ya existía: el servidor no lo dice claro para no revelar quién tiene cuenta.
  const ids = r.identities ?? r.user?.identities
  if (Array.isArray(ids) && !ids.length) throw new Fallo('aviso', 'Si ese correo ya tenía cuenta, entra con tu contraseña o recupérala.', 'user_already_exists')
  guardarLocal(PETICION, { tipo: 'signup', correo: limpio(correo), hasta: Date.now() + 864e5 })
  return false
}
export const reenviar = (correo: string) => pedir(`/auth/v1/resend?redirect_to=${vuelta()}`, { cuerpo: { type: 'signup', email: limpio(correo) } })
export async function recuperar(correo: string) { await pedir(`/auth/v1/recover?redirect_to=${vuelta()}`, { cuerpo: { email: limpio(correo) } }); guardarLocal(PETICION, { tipo: 'recovery', correo: limpio(correo), hasta: Date.now() + 36e5 }) }
export async function cambiarContrasena(nueva: string) { await pedir('/auth/v1/user', { metodo: 'PUT', cuerpo: { password: nueva }, acceso: await acceso() }) }
export async function salir() {
  const c = credencial()
  olvidar()
  avisar('sale')
  // Cerrar en el servidor es cortesía: si no hay red, el testigo caduca solo.
  if (c) await pedir('/auth/v1/logout?scope=local', { metodo: 'POST', acceso: c.acceso }).catch(() => {})
}

let renovando: Promise<Credencial> | null = null
const enExclusiva = <T,>(f: () => Promise<T>): Promise<T> => ('locks' in navigator ? (navigator.locks.request('hyc.acceso', f) as Promise<T>) : f())
/** Un testigo de renovación solo vale una vez: entre pestañas, lo usa una y las demás leen el resultado. */
function renovar(viejo: string): Promise<Credencial> {
  return (renovando ??= enExclusiva(async () => {
    const c = credencial()
    if (!c) throw new Fallo('sesion', 'No hay ninguna sesión abierta.')
    if (c.acceso !== viejo && c.caduca > Date.now() + 30000) return c
    return guardar(await pedir<Respuesta>('/auth/v1/token?grant_type=refresh_token', { cuerpo: { refresh_token: c.renueva } }), c.correo)
  }).catch((e) => { if (e instanceof Fallo && (e.clase === 'sesion' || (e.clase === 'datos' && !e.codigo.startsWith('5')))) { const c = credencial(); olvidar(); if (c) guardarLocal(CADUCADA, { uid: c.uid, correo: c.correo }); avisar('caduca'); throw new Fallo('sesion', 'La sesión ha caducado. Vuelve a entrar.') } throw e }).finally(() => { renovando = null }))
}
export async function acceso(): Promise<string> {
  const c = credencial()
  if (!c) throw new Fallo('sesion', 'No hay ninguna sesión abierta.')
  return c.caduca > Date.now() + 60000 ? c.acceso : (await renovar(c.acceso)).acceso
}
/** Petición con la sesión puesta. Si el servidor rechaza el testigo, lo renueva una vez y repite. */
export async function pedirDentro<T>(ruta: string, o: Parameters<typeof pedir>[1] = {}): Promise<T> {
  const t = await acceso()
  try { return await pedir<T>(ruta, { ...o, acceso: t }) } catch (e) { if (!(e instanceof Fallo) || e.clase !== 'sesion') throw e; return pedir<T>(ruta, { ...o, acceso: (await renovar(t)).acceso }) }
}

export type Retorno = { tipo: 'confirmado' | 'nueva-contrasena' | 'aviso'; mensaje: string } | null
/**
 * Recoge la vuelta desde el enlace del correo, que trae la sesión tras la almohadilla.
 * Solo se acepta si la petición salió de este navegador: así nadie puede colar su cuenta con un enlace preparado.
 */
export async function recogerRetorno(): Promise<Retorno> {
  const h = location.hash.replace(/^#\/?/, '')
  if (!/(^|&)(access_token|error|error_code)=/.test(h)) return null
  const q = new URLSearchParams(h), pet = leerLocal<{ tipo: string; correo: string; hasta: number } | null>(PETICION, null)
  // Los testigos salen de la barra de direcciones y del historial antes de hacer nada más.
  history.replaceState(null, '', `${location.pathname}#/cuenta`)
  if (q.get('error') || q.get('error_code')) return { tipo: 'aviso', mensaje: /expired/.test(q.get('error_code') ?? '') ? 'El enlace ha caducado. Pide otro desde esta página.' : 'El enlace no es válido. Pide otro desde esta página.' }
  const recupera = q.get('type') === 'recovery', a = q.get('access_token') ?? '', r = q.get('refresh_token') ?? ''
  if (!pet || pet.hasta < Date.now()) return { tipo: 'aviso', mensaje: recupera ? 'Abre el enlace en el mismo navegador en que pediste la contraseña nueva.' : 'Correo confirmado. Ya puedes entrar con tu contraseña.' }
  try {
    const u = await pedir<{ id: string; email?: string }>('/auth/v1/user', { acceso: a })
    if (limpio(u.email ?? '') !== pet.correo) return { tipo: 'aviso', mensaje: 'Ese enlace es de otra cuenta. Entra con tu correo y tu contraseña.' }
    guardar({ access_token: a, refresh_token: r, expires_in: Number(q.get('expires_in')) || 3600, user: u })
    localStorage.removeItem(PETICION)
    avisar('entra')
    return recupera ? { tipo: 'nueva-contrasena', mensaje: 'Elige tu contraseña nueva.' } : { tipo: 'confirmado', mensaje: 'Correo confirmado. Tu cuenta ya está lista.' }
  } catch (e) { return { tipo: 'aviso', mensaje: e instanceof Fallo && e.clase === 'red' ? 'No hay conexión. Entra con tu contraseña cuando vuelva.' : 'El enlace ya se ha usado. Entra con tu contraseña.' } }
}
