/** IndexedDB mínima: equipos importados y retratos se quedan en este navegador. */
let abierta: Promise<IDBDatabase> | null = null
const abrir = () => (abierta ??= new Promise((ok, mal) => {
  const r = indexedDB.open('hierro-y-ceniza', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('equipos'); r.result.createObjectStore('retratos') }
  r.onsuccess = () => ok(r.result)
  r.onerror = () => { abierta = null; mal(r.error) }
}))
type Tienda = 'equipos' | 'retratos'
const pedir = async <T,>(t: Tienda, modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await abrir()
  return new Promise((ok, mal) => { const r = f(db.transaction(t, modo).objectStore(t)); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error) })
}
export const poner = (t: Tienda, k: string, v: unknown) => pedir(t, 'readwrite', (s) => s.put(v, k))
export const quitar = (t: Tienda, k: string) => pedir(t, 'readwrite', (s) => s.delete(k))
export const todos = async <T,>(t: Tienda): Promise<[string, T][]> => {
  const [ks, vs] = await Promise.all([pedir(t, 'readonly', (s) => s.getAllKeys()), pedir(t, 'readonly', (s) => s.getAll())])
  return ks.map((k, i) => [String(k), vs[i] as T])
}
