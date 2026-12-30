// Contrasta fichas curadas con sus PDF: `node herramientas/comprobar-fichas.mjs mandrakes` (varias, separadas por espacios).
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const ids = process.argv.slice(2), t = mkdtempSync(join(tmpdir(), 'fichas-')), informe = join(t, 'informe')
const r = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'vitest.pdf.config.ts', 'pruebas/pdf/fichas.test.ts'], { env: { ...process.env, EQUIPO: ids.join(','), INFORME: informe }, encoding: 'utf8' })
for (const id of ids) console.log(existsSync(`${informe}.${id}`) ? readFileSync(`${informe}.${id}`, 'utf8') : `== ${id}: no se ha podido comprobar\n${(r.stdout + r.stderr).split('\n').filter((l) => /rror|JSON/.test(l)).slice(0, 6).join('\n')}`)
rmSync(t, { recursive: true, force: true })
