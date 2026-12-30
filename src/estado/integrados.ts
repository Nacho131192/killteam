import type { Equipo } from '../tipos'
// Cada JSON de src/data/equipos se integra solo: basta con añadir el archivo. Van en un paquete aparte para no frenar la portada.
const modulos = import.meta.glob<{ default: unknown }>('../data/equipos/*.json', { eager: true })
export default Object.values(modulos).map((m) => m.default as Equipo)
