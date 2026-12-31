import { useSyncExternalStore } from 'react'

/** Por debajo de este ancho la mesa se ordena en vistas y cajones. Es el mismo corte que usa partida.css. */
const consulta = matchMedia('(max-width: 1199px)')
export const compacto = () => consulta.matches
export const useCompacto = () => useSyncExternalStore((f) => { consulta.addEventListener('change', f); return () => consulta.removeEventListener('change', f) }, compacto)
