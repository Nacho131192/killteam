import { VERSION_FICHA, type Ficha } from '../motor/historial'
import type { Partida } from '../motor/partida'
import { aFilaBatalla, aFilaLista, deFilaBatalla, deFilaLista, type FilaPerfil, type ListaLocal } from './filas'
import type { Nube, TotalesNube } from './nube'
import { Fallo } from './servidor'

/** Lo que hay en el dispositivo. El sincronizador no sabe de localStorage ni de React. */
export interface Local {
  fichas(): Ficha[]; ponerFichas(xs: Ficha[]): void
  listas(): ListaLocal[]; ponerListas(xs: ListaLocal[]): void
  /** Copia completa de una batalla si está aquí; null si no toca guardarla; undefined si no se sabe */
  copia(f: Ficha): Partida | null | undefined
  perfil(): Pick<FilaPerfil, 'alias' | 'emblema' | 'preferencias'> | null; ponerPerfil(p: FilaPerfil): void
  leer<T>(k: string, d: T): T; guardar(k: string, v: unknown): boolean
}
export type FaseNube = 'parada' | 'al-dia' | 'enviando' | 'sin-conexion' | 'caducada'
export interface EstadoNube { fase: FaseNube; pendientes: number; atascadas: { clave: string; mensaje: string }[]; ultima: string | null; totales: TotalesNube | null }
interface Cuaderno { v: 1; batallas: string | null; listas: string | null; ultima: string | null; /** Qué falta por subir y cuántas veces ha cambiado */ pendientes: Record<string, { n: number; error?: string }> }
const vacio = (): Cuaderno => ({ v: 1, batallas: null, listas: null, ultima: null, pendientes: {} })
/** Margen al pedir cambios: dos escrituras casi simultáneas podrían confirmarse en otro orden. */
const antes = (iso: string) => new Date(Date.parse(iso) - 5000).toISOString()

/**
 * Primero el dispositivo: todo se guarda aquí y se apunta como pendiente; la nube se pone al día cuando puede.
 * La cola guarda qué ha cambiado, no el contenido: se envía siempre lo último y una vez.
 */
