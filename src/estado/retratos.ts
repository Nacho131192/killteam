import { useSyncExternalStore } from 'react'
import { poner, quitar, todos } from './bd'

const urls = new Map<string, string>(), oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())
const clave = (e: string, a: string) => `${e}/${a}`
export async function cargarRetratos() {
  try { for (const [k, b] of await todos<Blob>('retratos')) urls.set(k, URL.createObjectURL(b)); avisar() } catch { /* sin IndexedDB se usan los bustos */ }
}
export const useRetrato = (e: string, a: string) => useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => urls.get(clave(e, a)))
export const urlRetrato = (e: string, a: string) => urls.get(clave(e, a))
export const alCambiarRetratos = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f) } }
export const tieneRetrato = (e: string, a: string) => urls.has(clave(e, a))
function fijar(k: string, b: Blob) { const v = urls.get(k); if (v) URL.revokeObjectURL(v); urls.set(k, URL.createObjectURL(b)) }
export async function guardarRetrato(e: string, a: string, b: Blob) { fijar(clave(e, a), b); avisar(); await poner('retratos', clave(e, a), b).catch(() => {}) }
export async function borrarRetrato(e: string, a: string) { const k = clave(e, a), v = urls.get(k); if (v) URL.revokeObjectURL(v); urls.delete(k); avisar(); await quitar('retratos', k).catch(() => {}) }
/** Recorta al cuadrado y reduce a 320 px para que ocupe poco. */
export async function reducirImagen(f: Blob, lado = 320): Promise<Blob> {
  const b = await createImageBitmap(f), m = Math.min(b.width, b.height), c = document.createElement('canvas')
  c.width = c.height = lado
  // Las fotos de miniaturas suelen tener la cara en el tercio superior.
  c.getContext('2d')!.drawImage(b, (b.width - m) / 2, (b.height - m) * 0.25, m, m, 0, 0, lado, lado)
  b.close()
  return new Promise((ok, mal) => c.toBlob((x) => (x ? ok(x) : mal(new Error('Imagen no válida'))), 'image/webp', 0.85))
}
