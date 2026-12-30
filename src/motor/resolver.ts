/** Resolución de asaltos como listas de sucesos. La mesa y la IA llaman a las mismas funciones. */
import { calcularDisparo, calcularLucha, mejorasDe, resistenciaDe, secundarios, sinRepetir, type AsaltoDisparo, type AsaltoLucha } from './asalto'
import { resolverJugada, type Jugada, type Luchador } from './combate'
import { contar, d6, guardarAtaque, type Azar, type Dado } from './dados'
import { separacion } from './geometria'
import { interpretarReglas } from './reglasArma'
import { agenteDe, basicas, controlDe, disco, tieneRegla, unidad, type Partida, type Suceso } from './partida'

const inmune = (p: Partida, l: 0 | 1) => tieneRegla(p, l, /^asquerosamente resistente/)
/** Daño, aturdimiento, veneno y Devastadora de un disparo ya defendido, y lo que toca después. */
export function aplicarDisparo(p: Partida, a: AsaltoDisparo, azar?: Azar): Suceso[] {
  const c = calcularDisparo(p, a), { yo, arma, obj } = c, xs: Suceso[] = []
  if (!obj || !c.guardado || !c.exDef) return xs
  const cae = c.total >= obj.heridas
  xs.push({ t: 'nota', texto: `${yo.nombre} dispara a ${obj.nombre} con ${arma.nombre}: ${contar(c.guardado.exitos)}. Defensa: ${contar(c.exDef)}`, lado: yo.lado, tipo: 'dados' })
  if (c.total && !obj.caida) xs.push({ t: 'dano', unidad: obj.id, dano: c.total, fuente: arma.nombre })
  if (c.guardado.exitos.criticos && c.reglas.aturdidora && !cae) xs.push({ t: 'efecto', unidad: obj.id, efecto: { id: 'aturdido', nombre: 'Aturdido: −1 LPA', lpa: -1, caduca: 'activacion' } })
  if (c.reglas.veneno && c.total && !obj.fichas.veneno && !cae && !inmune(p, obj.lado)) xs.push({ t: 'ficha', unidad: obj.id, ficha: 'veneno', cambio: 1 })
  if (c.reglas.devastadoraRadio && c.devasta && p.modo === 'tablero') for (const u of p.unidades) { const d = !u.caida && u.id !== obj.id && disco(p, u); if (d && separacion(d, disco(p, obj)!) <= c.reglas.devastadoraRadio) xs.push({ t: 'dano', unidad: u.id, dano: c.devasta, fuente: 'Devastadora' }) }
  const hechos = [...a.hechos, obj.id], r = interpretarReglas(arma.reglas)
  if ((r.area || r.rafaga) && secundarios(p, { ...a, hechos }).length) xs.push({ t: 'asalto', cambio: { hechos, blanco: null, ataque: null, defensa: null, resistencia: null, ajuste: 0, repA: sinRepetir(), repD: sinRepetir(), listoA: false, listoD: false } })
  else xs.push(...terminarDisparo(p, a, hechos, azar))
  return xs
}
/** Sobrecalentamiento se tira una sola vez, al terminar la acción. */
export function terminarDisparo(p: Partida, a: AsaltoDisparo, hechos = a.hechos, azar?: Azar): Suceso[] {
  const c = calcularDisparo(p, a)
  if (!c.reglas.sobrecalentamiento || a.calor) return [{ t: 'finAsalto' }]
  const valor = d6(azar), dano = valor < c.impactar ? valor * 2 : 0, xs: Suceso[] = [{ t: 'asalto', cambio: { hechos, blanco: null, ataque: null, defensa: null, calor: { valor, dano } } }]
  if (dano && !c.yo.caida) xs.push({ t: 'dano', unidad: c.yo.id, dano, fuente: 'sobrecalentamiento' })
  return xs
}

