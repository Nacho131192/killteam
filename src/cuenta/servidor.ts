import conexion from '../data/conexion.json'

/** Servidor de cuentas y salas. Las variables de entorno permiten usar otro sin tocar el código (por ejemplo, el simulado). */
export const SERVIDOR = { url: import.meta.env.VITE_SUPABASE_URL ?? conexion.url, clave: import.meta.env.VITE_SUPABASE_KEY ?? conexion.clave }
export const hayServidor = () => !!SERVIDOR.url && !!SERVIDOR.clave

/** red: se reintenta solo. sesion: hay que volver a entrar. datos: ese dato no se puede guardar. aviso: la persona puede corregirlo. */
export type ClaseFallo = 'red' | 'sesion' | 'datos' | 'aviso'
export class Fallo extends Error { constructor(public clase: ClaseFallo, mensaje: string, public codigo = '') { super(mensaje) } }

export async function pedir<T>(ruta: string, o: { metodo?: string; cuerpo?: unknown; acceso?: string; cabeceras?: Record<string, string> } = {}): Promise<T> {
  let r: Response
  try {
    r = await fetch(`${SERVIDOR.url}${ruta}`, { method: o.metodo ?? (o.cuerpo === undefined ? 'GET' : 'POST'), headers: { apikey: SERVIDOR.clave, ...(o.acceso ? { Authorization: `Bearer ${o.acceso}` } : {}), ...(o.cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }), ...o.cabeceras }, body: o.cuerpo === undefined ? undefined : JSON.stringify(o.cuerpo), signal: AbortSignal.timeout(15000) })
  } catch { throw new Fallo('red', 'No hay conexión con el servidor.') }
  const texto = await r.text()
  let j: Record<string, unknown> | null = null
  try { j = texto ? JSON.parse(texto) : null } catch { /* respuesta que no es JSON */ }
  if (r.ok) return j as T
  throw traducir(r.status, String(j?.error_code ?? j?.code ?? ''), String(j?.msg ?? j?.message ?? j?.error_description ?? ''))
}
const AVISOS: Record<string, string> = {
  invalid_credentials: 'El correo o la contraseña no coinciden.', email_not_confirmed: 'Falta confirmar el correo. Abre el enlace que te enviamos y vuelve a entrar.',
  user_already_exists: 'Ya hay una cuenta con ese correo. Entra con tu contraseña.', email_exists: 'Ya hay una cuenta con ese correo. Entra con tu contraseña.',
  weak_password: 'La contraseña es demasiado fácil. Usa al menos 8 caracteres variados.', same_password: 'La contraseña nueva tiene que ser distinta de la anterior.',
  email_address_invalid: 'Ese correo no es válido.', validation_failed: 'Revisa el correo y la contraseña.', email_address_not_authorized: 'El servidor no puede enviar correos a esa dirección.',
  over_email_send_rate_limit: 'Se han enviado demasiados correos seguidos. Espera una hora y vuelve a intentarlo.', over_request_rate_limit: 'Demasiados intentos seguidos. Espera un minuto.',
  signup_disabled: 'Ahora mismo no se admiten cuentas nuevas.', email_provider_disabled: 'Ahora mismo no se admiten cuentas nuevas.',
}
export function traducir(estado: number, codigo: string, mensaje: string): Fallo {
  if (AVISOS[codigo]) return new Fallo('aviso', AVISOS[codigo], codigo)
  if (/limite_batallas/.test(mensaje)) return new Fallo('datos', 'Has llegado a las 500 batallas en la nube. Borra alguna para guardar más.', 'limite_batallas')
  if (/limite_listas/.test(mensaje)) return new Fallo('datos', 'Has llegado a las 100 listas en la nube. Borra alguna para guardar más.', 'limite_listas')
  if (estado === 401 || estado === 403 || /^(session_not_found|refresh_token_not_found|refresh_token_already_used|bad_jwt|user_not_found|PGRST30[0-3])$/.test(codigo) || /sin_sesion/.test(mensaje)) return new Fallo('sesion', 'La sesión ha caducado. Vuelve a entrar.', codigo)
  if (estado === 429) return new Fallo('red', 'El servidor pide un momento de calma.', codigo)
  if (estado >= 500) return new Fallo('red', 'El servidor no responde bien ahora mismo.', codigo)
  return new Fallo('datos', `El servidor no ha aceptado el dato (${codigo || estado}).`, codigo)
}
