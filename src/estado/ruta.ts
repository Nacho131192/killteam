import { useSyncExternalStore } from 'react'
export const ir = (r: string) => { location.hash = r ? `#/${r}` : '#/' }
const leer = () => location.hash.replace(/^#\/?/, '')
export const useRuta = () => useSyncExternalStore((f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, leer)
export const rutaActual = leer