export const exitosLucha = (p: Partida, a: AsaltoLucha, i: 0 | 1, dados: Dado[] = a.dados[i]!) => { const c = calcularLucha(p, a, i); return guardarAtaque(dados, c.impactar, c.reglas).exitos }
/** Cierra las repeticiones y deja los éxitos listos para resolverse por turnos. */
export function abrirLucha(p: Partida, a: AsaltoLucha): Suceso {
  const uno = (i: 0 | 1): Luchador => { const c = calcularLucha(p, a, i); return { exitos: exitosLucha(p, a, i), dano: c.dano, reglas: c.reglas, heridas: c.u.heridas, extraPrimero: i === 0 && c.on.some((m) => m.id === 'por-cadia') ? 1 : 0, aguante: mejorasDe(p, c.u, 'defender').reduce((s, m) => s + (m.efecto.condicion ? 0 : (m.efecto.aguante ?? 0)), 0), cada: mejorasDe(p, c.u, 'defender').some((m) => !m.efecto.condicion && m.efecto.cada) } }
  const b: [Luchador, Luchador] = [uno(0), uno(1)], n = (x: Luchador) => x.exitos.criticos + x.exitos.normales
  return { t: 'asalto', cambio: { lucha: { bandos: b, turno: n(b[0]) ? 0 : 1, acabada: n(b[0]) + n(b[1]) === 0 } } }
}
export function jugarLucha(p: Partida, a: AsaltoLucha, j: Jugada, azar?: Azar): Suceso[] {
  const l = a.lucha!, q = l.turno, par = [unidad(p, a.atacante), unidad(p, a.blanco)], u = par[q], contra = par[1 - q], modo = resistenciaDe(p, contra), c = calcularLucha(p, a, q)
  let nota = ''
  const s = resolverJugada(l, j, (x) => { if (!modo || x < 3) return x; if (modo === 'seguro') return Math.max(2, x - 1); const t = d6(azar); nota = ` (resistencia: ${t})`; return t >= 4 ? x - 1 : x })
  const golpe = j.hace === 'golpear', texto = golpe ? `${u.nombre} golpea con un ${j.dado === 'critico' ? 'crítico' : 'normal'}: ${s.dano} de daño${nota}${s.choque ? '. Choque descarta un éxito' : ''}` : `${u.nombre} bloquea un ${j.contra === 'critico' ? 'crítico' : 'normal'}`
  const xs: Suceso[] = [{ t: 'asalto', cambio: { lucha: s.lucha, cronica: [...a.cronica, texto] } }]
  if (golpe && s.dano) {
    xs.push({ t: 'dano', unidad: contra.id, dano: s.dano, fuente: c.w.nombre })
    if (s.dano < contra.heridas && c.reglas.veneno && !contra.fichas.veneno && !inmune(p, contra.lado)) xs.push({ t: 'ficha', unidad: contra.id, ficha: 'veneno', cambio: 1 })
  }
  return xs
}
export function cerrarLucha(p: Partida, a: AsaltoLucha): Suceso[] {
  const par = [unidad(p, a.atacante), unidad(p, a.blanco)], xs: Suceso[] = []
  for (const i of [0, 1] as const) if (a.dados[i] && calcularLucha(p, a, i).reglas.aturdidora && exitosLucha(p, a, i).criticos && !par[1 - i].caida) xs.push({ t: 'efecto', unidad: par[1 - i].id, efecto: { id: 'aturdido', nombre: 'Aturdido: −1 LPA', lpa: -1, caduca: 'activacion' } })
  return [...xs, { t: 'finAsalto' }]
}
/** Acciones básicas que tocan marcadores: recoger, colocar y la de misión. */
export function accionMarcador(p: Partida, id: 'recoger' | 'colocar' | 'mision'): Suceso[] | null {
  const u = unidad(p, p.activa!.unidad), b = basicas.find((x) => x.id === id)!, mesa = p.modo === 'mesa', paso: Suceso = { t: 'accion', id, nombre: b.nombre, pa: b.pa }, n = (o: { id: string }) => p.objetivos.findIndex((q) => q.id === o.id) + 1
  const cerca = (o: { x: number; y: number }) => (u.pos ? Math.hypot(o.x - u.pos.x, o.y - u.pos.y) - agenteDe(p, u).peana / 50.8 - 0.79 <= 1 : false)
  if (id === 'recoger') { const o = p.objetivos.find((q) => !q.portador && (mesa || cerca(q)) && controlDe(p, q) === u.lado); return !o && !mesa ? null : [paso, ...(o ? [{ t: 'objetivo', id: o.id, cambio: { portador: u.id, ...(u.pos ? { x: u.pos.x, y: u.pos.y } : {}) }, texto: `${u.nombre} recoge el objetivo ${n(o)}` } as Suceso] : [])] }
  if (id === 'colocar') { const o = p.objetivos.find((q) => q.portador === u.id); return [paso, ...(o ? [{ t: 'objetivo', id: o.id, cambio: { portador: null }, texto: `${u.nombre} suelta el objetivo ${n(o)}` } as Suceso] : [])] }
  const o = p.critica === 'ceniza' ? p.objetivos.find((q) => controlDe(p, q) === u.lado && q.marca !== u.lado && (mesa || cerca(q))) : undefined
  return [paso, ...(o ? [{ t: 'objetivo', id: o.id, cambio: { marca: u.lado }, texto: `${u.nombre} marca el objetivo ${n(o)}` } as Suceso] : [])]
}
