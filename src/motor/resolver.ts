/** Resolución de asaltos como listas de sucesos. La mesa y la IA llaman a las mismas funciones. */
import { calcularDisparo, calcularLucha, conRegla, mejorasDe, secundarios, sinRepetir, type AsaltoDisparo, type AsaltoLucha } from './asalto'
import { resolverJugada, type Jugada, type Luchador } from './combate'
import { aguantaCon, ajustarImpactar, contar, d3, d6, guardarAtaque, leer, tirar, type Azar, type Dado } from './dados'
import { evaluarVision, separacion, type Punto } from './geometria'
import { interpretarReglas } from './reglasArma'
import { usables } from './usos'
import { agenteDe, basicas, clases, controlDe, costeBasica, disco, peorImpactar, rasgo, vivas, otro, tieneRegla, unidad, type Partida, type Suceso } from './partida'

const inmune = (p: Partida, l: 0 | 1) => tieneRegla(p, l, /^asquerosamente resistente/)
/** Daño, aturdimiento, veneno y Devastadora de un disparo ya defendido, y lo que toca después. */
export function aplicarDisparo(p: Partida, a: AsaltoDisparo, azar?: Azar): Suceso[] {
  const c = calcularDisparo(p, a), { yo, arma, obj } = c, xs: Suceso[] = []
  if (!obj || !c.guardado || !c.exDef) return xs
  const cae = c.total >= obj.heridas
  xs.push({ t: 'nota', texto: `${yo.nombre} dispara a ${obj.nombre} con ${arma.nombre}: ${contar(c.guardado.exitos)}. Defensa: ${contar(c.exDef)}`, lado: yo.lado, tipo: 'dados' })
  if (c.total && !obj.caida) xs.push({ t: 'dano', unidad: obj.id, dano: c.total, fuente: arma.nombre, dados: c.porDado.filter((n) => n > 0).length })
  if (rasgo(p, yo, 'recalienta')) { const n = a.ataque!.filter((d) => d.valor !== null && leer(d, c.impactar, c.reglas.letal ?? 6) === 'fallo').length; if (n) xs.push({ t: 'dano', unidad: yo.id, dano: n, fuente: 'el arma recalentada' }) }
  if (c.podridos) xs.push({ t: 'dano', unidad: yo.id, dano: c.podridos, fuente: 'podredumbre' })
  // Disparar sin mirar a los propios tiene un precio.
  if (rasgo(p, yo, 'fuego-amigo') && p.modo === 'tablero') { const o = p.unidades.find((u) => { const d = u.lado === yo.lado && u.id !== yo.id && !u.caida && disco(p, u); return d && separacion(d, disco(p, obj)!) <= 1 }); if (o) for (const d of a.ataque!) if (d.valor !== null && leer(d, c.impactar) === 'fallo') xs.push({ t: 'dano', unidad: o.id, dano: d.valor, fuente: 'fuego amigo' }) }
  if (c.guardado.exitos.criticos && c.reglas.aturdidora && !cae) xs.push({ t: 'efecto', unidad: obj.id, efecto: { id: 'aturdido', nombre: 'Aturdido: −1 LPA', lpa: -1, caduca: 'activacion' } })
  if (c.reparto?.criticos && c.reglas.otras.some((x) => /^llamarada/i.test(x)) && !obj.fichas.llamarada && !cae) xs.push({ t: 'ficha', unidad: obj.id, ficha: 'llamarada', cambio: 1 })
  if (c.reglas.veneno && c.total && !obj.fichas.veneno && !cae && !inmune(p, obj.lado)) xs.push({ t: 'ficha', unidad: obj.id, ficha: 'veneno', cambio: 1 })
  if (c.reglas.devastadoraRadio && c.devasta && p.modo === 'tablero') for (const u of p.unidades) { const d = !u.caida && u.id !== obj.id && disco(p, u); if (d && separacion(d, disco(p, obj)!) <= c.reglas.devastadoraRadio && evaluarVision(disco(p, obj)!, d, p.terreno, clases).visible) xs.push({ t: 'dano', unidad: u.id, dano: c.devasta, fuente: 'Devastadora' }) }
  const hechos = [...a.hechos, obj.id], r = c.reglas
  if ((r.area || r.rafaga) && secundarios(p, { ...a, hechos }).length) xs.push({ t: 'asalto', cambio: { hechos, blanco: null, ataque: null, defensa: null, resistencia: null, ajuste: 0, repA: sinRepetir(), repD: sinRepetir(), listoA: false, listoD: false, usos: (a.usos ?? []).filter((u) => p.equipos[yo.lado].ardides.some((x) => u === `${yo.id}|${x.id}` && x.uso?.en === 'antes')) } })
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

export const exitosLucha = (p: Partida, a: AsaltoLucha, i: 0 | 1, dados: Dado[] = a.dados[i]!) => { const c = calcularLucha(p, a, i); return guardarAtaque(dados, c.impactar, c.reglas, false, c.retoques).exitos }
/** Cierra las repeticiones y deja los éxitos listos para resolverse por turnos. */
export function abrirLucha(p: Partida, a: AsaltoLucha): Suceso {
  const C = [calcularLucha(p, a, 0), calcularLucha(p, a, 1)] as const
  const uno = (i: 0 | 1): Luchador => {
    const c = C[i], def = mejorasDe(p, c.u, 'defender').filter((m) => !m.efecto.condicion && !m.efecto.si && !c.todas.some((o) => o.id.split('~')[0] === m.id.split('~')[0])).map((m) => m.efecto), pro = [...def, ...c.on.map((m) => m.efecto)], suma = (k: 'aguante' | 'anula' | 'anulaMayor' | 'rebajaCritico' | 'primerGolpe') => pro.reduce((s, f) => s + (f[k] ?? 0), 0), con = pro.filter((f) => f.aguante)
    return {
      exitos: exitosLucha(p, a, i), dano: c.dano, reglas: c.reglas, heridas: c.u.heridas, extraPrimero: (i === 0 && c.on.some((m) => m.id === 'por-cadia') ? 1 : 0) + suma('primerGolpe'),
      aguante: suma('aguante'), cada: con.some((f) => f.cada), umbral: Math.max(3, ...con.map((f) => f.umbral ?? 3)), aguanteCrit: con.some((f) => f.aguanteCrit), minimo: Math.max(0, ...con.map((f) => f.minimo ?? 0)),
      mitad: pro.some((f) => f.mitad), anula: suma('anula'), anulaMayor: suma('anulaMayor'), rebaja: suma('rebajaCritico'), critMas: c.on.reduce((s, m) => s + (typeof m.efecto.critMas === 'number' ? m.efecto.critMas : 0), 0),
      noBloquea: c.orden.includes('no-bloquea'), unico: c.orden.includes('unico'), doblete: c.orden.includes('doblete') ? 'si' : c.orden.includes('doblete-normal') ? 'normal' : undefined, bloqueoMejor: pro.some((f) => f.bloqueoMejor), bloqueaDos: c.orden.includes('bloquea-dos'), duelista: c.orden.includes('duelista'),
    }
  }
  const b: [Luchador, Luchador] = [uno(0), uno(1)], n = (x: Luchador) => x.exitos.criticos + x.exitos.normales
  // Quien se adelanta resuelve un solo éxito y renuncia a los demás.
  if (C[1].orden.includes('previo') && n(b[1])) b[1].exitos = b[1].exitos.criticos ? { criticos: 1, normales: 0 } : { criticos: 0, normales: 1 }
  const antes = n(b[1]) > 0 && (C[1].orden.includes('primero') || C[1].orden.includes('previo'))
  return { t: 'asalto', cambio: { lucha: { bandos: b, turno: n(b[0]) && !antes ? 0 : 1, acabada: n(b[0]) + n(b[1]) === 0 || b.some((x) => x.heridas <= 0), ...(C.some((c) => c.orden.includes('sin-bloqueo')) ? { sinBloqueo: true } : {}) } } }
}
export function jugarLucha(p: Partida, a: AsaltoLucha, j: Jugada, azar?: Azar): Suceso[] {
  let espinas: Suceso[] = []
  const l = a.lucha!, q = l.turno, par = [unidad(p, a.atacante), unidad(p, a.blanco)], u = par[q], contra = par[1 - q], c = calcularLucha(p, a, q), k2 = calcularLucha(p, a, (1 - q) as 0 | 1), modo = k2.resiste
  if (j.hace === 'golpear' && conRegla(c.w, 'detonar') && !u.usos[c.w.id]) return detonar(p, a, j.dado === 'critico', azar)
  // Broma de Cegorach: un golpe normal puede quedarse en bloqueo.
  if (j.hace === 'golpear' && j.dado === 'normal' && k2.on.some((m) => m.efecto.bromea) && !a.cronica.some((x) => x.startsWith('Broma'))) {
    const t = d6(azar)
    if (t < c.impactar) {
      const n = structuredClone(l), yo = n.bandos[q], el = n.bandos[1 - q]
      yo.exitos.normales--
      if (el.exitos.normales) el.exitos.normales--; else if (el.exitos.criticos && yo.bloqueoMejor) el.exitos.criticos--
      if (yo.exitos.criticos + yo.exitos.normales + el.exitos.criticos + el.exitos.normales === 0) n.acabada = true
      else if (el.exitos.criticos + el.exitos.normales) n.turno = (1 - q) as 0 | 1
      return [{ t: 'asalto', cambio: { lucha: n, cronica: [...a.cronica, `Broma: sale ${t} y el golpe de ${u.nombre} se queda en un bloqueo`] } }]
    }
    a = { ...a, cronica: [...a.cronica, `Broma: sale ${t} y no funciona`] }
  }
  if (k2.orden.includes('espinas') && j.dado === 'normal') espinas = [{ t: 'dano', unidad: u.id, dano: 1, fuente: 'el contraataque' }]
  let nota = ''
  const s = resolverJugada(l, j, (x) => { if (!modo || x < 3) return x; if (modo === 'seguro') return Math.max(2, x - 1); const t = d6(azar); nota = ` (resistencia: ${t})`; return t >= aguantaCon(modo) ? x - 1 : x })
  const golpe = j.hace === 'golpear', texto = golpe ? `${u.nombre} golpea con un ${j.dado === 'critico' ? 'crítico' : 'normal'}: ${s.dano} de daño${nota}${s.choque ? '. Choque descarta un éxito' : ''}` : `${u.nombre} bloquea un ${j.contra === 'critico' ? 'crítico' : 'normal'}${j.y ? ` y un ${j.y === 'critico' ? 'crítico' : 'normal'}` : ''}`
  const xs: Suceso[] = [{ t: 'asalto', cambio: { lucha: s.lucha, cronica: [...a.cronica, texto], ...(golpe ? { golpe: { de: u.id, critico: j.dado === 'critico' } } : {}) } }]
  if (golpe && s.dano) {
    xs.push({ t: 'dano', unidad: contra.id, dano: s.dano, fuente: c.w.nombre, dados: 1 })
    // Sangre ácida: quien hiere puede salir herido.
    if (k2.orden.includes('acido') && d6(azar) >= 5) xs.push({ t: 'dano', unidad: u.id, dano: 1, fuente: 'sangre ácida' })
    if (s.dano < contra.heridas && c.reglas.veneno && !contra.fichas.veneno && !inmune(p, contra.lado)) xs.push({ t: 'ficha', unidad: contra.id, ficha: 'veneno', cambio: 1 })
  }
  return [...xs, ...espinas]
}
/**
 * Detonar: el primer golpe con ese perfil en toda la batalla hace 1D6+6 (2D6+6 con un crítico) al enemigo y a cuantos
 * estén en su zona de control, con una tirada para cada uno. No admite resistencia ni reducción y termina el combate.
 */
function detonar(p: Partida, a: AsaltoLucha, critico: boolean, azar?: Azar): Suceso[] {
  const l = a.lucha!, par = [unidad(p, a.atacante), unidad(p, a.blanco)], u = par[l.turno], contra = par[1 - l.turno], centro = disco(p, contra)
  const cerca = p.unidades.filter((x) => { if (x.caida || x.id === contra.id) return false; if (x.id === u.id) return true; const d = disco(p, x); return !!d && !!centro && separacion(d, centro) <= 1 })
  const golpes = [contra, ...cerca].map((x) => ({ x, dano: d6(azar) + (critico ? d6(azar) : 0) + 6 })), bajas = golpes.filter((g) => g.dano >= g.x.heridas).length
  const lucha = structuredClone(l)
  lucha.acabada = true
  for (const i of [0, 1] as const) lucha.bandos[i].heridas = Math.max(0, lucha.bandos[i].heridas - (golpes.find((g) => g.x.id === par[i].id)?.dano ?? 0))
  const texto = `${u.nombre} detona con un ${critico ? 'crítico' : 'normal'}: ${golpes.map((g) => `${g.dano} a ${g.x.nombre}`).join(', ')}`
  return [{ t: 'asalto', cambio: { lucha, cronica: [...a.cronica, texto, ...(p.modo === 'mesa' ? ['Quien más esté en la zona de control del enemigo sufre su propia tirada: apuntadla a mano'] : [])] } },
    ...golpes.map((g): Suceso => ({ t: 'dano', unidad: g.x.id, dano: g.dano, fuente: 'la detonación' })),
    { t: 'nota', lado: u.lado, tipo: 'nota', texto: `Detonar da ${1 + bajas} ${bajas ? 'puntos' : 'punto'} de Demolizión` }]
}
/**
 * Indukzión: en vez de apuntar a alguien deja un marcador. Gana 1 punto y otro por éxito, hasta 3 de más; todos los que
 * estén a esas pulgadas o menos, amigos incluidos, sufren 1D3 cada uno. En mesa física, sin posición, solo da los puntos.
 */
export function indukzion(p: Partida, w: { id: string; nombre: string; ataques: number; impactar: number; reglas: string[] }, pos: Punto | null, pa: number, azar?: Azar): Suceso[] {
  const u = unidad(p, p.activa!.unidad), imp = ajustarImpactar(w.impactar, peorImpactar(p, u)), dados = tirar(w.ataques, azar), exitos = dados.filter((d) => leer(d, imp) !== 'fallo').length, puntos = 1 + Math.min(3, exitos)
  const alcanza = pos ? p.unidades.filter((x) => { const d = x.caida ? null : disco(p, x); return !!d && Math.hypot(d.x - pos.x, d.y - pos.y) - d.r <= puntos }) : []
  return [{ t: 'accion', id: 'disparar', nombre: `Disparar con ${w.nombre}`, pa }, { t: 'usarArma', unidad: u.id, arma: w.id },
    { t: 'nota', lado: u.lado, tipo: 'dados', texto: `${w.nombre}: ${dados.map((d) => d.valor).join(', ')}. El marcador queda con ${puntos} ${puntos === 1 ? 'punto' : 'puntos'}${pos ? '' : `: cada agente a ${puntos}" o menos sufre 1D3`}` },
    ...(pos ? [{ t: 'marcador', tipo: 'indukzion', lado: u.lado, pos, unico: true, puntos } as Suceso] : []),
    ...alcanza.map((x): Suceso => ({ t: 'dano', unidad: x.id, dano: d3(azar), fuente: 'Indukzión' }))]
}
export function cerrarLucha(p: Partida, a: AsaltoLucha): Suceso[] {
  const par = [unidad(p, a.atacante), unidad(p, a.blanco)], xs: Suceso[] = []
  // Las armas con usos contados también se gastan al combatir.
  for (const i of [0, 1] as const) { const w = calcularLucha(p, a, i).w; if (a.dados[i] && (w.limite || interpretarReglas(w.reglas).limitada)) xs.push({ t: 'usarArma', unidad: par[i].id, arma: w.id }) }
  for (const i of [0, 1] as const) { const n = calcularLucha(p, a, i).podridos; if (n && !par[i].caida) xs.push({ t: 'dano', unidad: par[i].id, dano: n, fuente: 'podredumbre' }) }
  // Hay quien castiga cada fallo del contrario.
  for (const i of [0, 1] as const) { const o = calcularLucha(p, a, (1 - i) as 0 | 1).orden, c = calcularLucha(p, a, i), n = (a.dados[i] ?? []).filter((d) => leer(d, c.impactar, c.reglas.letal ?? 6) === 'fallo').length, d = o.includes('castiga-fallos') ? n : o.includes('castiga-uno') ? Math.min(1, n) : 0; if (d && !par[i].caida) xs.push({ t: 'dano', unidad: par[i].id, dano: d, fuente: 'sus propios fallos' }) }
  for (const i of [0, 1] as const) if (a.dados[i] && calcularLucha(p, a, i).reglas.aturdidora && exitosLucha(p, a, i).criticos && !par[1 - i].caida) xs.push({ t: 'efecto', unidad: par[1 - i].id, efecto: { id: 'aturdido', nombre: 'Aturdido: −1 LPA', lpa: -1, caduca: 'activacion' } })
  return [...xs, { t: 'finAsalto' }]
}
/** Acciones básicas que tocan marcadores: recoger, colocar y la de misión. Si el rival puede estorbarlas, decide antes. */
export function accionMarcador(p: Partida, id: 'recoger' | 'colocar' | 'mision'): Suceso[] | null {
  const xs = hacerMarcador(p, id), l = otro(unidad(p, p.activa!.unidad).lado)
  return xs && id !== 'colocar' && !p.activa!.libre && vivas(p, l).length && usables(p, l).some((x) => x.uso.en === 'mision-rival') ? [{ t: 'anuncia', en: 'mision-rival', unidad: p.activa!.unidad, luego: xs }] : xs
}
function hacerMarcador(p: Partida, id: 'recoger' | 'colocar' | 'mision'): Suceso[] | null {
  const u = unidad(p, p.activa!.unidad), b = basicas.find((x) => x.id === id)!, mesa = p.modo === 'mesa', paso: Suceso = { t: 'accion', id, nombre: b.nombre, pa: costeBasica(p, u, id) }, n = (o: { id: string }) => p.objetivos.findIndex((q) => q.id === o.id) + 1
  // Con algunas reglas basta con disputar el marcador, o con tenerlo cerca y sin enemigos.
  const lejos = id === 'mision' && rasgo(p, u, 'mision-4'), rivales = (o: { x: number; y: number }) => vivas(p, otro(u.lado)).some((e) => { const d = disco(p, e); return d && Math.hypot(d.x - o.x, d.y - o.y) - d.r - 0.79 <= 1 })
  const cerca = (o: { x: number; y: number }) => (u.pos ? Math.hypot(o.x - u.pos.x, o.y - u.pos.y) - agenteDe(p, u).peana / 50.8 - 0.79 <= (lejos ? 4 : 1) : false)
  const suyo = (o: Partida['objetivos'][number]) => controlDe(p, o) === u.lado || (rasgo(p, u, id === 'mision' ? 'mision-disputa' : 'recoger-disputa') && cerca(o)) || (lejos && cerca(o) && !rivales(o))
  if (id === 'recoger') { const o = p.objetivos.find((q) => !q.portador && (mesa || cerca(q)) && suyo(q)); return !o && !mesa ? null : [paso, ...(o ? [{ t: 'objetivo', id: o.id, cambio: { portador: u.id, ...(u.pos ? { x: u.pos.x, y: u.pos.y } : {}) }, texto: `${u.nombre} recoge el objetivo ${n(o)}` } as Suceso] : [])] }
  if (id === 'colocar') { const o = p.objetivos.find((q) => q.portador === u.id); return [paso, ...(o ? [{ t: 'objetivo', id: o.id, cambio: { portador: null }, texto: `${u.nombre} suelta el objetivo ${n(o)}` } as Suceso] : [])] }
  const o = p.critica === 'ceniza' ? p.objetivos.find((q) => suyo(q) && q.marca !== u.lado && (mesa || cerca(q))) : undefined
  return [paso, ...(o ? [{ t: 'objetivo', id: o.id, cambio: { marca: u.lado }, texto: `${u.nombre} marca el objetivo ${n(o)}` } as Suceso] : [])]
}
