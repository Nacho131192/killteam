/**
 * Sabe si hay dados rodando en alguna bandeja. La IA lo consulta para no adelantarse a lo que se está viendo;
 * el motor no: las tiradas se deciden y se guardan antes de que ruede nada.
 */
let rodando = 0
const esperan = new Set<() => void>()
export function empiezaTirada(): () => void {
  let vale = true
  rodando++
  return () => { if (!vale) return; vale = false; if (!--rodando) { esperan.forEach((f) => f()); esperan.clear() } }
}
/** Se resuelve cuando se paran los dados, o al cumplirse el tope pase lo que pase. */
export const dadosQuietos = (tope = 3500): Promise<void> => (rodando ? new Promise((ok) => { const f = () => { clearTimeout(t); ok() }, t = setTimeout(() => { esperan.delete(f); ok() }, tope); esperan.add(f) }) : Promise.resolve())
