/** Ninguna prueba puede salir a internet: si algo apunta al servidor real, falla aquí en vez de tocarlo. */
const real = globalThis.fetch
globalThis.fetch = ((x: string | URL | Request, o?: RequestInit) => {
  const u = new URL(x instanceof Request ? x.url : String(x), 'http://localhost')
  if (!['127.0.0.1', 'localhost'].includes(u.hostname)) throw new Error(`PRUEBA BLOQUEADA: intento de llamar a ${u.hostname}`)
  return real(x, o)
}) as typeof fetch
