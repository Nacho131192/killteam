import { SERVIDOR } from '../cuenta/servidor'

/** Contrato que debe cumplir cualquier servidor de salas. La sesión no sabe cuál hay detrás. */
export interface Lectura { version: number; lado: 0 | 1; estado?: unknown; equipos?: unknown }
export interface Transporte {
  disponible: boolean
  crear(oferta: unknown): Promise<{ codigo: string; testigo: string }>
  mirar(codigo: string): Promise<{ oferta: unknown; libre: boolean } | null>
  unirse(codigo: string, equipos: unknown, estado: unknown): Promise<{ testigo: string; version: number }>
  leer(codigo: string, testigo: string, desde: number): Promise<Lectura>
  guardar(codigo: string, testigo: string, esperada: number, estado: unknown): Promise<{ ok: boolean; version: number; estado?: unknown }>
  cerrar(codigo: string, testigo: string): Promise<void>
  /** Avisos inmediatos entre los dos jugadores. No llevan datos de la partida: solo «hay algo nuevo» y «sigo aquí». */
  escuchar(codigo: string, lado: 0 | 1, al: { cambio(): void; rival(): void; linea(viva: boolean): void }): { avisar(): void; cerrar(): void }
}
/** Error con mensaje pensado para la persona que juega. */
export class ErrorRed extends Error { constructor(public tipo: 'red' | 'sala' | 'lleno' | 'datos', mensaje: string) { super(mensaje) } }
const MENSAJES: [RegExp, ErrorRed['tipo'], string][] = [
  [/sala_no_encontrada/, 'sala', 'La sala ya no existe o este dispositivo no pertenece a ella.'], [/sala_no_disponible/, 'sala', 'Esa sala no existe o ya tiene dos jugadores.'],
  [/sin_sitio/, 'lleno', 'El servidor no admite más salas ahora mismo. Prueba más tarde o juega por paquetes.'], [/invalid/, 'datos', 'La partida es demasiado grande para enviarla.'],
]

export function transporteSupabase(url = SERVIDOR.url, clave = SERVIDOR.clave): Transporte {
  const llamar = async <R,>(f: string, cuerpo: unknown): Promise<R> => {
    let r: Response
    try { r = await fetch(`${url}/rest/v1/rpc/${f}`, { method: 'POST', headers: { apikey: clave, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(12000) }) }
    catch { throw new ErrorRed('red', 'No hay conexión con el servidor.') }
    const t = await r.text()
    if (!r.ok) { const m = MENSAJES.find(([x]) => x.test(t)); throw m ? new ErrorRed(m[1], m[2]) : new ErrorRed('red', `El servidor ha respondido con un error (${r.status}).`) }
    return (t ? JSON.parse(t) : null) as R
  }
  return {
    disponible: !!url && !!clave,
    crear: (oferta) => llamar('hyc_crear', { p_oferta: oferta }), mirar: (c) => llamar('hyc_mirar', { p_codigo: c }),
    unirse: (c, equipos, estado) => llamar('hyc_unirse', { p_codigo: c, p_equipos: equipos, p_estado: estado }), leer: (c, t, desde) => llamar('hyc_leer', { p_codigo: c, p_testigo: t, p_desde: desde }),
    guardar: (c, t, v, estado) => llamar('hyc_guardar', { p_codigo: c, p_testigo: t, p_esperada: v, p_estado: estado }), cerrar: (c, t) => llamar('hyc_cerrar', { p_codigo: c, p_testigo: t }),
    escuchar(codigo, lado, al) {
      const tema = `realtime:hyc-${codigo}`
      let ws: WebSocket | null = null, ref = 0, vivo = true, espera = 1000, latido = 0, unida = false
      const enviar = (topic: string, event: string, payload: unknown) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ topic, event, payload, ref: String(++ref) })) }
      const difundir = (event: string) => { if (unida) enviar(tema, 'broadcast', { type: 'broadcast', event, payload: { lado } }) }
      const abrir = () => {
        if (!vivo) return
        try { ws = new WebSocket(`${url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(clave)}&vsn=1.0.0`) } catch { return }
        ws.onopen = () => enviar(tema, 'phx_join', { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false } })
        ws.onmessage = (e) => {
          let m: { topic: string; event: string; payload?: { status?: string; event?: string; payload?: { lado?: number } } }
          try { m = JSON.parse(e.data as string) } catch { return }
          if (m.topic !== tema) return
          if (m.event === 'phx_reply' && m.payload?.status === 'ok' && !unida) { unida = true; espera = 1000; al.linea(true); difundir('hola') }
          if (m.event === 'broadcast' && m.payload?.payload?.lado !== lado) { al.rival(); if (m.payload?.event === 'cambio') al.cambio(); if (m.payload?.event === 'hola') difundir('aqui') }
        }
        ws.onclose = () => { unida = false; al.linea(false); if (vivo) setTimeout(abrir, espera); espera = Math.min(20000, espera * 1.8) }
      }
      abrir()
      latido = window.setInterval(() => { enviar('phoenix', 'heartbeat', {}); difundir('aqui') }, 15000)
      return { avisar: () => difundir('cambio'), cerrar: () => { vivo = false; clearInterval(latido); ws?.close() } }
    },
  }
}
