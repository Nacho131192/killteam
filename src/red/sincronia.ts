import { aplicar, rechazo, type Partida, type Suceso } from '../motor/partida'
import type { Equipo } from '../tipos'
import { conEquipos, sinEquipos } from './ligero'
import { ErrorRed, type Transporte } from './transporte'

export type Fase = 'al-dia' | 'enviando' | 'sin-conexion' | 'cerrada'
interface Puente { actual(): Partida | null; /** Sustituye el estado local por el del servidor */ recibir(p: Partida): void; fase(f: Fase): void; error(m: string): void }

/**
 * Sincronización optimista: cada jugada se ve al momento y se envía con la versión en que se basó.
 * Si el rival escribió antes, se toma su estado y se vuelven a aplicar encima las jugadas pendientes que sigan siendo válidas.
 */
export class Sincronia {
  private cola: Suceso[] = []
  private forzado = false
  private ocupado = false
  private reintento = 0
  private temporizador: ReturnType<typeof setTimeout> | undefined
  vivo = true
  constructor(private t: Transporte, public codigo: string, public testigo: string, public version: number, private equipos: [Equipo, Equipo], private puente: Puente, private avisar: () => void = () => {}) {}
  alAvisar(f: () => void) { this.avisar = f }
  get pendientes() { return this.cola.length + (this.forzado ? 1 : 0) }
  encolar(s: Suceso) { this.cola.push(s); this.programar(90) }
  /** Para Deshacer: envía el estado entero en lugar de una jugada. */
  forzar() { this.cola = []; this.forzado = true; this.programar(0) }
  private programar(ms: number) { clearTimeout(this.temporizador); this.temporizador = setTimeout(() => void this.empujar(), ms) }
  private fallo(e: unknown) {
    if (!this.vivo) return
    if (e instanceof ErrorRed && e.tipo !== 'red') { this.vivo = false; this.puente.fase('cerrada'); this.puente.error(e.message); return }
    this.puente.fase('sin-conexion')
    this.reintento = Math.min(15000, Math.max(1200, this.reintento * 1.8))
    this.programar(this.reintento)
  }
  private adoptar(estado: unknown, version: number) {
    let p = conEquipos(estado, this.equipos)
    this.version = version
    const quedan: Suceso[] = []
    for (const s of this.cola) if (!rechazo(p, s)) { p = aplicar(p, s); quedan.push(s) }
    this.cola = quedan
    this.forzado = false
    this.puente.recibir(p)
  }
  async empujar(): Promise<void> {
    if (!this.vivo || this.ocupado || (!this.cola.length && !this.forzado)) return
    const p = this.puente.actual()
    if (!p) return
    this.ocupado = true
    this.puente.fase('enviando')
    const n = this.cola.length
    try {
      const r = await this.t.guardar(this.codigo, this.testigo, this.version, sinEquipos(p))
      this.reintento = 0
      if (r.ok) { this.version = r.version; this.cola = this.cola.slice(n); this.forzado = false; this.avisar() }
      else this.adoptar(r.estado, r.version)
      this.puente.fase('al-dia')
    } catch (e) { this.ocupado = false; this.fallo(e); return }
    this.ocupado = false
    if (this.pendientes) this.programar(0)
  }
  /** Mira si hay algo más nuevo en el servidor. */
  async tirar(): Promise<void> {
    if (!this.vivo || this.ocupado) return
    if (this.pendientes) return this.empujar()
    this.ocupado = true
    try {
      const r = await this.t.leer(this.codigo, this.testigo, this.version)
      this.reintento = 0
      if (r.version > this.version && r.estado) this.adoptar(r.estado, r.version)
      this.puente.fase('al-dia')
    } catch (e) { this.ocupado = false; this.fallo(e); return }
    this.ocupado = false
    if (this.pendientes) this.programar(0)
  }
  parar() { this.vivo = false; clearTimeout(this.temporizador) }
}
