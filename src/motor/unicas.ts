import type { Lado } from '../tipos'
import { d3, d6 } from './dados'
import type { Partida, Suceso, Unidad } from './partida'

/** Acciones únicas con su efecto ya resuelto. Las comparten los botones de la mesa y la IA. */
export interface Guia { quien: 'amigo' | 'enemigo' | 'cerca' | 'si'; rango: number | null; otro?: boolean; opciones?: (p: Partida, l: Lado) => { id: string; nombre: string }[]; hace: (p: Partida, u: Unidad, o: Unidad[], opcion: string) => Suceso[] }
export const GUIADAS: Record<string, Guia> = {
  botiquin: { quien: 'amigo', rango: 1, hace: (_p, _u, [o]) => [{ t: 'curar', unidad: o.id, heridas: d3() + d3(), fuente: 'botiquín' }] },
  'comunicaciones de batalla': { quien: 'amigo', rango: null, otro: true, hace: (_p, _u, [o]) => [{ t: 'efecto', unidad: o.id, efecto: { id: 'lpa+', nombre: '+1 LPA', lpa: 1, caduca: 'activacion' } }] },
  'escaneo auspex': { quien: 'si', rango: 8, hace: (_p, u) => [{ t: 'efecto', unidad: u.id, efecto: { id: 'auspex', nombre: 'Auspex activo (8")', caduca: 'propia' } }] },
  'miasma venenoso': { quien: 'enemigo', rango: 7, hace: (_p, _u, [o]) => [o.fichas.veneno ? { t: 'dano', unidad: o.id, dano: 3, fuente: 'miasma venenoso' } : { t: 'ficha', unidad: o.id, ficha: 'veneno', cambio: 1 }] },
  'vitalidad putrida': { quien: 'amigo', rango: 3, hace: (_p, _u, [o]) => { const a = d6(), b = d6(); return [{ t: 'curar', unidad: o.id, heridas: a + b === 7 ? 7 : Math.max(a, b), fuente: `vitalidad pútrida, ${a} y ${b}` }] } },
  'mayal giratorio': { quien: 'cerca', rango: 2, hace: (_p, u, os) => os.flatMap((o) => { const t = d3(), xs: Suceso[] = [{ t: 'dano', unidad: o.id, dano: t + 2, fuente: 'mayal giratorio' }]; if (t === 3 && o.lado !== u.lado && !o.fichas.veneno && o.heridas > t + 2) xs.push({ t: 'ficha', unidad: o.id, ficha: 'veneno', cambio: 1 }); return xs }) },
  'orden tactica': { quien: 'amigo', rango: null, opciones: (p, l) => p.equipos[l].gambitos?.opciones.filter((g) => !p.bandos[l].gambitos.includes(g.id)) ?? [], hace: (p, u, [o], id) => [{ t: 'efecto', unidad: o.id, efecto: { id: `g-${id}`, nombre: p.equipos[u.lado].gambitos!.opciones.find((g) => g.id === id)!.nombre, caduca: 'punto' } }] },
}
