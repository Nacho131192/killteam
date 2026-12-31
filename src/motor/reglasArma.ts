/** Convierte textos como «Letal 5+» o «Área 2"» en reglas que el motor puede aplicar. */

export interface Reglas {
  alcance?: number
  area?: number
  rafaga?: number
  letal?: number
  certera: number
  penetracion: number
  criticosPenetracion: number
  devastadora: number
  devastadoraRadio?: number
  limitada?: number
  aturdidora: boolean
  brutal: boolean
  buscadora: false | 'todo' | 'ligero'
  castigadora: boolean
  choque: boolean
  desgarradora: boolean
  equilibrada: boolean
  implacable: boolean
  incesante: boolean
  pesada: false | string
  saturacion: boolean
  severa: boolean
  silenciosa: boolean
  sobrecalentamiento: boolean
  veneno: boolean
  toxica: boolean
  /** Textos que el motor no automatiza y que se muestran como recordatorio */
  otras: string[]
}

const yaNormal = new Map<string, string>()
/** Texto sin tildes, en minúsculas y con comillas rectas. Se pregunta siempre por los mismos, así que se recuerdan. */
export const normal = (s: string) => {
  let n = yaNormal.get(s)
  if (n === undefined) {
    n = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[”“″]/g, '"').replace(/\s+/g, ' ').trim()
    if (yaNormal.size > 8000) yaNormal.clear()
    yaNormal.set(s, n)
  }
  return n
}

const num = (s: string, defecto = 1) => {
  const m = s.match(/(\d+)/)
  return m ? Number(m[1]) : defecto
}

export function interpretarReglas(textos: string[]): Reglas {
  const r: Reglas = {
    certera: 0, penetracion: 0, criticosPenetracion: 0, devastadora: 0, aturdidora: false, brutal: false, buscadora: false,
    castigadora: false, choque: false, desgarradora: false, equilibrada: false, implacable: false, incesante: false, pesada: false,
    saturacion: false, severa: false, silenciosa: false, sobrecalentamiento: false, veneno: false, toxica: false, otras: [],
  }
  let certeras = 0
  for (const crudo of textos) {
    const t = normal(crudo).replace(/\*/g, '').trim()
    if (!t || t === '-') continue
    if (/^(alcance|range)/.test(t)) r.alcance = num(t)
    else if (/^(area|blast)/.test(t)) r.area = Math.max(r.area ?? 0, num(t))
    else if (/^(rafaga|torrent)/.test(t)) r.rafaga = Math.max(r.rafaga ?? 0, num(t))
    else if (/^(letal|lethal)/.test(t)) r.letal = Math.min(r.letal ?? 6, num(t, 5))
    else if (/^(certera|accurate)/.test(t)) { certeras++; r.certera = Math.max(r.certera, num(t)) }
    else if (/^(criticos de penetracion|piercing crits)/.test(t)) r.criticosPenetracion = Math.max(r.criticosPenetracion, num(t))
    else if (/^(penetracion|piercing)/.test(t)) r.penetracion = Math.max(r.penetracion, num(t))
    else if (/devastadora|devastating/.test(t)) {
      const m = t.match(/(?:(\d+)"\s*)?(?:devastadora|devastating)\s*(\d+)?/)!
      r.devastadora = Math.max(r.devastadora, Number(m[2] ?? 1))
      if (m[1]) r.devastadoraRadio = Number(m[1])
    }
    else if (/^(limitada|limited)/.test(t)) r.limitada = num(t)
    else if (/^(aturdidora|stun)/.test(t)) r.aturdidora = true
    else if (/^brutal/.test(t)) r.brutal = true
    else if (/^(buscadora|seek)/.test(t)) r.buscadora = /liger|light/.test(t) && r.buscadora !== 'todo' ? 'ligero' : 'todo'
    else if (/^(castigadora|punishing)/.test(t)) r.castigadora = true
    else if (/^(choque|shock)/.test(t)) r.choque = true
    else if (/^(desgarradora|rending)/.test(t)) r.desgarradora = true
    else if (/^(equilibrada|balanced)/.test(t)) r.equilibrada = true
    else if (/^(implacable|relentless)/.test(t)) r.implacable = true
    else if (/^(incesante|ceaseless)/.test(t)) r.incesante = true
    else if (/^(pesada|heavy)/.test(t)) r.pesada = t.match(/\((?:solo )?([^)]+?)(?: only)?\)/)?.[1] ?? 'total'
    else if (/^(saturacion|saturate)/.test(t)) r.saturacion = true
    else if (/^(severa|severe)/.test(t)) r.severa = true
    else if (/^(silenciosa|silent)/.test(t)) r.silenciosa = true
    else if (/^(sobrecalentamiento|hot)\b/.test(t)) r.sobrecalentamiento = true
    else if (/^(veneno|poison)/.test(t)) r.veneno = true
    else if (/^(toxica|toxic)/.test(t)) r.toxica = true
    else r.otras.push(crudo.replace(/\*/g, '').trim())
  }
  // Varias Certera a la vez se tratan como Certera 2.
  if (certeras > 1) r.certera = Math.max(2, r.certera)
  return r
}
