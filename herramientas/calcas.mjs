/**
 * Hoja de calcas de cada comando: su emblema, numerales, insignias de oficio, galones, damero y franjas. Blender las proyecta
 * sobre hombreras, petos, escudos y estandartes. Todo sale de la heráldica propia de la app, nada es oficial.
 *   node herramientas/calcas.mjs [carpeta]
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

const destino = process.argv[2] ?? 'forja/calcas', L = 6, T = 256
const trazos = (archivo, ini) => { const s = readFileSync(archivo, 'utf8'), i = s.indexOf(ini), t = s.slice(i, s.indexOf('\n}', i)), r = {}; for (const m of t.matchAll(/(\w+): '(M[^']+)'/g)) r[m[1]] = m[2]; return r }
const cargas = trazos('src/ui/emblemas.tsx', 'const cargas'), oficios = trazos('src/ui/Retrato.tsx', 'const oficios')
const ORDEN = ['emblema', ...Array.from({ length: 14 }, (_, i) => `n${i + 1}`), 'galon', 'damero', 'franja', ...Object.keys(oficios)]
/** Numeral romano de trazo gótico, sin depender de ninguna tipografía. */
const romano = (n) => {
  const s = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV'][n], an = { I: 26, V: 58, X: 58 }, w = [...s].reduce((a, c) => a + an[c], 0), k = Math.min(1.5, 210 / w)
  let x = 0, d = ''
  for (const c of s) { const a = an[c]; d += c === 'I' ? `M${x + 6} 0h14v100h-14Z` : c === 'V' ? `M${x + 2} 0h15l12 72 12-72h15l-20 100h-14Z` : `M${x + 2} 0h16l11 32 11-32h16l-19 50 19 50h-16l-11-32-11 32h-16l19-50Z`; x += a }
  return `<g transform="translate(${128 - (w * k) / 2} ${128 - 50 * k}) scale(${k})"><path d="${d}"/><path d="M0 -14h${w}v7H0ZM0 107h${w}v7H0Z"/></g>`
}
const dibujo = (n, carga) => n === 'emblema' ? `<g transform="translate(24 24) scale(3.25)" fill-rule="evenodd"><path d="${cargas[carga] ?? cargas.torre}"/></g>`
  : n === 'galon' ? [0, 1, 2].map((i) => `<path d="M40 ${60 + i * 52}l88 46 88-46v30l-88 46-88-46Z"/>`).join('')
  : n === 'damero' ? Array.from({ length: 36 }, (_, i) => ((i % 6) + Math.floor(i / 6)) % 2 ? '' : `<path d="M${(i % 6) * 42.7} ${Math.floor(i / 6) * 42.7}h42.700v42.700h-42.700Z"/>`).join('')
  : n === 'franja' ? [-3, -1, 1, 3, 5].map((i) => `<path d="M${i * 42} 256l128-256h44l-128 256Z"/>`).join('')
  : /^n\d+$/.test(n) ? romano(+n.slice(1)) : `<g transform="translate(20 20) scale(9)" fill-rule="evenodd"><path d="${oficios[n]}"/></g>`
mkdirSync(destino, { recursive: true })
const equipos = readdirSync('src/data/equipos').filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join('src/data/equipos', f), 'utf8')))
await Promise.all(equipos.map((e) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${L * T}" height="${L * T}"><rect width="100%" height="100%" fill="#000"/>${ORDEN.map((n, i) => `<svg x="${(i % L) * T}" y="${Math.floor(i / L) * T}" width="${T}" height="${T}" viewBox="0 0 256 256" fill="#fff">${dibujo(n, e.emblema)}</svg>`).join('')}</svg>`)).greyscale().png().toFile(join(destino, `${e.id}.png`))))
writeFileSync(join(destino, 'orden.json'), JSON.stringify(ORDEN))
console.log(equipos.length, 'hojas de', ORDEN.length, 'calcas')
