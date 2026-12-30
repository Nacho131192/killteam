import { useSyncExternalStore } from 'react'

export interface Ajustes { volumen: number; silencio: boolean; ambiente: boolean; particulas: boolean; tutorialVisto: boolean }
const CLAVE = 'hyc.ajustes'
const base: Ajustes = { volumen: 0.6, silencio: false, ambiente: false, particulas: !matchMedia('(prefers-reduced-motion: reduce)').matches, tutorialVisto: false }
export const leerLocal = <T,>(k: string, defecto: T): T => { try { const s = localStorage.getItem(k); return s ? (JSON.parse(s) as T) : defecto } catch { return defecto } }
/** Devuelve false si el navegador no deja guardar (modo privado o espacio agotado). */
export const guardarLocal = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }

let actual: Ajustes = { ...base, ...leerLocal<Partial<Ajustes>>(CLAVE, {}) }
const oyentes = new Set<() => void>()
export const ajustes = () => actual
export const alCambiarAjustes = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f) } }
export function cambiarAjustes(c: Partial<Ajustes>) { actual = { ...actual, ...c }; guardarLocal(CLAVE, actual); oyentes.forEach((f) => f()) }
export const useAjustes = () => useSyncExternalStore(alCambiarAjustes, ajustes)
