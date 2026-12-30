import { sanear, type Partida } from '../motor/partida'
import { aligerar } from './ligero'

/** Paquetes de turno: el estado comprimido, versionado y firmado, para enviarlo por cualquier chat. */
export const FORMATO = 1
interface Sobre { f: 'hyc'; v: number; id: string; rev: number; de: 0 | 1; dia: string; datos: string; firma: string }
export type Paquete = { partida: Partida; de: 0 | 1; rev: number }
export class ErrorPaquete extends Error {}

const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
const de64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const pasar = async (b: Uint8Array, t: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(t as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer())
/** HMAC-SHA256 con la palabra acordada: sin ella nadie puede alterar el paquete sin que se note. */
async function firmar(palabra: string, texto: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(`hierro-y-ceniza:${palabra.trim().toLowerCase()}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(texto))))
}
const cuerpo = (s: Omit<Sobre, 'firma'>) => [s.f, s.v, s.id, s.rev, s.de, s.dia, s.datos].join('|')

export async function empaquetar(p: Partida, de: 0 | 1, palabra = ''): Promise<string> {
  const ligera = { ...p, equipos: p.equipos.map(aligerar) }
  const s = { f: 'hyc' as const, v: FORMATO, id: p.id, rev: p.rev, de, dia: new Date().toISOString(), datos: b64(await pasar(new TextEncoder().encode(JSON.stringify(ligera)), new CompressionStream('gzip'))) }
  return `HYC${FORMATO}.${b64(new TextEncoder().encode(JSON.stringify({ ...s, firma: await firmar(palabra, cuerpo(s)) })))}`
}
export async function desempaquetar(texto: string, palabra = ''): Promise<Paquete> {
  const m = texto.trim().match(/^HYC(\d+)\.([\w-]+)$/)
  if (!m) throw new ErrorPaquete('Eso no es un paquete de turno. Copia el texto completo, desde «HYC» hasta el final.')
  if (+m[1] > FORMATO) throw new ErrorPaquete('El paquete viene de una versión más nueva de la app. Recarga la página y vuelve a probar.')
  let s: Sobre
  try { s = JSON.parse(new TextDecoder().decode(de64(m[2]))) as Sobre } catch { throw new ErrorPaquete('El paquete está incompleto o dañado. Pide que te lo envíen otra vez.') }
  if (s.firma !== (await firmar(palabra, cuerpo(s)))) throw new ErrorPaquete('La firma no coincide: la palabra acordada es distinta o alguien ha cambiado el paquete.')
  let p: Partida | null = null
  try { p = sanear(JSON.parse(new TextDecoder().decode(await pasar(de64(s.datos), new DecompressionStream('gzip'))))) } catch { /* se informa abajo */ }
  if (!p || p.id !== s.id || p.rev !== s.rev) throw new ErrorPaquete('El contenido del paquete no es una batalla válida.')
  return { partida: p, de: s.de, rev: s.rev }
}
