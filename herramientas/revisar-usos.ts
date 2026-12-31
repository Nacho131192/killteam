/** Comprueba que lo que una ficha pide a la app existe de verdad: claves, condiciones, marcadores, fichas y otros ardides. */
import { idRegla } from '../src/motor/partida'
import type { Efecto, Equipo, Paso, Requisito, Usable, Uso, Vigente } from '../src/tipos'
import { normal } from '../src/motor/reglasArma'
import { MOMENTO } from '../src/motor/usos'
import { CONDICIONES } from '../src/motor/requisitos'

const efectos = (x: { efecto?: Efecto; efectos?: Efecto[] }) => [...(x.efecto ? [x.efecto] : []), ...(x.efectos ?? [])]
export function revisarUsos(e: Equipo): string[] {
  const mal: string[] = [], claves = new Set([...e.agentes.flatMap((a) => a.palabras.map(normal)), 'lider']), ids = new Set([...[...e.ardides, ...e.equipo].map((x) => x.id), ...e.reglas.map((r) => idRegla(r, null)), ...e.agentes.flatMap((a) => [...a.habilidades, ...a.acciones].map((h) => idRegla(h, a)))]), fichas = new Set((e.fichas ?? []).map((f) => f.id)), marcas = new Set((e.marcas ?? []).map((m) => m.tipo))
  // Fichas que la app pone o reconoce en cualquier equipo.
  for (const f of ['veneno', 'escaneado']) fichas.add(f)
  const cosas = [...e.ardides, ...e.equipo, ...e.reglas, ...(e.gambitos?.opciones ?? []), ...e.agentes.flatMap((a) => [...a.habilidades, ...a.acciones])] as (Usable & { id?: string; nombre: string })[]
  for (const x of cosas) for (const u of [x.uso, ...(x.usos2 ?? [])]) for (const h of u?.haz ?? []) if (h.marca) marcas.add(h.marca.tipo)
  const puntos = new Set((e.contadores ?? []).map((c) => c.id)), eventos = new Set(Object.keys(MOMENTO))
  const clave = (n: string, k: string, rival = false) => { const c = normal(k.replace(/^!/, '')); if (!rival && c[0] !== '#' && !claves.has(c)) mal.push(`${n}: ninguna ficha tiene la clave «${k}»`) }
  const req = (n: string, r: Requisito) => {
    for (const q of r.split('|')) {
      const t = q.replace(/^!/, ''), rival = t.startsWith('rival-') && !CONDICIONES.has(t.split(':')[0]), [k, a = ''] = (rival ? t.slice(6) : t).split(':')
      if (!CONDICIONES.has(k)) mal.push(`${n}: la app no sabe comprobar «${q}»`)
      if (k === 'puntos' && !puntos.has(a)) mal.push(`${n}: el equipo no lleva la cuenta de «${a}»`)
      if (k === 'efecto' && a === 'a' && !ids.has(t.split(':')[2])) mal.push(`${n}: no hay regla «${t.split(':')[2]}»`)
      if (['clave', 'amigo', 'vive', 'visto-por', 'me-ve', 'vive-libre'].includes(k)) a.split('/').forEach((c) => clave(n, c, rival))
      if (['ficha', 'cayo-con'].includes(k) && !fichas.has(a.replace(/^-/, ''))) mal.push(`${n}: el equipo no declara la ficha «${a}»`)
      if (['marca', 'marca-rival', 'dentro'].includes(k) && !marcas.has(a)) mal.push(`${n}: el equipo no declara el marcador «${a}»`)
      if (['opcion', 'usada', 'cupo', 'elegido', 'junto', 'gastado', 'orden-elegida', 'opcion-rival', 'usado-hoy', 'hoy-no', 'marca-elegida'].includes(k) && !ids.has(a)) mal.push(`${n}: no hay ardid ni objeto «${a}»`)
    }
  }
  const paso = (n: string, h: Paso) => { h.si?.forEach((r) => req(n, r)); h.siEl?.forEach((r) => req(n, r)); if (h.puntos && !puntos.has(h.puntos.id)) mal.push(`${n}: el equipo no lleva la cuenta de «${h.puntos.id}»`); if (h.quita && !marcas.has(h.quita)) mal.push(`${n}: el equipo no declara el marcador «${h.quita}»`); h.claves?.forEach((c) => clave(n, c)); if (h.ficha && !fichas.has(h.ficha)) mal.push(`${n}: el equipo no declara la ficha «${h.ficha}»`); if (h.reelige && !ids.has(h.reelige)) mal.push(`${n}: no hay ardid «${h.reelige}»`); for (const t of [h.cura, h.dano, h.cupo, h.retiene]) if (t && !/^((\d+)?D[36])?([+-]?\d+)?$|^(dado|mitad|punto|golpe|vivas:.+)$/.test(t)) mal.push(`${n}: tirada «${t}» desconocida`) }
  for (const x of cosas.flatMap((c) => [c, ...[c.base, c.sufre, c.aura?.sufre, ...[c.cerca ?? [], c.base?.cerca ?? []].flat().map((k) => k.da)].filter((v): v is Vigente => !!v).map((v) => ({ ...v, nombre: c.nombre, rivales: v === c.sufre || v === c.aura?.sufre }))]) as (Usable & { id?: string; nombre: string; rivales?: boolean })[]) {
    if (x.rivales) { for (const f of efectos(x)) f.si?.forEach((r) => { if (!CONDICIONES.has(r.replace(/^!?(rival-)?/, '').split(':')[0]) && !CONDICIONES.has(r.replace(/^!/, '').split(':')[0])) mal.push(`${x.nombre}: la app no sabe comprobar «${r}»`) }); continue }
    for (const k of [x.cerca ?? []].flat()) { k.claves?.forEach((c) => clave(x.nombre, c)); k.si?.forEach((r) => req(x.nombre, r)); if (k.marca && !marcas.has(k.marca)) mal.push(`${x.nombre}: el equipo no declara el marcador «${k.marca}»`) }
    x.grupo?.forEach((k) => clave(x.nombre, k)); x.salva?.quien?.forEach((k) => clave(x.nombre, k)); if (x.salva?.ficha && !fichas.has(x.salva.ficha)) mal.push(`${x.nombre}: el equipo no declara la ficha «${x.salva.ficha}»`)
    x.claves?.forEach((k) => clave(x.nombre, k))
    x.si?.forEach((r) => req(x.nombre, r))
    for (const f of efectos(x)) f.si?.forEach((r) => req(x.nombre, r))
    for (const m of [x.mueve ?? []].flat()) m.si?.forEach((r) => req(x.nombre, r))
    for (const u of [x.uso, ...(x.usos2 ?? [])]) if (u) uso(x.nombre, u)
    if (x.aura?.marca && !marcas.has(x.aura.marca)) mal.push(`${x.nombre}: el equipo no declara el marcador «${x.aura.marca}»`)
    if (x.gratis) { x.gratis.si?.forEach((r) => req(x.nombre, r)); for (const a of x.gratis.ardid) if (a !== '*' && !ids.has(a)) mal.push(`${x.nombre}: no hay ardid «${a}»`) }
  }
  function uso(n: string, u: Uso) {
    if (!eventos.has(u.en)) mal.push(`${n}: la app no conoce el momento «${u.en}»`)
    if (u.cuesta && !puntos.has(u.cuesta.id)) mal.push(`${n}: el equipo no lleva la cuenta de «${u.cuesta.id}»`)
    u.quien?.forEach((k) => clave(n, k)); u.si?.forEach((r) => req(n, r)); u.haz?.forEach((h) => paso(n, h))
    if (u.elige) { if (u.elige.que === 'amigo') u.elige.quien?.forEach((k) => clave(n, k)); u.elige.si?.forEach((r) => req(n, u.elige!.que === 'enemigo' ? `rival-${r}`.replace(/^rival-(!)/, '$1rival-') : r)) }
    if (u.tanda) { u.tanda.quien?.forEach((k) => clave(n, k)); u.tanda.si?.forEach((r) => req(n, r)); Object.keys(u.tanda.pesa ?? {}).forEach((k) => clave(n, k)) }
  }
  return mal
}