export class Sincronizador {
  estado: EstadoNube = { fase: 'parada', pendientes: 0, atascadas: [], ultima: null, totales: null }
  private cuaderno: Cuaderno
  private corriendo: Promise<void> | null = null
  private otraVez = false
  private fallos = 0
  private reloj: ReturnType<typeof setTimeout> | undefined
  private vivo = true
  constructor(public uid: string, private nube: Nube, private local: Local, private alCambiar: () => void = () => {}, private espera = (n: number) => Math.min(300000, 4000 * 2 ** n)) {
    const c = local.leer<Cuaderno | null>(this.clave, null)
    this.cuaderno = c?.v === 1 ? c : vacio()
    this.estado.ultima = this.cuaderno.ultima
    this.contar()
  }
  private get clave() { return `hyc.nube.${this.uid}` }
  private persistir() { this.local.guardar(this.clave, this.cuaderno); this.contar(); this.alCambiar() }
  private contar() { const ps = Object.entries(this.cuaderno.pendientes); this.estado = { ...this.estado, pendientes: ps.filter(([, x]) => !x.error).length, atascadas: ps.flatMap(([clave, x]) => (x.error ? [{ clave, mensaje: x.error }] : [])) } }
  private fase(fase: FaseNube) { if (this.estado.fase !== fase) { this.estado = { ...this.estado, fase }; this.alCambiar() } }
  parar() { this.vivo = false; clearTimeout(this.reloj) }
  /** b:<clave> batalla, l:<id> lista, p perfil. Sobrevive a recargas y a quedarse sin red. */
  apuntar(que: string, ya = true) {
    const x = this.cuaderno.pendientes[que]
    this.cuaderno.pendientes[que] = { n: (x?.n ?? 0) + 1 }
    this.persistir()
    if (ya) void this.sincronizar()
  }
  sincronizar(): Promise<void> {
    if (!this.vivo) return Promise.resolve()
    if (this.corriendo) { this.otraVez = true; return this.corriendo }
    clearTimeout(this.reloj)
    return (this.corriendo = this.vuelta().finally(() => { this.corriendo = null; if (this.otraVez && this.vivo) { this.otraVez = false; if (this.estado.fase !== 'sin-conexion' && this.estado.fase !== 'caducada') void this.sincronizar() } }))
  }
  private async vuelta() {
    this.fase('enviando')
    try {
      const { perfil } = await this.nube.asegurar(this.local.perfil()?.alias)
      if (!this.vivo) return
      if (!this.cuaderno.pendientes.p) this.local.ponerPerfil(perfil)
      await this.bajar()
      const subidas = await this.subir()
      if (!this.vivo) return
      // Los totales oficiales son los del servidor, ya con lo que se acaba de enviar.
      const { totales } = await this.nube.asegurar()
      this.cuaderno.ultima = new Date().toISOString()
      this.estado = { ...this.estado, totales, ultima: this.cuaderno.ultima }
      this.fallos = 0
      this.persistir()
      this.fase('al-dia')
      if (subidas) this.alCambiar()
    } catch (e) {
      if (!this.vivo) return
      if (e instanceof Fallo && e.clase === 'sesion') { this.fase('caducada'); return }
      if (!(e instanceof Fallo)) console.error('Sincronización:', e)
      this.fase('sin-conexion')
      this.reloj = setTimeout(() => void this.sincronizar(), this.espera(this.fallos++))
    }
  }
  private async bajar() {
    const c = this.cuaderno, bs = await this.nube.batallas(c.batallas && antes(c.batallas)), ls = await this.nube.listas(c.listas && antes(c.listas))
    if (!this.vivo) return
    if (bs.length) {
      const m = new Map(this.local.fichas().map((f) => [f.clave, f]))
      for (const r of bs) {
        const mia = m.get(r.clave), que = `b:${r.clave}`
        // Una ficha de otra cuenta con la misma clave no se mezcla: son dispositivos o personas distintas.
        if (mia && mia.dueno !== null && mia.dueno !== this.uid) continue
        if (mia && c.pendientes[que] && (mia.rev >= r.rev || mia.borrada)) continue
        delete c.pendientes[que]
        if (r.borrado_en) m.delete(r.clave)
        // Lo que venga de una versión posterior se deja en la nube, sin interpretarlo a medias.
        else if (r.schema_version <= VERSION_FICHA) m.set(r.clave, deFilaBatalla(r, this.uid))
      }
      this.local.ponerFichas([...m.values()])
      c.batallas = bs[bs.length - 1].updated_at ?? c.batallas
    }
    if (ls.length) {
      const m = new Map(this.local.listas().map((l) => [l.id, l]))
      for (const r of ls) { if (c.pendientes[`l:${r.id}`]) continue; if (r.borrado_en) m.delete(r.id); else if (r.schema_version <= 1) m.set(r.id, deFilaLista(r, this.uid)) }
      this.local.ponerListas([...m.values()])
      c.listas = ls[ls.length - 1].updated_at ?? c.listas
    }
    this.persistir()
  }
  private async subir() {
    let n = 0
    for (const que of Object.keys(this.cuaderno.pendientes)) {
      const marca = this.cuaderno.pendientes[que]
      if (!marca || marca.error || !this.vivo) continue
      try { await this.uno(que); n++ } catch (e) {
        // Un dato que el servidor no admite no puede atascar a los demás: se aparta y se explica.
        if (e instanceof Fallo && (e.clase === 'datos' || e.clase === 'aviso')) { this.cuaderno.pendientes[que] = { n: marca.n, error: e.message }; this.persistir(); continue }
        throw e
      }
      // Si ha cambiado mientras se enviaba, sigue pendiente para la próxima vuelta.
      if (this.cuaderno.pendientes[que]?.n === marca.n) delete this.cuaderno.pendientes[que]; else this.otraVez = true
      this.persistir()
    }
    return n
  }
  private async uno(que: string) {
    if (que === 'p') { const p = this.local.perfil(); if (p) await this.nube.subirPerfil(this.uid, p); return }
    const id = que.slice(2)
    if (que.startsWith('b:')) {
      const f = this.local.fichas().find((x) => x.clave === id && x.dueno === this.uid)
      if (!f) return
      const r = await this.nube.subirBatalla(aFilaBatalla(f, f.borrada ? null : this.local.copia(f)))
      if (f.borrada) this.local.ponerFichas(this.local.fichas().filter((x) => x.clave !== id || x.dueno !== this.uid))
      // Otro dispositivo iba por delante: manda el servidor.
      else if (r && r.rev > f.rev) this.local.ponerFichas(this.local.fichas().map((x) => (x.clave === id ? deFilaBatalla(r, this.uid) : x)))
    } else {
      const l = this.local.listas().find((x) => x.id === id && x.dueno === this.uid)
      if (!l) return
      await this.nube.subirLista(aFilaLista(l))
      if (l.borrada) this.local.ponerListas(this.local.listas().filter((x) => x.id !== id))
    }
  }
  /** Vuelve a intentar lo que se apartó por error. */
  desatascar() { for (const [k, x] of Object.entries(this.cuaderno.pendientes)) if (x.error) this.cuaderno.pendientes[k] = { n: x.n + 1 }; this.persistir(); return this.sincronizar() }
  async traer(clave: string) { return this.nube.partida(clave) }
  async borrarTodo() { await this.nube.borrarTodo(); this.cuaderno = vacio(); this.persistir() }
  olvidar() { this.parar(); this.cuaderno = vacio(); this.local.guardar(this.clave, null) }
}
